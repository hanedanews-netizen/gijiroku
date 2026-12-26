import {mountReader} from './demo-reader.mjs?v=source3';
import {pdfItemsToPage} from './pdf-page-normalizer.mjs?v=20261225-rusttext2';
const el=id=>document.getElementById(id),out=el('reading'),msg=el('feedback'),form=el('search'),year=el('year');
const cards=[...document.querySelectorAll('article[data-year]')];
let bundle,chosen,seq=0;
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
function display(text,ticket){
 if(ticket!==seq)return;
 if(!text.trim())throw Error('画像PDFです。公式原本またはOCR済み閲覧ファイルをご利用ください。');
 out.replaceChildren();msg.textContent='機械抽出のため、発言者や改行、読み取り内容は公式PDFと照合してください。';
 mountReader({council:location.pathname.split('/').find(x=>/^\d{5}$/.test(x)),text,ext:'pdf',title:chosen.querySelector('h3').textContent},out,document.createElement('div'));
}
async function open(card,file){
 chosen=card;const ticket=++seq;
 el('reader').hidden=false;out.replaceChildren();el('title').textContent=card.querySelector('h3').textContent;
 const url=card.querySelector('a').href;el('pdf').href=url;el('reader').scrollIntoView();msg.textContent='本文を読み込んでいます…';
 try{
 if(!file&&bundle?.[card.dataset.sha]){
 const txt=bundle[card.dataset.sha];if(await digest(new TextEncoder().encode(txt))!==card.dataset.text)throw Error('本文が照合できません。');display(txt,ticket);return}
 let data;
 if(file)data=await file.arrayBuffer();
 else{const r=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();data=await r.arrayBuffer()}
 if(await digest(data)!==card.dataset.sha)throw Error('選んだ原本と登録版が異なります。公式PDFをご確認ください。');
 const pdf=await import('../update-demo/vendor/pdf.min.mjs');pdf.GlobalWorkerOptions.workerSrc=new URL('../update-demo/vendor/pdf.worker.min.mjs',import.meta.url).href;
 const {LocalCMapFactory}=await import('../update-demo/vendor/cmaps/index.mjs?v=20261224-cross1');
 const job=pdf.getDocument({data:new Uint8Array(data),isEvalSupported:false,useWasm:false,disableFontFace:true,useWorkerFetch:false,cMapPacked:true,BinaryDataFactory:LocalCMapFactory});
 try{const d=await job.promise,parts=[];for(let i=1;i<=d.numPages;i++){if(ticket!==seq)return;msg.textContent=i+' / '+d.numPages+' ページ';const page=await d.getPage(i);parts.push(pdfItemsToPage(i,(await page.getTextContent()).items,page.getViewport({scale:1})).text);page.cleanup()}display(parts.join('\n'),ticket)}finally{await job.destroy()}
 }catch(e){if(ticket===seq)msg.textContent=/^(画像|選んだ|本文が)/.test(e.message)?e.message:'直接読み込めません。公式PDFを保存して「PDFを選択」から開くか、閲覧用ファイルを選択してください。'}
}
for(const card of cards)card.querySelector('button').onclick=()=>open(card);
el('file').onchange=e=>{const f=e.target.files[0];if(f&&chosen)open(chosen,f);e.target.value=''};
el('pack').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{if(await digest(await f.arrayBuffer())!=='6adab8aac52ebe37e0a397570f64c1f23df8a3df2dd43cd0dc11ac9be56bd0e8')throw Error();bundle=JSON.parse(await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).text());el('loaded').textContent='閲覧用ファイルを確認しました。会議を選択してください。';if(chosen)open(chosen)}catch{el('loaded').textContent='対応する閲覧用ファイルを確認できませんでした。'}};
el('back').onclick=()=>{seq++;el('reader').hidden=true;out.replaceChildren();chosen?.querySelector('button').focus();chosen=null};
const y=new URLSearchParams(location.search).get('year');if(['2023','2024','2025'].includes(y)){year.value=y;year.dispatchEvent(new Event('change'))}
for(const b of document.querySelectorAll('[data-query]'))b.onclick=()=>{el('q').value=b.dataset.query;year.value='';form.requestSubmit();form.scrollIntoView()};
