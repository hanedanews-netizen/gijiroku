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
 // A cached Mitaka catalog may still have only the original title marker.
 const isDraft=m=>m.edition==='速報版'||(!m.edition&&!!$('draftCount')&&/[（(]速報版[）)]/.test(m.title));
 function period(id,items){
  $(id+'Count').textContent=items.length.toLocaleString('ja-JP')+'件';
  const dates=items.map(m=>m.date).filter(Boolean).sort();
  $(id+'Period').textContent=dates.length?'開催日　'+dates[0]+(dates[0]!==dates.at(-1)?'〜'+dates.at(-1):''):'';
 }
 if($('draftCount')){
  period('draft',meetings.filter(isDraft));
  period('official',meetings.filter(m=>!isDraft(m)));
 }
 const jst=value=>value?value.slice(0,16).replace('T',' '):'記録なし';
 function editionInfo(m){
  const draft=isDraft(m);
  if(!draft&&m.edition!=='正式版')return null;
  const info=document.createElement('p');
  info.className='edition-info'+(draft?' draft':'');
  const label=document.createElement('b');
  label.textContent=draft?'速報版（校正前）':'正式版';
  info.append(label);
  const add=text=>{const span=document.createElement('span');span.textContent=text;info.append(span);return span};
  if(draft){
   if(m.sourceMissing)add('正式版照合待ち（速報版は保存分を表示）').className='missing';
   else if(m.delistedAt)add('市議会の速報一覧から削除・正式版照合待ち').className='missing';
   add('速報掲載日　'+(m.published||'公表なし'));
   add('初回確認（JST）　'+jst(m.firstSeen));
  }else if(m.promoted){
   add('速報版から正式版に更新（JST）　'+jst(m.promoted));
  }
  return info;
 }
 const recent=meetings.filter(m=>m.origin!=='PDF');
 if(recent.length&&$('recent'))$('recent').textContent='検索システムから取得した'+recent.length+'件を収録。';
 let raw=null,rows=[],offset=0,words=[],current=null,marks=[],markIndex=0;
 const online=!!meetings[0]?.pack;
 const snippets=new Map(),cache=new Map();
 let epoch=0,selected='';
 async function pack(file){
  if(!cache.has(file)){
   if(cache.size>=3)cache.delete(cache.keys().next().value);
   cache.set(file,(async()=>{
    const res=await fetch('data/'+file);
    if(!res.ok)throw Error(res.status);
    const bytes=fzstd.decompress(new Uint8Array(await res.arrayBuffer()));
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    for(const m of meetings)if(m.pack===file&&typeof data[m.id]!=='string')throw Error('data');
    return data;
   })());
  }
  try{return await cache.get(file)}catch(e){cache.delete(file);throw e}
 }
 async function filter(){
  const run=++epoch;
  words=$('query').value.trim().split(/\s+/).map(norm).filter(Boolean);
  const candidates=meetings.filter(m=>m.date.startsWith($('year').value)&&(!$('kind').value||m.type===$('kind').value));
  $('items').replaceChildren();offset=0;rows=[];snippets.clear();
  $('more').hidden=true;
  let failures=0;
  const groups=new Map();
  for(const m of candidates){
   const file=online&&words.length?m.pack:'';
   if(!groups.has(file))groups.set(file,[]);
   groups.get(file).push(m);
  }
  let checked=0;
  for(const [file,group] of groups){
   if(file)$('count').textContent='検索中　'+checked+' / '+candidates.length+'件　該当 '+rows.length+'件';
   let data=raw;
   try{if(file)data=await pack(file)}
   catch{if(run!==epoch)return;failures+=group.length;continue}
   if(run!==epoch)return;
   for(const m of group){
    checked++;
    if(!words.length){rows.push(m);continue}
    const body=data?norm(data[m.id]):'';
    if(!words.every(w=>key(m).includes(w)||body.includes(w)))continue;
    rows.push(m);
    const term=words.find(w=>body.includes(w));
    if(term){
     const start=Math.max(0,body.indexOf(term)-38);
     snippets.set(m.id,(start?'…':'')+body.slice(start,start+106)+'…');
    }
   }
   if(file){
    if(offset<30)more();
    await new Promise(resolve=>setTimeout(resolve,0));
    if(run!==epoch)return;
   }
  }
  $('count').textContent=rows.length+' 件'+(failures?'　通信エラーで未検索 '+failures+'件。もう一度検索してください。':!rows.length?'　条件を変更してください':'');
  if(offset<30)more();
  $('more').hidden=offset>=rows.length;
 }
 function more(){
  const end=Math.min(offset+(offset<30?30-offset:30),rows.length);
  for(const m of rows.slice(offset,end)){
   const a=document.createElement('article');a.className='row';
   a.innerHTML='<time>'+esc(m.date)+'</time><strong>'+esc(m.title)+'</strong><div><a target="_blank" rel="noopener">'+esc(m.origin)+' ↗</a></div>';
   const link=a.querySelector('a');
   if(!m.sourceMissing)link.href=m.url;
   const info=editionInfo(m);
   if(info)a.append(info);
   if(raw||online){
    const btn=document.createElement('button');btn.textContent='本文を読む';
    btn.onclick=async()=>{
     btn.disabled=true;btn.textContent='読込中…';
     try{
      const data=online?await pack(m.pack):raw;
      if(!btn.isConnected||$('reader').open)return;
      current=m;selected=data[m.id];$('reader').showModal();render();
      btn.textContent='本文を読む';
     }catch{btn.textContent='読込失敗・再試行'}
     finally{btn.disabled=false}
    };
    link.before(btn);
    if(snippets.has(m.id)){
     const preview=document.createElement('p');preview.textContent=snippets.get(m.id);a.append(preview);
    }
   }
   if(m.sourceMissing)link.remove();
   $('items').append(a);
  }
  offset=end;$('more').hidden=offset>=rows.length;
 }
 function speeches(b){
  const items=[],rx=current.origin==="公式検索"?/^[ \t　]*[○◎◆◯▽◇●△]([^\n　]{1,32}　[^　\n]{1,48})[　 \t]*/gmu:/^[ \t　]*[○◯](?!(?:出席委員|欠席委員|代理出席)[（(])((?:[^\n（(]{35,55}\n[^\n（(○]{1,42}|[^\n（(]{1,55})[（(][^）)\n]{1,42}[）)]|[^\n（(○]{1,35}(?:座長|委員長?|幹事長|局長|次長|主幹|課長|主任|議員|議長)(?=[ \t　]*$))[ \t　]*/gmu;
  let pos=0,name='';
  function append(to){
   const s=b.slice(pos,to).trim();if(!s&&!name)return;
   const role=!name?'procedure':/^(副?議長|副?委員長|仮議長|臨時議長)|座長$|　(?:副?議長|副?委員長)$/.test(name)?'chair':/議員|委員|番/.test(name)?'member':/市長|部長|課長|教育長|参事|局長|室長/.test(name)?'official':'unknown';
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
  const m=current,b=selected,mode=$('mode').value;
  $('meeting').textContent=m.date+'　'+m.title;
  $('source').hidden=!!m.sourceMissing;
  if(m.sourceMissing)$('source').removeAttribute('href');
  else $('source').href=m.url;
  $('editionInfo')?.remove();
  const info=editionInfo(m);
  if(info){info.id='editionInfo';$('meeting').after(info)}
  $('notice').textContent=m.origin+'からの抽出・発言区切りは自動処理です。'+(m.sourceMissing?'速報版の原典リンクは現在確認できません。':'表や改行、発言者は公式原典と照合してください。');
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
   if($('pageStatus'))$('pageStatus').hidden=true;raw=data;$('scope').textContent='会議名・日付・全文検索';$('query').placeholder='例　学校 給食';
   $('loading').textContent='本文を読み込みました';$('local').open=false;filter();
  }catch{$('local').open=true;$('loading').textContent='読込失敗。この一覧と同じ版のデータを選択してください。'}
 }
 $('filter').onsubmit=e=>{e.preventDefault();filter()};
 $('filter').onreset=()=>setTimeout(filter);
 $('kind').onchange=$('year').onchange=filter;$('more').onclick=more;
 $('mode').onchange=render;$('close').onclick=()=>$('reader').close();
 $('back').onclick=()=>move(-1);$('next').onclick=()=>move(1);
 if($('upload'))$('upload').onchange=e=>{if(e.target.files.length)load(e.target.files[0])};
 filter();

 if(window.minutePack){
  $('local').open=true;
  load(new Blob([Uint8Array.from(atob(window.minutePack),c=>c.charCodeAt(0))]));
  window.minutePack=null;
 }
})();
