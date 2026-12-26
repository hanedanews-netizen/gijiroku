// In-tab simulation only. A group advances when every role has approved.
const owner='事務局担当者'
const officers=['上司・係長','上司・課長','上司・次長','上司・局長']
const members=['議員・署名議員①','議員・署名議員②','議員・副議長','議員・議長','議員・副委員長','議員・委員長']
function el(tag,text,cls){
 const e=document.createElement(tag)
 if(text!=null)e.textContent=text
 if(cls)e.className=cls
 return e
}
function choice(parent,name,values,initial){
 const label=el('label',name),s=el('select')
 for(const v of values)s.add(new Option(v,v))
 s.value=initial;label.append(s);parent.append(label);return s
}
export function settings(parent,item){
 const box=el('div',null,'routebox'),d=el('details')
 box.append(el('h3','回覧・決裁を体験'),el('p','担当者 → 上司 → 議員全員 → 担当者 → 最終決裁 → 担当者が掲載'))
 d.append(el('summary','回覧先・順番を設定する'))
 const counts=['1人','2人','3人','4人']
 const first=choice(d,'事務局内の確認',counts,'1人')
 const last=choice(d,'最終決裁',counts,'1人')
 d.append(el('p','議員の回覧順（同じ番号は同時に通知）'))
 const committee=item.title.includes('委員会')
 const fields=members.map((u,i)=>choice(d,u,['対象外','1','2','3','4','5','6'],(committee?i>=4:i<2)?'1':'対象外'))
 box.append(d,el('p','メールは模擬受信箱に届きます。実際の送信や一般公開はありません。','flow-note'))
 parent.append(box)
 return ()=>{
  const groups=[]
  for(let n=1;n<=6;n++){
   const users=members.filter((u,i)=>+fields[i].value===n)
   if(users.length)groups.push(['議員確認',users])
  }
  if(!groups.length)throw Error('議員を1人以上選んでください。')
  return [...officers.slice(0,parseInt(first.value)).map(u=>['事務局内確認',[u]]),...groups,
   ['担当者の再確認',[owner]],...officers.slice(-parseInt(last.value)).map(u=>['最終決裁',[u]]),['ホームページ掲載',[owner]]]
 }
}
const waiting=f=>f.back?[owner]:f.steps[f.index][1].filter(u=>!f.ok.includes(u))
const phase=f=>f.back?'差戻し':f.steps[f.index][0]
function stamp(f,action,note=''){
 f.history.push({v:f.v,who:f.role,action,note,time:new Date().toLocaleTimeString('ja-JP',{timeZone:'Asia/Tokyo'})})
}
function notify(f,note=''){
 for(const to of waiting(f))f.mail.unshift({to,from:f.role,subject:f.back?'修正依頼':phase(f)==='ホームページ掲載'?'最終決裁完了':phase(f)+'のお願い',note,v:f.v,index:f.index,read:false})
}
export function begin(old,steps){
 const f={steps,index:0,ok:[],role:owner,v:(old?.v||0)+1,mail:(old?.mail||[]).map(m=>({...m,read:true})),history:old?.history||[],back:false}
 stamp(f,old?'修正版を再回覧':'原稿確認・回覧開始');notify(f)
 return f
}
export function draw(box,item,{button,save,revise,publish,preview}){
 const f=item.flow,stage=phase(f),todo=waiting(f),can=todo.includes(f.role),end=f.index===f.steps.length-1&&!f.back
 const panel=el('section',null,'flow'),error=el('p',null,'warn')
 error.setAttribute('role','alert')
 const act=(name,fn,cls)=>button(name,async()=>{
  if(!panel.isConnected||panel.inert)return
  panel.inert=true
  try{await fn()}catch(e){error.textContent=e.message}finally{panel.inert=false}
 },cls)
 const change=fn=>{const next=structuredClone(f);fn(next);save(next)}
 panel.append(el('small','2026年　／　回覧・決裁体験　　第'+f.v+'版'),el('h3',item.title),el('p',item.date+'　'+item.text.length.toLocaleString()+'字'))
 const steps=el('ol',null,'progress')
 f.steps.forEach(([label,users],i)=>{
  const li=el('li',label+(users.length>1?' '+users.filter(u=>i<f.index||i===f.index&&f.ok.includes(u)).length+'/'+users.length:''),i===f.index?'now':i<f.index?'done':'')
  if(i===f.index)li.setAttribute('aria-current','step')
  steps.append(li)
 })
 panel.append(steps,el('p',stage+'　｜　'+todo.join('、')+' の操作待ち','flow-status'))
 const roles=[...new Set([owner,...f.steps.flatMap(x=>x[1])])]
 const sw=choice(panel,'現在の役割',roles,f.role)
 sw.onchange=()=>change(n=>n.role=sw.value)
 for(const u of todo)if(u!==f.role)panel.append(act(u+'に切り替える',()=>change(n=>n.role=u)))
 const mail=el('div',null,'mail'),messages=f.mail.filter(m=>m.to===f.role)
 mail.append(el('strong','模擬メール受信箱　未読 '+messages.filter(m=>!m.read).length+'件'),el('p','このタブ内のみ。外部には送信しません。','flow-note'))
 for(const m of messages){
  const d=el('details'),id=f.mail.indexOf(m)
  d.append(el('summary',(m.read?'既読':'未読')+'　第'+m.v+'版　'+m.subject),el('p','差出人　'+m.from+'　宛先　'+m.to),el('p',item.title+'　'+(m.note||'対象の原稿を開き、内容を確認してください。')))
  if(m===messages[0]&&can&&m.v===f.v&&m.index===f.index){
   d.open=true
   d.append(act('依頼を開く',()=>{change(n=>n.mail[id].read=true);const body=document.querySelector('[data-sha="'+item.sha+'"] .flow-body');if(body){body.open=true;body.scrollIntoView({block:'start'})}},'secondary'))
  }
  mail.append(d)
 }
 if(!messages.length)mail.append(el('p','受信したメールはありません。次の役割に切り替えてください。'))
 panel.append(mail)
 const doc=el('details',null,'flow-body')
 doc.append(el('summary','回覧中の本文・表を確認'),el('pre',item.text))
 doc.ontoggle=()=>{if(doc.open&&!doc.dataset.loaded){doc.dataset.loaded='1';preview(doc)}}
 panel.append(doc)
 const notes=el('textarea');notes.placeholder='例　開会時刻の表記を確認してください';notes.maxLength=500
 const label=el('label','コメント（差戻し時は必須）');label.append(notes)
 const ack=el('input');ack.type='checkbox'
 const confirm=el('label');confirm.append(ack,document.createTextNode(end?' 決裁版・掲載範囲を確認しました':' この版の内容を確認しました'))
 if(f.back){
  panel.append(el('p','差戻し理由　'+f.reason,'warn'))
  if(can){
   const edit=el('textarea');edit.value=item.text;edit.rows=10;edit.setAttribute('aria-label','修正する本文')
   panel.append(el('p','必要な箇所を修正します。原文どおりでも確認後に新版として再検査し、全員に再回覧します。表は原本のままです。'))
   if(!item.realTraining)panel.append(edit)
   panel.append(act('担当者として再検査に戻す',()=>revise(edit.value)))
  }
 }else if(can){
  panel.append(label,confirm)
  const mark=n=>{const m=n.mail.find(x=>x.to===f.role);if(m)m.read=true}
  panel.append(act(end?'2026年のホームページに掲載（このタブのみ）':stage==='最終決裁'?'最終決裁を承認':'確認して承認',async()=>{
   if(!ack.checked)throw Error('内容の確認にチェックを入れてください。')
   if(end)return publish()
   change(n=>{
    mark(n);n.ok.push(n.role);stamp(n,stage+'・承認',notes.value.trim())
    if(!waiting(n).length){n.index++;n.ok=[];notify(n,notes.value.trim())}
   })
  }),act('担当者に差し戻す',()=>{
   if(!notes.value.trim())throw Error('差戻し理由を入力してください。')
   change(n=>{mark(n);n.reason=notes.value.trim();stamp(n,'差戻し',n.reason);n.back=true;n.ok=[];n.mail.forEach(m=>m.read=true);notify(n,n.reason)})
  },'secondary'))
 }
 const history=el('details');history.append(el('summary','回覧履歴（日本時間）'))
 for(const h of [...f.history].reverse())history.append(el('p',h.time+'　第'+h.v+'版　'+h.who+'　'+h.action+'　'+h.note))
 panel.append(error,history);box.append(panel)
}
