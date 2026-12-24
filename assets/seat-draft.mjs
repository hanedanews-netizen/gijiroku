import {committeeContext} from './committee-context.mjs?v=20261225-seat3';
// Browser-only proposals: never written into the official registry.
import './seat-identity.js?v=20261225-seat3';
import {loadState,KEY} from './demo-state.mjs?v=20261225-seat2';
export const DRAFT_KEY=KEY+'-seats';
const n=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,'');
export function validDate(s){return /^2026-\d\d-\d\d$|^2027-01-01$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;}
export function validateDraft(rows,council){
 if(!Array.isArray(rows)||rows.length>300||!/^\d{5}$/.test(council))throw Error('割当の形式または上限が不正です。');
 const ids=new Set(),people=new Map();
 for(const x of rows){
  if(!x||x.council!==council||x.scope!=='plenary'||!Number.isInteger(x.seat)||x.seat<1||x.seat>999||!validDate(x.validFrom)||!validDate(x.validTo)||x.validFrom>=x.validTo||!['assigned','vacant'].includes(x.status)||typeof x.id!=='string'||!x.id||ids.has(x.id))throw Error('番号・開始日・終了日を確認してください（終了日は含まない）。');
  ids.add(x.id);
  if(x.status==='assigned'){
   if(!globalThis.HDISeatIdentity.name(x.name)||typeof x.personId!=='string'||!x.personId)throw Error('有効な議員名・本人IDが必要です。');
   if(people.has(x.personId)&&people.get(x.personId)!==n(x.name))throw Error('同一人物IDに異なる氏名が登録されています。');people.set(x.personId,n(x.name));
  }else if(x.personId||x.name)throw Error('欠員には氏名・本人IDを登録できません。');
  let u;try{u=new URL(x.source);}catch{}if(!u||u.protocol!=='https:'||u.username||u.password)throw Error('根拠資料のHTTPS URLを入力してください。');
 }
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];if(a.validFrom<b.validTo&&b.validFrom<a.validTo&&(a.seat===b.seat||a.personId&&a.personId===b.personId))throw Error('有効期間が重複しています。同じ番号または同じ人物の二重割当はできません。');
 }
 return rows;
}
export function readDraft(state=loadState()){
 if(!state)return [];
 try{const d=JSON.parse(sessionStorage.getItem(DRAFT_KEY));if(!d||d.deadline!==state.deadline||d.council!==state.council)return [];return validateDraft(d.rows,state.council);}catch{return [];}
}
export function writeDraft(rows,state=loadState()){
 if(!state||state.deadline<=Date.now())throw Error('先にデモを開始してください。');
 validateDraft(rows,state.council);
 sessionStorage.setItem(DRAFT_KEY,JSON.stringify({version:1,council:state.council,deadline:state.deadline,rows}));
}
export function draftAssignments(rows){return rows.map(x=>({...x,status:x.status==='vacant'?'vacant':'verified',demoReviewed:true}));}
export function meetingContext(m,council,official=[],draft=[],committeeHistory=null){
 const kind=/委員会|協議会|審査会/.test(m.title)?'committee':/定例会|臨時会|本会議/.test(m.title)?'plenary':'unknown';
 // Never infer around seat designations, or from deliberately erroneous / fictional records.
 const changeDay=/議席(?:の)?(?:指定|変更)|仮議席/.test(String(m.text).normalize('NFKC'));
 return {council,date:m.date,kind,changeDay,allowLocal:false,assignments:m.practice||m.registeredMismatch?[]:[...official,...draftAssignments(draft)],...committeeContext(m.title,m.text,committeeHistory,{date:m.date,allow:!m.practice&&!m.registeredMismatch})};
}
