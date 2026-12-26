import {draw} from '../assets/table-layout.mjs';
const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
async function layer(pic,children,w,h){
 const clone=pic.cloneNode(false);
 clone.setAttribute('width',w);clone.setAttribute('height',h);
 clone.append(...children);
 const data=new XMLSerializer().serializeToString(clone).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'\ufffd');
 const url=URL.createObjectURL(new Blob([data],{type:'image/svg+xml'}));
 try{const img=new Image();img.src=url;await img.decode();return img}finally{URL.revokeObjectURL(url)}
}
async function overlap(pic,scale){
 const box=pic.viewBox.baseVal;
 const w=Math.ceil(box.width*scale),h=Math.ceil(box.height*scale);
 const [rules,...text]=pic.children;
 if(!rules.children.length)return 0;
 const [a,b]=await Promise.all([layer(pic,[rules],w,h),layer(pic,text,w,h)]);
 canvas.width=w;canvas.height=h;
 ctx.drawImage(a,0,0);
 ctx.globalCompositeOperation='source-in';
 ctx.drawImage(b,0,0);
 const pixels=ctx.getImageData(0,0,w,h).data;
 let hits=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>=96)hits++;
 return hits;
}
const host=document.createElement('div');
host.className='hdi-common-view';document.body.append(host);
export async function audit(items,scale){
 const errors=[],pending=[];
 for(const [key,i,x] of items){
  const pic=draw(x,'audit');
  if(x.img){
   pic.loading='eager';await pic.decode();if(!pic.naturalWidth)throw Error('image');
   const scroll=document.createElement('div');host.replaceChildren(scroll);scroll.append(pic);
   scroll.style.setProperty('--mt-width',Math.ceil(x.w*1.6)+'px');
   scroll.style.setProperty('--mt-ratio',x.w+'/'+x.h);
   for(const width of [375,1280])for(const zoom of [false,true]){
    scroll.style.width=width+'px';scroll.className='mt-scroll'+(zoom?' mt-zoom':'');
    if(!pic.clientWidth||pic.clientWidth>scroll.scrollWidth+1||pic.clientHeight>scroll.scrollHeight+1||
       Math.abs(pic.clientHeight-pic.clientWidth*pic.naturalHeight/pic.naturalWidth)>Math.max(4,.02*pic.clientHeight))
     errors.push([key,i,x.p,'image',width,zoom]);
   }
   continue;
  }
  if(x.rows){
   const scroll=document.createElement('div');host.replaceChildren(scroll);scroll.append(pic);
   for(const width of [375,1280])for(const zoom of [false,true]){
    scroll.style.width=width+'px';scroll.className='mt-scroll'+(zoom?' mt-zoom':'');
    for(const cell of pic.querySelectorAll('td,th')){
     const b=cell.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(cell);
     if([...r.getClientRects()].some(z=>z.width&&(z.left<b.left+1||z.right>b.right-1||z.top<b.top+1||z.bottom>b.bottom-1)))errors.push([key,i,x.p,'cell',width,zoom]);
    }
   }
   continue;
  }
  if([...pic.querySelectorAll('text')].map(t=>t.textContent).join('')!==x.s.map(s=>s[4]).join(''))throw Error('text changed');
  const vb=pic.viewBox.baseVal;
  if(x.s.some(([a,b,w,s,t])=>t.trim()&&(b-.86*s<vb.y-.5||b+.1*s>vb.y+vb.height+.5)))errors.push([key,i,x.p,'edge']);
  pending.push(overlap(pic,scale).then(hits=>{if(hits)errors.push([key,i,x.p,'ink',hits])}));
  if(pending.length>=10)await Promise.all(pending.splice(0));
 }
 await Promise.all(pending);return errors;
}
