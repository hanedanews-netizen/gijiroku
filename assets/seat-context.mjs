import {category} from './session-class.mjs'
import './seat-identity.js?v=20261225-seat3';
export function exactMeetingDate(r){
 if(r.actualDate)return r.actualDate;
 // A day written in the meeting title, not a publication/upload date.
 const t=String(r.title||'').normalize('NFKC');const hits=[...t.matchAll(/(\d{1,2})月\s*(\d{1,2})日/g)];
 if(hits.length!==1||/[～〜~]|\d日\s*[-–―]\s*\d{1,2}日/.test(t))return null;
 const [,m,d]=hits[0];const year=Number(r.year),v=year+'-'+m.padStart(2,'0')+'-'+d.padStart(2,'0');const dt=new Date(v+'T00:00:00Z');
 return Number.isFinite(dt.valueOf())&&dt.toISOString().slice(0,10)===v?v:null;
}
export function meetingKind(r){const t=category(r);return t==='全員協議会'?'conference':/委員会|審査会/.test(t)?'committee':/定例会|臨時会|本会議/.test(t)?'plenary':'unknown';}
export async function loadSeatAssignments(council){
 if(!/^\d{5}$/.test(council||''))return [];
 try {const r=await fetch(new URL(council+'/assignments.json',new URL('../',import.meta.url)),{credentials:'omit'});if(!r.ok)return [];const d=await r.json();return d.version===1&&d.council===council&&Array.isArray(d.assignments)?d.assignments:[];}catch{return [];}
}
