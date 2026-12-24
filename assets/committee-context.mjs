// Committee scope is independent of seating. Snapshot dates are not term boundaries.
const norm=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,'');
export function committeeForTitle(title,snapshots){
 const t=norm(title);
 if(/定例会|臨時会|本会議|合同|連合審査|連席/.test(t))return null;
 const unique=[...new Set(snapshots.map(s=>s.committee))].filter(n=>t.includes(norm(n)));
 return unique.length===1?unique[0]:null;
}
export async function loadCommitteeHistory(council){
 if(!/^\d{5}$/.test(council||''))return null;
 try{const r=await fetch(new URL('../'+council+'/committee-history.json',import.meta.url),{credentials:'omit'});if(!r.ok)return null;const d=await r.json();return d.version===1&&d.council===council&&Array.isArray(d.snapshots)&&Array.isArray(d.candidates)?d:null;}catch{return null;}
}
export function committeeContext(title,text,history,{date=null,allow=true}={}){
 const snapshots=history?.snapshots||[],committee=committeeForTitle(title,snapshots);
 const roleChange=/委員長(?:及び副委員長|・副委員長)?(?:の)?(?:互選|選任|辞任|変更)|委員(?:の)?(?:選任|辞任)|臨時委員長|委員長(?:の)?職務(?:を)?代行|副委員長(?:の)?(?:互選|選任|辞任|変更)/.test(norm(text));
 return {committee,roleChange,committeeSnapshots:allow&&committee&&date?snapshots.filter(s=>s.committee===committee&&s.date===date&&s.autoResolve===true):[]};
}
