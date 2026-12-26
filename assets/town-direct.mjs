import {mountReader} from './demo-reader.mjs?v=20261226-contrast';
const el=id=>document.getElementById(id),out=el('reading'),msg=el('feedback'),form=el('search'),year=el('year');
const cards=[...document.querySelectorAll('article[data-year]')];
let chosen,seq=0;
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
async function read(card){
 chosen=card;const ticket=++seq;
 el('reader').hidden=false;out.replaceChildren();el('title').textContent=card.querySelector('h3').textContent;
 el('pdf').href=card.querySelector('.source').href;el('reader').scrollIntoView();msg.textContent='本文を開いています…';
 try{
 const r=await fetch('../text/'+card.dataset.sha+'.txt');
 if(!r.ok)throw Error();
 const bytes=Uint8Array.from(atob(await r.text()),x=>x.charCodeAt(0));
 const raw=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 if(await digest(raw)!==card.dataset.text)throw Error();
 if(ticket!==seq)return;
 msg.textContent='機械抽出・OCRを含みます。発言者や表記は公式PDFでご確認ください。';
 mountReader({layoutKey:location.pathname.split('/').find(x=>/^\d{5}$/.test(x))+'-'+card.dataset.sha,layoutHash:card.dataset.sha,pdfUrl:el('pdf').href,text:new TextDecoder().decode(raw),ext:'pdf',title:el('title').textContent},out,document.createElement('div'));
 }catch{if(ticket===seq)msg.textContent='本文を表示できません。再度会議名を選ぶか、公式PDFを開いてください。'}
}
function route(){
 const c=cards.find(c=>c.querySelector('h3 a').hash===location.hash);
 if(c)read(c);else if(chosen){seq++;el('reader').hidden=true;out.replaceChildren();chosen.querySelector('h3 a').focus();chosen=null}
}
for(const card of cards){const a=card.querySelector('h3 a');card.querySelector('button').onclick=()=>a.click();a.onclick=()=>{if(location.hash===a.hash)read(card)}}
el('back').onclick=()=>{history.replaceState(null,'',location.pathname+location.search);route()};
addEventListener('hashchange',route);
const y=new URLSearchParams(location.search).get('year');if(['2023','2024','2025'].includes(y)){year.value=y;year.dispatchEvent(new Event('change'))}
for(const b of document.querySelectorAll('[data-query]'))b.onclick=()=>{el('q').value=b.dataset.query;year.value='';form.requestSubmit();form.scrollIntoView()};
route();
