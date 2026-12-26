/* Seat identity v1: original speaker labels are immutable; observations are not tenure guarantees. */
(function(g){
'use strict';
const norm=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,'');
const number=s=>{const m=norm(s).match(/^(\d{1,3})番(?:議員|委員|議長)?$/u);return m&&+m[1]>0?+m[1]:null;};
const name=s=>{const x=norm(s).replace(/(?:議員|委員|君|さん|氏)+$/u,'');return /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆ヶー]{2,16}$/u.test(x)&&!/(?:議長|委員長|委員|議員|欠席|欠員|匿名|不明|議会|発言者|事務局|全員)$/.test(x)?x:'';};
const label=(n,r)=>n+(r?' '+r:'');
const roleFor=(role,kind)=>/議長$/.test(norm(role))?'議長':/委員$/.test(norm(role))?'委員':/議員$/.test(norm(role))?'議員':kind==='committee'?'委員':'議員';
function resolve(blocks,{date=null,kind='unknown',allowLocal=false,changeDay=false,assignments=[],council='',meetingId='',committee=null,committeeSnapshots=[],roleChange=false}={}){
 const candidates=new Map(),names=new Map();
 for(const b of blocks){if(b.type!=='speech')continue;let n=number(b.role),p=name(b.name);if(n&&p){if(!candidates.has(n))candidates.set(n,new Set());candidates.get(n).add(p);if(!names.has(p))names.set(p,new Set());names.get(p).add(n);}}
 const matches=(n)=>assignments.filter(a=>a.council===council&&a.scope==='plenary'&&a.seat===n&&(a.status==='vacant'||a.status==='verified'&&a.personId&&a.name)&&a.source&&a.validFrom&&date&&a.validFrom<=date&&(a.validTo?date<a.validTo:!!a.confirmedThrough&&date<=a.confirmedThrough));
 return blocks.map(b=>{
  if(b.type!=='speech')return b;
  const n=number(b.role);
  if(!n){
   const original={...b,identityStatus:'original',displaySpeaker:b.name||b.speaker||b.role};
   const role=norm(b.role);
   if(kind!=='committee'||!committee||!date||changeDay||roleChange||!['委員長','副委員長'].includes(role)||name(b.name))return original;
   const options=committeeSnapshots.filter(x=>x.committee===committee&&x.date===date&&x.autoResolve===true&&x.source).flatMap(x=>(x.members||[]).filter(m=>m.role===role&&name(m.name)));
   const people=new Map(options.map(x=>[name(x.name),x.name]));
   if(people.size!==1)return original;
   const [key,full]=[...people][0];
   // Same-role explicit names in the meeting can contradict the roster. Surname-only is not a verified match.
   const hasConflict=blocks.some(x=>{
    if(x.type!=='speech')return false;
    const r=norm(x.role),given=name(x.name);
    if(r===role)return !!given&&given!==key;
    if(given||!r.endsWith(role)||(role==='委員長'&&r.endsWith('副委員長')))return false;
    const prefix=r.slice(0,-role.length);return !!prefix&&!key.startsWith(prefix);
   });
   if(hasConflict)return {...original,identityStatus:'role-conflict'};
   return {...original,personName:full,displaySpeaker:label(full,role),identityStatus:'role-verified',roleResolved:true};
  }
  const explicit=name(b.name),obs=candidates.get(n)||new Set(),validRole=roleFor(b.role,kind);
  const conflict=obs.size>1||(explicit&&names.get(explicit)?.size>1);
  // Committee speech numbers may refer to an order of questioning, not an assembly seat.
  const verified=kind==='plenary'&&date&&!changeDay?matches(n):[];
  const contradict=verified.length>1||(verified.length===1&&[...obs].some(p=>p!==name(verified[0].name)));
  if(explicit)return {...b,seatNumber:n,displaySpeaker:label(explicit,validRole),identityStatus:conflict||contradict?'conflict':'explicit',personName:explicit,...(!conflict&&!contradict&&verified.length===1&&verified[0].status==='verified'&&name(verified[0].name)===explicit?{personId:verified[0].personId}:{})};
  if(conflict||contradict||[...obs].some(p=>names.get(p)?.size>1))return {...b,seatNumber:n,displaySpeaker:n+'番（氏名照合保留）',identityStatus:'conflict'};
  if(verified.length===1&&verified[0].status==='vacant')return {...b,seatNumber:n,displaySpeaker:n+'番（欠員記録・照合保留）',identityStatus:'conflict'};
  if(verified.length===1)return {...b,seatNumber:n,displaySpeaker:label(verified[0].name,validRole),personName:verified[0].name,personId:verified[0].personId,identityStatus:verified[0].demoReviewed?'demo-reviewed':'verified'};
  if(allowLocal&&!changeDay&&date&&kind==='plenary'&&obs.size===1){const p=[...obs][0];return {...b,seatNumber:n,displaySpeaker:label(p,validRole),personName:p,identityStatus:'same-day-candidate'};}
  return {...b,seatNumber:n,displaySpeaker:n+'番（氏名未確定）',identityStatus:'unresolved'};
 });
}
g.HDISeatIdentity=Object.freeze({number,name,resolve,roleFor});
})(globalThis);
