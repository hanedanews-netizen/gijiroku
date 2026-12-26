import {mountReader} from './demo-reader.mjs?v=source3';
import {normalizePdfPages} from './pdf-page-normalizer.mjs';
const el=id=>document.getElementById(id), list=el('records'),status=el('summary'),query=new URLSearchParams(location.search), cache=new Map();
function add(parent,tag,text,href){
 const e=document.createElement(tag);e.textContent=text;if(href)e.href=href;parent.append(e);return e;
}
const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
async function load(f){
 if(!cache.has(f.year))cache.set(f.year,(async()=>{
  const r=await fetch(f.file+'?v='+f.sha.slice(0,10));if(!r.ok)throw Error('会議録を取得できません');
  const bytes=await r.arrayBuffer(),h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(h!==f.sha)throw Error('データを更新中です。再読み込みしてください');
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).json();
 })());
 return cache.get(f.year);
}
async function run(){
 const d=await (await fetch('minutes.json',{cache:'no-cache'})).json();
 const group=y=>load(d.files.find(f=>f.year===y));
 const year=Number(query.get('year')),items=d.items.filter(x=>!year||year===x.year);
 const id=query.get('id'),input=el('term');
 if(id){
  const m=d.items.find(x=>x.id===id);if(!m)throw Error('該当する会議録がありません');
  el('tools').hidden=true;
  add(list,'a','← '+m.year+'年の一覧へ','?year='+m.year);
  add(list,'h2',m.year+'年　'+m.title);document.title=m.title+'｜'+d.name;
  const pages=(await group(m.year))[id];
  const anchor=add(list,'a','公式PDFを開く ↗',m.url);anchor.target='_blank';anchor.rel='noopener noreferrer';
  const empty=pages.flatMap((s,j)=>s.trim()?[]:[j+1]);
  if(empty.length)add(list,'p','PDFの '+empty.join('、')+' ページには抽出できる文字がありません。空白・図表などは公式PDFでご確認ください。');
  const details=add(list,'details','');add(details,'summary','抽出原文をページ別に確認する');
  const chooser=add(details,'select','');chooser.setAttribute('aria-label','PDFのページ');
  pages.forEach((v,j)=>chooser.add(new Option(j+1+'ページ',j)));
  const jump=add(details,'a','原本のこのページへ ↗');jump.target='_blank';jump.rel='noopener noreferrer';
  const pre=add(details,'pre','');chooser.onchange=()=>{pre.textContent=pages[chooser.selectedIndex]||'文字情報なし。公式PDFをご覧ください。';jump.href=m.url+'#page='+(chooser.selectedIndex+1)};
  chooser.value=String(Math.max(0,Math.min(pages.length-1,(Number(query.get('page'))||1)-1)));chooser.onchange();
  if(query.has('page'))details.open=true;
  const text=normalizePdfPages(pages.map((text,k)=>({number:k+1,text,status:text.trim()?'text':'blank'}))).text;
  status.textContent=m.pages+'ページ ｜ '+m.size.toLocaleString('ja-JP')+'字（抽出時）';
  mountReader({council:d.code,text,ext:'pdf',title:m.title,pdfUrl:m.url,registeredTables:[]},el('reader'),document.createElement('div'));
  return;
 }
 input.value=query.get('q')||'';
 let job=0,timer;
 async function render(){
  const j=++job,key=norm(input.value);status.textContent='検索中…';
  const out=document.createDocumentFragment();let count=0;
  for(const x of items){
   let page=-1,snippet='';
   if(key){
    const pages=(await group(x.year))[x.id];if(j!==job)return;
    page=pages.findIndex(p=>norm(p).includes(key));if(page<0&&!norm(x.title).includes(key))continue;
    if(page>=0){
    const p=norm(pages[page]),start=p.indexOf(key);
    snippet='PDF '+(page+1)+'ページ　…'+p.slice(Math.max(start-30,0),start+key.length+55)+'…';}
   }
   const card=add(out,'article','');
   add(card,'small',x.year+'年　｜　'+x.pages+'ページ　｜　'+x.size.toLocaleString('ja-JP')+'字');
   add(add(card,'h2',''),'a',x.title,'?id='+x.id+(page<0?'':'&page='+(page+1)));
   if(snippet)add(card,'p',snippet);
   add(card,'a','公式原本 PDF ↗',x.url).target='_blank';count++;
  }
  if(j!==job)return;
  list.replaceChildren(out);status.textContent=(year?year+'年':Math.min(...d.files.map(f=>f.year))+'～2025年')+'　'+count+'件'+(key?' ／ '+items.length+'件':'');
 }
 input.oninput=()=>{job++;clearTimeout(timer);timer=setTimeout(()=>render().catch(fail),280)};
 await render();
}
function fail(e){status.textContent='表示できません。'+e.message}
run().catch(fail);
