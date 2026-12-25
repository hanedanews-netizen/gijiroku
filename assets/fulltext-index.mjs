import {initRust,trySelect,tryBuild} from './rust-search.mjs?v=1';
// HDI shared static full-text candidate index v1. Exact verification remains mandatory.
// Hashed UTF-16 unigram/bigram postings; collisions only enlarge candidate sets.
export const VERSION='hdi-fulltext-1', SHARDS=8, BUCKETS=8192;
export const normalizeText=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
export const normalizeSouth=x=>String(x??'').normalize('NFKC').replace(/\s+/gu,'').toLowerCase();
export const normalizeDemo=x=>String(x??'').normalize('NFKC').toLowerCase();
export const archiveKey=r=>JSON.stringify([r.id,r.year,r.sha256,r.bundle||'',r.characters,r.pages,r.status,r.title,r.sourceType||'']);
export const southKey=(r,p)=>JSON.stringify([r.id,r.year,r.document.sha256,r.document.characters,r.document.blockCount,p?.sha256||'',r.title]);
function hash(a,b){let h=Math.imul((b===undefined?0x9e37:0x85eb)^a,0x45d9f3b);if(b!==undefined)h=Math.imul(h^b,0x119de1f3);return ((h^(h>>>16))&65535);}
export function grams(text){
 const out=new Set();for(let i=0;i<text.length;i++){const a=text.charCodeAt(i);out.add(hash(a));if(i+1<text.length)out.add(hash(a,text.charCodeAt(i+1)));}return out;
}
function queryGrams(term){
 if(!term)return [];if(term.length===1)return [hash(term.charCodeAt(0))];
 const set=new Set();for(let i=0;i<term.length-1;i++)set.add(hash(term.charCodeAt(i),term.charCodeAt(i+1)));
 const gs=[...set];return gs.length<=96?gs:gs.filter((_,i)=>i%Math.ceil(gs.length/96)===0);
}
function reportEngine(kind,name){if(typeof document!=='undefined')document.documentElement.dataset[kind]=name;}
export function createIndex(texts){
 const accelerated=tryBuild(texts);if(accelerated){reportEngine('hdiIndexBuild','rust-wasm');return accelerated;}reportEngine('hdiIndexBuild','javascript');
 const stride=Math.ceil(texts.length/8), frequency=new Uint32Array(65536), shards=Array.from({length:SHARDS},()=>new Uint8Array(BUCKETS*stride));
 for(let i=0;i<texts.length;i++)for(const g of grams(texts[i])){shards[g>>>13][(g&8191)*stride+(i>>>3)]|=1<<(i&7);frequency[g]++;}
 return {count:texts.length,stride,shards,frequency};
}
// Frequency is only a planning hint: never use it to exclude a document.
export function planQuery(terms,frequency){
 const sets=terms.filter(Boolean).map(queryGrams);
 if(!frequency||frequency.length!==65536)return sets;
 const shardSet=new Set(sets.map(gs=>gs.reduce((a,b)=>frequency[a]<=frequency[b]?a:b)>>>13));
 return sets.map(gs=>gs.filter(g=>shardSet.has(g>>>13)));
}
export function selectCandidates(count,shards,terms,mode='and',plan=null){
 const stride=Math.ceil(count/8), sets=plan||terms.filter(Boolean).map(queryGrams);if(!sets.length)return Array.from({length:count},(_,i)=>i);
 const accelerated=trySelect(count,shards,sets,mode);if(accelerated!==null){reportEngine('hdiIndexSearch','rust-wasm');return accelerated;}reportEngine('hdiIndexSearch','javascript');
 const out=[];for(let i=0;i<count;i++){
   const hit=gs=>gs.every(g=>{const arr=shards[g>>>13];if(!arr||arr.length!==BUCKETS*stride)throw Error('invalid search shard');return !!(arr[(g&8191)*stride+(i>>>3)]&(1<<(i&7)));});
   if(mode==='or'?sets.some(hit):sets.every(hit))out.push(i);
 }return out;
}
export function requiredShards(terms,plan=null){return [...new Set((plan||terms.map(queryGrams)).flat().map(g=>g>>>13))].sort((a,b)=>a-b);}
const cache=new Map();
async function read(url){const r=await fetch(url,{credentials:'omit'});if(!r.ok)throw Error('検索索引を取得できません');return r;}
export async function gunzipBytes(url){
 const raw=new Uint8Array(await (await read(url)).arrayBuffer());
 if(raw[0]!==31||raw[1]!==139)return raw;
 if(typeof DecompressionStream==='undefined')throw Error('gzip unsupported');
 return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
export async function verifyBytes(raw,digest){
 if(!globalThis.crypto?.subtle)throw Error('integrity check unavailable');
 const h=new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
 if([...h].map(x=>x.toString(16).padStart(2,'0')).join('')!==digest)throw Error('検索索引の整合性不一致');
}
export async function loadIndex(base,records,terms,mode='and'){
 if(!terms.some(Boolean))return null;
 try{
  const accelerator=initRust();
  const u=new URL('index-v1.json',base);
  let entry=cache.get(u.href);if(!entry){entry={manifest:(async()=>await (await read(u)).json())(),shards:[]};cache.set(u.href,entry);}
  const m=await entry.manifest;
  if(m.version!==VERSION||!Array.isArray(m.records)||m.records.length!==records.length||records.some((k,i)=>k!==m.records[i])||!Array.isArray(m.shards)||m.shards.length!==SHARDS)throw Error('検索索引の版不一致');
  const stride=Math.ceil(records.length/8), shards=[];
  const frequency=typeof m.freq==='string'?Uint8Array.from(atob(m.freq),c=>c.charCodeAt(0)):null,plan=planQuery(terms,frequency);
  await Promise.all(requiredShards(terms,plan).map(async i=>{
    const s=m.shards[i];if(!s||!/^s[0-7]-[a-f0-9]{16}\.bin\.gz$/.test(s.file)||!(/^[a-f0-9]{64}$/.test(s.sha)))throw Error('invalid shard');
    if(!entry.shards[i])entry.shards[i]=(async()=>{let a=await gunzipBytes(new URL(s.file,base));if(a.length!==BUCKETS*stride)throw Error('invalid size');await verifyBytes(a,s.sha);return a;})().catch(e=>{entry.shards[i]=null;throw e;});
    shards[i]=await entry.shards[i];
  }));
  await accelerator;
  return {positions:selectCandidates(records.length,shards,terms,mode,plan),manifest:m};
 }catch(e){cache.delete(new URL('index-v1.json',base).href);return null;}
}

