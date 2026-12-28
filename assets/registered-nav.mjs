// Keep official additions independent of temporary update exercises.
const base=new URL('../',import.meta.url),main=document.querySelector('main');
const parts=location.pathname.slice(base.pathname.length).replace(/index\.html$/,'').split('/').filter(Boolean);
const code=parts[0]||'';
async function attach(){
 if(!main||parts.length>2||(code&&!/^\d{5}$/.test(code)))return;
 const r=await fetch(new URL('registered/catalog.json',base),{cache:'no-cache'});
 if(!r.ok)return;
 const entries=(await r.json()).filter(x=>!code||x.code===code);
 if(!entries.length)return;
 const nav=document.createElement('nav');nav.setAttribute('aria-label','追加公開の会議録');
 nav.style.cssText='background:#fff;color:#12334a;border:1px solid #adc7d3;padding:16px;margin:16px auto;max-width:1000px;border-radius:10px';
 const title=document.createElement('strong');title.textContent='追加公開の会議録';nav.append(title);
 for(const [key,name] of new Map(entries.map(x=>[code?x.year:x.code,code?x.year+'年':x.name]))){
  const a=document.createElement('a');a.textContent=name;
  a.href=new URL('registered/?code='+(code||key)+(code?'&year='+key:''),base);
  a.style.cssText='display:inline-block;color:#104a69;padding:6px 12px;text-decoration:underline';
  nav.append(a);
 }
 main.prepend(nav);
}
attach().catch(()=>console.warn('追加会議録の一覧を読み込めませんでした。'));

import original from '../years/coverage.mjs'
import supplemental from '../years/summary.mjs'
function coverage(c){
 const entries={...original[c]}
 for(const [year,n] of Object.entries(supplemental[c]?.counts||{}))entries[year]=(entries[year]||0)+n
 const years=Object.keys(entries).filter(y=>entries[y]>0).sort(),total=Object.values(entries).reduce((a,b)=>a+b,0)
 const missing=[2021,2022,2023,2024,2025].filter(y=>!entries[y])
 const range=years.length===+years.at(-1)-years[0]+1?years[0]+'～'+years.at(-1)+'年':years.join('・')+'年'
 return {entries,years,total,range,gap:missing.length?'（'+missing.join('・')+'年未掲載）':''}
}
for(let card of document.querySelectorAll('a.demo-card')){
 const c=card.getAttribute('href').split('/')[0]
 if(!original[c])continue
 const {range,gap,total}=coverage(c)
 card.querySelector('.coverage')?.replaceChildren(range+gap,document.createElement('br'),total+'資料の検索・原本案内')
}
if(original[code]){
 const {range,years,entries,total,gap}=coverage(code)
 const url=y=>new URL(code+'/search/?year='+y,base).href
 const tile=document.querySelector('a.tile[href^="202"]')
 if(tile){
  const grid=tile.parentNode
  for(let y of years){
   let a=grid.querySelector('a[href="'+y+'/"]')
   if(!a){
    a=tile.cloneNode(true);a.href=url(y)
    a.querySelector('strong').textContent=y+'年'
    a.querySelector('span:last-child').textContent=entries[y]+'件の本文検索 →'
   }
   if(a.querySelector('span:last-child'))a.querySelector('span:last-child').textContent=entries[y]+'件の本文検索 →'
   grid.append(a)
  }
  for(let h of document.querySelectorAll('.hero p,h2,.year-actions a'))h.textContent=h.textContent.replace(/202.～202.年/,range).replace(/\d+年分の全文検索/,years.length+'年分の全文検索')
  for(const label of document.querySelectorAll('a.tile[href*="search/"] strong')){
   label.textContent=label.textContent.replace(/\d+年分の会議録/,years.length+'年分の会議録')
  }
  const note=document.querySelector('aside.notice')
  if(note)note.textContent='掲載 '+total+'資料 '+gap+'。'+note.textContent.replace(/^掲載[^。]+。/,'')+' 氏名・役職は会議録上の表記です。掲載年内でも未収録の会議があります。'
 }
 for(let nav of document.querySelectorAll('.yearnav')){
  for(let y of years){
   let a=nav.querySelector('a[href$="/'+y+'/"]')
   if(!a){a=document.createElement('a');a.href=url(y);a.textContent=y+'年（令和'+(y-2018)+'年）'}
   nav.append(a)
  }
 }
}
