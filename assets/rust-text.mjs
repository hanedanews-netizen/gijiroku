// SPDX-License-Identifier: Apache-2.0
const MAX=64*1024*1024,SHA='60706a8a1d387e408f3cd9df283bb61d98b3c214b1345b5edd1ae6404b33ad1d';
let engine=null,pending=null;
const mark=(key,value)=>{if(typeof document!=='undefined')document.documentElement.dataset[key]=value;};
export function makeTextEngine(instance){
 const e=instance.exports;
 if(e.hdi_text_abi?.()!==1||!(e.memory instanceof WebAssembly.Memory)||['hdi_alloc','hdi_free','hdi_markers','hdi_literals','hdi_crc32','hdi_weekday','hdi_number_check'].some(k=>typeof e[k]!=='function'))throw Error('text ABI');
 function arena(fn){const blocks=[];let sum=0;const alloc=n=>{n=Math.max(8,n);if(!Number.isSafeInteger(n)||n>MAX||sum+n>MAX)throw Error('memory limit');const p=e.hdi_alloc(n);if(!p)throw Error('allocation');blocks.push([p,n]);sum+=n;return p;};try{return fn(alloc)}finally{for(const [p,n] of blocks.reverse())e.hdi_free(p,n);}}
 function units(p,s){const u=new Uint16Array(e.memory.buffer,p,s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i);}
 function pack(a,alloc){const n=a.reduce((s,t)=>s+t.length,0),p=alloc(n*2),b=alloc((a.length+1)*4);let off=0;const bounds=new Uint32Array(e.memory.buffer,b,a.length+1);const u=new Uint16Array(e.memory.buffer,p,n);for(let i=0;i<a.length;i++){bounds[i]=off;for(let j=0;j<a[i].length;j++)u[off++]=a[i].charCodeAt(j);}bounds[a.length]=off;return {p,b,n};}
 return {
  markers(a){if(!a.length)return [];return arena(alloc=>{const {p,b,n}=pack(a,alloc),o=alloc(a.length*12);if(e.hdi_markers(p,n,b,a.length,o)!==1)throw Error('markers');const v=new Uint32Array(e.memory.buffer,o,a.length*3),styles=['','dash','counter','label','paren','bare'];return a.map((_,i)=>{const [code,num,total]=v.subarray(i*3,i*3+3);return code?{style:styles[code],n:num,...(code===2?{total}: {})}:null;});});},
  literals(text,pats){if(!text||!pats.length)return [];return arena(alloc=>{const {p,b,n}=pack(pats,alloc),t=alloc(text.length*2);units(t,text);let cap=Math.min(Math.max(64,Math.ceil(text.length/24)),1000000),o=alloc(cap*8);let count=e.hdi_literals(t,text.length,p,n,b,pats.length,o,cap);if(count===-2){cap=Math.min(Math.max(cap*8,text.length),1000000);o=alloc(cap*8);count=e.hdi_literals(t,text.length,p,n,b,pats.length,o,cap);}if(count<0)throw Error('literal capacity');const v=new Uint32Array(e.memory.buffer,o,count*2);return Array.from({length:count},(_,i)=>[v[i*2],v[i*2+1]]);});},
  weekday(year,month,day){return e.hdi_weekday(year,month,day);},
  numberCheck(token){
   return arena(alloc=>{
    const p=alloc(token.length);
    const bytes=new Uint8Array(e.memory.buffer,p,token.length);
    for(let i=0;i<token.length;i++)bytes[i]=token.charCodeAt(i);
    return e.hdi_number_check(p,token.length);
   });
  },
  crc(bytes){return arena(alloc=>{const p=alloc(bytes.length);new Uint8Array(e.memory.buffer,p,bytes.length).set(bytes);return e.hdi_crc32(p,bytes.length)>>>0;});}
 };
}
export function initTextRust(){
 if(pending)return pending;
 pending=(async()=>{if(typeof WebAssembly==='undefined'||!globalThis.crypto?.subtle)return null;const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),3500);
 try{const r=await fetch(new URL('./hdi-text-v2.wasm',import.meta.url),{credentials:'omit',signal:ctl.signal});if(!r.ok)return null;const b=await r.arrayBuffer();if(b.byteLength>1024*1024)return null;const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');if(h!==SHA)return null;engine=makeTextEngine((await WebAssembly.instantiate(b,{})).instance);return engine;}catch{return null}finally{clearTimeout(timer)}})();return pending;
}
export const textRustStatus=()=>engine?'rust-wasm':'javascript';
function use(key,name,args){try{if(engine){const v=engine[name](...args);mark(key,'rust-wasm');return v;}}catch{}mark(key,'javascript');return null;}
export const rustMarkers=a=>use('hdiPageMarkers','markers',[a]);
export const rustLiterals=(s,p)=>use('hdiErrLiteral','literals',[s,p]);
export const rustSymbolLiterals=(s,p)=>use('hdiErrSymbol','literals',[s,p]);
export const rustInputCrc=b=>use('hdiWordInputCrc','crc',[b]);
export const rustCrc=b=>use('hdiWordCrc','crc',[b]);
export const calendarEngine=()=>engine;
