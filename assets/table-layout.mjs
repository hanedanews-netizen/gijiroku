import {supplement} from './supplement.mjs';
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
   if(x.edges?.[offset-1])x.edges[offset-1].forEach((style,n)=>{
    const value=({d:'3px double #475663',s:'1px solid #657684',n:'none'})[style];
    if(value)cell.style['border'+['Top','Right','Bottom','Left'][n]]=value;
   });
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
 const ordered=headings.length===changes.length&&changes.every((x,i)=>(x.t||'').includes(headings[i][0]));
 let cursor=0;
 for(const x of items){
  const full=x.body||clean((x.s||[]).map(s=>s[4]).join(''));
  if(full.length<6)continue;
  let pos=compact.indexOf(full,cursor),exact=pos>=0;
  if(!exact){
   if(x.localTable||x.rows||x.k==='aligned'||x.k==='continuation')continue;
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
// Keep PDF text inside the local ruled region. Only use dividers spanning
// the current row, so a merged heading retains its full available width.
function boundaries(grid){
 const vertical=[],horizontal=[];
 for(const [a,b,c,d,k] of grid){
  const l=Math.min(a,c),r=Math.max(a,c),t=Math.min(b,d),u=Math.max(b,d);
  if(u-t>3 && (r-l<3 || !k)){
   if(k===1)vertical.push([l,r,t,u]);
   else for(const x of new Set([l,r]))vertical.push([x-.28,x+.28,t,u]);
  }
  if(r-l>3 && (u-t<3 || !k)){
   if(k===1)horizontal.push([t,u,l,r]);
   else for(const y of new Set([t,u]))horizontal.push([y-.28,y+.28,l,r]);
  }
 }
 return {vertical,horizontal};
}
function fitRuns(x){
 const {vertical,horizontal}=boundaries(x.g);
 const runs=[];
 for(const run of x.s){
  const [a,b,w,size,text,origins]=run;
  if(origins){
   // Preserve individually positioned glyphs, leaving clearance above underlines.
   let baseline=b;
   for(const [top,,l,r] of horizontal){
    if(top>=b&&top<b+size*.28&&r>a&&l<a+w)baseline=Math.min(baseline,top-size*.28);
   }
   runs.push([a,baseline,w,size,text,origins]);continue;
  }
  if(!text.trim()){runs.push(run);continue}
  const mid=b-.38*size;
  const walls=vertical.filter(([, ,t,u])=>t<mid&&u>mid);
  const width=t=>[...t].reduce((v,c)=>v+(c.charCodeAt(0)<128 ? .52 : 1),0);
  const unit=Math.min(w/width(text),size*1.08);
  const span=unit*width(text);
  const crosses=walls.some(([l,r])=>r>a-.9&&l<a+span+.9);
  const bars=horizontal.filter(([t,u,l,r])=>u>b-size-1&&t<b+size*.24+1&&l<a+span&&r>a);
  if(!crosses&&!bars.length){runs.push(run);continue}
  // Prefer whitespace at a divider. PDFs also join adjacent labels without spaces.
  const splits=new Set([0,text.length]);
  for(const [l,r] of walls){
   if(l<=a+size*.4||r>=a+span-size*.4)continue;
   let best=size*1.1,cut=0;
   for(const m of text.matchAll(/\s+/gu)){
    const gap=a+unit*width(text.slice(0,m.index));
    const distance=Math.max(0,gap-r,l-gap-unit*width(m[0]));
    if(distance<best){
     best=distance;
     cut=m.index+Math.max(0,Math.min(m[0].length,Math.round(((l+r)/2-gap)/(unit*width(m[0][0])))));
    }
   }
   if(!cut && Math.min(l-a,a+span-r)>size*1.35){
    let offset=a,index=0;
    for(const ch of text){
     offset+=width(ch)*unit;index+=ch.length;
     const distance=Math.abs(offset-(l+r)/2);
     if(distance<best){best=distance;cut=index}
    }
   }
   if(cut)splits.add(cut);
  }
  let start=0;
  for(const end of [...splits].sort((a,b)=>a-b).slice(1)){
   const t=text.slice(start,end),left=a+width(text.slice(0,start))*unit;
   start=end;
   let len=width(t)*unit,center=left+len/2;
   let lo=-Infinity,hi=Infinity;
   for(const [l,r] of walls){
    if((l+r)/2<center)lo=Math.max(lo,r+.95);
    else hi=Math.min(hi,l-.95);
   }
   if(hi-lo<size*.45){runs.push([left,b,len,size,t]);continue}
   const pos=Math.max(lo,Math.min(left,hi-len));
   len=Math.min(len,hi-pos);
   let top=-Infinity,bottom=Infinity;
   for(const [t,u,l,r] of bars){
    if(l>=pos+len||r<=pos)continue;
    if((t+u)/2<mid)top=Math.max(top,u+.85);
    else bottom=Math.min(bottom,t-.85);
   }
   const fs=Math.min(size,(bottom-top)/1.23);
   const base=Math.max(top+fs*.97,Math.min(bottom-fs*.26,b));
   runs.push([pos,base,len,fs,t]);
  }
 }
 return runs;
}

export function draw(x,label){
 if(x.rows)return webTable(x);
 if(x.img){const img=elem('img');img.alt=label+'（公式PDFの該当部分）';img.loading='lazy';img.src='data:image/png;base64,'+x.img;return img}
 const runs=fitRuns(x);
 let left=0,top=0,right=x.w,bottom=x.h;
 for(const [a,b,w,size,t,origins] of runs){
  if(!t.trim())continue;
  left=Math.min(left,a-1);top=Math.min(top,b-size-1);
  right=Math.max(right,a+w+1,origins?.length?origins.at(-1)+size+1:0);
  bottom=Math.max(bottom,b+size*.3+1);
 }
 const pic=svg('svg',{viewBox:[left,top,right-left,bottom-top].join(' '),role:'img','aria-label':label});
 const g=svg('g',{stroke:'#283743','stroke-width':0.55,fill:'none'});
 for(const [a,b,c,d,k] of x.g){
  if(k===2)g.append(svg('line',{x1:a,y1:b,x2:c,y2:d}));
  else g.append(svg('rect',{x:a,y:b,width:Math.max(.4,c-a),height:Math.max(.4,d-b),fill:k?'#283743':'none',stroke:k?'none':'#283743'}))
 }
 pic.append(g);
 for(const [a,b,w,size,t,origins] of runs){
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
function name(x){if(x.k==='word')return '表 ｜ Word原本';if(x.k==='continuation')return '表（続き） ｜ PDF '+x.p+'頁';if(x.k==='aligned')return '列配置 ｜ PDF '+x.p+'頁';if(x.rows)return '表 ｜ 掲載開始頁 '+x.p;return (x.k==='compare'?'新旧対照表':x.k==='speech'?'発言欄':'表')+' ｜ PDF '+x.p+'頁'}
function figure(x,url){
 const wrap=elem('span');wrap.className='mt-figure';const head=elem('span');head.className='mt-head';
 const caption=elem('strong',name(x)),link=elem('a',x.k==='word'?'公式Word原本':x.rows?'公式Web本文':x.img?'公式PDFを開く':'公式PDFで照合');
 link.href=x.rows?url:url.split('#')[0]+'#page='+x.p;link.target='_blank';link.rel='noopener noreferrer';
 const scroller=elem('span');scroller.className='mt-scroll';scroller.tabIndex=0;
 const zoom=elem('button','拡大');zoom.type='button';zoom.onclick=()=>{zoom.textContent=scroller.classList.toggle('mt-zoom')?'元の倍率':'拡大'};
 if(x.note){
  const toggle=elem('button','原本の切り出しを表示');toggle.type='button';
  const note=elem('small',x.note);
  toggle.onclick=()=>{
   const original=scroller.dataset.original!=='1',part=original?x.original:x;
   scroller.dataset.original=original?'1':'0';
   scroller.style.setProperty('--mt-width',Math.ceil(part.w*1.6)+'px');
   scroller.style.setProperty('--mt-ratio',part.w+'/'+part.h);
   scroller.replaceChildren(draw(part,name(x)));
   toggle.textContent=original?'調整版を表示':'原本の切り出しを表示';
   note.textContent=original?'公式PDFの元の切り出し':x.note;
  };
  head.append(note,toggle);
 }
 head.append(caption,zoom);if(url)head.append(link);else head.append(elem('small','読込原本の表'));
 if(x.uncertain||x.after)head.append(elem('strong','要確認：原本と照合してください'));wrap.append(head,scroller);
 function paint(){
  if(scroller.firstChild)return;
  const result=draw(x,name(x));
  scroller.append(result);
  if(result.viewBox){
   const box=result.viewBox.baseVal;
   scroller.style.setProperty('--mt-ratio',box.width+'/'+box.height);
  }
 }
 if(x.rows||x.img||typeof IntersectionObserver!=='function')paint();
 else {const obs=new IntersectionObserver(es=>{if(!scroller.isConnected){obs.disconnect();return}if(es.some(e=>e.isIntersecting)){paint();obs.disconnect()}},{rootMargin:'500px'});obs.observe(scroller)}
 scroller.style.setProperty('--mt-width',Math.ceil(x.w*1.6)+'px');scroller.style.setProperty('--mt-ratio',x.w+'/'+x.h);
 return wrap;
}
export function setupTables(m,root,transcript,refresh){
 const inline=m.registeredTables?.length?m.registeredTables:null;
 const ext=extra[m.layoutKey],sup=supplement[m.layoutKey];
 const verified=sup&&sup[1]===m.layoutHash;
 const info=layouts[m.layoutKey];if((!m.pdfUrl&&!inline)||(!inline&&!verified&&!(ext&&ext[1]===m.layoutHash)&&!(info&&info[2]===m.layoutHash)))return null;
 if(!document.querySelector('link[data-mt]')){const css=elem('link');css.dataset.mt='1';css.rel='stylesheet';css.href=new URL('./table-layout.css?source=26',import.meta.url);document.head.append(css)}
 const panel=elem('div');panel.className='mt-panel';root.insertBefore(panel,transcript);
 panel.textContent='表を準備中…';
 const state={spans:[],url:m.pdfUrl||''};
 (async()=>{
  const [primary,more,patch]=await Promise.allSettled([
   info&&info[2]===m.layoutHash?loadData('layout',info[0]):[],
   ext&&ext[1]===m.layoutHash?loadData('layout2',ext[0]):{},
   verified?loadData('layout3',sup[0]):{}
  ]);
  if(!root.isConnected)return;
  const old=primary.value||[],added=inline?.map(x=>({...x,start:undefined,end:undefined,localTable:true}))||more.value?.[m.layoutKey]||[];
  const delta=patch.value?.[m.layoutKey];
  if(delta){
   for(const fix of delta.fix){
    const matches=old.filter(x=>x.img&&x.p===fix.p);
    if(matches.length===1)Object.assign(matches[0],{original:{...matches[0]}},fix);
   }
  }
  const restored=delta?.add||[];
  const styles=borders[m.layoutHash], tables=added.filter(x=>x.rows);
  if(!inline&&styles?.length===tables.length)tables.forEach((x,i)=>x.sourceStyle=styles[i]);
  const incomplete=patch.status==='rejected'||primary.status==='rejected'||more.status==='rejected';
  if(!restored.length&&!old.length&&!added.length){if(incomplete)throw Error();panel.remove();return}
  const web=m.webPages||[];
  const items=[...old,...restored,...added.filter(x=>!x.rows||m.layoutReport||web.some(page=>page.number===x.p))].sort((a,b)=>a.p-b.p);
  if(!items.length){panel.remove();return}
  // Keep old source locations independent of the newly detected column regions.
  locate(m.text,old);
  locate(m.text,added.filter(x=>!x.rows||m.layoutReport));
  // Never suppress transcript content on an approximate match.
  locate(m.text,restored.slice().sort((a,b)=>a.p-b.p));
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
  function show(){preview.replaceChildren(figure(items[pick.selectedIndex],state.url));toggle.textContent='閉じる'}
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
