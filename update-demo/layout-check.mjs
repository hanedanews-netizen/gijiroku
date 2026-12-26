import {webTable} from '../assets/table-layout.mjs?demo=26';
const clean=s=>s.replace(/\s/g,''), check=(v,s)=>{if(!v)throw Error(s)};
const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const kids=(e,n)=>Array.from(e?.children||[]).filter(x=>x.localName===n);
const one=(e,n)=>kids(e,n)[0],val=e=>e?.getAttributeNS(W,'val');
const content=e=>Array.from(e.getElementsByTagNameNS(W,'t'),n=>n.textContent).join('');
export function wordTables(root){
 return Array.from(root.getElementsByTagNameNS(W,'tbl'),tab=>{
  check(!tab.getElementsByTagNameNS(W,'tbl').length,'入れ子の表はPDFで確認してください。');
  const rows=[],border=one(one(tab,'tblPr'),'tblBorders');
  const borders=Array.from(border?.children||[],val);
  const none=borders.length&&borders.every(x=>['nil','none'].includes(x));
  let prior=[],flags='',width=0;const edges=[];
  for(const tr of kids(tab,'tr')){
   const row=[],next=[];let col=0;
   const add=(cell,count)=>{for(let j=0;j<count;j++)next[col++]=cell};
   for(const tc of kids(tr,'tc')){
    const pr=one(tc,'tcPr'),span=Number(val(one(pr,'gridSpan'))||1),vm=one(pr,'vMerge');
    check(Number.isInteger(span)&&span>0&&span<=128&&!one(pr,'hMerge'),'未対応の結合セルがあります。');
    const text=kids(tc,'p').map(p=>Array.from(p.getElementsByTagNameNS(W,'*'),n=>n.localName==='t'?n.textContent:n.localName==='tab'?'\t':['br','cr'].includes(n.localName)?'\n':'').join('')).join('\n');
    if(vm&&val(vm)!=='restart'){
     const above=prior[col];
     check(above&&above[2]===span&&!text.trim()&&prior.slice(col,col+span).every(x=>x===above),'縦結合の範囲を確認してください。');
     above[1]++;add(above,span);continue;
    }
    const cell=[text,1,span];row.push(cell);
    const own=one(pr,'tcBorders'),gridWidth=kids(one(tab,'tblGrid'),'gridCol').length;
    edges.push(['top','right','bottom','left'].map((side,i)=>{
     const inner=[rows.length>0,gridWidth>col+span,tr!==kids(tab,'tr').at(-1),col>0][i];
     const style=val(one(own,side))||val(one(border,inner?(i%2?'insideV':'insideH'):side));
     return ['none','nil'].includes(style)?'n':style==='double'?'d':style?'s':'';
    }));add(vm?cell:null,span);
    let align=({center:'c',right:'r',end:'r'})[val(one(one(one(tc,'p'),'pPr'),'jc'))]||'l';
    flags+=one(pr,'noWrap')?align.toUpperCase():align;
   }
   width=width||col;check(col===width&&width>0,'表の列数が揃いません。PDFで確認してください。');
   rows.push(row);prior=next;
  }
  const body=clean(content(tab));
  check(rows[0]?.length&&body===clean(rows.flatMap(r=>r.map(c=>c[0])).join('')),'原本と表の文字が一致しません。');
  return {k:'word',p:1,rows,body,sourceStyle:[none?0:1,0,6,flags],edges};
 });
}

function canvas(w,h){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 return c.getContext('2d',{willReadFrequently:true});
}
const dark=(pixels,i)=>pixels[i*4]+pixels[i*4+1]+pixels[i*4+2]<480;
function regions(ink,w,h){
 const lines=[];
 for(const vertical of [true,false]){
  const n=vertical?w:h,m=vertical?h:w;
  for(let i=0;i<n;i++){
   let a=0;
   for(let j=0;j<=m;j++){
    if(j<m&&dark(ink,vertical?j*w+i:i*w+j))continue;
    if(j-a>=(vertical?27:48)){
     const prev=lines.at(-1);
     if(prev&&prev.v===vertical&&prev.i===i-1&&Math.abs(prev.a-a)<3&&Math.abs(prev.b-j)<3)prev.i=i;
     else lines.push({v:vertical,i,a,b:j});
    }
    a=j+1;
   }
  }
 }
 check(lines.length<6000,'罫線が多すぎるページがあります。分割してお試しください。');
 const boxes=[];
 for(const {v,i,a,b} of lines){
  const box=v?[i,a,i,b,1,0]:[a,i,b,i,0,1];
  for(let j=boxes.length-1;j>=0;j--){
   const z=boxes[j];
   const rails=v&&z[4]&&Math.abs(z[1]-a)<5&&Math.abs(z[3]-b)<5&&b-a>60;
   if(!rails&&(box[0]>z[2]+5||box[2]<z[0]-5||box[1]>z[3]+5||box[3]<z[1]-5))continue;
   for(let k=0;k<4;k++)box[k]=(k<2?Math.min:Math.max)(box[k],z[k]);
   box[4]+=z[4];box[5]+=z[5];boxes.splice(j,1);
  }
  boxes.push(box);
 }
 return boxes.filter(([l,t,r,b,v,u])=>r-l>65&&b-t>25&&(v>=3||v>=2&&u>=2));
}
function columns(words){
 const rows=[];let last;
 for(const a of [...words].sort((a,b)=>a.y-b.y||a.x-b.x)){
  if(!last||Math.abs(last[0].y-a.y)>4){last=[];rows.push(last)}
  last.push(a);
 }
 const boxes=[];let group=[];
 function flush(){
  if(group.length>=3){
   const all=group.flat(),text=all.map(a=>a.str).join('');
   if(!/[。！？]/u.test(text)&&(group.every(r=>r.length>=3)||/改正|現行|氏名|議席|区分|合計|金額|委員|議員|予算|決算/.test(text)))
    boxes.push([Math.min(...all.map(a=>a.x)),Math.min(...all.map(a=>a.y-a.h)),Math.max(...all.map(a=>a.x+a.w)),Math.max(...all.map(a=>a.y+a.h*.3)),0,0]);
  }
  group=[];
 }
 for(const row of rows){
  row.sort((a,b)=>a.x-b.x);const cells=[];
  for(const a of row)if(!cells.length||a.x-cells.at(-1).x-cells.at(-1).w>11)cells.push({...a});else{
   const z=cells.at(-1);z.w=Math.max(z.w,a.x+a.w-z.x);z.str+=a.str;
  }
  const prev=group.at(-1);
  if(cells.length<2||prev&&(cells[0].y-prev[0].y>85||cells.filter(x=>prev.some(y=>Math.abs(x.x-y.x)<9||Math.abs(x.x+x.w-y.x-y.w)<9)).length<2))flush();
  if(cells.length>=2)group.push(cells);
 }
 flush();return boxes;
}
async function checksum(data){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
}
async function png(ctx){
 const url=ctx.canvas.toDataURL('image/png');
 const image=new Image();image.src=url;await image.decode();
 const {width:w,height:h}=ctx.canvas,copy=canvas(w,h);copy.drawImage(image,0,0);
 const src=ctx.getImageData(0,0,w,h).data,decoded=copy.getImageData(0,0,w,h).data;
 check(src.every((x,i)=>decoded[i]===x),'原本画像の画素照合に失敗しました。');
 return {img:url.split(',')[1],pixelHash:await checksum(src),w:w/1.6,h:h/1.6};
}
function contacts(text,lines,w,h){
 const occupied=new Uint8Array(h),hit=new Set();let count=0;
 for(let i=0;i<w*h;i++)if(dark(text,i)){
  const y=Math.floor(i/w);occupied[y]=1;
  if(dark(lines,i)){hit.add(y);count++}
 }
 if(!count)return {before:0,after:0};
 const corrected=text.slice();
 for(let y=0;y<h;y++){
  if(!occupied[y])continue;
  const start=y;let clash=false;
  while(y<h&&occupied[y]){if(hit.has(y))clash=true;y++}
  if(!clash)continue;
  for(const step of [-2,-3,2,3]){
   if(start+step<1||y+step>=h)continue;
   let ok=true;
   for(let j=start+step-1;j<=y+step;j++)if((j<start||j>=y)&&occupied[j])ok=false;
   for(let i=start*w;ok&&i<y*w;i++)if(dark(text,i)&&[-1,0,1].some(d=>dark(lines,i+(step+d)*w)))ok=false;
   if(!ok)continue;
   corrected.fill(255,start*w*4,y*w*4);
   corrected.set(text.subarray(start*w*4,y*w*4),(start+step)*w*4);
   for(let j=start+step;j<y+step;j++)occupied[j]=1;
   break;
  }
 }
 let after=0,delta=0;
 for(let i=0;i<w*h;i++){
  if(dark(corrected,i)&&dark(lines,i))after++;
  delta+=Number(dark(corrected,i))-Number(dark(text,i));
 }
 return delta||after?{before:count,after:count}:{before:count,after,corrected};
}
export async function inspectPage(page,items,lib){
 const view=page.getViewport({scale:1.6}),w=Math.ceil(view.width),h=Math.ceil(view.height);
 check(w*h<=9000000,'大判PDFはページを分割してください。');
 const render=async filter=>{
  const ctx=canvas(w,h);
  await page.render({canvasContext:ctx,viewport:view,operationsFilter:filter,annotationMode:lib.AnnotationMode.DISABLE}).promise;
  return ctx;
 };
 const src=await render(),pixels=src.getImageData(0,0,w,h).data;
 const boxes=regions(pixels,w,h);
 const words=items.filter(x=>x.str?.trim()).map(x=>{
  const [a,b,c,d,X,Y]=lib.Util.transform(view.transform,x.transform);
  return {x:X,y:Y,w:x.width*1.6,h:Math.hypot(c,d),str:x.str};
 });
 for(const box of columns(words))if(!boxes.some(z=>box[0]<z[2]&&box[2]>z[0]&&box[1]<z[3]&&box[3]>z[1]))boxes.push(box);
 if(!boxes.length)return [];
 const ops=await page.getOperatorList({annotationMode:lib.AnnotationMode.DISABLE});
 const isText=new Set(['showText','showSpacedText','nextLineShowText','nextLineSetSpacingShowText'].map(k=>lib.OPS[k]));
 const lines=await render(i=>!isText.has(ops.fnArray[i]));
 const glyphs=await render(i=>ops.fnArray[i]!==lib.OPS.constructPath);
 const tables=[];
 for(const [left,top,right,bottom,v,u] of boxes.sort((a,b)=>a[1]-b[1])){
  let x=Math.max(0,Math.floor(left)-4),y=Math.max(0,Math.floor(top)-4),r=Math.min(w,Math.ceil(right)+4),b=Math.min(h,Math.ceil(bottom)+4);
  const edge=(x,y,r,b)=>{
   for(let i=x;i<r;i++)if(dark(pixels,y*w+i)||dark(pixels,(b-1)*w+i))return true;
   for(let j=y;j<b;j++)if(dark(pixels,j*w+x)||dark(pixels,j*w+r-1))return true;
   return false;
  };
  const clipped=edge(x,y,r,b);
  for(let j=0;j<36&&edge(x,y,r,b);j++){x=Math.max(0,x-1);y=Math.max(0,y-1);r=Math.min(w,r+1);b=Math.min(h,b+1)}
  const W=r-x,H=b-y,full=src.getImageData(x,y,W,H),t=glyphs.getImageData(x,y,W,H).data,l=lines.getImageData(x,y,W,H).data;
  const crop=canvas(W,H);crop.putImageData(full,0,0);
  const raw=await png(crop);
  const body=clean(words.filter(a=>a.y>=top-2&&a.y<=bottom+3&&a.x>=left-3&&a.x+a.w<=right+4).map(a=>a.str).join(''));
  let residual=0,ink=0;
  for(let i=0;i<W*H;i++){
   if(dark(t,i))ink++;
   if(dark(full.data,i)&&!dark(t,i)&&!dark(l,i))residual++;
  }
  const separate=ink>0&&residual===0&&full.data.every((value,i)=>Math.abs(value-Math.min(t[i],l[i]))<=3||i%4===3||Math.max(t[i],l[i])<255)&&!ops.fnArray.some(n=>[lib.OPS.paintImageXObject,lib.OPS.paintInlineImageXObject].includes(n));
  const audit=separate?contacts(t,l,W,H):{before:0,after:0};
  const result={...raw,body,p:page.pageNumber,k:!v?'aligned':!u?'continuation':/改正後|改正前|改正案|新旧対照/.test(body)?'compare':'grid',
    before:Number(clipped)+Number(!!audit.before),after:Number(edge(x,y,r,b))+Number(!!audit.after),uncertain:!separate};
  if(audit.corrected){
   for(let i=0;i<full.data.length;i++)full.data[i]=Math.min(l[i],audit.corrected[i]);
   crop.putImageData(full,0,0);Object.assign(result,await png(crop),{original:raw,note:'文字と罫線の間隔を調整'});
  }
  tables.push(result);
 }
 return tables;
}

function overflow(table){
 let count=0;
 for(const el of table.querySelectorAll('th,td')){
  const box=el.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(el);
  if([...range.getClientRects()].some(r=>r.width&&(r.left<box.left+1||r.right>box.right-1||r.top<box.top||r.bottom>box.bottom)))count++;
 }
 return count;
}
export async function review(tables,text){
 const host=document.createElement('div');host.className='layout-measure hdi-common-view';
 const scroll=document.createElement('div');host.append(scroll);document.body.append(host);
 const report={before:0,after:0,verify:0,images:0,cells:0,unlocated:0};
 try{
  const compact=clean(text);let cursor=0;
  for(const x of tables){
   const index=x.body?compact.indexOf(x.body,cursor):-1;
   if(index<0)report.unlocated++;else cursor=index+x.body.length;
   if(x.img){
    report.images++;report.before+=x.before;report.after+=x.after;
    if(x.uncertain)report.verify++;
    for(const part of [x,x.original].filter(Boolean)){
     const im=new Image();im.src='data:image/png;base64,'+part.img;await im.decode();
     const copy=canvas(im.naturalWidth,im.naturalHeight);copy.drawImage(im,0,0);
     check(await checksum(copy.getImageData(0,0,im.naturalWidth,im.naturalHeight).data)===part.pixelHash,'保存画像の画素に不一致があります。');
     check(im.naturalWidth===Math.round(part.w*1.6)&&im.naturalHeight===Math.round(part.h*1.6),'画像の再検査で寸法の不一致を検出しました。');
    }
   }else{
    const t=webTable(x);scroll.replaceChildren(t);report.cells+=t.querySelectorAll('td,th').length;
    check(clean(t.textContent)===x.body,'表の文字が一致しません。');
    let before=0,after=0;
    for(const size of [375,1280])for(const zoom of [false,true]){
     host.style.width=size+'px';scroll.className='mt-scroll'+(zoom?' mt-zoom':'');
     t.style.tableLayout='fixed';before=Math.max(before,overflow(t));
     t.style.tableLayout='auto';after=Math.max(after,overflow(t));
    }
    report.before+=before;report.after+=after;
   }
  }
  return report;
 }finally{host.remove()}
}
export function summary(item){
 const r=item.layoutReport;
 if(!r)return '';
 if(!item.registeredTables.length)return '表・列配置の検出 0点。表の見落としがないか原本をご確認ください。';
 return '表・列配置 '+item.registeredTables.length+'点（Word '+r.cells+'セル／PDF '+r.images+'画像）｜表示の問題候補 '+r.before+'件 → 再検査 '+r.after+'件'+(r.verify?' ｜ 文字と線の分離に要確認 '+r.verify+'点':'')+(r.unlocated?' ｜ 本文位置未確定 '+r.unlocated+'点は表一覧で原本を確認':'');
}
