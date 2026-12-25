// SPDX-License-Identifier: Apache-2.0
// Verified optional WASM accelerator; no network service or credentials required.
const LIMIT=64*1024*1024, SHA='30c4557ad669249cfc76956a7c4235f55fe222bf56b68b7318356da91c028018';
let engine=null, pending=null;
export function createRustEngine(instance){
 const e=instance.exports;
 if(e.hdi_abi?.()!==1||!(e.memory instanceof WebAssembly.Memory)||typeof e.hdi_select!=='function'||typeof e.hdi_build!=='function'||typeof e.hdi_alloc!=='function'||typeof e.hdi_free!=='function')throw Error('Rust search ABI mismatch');
 function arena(fn){
  const blocks=[];let sum=0;
  const alloc=n=>{n=Math.max(8,n);if(!Number.isSafeInteger(n)||n>LIMIT||sum+n>LIMIT)throw Error('Rust memory budget');const p=e.hdi_alloc(n);if(!p)throw Error('Rust allocation');blocks.push([p,n]);sum+=n;return p;};
  try{return fn(alloc)}finally{for(const [p,n] of blocks.reverse())e.hdi_free(p,n);}
 }
 return {
  select(count,shards,sets,mode){
   if(!count||!sets.length)return null;
   const stride=Math.ceil(count/8), total=sets.reduce((a,b)=>a+b.length,0);
   if(!total||total*stride>LIMIT)return null;
   return arena(alloc=>{
    const p=alloc(total*stride),l=alloc(sets.length*4),o=alloc(stride);
    new Uint32Array(e.memory.buffer,l,sets.length).set(sets.map(s=>s.length));
    const packed=new Uint8Array(e.memory.buffer,p,total*stride);let off=0;
    for(const gs of sets)for(const g of gs){
     const a=shards[g>>>13];if(!a||a.length!==8192*stride)throw Error('invalid search shard');
     const start=(g&8191)*stride;packed.set(a.subarray(start,start+stride),off);off+=stride;
    }
    if(e.hdi_select(stride,p,total*stride,l,sets.length,o,mode==='or'?1:0)!==1)throw Error('Rust select failed');
    const b=new Uint8Array(e.memory.buffer,o,stride), result=[];
    for(let i=0;i<count;i++)if(b[i>>>3]&(1<<(i&7)))result.push(i);
    return result;
   });
  },
  build(texts){
   const count=texts.length,stride=Math.ceil(count/8);
   if(!count||65536*stride>LIMIT)return null;
   const n=texts.reduce((a,b)=>a+b.length,0);
   return arena(alloc=>{
    const p=alloc(n*2),l=alloc((count+1)*4),b=alloc(65536*stride),f=alloc(65536*4);
    const raw=new Uint16Array(e.memory.buffer,p,n),bounds=new Uint32Array(e.memory.buffer,l,count+1);
    let at=0;for(let i=0;i<count;i++){bounds[i]=at;for(let j=0;j<texts[i].length;j++)raw[at++]=texts[i].charCodeAt(j);}bounds[count]=at;
    if(e.hdi_build(p,n,l,count,b,65536*stride,f)!==1)throw Error('Rust build failed');
    const shards=Array.from({length:8},(_,i)=>new Uint8Array(e.memory.buffer,b+i*8192*stride,8192*stride).slice());
    const frequency=new Uint32Array(e.memory.buffer,f,65536).slice();
    return {count,stride,shards,frequency};
   });
  }
 };
}
export function initRust(){
 if(pending)return pending;
 pending=(async()=>{
  if(typeof WebAssembly==='undefined'||!globalThis.crypto?.subtle)return null;
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),3500);
  try{
   const r=await fetch(new URL('./hdi-search-v1.wasm',import.meta.url),{credentials:'omit',signal:ctl.signal});
   if(!r.ok)return null;
   const raw=await r.arrayBuffer();if(raw.byteLength>1024*1024)return null;
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',raw)),x=>x.toString(16).padStart(2,'0')).join('');
   if(digest!==SHA)return null;
   const {instance}=await WebAssembly.instantiate(raw,{});engine=createRustEngine(instance);return engine;
  }catch{return null}finally{clearTimeout(timer)}
 })();
 return pending;
}
export const rustStatus=()=>engine?'rust-wasm':'javascript';
export function trySelect(...args){try{return engine?.select(...args)??null}catch{return null}}
export function tryBuild(...args){try{return engine?.build(...args)??null}catch{return null}}
