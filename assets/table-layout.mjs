import {borders} from './source-borders.mjs';
import {extra} from './extra-tables.mjs';
async function loadData(dir,hash){
 const r=await fetch(new URL('../'+dir+'/'+hash+'.txt',import.meta.url));
 if(!r.ok)throw Error('table file');
 const bytes=Uint8Array.from(atob(await r.text()),ch=>ch.charCodeAt(0));
 const sum=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 if(!sum.startsWith(hash))throw Error('table version');
 return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
export function webTable(x){
 const table=elem('table');table.className='mt-web';
 const style=x.sourceStyle;
 let offset=0;
 if(style){
  const [border,gap,pad]=style;
  table.classList.add('mt-original');
  table.setAttribute('border',String(border));
  table.style.borderSpacing=gap+'px';
  table.style.setProperty('--mt-pad',pad+'px');
  table.style.borderWidth=border+'px';
 }
 const pairs=/^件名$/.test(clean(x.rows[0][0][0]));
 for(const [i,cells] of x.rows.entries()){
  const tr=table.insertRow();
  for(const [j,[value,rs,cs]] of cells.entries()){
   const title=pairs?j===0:i===0;
   const cell=elem(title?'th':'td',value);
   if(title)cell.scope=pairs?'row':'col';
   if(style){
    const code=style[3][offset++]||'n';
    cell.style.textAlign=({c:'center',r:'right',l:'left'})[code.toLowerCase()]||'left';
    if(code===code.toUpperCase())cell.style.whiteSpace='pre';
   }
   cell.rowSpan=rs;cell.colSpan=cs;tr.append(cell);
  }
 }
 return table;
}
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
   if(x.rows||x.k==='aligned')continue;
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
 for(const [a,b,w,size,t,origins] of x.s){
  if(origins){
   const n=svg('text',{x:origins.join(' '),y:b,'font-size':size,fill:'#142431','font-family':'serif','xml:space':'preserve'});
   n.style.whiteSpace='pre';n.style.fontVariantLigatures='none';n.textContent=t;pic.append(n);continue;
  }
  const advance=[...t].reduce((v,c)=>v+(c.charCodeAt(0)<128 ? .52 : 1)*size,0);
  const n=svg('text',{x:a,y:b,'font-size':size,fill:'#142431','font-family':'serif',textLength:Math.min(w,advance*1.08),lengthAdjust:'spacingAndGlyphs','xml:space':'preserve'});
  n.textContent=t;pic.append(n);
 }
 return pic;
}
function name(x){if(x.k==='aligned')return '列配置 ｜ PDF '+x.p+'頁';if(x.rows)return '表 ｜ 掲載開始頁 '+x.p;return (x.k==='compare'?'新旧対照表':x.k==='speech'?'発言欄':'表')+' ｜ PDF '+x.p+'頁'}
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
 const ext=extra[m.layoutKey];
 const info=layouts[m.layoutKey];if(!m.pdfUrl||(!(ext&&ext[1]===m.layoutHash)&&!(info&&info[2]===m.layoutHash)))return null;
 if(!document.querySelector('link[data-mt]')){const css=elem('link');css.dataset.mt='1';css.rel='stylesheet';css.href=new URL('./table-layout.css?source=1',import.meta.url);document.head.append(css)}
 const panel=elem('div');panel.className='mt-panel';root.insertBefore(panel,transcript);
 panel.textContent='表を準備中…';
 const state={spans:[],url:m.pdfUrl};
 (async()=>{
  const [primary,more]=await Promise.allSettled([
   info&&info[2]===m.layoutHash?loadData('layout',info[0]):[],
   ext&&ext[1]===m.layoutHash?loadData('layout2',ext[0]):{}
  ]);
  if(!root.isConnected)return;
  const old=primary.value||[],added=more.value?.[m.layoutKey]||[];
  const styles=borders[m.layoutHash], tables=added.filter(x=>x.rows);
  if(styles?.length===tables.length)tables.forEach((x,i)=>x.sourceStyle=styles[i]);
  const incomplete=primary.status==='rejected'||more.status==='rejected';
  if(!old.length&&!added.length){if(incomplete)throw Error();panel.remove();return}
  const web=m.webPages||[];
  const items=[...old,...added.filter(x=>!x.rows||web.some(page=>page.number===x.p))].sort((a,b)=>a.p-b.p);
  if(!items.length){panel.remove();return}
  // Keep old source locations independent of the newly detected column regions.
  locate(m.text,old);
  locate(m.text,added.filter(x=>!x.rows));
  let offset=0;
  for(const page of web){
   const selected=items.filter(x=>x.rows&&x.p===page.number);
   locate(page.text,selected);
   for(const x of selected)if(x.start!=null){x.start+=offset;x.end+=offset}
   offset+=page.text.length+2;
  }
  state.spans=items.filter(x=>x.start!=null&&x.k!=='speech'&&(x.k!=='aligned'||x.end>x.start)).sort((a,b)=>a.start-b.start);
  const pick=elem('select'),preview=elem('div'),toggle=elem('button','表示');toggle.type='button';pick.setAttribute('aria-label','表を選択');
  items.forEach((x,i)=>pick.add(new Option((i+1)+'. '+name(x),String(i))));
  pick.selectedIndex=Math.max(0,items.findIndex(x=>x.k==='compare'));
  function show(){preview.replaceChildren(figure(items[pick.selectedIndex],m.pdfUrl));toggle.textContent='閉じる'}
  pick.onchange=show;toggle.onclick=()=>{if(preview.childNodes.length){preview.replaceChildren();toggle.textContent='表示'}else show()};
  panel.replaceChildren(elem('strong','表・新旧対照（'+items.length+'件）'),pick,toggle,elem('small',incomplete?'一部の表を読み込めませんでした。公式原本をご確認ください。':web.length?'公式Web本文の行・列とセル結合を反映しています。':'原本の配置を再現。位置を特定できた表は本文にも表示します。横にスクロールできます。'),preview);
  refresh();
 })().catch(()=>{panel.textContent='表の読込に失敗しました。公式原本をご確認ください。'});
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
