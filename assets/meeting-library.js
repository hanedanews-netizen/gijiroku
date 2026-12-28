'use strict';
(()=>{
 const $=id=>document.getElementById(id), views=window.HDITranscriptViews;
 const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
 const key=m=>norm(m.date+' '+m.title+' '+m.type);
 const opt=(id,values)=>values.forEach(v=>$(id).add(new Option(v,v)));
 opt('year',[...new Set(meetings.map(m=>m.date.slice(0,4)))]);
 opt('kind',[...new Set(meetings.map(m=>m.type))]);
 for(const [v,t] of views.minutes)$('mode').add(new Option(t,v));
 const count=meetings.filter(m=>m.type!=='目次').length;
 $('summary').textContent='開催日別 '+count+'件　／　目次 '+(meetings.length-count)+'件　／　原典 '+new Set(meetings.map(m=>m.url)).size+'件';
 const recent=meetings.filter(m=>m.origin!=='PDF');
 if(recent.length&&$('recent'))$('recent').textContent='検索システムから取得した'+recent.length+'件を収録。';
 let raw=null,rows=[],offset=0,words=[],current=null,marks=[],markIndex=0;
 const index=new Map();
 function text(m){
  if(!index.has(m.id))index.set(m.id,norm(raw[m.id]));
  return index.get(m.id);
 }
 const pageHits=new Map();
 let pages=null;
 function signatures(word){
  const chars=Array.from(word,c=>c.codePointAt(0)),n=Math.min(3,chars.length),out=[];
  for(let i=0;i<=chars.length-n;i++){
   let h=2166136261;
   for(let j=i;j<i+n;j++)h=Math.imul(h^chars[j],16777619)>>>0;
   out.push(h);
  }
  return out;
 }
 function contains(a,h){
  let l=0,r=a.length;
  while(l<r){const mid=(l+r)>>>1;if(a[mid]<h)l=mid+1;else r=mid}
  return a[l]===h;
 }
 async function loadPages(){
  const status=$('pageStatus');
  try{
   const res=await fetch('pages.bin');
   if(!res.ok)throw Error();
   const bytes=await res.arrayBuffer(),view=new DataView(bytes);
   let off=4+view.getUint32(0,true);
   const meta=JSON.parse(new TextDecoder().decode(bytes.slice(4,off)));
   const map=new Map();
   for(const [id,lengths] of meta)map.set(id,lengths.map(n=>{
    const a=new Uint32Array(bytes.slice(off,off+n*4));off+=n*4;return a;
   }));
   if(off!==bytes.byteLength||!meetings.every(m=>map.has(m.id)))throw Error();
   pages=map;
   if(!raw){
    $('scope').textContent='会議名・日付・本文検索';
    status.textContent='本文の候補ページを検索できます。長い語は3文字ずつ照合するため、語順違いなども含みます。原典でご確認ください。';
    filter();
   }
  }catch{if(!raw)status.textContent='索引を読み込めませんでした。会議名・日付のみ検索できます。再読み込みしてください。'}
 }
 function filter(){
  words=$('query').value.trim().split(/\s+/).map(norm).filter(Boolean);
  pageHits.clear();
  const hashes=words.map(signatures);
  rows=meetings.filter(m=>{
   if(!m.date.startsWith($('year').value)||($('kind').value&&m.type!==$('kind').value))return false;
   if(raw||!pages)return words.every(w=>key(m).includes(w)||(raw&&text(m).includes(w)));
   const hits=new Set();
   for(let i=0;i<words.length;i++){
    if(key(m).includes(words[i]))continue;
    let found=false;
    pages.get(m.id).forEach((a,p)=>{
     if(hashes[i].every(h=>contains(a,h))){hits.add(p+1);found=true}
    });
    if(!found)return false;
   }
   if(hits.size)pageHits.set(m.id,[...hits].sort((a,b)=>a-b));
   return true;
  });
  $('items').replaceChildren();offset=0;
  $('count').textContent=rows.length+' 件'+(!rows.length?'　条件を変更してください':'');
  more();
 }
 function more(){
  for(const m of rows.slice(offset,offset+30)){
   const a=document.createElement('article');a.className='row';
   a.innerHTML='<time>'+esc(m.date)+'</time><strong>'+esc(m.title)+'</strong><div><a target="_blank" rel="noopener">'+esc(m.origin)+' ↗</a></div>';
   const link=a.querySelector('a');link.href=m.url;
   if(raw){
    const btn=document.createElement('button');btn.textContent='本文を読む';btn.onclick=()=>{current=m;$('reader').showModal();render()};
    link.before(btn);
    const term=words.find(w=>text(m).includes(w));
    if(term){
     const preview=document.createElement('p'),s=text(m),start=Math.max(0,s.indexOf(term)-38);
     preview.textContent=(start?'…':'')+s.slice(start,start+106)+'…';a.append(preview);
    }
   }
   if(pageHits.has(m.id)){
    const list=document.createElement('p');list.textContent='本文候補 ';
    for(const page of pageHits.get(m.id)){
     const jump=link.cloneNode();jump.href=m.url+'#page='+page;
     jump.textContent=page+'頁 ↗';list.append(jump,' ');
    }
    a.append(list);
   }
   $('items').append(a);
  }
  offset+=30;$('more').hidden=offset>=rows.length;
 }
 function speeches(b){
  const items=[],rx=/^[ \t　]*○(?!(?:出席委員|欠席委員|代理出席)[（(])((?:[^\n（(]{35,55}\n[^\n（(○]{1,42}|[^\n（(]{1,55})[（(][^）)\n]{1,42}[）)]|[^\n（(○]{1,35}(?:座長|委員長?|幹事長|局長|次長|主幹|課長|主任|議員|議長)(?=[ \t　]*$))[ \t　]*/gmu;
  let pos=0,name='';
  function append(to){
   const s=b.slice(pos,to).trim();if(!s&&!name)return;
   const role=!name?'procedure':/^(副?議長|副?委員長|仮議長|臨時議長)|座長$/.test(name)?'chair':/議員|委員|番/.test(name)?'member':/市長|部長|課長|教育長|参事|局長|室長/.test(name)?'official':'unknown';
   items.push({name:name||'記録',role,type:name?'speech':'procedure',s});
  }
  for(const m of b.matchAll(rx)){append(m.index);name=m[1];pos=m.index+m[0].length}
  append(b.length);return items;
 }
 function highlight(){
  const walker=document.createTreeWalker($('body'),NodeFilter.SHOW_TEXT),nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  for(const node of nodes){
   const s=node.data,k=norm(s);if(!words.some(w=>k.includes(w)))continue;
   let flat='',pos=0;const at=[];
   for(const ch of s){const f=norm(ch);for(let i=0;i<f.length;i++)at.push(pos);flat+=f;pos+=ch.length}
   at.push(pos);
   const hits=[];
   for(const w of words)for(let i=flat.indexOf(w);i>=0;i=flat.indexOf(w,i+w.length))hits.push([at[i],at[i+w.length]]);
   const frag=document.createDocumentFragment();let last=0;
   for(const [a,b] of hits.sort((a,b)=>a[0]-b[0])){
    if(a<last||b<=a)continue;
    const tag=document.createElement('mark');tag.textContent=s.slice(a,b);frag.append(s.slice(last,a),tag);last=b;
   }
   frag.append(s.slice(last));node.replaceWith(frag);
  }
 }
 function render(){
  const m=current,b=raw[m.id],mode=$('mode').value;
  $('meeting').textContent=m.date+'　'+m.title;$('source').href=m.url;
  $('notice').textContent=m.origin+'からの抽出・発言区切りは自動処理です。表や改行、発言者は公式原典と照合してください。';
  const label=x=>esc(x.name),content=x=>esc(x.s),blank=()=>'';
  $('body').innerHTML=mode==='raw'?'<pre>'+esc(b)+'</pre>':views.render(mode,speeches(b),{
   label,content,tag:blank,meta:blank,src:blank,jumpAttr:blank,date:()=>esc(m.date),
   h:x=>'<h3>'+label(x)+'</h3>',p:x=>'<div class="recordtext">'+content(x)+'</div>'
  });
  if(words.length)highlight();
  marks=Array.from($('body').querySelectorAll('mark'));markIndex=0;
  $('back').hidden=$('next').hidden=!marks.length;$('position').textContent='';
  $('reader').scrollTop=0;move(0);
 }
 function move(n){
  if(!marks.length)return;
  marks[markIndex].className='';markIndex=(markIndex+n+marks.length)%marks.length;
  const mark=marks[markIndex];mark.className='on';mark.scrollIntoView({block:'center'});
  $('position').textContent=(markIndex+1)+' / '+marks.length;
 }
 async function load(file){
  $('loading').textContent='読込中…';
  try{
   const data=await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).json();
   if(!meetings.every(m=>typeof data[m.id]==='string'&&Array.from(data[m.id]).length===m.size))throw Error();
   if($('pageStatus'))$('pageStatus').hidden=true;raw=data;index.clear();$('scope').textContent='会議名・日付・全文検索';$('query').placeholder='例　学校 給食';
   $('loading').textContent='本文を読み込みました';$('local').open=false;filter();
  }catch{$('local').open=true;$('loading').textContent='読込失敗。この一覧と同じ版のデータを選択してください。'}
 }
 $('filter').onsubmit=e=>{e.preventDefault();filter()};
 $('filter').onreset=()=>setTimeout(filter);
 $('kind').onchange=$('year').onchange=filter;$('more').onclick=more;
 $('mode').onchange=render;$('close').onclick=()=>$('reader').close();
 $('back').onclick=()=>move(-1);$('next').onclick=()=>move(1);
 $('upload').onchange=e=>{if(e.target.files.length)load(e.target.files[0])};
 filter();
 if($('pageStatus')&&!window.minutePack)loadPages();
 if(window.minutePack){
  $('local').open=true;
  load(new Blob([Uint8Array.from(atob(window.minutePack),c=>c.charCodeAt(0))]));
  window.minutePack=null;
 }
})();
