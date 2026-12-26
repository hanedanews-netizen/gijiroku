import {mountReader} from './demo-reader.mjs?v=source3';
import {normalizePdfPages} from './pdf-page-normalizer.mjs';
const q=new URLSearchParams(location.search),code=q.get('code'),year=q.get('year'),id=q.get('id');
const get=id=>document.getElementById(id),status=get('status'),list=get('list');
function append(parent,tag,text,href){
 const e=document.createElement(tag);e.textContent=text;if(href)e.href=href;parent.append(e);return e;
}
async function load(x){
 const r=await fetch(x.payload+'.json');
 if(!r.ok)throw Error('本文の取得失敗');
 const buf=await r.arrayBuffer();
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),n=>n.toString(16).padStart(2,'0')).join('');
 if(hash!==x.payload)throw Error('本文の整合性エラー');
 const d=JSON.parse(new TextDecoder().decode(buf));
 if(d.source!==x.sha256)throw Error('原本の版が一致しません');
 return d;
}
async function render(){
 const response=await fetch('catalog.json',{cache:'no-cache'});
 if(!response.ok)throw Error('一覧を取得できません');
 const rows=(await response.json()).filter(x=>!code||code===x.code);
 const subset=rows.filter(x=>!year||String(x.year)===year);
 const title=document.querySelector('h1');
 if(code&&rows.length){
  title.textContent=rows[0].name+'　'+(year?year+'年':'全年');
  append(get('links'),'a','全年','?code='+code);
  for(const y of new Set(rows.map(x=>x.year)))append(get('links'),'a',y+'年','?code='+code+'&year='+y);
 }
 if(id){
  const x=subset.find(x=>x.id===id);if(!x)throw Error('該当する会議がありません');
  const d=await load(x);
  title.textContent=x.name+'　'+x.title;document.title=title.textContent;
  append(list,'a','公式原本を開く',x.url).rel='noopener noreferrer';
  const text=d.format==='pdf'?normalizePdfPages(d.pages).text:d.pages.map(p=>p.text).join('\n\n');
  if(!text)throw Error('本文なし');
  mountReader({council:x.code,text,ext:d.format,title:x.title,pdfUrl:x.url,registeredTables:d.tables,
   webPages:d.format==='pdf'?null:d.pages},get('body'),document.createElement('div'));
  status.textContent=x.year+'年 ｜ '+text.length.toLocaleString('ja-JP')+'字 ｜ 機械抽出。正確な内容は公式原本をご確認ください。';
  return;
 }
 const input=append(list,'input','');input.type='search';input.placeholder='会議名・本文を検索';input.setAttribute('aria-label',input.placeholder);
 const results=append(list,'div','');let ticket=0;
 async function search(){
  const current=++ticket,term=input.value.normalize('NFKC').replace(/\s/g,'');
  results.replaceChildren();status.textContent='検索中…';
  for(const x of subset){
   if(term&&!x.title.normalize('NFKC').replace(/\s/g,'').includes(term)&&
     !(await load(x)).pages.some(p=>p.text.normalize('NFKC').replace(/\s/g,'').includes(term)))continue;
   if(current!==ticket)return;
   const item=append(results,'article','');
   append(append(item,'h2',''),'a',x.name+'　'+x.year+'年　'+x.title,'?code='+x.code+'&year='+x.year+'&id='+x.id);
  }
  if(current===ticket)status.textContent=results.children.length+'件';
 }
 let timer;input.oninput=()=>{++ticket;clearTimeout(timer);timer=setTimeout(()=>search().catch(fail),280)};
 await search();
}
function fail(e){status.textContent='会議録を表示できません。'+e.message}
render().catch(fail);
