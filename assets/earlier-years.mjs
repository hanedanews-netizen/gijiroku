import summary from '../years/summary.mjs'
import registry from './council-registry.mjs'
import {schema,signature} from './meeting-index.mjs'
const cache=new Map()
async function get(code,path,digest){
 if(!/^\d{5}$/.test(code)||!/^[a-f0-9]{64}$/.test(digest))throw Error('追加資料の識別子が不正です')
 let url=new URL('../years/'+code+'/'+path+'?v='+digest.slice(0,16),import.meta.url)
 if(!cache.has(url.href))cache.set(url.href,(async()=>{
  let response=await fetch(url)
  if(!response.ok)throw Error('追加資料取得失敗')
  let bytes=await response.arrayBuffer()
  if(path==='catalog.bin'&&summary[code]?.split){
   for(let i=1;i<(summary[code].parts||2);i++){
   const rest=await fetch(new URL((i===1?'rest':'rest'+i)+'.bin'+url.search,url))
   if(!rest.ok)throw Error('索引取得失敗')
   bytes=await new Blob([bytes,await rest.arrayBuffer()]).arrayBuffer()}
  }
  let id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  if(id!==digest)throw Error('追加資料の版不一致')
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 })().catch(e=>{cache.delete(url.href);throw e}))
 return cache.get(url.href)
}
export async function expand(manifest,code){
 const info=summary[code]
 if(!info)return manifest
 const extra=await get(code,'catalog.bin',info.sha)
 if(extra.council!==code||extra.schema!==schema)throw Error('議会または版が異なります')
 const seen=new Set(manifest.records.map(r=>r.id))
 for(let r of extra.records){
  let u=new URL(r.url)
  if(r.code!==code||u.protocol!=='https:'||!(u.hostname===registry.hosts[code]||code==='32202'&&r.sourceType==='html'&&u.hostname==='ssp.kaigiroku.net'&&u.pathname==='/tenant/hamada/MinuteView.html'&&u.searchParams.get('tenant_id')==='262')||!/^202[1-5]$/.test(r.year)||!r.added||!/^([a-f0-9]{24})$/.test(r.id)||seen.has(r.id)||extra.documents[r.id]?.sig!==signature(r))throw Error('追加会議の照合失敗')
  seen.add(r.id);r.speechIndex=extra.documents[r.id]
 }
 return {...manifest,records:[...manifest.records,...extra.records]}
}
export async function priorBody(r){
 let data=await get(r.code,r.pack.slice(0,20)+'.bin',r.pack)
 if(data[r.id]?.length!==r.pages)throw Error('追加本文のページ不一致')
 return {id:r.id,sourceSha:r.sha256,tables:data[r.id+'-tables'],pages:data[r.id].map((text,i)=>({number:r.pageNumbers?.[i]??((r.first||1)+i),text,status:text.trim()?'text':'blank'}))}
}
export function addPeople(people,rows){
 let map=new Map()
 for(let r of rows)if(r.added&&!r.title.includes('目次'))for(let [n,role,isMember] of r.speechIndex.items){
  if(!n||n.length<2||n.length>10||!/^[一-龥々ヶぁ-んァ-ヶー髙﨑]+$/u.test(n)||!role)continue
  if(!isMember&&!/(長|主幹|参事|課長補佐|委員|職員|説明員|管理者|書記)$/.test(role))continue
  let id=[n,role,isMember].join('/')
  if(!map.has(id))map.set(id,[isMember?'m':'o',n,role,new Set(),r.id,[]])
  map.get(id)[3].add(r.id)
 }
 for(let a of map.values()){a[5]=[...a[3]];a[3]=a[5].length;people.push(a)}
}
