// Run from repository root: node tools/build-fulltext-index.mjs
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {gzipSync,gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {createIndex,normalizeText,normalizeSouth,archiveKey,southKey,VERSION} from '../assets/fulltext-index.mjs';
import {normalizePdfPages} from '../assets/pdf-page-normalizer.mjs';
import {pageEvidence} from '../assets/page-evidence.mjs';
import '../assets/seat-identity.js';
const sha=b=>createHash('sha256').update(b).digest('hex');
const gzip=b=>gzipSync(b,{level:9});
const root=process.cwd(),read=(p)=>JSON.parse(fs.readFileSync(p)),ungzip=p=>JSON.parse(gunzipSync(fs.readFileSync(p)));
export function collect(c){
 const dir=path.join(root,c);
 if(c==='47350'){
  const box={window:{}};vm.runInNewContext(fs.readFileSync(path.join(dir,'data.js'),'utf8'),box);const d=box.window.COUNCIL_DATA,docs=new Map();
  for(const p of Object.values(d.payloads)){const b=Buffer.concat(p.parts.map(n=>fs.readFileSync(path.join(dir,'data',n))));if(sha(b)!==p.sha256)throw Error('source digest mismatch');for(const x of JSON.parse(gunzipSync(b)))docs.set(x.id,x);}
  const rows=d.days.filter(r=>r.document).map(r=>{
   const x=docs.get(r.id);if(!x||x.document.sha256!==r.document.sha256)throw Error('source mismatch');
   const b=x.document.blocks, resolved=globalThis.HDISeatIdentity.resolve(b.map(x=>({...x,name:x.speaker})),{date:r.date,council:'47350',kind:/委員会/.test(r.title)?'committee':'plenary',meetingId:r.id,allowLocal:true,changeDay:b.some(x=>/議席(?:の)?(?:指定|変更)|仮議席/.test(x.raw))});
   const texts=b.map((v,i)=>normalizeSouth([v.raw,resolved[i].seatNumber?(resolved[i].personName||resolved[i].displaySpeaker):v.speaker,v.role,r.title].join(' ')));
   return {key:southKey(r,d.payloads[r.year]),id:r.id,year:r.year,text:texts.join('\n'),doc:x};
  });return rows;
 }
 const m=read(path.join(dir,'archive/index.json')),bundles=new Map();
 return m.records.filter(r=>r.available).map(r=>{
  let d;if(r.bundle){if(!bundles.has(r.bundle))bundles.set(r.bundle,ungzip(path.join(dir,'archive',r.bundle)));d=bundles.get(r.bundle).documents.find(x=>x.id===r.id);}else d=ungzip(path.join(dir,'archive',r.id+'.json.gz'));
  if(!d||d.sourceSha!==r.sha256)throw Error('source mismatch '+r.id);
  const pages=r.sourceType==='html'?d.pages:normalizePdfPages(d.pages,{decisions:pageEvidence(r.id,r.sha256)}).pages;
  return {key:archiveKey(r),id:r.id,year:r.year,text:normalizeText(r.title+' '+r.year)+' '+pages.map(p=>normalizeText(p.text)).join('')};
 });
}
export function writeIndex(c,rows){
 const dir=path.join(root,c,'fulltext');fs.mkdirSync(dir,{recursive:true});
 const index=createIndex(rows.map(r=>r.text)),shards=index.shards.map((a,i)=>{
  const digest=sha(a),file='s'+i+'-'+digest.slice(0,16)+'.bin.gz',b=gzip(a);fs.writeFileSync(path.join(dir,file),b);return {file,sha:digest,bytes:b.length};
 });
 const freq=Buffer.from(Uint8Array.from(index.frequency,n=>Math.min(255,Math.round(Math.log2(n+1)*16)))).toString('base64');
 const m={version:VERSION,records:rows.map(r=>r.key),shards,freq};
 if(c==='47350'){
  const groups=[];for(const year of [...new Set(rows.map(r=>r.year))]){const yr=rows.filter(r=>r.year===year);for(let i=0;i<yr.length;i+=4){const chunk=yr.slice(i,i+4),raw=Buffer.from(JSON.stringify(chunk.map(r=>r.doc))),digest=sha(raw),file='docs-'+digest.slice(0,16)+'.json.gz',b=gzip(raw);fs.writeFileSync(path.join(dir,file),b);groups.push({file,sha:digest,bytes:b.length,ids:chunk.map(r=>r.id),year});}}m.groups=groups;
 }
 fs.writeFileSync(path.join(dir,'index-v1.json'),JSON.stringify(m));return {c,docs:rows.length,compressed:shards.reduce((s,x)=>s+x.bytes,0),groups:m.groups?.length||0};
}
if(process.argv[1]?.endsWith('build-fulltext-index.mjs'))for(const c of process.argv.length>2?process.argv.slice(2):['01432','01586','10523','12426','32202','40205','46468','47328','47350'])console.log(JSON.stringify(writeIndex(c,collect(c))));
