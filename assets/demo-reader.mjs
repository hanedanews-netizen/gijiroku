import {cleanPages,appendLayout} from './minutes-layout.mjs?v=2';
import {setupTables,insertTables} from './table-layout.mjs?demo=26';
import {readingFlow} from './reading-flow.mjs?v=1';
import './seat-identity.js?v=20261226-seat4';
import './transcript-views.js?v=20261225-bubble';
import {splitSpeeches,speakerCounts,inspectSpeakers,speakerNotice} from './demo-speakers.mjs?v=source3';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const {minutes:modes,normalize,render:renderViews}=globalThis.HDITranscriptViews;
const format=n=>Number(n).toLocaleString('ja-JP');
export function mountReader(m,body,controls){
 if(!document.querySelector('link[data-hdv]')){const css=el('link');css.rel='stylesheet';css.href=new URL('transcript-views.css?v=20261226-contrast',import.meta.url).href;css.dataset.hdv='1';document.head.append(css);}
 const text=m.text,parsed=m.unverified?{speechCount:0,blocks:[]}:m.sourceBlocks?{blocks:m.sourceBlocks,speechCount:m.sourceBlocks.filter(x=>x.type==='speech').length,ambiguous:false}:splitSpeeches(text,{council:m.seatContext?.council||m.council||m.layoutKey?.slice(0,5),pdf:m.ext==='pdf'||/\.pdf$/i.test(m.file||'')});
 const inspection=m.unverified?null:inspectSpeakers(text,{},parsed);
 // Keep uncertain records in source order. Paragraphs are not attributed to speakers.
 if(!parsed.speechCount){
  let start=0;
  parsed.blocks=[];
  function push(end){
   if(end>start)parsed.blocks.push({start,headerEnd:start,end,type:'unknown'});
   start=end;
  }
  for(const hit of text.matchAll(/^[^\n]*\n/gm)){
   const end=hit.index+hit[0].length;
   if(/^[ \t　]*[○〇◯●◎◆]/u.test(hit[0])&&text.slice(start,hit.index).trim())push(hit.index);
   if((/^[ \t　]*\r?\n$/.test(hit[0])&&text.slice(start,end).trim())||
      (end-start>=240&&/[。！？][」』）)]*\s*$/u.test(hit[0])))push(end);
  }
  push(text.length);
 }
 parsed.blocks=globalThis.HDISeatIdentity.resolve(parsed.blocks,m.seatContext||{});
 const validDiffs=(m.trainingDiffs||[]).map((d,i)=>({...d,index:i})).filter(d=>Number.isInteger(d.start)&&Number.isInteger(d.end)&&d.start>=0&&d.end>=d.start&&d.end<=text.length&&text.slice(d.start,d.end)===d.actual).sort((a,b)=>a.start-b.start);
 let preferred='standard';
 try{preferred=localStorage.getItem('hdi-mode')||preferred}catch{}
 let marks=new Map(),params=new URLSearchParams(location.search),mode=normalize(params.get('mode')||preferred),hide=params.get('hide')==='1',large=params.get('large')==='1',counts=params.get('counts')==='1';
 const root=el('div',null,'hdi-reader'), toolbar=el('div',null,'hdi-reader-toolbar'), group=el('div',null,'hdi-reader-modes');group.setAttribute('role','group');group.setAttribute('aria-label','表示形式');
 const btns=new Map();
 function updateURL(){const u=new URL(location.href);u.searchParams.set('mode',mode);for(const [key,val] of [['hide',hide],['large',large],['counts',counts]]){if(val)u.searchParams.set(key,'1');else u.searchParams.delete(key);}history.replaceState(null,'',u.href);}
 for(const [key,label] of modes){const b=el('button',label);b.type='button';b.onclick=()=>{mode=key;try{localStorage.setItem("hdi-mode",key)}catch{}updateURL();render();};btns.set(key,b);group.append(b);}
 toolbar.append(el('strong','表示形式'),group);
 function toggler(label,get,set){const l=el('label',null,'hdi-reader-toggle'),b=el('input');b.type='checkbox';b.checked=get();b.onchange=()=>{set(b.checked);updateURL();render();};l.append(b,document.createTextNode(' '+label));toolbar.append(l);return b;}
 const hideToggle=toggler('進行記録を折りたたむ',()=>hide,v=>hide=v);
 const largeToggle=toggler('文字拡大',()=>large,v=>large=v);
 const countToggle=toggler('発言文字数',()=>counts,v=>counts=v);
 const print=el('button','印刷');print.type='button';print.onclick=()=>window.print();toolbar.append(print);
 const note=el('p',null,'hdi-demo-meta hdi-reader-note'),summary=el('div',null,'hdi-reader-counts'),transcript=el('div');root.append(toolbar,note,summary,transcript);
 if(inspection){
  root.dataset.speakerAudit=JSON.stringify(inspection);
  const pending=parsed.blocks.filter(b=>['conflict','role-conflict','unresolved'].includes(b.identityStatus));
  if(pending.length){
   const note=el('details');note.append(el('summary','議席番号・役職と氏名の照合保留 '+pending.length+'件'));
   for(const b of pending.slice(0,20))note.append(el('p',text.slice(b.start,b.headerEnd)));
   root.append(note);
  }
  if(inspection.issues.length||inspection.fields.length){
   const info=el('details');info.append(el('summary',speakerNotice(inspection)));
   for(const pos of [...inspection.fields,...inspection.issues].slice(0,30))info.append(el('p',text.slice(pos,pos+60)));
   root.insertBefore(info,summary);
  }
 }
 const tableState=setupTables(m,root,transcript,render);
 function range(start,end,kind='unknown'){
  const span=el('span',null,'hdi-reader-source');span.dataset.sourceChunk='1';let at=start;
  // Preserve original offsets for the correction exercise and raw mode.
  if(mode!=='raw'&&!validDiffs.length){
   const flow=value=>readingFlow(value,kind==='speech');
   if(kind!=='procedure'&&insertTables(tableState,span,start,end,text,flow))return span;
   const value=text.slice(start,end);
   appendLayout(span,kind==='speech'?flow(value):cleanPages(value));
   return span;
  }
  for(const d of validDiffs){
   const zero=d.start===d.end;
   if(zero?!(d.start>=start&&(d.start<end||end===text.length&&d.start===end)):d.end<=start||d.start>=end)continue;
   const from=Math.max(start,d.start),to=Math.min(end,d.end);
   if(from<at)continue;
   span.append(document.createTextNode(text.slice(at,from)));
   const mark=el('mark',text.slice(from,to),'hdi-demo-diff');mark.title='原文：'+d.expected+'｜試験用の誤記';if(zero)mark.setAttribute('aria-label','原文から削除された試験箇所');span.append(mark);
   if(!marks.has(d.index))marks.set(d.index,mark);
   at=to;
  }
  span.append(document.createTextNode(text.slice(at,end)));return span;
 }
 function countTable(){
  summary.replaceChildren();summary.hidden=!counts||!parsed.speechCount;if(summary.hidden)return;
  const table=el('table'),thead=el('thead'),tr=el('tr');for(const t of ['発言者・役職（自動抽出）','発言数','本文文字数'])tr.append(el('th',t));thead.append(tr);table.append(thead);const tb=el('tbody');
  for(const row of speakerCounts(text,parsed.blocks)){const r=el('tr');r.append(el('td',row.speaker+(row.speaker===row.role?'':'（'+row.role+'）')),el('td',format(row.count)),el('td',format(row.characters)));tb.append(r);}table.append(tb);summary.append(el('h3','発言文字数（自動分類・見出しを除く）'),table);
 }
 function render(){
  marks=new Map();transcript.replaceChildren();transcript.className='hdi-reader-transcript hdi-common-view hdi-reader-'+mode+(large?' hdi-reader-large':'');for(const [key,b] of btns)b.setAttribute('aria-pressed',String(mode===key));
  hideToggle.checked=hide;largeToggle.checked=large;countToggle.checked=counts;hideToggle.disabled=mode==='raw'||!parsed.blocks.some(b=>b.type==='procedure');countToggle.disabled=!parsed.speechCount;
  note.textContent=m.unverified?'OCRまたは未収録ページを含むため、話者を割り当てず本文を区切って表示します。公式原本と照合してください。':parsed.ambiguous?'PDFの段組みで発言順を安全に確認できないため、発言者を割り当てず抽出本文を表示します。公式原本をご確認ください。':parsed.speechCount?format(parsed.speechCount)+'発言を自動抽出（候補）。話者の確定・発言順、PDFの段組みは公式原本で確認してください。原文抽出では登録本文の全体を確認できます。':'発言者の目印を確実に判別できなかったため、話者を割り当てず本文を区切って表示します。';
  if(parsed.blocks.some(b=>b.seatNumber))note.textContent+=' 議席番号は発言当時の表記を保持し、氏名が未確定の場合は番号のまま表示します。';
  countTable();
  if(mode==='raw'){const pre=el('pre',null,'hdi-demo-body hdi-reader-raw-body');pre.append(range(0,text.length));transcript.append(pre);return;}
  // Each source range is inserted as a DOM node, never interpolated as markup.
  // Shared layouts can rearrange metadata but preserve source order and exact text.
  const slots=[];
  const slot=node=>'<span data-hdv-slot="'+(slots.push(node)-1)+'"></span>';
  const rows=parsed.blocks.map(b=>({...b,roleOriginal:b.role,role:b.type==='procedure'?'procedure':b.type==='speech'?(b.side==='executive'?'official':b.side==='assembly'?'member':'unknown'):'unknown'}));
  const head=x=>{if(x.type!=='speech')return x.type==='procedure'?'進行記録':'本文';const structured=mode==='standard'||mode==='line';const knownName=x.personName||x.name; if(!x.seatNumber&&!x.roleResolved&&!(structured&&knownName)){const plain=el('span',null,'hdv-name');plain.append(range(x.start,x.headerEnd));return slot(plain);}const box=el('span',null,structured?'hdv-name hdv-speaker-detail':'hdv-name');box.append(el('strong',structured&&knownName?knownName:x.displaySpeaker));const source=el('small','（原文：','hdi-demo-meta');source.append(range(x.start,x.headerEnd),document.createTextNode('）'));box.append(source);if(x.identityStatus==='role-verified')box.append(el('small',' 当日の公式委員会資料で照合','hdi-demo-meta'));if(x.identityStatus==='demo-reviewed')box.append(el('small',' 試験割当による氏名表示（公式未確認）','hdi-demo-meta'));if(x.identityStatus==='same-day-candidate')box.append(el('small',' 同日原本の氏名併記から照合した候補','hdi-demo-meta'));if(x.identityStatus==='conflict')box.append(el('small',' 番号・氏名の不一致あり','hdi-demo-meta'));return slot(box);};
  const content=x=>{
   const node=range(x.type==='speech'?x.headerEnd:x.start,x.end,x.type);
   if(x.type==='procedure'&&hide){const d=el('details',null,'hdi-reader-procedure');d.append(el('summary','進行記録（開く）'),node);return slot(d);}
   return slot(node);
  };
  const tag=x=>x.type==='speech'?((mode==='standard'||mode==='line')&&x.roleOriginal&&(x.name||x.personName||x.seatNumber||x.roleResolved)?slot(el('span',x.roleOriginal,'recordtag')):'')+'<span class="recordtag">'+(x.side==='executive'?'執行部側':x.side==='assembly'?'議会側':'役職・発言者候補')+'</span>':'';
  transcript.innerHTML=renderViews(mode,rows,{meta:()=>'',src:()=>'',tag,h:x=>x.type==='speech'?'<h3>'+head(x)+'</h3>':'',p:x=>'<div class="recordtext">'+content(x)+'</div>',jumpAttr:x=>' data-origin="'+x.start+'" data-block-type="'+x.type+'"',content,label:head,date:()=> '—'});
  if(params.has('speech')&&/^\d+$/.test(params.get('speech'))){
   const target=transcript.querySelector('[data-origin="'+params.get('speech')+'"]');
   if(target){target.style.outline='3px solid #008174';requestAnimationFrame(()=>target.scrollIntoView({block:'center'}))}
   else note.textContent+=' 該当発言の位置が変わりました。原本をご確認ください。';
  }
  for(const placeholder of transcript.querySelectorAll('[data-hdv-slot]'))placeholder.replaceWith(slots[Number(placeholder.dataset.hdvSlot)]);

 }
 if(m.registeredMismatch){
  const warn=el('aside',null,'hdi-demo-warning');warn.append(el('strong','誤記を含む試験データ｜公式原本とは異なります'),el('p','あなたが選んだ訂正内容を意図的に残しています。公式議事録の誤りを示すものではありません。'));const list=el('ol');
  for(const [i,d] of (m.trainingDiffs||[]).entries()){const li=el('li','原文：'+d.expected+' → 試験本文：'+(d.actual||'（削除）'));if(validDiffs.some(f=>f.index===i)){const btn=el('button','本文の該当箇所を表示');btn.type='button';btn.onclick=()=>{const mark=marks.get(i);if(mark){const fold=mark.closest('details');if(fold)fold.open=true;mark.scrollIntoView({block:'center'});}};li.append(btn);}list.append(li);}warn.append(list);body.append(warn);
 }
 if(parsed.speechCount){
  const jump=el('input');jump.type='search';jump.placeholder='本文内を検索';jump.setAttribute('aria-label','本文内を検索')
  const counter=el('span','');counter.setAttribute('role','status')
  let last=-1
  function move(direction){
   let nodes=Array.from(transcript.querySelectorAll('[data-origin]'))
   let word=jump.value.trim()
   let hits=nodes.filter(n=>word?n.textContent.includes(word):n.dataset.blockType==='speech')
   if(!hits.length){counter.textContent='該当なし';return}
   let i=hits.findIndex(x=>+x.dataset.origin===last)
   const next=i<0?(direction>0?0:hits.length-1):(i+direction+hits.length)%hits.length
   nodes.forEach(n=>n.style.outline='')
   let x=hits[next];x.style.outline='3px solid #087668';last=+x.dataset.origin;x.scrollIntoView({block:'center'})
   counter.textContent=(next+1)+' / '+hits.length
   let u=new URL(location.href);u.searchParams.set('speech',last);params.set('speech',last);history.replaceState(null,'',u.href)
  }
  let before=el('button','前の発言'),after=el('button','次の発言')
  before.type=after.type='button';before.onclick=()=>move(-1);after.onclick=()=>move(1)
  jump.oninput=()=>{last=-1;counter.textContent=''}
  jump.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();move(1)}}
  toolbar.append(jump,before,after,counter)
 }
 body.append(controls,root);render();
}
