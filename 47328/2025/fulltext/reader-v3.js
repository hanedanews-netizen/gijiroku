const modes=[['cards','色分けカード'],['editorial','報道記事風'],['chat','対話形式'],['line','LINE風'],['compact','コンパクト'],['timeline','時系列'],['table','一覧表'],['minutes','議事録風']];
const labels={procedure:'議事進行',question:'質問・意見等',answer:'答弁',explanation:'提案説明・行政報告',report:'委員長報告・資料',unknown:'内容未確定'};
let classificationPromise;
function classification(){return classificationPromise??=(fetch('speech-classification.json').then(r=>{if(!r.ok)throw Error('分類DB取得失敗');return r.json()}).then(x=>{if(x.version!=='2.0.0')throw Error('分類版不一致');return x}).catch(e=>{classificationPromise=null;throw e}))}
function assertClassification(c,index,m,turns,f){const row=c.meetings[m.date];if(!row||row.signature!==index.meetings[m.date].signature||row.entries.length!==turns.length)throw Error('分類DB版不一致');row.entries.forEach((parts,i)=>{let at=turns[i][1];for(const [k,len,n] of parts){if(!labels[k]||!Number.isInteger(len)||len<0||n!==Array.from(f.text.slice(at,at+len).replace(/\s/gu,'')).length)throw Error('分類区間不一致');at+=len}if(at!==turns[i][2])throw Error('分類終端不一致')});return row.entries}
function metrics(index,entries){const out=new Map();for(const [turn,parts] of entries){const p=index.people[turn[3]-1];if(p.group!=='議会')continue;if(!out.has(p.id))out.set(p.id,{p,n:0,chars:0,q:0,a:0,proc:0,report:0,unknown:0});const r=out.get(p.id),k=new Set(parts.map(x=>x[0]));const c=parts.filter(x=>['question','answer'].includes(x[0])).reduce((n,p)=>n+p[2],0);if(c){r.n++;r.chars+=c}if(k.has('question'))r.q++;if(k.has('answer'))r.a++;if(k.has('procedure'))r.proc++;if(k.has('report'))r.report++;if(k.has('unknown'))r.unknown++}return [...out.values()].sort((a,b)=>(a.p.seat??99)-(b.p.seat??99))}
const metricNotice='発言者見出し・空白・改行を除く文字数（句読点は含む）。質問・意見等と答弁を集計。同一区間は1回、議事進行・資料・未確定は別枠。自動分類の参考値であり、議員活動の質を評価するものではありません。';
function statisticView(rows,title){const root=el('section',undefined,'stat-panel');root.append(el('h3',title),el('p',metricNotice,'muted'));const wrap=el('div',undefined,'tablewrap'),t=el('table');let head=el('thead'),tr=el('tr');for(const h of ['議員名','対象発言回数','総発言文字数','平均文字数','質問・意見','答弁','議事進行','報告・資料','未確定'])tr.append(el('th',h));head.append(tr);t.append(head);const tb=el('tbody');for(const a of rows){const tr=el('tr');for(const v of [personLabel(a.p),a.n,a.chars,a.n?(a.chars/a.n).toFixed(1):'—',a.q,a.a,a.proc,a.report,a.unknown])tr.append(el('td',typeof v==='number'?v.toLocaleString('ja-JP'):String(v)));tb.append(tr)}t.append(tb);wrap.append(t);root.append(wrap);return root}
function yearStats(){clear();const g=generation;view.append(el('h2','2025年 議員別発言集計'),el('p','読み込み中…'));Promise.all([getSpeakerIndex(),classification()]).then(([ix,cl])=>{if(g!==generation)return;const entries=[];for(const [date,e] of Object.entries(ix.meetings)){const r=cl.meetings[date];if(!r||r.signature!==e.signature||r.entries.length!==e.turns.length)throw Error('分類DB版不一致');e.turns.forEach((t,i)=>entries.push([t,r.entries[i]]))}view.replaceChildren(el('h2','2025年 議員別発言集計'),statisticView(metrics(ix,entries),'全27会議日・収録範囲'))}).catch(e=>fail(e,g))}
function classifiedRecords(index,m,f,turns,entries,filter){const rows=[];turns.forEach((t,i)=>{if(filter.person.value&&+filter.person.value!==t[3]||filter.role.value&&+filter.role.value!==t[4]||filter.kind.value&&filter.kind.value!==index.roles[t[4]-1].kind)return;let off=t[1];entries[i].forEach(([k,len,n],j)=>{const start=off,end=off+len,text=f.text.slice(start,end);off=end;if(!text.trim()||!filter.visible.has(k))return;rows.push({i,j,k,text,n,start,end,p:index.people[t[3]-1],r:index.roles[t[4]-1],t})})});return rows}
function makeRecords(m,rows,mode,q,f,src){const seen=new Set();const root=el('div',undefined,'record-view mode-'+mode);let container=root;if(mode==='table'){const t=el('table'),h=el('tr');['発言者・役職','区分','本文・原典'].forEach(x=>h.append(el('th',x)));const head=el('thead');head.append(h);container=el('tbody');t.append(head,container);root.append(t)}
 for(const x of rows){const {i,j,k,text,p,r,t}=x,card=el(mode==='table'?'tr':mode==='timeline'?'section':'article',undefined,'rec role-'+k);card.id=j===0?'turn-'+(i+1):'turn-'+(i+1)+'-'+j;card.dataset.turn=String(i+1);let name=el('div',undefined,'rec-name');name.append(el('strong',p.name),el('span',r.name,'muted'));const tag=el('span',labels[k],'rec-tag'),body=el('div',undefined,'rec-body body');if(src&&f){appendLayoutContent(body,m,f,x.start,x.end,src,seen,q);if(body.querySelector('.original-layout'))card.classList.add('has-layout')}else highlighted(body,text.trim(),q);const foot=el('div',undefined,'speech-source');foot.append(link('PDF '+t[5]+(t[6]===t[5]?'':'〜'+t[6])+'ページ',m.url+'#page='+t[5]));const a=el('a','発言リンク');a.href=turnUrl(m,i+1,t[5],mode)+'&stats='+((new URLSearchParams(location.search).get('stats')==='hide')?'hide':'show');foot.append(a);if(mode==='table'){const cell1=el('td'),cell2=el('td'),cell3=el('td');cell1.append(name);cell2.append(tag);cell3.append(body,foot);card.append(cell1,cell2,cell3)}else{card.append(name,tag,body,foot)}container.append(card)}
 return root}
function storedZip(files){
 const utf8=new TextEncoder();
 const chunks=[],directory=[];
 let offset=0,centralSize=0;
 const buffer=n=>{const a=new Uint8Array(n);return [a,new DataView(a.buffer)]};
 for(const [path,contents] of Object.entries(files)){
  const name=utf8.encode(path),data=utf8.encode(contents);
  let crc=-1;
  for(const byte of data){
   crc^=byte;
   for(let bit=0;bit<8;bit++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  crc=(crc^-1)>>>0;
  const [local,l]=buffer(30),[entry,e]=buffer(46);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(12,33,true);
  l.setUint32(14,crc,true);l.setUint32(18,data.length,true);l.setUint32(22,data.length,true);l.setUint16(26,name.length,true);
  e.setUint32(0,0x02014b50,true);e.setUint16(4,20,true);e.setUint16(6,20,true);e.setUint16(14,33,true);
  e.setUint32(16,crc,true);e.setUint32(20,data.length,true);e.setUint32(24,data.length,true);
  e.setUint16(28,name.length,true);e.setUint32(42,offset,true);
  directory.push(entry,name);centralSize+=entry.length+name.length;
  chunks.push(local,name,data);offset+=local.length+name.length+data.length;
 }
 const [end,v]=buffer(22),count=Object.keys(files).length;
 v.setUint32(0,0x06054b50,true);v.setUint16(8,count,true);v.setUint16(10,count,true);
 v.setUint32(12,centralSize,true);v.setUint32(16,offset,true);
 return new Blob([...chunks,...directory,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
function makeWord(m,rows,stats,font){const esc=s=>String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');const para=(s,b=false)=>'<w:p><w:pPr><w:spacing w:after="100"/></w:pPr><w:r><w:rPr>'+(b?'<w:b/>':'')+'<w:rFonts w:eastAsia="Yu Gothic"/><w:sz w:val="'+Math.round(font*1.5)+'"/></w:rPr>'+String(s).split(/\r?\n/).map(x=>'<w:t xml:space="preserve">'+esc(x)+'</w:t>').join('<w:br/>')+'</w:r></w:p>';const pp=[para('中城村議会 '+m.title+' '+m.date,true),para('非公式公開見本・PDF抽出テキスト・自動分類'),para(m.url)];if(stats){pp.push(para('議員別発言集計',true),para(metricNotice));for(const r of stats)pp.push(para(personLabel(r.p)+'：'+r.n+'回 / '+r.chars+'文字 / 平均 '+(r.n?(r.chars/r.n).toFixed(1):'—')+'文字'))}for(const r of rows)pp.push(para(r.p.name+' '+r.r.name+' ｜ '+labels[r.k]+' ｜ PDF '+r.t[5]+'〜'+r.t[6]+'ページ',true),para(r.text.trim()));return storedZip({'[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>','_rels/.rels':'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>','word/document.xml':'<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+pp.join('')+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900"/></w:sectPr></w:body></w:document>'})}
function downloadWord(m,rows,stats,font){const url=URL.createObjectURL(makeWord(m,rows,stats,font)),a=el('a');a.href=url;a.download='中城村議会_'+m.date+'.docx';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}
async function classifiedMeeting(m,target,q,targetTurn,requestedMode){
 clear();const g=generation;try{
 const pp=await pages(m);if(g!==generation)return;
 view.append(button('会期一覧へ',home),el('h2',m.title+'　第'+m.day+'日目'),el('p',m.date+'　PDF '+m.start+'～'+m.end+'ページ'),link('公式原本',m.url+'#page='+m.start));
 const toolbar=el('div',undefined,'controls no-print'),sub=el('div',undefined,'controls no-print'),filters=el('div',undefined,'no-print'),notice=el('p','','muted'),statsBox=el('div'),out=el('div');view.append(toolbar,sub,notice,filters,statsBox,out);
 const valid=[...modes.map(x=>x[0]),'normal','raw','layout'];const params=new URLSearchParams(location.search);
 let saved='line',savedStats='show',font=16;try{saved=localStorage.getItem('hdi-min-display-v2')||'line';savedStats=localStorage.getItem('hdi-min-stats-v2')||'show';font=Number(localStorage.getItem('hdi-min-font-v2'))||16}catch{}
 font=Math.max(12,Math.min(24,font));let mode=valid.includes(requestedMode)?requestedMode:requestedMode==='list'?'minutes':valid.includes(saved)?saved:'line';
 let statsOn=(['show','hide'].includes(params.get('stats'))?params.get('stats'):savedStats)!=='hide';
 const btns={};const index=await getSpeakerIndex(),cl=await classification();if(g!==generation)return;
 const f=flow(pp,m.url),turns=verifiedTurns(index,m,f),entries=assertClassification(cl,index,m,turns,f);const lix=await layoutIndex().catch(()=>null);if(g!==generation)return;const baseSrc=layoutSource(lix,m.url);const tablePages=await getTablePages(m.url,pp.map(p=>p.p)).catch(()=>null);if(g!==generation)return;const src=baseSrc?{...baseSrc,structured:tablePages||{}}:null;
 const filter=speakerControls(index,turns,draw);filter.visible=new Set(Object.keys(labels));filters.append(filter.filter);const cat=el('div',undefined,'controls category-filters');filters.append(cat);
 for(const [k,label] of Object.entries(labels)){const l=el('label'),c=el('input');c.type='checkbox';c.checked=true;c.onchange=()=>{if(c.checked)filter.visible.add(k);else filter.visible.delete(k);draw()};l.append(c,document.createTextNode(label));cat.append(l)}
 const metricRows=metrics(index,turns.map((t,i)=>[t,entries[i]]));let activeRows=[];
 function syncURL(){const p=new URLSearchParams({date:m.date,display:mode,stats:statsOn?'show':'hide'});if(target)p.set('page',String(target));if(targetTurn)p.set('turn',String(targetTurn));return location.pathname+'?'+p}
 const statsButton=button('',()=>{statsOn=!statsOn;try{localStorage.setItem('hdi-min-stats-v2',statsOn?'show':'hide')}catch{}history.replaceState(null,'',syncURL());draw()});
 const fontSelect=optionSelect('文字サイズ','文字サイズ',[12,14,16,18,20,22,24].map(n=>[n,n+'px']));fontSelect.value=String(font);fontSelect.onchange=()=>{font=Number(fontSelect.value)||16;try{localStorage.setItem('hdi-min-font-v2',String(font))}catch{}draw()};
 const share=button('この表示でURLをコピー',async()=>{const url=new URL(syncURL(),location.href).href;try{await navigator.clipboard.writeText(url);share.textContent='URLをコピーしました'}catch{window.prompt('共有URL',url)}});
 let showPages=false,zoomTables=false;const pageInfo=button('原本ページ情報',()=>{showPages=!showPages;out.classList.toggle('layout-show-pages',showPages);pageInfo.setAttribute('aria-pressed',String(showPages))});const zoomTablesButton=button('表を拡大',()=>{zoomTables=!zoomTables;out.classList.toggle('layout-zoom-all',zoomTables);zoomTablesButton.textContent=zoomTables?'表を全体表示':'表を拡大';zoomTablesButton.setAttribute('aria-pressed',String(zoomTables))});sub.append(pageInfo,zoomTablesButton);
 const word=button('Word（.docx）',()=>{if(!tablePages&&src){window.alert('表DB未取得のため、表を保持したWord出力ができません。再読み込みしてください。');return}downloadStructuredWord(m,activeRows,statsOn?metricRows:null,font,src,f,mode,pp)});const pdf=button('印刷・PDF保存',()=>printWithLayouts(out));sub.append(statsButton,fontSelect,share,word,pdf);
 function draw(scroll=false){if(g!==generation)return;
  for(const [key,b] of Object.entries(btns)){b.classList.toggle('active',mode===key);b.setAttribute('aria-pressed',String(mode===key))}
  statsButton.textContent='議員別発言集計：'+(statsOn?'表示中':'非表示');statsButton.setAttribute('aria-pressed',String(statsOn));statsBox.replaceChildren(...(statsOn?[statisticView(metricRows,'この会議日の議員別発言集計')]:[]));
  const original=['normal','raw','layout'].includes(mode);filters.hidden=original;out.style.fontSize=font+'px';out.classList.toggle('layout-original-mode',mode==='raw');out.classList.toggle('layout-show-pages',showPages||mode==='raw');out.classList.toggle('layout-zoom-all',zoomTables);out.classList.toggle('layout-compact',mode!=='raw');out.classList.toggle('db-tables',mode!=='raw');
  const picked=original?{person:{value:''},kind:{value:''},role:{value:''},visible:new Set(Object.keys(labels))}:filter;
  activeRows=classifiedRecords(index,m,f,turns,entries,picked);filter.status.textContent=new Set(activeRows.map(x=>x.i)).size+' / '+turns.length+' 発言者区間（分類部分 '+activeRows.length+'件）';
  notice.textContent=(src?'表・新旧対照表は原本の罫線・列を保ち、ページ番号と余白を省いて連続表示します。原本は「原本ページ情報」で確認できます。Word・PDFでは表をセルとして出力します。自動復元された表は原本と照合できます。 ':'原本レイアウト未取得：公式PDFをご確認ください。 ')+(original?'原文表示。Wordは全発言者区間を分類付きで出力します。':'発言内容の自動分類。役職と内容を分離し、未確定の発言は集計外。Wordは現在の表示条件、PDFは現在の画面を出力します。');
  if(original)out.replaceChildren(...(mode==='layout'?[layoutGallery(m,src,pp,q)]:mode==='normal'?[src?layoutContinuous(m,f,src,q,target):continuous(pp,m.url,q,target,'normal')]:pp.map(p=>layoutCard(src,m,p.p,true,q)||page(p,m.url,'raw',q))));
  else{out.replaceChildren();if(!filter.person.value&&!filter.role.value&&!filter.kind.value&&filter.visible.size===Object.keys(labels).length&&turns[0]?.[0]>0){const pre=el('details');pre.append(el('summary','出席者・議事日程等'),el('div',f.text.slice(0,turns[0][0]),'body'));out.append(pre)}out.append(makeRecords(m,activeRows,mode,q,f,src))}
  if(scroll){const n=targetTurn||(target?turns.findIndex(t=>t[5]<=target&&t[6]>=target)+1:0);if(target&&document.getElementById('p'+target))document.getElementById('p'+target)?.scrollIntoView();else if(n)out.querySelector('[data-turn="'+n+'"]')?.scrollIntoView()}
 }
 for(const [k,label] of [...modes,['normal','連続本文'],['raw','原文の改行表示'],['layout','表・新旧対照表（連続）']]){btns[k]=button(label,()=>{mode=k;try{localStorage.setItem('hdi-min-display-v2',k)}catch{}history.replaceState(null,'',syncURL());draw(true)});toolbar.append(btns[k])}draw(true);
 }catch(e){if(g===generation){view.append(el('p','分類DBを読み込めません。'+e.message,'note'),button('従来の表示へ',()=>legacyMeeting(m,target,q,targetTurn,'normal')))}}
}
