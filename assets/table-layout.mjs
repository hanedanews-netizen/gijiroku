import {tabLayouts,webTable} from './tabular.mjs';
// Match only the exact revision of a meeting. All offsets remain in source UTF-16 units.
import {layouts} from './table-index.mjs';
const elem=(tag,txt)=>{const n=document.createElement(tag);if(txt)n.textContent=txt;return n};
const svg=(tag,a)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(a))n.setAttribute(k,v);return n};
const clean=t=>t.replace(/\s/g,'');
export function locate(text,items){
 const compact=clean(text),map=new Uint32Array(compact.length+1);
 for(let i=0,j=0;i<text.length;i++)if(!/\s/.test(text[i]))map[j++]=i;
 map[compact.length]=text.length;
 // Repeated side-by-side titles on rotated pages can have clipped text at the margin.
 // Use occurrence order only if both sources have exactly the same ordered titles.
 const titles=/改正後改正前|改正前改正後|現行改正案|改正案現行/g;
 const headings=[...compact.matchAll(titles)],changes=items.filter(x=>x.k==='compare');
 const ordered=headings.length===changes.length&&changes.every((x,i)=>x.t.includes(headings[i][0]));
 let cursor=0;
 for(const x of items){
  const full=x.body||clean((x.s||[]).map(s=>s[4]).join(''));
  if(full.length<6)continue;
  let pos=compact.indexOf(full,cursor),exact=pos>=0;
  if(!exact){
   if(ordered&&x.k==='compare'){
    const at=headings[changes.indexOf(x)].index;
    if(at>=cursor){x.start=x.end=map[at];cursor=at+6;continue}
   }
   const prefix=full.slice(0,28);
   if(prefix.length<12)continue;
   pos=compact.indexOf(prefix,cursor);
   if(pos<0||compact.indexOf(prefix,pos+1)>=0)continue;
  }
  x.start=map[pos];x.end=exact?map[pos+full.length-1]+1:x.start;
  cursor=pos+(exact?full.length:1);
 }
}
function draw(x,label){
 if(x.rows)return webTable(x);
 if(x.img){const img=elem('img');img.alt=label+'（公式PDFの該当部分）';img.loading='lazy';img.src='data:image/png;base64,'+x.img;return img}
 const pic=svg('svg',{viewBox:'0 0 '+x.w+' '+x.h,role:'img','aria-label':label});
 const g=svg('g',{stroke:'#283743','stroke-width':0.55,fill:'none'});
 for(const [a,b,c,d,k] of x.g){
  if(k===2)g.append(svg('line',{x1:a,y1:b,x2:c,y2:d}));
  else g.append(svg('rect',{x:a,y:b,width:Math.max(.4,c-a),height:Math.max(.4,d-b),fill:k?'#283743':'none',stroke:k?'none':'#283743'}))
 }
 pic.append(g);
 for(const [a,b,w,size,t] of x.s){
  const advance=[...t].reduce((v,c)=>v+(c.charCodeAt(0)<128 ? .52 : 1)*size,0);
  const n=svg('text',{x:a,y:b,'font-size':size,fill:'#142431','font-family':'serif',textLength:Math.min(w,advance*1.08),lengthAdjust:'spacingAndGlyphs','xml:space':'preserve'});
  n.textContent=t;pic.append(n);
 }
 return pic;
}
function name(x){if(x.rows)return '表 ｜ 掲載開始頁 '+x.p;return (x.k==='compare'?'新旧対照表':x.k==='speech'?'発言欄':'表')+' ｜ PDF '+x.p+'頁'}
function figure(x,url){
 const wrap=elem('span');wrap.className='mt-figure';const head=elem('span');head.className='mt-head';
 const caption=elem('strong',name(x)),link=elem('a',x.rows?'公式Web本文':x.img?'公式PDFを開く':'公式PDFで照合');
 link.href=x.rows?url:url.split('#')[0]+'#page='+x.p;link.target='_blank';link.rel='noopener noreferrer';
 const scroller=elem('span');scroller.className='mt-scroll';scroller.tabIndex=0;
 const zoom=elem('button','拡大');zoom.type='button';zoom.onclick=()=>{zoom.textContent=scroller.classList.toggle('mt-zoom')?'元の倍率':'拡大'};
 head.append(caption,zoom,link);wrap.append(head,scroller);
 function paint(){if(!scroller.firstChild)scroller.append(draw(x,name(x)))}
 if(x.rows||x.img||typeof IntersectionObserver!=='function')paint();
 else {const obs=new IntersectionObserver(es=>{if(!scroller.isConnected){obs.disconnect();return}if(es.some(e=>e.isIntersecting)){paint();obs.disconnect()}},{rootMargin:'500px'});obs.observe(scroller)}
 scroller.style.setProperty('--mt-width',Math.ceil(x.w*1.6)+'px');scroller.style.setProperty('--mt-ratio',x.w+'/'+x.h);
 return wrap;
}
export function setupTables(m,root,transcript,refresh){
 const web=m.webPages?tabLayouts(m.webPages):[];
 const info=layouts[m.layoutKey];if(!m.pdfUrl||(!web.length&&(!info||info[2]!==m.layoutHash)))return null;
 if(!document.querySelector('link[data-mt]')){const css=elem('link');css.dataset.mt='1';css.rel='stylesheet';css.href=new URL('./table-layout.css',import.meta.url);document.head.append(css)}
 const panel=elem('div');panel.className='mt-panel';root.insertBefore(panel,transcript);
 panel.textContent='表を準備中…';
 const state={spans:[],url:m.pdfUrl};
 (async()=>{
  let items=web;
  if(!web.length){
  const r=await fetch(new URL('../layout/'+info[0]+'.txt',import.meta.url));if(!r.ok)throw Error();
  const bytes=Uint8Array.from(atob(await r.text()),c=>c.charCodeAt(0));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
  if(!hash.startsWith(info[0]))throw Error();
  items=JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
  if(items.length!==info[1]||!root.isConnected)return;
  locate(m.text,items);
  }else await Promise.resolve();
  state.spans=items.filter(x=>x.start!=null&&x.k!=='speech');
  const pick=elem('select'),preview=elem('div'),toggle=elem('button','表示');toggle.type='button';pick.setAttribute('aria-label','表を選択');
  items.forEach((x,i)=>pick.add(new Option((i+1)+'. '+name(x),String(i))));
  pick.selectedIndex=Math.max(0,items.findIndex(x=>x.k==='compare'));
  function show(){preview.replaceChildren(figure(items[pick.selectedIndex],m.pdfUrl));toggle.textContent='閉じる'}
  pick.onchange=show;toggle.onclick=()=>{if(preview.childNodes.length){preview.replaceChildren();toggle.textContent='表示'}else show()};
  panel.replaceChildren(elem('strong','表・新旧対照（'+items.length+'件）'),pick,toggle,elem('small',web.length?'掲載本文の区切りから列を復元。空欄は公式資料をご確認ください。':'原本の配置を再現。位置を特定できた表は本文にも表示します。横にスクロールできます。'),preview);
  refresh();
 })().catch(()=>{panel.textContent='表の読込に失敗しました。公式PDFをご確認ください。'});
 return state;
}
export function insertTables(state,span,start,end,text,flow){
 if(!state?.spans.length)return false;
 let pos=start,found=false;
 for(const x of state.spans){
  if(x.start<pos||x.start>=end)continue;
  found=true;
  span.append(document.createTextNode(flow(text.slice(pos,x.start))),figure(x,state.url));
  pos=x.start;
  if(x.end>pos&&x.end<=end){
   const detail=elem('details');detail.className='mt-extract';detail.append(elem('summary','表の抽出文字を確認'),document.createTextNode(text.slice(pos,x.end)));span.append(detail);pos=x.end;
  }
 }
 if(found)span.append(document.createTextNode(flow(text.slice(pos,end))));
 return found;
}
