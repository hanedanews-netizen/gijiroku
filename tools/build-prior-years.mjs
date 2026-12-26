// Build the supplementary archive only from reviewed per-council manifests.
import {readFileSync as read,writeFileSync as write,readdirSync,existsSync,rmSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {normalizePdfPages} from '../assets/pdf-page-normalizer.mjs?v=20261224-cross1'
import {schema,describe,identity,topics,fold,hydrate,restore,parts} from '../assets/meeting-index.mjs'
import {normalizeText,grams} from '../assets/fulltext-index.mjs'
import registry from '../assets/council-registry.mjs'
import owners from '../assets/source-owners.mjs'
const hash=b=>createHash('sha256').update(b).digest('hex')
let list={},seen=new Map(),stats={}
const root=new URL('../years/',import.meta.url)
for(let c of readdirSync(root).filter(x=>/^\d{5}$/.test(x)).sort()){
 const base=new URL(c+'/',root),input=new URL('index.json',base)
 const previous=existsSync(input)?JSON.parse(read(input)):JSON.parse(gunzipSync(Buffer.concat(['catalog.bin','rest.bin'].filter(f=>existsSync(new URL(f,base))).map(f=>read(new URL(f,base))))))
 const {council,name,records}=previous,src={council,name,records}
 assert.equal(src.council,c)
 const documents={},counts={},cache=new Map(),speakers=new Map()
 let total=0,recognized=0
 for(let r of src.records){
  assert.equal(new URL(r.url).hostname,registry.hosts[c]);assert.match(r.url,/^https:\/\//)
  assert.equal(owners[r.sha256],undefined)
  assert(!seen.has(r.sha256)||seen.get(r.sha256)===c);seen.set(r.sha256,c)
  assert.match(r.id,/^[a-f0-9]{24}$/);assert(!documents[r.id]);assert.match(r.pack,/^[a-f0-9]{64}$/)
  assert(r.year>=2021&&r.year<=2025)
  r.code=c
  if(!cache.has(r.pack)){
   let raw=read(new URL(r.pack.slice(0,20)+'.bin',base));assert.equal(hash(raw),r.pack)
   cache.set(r.pack,JSON.parse(gunzipSync(raw)))
  }
  let pages=cache.get(r.pack)[r.id].map((text,i)=>({number:(r.first||1)+i,text,status:text.trim()?'text':'blank'}))
  assert.equal(pages.length,r.pages)
  let norm=normalizePdfPages(pages)
  let d={id:r.id,continuous:norm.text,pages:norm.pages,sourceSha:r.sha256}
  let ix=describe(r,d,topics.map(fold)),doc=restore(r,ix)
  hydrate(doc,d)
  if(!doc.toc)assert.deepEqual(doc.items.map(x=>x.body),parts(r,d).map(b=>b.body))
  for(let x of doc.items)if(x.name&&!doc.toc)speakers.set(x.name,x.role)
  const bits=Buffer.alloc(8192)
  for(let g of grams(normalizeText(r.title+' '+r.year)+' '+d.pages.map(p=>normalizeText(p.text)).join('')))bits[g>>>3]|=1<<(g&7)
  ix.full=bits.toString('base64')
  documents[r.id]=ix;counts[r.year]=(counts[r.year]||0)+1
  if(!doc.toc){total+=doc.items.length;if(doc.items.length)recognized++}
 }
 if(!src.records.length)continue
 const data=gzipSync(JSON.stringify({...src,schema,documents}),{level:7})
 let sha=hash(data)
 write(new URL('catalog.bin',base),data)
 if(data.length<=680000)rmSync(new URL('rest.bin',base),{force:true})
 if(data.length>680000){
  write(new URL('catalog.bin',base),data.subarray(0,640000))
  write(new URL('rest.bin',base),data.subarray(640000))
 }
 list[c]={sha,counts,...(data.length>680000?{split:true}:{})}
 stats[c]=[src.records.length,recognized,total,speakers.size,data.length]
 console.log(c,...stats[c])
}
write(new URL('summary.mjs',root),'export default '+JSON.stringify(list)+'\n')
