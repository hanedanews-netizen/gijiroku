import {accepts} from '../assets/session-class.mjs'
import readings from './readings.mjs'
import attendance from './history.mjs';
import staff from '../assets/staff.mjs';
import {splitSpeeches} from '../assets/demo-speakers.mjs?v=source3';
import {exactMeetingDate} from '../assets/seat-context.mjs';
const trim=s=>String(s||'').replace(/\s+/gu,'');
const norm=s=>trim(s).normalize('NFKC').toLowerCase();
const clean=n=>trim(n).replace(/(さん|議員|君|氏)$/,'');
const rep=r=>/議長|議員|番|委員長$|建設委員$|^委員$/.test(r)&&!/教育委員会|選挙管理|事務局|監査委員/.test(r)
const rank=r=>/^[市町村]長$/.test(r)?0:/^副[市町村]長$/.test(r)?1:2;
const make=(tag,t)=>{const x=document.createElement(tag);if(t!=null)x.textContent=t;return x}
const add=(p,t,v)=>p.appendChild(make(t,v))
function button(p,t,f){let x=add(p,'button',t);x.type='button';x.onclick=f;return x}
function link(p,t,url){let a=add(p,'a',t);a.href=url;return a}
const index=new WeakMap()
function parts(r,d){
 if(index.has(d))return index.get(d)
 const text=d.continuous??d.pages.map(p=>p.text).join('\n\n')
 const raw=d.blocks||splitSpeeches(text,{pdf:r.sourceType!=='html'&&r.sourceType!=='word',council:r.code}).blocks
 const blocks=globalThis.HDISeatIdentity.resolve(raw,{council:r.code,allowLocal:true,date:exactMeetingDate(r),assignments:[],kind:'unknown'})
 const rows=blocks.filter(b=>b.type==='speech').map(b=>{
  let role=trim(b.role),name=clean(b.name||b.personName)
  if(!name){let m=role.match(/^(.{2,6}?)(副?[町村市]長|副?議長|教育長|議員)$/);if(m){name=m[1];role=m[2]}}
  return {name,role,body:text.slice(b.headerEnd,b.end),pos:b.start,bodyStart:b.headerEnd,member:rep(role)}
 })
 index.set(d,rows);return rows
}
export function finder({host,code,rows,load,url,status,list,form,input,year,kind,category,standard,stop,local=false}){
 const ledger=structuredClone(attendance)
 const indexByRole=new Map(ledger.records.map(x=>[x.name+'/'+x.role,x]))
 for(const r of rows){
  if(!r.added||!r.speechIndex||r.kind==='目次')continue
  const day=exactMeetingDate(r)
  if(!day||ledger.days[day])continue
  ledger.days[day]=r.id
  for(const [name,role,member] of r.speechIndex.items){
   if(member||!name||name.length<2||!role||rep(role))continue
   const key=name+'/'+role
   let row=indexByRole.get(key)
   if(!row){row={name,role,dates:[]};ledger.records.push(row);indexByRole.set(key,row)}
   let item=row.dates.find(a=>a[0]===day)
   if(item)item[1]++;else row.dates.push([day,1])
  }
 }
 for(const row of ledger.records)row.dates.sort(([a],[b])=>a.localeCompare(b))

 const panel=make('section');panel.className='hdi-find';form.before(panel)
 const style=add(panel,'style');style.textContent=`
 .hdi-find{background:#f1f6fa;color:#152f44;border:1px solid #cedee9;border-radius:14px;margin:14px 0;padding:16px}
 .hdi-find.hdi-find [hidden]{display:none!important}.hdi-find button,.hdi-find input,.hdi-find select,.find-hit button{font:inherit;box-sizing:border-box;color:#173a52!important;background:#fff!important;border:1px solid #849eb3;padding:8px 12px;border-radius:8px;max-width:100%;min-width:0;min-height:42px}
 .hdi-find button,.find-hit button{font-weight:700;cursor:pointer;margin:3px}.hdi-find button[aria-pressed=true],.hdi-find button[type=submit]{color:white!important;background:#124f70!important}
 .hdi-find label{font-weight:600;display:flex;flex-direction:column;gap:4px;min-width:0;font-size:15px}
 .hdi-find .fields,.hdi-find form{display:grid!important;grid-template-columns:repeat(auto-fit,minmax(min(100%,205px),1fr))!important;gap:12px;align-items:end;margin:12px 0}
 .hdi-find form label:first-child{grid-column:1/-1}.hdi-find p{font-size:14px;color:#305471;margin:.6em 0}.hdi-find select{width:100%}
 .find-hit{background:white;color:#193349;padding:16px;border:1px solid #d1dee8;border-radius:10px;overflow-wrap:anywhere;margin:.6em 0}.find-hit a{color:#085585;text-decoration:underline}.find-hit h3{font-size:17px;margin:0}.find-hit p{white-space:pre-wrap;line-height:1.9}.find-hit mark{color:#312600;background:#ffefa8}
 @media print{.hdi-find,.find-hit button,.no-print{display:none!important}.find-hit.hide-print{display:none}}
 `
 const lab=add(panel,'details');lab.id='research'
 add(lab,'summary','発言の比較・調査　｜　条件式・複数人・資料作成')
 lab.ontoggle=async()=>{if(!lab.open||lab.dataset.started)return
 lab.dataset.started='1'
 try{await (await import('./research.mjs')).mount({lab,rows,load,url,parts,ledger,add,button,link,field,trim,units,download,style})}
 catch(e){add(lab,'p','調査機能の読込に失敗しました。再読み込みしてください。');console.error(e)}}
 if(/^#research(\/|$)/.test(location.hash)){lab.open=true;requestAnimationFrame(()=>lab.scrollIntoView())}
 const db=staff[code]||{};let mode=1,people=[],current=[],proof=''
 const tabs=add(panel,'div'),basic=add(panel,'div'),adv=add(panel,'div')
 basic.className=adv.className='fields'
 function field(parent,label,options,type='text'){
  let l=add(parent,'label',label),f=add(l,options?'select':'input')
  f.setAttribute('aria-label',label)
  if(options)for(let v of options)f.add(new Option(v||'すべて',v))
  else {f.type=type;f.maxLength=180}
  return f
 }
 let mem=field(basic,'議員を選択',['']),member=field(basic,'議員名を入力'),unit=field(basic,'検索範囲',['会議全体','同じ発言','会議名']),logic=field(basic,'キーワードの条件',['すべて含む','いずれか','原文一致','近接50字'])
 let exec=field(adv,'理事者を選択',['']),officer=field(adv,'理事者名を入力'),dept=field(adv,'部署・役職に含む語'),rankSel=field(adv,'役職',['','首長','副首長','部長','課長','教育長','部長・課長']),side=field(adv,'発言区分',['','議長','議員','理事者','答弁候補','質問候補']),title=field(adv,'会議・委員会名'),exclude=field(adv,'除外語'),from=field(adv,'開催日から',null,'date'),to=field(adv,'開催日まで',null,'date'),sort=field(adv,'表示順',['収録順','新しい順','古い順']),mention=field(adv,'発言中に言及した氏名')
 const also=field(adv,'同義語を含める',['なし','関連語も検索']),more=field(adv,'追加語（いずれか）'),dict=field(adv,'自分の辞書（例　子供=子ども）'),filter=field(adv,'議員の名簿区分',['すべて','〇印のみ','無印のみ'])
 const exact=field(adv,'当日の役職・完全一致',['',...new Set(ledger.records.map(x=>x.role).sort())])
 const section=field(adv,'部署（歴代の担当者）',['',...new Set(ledger.records.flatMap(x=>units(x.role)).sort())])
 function units(role){return role.split('兼').map(x=>x.replace(/(課|事務局)長$/,'$1').replace(/課主幹$/,'課').replace(/委員会会長$/,'委員会'))}
 const timeline=make('section');adv.before(timeline);timeline.className='nk-timeline'
 const menu=add(timeline,'div'),cards=add(timeline,'div')
 const sourceById=new Map(rows.map(r=>[r.id,r]))
 style.textContent+=`
 .nk-timeline{border-radius:12px;background:#fff;padding:14px;margin:12px 0;border:1px solid #cfdee6}
 .nk-timeline h3{font-size:18px;color:#123e54;margin:0 0 8px}
 .nk-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,255px),1fr));gap:10px}
 .nk-role{border:1px solid #c5d9df;border-left:4px solid #167367;border-radius:8px;padding:12px;overflow-wrap:anywhere}
 .nk-role strong{color:#164459;font-size:16px}.nk-role a{color:#035576;text-decoration:underline}
 .nk-role summary{cursor:pointer;color:#13597a}.nk-role small{display:block;color:#32536a}
 .nk-timeline .nk-head{font-size:13px;font-weight:bold;color:#116653;letter-spacing:.06em}
 .hdi-find .nk-timeline button{font-size:14px;margin:3px;padding:5px 10px}
 .hdi-find .fields label:first-child{min-width:0}
 `
 function resetJob(){
  for(let f of [exact,section,rankSel,side,exec,mem])f.selectedIndex=0
  officer.value=dept.value=member.value=''
 }
 function choose(n='',r='',s=''){
  resetJob();exec.value=n;exact.value=r;section.value=s
  historyView();run()
 }
 add(menu,'div','中城村議会　／　2021–2025').className='nk-head'
 add(menu,'h3','理事者の役職をたどる')
 add(menu,'p','2021・2022年は氏名のある発言見出し、2023～2025年は出席者欄と発言見出しを使用しています。同姓同名や役職の表記差は原本をご確認ください。日付は掲載資料で確認した範囲です。就任日や退任日は示していません。')
 button(menu,'歴代村長',()=>choose('','村長'))
 button(menu,'歴代副村長',()=>choose('','副村長'))
 button(menu,'総務課の歴代担当者',()=>choose('','','総務課'))
 button(menu,'人・役職を解除',()=>choose())
 const changers=add(menu,'div')
 add(changers,'p','複数の役職で記録された氏名')
 const grouped=new Map()
 for(let x of ledger.records){if(!grouped.has(x.name))grouped.set(x.name,[]);grouped.get(x.name).push(x)}
 for(let [n,a] of grouped)if(a.length>1)button(changers,n,()=>choose(n))
 function timelineView(){

  cards.replaceChildren()
  const n=trim(officer.value||exec.value),role=exact.value,s=section.value
  let group=ledger.records.filter(x=>(!n|| (exec.value?x.name===n:x.name.includes(n)))&&(!role||x.role===role)&&(!s||units(x.role).includes(s)))
  if(!n&&!role&&!s)return
  group=group.map(x=>({...x,dates:x.dates.filter(([day])=>sourceById.has(ledger.days[day])&&(!year.value||day.startsWith(year.value))&&(!from.value||day>=from.value)&&(!to.value||day<=to.value))})).filter(x=>x.dates.length).sort((a,b)=>a.dates[0][0].localeCompare(b.dates[0][0]))
  add(cards,'p',group.length?'会議記録と発言数（年・日付のみ反映、語句で絞る前）':'この範囲に該当する会議記録はありません。')
  const grid=add(cards,'div');grid.className='nk-grid'
  for(let {name,role,dates}of group){
   const count=dates.reduce((v,x)=>v+x[1],0)
   const box=add(grid,'div');box.className='nk-role'
   add(box,'strong',name+'　'+role)
   add(box,'small',dates[0][0]+(dates.length>1?' ～ '+dates.at(-1)[0]:''))
   add(box,'p','確認日数 '+dates.length+'日　｜　'+count+'発言')
   if(count)button(box,'この人・役職で検索',()=>choose(name,role))
   button(box,'同じ役職の全員',()=>choose('',role))
   const log=add(box,'details');add(log,'summary','日別の公式原本')
   for(let [day,total]of dates){const m=sourceById.get(ledger.days[day]);let a=link(add(log,'div'),day+'　'+total+'発言 ↗',m.url);a.target='_blank';a.rel='noopener noreferrer'}
  }
 }
 for(let f of [section,exact])f.onchange=()=>{historyView();run()}
 const fast=add(menu,'div');fast.className='fields'
 for(let original of [exec,officer,exact,section,rankSel,side])fast.append(original.parentElement)
 fast.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&ev.target.tagName==='INPUT'){ev.preventDefault();run()}})
 button(menu,'この条件で検索',()=>run())
 const quick=make('button','理事者・部署から探す');quick.type='button';quick.onclick=()=>{change(2);run();timeline.scrollIntoView({block:'start'})}
 tabs.after(quick)
 const note=add(panel,'p','人物候補を読み込み中…'),hist=add(panel,'details');add(hist,'summary','役職の記載履歴・公式原本')
 const hbody=add(hist,'div')
 panel.append(form)
 const tools=add(panel,'div'),report=add(panel,'p')
 let config=[input,member,mem,unit,logic,officer,exec,dept,rankSel,side,title,exclude,from,to,sort,mention,kind,year,also,more,dict,filter,exact,section]
 const snapshot=()=>[mode,...config.map(x=>x.value)]
 const set=(v)=>{config.forEach((x,i)=>x.value=v[i+1]??'');change(v[0])}
 for(let el of [basic,adv])el.addEventListener('keydown',ev=>{if(ev.key==='Enter'&&ev.target.tagName==='INPUT'){ev.preventDefault();run()}})
 const key='minutes-v2:'+(code||'all')+':'+location.pathname
 function read(k){try{return JSON.parse(localStorage.getItem(key+k)||'[]')}catch{return []}}
 function save(k,v){try{localStorage.setItem(key+k,JSON.stringify(v));return true}catch{report.textContent='端末に保存できません';return false}}
 function change(i){mode=i;timeline.hidden=i!==2;quick.hidden=i===2;basic.hidden=i===0;adv.hidden=i!==2;hist.hidden=true;note.hidden=i===0
  year.parentElement.hidden=kind.parentElement.hidden=i===0
  Array.from(tabs.children).forEach((x,j)=>x.setAttribute('aria-pressed',String(i===j)))
  report.textContent=i===0?'キーワードだけで検索します。':i===2?'議員と理事者を両方指定すると、双方が発言した会議を対象にします。':'議員名は入力でも指定できます。空白区切りで複数語を検索できます。'
 }
 for(const [i,t] of ['簡単検索','標準検索','詳細検索'].entries())button(tabs,t,()=>{change(i);run()})
 change(1)
 filter.onchange=()=>{mem.value=member.value='';for(let x of mem.options)x.hidden=!!x.value&&!!filter.selectedIndex&&(current.includes(x.value)!==(filter.selectedIndex===1));run()}
 function historyView(){timelineView();
  hbody.replaceChildren()
  let n=officer.value||exec.value
  if(!n){add(hbody,'p','理事者を選択してください。');return}
  for(let [date,x,now,prev,url]of db.moves||[])if(x.includes(trim(n)))link(add(hbody,'p'),date+'　'+x+'　'+prev+' → '+now+'（発令資料）',url)
  for(let [u,names]of db.links||[])if(names.includes(n))link(add(hbody,'p'),'同名の記載がある公式人事関連資料 ↗',u)
  for(let [k,x,r,count,id]of people)if(k==='o'&&count&&x.includes(trim(n))){
   const rec=rows.find(m=>m.id===id),p=add(hbody,'p',x+' ｜ '+r+' ｜ '+count+'資料 ')
   if(rec)link(p,'記載例 '+rec.title,rec.url)
  }
  add(hbody,'p','記載例は人事発令日ではありません。同名・兼務・異動は当日の原本で確認してください。')
 }
 mem.onchange=()=>{member.value='';run()};member.oninput=()=>mem.value=''
 exec.onchange=()=>{officer.value='';historyView();run()};officer.oninput=()=>{exec.value='';historyView()}
 function fill(){
  if(db.current){current=db.current;proof=db.proof}
  for(let [,n,r,old] of db.moves||[])for(let v of [r,old])if(!people.some(a=>a[1]===n&&a[2]===v))people.push(['o',n,v,0,'',[]])
  if(db.links?.length){
   const dir=make('details');hist.after(dir);add(dir,'summary','人事資料の照合候補（'+db.links.length+'箇所）')
   add(dir,'p','同じ氏名のある公式資料です。異動・同一人物の確定には原本をご確認ください。')
   db.links.forEach(([u,names],i)=>link(add(dir,'p'),(i+1)+'　'+names.join('、'),u))
  }
  let names=new Map(),members=new Set(current)
  if(local&&code&&db.roles)for(let [n,r] of db.roles)if(!people.some(z=>z[1]===n&&z[2]===r))people.push(['o',n,r,0,'',[]])
  for(let [k,n,r]of people){
   if(k==='m'||rep(r))members.add(n)
   else if(!names.has(n))names.set(n,[r]);else if(!names.get(n).includes(r))names.get(n).push(r)
  }
  const cmp=(a,b)=>a.localeCompare(b,'ja')
  for(let n of [...members].sort((a,b)=>Number(current.includes(b))-Number(current.includes(a))||cmp(a,b)))mem.add(new Option((current.includes(n)?'〇 ':'')+n,n))
  for(let o of mem.options)if(readings[o.value])o.label=o.text+'（'+readings[o.value]+'）'
  let list=[...names].map(([n,rs])=>[n,rs,Math.min(...rs.map(rank))]).sort((a,b)=>a[2]-b[2]||cmp(a[0],b[0]))
  for(let [n,rs] of list)exec.add(new Option(n+' ｜ '+rs.sort((a,b)=>rank(a)-rank(b)).join('・'),n))
  const opts=make('datalist');opts.id='suggest-roles';dept.setAttribute('list',opts.id);adv.append(opts)
  for(let r of [...new Set(list.flatMap(x=>x[1]))].sort())opts.append(new Option(r,r))
  note.textContent='議員候補 '+members.size+'名・理事者候補 '+names.size+'名。'+(current.length?'〇 は公式名簿掲載名との一致。':'現職未確認。')+'無印は歴代・現職未確認を含みます。会議録からの自動抽出で、姓のみ・同名・誤読・未収録があります。'
  if(proof)link(note,' 参照名簿 '+proof.label,proof.url)
  panel.dataset.ready='1'
  window.addEventListener('hashchange',()=>{
   if(location.hash==='#staff'){lab.open=false;change(2);run();panel.scrollIntoView()}
   if(location.hash==='#research'){lab.open=true;lab.scrollIntoView()}
  })
  if(location.hash==='#staff'){
   change(2);run()
   requestAnimationFrame(()=>panel.scrollIntoView({block:'start'}))
  }
 }
 async function setup(){
  try{
   if(!local){
    let r=await fetch(new URL('../'+code+'/people.json',import.meta.url));let a=await r.json()
    if(a.code!==code)throw Error()
    people=a.rows.filter(x=>x[0]==='m')
    for(let x of attendance.records)people.push(['o',x.name,x.role,x.dates.length,ledger.days[x.dates[0][0]],[]]);current=a.current||[];proof=a.proof
   }else{
    let map=new Map()
    for(let r of rows)for(let b of parts(r,await load(r)))if(b.name&&b.name.length<=10){
     let k=b.member?'m':'o',id=[k,b.name,b.role].join('|')
     if(!map.has(id))map.set(id,[k,b.name,b.role,new Set(),r.id,[]])
     map.get(id)[3].add(r.id)
    }
    people=[...map.values()].map(a=>{a[3]=a[3].size;return a})
   }
   if(rows.some(r=>r.added))(await import('../assets/earlier-years.mjs')).addPeople(people,rows)
   fill()
  }catch{note.textContent='人物候補を取得できません。氏名の入力で検索できます。'}
 }
 setup()
 function paused(){try{return localStorage.getItem('nakalab:pause')==='true'}catch{return true}}
 const recent=add(panel,'details'),recentList=make('div')
 add(recent,'summary','検索履歴（このページを開いている間）');recent.append(recentList)
 const favourites=add(tools,'select');favourites.setAttribute('aria-label','保存した条件')
 function refresh(){favourites.replaceChildren(new Option('保存した条件を選ぶ',''));read('filters').forEach((x,i)=>favourites.add(new Option(x[0],String(i))))}
 refresh();favourites.onchange=()=>{if(favourites.value!==''){set(read('filters')[+favourites.value][1]);run()}}
 button(tools,'条件を保存',()=>{let t=prompt('この端末に保存する名前');if(t&&save('filters',[[t,snapshot()],...read('filters')].slice(0,50)))refresh()})
 button(tools,'保存条件を消去',()=>{if(confirm('この画面の保存条件をすべて消去しますか？')){save('filters',[]);refresh()}})
 button(tools,'一覧を印刷',()=>window.print())
 const basket=add(panel,'details');add(basket,'summary','発言集・メモ（この端末のみ）');let items=add(basket,'div')
 function download(lines){
  const a=make('a');a.href=URL.createObjectURL(new Blob(['\ufeff',lines.map(row=>row.map(v=>'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'}));a.download='minutes.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1500)
 }
 function redraw(){items.replaceChildren();let data=read('notes')
  add(items,'p',data.length+'件。共有端末では利用後に削除してください。')
  button(items,'発言集CSV',()=>download([['会議','役職','氏名','本文','原本','メモ'],...data]))
  data.forEach((x,i)=>{let p=add(items,'p',x[0]+' '+x[2]+' '+x[3].slice(0,65)+' ／ '+x[5]);for(const [t,j] of [['↑',i-1],['↓',i+1]])if(data[j])button(p,t,()=>{[data[i],data[j]]=[data[j],data[i]];save('notes',data);redraw()})
 button(p,'削除',()=>{data.splice(i,1);save('notes',data);redraw()})})
 }
 redraw()
 let ticket=0
 async function run(){
  let token=++ticket;stop();timelineView()
  let detail=mode===2,ma=mode!==0&&(Object.keys(readings).find(n=>readings[n]===trim(member.value))||trim(member.value||mem.value)),of=detail&&trim(officer.value||exec.value),job=detail&&rankSel.value,group=detail&&norm(dept.value),type=detail&&side.value
  let scope=mode?unit.selectedIndex:0,op=mode?logic.selectedIndex:0
  let individual=ma||of||detail&&(exact.value||section.value)||group||job||type||scope===1||detail&&mention.value
  let extra=detail&&(also.selectedIndex||more.value||dict.value||title.value||exclude.value||from.value||to.value||sort.selectedIndex)
  if(input.value||ma||of||job||group){
   let snap=snapshot(),caption=[input.value,ma,of,job,group,year.value,kind.value].filter(Boolean).join(' ／ ')
   if(!paused()&&recentList.firstChild?.textContent!==caption){let saved=button(recentList,caption,()=>{set(snap);run()});recentList.prepend(saved);if(recentList.children.length>15)recentList.lastChild.remove()}
  }
  if(!individual&&!op&&!extra&&(mode||(!kind.value&&!year.value))){return standard()}
  list.replaceChildren()
  let words=input.value.trim().split(/\s+/).filter(Boolean).map(norm),ban=detail?exclude.value.split(/\s+/).map(norm).filter(Boolean):[]
  if(op===3&&words.length!==2){status.textContent='近接検索には2語を空白で区切って入力してください。';return}
  if(detail&&from.value&&to.value&&from.value>to.value){status.textContent='開催日の範囲を確認してください。';return}
  const vocab=['子供=子ども=こども','障害者=障がい者=障碍者','ごみ=ゴミ=塵芥','髙=高','﨑=崎','保育園=保育所','空家=空き家',dict.value].map(x=>x.split('=').map(norm).filter(Boolean))
  const variants=words.map(w=>detail&&also.selectedIndex?vocab.reduce((a,g)=>a.concat(g.flatMap(v=>w.includes(v)?g.map(z=>w.replaceAll(v,z)):[])),[w]):[w])
  const alt=detail?more.value.split(/\s+/).map(norm).filter(Boolean):[]
  function match(text){
   let s=norm(text);if(ban.some(v=>s.includes(v)))return false
   if(alt.length&&!alt.some(w=>s.includes(w)))return false; if(!words.length)return true
   if(op===2)return text.includes(input.value.trim())
   if(op===1)return variants.some(g=>g.some(v=>s.includes(v)))
   if(op===3)return words.some((w,i)=>{for(let j=s.indexOf(w);j>=0;j=s.indexOf(w,j+1)){let k=s.indexOf(words[1-i],j+w.length);if(k>=0&&k-j-w.length<=50)return true}return false})
   return variants.every(g=>g.some(v=>s.includes(v)))
  }
  let results=[],miss=0,noDate=0,failed=0
  let pool=rows.filter(r=>(!mode||(!year.value||String(r.year)===year.value)&&accepts(r,kind.value))&&(!detail||norm(r.title).includes(norm(title.value))))
  if(detail&&sort.selectedIndex)pool.sort((a,b)=>(sort.selectedIndex===1?-1:1)*(exactMeetingDate(a)||String(a.year)).localeCompare(exactMeetingDate(b)||String(b.year)))
  for(let [i,r]of pool.entries()){
   if(token!==ticket)return
   if(i%8===0){status.textContent='照合中 '+i+' / '+pool.length;await new Promise(res=>setTimeout(res,0))}
   if(detail&&(from.value||to.value)){let date=exactMeetingDate(r);if(!date){noDate++;continue}if(date<from.value||to.value&&date>to.value)continue}
   if(scope===2&&!match(r.title))continue
   try{
    if(individual&&r.title.includes('目次・前付'))continue
    if(individual&&(r.ocrPages||r.missingPages||r.status==='ocr')){miss++;continue}
    let d=await load(r)
    if(!individual){if(scope===2||match(r.title+' '+d.pages.map(p=>p.text).join('')))results.push({r});continue}
    let bs=parts(r,d);if(!bs.length){miss++;continue}
    function named(b,n,exact){return !!b.name&&(exact?n===b.name:b.name.includes(n))}
    const inferred=b=>{
     if(!b.member)return false
     const a=people.filter(([k,n,v,,,ids])=>k==='m'&&v&&ids.includes(r.id)&&(b.name?n.startsWith(b.name):norm(v)===norm(b.role)))
     return a.length===1&&ma===a[0][1]
    }
    const m=b=>b.member&&(named(b,ma,mem.value)||inferred(b))
    if(ma&&of&&!bs.some(m))continue
    for(let [idx,b] of bs.entries()){
     if(ma&&!of&&!m(b))continue
     let {role,body}=b,guess=ma&&!of&&!named(b,ma,mem.value)
     if(of){
      if(b.member)continue
      if(!named(b,of,exec.value)){
       const matches=people.filter(([k,n,v,,,ids])=>k==='o'&&role===v&&ids.includes(r.id)&&n.startsWith(b.name))
       if(matches.length!==1||matches[0][1]!==of)continue
       guess=true
      }
     }
     if(detail&&exact.value&&role!==exact.value)continue
     if(detail&&section.value&&!units(role).includes(section.value))continue
     if(group&&!norm(role).includes(group))continue
     if(job&&!(job==='首長'?rank(role)===0:job==='副首長'?rank(role)===1:job==='部長・課長'?/(部長|課長)(兼|$)/.test(role):role.split('兼').some(x=>x.endsWith(job))))continue
     if(type==='議長'&&!/議長/.test(role)||type==='議員'&&!b.member||type==='理事者'&&(b.member||!role||/議会事務局|書記/.test(role))||type==='答弁候補'&&(b.member||!role||!/答え|答弁|回答|お尋ね|ご質問|御質問/.test(body))||type==='質問候補'&&(!b.member||!/伺|質問|ですか|ますか/.test(body)))continue
     if(detail&&mention.value&&!norm(body).includes(norm(mention.value)))continue
     if(scope!==2&&!match(body))continue
     results.push({r,b,bs,idx,guess})
    }
   }catch{failed++}
  }
  if(token!==ticket)return
  status.textContent=results.length+(individual?'発言':'会議')+' ｜ '+new Set(results.map(x=>x.r.id)).size+'資料'+(miss?' ｜ 発言未判定 '+miss:'')+(noDate?' ｜ 開催日不明 '+noDate:'')+(failed?' ｜ 読込失敗 '+failed:'')+(individual?' ｜ 発言単位で検索（話者は自動抽出）':'')
  if(of){
   const seen=new Map()
   for(let {b,r} of results){let k=b.role+' '+b.name;if(!seen.has(k))seen.set(k,new Set());seen.get(k).add(r.year)}
   if(seen.size)add(list,'p','検索結果の役職別掲載年　'+[...seen].map(([k,set])=>k+'：'+[...set].sort().join('・')).join(' ／ '))
  }
  if(!results.length)return
  let start=0
  let selected=new Set()
  const speakers=[...new Set(results.filter(x=>x.b).map(x=>x.b.name||x.b.role))]
  function paint(){
   list.replaceChildren()
   let nav=add(list,'div');nav.className='no-print'
   if(individual){
    let chart=add(list,'details');add(chart,'summary','該当発言の集計・発言者一覧')
    let years=new Map()
    for(let {r,b} of results){
     if(!years.has(r.year))years.set(r.year,[0,0])
     const a=years.get(r.year);a[0]++;a[1]+=trim(b.body).length
    }
    for(let [y,a] of [...years].sort()){let p=add(chart,'p',y+'年　'+a[0]+'発言 ／ '+a[1]+'字　');let m=add(p,'meter');m.max=Math.max(...[...years.values()].map(x=>x[0]));m.value=a[0]}
    add(chart,'p','収録範囲内の抽出結果。議事進行を含む場合があります。 '+speakers.join('、'))
    button(nav,'選択した発言のCSV',()=>{if(!selected.size){report.textContent='発言を選択してください。';return}download([['会議','役職','氏名','本文','出典'],...[...selected].map(x=>[x.r.title,x.b.role,x.b.name,x.b.body,x.r.url])])})
    button(nav,'抜粋を表示・非表示',()=>{list.querySelectorAll('.find-hit>p').forEach(e=>e.hidden=!e.hidden)})
   }
   if(start)button(nav,'前の30件',()=>{start-=30;paint()})
   add(nav,'span',(start+1)+'～'+Math.min(results.length,start+30)+'件')
   if(start+30<results.length)button(nav,'次の30件',()=>{start+=30;paint()})
   for(let item of results.slice(start,start+30)){
    const {r,b,bs,idx,guess}=item
    let card=add(list,'article');card.className='find-hit archive-record'
    let u=new URL(url(r),location.href)
    if(b){u.searchParams.set('speech',b.pos);u.searchParams.set('mode','standard')}
    link(add(card,'h3'),r.title,u.href)
    link(card,'公式原本 ↗',r.url)
    if(!b)continue
    add(card,'h4',b.role+'　'+(b.name||'氏名未記載')+(guess?'（同一資料の役職照合候補・本人未確定）':''))
    let label=add(card,'label',' 選択 '),check=add(label,'input');check.type='checkbox';check.checked=selected.has(item);check.onchange=()=>check.checked?selected.add(item):selected.delete(item)
    button(card,'発言URL',()=>{prompt('リンクをコピー',u.href)})
    let p=add(card,'p'),full=false
    function show(){
     let i=words.length?b.body.indexOf(input.value.trim().split(/\s+/)[0]):-1,j=full?0:Math.max(i-80,0),body=full?b.body:b.body.slice(j,j+310)
     p.replaceChildren();if(j)p.append('…')
     let terms=input.value.split(/\s+/).filter(Boolean).slice(0,12)
     if(!terms.length)p.append(body)
     else{let k=0;while(k<body.length){let match=terms.map(w=>[body.indexOf(w,k),w]).filter(a=>a[0]>=0).sort((a,b)=>a[0]-b[0])[0];if(!match){p.append(body.slice(k));break}p.append(body.slice(k,match[0]));add(p,'mark',match[1]);k=match[0]+match[1].length}}
     if(j+body.length<b.body.length)p.append('…')
    }
    show();button(card,'全文・抜粋',()=>{full=!full;show()})
    let around=add(card,'div');around.hidden=true
    button(card,'前後の発言',()=>{around.hidden=!around.hidden;if(!around.childNodes.length)for(let i=Math.max(0,idx-5);i<=Math.min(bs.length-1,idx+5);i++){let line=add(around,'p',(i===idx?'【該当発言】':i<idx?'前　':'後　')+bs[i].role+' '+bs[i].name+'　'+bs[i].body);if(i===idx)line.style.background='#fff4c7'}})
    button(card,'発言集へ',()=>{let note=prompt('個人メモ（空欄可）','');if(note!==null&&save('notes',[[r.title,b.role,b.name,b.body,r.url,note],...read('notes')])){redraw();basket.open=true}})
    button(card,'発言を印刷',()=>{let win=window.open('','_blank');if(win){win.document.title=r.title;let el=win.document.body;el.style.whiteSpace='pre-wrap';el.textContent=[r.title,b.role,b.name,b.body,r.url].join('\n');win.print()}})
   }
  }
  paint()
 }
 const clear=form.querySelector('button[type=button]')
 if(clear)clear.onclick=()=>{for(let f of config){if(f.disabled)continue;if(f.tagName==='SELECT')f.selectedIndex=0;else f.value=''}for(let o of mem.options)o.hidden=false;historyView();run()}
 form.onsubmit=e=>{e.preventDefault();run()}
 year.onchange=kind.onchange=run
 if(local){let timer;input.oninput=()=>{clearTimeout(timer);timer=setTimeout(run,280)};form.addEventListener("submit",()=>clearTimeout(timer))}
 return run
}
