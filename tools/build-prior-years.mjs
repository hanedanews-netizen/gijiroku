import {inspectDate} from '../assets/meeting-date.mjs'
import corrections from '../assets/meeting-evidence.mjs'
// Build the supplementary archive only from reviewed per-council manifests.
import {readFileSync as read,writeFileSync as write,readdirSync,existsSync,rmSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {normalizePdfPages} from '../assets/pdf-page-normalizer.mjs?v=20261224-cross1'
import {schema,describe,identity,topics,fold,hydrate,restore,parts as speechParts} from '../assets/meeting-index.mjs'
import {normalizeText,grams} from '../assets/fulltext-index.mjs'
import registry from '../assets/council-registry.mjs'
import owners from '../assets/source-owners.mjs'
const hash=b=>createHash('sha256').update(b).digest('hex')
let list={},seen=new Map(),stats={}
const root=new URL('../years/',import.meta.url)
for(let c of readdirSync(root).filter(x=>/^\d{5}$/.test(x)).sort()){
 const base=new URL(c+'/',root),input=new URL('index.json',base)
 const previous=existsSync(input)?JSON.parse(read(input)):JSON.parse(gunzipSync(Buffer.concat(['catalog.bin',...readdirSync(base).filter(f=>/^rest[0-9]*\.bin$/.test(f)).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))].map(f=>read(new URL(f,base))))))
 const {council,name,records}=previous,src={council,name,records}
 assert.equal(src.council,c)
 const documents={},counts={},cache=new Map(),speakers=new Map()
 let total=0,recognized=0
 for(let r of src.records){
  const u=new URL(r.url)
  if(c==='32202'&&r.sourceType==='html'){
   assert.equal(u.hostname,'ssp.kaigiroku.net');assert.equal(u.pathname,'/tenant/hamada/MinuteView.html');assert.equal(u.searchParams.get('tenant_id'),'262')
  }else assert.equal(u.hostname,registry.hosts[c]);assert.match(r.url,/^https:\/\//)
  assert.equal(owners[r.sha256],undefined)
  assert(!seen.has(r.sha256)||seen.get(r.sha256)===c);seen.set(r.sha256,c)
  assert.match(r.id,/^[a-f0-9]{24}$/);assert(!documents[r.id]);assert.match(r.pack,/^[a-f0-9]{64}$/)
  assert(r.year>=2021&&r.year<=2025)
  r.code=c
  if(!cache.has(r.pack)){
   let raw=read(new URL(r.pack.slice(0,20)+'.bin',base));assert.equal(hash(raw),r.pack)
   cache.set(r.pack,JSON.parse(gunzipSync(raw)))
  }
  let pages=cache.get(r.pack)[r.id].map((text,i)=>({number:r.pageNumbers?.[i]??((r.first||1)+i),text,status:text.trim()?'text':'blank'}))
  assert.equal(pages.length,r.pages)
  const check=inspectDate({year:r.year,title:corrections[r.id]?.corrected||r.title,text:pages.slice(0,5).map(p=>p.text).join('').slice(0,2000)})
  if(check.errors.length&&!corrections[r.id]?.warning)throw Error('開催日要確認 '+r.id+' '+check.errors.join(' / '))
  if(check.errors.length||check.status==='unknown')console.warn('開催日照合',r.id,check.status)

  let norm=r.sourceType==='html'?{text:pages.map(p=>p.text).join('\n\n'),pages}:normalizePdfPages(pages)
  let d={id:r.id,continuous:norm.text,pages:norm.pages,sourceSha:r.sha256}
  let ix=describe(r,d,topics.map(fold)),doc=restore(r,ix)
  hydrate(doc,d)
  if(!doc.toc)assert.deepEqual(doc.items.map(x=>x.body),speechParts(r,d).map(b=>b.body))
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
 const parts=Math.ceil(data.length/640000)
 for(let i=0;i<parts;i++){
  const path=i===0?'catalog.bin':i===1?'rest.bin':'rest'+i+'.bin'
  write(new URL(path,base),data.subarray(640000*i,640000*(i+1)))
 }
 for(let f of readdirSync(base)){
  const m=/^rest(\d*)\.bin$/.exec(f)
  if(m&&Number(m[1]||1)>=parts)rmSync(new URL(f,base))
 }
 list[c]={sha,counts,...(parts>1?{split:true,parts}:{})}
 stats[c]=[src.records.length,recognized,total,speakers.size,data.length]
 console.log(c,...stats[c])
}
write(new URL('summary.mjs',root),'export default '+JSON.stringify(list)+'\n')
