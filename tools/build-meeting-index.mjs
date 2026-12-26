import {inspectDate} from '../assets/meeting-date.mjs'
import corrections from '../assets/meeting-evidence.mjs'
// node tools/build-meeting-index.mjs 47328 [--check | --test] [--registered <staging directory>]
import {readFileSync as read,writeFileSync,renameSync,existsSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import {gzipSync,gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {normalizePdfPages} from '../assets/pdf-page-normalizer.mjs?v=20261224-cross1'
import {pageEvidence} from '../assets/page-evidence.mjs?v=20261224-cross1'
import {schema,topics,describe,restore,hydrate,parts,fold,signature} from '../assets/meeting-index.mjs'
import {grams,normalizeText} from '../assets/fulltext-index.mjs'
const code=process.argv[2],reg=process.argv.indexOf('--registered'),test=process.argv.includes('--test'),check=process.argv.includes('--check')
assert.match(code,/^\d{5}$/)
const root=reg>0?pathToFileURL(resolve(process.argv[reg+1],'registered')+'/'):new URL('../'+code+'/',import.meta.url)
const file=new URL(reg>0?code+'-meeting-index.gz':'meeting-index.gz',root)
const bytes=p=>read(new URL(p,root)),json=p=>JSON.parse(bytes(p)),has=p=>existsSync(new URL(p,root))
const sha=b=>createHash('sha256').update(b).digest('hex')
const mode=reg>0?'registered':has('minutes.json')?'batch':has('archive/index.json')?'archive':code==='47350'?'hae':'direct'
const manifest=reg>0?{council:code,records:json('catalog.json').filter(r=>r.code===code)}:json(mode==='archive'?'archive/index.json':mode==='batch'?'minutes.json':'catalogue.json')
if(mode==='batch'){manifest.council=manifest.code;manifest.records=manifest.items.map(m=>({...m,available:true,characters:m.size,status:'text'}))}
assert.equal(manifest.council,code)
const owners=reg>0?null:(await import('../assets/source-owners.mjs')).default
const outcomes=reg<0&&code==='47328'&&has('decisions.mjs')?(await import('../47328/decisions.mjs')).default:[]
const inputs=['meeting-index.mjs','demo-speakers.mjs','seat-identity.js','seat-context.mjs','pdf-page-normalizer.mjs','page-evidence.mjs','fulltext-index.mjs']
const engine=sha(inputs.map(n=>sha(read(new URL('../assets/'+n,import.meta.url)))).join('')+JSON.stringify(outcomes)+sha(read(new URL(import.meta.url))))
let prev
try{prev=JSON.parse(gunzipSync(read(file)))}catch{}
if(prev?.engine!==engine||prev?.schema!==schema||prev?.code!==code||test||check)prev=null
const index={code,schema,engine,terms:topics.map(fold),records:{}},cache=new Map(),counts={}
let reused=0,built=0
function once(k,fn){if(!cache.has(k))cache.set(k,fn());return cache.get(k)}
function unpack(r){
 if(reg>0){
  assert.match(r.payload,/^[0-9a-f]{64}$/)
  let raw=bytes(r.payload+'.json');assert.equal(sha(raw),r.payload)
  let d=JSON.parse(raw);assert.equal(d.source,r.sha256)
  return {...d,sourceSha:d.source,continuous:d.format==='pdf'?normalizePdfPages(d.pages).text:d.pages.map(p=>p.text).join('\n\n')}
 }
 if(mode==='archive'){
  const path=r.bundle||r.id+'.json.gz'
  assert.match(path,/^(bundle-)?[a-f0-9]+\.json\.gz$/)
  const pack=once(path,()=>JSON.parse(gunzipSync(bytes('archive/'+path))))
  let d=r.bundle?pack.documents.find(x=>x.id===r.id):pack
  assert.equal(d.sourceSha,r.sha256);assert.equal(r.pages,d.pages.length)
  return d
 }
 let texts,blocks
 if(mode==='direct'){
  const raw=gunzipSync(Buffer.from(bytes('../text/'+r.sha256+'.txt').toString(),'base64'));assert.equal(sha(raw),r.textHash);texts=[raw.toString()]
 }else if(mode==='batch'){
  let f=manifest.files.find(x=>x.year===r.year)
  const data=once(f.sha,()=>{assert.match(String(r.year),/^\d{4}$/);let b=bytes(r.year+'.bin');assert.equal(sha(b),f.sha);return JSON.parse(gunzipSync(b))})
  texts=data[r.id]
 }else{
  const f=manifest.payloads[r.year]
  const data=once(f.sha256,()=>{let b=Buffer.concat(f.parts.map(p=>bytes('data/'+p)));assert.equal(sha(b),f.sha256);return JSON.parse(gunzipSync(b))})
  const src=data.find(x=>x.id===r.id).document;assert.equal(src.sha256,r.sha256)
  let pos=0;blocks=src.blocks.map(x=>{let start=pos;pos+=x.raw.length;return {...x,name:x.speaker,start,headerEnd:start+(x.bodyStart||0),end:pos}})
  texts=[blocks.map(x=>x.raw).join('')]
 }
 return {id:r.id,sourceSha:r.sha256,blocks,pages:texts.map((text,i)=>({number:i+1,text,status:text.trim()?'text':'blank'}))}
}
for(let r of manifest.records){
 if(r.available===false)continue
 r.code=code
 if(owners)assert.equal(owners[r.sha256],code)
 assert.match(r.id,/^([a-f0-9]{16,64}|\d{4}-\d\d-\d\d-\d+)$/)
 assert.ok(!index.records[r.id])
 let d=unpack(r)
  const check=inspectDate({year:r.year,title:corrections[r.id]?.corrected||r.title,text:d.pages.slice(0,5).map(p=>p.text).join('').slice(0,2000)})
  if(check.errors.length&&!corrections[r.id]?.warning)throw Error('開催日要確認 '+r.id+' '+check.errors.join(' / '))
  if(check.errors.length||check.status==='unknown')console.warn('開催日照合',r.id,check.status)

 let digest=sha(JSON.stringify(d)),prior=prev?.records[r.id]
 if(prior?.digest===digest&&prior.sig===signature(r)){
  index.records[r.id]=prior;reused++;continue
 }
 if(!d.continuous){
  if(d.blocks||mode==='direct')d={...d,continuous:d.pages[0].text}
  else if(r.sourceType!=='html'){const norm=normalizePdfPages(d.pages,{decisions:pageEvidence(r.id,r.sha256)});d={...d,pages:norm.pages,continuous:norm.text}}
  else d={...d,continuous:d.pages.map(p=>p.text).join('\n\n')}
 }
 let extra=[]
 for(let [session,,items] of outcomes)if(r.title.startsWith('令和7年第'+session.split('-')[1]+'回'))extra.push(...items.map(a=>fold(a[0])))
 const row=describe(r,d,[...index.terms,...extra]);row.digest=digest
 if(reg>0||mode!=='archive'){
  const bits=Buffer.alloc(8192)
  for(let g of grams(normalizeText(r.title+d.pages.map(p=>p.text).join(''))))bits[g>>>3]|=1<<(g&7)
  row.full=bits.toString('base64')
 }
 const doc=restore(r,row);hydrate(doc,d)
 if(!doc.toc)assert.deepEqual(doc.items.map(x=>x.body),parts(r,d).map(b=>b.body))
 for(let w of index.terms)assert.deepEqual([...(doc.postings.get(w)?.keys()||[])],doc.items.filter(x=>x.f.includes(w)).map(x=>x.idx))
 const ct=counts[doc.toc?'toc':doc.family]??=[0,0];ct[0]++;ct[1]+=doc.items.length
 index.records[r.id]=row;built++
}
const raw=JSON.stringify(index),packed=gzipSync(raw,{level:9})
const removed=Object.keys(prev?.records||{}).filter(id=>!index.records[id]).length
console.log(code,mode,counts,{built,reused,removed,bytes:packed.length})
if(check){assert.equal(sha(gunzipSync(read(file))),sha(raw),'stale index');process.exit(0)}
if(!test){
 const tmp=new URL(file.href+'.'+process.pid+'.tmp')
 writeFileSync(tmp,packed);assert.equal(sha(gunzipSync(read(tmp))),sha(raw));renameSync(tmp,file)
}
