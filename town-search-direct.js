const $=id=>document.getElementById(id),cards=[...document.querySelectorAll('article')],cache={},norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
async function index(y){
 if(!cache[y])cache[y]=(async()=>{
 const r=await fetch(y+'.gz');if(!r.ok)throw Error();
 let b=new Uint8Array(await r.arrayBuffer());
 if(b[0]===31)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const a=JSON.parse(new TextDecoder().decode(b));let pos=0;
 for(const c of cards)if(c.dataset.year===y){c.words=a.slice(pos,pos+Number(c.dataset.n));pos+=Number(c.dataset.n)}
 if(pos!==a.length)throw Error()
 })().catch(e=>{delete cache[y];throw e});return cache[y]
}
let seq=0;
async function render(){
 const ticket=++seq,y=$('year').value,q=$('q').value.trim().split(/\s+/).map(norm).filter(Boolean);
 let count=0,failed=false;
 if(q.length){$('status').textContent='検索中…';try{await Promise.all((y?[y]:['2023','2024','2025']).map(index))}catch{failed=true}}
 if(ticket!==seq)return;
 for(const c of cards){
 const hits=c.querySelector('.hits');hits.replaceChildren();c.hidden=!!y&&c.dataset.year!==y;if(c.hidden)continue;
 const title=norm(c.querySelector('h3').textContent),url=c.querySelector('.source').href;
 if(q.length){const pages=[];c.words?.forEach((s,i)=>{if(q.every(w=>s.includes(w)))pages.push(i+1)});
 c.hidden=!pages.length&&!q.every(w=>title.includes(w));
 if(pages.length){const d=document.createElement('details'),m=document.createElement('summary');m.textContent='該当ページを開く（'+pages.length+'ページ）';d.append(m);for(const p of pages){const a=document.createElement('a');a.href=url+'#page='+p;a.textContent=p+'頁';a.target='_blank';a.rel='noopener noreferrer';d.append(a)}hits.append(d)}
 }if(!c.hidden)count++
 }
 $('status').textContent=(failed?'一部の本文索引を読み込めませんでした。会議名と取得済み索引の結果です。':'')+count+'件';
}
$('search').onsubmit=e=>{e.preventDefault();render()};$('year').onchange=render;$('clear').onclick=()=>{$('q').value='';$('year').value='';render()};render()

