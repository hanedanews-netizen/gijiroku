// SPDX-License-Identifier: Apache-2.0
// Original speaker labels are immutable. Only verified evidence can resolve an alias.
export const norm=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
const active=(a,d)=>typeof d==='string'&&a.from&&a.from<=d&&(a.to?d<a.to:a.through&&d<=a.through);
const proof=a=>a.verified===true&&typeof a.source==='string'&&a.source.startsWith('https://');
const scoped=(a,r)=>active(a,r.date)&&(!a.scope||a.scope===r.scope)&&(!a.committee||a.committee===r.committee)&&(!a.role||a.role===r.role);
export function resolveSpeaker(row,people){
 const raw=norm(row.speaker), ids=new Set(), full=new Set(), candidate=new Set();
 if(!raw)return {status:'unresolved',personId:null,candidates:[]};
 for(const p of people){
  if(!Array.isArray(p.aliases))continue;
  for(const a of p.aliases){
   if(norm(a.label)!==raw||!scoped(a,row))continue;
   candidate.add(p.id);
   if(proof(a)){ids.add(p.id);if(a.kind==='full')full.add(p.id);}
  }
 }
 // Conflicts include unverified competing candidates. Never assume uniqueness from a surname roster alone.
 if(ids.size===1&&candidate.size===1&&full.size===1){return {status:'verified-full',personId:[...ids][0],candidates:[...candidate]};}
 if(ids.size===1&&candidate.size===1){
   const p=people.find(x=>x.id===[...ids][0]);
   const specific=p.aliases.some(a=>norm(a.label)===raw&&proof(a)&&scoped(a,row)&&a.kind==='surname'&&a.scope==='committee'&&a.committee&&a.completeRoster===true&&a.rosterSource?.startsWith('https://'));
   if(specific)return {status:'verified-committee',personId:p.id,candidates:[...candidate]};
 }
 return {status:candidate.size>1?'ambiguous':'unresolved',personId:null,candidates:[...candidate]};
}
function grams(s,n){const v=Array.from(s),out=new Set();for(let i=0;i+n<=v.length;i++)out.add(v.slice(i,i+n).join(''));return [...out];}
export function build(rows,people){
 const records=rows.map(r=>({...r,identity:resolveSpeaker(r,people),normalized:norm(r.body)}));
 const byPerson=new Map(),bi=new Map(),tri=new Map(),one=new Map();
 function add(map,key,i){let list=map.get(key);if(!list)map.set(key,list=[]);list.push(i);}
 for(let i=0;i<records.length;i++){const r=records[i];if(r.identity.personId)add(byPerson,r.identity.personId,i);
  for(let [n,map] of [[1,one],[2,bi],[3,tri]])for(let g of grams(r.normalized,n))add(map,g,i);}
 return {records,byPerson,bi,tri,one,people};
}
function intersection(a,b){let i=0,j=0,out=[];while(i<a.length&&j<b.length){if(a[i]===b[j]){out.push(a[i]);i++;j++;}else if(a[i]<b[j])i++;else j++;}return out;}
function candidates(idx,q,mode){let gs=grams(q,mode==='trigram'?Math.min(3,Array.from(q).length):Math.min(2,Array.from(q).length));let m=Array.from(q).length===1?idx.one:(mode==='trigram'&&Array.from(q).length>=3?idx.tri:idx.bi);
 const lists=gs.map(g=>m.get(g)||[]).sort((a,b)=>a.length-b.length);return lists.reduce(intersection,lists.shift()||[]);}
export function search(idx,{personId='',term='',scope='',from='',to='',role='',method='auto',includeUnresolved=false}={}){
 const q=norm(term), all=()=>idx.records.map((_,i)=>i);let pool,used=method;
 if(method==='scan'){pool=all();}
 else{
  let by=personId&&!includeUnresolved?(idx.byPerson.get(personId)||[]):null;
  let a=q?candidates(idx,q,'bigram'):null,b=(q&&method!=='bigram')?candidates(idx,q,'trigram'):null;
  if(method==='auto'){used=by&&(!a||by.length<=a.length)&&(!b||by.length<=b.length)?'person':b&&a&&b.length<a.length?'trigram':q?'bigram':'metadata';}
  let t=used==='trigram'?b:used==='person'?by:a;
  pool=by&&t?intersection(by,t):by||t||all();
 }
 let hits=pool.map(i=>idx.records[i]).filter(r=>(!personId||r.identity.personId===personId||includeUnresolved&&r.identity.personId===null&&r.identity.candidates.includes(personId))&&(!q||r.normalized.includes(q))&&(!scope||r.scope===scope)&&(!role||r.role===role)&&(!from||r.date>=from)&&(!to||r.date<=to));
 return {method:used,candidates:pool.length,hits,verified:hits.filter(r=>r.identity.personId!==null&&(!personId||r.identity.personId===personId)).length};
}
