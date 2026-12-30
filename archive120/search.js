import {cleanPages,blocks,excerpt} from './layout.mjs?v=1';
'use strict';
const $=s=>document.querySelector(s),el=(tag,text)=>{const a=document.createElement(tag);a.textContent=text;return a};
const cache=new Map(),dialog=$('dialog');
const fold=s=>s.normalize('NFKC').replace(/[\s\u200b]+/g,'').toLowerCase();
const number=n=>n.toLocaleString('ja');
let serial=0,results=[],terms=[],offset=0,marks=[],current=0;
function updateHeading(council){
 const name=council?.[2]||'地方議会';
 document.title=$('h1').textContent=name+'の会議録を探す';
 const counts=council?council.slice(4):catalog.flatMap(row=>row.slice(4));
 const scope=council?'この議会':'全'+number(catalog.length)+'議会';
 $('#total').textContent=scope+'の収録資料 '+number(counts.reduce((a,b)=>a+b,0))+' 件　｜　一部の年・会議は未収録です';
}
$('a[href="収録点検.csv"]').textContent=number(catalog.length*5)+'区分の点検 CSV';
updateHeading();
const displayTitle=title=>title.replace(/([［[(（])\s*(Word|PDF|docx?)\s*$/iu,(_,open,format)=>'（'+format+'）');
let displayed=[];
function groupMatches(rows){
 const seen=new Map(),items=[];
 for(const d of rows){
  const ids=sameText[d.code]?.find(group=>group.includes(d.idx));
  if(!ids){items.push(d);continue}
  if(!seen.has(ids)){
   seen.set(ids,d);d.alternates=[];items.push(d);
  }else seen.get(ids).alternates.push(d);
 }
 return items;
}
const covered=catalog.reduce((s,r)=>s+r.slice(4).filter(Boolean).length,0);
$('#span').textContent='全収録議会の状況　2021～2025年の'+number(catalog.length*5)+'区分中、'+covered+'区分に本文あり。未収録は'+(catalog.length*5-covered)+'区分です。各年の収録範囲は下の一覧をご覧ください。';
for(const [code,pref,name,url,...counts] of catalog){
 $('#c').add(new Option(pref+' '+name,code));
 const tr=el('tr',''),b=el('button',name),td=el('td',''),a=el('a','公式');
 a.href=url;a.target='_blank';a.rel='noopener noreferrer';
 b.onclick=()=>{$('#c').value=code;$('#coverage').open=false;search()};
 td.append(b);tr.append(td,...counts.map(n=>el('td',n||'—')));
 const last=el('td','');last.append(a);flagSource(a);tr.append(last);$('tbody').append(tr);
}
async function loadPack(code){
 const response=await fetch(code+'.bin');
 if(!response.ok)throw Error(code);
 const body=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text();
 return JSON.parse(body).map(([year,title,kind,url,body])=>({year,title,kind,url,body:cleanPages(body)}));
}
function load(code){
 if(!cache.has(code)){
  const promise=loadPack(code);
  cache.set(code,promise);
  while(cache.size>2)cache.delete(cache.keys().next().value);
  promise.catch(()=>{if(cache.get(code)===promise)cache.delete(code)});
 }
 return cache.get(code);
}
function highlight(container,text,words){
 if(!words.length){container.textContent=text;return}
 const escaped=words.map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'));
 const re=new RegExp(escaped.join('|'),'giu');
 let pos=0;
 for(const m of text.matchAll(re)){
  container.append(text.slice(pos,m.index),el('mark',m[0]));pos=m.index+m[0].length;
 }
 container.append(text.slice(pos));
}
function move(step){
 if(!marks.length)return;
 if(marks[current])marks[current].className='';
 current=(current+step+marks.length)%marks.length;
 marks[current].className='on';marks[current].scrollIntoView({block:'center'});
 $('#pos').textContent=(current+1)+' / '+marks.length;
}
// Combining strokes extracted from PDF rules form a single, unbreakable glyph.
// Keep the source text and selection intact. Only change how the run is painted.
function fitRules(container){
 const iterator=document.createTreeWalker(container,NodeFilter.SHOW_TEXT);
 const nodes=[];
 while(iterator.nextNode()){
  if(/[\u0332-\u0336]{4}/u.test(iterator.currentNode.data))nodes.push(iterator.currentNode);
 }
 for(const node of nodes){
  const fragment=document.createDocumentFragment();
  for(const part of node.data.split(/([\u0332-\u0336]{4,})/u)){
   if(/^[\u0332-\u0336]/u.test(part)){
    const rule=el('span',part);rule.className='pdf-rule';fragment.append(rule);
   }else fragment.append(part);
  }
  node.replaceWith(fragment);
 }
}
function openDoc(d){
 $('#meta').textContent=d.label+'　'+displayTitle(d.title);
 const source=$('#source');
 source.parentElement.querySelector('.link-warning')?.remove();
 source.removeAttribute('aria-disabled');source.removeAttribute('title');
 source.href=d.url;flagSource(source);
 const variants=$('#variants');variants.replaceChildren();
 for(const other of d.variants){
  const link=el('a','同じ本文の別原典　'+displayTitle(other.title)+' ↗');
  link.href=other.url;link.target='_blank';link.rel='noopener noreferrer';
  variants.append(link,document.createElement('br'));flagSource(link);
 }
 const body=$('#body');body.replaceChildren();
 for(const block of blocks(d.body)){
  if(!block.rows){body.append(block.text);continue}
  const table=el('table',''),width=Math.max(...block.rows.map(r=>r.length));
  block.rows.forEach((row,i)=>{
   const tr=table.insertRow();
   for(const value of row){
    const cell=el(block.header&&i===0?'th':'td',value);
    if(row.length===1)cell.colSpan=width;
    tr.append(cell);
   }
  });
  body.append(table);
 }
 marks=[];
 if(terms.length){
  // Match the searchable text across node boundaries, keeping one navigation
  // target per hit even when it spans multiple table cells.
  const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT),nodes=[];
  let line='';
  while(walker.nextNode()){
   const node=walker.currentNode,base=line.length,starts=[],ends=[];
   let pos=0;
   for(const ch of node.data){
    const part=fold(ch);
    for(let k=0;k<part.length;k++){starts.push(pos);ends.push(pos+ch.length)}
    pos+=ch.length;line+=part;
   }
   nodes.push({node,base,starts,ends});
  }
  const spans=[];
  for(const w of terms){
   for(let z=line.indexOf(w);z>=0;z=line.indexOf(w,z+w.length))spans.push([z,z+w.length]);
  }
  spans.sort((a,b)=>a[0]-b[0]||b[1]-a[1]);
  let index=0,last=0;
  for(const {node,base,starts,ends} of nodes){
   const end=base+starts.length,frag=document.createDocumentFragment();
   let at=0;
   while(index<spans.length&&spans[index][0]<end){
    const [l,r]=spans[index];
    if(l<last||r<=base){index++;continue}
    const start=starts[Math.max(0,l-base)],stop=ends[Math.min(r,end)-base-1];
    if(start>=at){
     const mark=el('mark',node.data.slice(start,stop));
     frag.append(node.data.slice(at,start),mark);
     if(l>=base)marks.push(mark);
     at=stop;
    }
    if(r>end)break;
    last=r;index++;
   }
   if(at){frag.append(node.data.slice(at));node.replaceWith(frag)}
  }
 }
 fitRules(body);
 current=0;
 $('#prev').hidden=$('#next').hidden=!marks.length;$('#pos').textContent='';
 dialog.showModal();dialog.scrollTop=0;move(0);
}
function show(){
 for(const d of displayed.slice(offset,offset+25)){
  const a=el('article',''),b=el('button',displayTitle(d.title)),p=el('p','');
  b.onclick=async()=>{
   const token=serial;b.disabled=true;
   try{const pack=await load(d.code),doc=pack[d.idx];
    if(token===serial)openDoc({...doc,variants:(d.alternates||[]).map(x=>pack[x.idx]),flat:terms.length?fold(doc.body):'',label:d.label});
   }catch(e){$('#status').textContent='本文を読めません。再読み込みしてお試しください。'}
   finally{b.disabled=false}
  };
  const z=d.z;
  if(terms.length)highlight(p,(z?'…':'')+d.preview+'…',terms);
  else p.textContent=excerpt(d.preview)+'…';
  if(d.alternates?.length)a.append(el('small','同じ本文の原典 '+(1+d.alternates.length)+'件　'));
  fitRules(p);
  a.append(el('small',d.label+'　'+number(d.len)+'文字'),el('br',''),b,p);$('#results').append(a);
 }
 offset+=25;$('#more').hidden=offset>=displayed.length;
}
async function search(){
 const id=++serial,code=$('#c').value,y=Number($('#y').value),bar=$('progress');
 const list=catalog.filter(r=>!code||r[0]===code);
 updateHeading(code?list[0]:null);
 terms=[...new Set($('#q').value.split(/\s+/).map(fold).filter(Boolean))];
 results=[];offset=0;$('#results').replaceChildren();$('#more').hidden=true;
 bar.max=list.length;bar.value=0;bar.hidden=false;
 const failures=[];
 for(const [c,p,n] of list){
  $('#status').textContent=(bar.value+1)+' / '+list.length+'　'+n+'を読み込み中…';
  try{
   const listRows=directory[c];
   if(!terms.length){
    listRows.forEach(([year,title,kind,len,preview],idx)=>{
     if(!y||year===y)results.push({code:c,idx,year,title,len,preview,label:n+'　'+year+'年　'+kind});
    });
   }else if(!y||listRows.some(r=>r[0]===y)){
    const docs=await load(c);if(id!==serial)return;
    if(docs.length!==listRows.length)throw Error('資料数の不一致');
    for(const [idx,d] of docs.entries()){
     if(y&&d.year!==y)continue;
     const flat=fold(d.body);
     if(!terms.every(w=>flat.includes(w)))continue;
     const z=Math.max(0,flat.indexOf(terms[0])-48);
     results.push({code:c,idx,year:d.year,title:d.title,label:n+'　'+d.year+'年　'+d.kind,len:d.body.length,z,preview:(' '+flat.slice(z,z+160)).slice(1).split('').join('')});
    }
   }
  }catch(e){failures.push(n)}
  if(id!==serial)return;
  bar.value++;if(terms.length&&bar.value%4===0)await new Promise(resolve=>setTimeout(resolve,0));
  if(id!==serial)return;
 }
 displayed=groupMatches(results);
 bar.hidden=true;
 $('#status').textContent=number(results.length)+' 資料'+(displayed.length===results.length?'':'（同じ本文をまとめて'+number(displayed.length)+'件表示）')+(failures.length?'　読込失敗：'+failures.join('、')+'。再読み込みしてお試しください。':!results.length?'　該当なし。収録状況もご確認ください。':'');
 show();
}
$('form').onsubmit=e=>{e.preventDefault();search()};
$('#c').onchange=$('#y').onchange=search;
$('#more').onclick=show;$('#next').onclick=()=>move(1);$('#prev').onclick=()=>move(-1);$('#close').onclick=()=>dialog.close();
dialog.onclose=()=>{$('#body').replaceChildren();marks=[]};
const initial=new URLSearchParams(location.search).get('council');
if(catalog.some(r=>r[0]===initial)){$('#c').value=initial;search()}
else $('#status').textContent='検索語を入力するか、議会・年を選択してください。';
