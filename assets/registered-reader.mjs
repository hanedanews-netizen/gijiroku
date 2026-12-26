import {accepts,kindOptions} from './session-class.mjs'
import {fetchMetadata,signature,possible,identity} from './meeting-index.mjs'
import {grams} from './fulltext-index.mjs'
import {finder} from './find.mjs';
import {mountReader} from './demo-reader.mjs?v=find1';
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
 const form=append(list,'form','')
 const input=append(append(form,'label','キーワード'),'input','');input.type='search';input.placeholder='会議名・本文を検索';input.setAttribute('aria-label',input.placeholder);
 const y=append(append(form,'label','掲載年'),'select',''),k=append(append(form,'label','会議種別'),'select','');
 for(let v of year?[year]:['',...new Set(rows.map(r=>String(r.year)))])y.add(new Option(v||'全年',v))
 kindOptions(k,subset)
 const indexes=new Map()
 await Promise.all([...new Set(subset.map(r=>r.code))].map(async c=>{
  try{let meta=await fetchMetadata(c,true)
   for(let r of subset)if(r.code===c&&meta.records[r.id]?.sig===signature(r))indexes.set(r,meta.records[r.id])
  }catch{}
 }))
 list.dataset.indexed=String(indexes.size)
 const category=r=>identity(r).family==='committee'?'委員会':['委員会','臨時会','定例会'].find(x=>r.title.includes(x))||''
 append(form,'button','検索').type='submit';append(form,'button','解除').type='button'
 const results=append(list,'div','');let ticket=0;
 async function search(){
  const current=++ticket,term=input.value.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
  results.replaceChildren();status.textContent='検索中…';
  for(const x of subset){
   if(y.value&&String(x.year)!==y.value||!accepts(x,k.value))continue;
   if(term.length&&!possible(indexes.get(x),term.flatMap(t=>[...grams(t)])))continue
   if(term.length){let raw=(x.title+(await load(x)).pages.map(p=>p.text).join('')).normalize('NFKC').toLowerCase().replace(/\s/g,'');if(!term.every(t=>raw.includes(t)))continue}
   if(current!==ticket)return;
   const item=append(results,'article','');
   append(append(item,'h2',''),'a',x.name+'　'+x.year+'年　'+x.title,'?code='+x.code+'&year='+x.year+'&id='+x.id);
  }
  if(current===ticket)status.textContent=results.children.length+'件';
 }
 const cache=new Map()
 async function getDoc(x){if(!cache.has(x.id))cache.set(x.id,load(x).then(d=>{x.sourceType=d.format==='pdf'?'pdf':'word';return {...d,continuous:d.format==='pdf'?normalizePdfPages(d.pages).text:d.pages.map(p=>p.text).join('\n\n')}}));return cache.get(x.id)}
 finder({indexes,host:list,code,rows:subset,load:getDoc,url:r=>'?code='+r.code+'&year='+r.year+'&id='+r.id,status,list:results,form,input,year:y,kind:k,category,standard:()=>search().catch(fail),stop:()=>ticket++,local:true})
 await search();
}
function fail(e){status.textContent='会議録を表示できません。'+e.message}
render().catch(fail);
