import {splitSpeeches,speakerCounts} from './demo-speakers.mjs?v=20261224-reader';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const modes=[['standard','標準'],['line','LINE風'],['card','カード'],['raw','原文抽出']];
const format=n=>Number(n).toLocaleString('ja-JP');
export function mountReader(m,body,controls){
 const text=m.text,parsed=splitSpeeches(text,{pdf:m.ext==='pdf'||/\.pdf$/i.test(m.file||'')});
 const validDiffs=(m.trainingDiffs||[]).map((d,i)=>({...d,index:i})).filter(d=>Number.isInteger(d.start)&&Number.isInteger(d.end)&&d.start>=0&&d.end>=d.start&&d.end<=text.length&&text.slice(d.start,d.end)===d.actual).sort((a,b)=>a.start-b.start);
 let marks=new Map(),params=new URLSearchParams(location.search),mode=modes.some(x=>x[0]===params.get('mode'))?params.get('mode'):'standard',hide=params.get('hide')==='1',large=params.get('large')==='1',counts=params.get('counts')==='1';
 const root=el('div',null,'hdi-reader'), toolbar=el('div',null,'hdi-reader-toolbar'), group=el('div',null,'hdi-reader-modes');group.setAttribute('role','group');group.setAttribute('aria-label','表示形式');
 const btns=new Map();
 function updateURL(){const u=new URL(location.href);u.searchParams.set('mode',mode);for(const [key,val] of [['hide',hide],['large',large],['counts',counts]]){if(val)u.searchParams.set(key,'1');else u.searchParams.delete(key);}history.replaceState(null,'',u.href);}
 for(const [key,label] of modes){const b=el('button',label);b.type='button';b.onclick=()=>{mode=key;updateURL();render();};btns.set(key,b);group.append(b);}
 toolbar.append(group);
 function toggler(label,get,set){const l=el('label',null,'hdi-reader-toggle'),b=el('input');b.type='checkbox';b.checked=get();b.onchange=()=>{set(b.checked);updateURL();render();};l.append(b,document.createTextNode(' '+label));toolbar.append(l);return b;}
 const hideToggle=toggler('進行記録を折りたたむ',()=>hide,v=>hide=v);
 const largeToggle=toggler('文字拡大',()=>large,v=>large=v);
 const countToggle=toggler('発言文字数',()=>counts,v=>counts=v);
 const print=el('button','印刷');print.type='button';print.onclick=()=>window.print();toolbar.append(print);
 const note=el('p',null,'hdi-demo-meta hdi-reader-note'),summary=el('div',null,'hdi-reader-counts'),transcript=el('div');root.append(toolbar,note,summary,transcript);
 function range(start,end){
  const span=el('span',null,'hdi-reader-source');span.dataset.sourceChunk='1';let at=start;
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
  marks=new Map();transcript.replaceChildren();transcript.className='hdi-reader-transcript hdi-reader-'+mode+(large?' hdi-reader-large':'');for(const [key,b] of btns)b.setAttribute('aria-pressed',String(mode===key));
  hideToggle.checked=hide;largeToggle.checked=large;countToggle.checked=counts;hideToggle.disabled=mode==='raw'||!parsed.blocks.some(b=>b.type==='procedure');countToggle.disabled=!parsed.speechCount;
  note.textContent=parsed.ambiguous?'PDFの段組みで発言順を安全に確認できないため、発言者を割り当てず抽出本文を表示します。公式原本をご確認ください。':parsed.speechCount?format(parsed.speechCount)+'発言を自動抽出（候補）。話者の確定・発言順、PDFの段組みは公式原本で確認してください。原文抽出では登録本文の全体を確認できます。':'発言者の目印を確実に判別できなかったため、発言者を割り当てず登録本文を表示します。';
  countTable();
  if(mode==='raw'||!parsed.speechCount){const pre=el('pre',null,'hdi-demo-body hdi-reader-raw-body');pre.append(range(0,text.length));transcript.append(pre);return;}
  for(const b of parsed.blocks){
   if(b.type==='speech'){
    const article=el('article',null,'hdi-reader-utterance '+b.side);article.setAttribute('aria-label','発言者候補：'+b.speaker);
    const head=el('div',null,'hdi-reader-speaker');head.append(range(b.start,b.headerEnd),el('span',b.side==='executive'?'執行部側':b.side==='assembly'?'議会側':'役職・発言者候補','hdi-reader-side'));
    const message=el('div',null,'hdi-reader-message');message.append(range(b.headerEnd,b.end));article.append(head,message);transcript.append(article);
   }else if(b.type==='procedure'&&hide){const d=el('details',null,'hdi-reader-procedure');d.append(el('summary','進行記録（開く）'),range(b.start,b.end));transcript.append(d);}
   else{const block=el('div',null,b.type==='procedure'?'hdi-reader-procedure':'hdi-reader-unknown');block.append(range(b.start,b.end));transcript.append(block);}
  }
 }
 if(m.registeredMismatch){
  const warn=el('aside',null,'hdi-demo-warning');warn.append(el('strong','誤記を含む試験データ｜公式原本とは異なります'),el('p','あなたが選んだ訂正内容を意図的に残しています。公式議事録の誤りを示すものではありません。'));const list=el('ol');
  for(const [i,d] of (m.trainingDiffs||[]).entries()){const li=el('li','原文：'+d.expected+' → 試験本文：'+(d.actual||'（削除）'));if(validDiffs.some(f=>f.index===i)){const btn=el('button','本文の該当箇所を表示');btn.type='button';btn.onclick=()=>{const mark=marks.get(i);if(mark){const fold=mark.closest('details');if(fold)fold.open=true;mark.scrollIntoView({block:'center'});}};li.append(btn);}list.append(li);}warn.append(list);body.append(warn);
 }
 body.append(controls,root);render();
}
