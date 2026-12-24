import {loadCommitteeHistory} from './committee-context.mjs?v=20261225-seat3';
import {readDraft,writeDraft,validateDraft,meetingContext} from './seat-draft.mjs?v=20261225-seat3';
import {loadState} from './demo-state.mjs?v=20261225-seat2';
import {loadSeatAssignments} from './seat-context.mjs?v=20261225-seat3';
import {splitSpeeches} from './demo-speakers.mjs?v=20261225-seat1';
const el=(t,txt)=>{const n=document.createElement(t);if(txt!=null)n.textContent=txt;return n;};
const button=(txt,fn)=>{const b=el('button',txt);b.type='button';b.onclick=fn;return b;};
export function mountSeatEditor(host){
 host.replaceChildren();const state=loadState();if(!state){host.hidden=true;return;}host.hidden=false;
 let rows=readDraft(state),edit=null;
 host.append(el('h2','議席番号・議員名の管理体験'),el('p','2026年の本会議の割当を管理します。改選・議席変更では旧割当の終了日と新割当の開始日を同じ日に設定します。終了日は含みません。同日の決定前後が不明な会議は自動照合しません。'),el('p','この画面での登録は公式確認済みではありません。他の利用者・公開済み議事録には反映されず、デモ終了時に消去されます。委員会の番号は本会議の議席番号で補完しません。'));
 const form=el('form'),list=el('div'),msg=el('p');msg.setAttribute('role','status');
 const input=(label,type,attrs={})=>{const l=el('label',label),i=el('input');i.type=type;Object.assign(i,attrs);l.append(i);form.append(l);return i;};
 const num=input('議席番号','number',{min:1,max:999,required:true});
 const name=input('議員名','text',{maxLength:32});
 const select=el('select'),lab=el('label','人物ID');lab.append(select);form.append(lab);
 const vacant=input('欠員として登録','checkbox');
 const from=input('有効開始日','date',{min:'2026-01-01',max:'2026-12-31',required:true,value:'2026-01-01'});
 const to=input('有効終了日（その日は含まない）','date',{min:'2026-01-02',max:'2027-01-01',required:true,value:'2026-01-02'});
 const src=input('根拠資料のURL（HTTPS）','url',{required:true,maxLength:1000});
 const check=input('資料と期間を確認した試験割当として登録する','checkbox',{required:true});
 const save=el('button','試験割当を保存');save.type='submit';form.append(save,button('新規入力に戻す',reset));
 const exportBtn=button('試験割当のJSONを保存',()=>{try{const current=loadState();if(!current||current.deadline!==state.deadline)throw Error('デモが終了しました。');const blob=new Blob([JSON.stringify({version:1,council:state.council,status:'unverified-demo-proposals',assignments:readDraft(current)},null,2)],{type:'application/json'}),u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download='seat-proposals-'+state.council+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}catch(e){msg.textContent=e.message;}});
 host.append(form,msg,list,exportBtn);
 function options(selected=''){select.replaceChildren();const o=el('option','新しい人物IDを発行');o.value='';select.append(o);const people=new Map(rows.filter(x=>x.personId).map(x=>[x.personId,x.name]));for(const [id,n] of people){const o=el('option',n+'（'+id.slice(0,8)+'）');o.value=id;select.append(o);}select.value=selected;}
 select.onchange=()=>{const p=rows.find(x=>x.personId===select.value);if(p)name.value=p.name;};
 function toggle(){name.disabled=vacant.checked;select.disabled=vacant.checked;}
 vacant.onchange=toggle;
 function reset(){edit=null;form.reset();options();toggle();save.textContent='試験割当を保存';}
 function render(){list.replaceChildren(el('h3','登録済みの試験割当（'+rows.length+'件）'));for(const x of [...rows].sort((a,b)=>a.seat-b.seat||a.validFrom.localeCompare(b.validFrom))){const p=el('p',x.seat+'番｜'+(x.status==='vacant'?'欠員':x.name)+'｜'+x.validFrom+' ～ '+x.validTo+'（終了日を含まない） ');p.append(button('編集',()=>{edit=x.id;num.value=x.seat;name.value=x.name||'';options(x.personId||'');vacant.checked=x.status==='vacant';toggle();from.value=x.validFrom;to.value=x.validTo;src.value=x.source;check.checked=false;save.textContent='修正を保存';num.focus();}),button('削除',()=>{try{const next=rows.filter(y=>y.id!==x.id);writeDraft(next,loadState());rows=next;reset();render();msg.textContent='試験割当を削除しました。';host.dispatchEvent(new CustomEvent('seat-draft-changed',{bubbles:true}));}catch(e){msg.textContent=e.message;}}));list.append(p);}}
 form.onsubmit=async ev=>{ev.preventDefault();try{if(!check.checked)throw Error('確認チェックが必要です。');const current=loadState();if(!current||current.deadline!==state.deadline||current.council!==state.council)throw Error('デモが終了しました。');const x={id:edit||crypto.randomUUID(),council:state.council,scope:'plenary',seat:Number(num.value),name:vacant.checked?'':name.value.trim(),personId:vacant.checked?null:select.value||crypto.randomUUID(),status:vacant.checked?'vacant':'assigned',validFrom:from.value,validTo:to.value,source:src.value.trim()};const next=[...rows.filter(y=>y.id!==edit),x];validateDraft(next,state.council);const official=await loadSeatAssignments(state.council);if(official.some(a=>a.scope==='plenary'&&a.validFrom<x.validTo&&x.validFrom<(a.validTo||'9999-12-31')&&(a.seat===x.seat||a.personId&&a.personId===x.personId)))throw Error('公開版の確認済み割当と重複しています。試験編集では上書きしません。');const latest=loadState();if(!latest||latest.deadline!==state.deadline||latest.council!==state.council)throw Error('デモが終了しました。');writeDraft(next,latest);rows=next;reset();render();msg.textContent='試験割当を保存しました。2026年ページに反映されます。';host.dispatchEvent(new CustomEvent('seat-draft-changed',{bubbles:true}));}catch(e){msg.textContent=e.message;}};
 options();render();toggle();
}
export async function showSeatReview(host,item,council){
 const state=loadState();if(!state)return;
 const [official,committeeHistory]=await Promise.all([loadSeatAssignments(council),loadCommitteeHistory(council)]);if(!host.isConnected||loadState()?.deadline!==state.deadline)return;
 const p=splitSpeeches(item.text,{pdf:item.ext==='pdf'}),resolved=globalThis.HDISeatIdentity.resolve(p.blocks,meetingContext(item,council,official,readDraft(state),committeeHistory)).filter(b=>b.seatNumber||b.roleResolved);
 const total=resolved.length,unresolved=resolved.filter(b=>['unresolved','conflict'].includes(b.identityStatus));
 host.replaceChildren(el('h4','議席番号・発言者の照合'),el('p',total+'件の番号・照合済み役職見出し／照合保留 '+unresolved.length+'件。本文原文は変更しません。'));
 const groups=new Map();for(const b of unresolved){const k=b.displaySpeaker;groups.set(k,(groups.get(k)||0)+1);}for(const [k,v] of groups)host.append(el('p',k+'：'+v+'発言'));
 const a=el('a','議席番号の試験割当を編集');a.href='#seat-editor';host.append(a);
}
