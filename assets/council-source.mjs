import {revise} from './session-class.mjs'
import owners from './source-owners.mjs';
const bytes=async u=>{const res=await fetch(u);if(!res.ok)throw Error('本文の読み込みに失敗しました');return new Uint8Array(await res.arrayBuffer())};
async function checked(b,expected){
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
 if(digest!==expected)throw Error('収録ファイルの版が一致しません');
 return b;
}
async function inflate(raw){
 const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(stream).text();
}
const cache=new Map();
function once(k,fn){if(!cache.has(k))cache.set(k,fn().catch(err=>{cache.delete(k);throw err}));return cache.get(k)}
export async function manifestFor(base,code,mode){
 const r=await fetch(new URL(mode==='batch'?'minutes.json':mode==='archive'?'archive/index.json':'catalogue.json',base));
 if(!r.ok)throw Error('会議録一覧がありません');
 let d=await r.json();
 if(mode==='batch')d={...d,council:d.code,records:d.items.map(m=>({...m,available:true,characters:m.size,status:'text'}))};
 if(d.council!==code||!Array.isArray(d.records)||d.records.some(m=>!/^202[1-5]$/.test(String(m.year))||!/^([0-9a-f]{16,64}|\d{4}-\d\d-\d\d-\d+)$/.test(m.id)||owners[m.sha256]!==code))throw Error('登録先と原本の照合に失敗しました');
 try{d=await (await import('./earlier-years.mjs')).expand(d,code)}
 catch(e){console.warn(e);d={...d,earlierFailure:true}}
 d.records.forEach(revise);return d
}
export async function documentFor(base,manifest,mode,r){
 if(r.added)return (await import('./earlier-years.mjs')).priorBody(r)
 let texts,blocks;
 if(mode==='batch'){
  const f=manifest.files.find(x=>x.year===r.year);
  const group=await once(f.sha,async()=>JSON.parse(await inflate(await checked(await bytes(new URL(r.year+'.bin',base)),f.sha))));
  texts=group[r.id];
 }else if(mode==='direct'){
  const s=new TextDecoder().decode(await bytes(new URL('../text/'+r.sha256+'.txt',base)));
  const text=await inflate(Uint8Array.from(atob(s),x=>x.charCodeAt(0)));
  await checked(new TextEncoder().encode(text),r.textHash);
  texts=[text];
 }else if(mode==='hae'){
  const f=manifest.payloads[r.year];
  const all=await once(f.sha256,async()=>{const parts=await Promise.all(f.parts.map(p=>bytes(new URL('data/'+p,base))));
   const b=new Uint8Array(await new Blob(parts).arrayBuffer());return JSON.parse(await inflate(await checked(b,f.sha256)));
  });
  const doc=all.find(x=>x.id===r.id)?.document;
  if(doc?.sha256!==r.sha256)throw Error('会議IDと原本の版が異なります');
  let pos=0;
  blocks=doc.blocks.map(b=>{const start=pos;pos+=b.raw.length;return {...b,name:b.speaker,start,headerEnd:start+(b.bodyStart||0),end:pos}});
  texts=[doc.blocks.map(x=>x.raw).join('')];
 }
 return {id:r.id,sourceSha:r.sha256,blocks,pages:texts.map((text,i)=>({number:i+1,text,status:text.trim()?'text':'blank'}))};
}
