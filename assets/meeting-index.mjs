import {splitSpeeches} from './demo-speakers.mjs?v=source3'
import {exactMeetingDate,meetingKind} from './seat-context.mjs'
export const schema='meeting-speech-1'
export const topics=['子育て','学校給食','防災','上下水道','公共交通','ふるさと納税','予算','補正予算','学校','議案','請願','陳情','福祉','教育','給食','保育','農業','介護','観光','道路','財政','少子化','人口','空き家','避難','条例']
export function identity(r){
 const label=r.committeeName||r.committee||'',kind=r.kind||''
 const family=label||/委員会|協議会|審査会/.test(kind)?'committee':/本会議|定例会|臨時会/.test(kind)?'plenary':meetingKind(r)
 const name=family==='committee'?(label||r.title.normalize('NFKC').replace(/^.*?(?:年\s*\d+月\s*\d+日|第\d+回(?:定例会議?|臨時会議?)?)\s*/,'').match(/^.*?(?:委員会|協議会|審査会)/)?.[0]||'名称未確認'):''
 return {family,committee:name,committeeKey:name?(r.committeeId||name):'',scope:[r.code,r.id,family,r.committeeId||name].join('/')}
}
export const signature=r=>JSON.stringify([r.id,r.sha256,r.bundle,r.title,r.year,r.pages,r.kind,r.sourceType,r.committeeName,r.committeeId,r.committee,r.available,r.payload,r.textHash])
const digits='〇一二三四五六七八九'
function numeral(t){
 if(!/[十百千]/.test(t))return [...t].map(x=>digits.indexOf(x)).join('')
 let v=0,n=0
 for(let c of t){let k=({十:10,百:100,千:1000})[c];if(k){v+=(n||1)*k;n=0}else n=digits.indexOf(c)}
 return String(v+n)
}
export const fold=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,'').replace(/髙/g,'高').replace(/﨑/g,'崎').replace(/舊/g,'旧').replace(/國/g,'国').replace(/取[り]?扱[い]?/g,'取扱').replace(/申[し]?込[み]?/g,'申込').replace(/空き家/g,'空家').replace(/[〇一二三四五六七八九十百千]+(?=[年度月日回人件号万円])/g,numeral)
const trim=s=>String(s||'').replace(/\s+/gu,'');
const norm=s=>trim(s).normalize('NFKC').toLowerCase();
const clean=n=>trim(n).replace(/(さん|議員|君|氏)$/,'');
const rep=r=>/議長|議員|番|委員長$|建設委員$|^委員$/.test(r)&&!/教育委員会|選挙管理|事務局|監査委員/.test(r)
const index=new WeakMap()
export function parts(r,d){
 if(index.has(d))return index.get(d)
 const text=d.continuous??d.pages.map(p=>p.text).join('\n\n')
 const raw=d.blocks||splitSpeeches(text,{pdf:r.sourceType!=='html'&&r.sourceType!=='word',council:r.code}).blocks
 const blocks=globalThis.HDISeatIdentity.resolve(raw,{council:r.code,date:exactMeetingDate(r),assignments:[],kind:identity(r).family,meetingId:r.id,committee:identity(r).committee,allowLocal:false})
 const rows=blocks.filter(b=>b.type==='speech').map(b=>{
  let role=trim(b.role),name=clean(b.name||b.personName)
  if(!name){let m=role.match(/^(.{2,6}?)(副?[町村市]長|副?議長|教育長|議員)$/);if(m){name=m[1];role=m[2]}}
  return {name,role,body:text.slice(b.headerEnd,b.end),pos:b.start,bodyStart:b.headerEnd,member:rep(role)}
 })
 index.set(d,rows);return rows
}

export function describe(r,d,terms=topics){
 let toc=r.title.includes('目次'),bs=toc?[]:parts(r,d),cursor=0
 let pp=d.pages.map(p=>{let t=p.text.trim(),start=t?d.continuous.indexOf(t,cursor):-1;if(start>=0)cursor=start+t.length;return [p.number,start]})
 let source=toc?d.pages.map((p,i)=>({body:p.text,pos:pp[i][1],name:'目次・前付',role:''})):bs
 const postings=Object.create(null)
 let items=source.map((b,idx)=>{
    let text=trim(b.body),head=text.match(/日程第[０-９\d一二三四五六七八九十]+[^。]{0,48}/)?.[0]
    let cls=toc?'目次':/議長/.test(b.role)&&/許可|指名|休憩|再開|日程|採決|願います|ください|質疑あり|認めます/.test(text)?'議事進行':b.member&&/伺|質問|ですか|ますか|でしょうか/.test(text)?'質問候補':!b.member&&/答え|答弁|回答|お尋ね|ご質問|御質問/.test(text)?'答弁候補':b.role?'その他':'判定不明'

    let f=fold(text)
    for(let term of terms)if(f.includes(term))(postings[term]??=[]).push(idx,f.split(term).length-1)
    return [b.name,b.role,+!!b.member,b.pos,b.bodyStart,b.body.length,cls,head,text.length]
 })
 return {sig:signature(r),length:d.continuous.length,pp,items,postings}
}
export function restore(r,record,days={}){
 if(record?.sig!==signature(r))throw Error('会議索引の版が違います')
 let pp=record.pp.map(([number,start])=>({number,start})),toc=r.title.includes('目次')
 let doc={r,...identity(r),date:days[r.id]||exactMeetingDate(r)||String(r.year),toc,pp,length:record.length,postings:new Map(),items:[]}
 let chapter='開会・冒頭'
 doc.items=record.items.map(([name,role,member,pos,bodyStart,len,cls,head,size],idx)=>{
  if(head)chapter=head
  let pg=toc?pp[idx]:pp.findLast(p=>p.start>=0&&p.start<=pos)
  return {name,role,member:!!member,pos,bodyStart,len,cls,head,size,idx,chapter,pg,doc,id:r.id+'-'+r.sha256+'-'+idx}
 })
 for(let [term,pairs] of Object.entries(record.postings)){
  let map=new Map()
  for(let i=0;i<pairs.length;i+=2)map.set(pairs[i],pairs[i+1])
  doc.postings.set(term,map)
 }
 return doc
}
export function hydrate(doc,d){
 if(doc.ready)return
 let t=d.continuous
 if(d.sourceSha!==doc.r.sha256||t.length!==doc.length||d.pages.length!==doc.pp.length)throw Error('本文と索引の版が一致しません')
 for(let [i,p] of doc.pp.entries())p.text=d.pages[i].text
 for(let x of doc.items){
  x.body=doc.toc?doc.pp[x.idx].text:t.slice(x.bodyStart,x.bodyStart+x.len)
  x.text=trim(x.body)
  if(x.text.length!==x.size)throw Error('発言位置を照合できません')
  x.f=fold(x.text)
 }
 doc.ready=true
}
export async function fetchMetadata(code,registered=false){
 if(!/^\d{5}$/.test(code))throw Error('invalid council')
 const response=await fetch(new URL(registered?'../registered/'+code+'-meeting-index.gz':'../'+code+'/meeting-index.gz',import.meta.url),{cache:'no-cache'})
 if(!response.ok)throw Error('索引がありません')
 const bytes=await response.arrayBuffer()
 const json=await new Response(new Uint8Array(bytes)[0]===31?new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')):bytes).json()
 if(json.code!==code||json.schema!==schema)throw Error('別の議会・版の索引です')
 return json
}

export function possible(record,keys){
 if(!record?.full||record.full.length!==10924)return true
 const bits=atob(record.full)
 return keys.every(g=>bits.charCodeAt(g>>>3)&(1<<(g&7)))
}
