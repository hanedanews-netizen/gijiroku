import {mountReader} from './demo-reader.mjs?v=20261224-reader';
const host=document.querySelector('#archive'), fallback=document.querySelector('#archive-fallback');
const e=(tag,text,cls)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;if(cls)x.className=cls;return x;};
const a=(text,href,cls)=>{const x=e('a',text,cls);x.href=href;return x;};
const ext=(text,href)=>{const x=a(text,href,'source');x.target='_blank';x.rel='noopener noreferrer';return x;};
const button=(text,fn,cls='outline')=>{const b=e('button',text,cls);b.type='button';b.onclick=fn;return b;};
const code=host?.dataset.council;
const continuousReader=code==='12426'||code==='47328';
// Remove only standalone printed page numbers at a physical PDF page boundary.
// Keep table of contents and numbers inside an actual statement unchanged.
function stripPrintedPageNumber(text){
 const lines=text.split(/\r?\n/);const indices=lines.map((l,i)=>l.trim()?i:-1).filter(i=>i>=0);
 const isFooter=l=>/^\s*[-－―ー‐−–—ｰ一─━]\s*[0-9０-９](?:[0-9０-９\s]{0,5})\s*[-－―ー‐−–—ｰ一─━]\s*$/u.test(l);
 for(const i of new Set([indices[0],indices.at(-1)]))if(i!==undefined&&isFooter(lines[i]))lines[i]='';
 return lines.join('\n');
}
// Join only an unindented continuation of a speech across physical page breaks.
// A new speaker, an indented paragraph, headings, and page-front matter retain their breaks.
function continuousText(pages){
 let result='',seenSpeech=false;
 const speaker=/^\s*[○〇◯●]\s*(?:[^\s]{0,24}(?:議長|議員|委員長|村長|町長|市長|教育長|課長|部長|主幹|局長|次長|係長|室長|参事|参与|長)|[0-9０-９]{1,3}番)(?:[\s（(]|$)/mu;
 const structural=/^(?:[\s　]|[○〇◯●◎◇◆■□]|(?:議事日程|日程第|開会|開議|休憩|再開|散会|閉会|出席議員|欠席議員|会議録|議会事務局|議案第|承認第|認定第|報告第|請願第|陳情第|第\s*[0-9０-９一二三四五六七八九十]+\s*[号項節条章]|記\s*$)|[（(][0-9０-９一二三四五六七八九十]+[）)]|[0-9０-９]+[.．、])/u;
 for(const p of pages){
  const text=p.text.replace(/^(?:[ \t　]*\r?\n)+/u,'').trimEnd();
  if(!text){if(p.status==='missing'){result+=(result?'\n':'')+'［文字情報を確認できない箇所：公式原本をご確認ください］';seenSpeech=false;}continue;}
  const first=text.split(/\r?\n/,1)[0],last=result.split(/\r?\n/).at(-1)||'';
  const previousStructural=/^(?:\s*[○〇◯●◎◇◆■□]|\s*(?:日程第|議事日程|議案第|承認第|認定第|報告第|請願第|陳情第|出席議員|欠席議員))/u.test(last);
  // A long speaker line can itself continue; preserve the break for a short standalone heading.
  const join=seenSpeech&&!structural.test(first)&&(!previousStructural||last.trim().length>=20);
  result+=(result?(join?'':'\n'):'')+text;
  if(speaker.test(text))seenSpeech=true;
 }
 return result;
}
const base=new URL('../'+code+'/',import.meta.url);
const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
const termsFrom=q=>q.normalize('NFKC').trim().split(/\s+/u).map(norm).filter(Boolean).slice(0,12);
const dataCache=new Map(),bundleCache=new Map();
const params=new URLSearchParams(location.search);
let manifest;
async function loadManifest(){
 const r=await fetch(new URL('archive/index.json',base),{credentials:'omit'});if(!r.ok)throw Error('会議録索引の読込に失敗しました。');
 const m=await r.json();
 if(m.council!==code||!Array.isArray(m.records)||m.records.some(x=>!/^([a-f0-9]{20})$/.test(x.id)||!/^202[3-5]$/.test(String(x.year))))throw Error('会議録索引の形式が不正です。');
 return m;
}
async function readCompressed(path){
 const response=await fetch(new URL(path,base),{credentials:'omit'});
 if(!response.ok)throw Error('本文の読込に失敗しました。');
 let b=new Uint8Array(await response.arrayBuffer());
 if(b[0]===31&&b[1]===139){
  if(typeof DecompressionStream==='undefined')throw Error('このブラウザでは圧縮本文の展開に対応していません。');
  b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 }
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b));
}
async function loadDocument(r){
 if(!r.available)throw Error('本文がまだ準備できていません。');
 if(!dataCache.has(r.id)){
  dataCache.set(r.id,(async()=>{
   let d;
   if(r.bundle){
    if(!/^bundle-[a-f0-9]{20}\.json\.gz$/.test(r.bundle))throw Error('本文パックの形式が不正です。');
    if(!bundleCache.has(r.bundle))bundleCache.set(r.bundle,readCompressed('archive/'+r.bundle).catch(err=>{bundleCache.delete(r.bundle);throw err;}));
    const bundle=await bundleCache.get(r.bundle);d=bundle.documents?.find(x=>x.id===r.id);
   }else d=await readCompressed('archive/'+r.id+'.json.gz');
   if(!d||d.id!==r.id||d.sourceSha!==r.sha256||!Array.isArray(d.pages)||d.pages.length!==r.pages||d.pages.some(p=>typeof p.text!=='string'||!Number.isInteger(p.number)))throw Error('原本照合情報が一致しません。');
   if(continuousReader)d={...d,pages:d.pages.map(p=>({...p,text:stripPrintedPageNumber(p.text)}))};
   return d;
  })().catch(err=>{dataCache.delete(r.id);throw err;}));
 }
 return dataCache.get(r.id);
}
function label(r){
 return !r.available?'原本のみ・本文準備中':r.status==='ocr'?'OCR本文（未校正）':r.status==='partial'?'一部読取不可・原本参照':r.status==='attention'?'機械抽出・要原本確認':r.sourceType==='html'?'公式Web本文':r.sourceType==='word'?'公式Word文字抽出':'PDF文字抽出';
}
const kind=r=>r.kind||(/委員会|全員協議会/.test(r.title)?'委員会':r.title.includes('臨時会')?'臨時会':r.title.includes('定例会')?'定例会':'会議録');
const unit=r=>r.sourceType==='html'?'掲載開始頁':r.sourceType==='word'?'変換ページ':'ページ';
const sourceLabel=r=>r.sourceType==='html'?'公式Web本文':r.sourceType==='word'?'公式Word':'公式PDF';
const originalURL=r=>r.url;
function readerURL(r,page){
 const u=new URL('reader/',base);u.searchParams.set('id',r.id);if(page&&!continuousReader)u.searchParams.set('page',page);return u.href;
}
function row(r,hits=null){
 const article=e('article',null,'record archive-record'),left=e('div');
 left.append(e('span',r.year+'年','date'),e('span',kind(r),'tag'));
 const h=e('h3');h.append(r.available?a(r.title,readerURL(r)):ext(r.title,r.url));left.append(h,e('small',label(r)+(r.available?' ｜ '+r.pages.toLocaleString('ja-JP')+(r.sourceType==='html'?'掲載区分':'ページ')+' ｜ '+r.characters.toLocaleString('ja-JP')+'字':'')+(hits!==null?(hits.length?' ｜ 本文に一致':' ｜ 会議名に一致'):'')));
 if(hits?.length&&!continuousReader){
  const p=e('p',null,'archive-hits');p.append(document.createTextNode('該当ページ：'));
  for(const n of hits.slice(0,12))p.append(a(n+unit(r),readerURL(r,n),'archive-page-link'));
  if(hits.length>12)p.append(e('span',' ほか'+(hits.length-12)+'ページ'));
  left.append(p);
 }
 const links=e('div',null,'archive-record-actions');if(r.available)links.append(a('本文を見る',readerURL(r),'hdi-demo-button'));links.append(ext(sourceLabel(r)+' ↗',originalURL(r)));
 article.append(left,links);return article;
}
function coverage(r){
 const baseText=r.sourceType==='html'?'公式議会サイトの公開Web本文の閲覧・検索用複製です。各区分に原本の掲載開始頁を表示します（区分の全発言がそのページ内に収まるとは限りません）。正確な内容は公式Web本文をご確認ください。':r.sourceType==='word'?'公式Wordを表示用PDFに変換し、テキスト抽出しました。変換ページは公式Wordの印刷ページと異なる場合があります。正確な内容は公式Wordをご確認ください。':'公式議会サイトの公開PDFから機械抽出した非公式の閲覧・検索用本文です。原本の伏字・非掲載箇所は補完していません。最終確認には公式PDFをご利用ください。';
 if(r.status==='ocr')return baseText+' 画像PDFのOCR結果を含み、文字の誤認識や欠落があり得ます。発言者への自動割り当ては行いません。';
 if(r.status==='partial')return baseText+' 一部のページに文字情報がない、または読み取りが不十分な箇所があります。'+(r.ocrPages?' OCR結果は未校正です。':'');
 if(r.status==='attention')return baseText+' 抽出順・文字化け・伏字等の確認が必要な箇所を含みます。';
 return baseText;
}
function searchView(){
 const yearFixed=host.dataset.year||'',rows=manifest.records.filter(r=>!yearFixed||String(r.year)===yearFixed);
 let active=0;
 host.replaceChildren(e('h2',yearFixed?'会議録一覧・全文検索':'3年分の会議録・全文検索'));
 const notice=e('p','会議名や本文を検索できます。画像PDFのOCR本文・一部未収録の資料は区別して表示します。正確な内容は公式原本でご確認ください。','muted');
 const form=e('form',null,'filters archive-filters'),labelQ=e('label','キーワード（本文・会議名）'),input=e('input');input.type='search';input.placeholder='例：補正予算、学校';input.maxLength=200;input.value=(params.get('q')||'').slice(0,200);labelQ.append(input);
 const labelY=e('label','掲載年'),select=e('select');for(const y of (yearFixed?[yearFixed]:['','2023','2024','2025'])){const o=e('option',y||'すべて');o.value=y;select.append(o);}labelY.append(select);
 if(!yearFixed&&['2023','2024','2025'].includes(params.get('year')))select.value=params.get('year');
 const labelK=e('label','会議種別'),kindSel=e('select');for(const k of ['','定例会','臨時会','委員会','会議録']){const o=e('option',k||'すべて');o.value=k;kindSel.append(o);}labelK.append(kindSel);
 const go=e('button','検索');go.type='submit';go.className='outline';
 const reset=button('解除',()=>{input.value='';if(!yearFixed)select.value='';kindSel.value='';run();});
 form.append(labelQ,labelY,labelK,go,reset);
 const status=e('p',null,'archive-status');status.setAttribute('role','status');const list=e('div',null,'archive-list');
 const cover=e('p',null,'muted');const allAvailable=rows.filter(r=>r.available).length;cover.textContent='掲載 '+rows.length+'件 ｜ 本文検索対象 '+allAvailable+'件 ｜ 原本案内のみ '+(rows.length-allAvailable)+'件';
 host.append(notice,form,cover,status,list);
 function paint(results,failed,unavailable,term){
  list.replaceChildren(...results.map(x=>row(x.r,x.hits)));
  if(!results.length)list.append(e('p','該当する会議録がありません。'));
  status.textContent=results.length+'件'+(term?'の検索結果':'')+(failed?' ｜ '+failed+'件の本文取得失敗': '')+(term&&unavailable?' ｜ '+unavailable+'件は本文未収録（会議名のみ検索）':'');
 }
 async function run(){
  const runId=++active,q=input.value.trim(),terms=termsFrom(q);
  const candidates=rows.filter(r=>(!select.value||String(r.year)===select.value)&&(!kindSel.value||kind(r)===kindSel.value));
  const url=new URL(location.href);if(q)url.searchParams.set('q',q);else url.searchParams.delete('q');if(!yearFixed&&select.value)url.searchParams.set('year',select.value);else url.searchParams.delete('year');history.replaceState(null,'',url.href);
  if(!terms.length){paint(candidates.map(r=>({r,hits:null})),0,0,false);return;}
  status.textContent='本文を検索しています（0/'+candidates.length+'件）…';list.replaceChildren();let done=0,failed=0,unavailable=0;const result=[];
  for(let i=0;i<candidates.length;i+=8){
   const sub=await Promise.all(candidates.slice(i,i+8).map(async r=>{
    const title=norm(r.title+' '+r.year),titleMatch=terms.every(t=>title.includes(t));
    if(!r.available){unavailable++;return titleMatch?{r,hits:null}:null;}
    try{
     const d=await loadDocument(r),pageText=d.pages.map(p=>norm(p.text)),all=title+' '+pageText.join('');
     if(!terms.every(t=>all.includes(t)))return null;
     const hits=pageText.flatMap((p,i)=>terms.some(t=>p.includes(t))?[d.pages[i].number]:[]);
     return {r,hits};
    }catch{failed++;return titleMatch?{r,hits:null}:null;}
   }));
   if(runId!==active)return;result.push(...sub.filter(Boolean));done+=sub.length;status.textContent='本文を検索しています（'+done+'/'+candidates.length+'件）…';
  }
  if(runId===active)paint(result,failed,unavailable,true);
 }
 form.onsubmit=ev=>{ev.preventDefault();run();};select.onchange=run;kindSel.onchange=run;run();
}
async function detail(){
 const id=params.get('id'),r=manifest.records.find(x=>x.id===id);
 if(!r){host.replaceChildren(e('h1','会議録を選択してください'),a('会議録検索に戻る',new URL('search/',base).href));return;}
 document.title=r.title+'｜'+manifest.name;
 host.replaceChildren(a('← '+r.year+'年の会議録一覧',new URL(r.year+'/',base).href),e('h1',r.title),e('p',manifest.name+' ｜ '+label(r)+(continuousReader?'':' ｜ '+(r.pages||0)+(r.sourceType==='html'?'掲載区分':'ページ')),'hdi-demo-meta'),e('aside',coverage(r),'notice'),ext(sourceLabel(r)+'を見る ↗',originalURL(r)));
 if(!r.available){host.append(e('p','本文の掲載準備中です。公式原本からご覧ください。'));return;}
 const status=e('p','本文を読み込んでいます…');status.setAttribute('role','status');host.append(status);
 try{
  const d=await loadDocument(r);status.textContent=r.characters.toLocaleString('ja-JP')+'字'+(continuousReader?'':' ｜ '+d.pages.length+(r.sourceType==='html'?'掲載区分':'ページ'));
  if(r.ocrPages||r.missingPages)status.textContent+=' ｜ OCR '+r.ocrPages+'ページ・読取不可 '+r.missingPages+'ページ';
  if(continuousReader){
   const u=new URL(location.href);u.searchParams.delete('page');history.replaceState(null,'',u.href);
   const out=e('div');host.append(out);
   const text=continuousText(d.pages);
   if(r.ocrPages||r.missingPages){out.append(e('pre',text,'hdi-demo-body hdi-reader-raw-body'));return;}
   mountReader({text,ext:'pdf',file:r.title+'.pdf',title:r.title},out,e('div'));return;
  }
  const pagebar=e('section',null,'archive-pagebar'),pl=e('label',r.sourceType==='html'?'掲載開始頁を選ぶ ':r.sourceType==='word'?'変換ページを選ぶ ':'原本のページを選ぶ '),sel=e('select');const all=e('option','全ページ');all.value='';sel.append(all);
  for(const p of d.pages){const o=e('option',p.number+unit(r)+(p.status==='ocr'?'（OCR）':p.status==='missing'?'（本文未収録）':p.status==='blank'?'（空白）':''));o.value=String(p.number);sel.append(o);}pl.append(sel);pagebar.append(pl);
  const out=e('div');host.append(pagebar,out);
  const pageParam=params.get('page');if(d.pages.some(p=>String(p.number)===pageParam))sel.value=pageParam;
  function render(){
   const selected=sel.value?d.pages.filter(p=>String(p.number)===sel.value):d.pages;
   const u=new URL(location.href);if(sel.value)u.searchParams.set('page',sel.value);else u.searchParams.delete('page');history.replaceState(null,'',u.href);
   out.replaceChildren();
   // OCR / unrecognized pages must never be presented as confidently attributed speech.
   if(r.ocrPages||r.missingPages||selected.length===1){
    for(const p of selected){const s=e('section',null,'archive-page');s.id='pdf-page-'+p.number;s.append(e('h2','PDF '+p.number+unit(r)+(p.status==='ocr'?'（OCR・未校正）':p.status==='missing'?'（本文未収録）':p.status==='blank'?'（空白）':'')),e('pre',p.text||(p.status==='blank'?'空白ページ':'文字情報を確認できません。公式原本でご確認ください。'),'hdi-demo-body'));out.append(s);}return;
   }
   const text=selected.map(p=>p.text).join('\n\n');
   mountReader({text,ext:r.sourceType==='html'?'html':r.sourceType==='word'?'docx':'pdf',file:r.title+(r.sourceType==='html'?'.html':r.sourceType==='word'?'.docx':'.pdf'),title:r.title},out,e('div'));
  }
  sel.onchange=render;render();
 }catch(err){status.textContent='本文を開けませんでした。'+err.message+' 公式原本をご確認ください。';}
}
if(host){
 try{manifest=await loadManifest();host.hidden=false;if(fallback)fallback.hidden=true;if(host.dataset.mode==='detail')await detail();else searchView();}
 catch(err){host.hidden=false;host.replaceChildren(e('p','本文検索機能を読み込めませんでした。'+err.message,'notice'));if(fallback)fallback.hidden=false;}
}
