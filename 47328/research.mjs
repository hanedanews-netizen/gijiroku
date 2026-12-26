import {fold,describe,restore as decodeMeeting,hydrate,fetchMetadata,topics,signature} from '../assets/meeting-index.mjs'
export {fold}
import {word as makeWord} from './word.mjs'
import outcomes from './decisions.mjs'
import readings from './readings.mjs'
import registry from '../assets/council-registry.mjs'
import {manifestFor,documentFor} from '../assets/council-source.mjs'
const uniq=a=>[...new Set(a.filter(Boolean))]
export function parse(s){
 let tokens=s.match(/"[^"]*"|[()]|[^\s()"]+/g)||[],i=0
 if(s.replace(/"[^"]*"/g,'').includes('"')||tokens.length>100)throw Error('引用符または式の長さを確認してください')
 let peek=()=>tokens[i]?.toUpperCase()
 function term(){
  if(peek()==='NOT'){i++;let f=term();return h=>!f(h)}
  if(peek()==='('){i++;let f=or();if(tokens[i++]!==')')throw Error('閉じ括弧が必要です');return f}
  if(!peek()||[')','AND','OR','""'].includes(peek()))throw Error('検索語を確認してください')
  let w=tokens[i++].replaceAll('"','');return h=>h(w)
 }
 function and(){let a=[term()];while(peek()&&![')','OR'].includes(peek())){if(peek()==='AND')i++;a.push(term())}return h=>a.every(f=>f(h))}
 function or(){let a=[and()];while(peek()==='OR'){i++;a.push(and())}return h=>a.some(f=>f(h))}
 if(!tokens.length)return ()=>true
 let f=or();if(i!==tokens.length)throw Error('括弧の対応を確認してください');return f
}
const grams=s=>new Set(Array.from({length:Math.max(0,s.length-2)},(_,i)=>s.slice(i,i+3)))
const money=/[０-９\d][０-９\d,，.．]*(?:兆|億|万|千|百|十|[０-９\d,，.．])*円/g
export async function mount({lab,rows,load,url,parts,ledger,add,button,link,field,trim,units,download,style}){
 style.textContent+='#research{background:white;padding:12px;margin:10px 0;border-radius:10px;overflow-wrap:anywhere}#research summary{cursor:pointer;color:#114765;font-weight:700;padding:9px 0}#research details{border-top:1px solid #dbe7eb;padding:6px 0}#research article{border-left:4px solid #24786f;padding:12px;margin:12px 0;background:#f3f8fa}#research a{color:#005486;text-decoration:underline;margin-right:10px}#research pre{white-space:pre-wrap;font:inherit}#research mark{background:#ffdf80;color:#15283a}#research select[multiple]{height:9em}#research meter{width:42%}#research :focus-visible{outline:3px solid #c95900}#research button.go{background:#075951!important;color:white!important}'
 const box=(p,t)=>{let b=add(p,'details');add(b,'summary',t);return b}
 const grid=p=>{let x=add(p,'div');x.className='fields';return x}
 const msg=add(lab,'p','発言索引を読み込み中…');msg.role='status'
 const code=rows[0]?.code||'47328',days=Object.fromEntries(Object.entries(ledger.days).map(([day,id])=>[id,day]))
 let meta=await fetchMetadata(code).catch(()=>null),docs=[],bad=[],rebuilt=0
 async function readDoc(r){
  let d=await load(r)
  if(d.continuous==null)d={...d,continuous:d.pages.map(p=>p.text).join('\n\n')}
  return d
 }
 for(let r of rows){
  try{
   let record=r.speechIndex||meta?.records?.[r.id]
   if(record?.sig===signature(r)){docs.push(decodeMeeting(r,record,days));continue}
   msg.textContent='索引と異なる資料を本文から照合中 '+(++rebuilt)+'件'
   let d=await readDoc(r),doc=decodeMeeting(r,describe(r,d,topics.map(fold)),days)
   hydrate(doc,d);docs.push(doc)
  }catch{bad.push(r.title)}
 }
 const all=docs.flatMap(d=>d.items)
 const waiting=new Map()
 async function ensure(group){
  await Promise.all([...new Set(group)].filter(d=>!d.ready).map(doc=>{
   if(!waiting.has(doc))waiting.set(doc,readDoc(doc.r).then(d=>hydrate(doc,d)).finally(()=>waiting.delete(doc)))
   return waiting.get(doc)
  }))
 }
 let generation=0,rendering=0
 const err=add(lab,'p');err.role='alert'
 async function need(group){
  try{await ensure(group);err.textContent='';return true}
  catch{err.textContent='本文を照合できません。再読み込みしてください。';return false}
 }
 const preview=x=>x.text?.slice(0,36)||x.chapter
 const families=uniq(docs.filter(d=>!d.toc).map(d=>d.family))
 const committeeList=uniq(docs.map(d=>d.committee)).sort()
 const main=all.filter(x=>!x.doc.toc),names=uniq(main.map(x=>x.name)).sort()
 const dates=uniq(docs.map(d=>d.r.year)).sort().reverse(),missing=Object.keys(days).filter(id=>rows.some(r=>r.id===id)&&!docs.some(d=>d.r.id===id&&d.items.length))
 msg.textContent=dates.slice().reverse().join('・')+'年 ｜ 本会議 '+docs.filter(d=>!d.toc&&d.family==='plenary').length+'資料・委員会 '+docs.filter(d=>!d.toc&&d.family==='committee').length+'資料・'+main.length+'発言 ／ 目次・前付 '+docs.filter(d=>d.toc).length+'資料'+(bad.length?' ／ 読込失敗 '+bad.length+'件':'')+(rebuilt?' ／ 本文から再照合 '+rebuilt+'件':' ／ 索引使用')
 let coverage=box(lab,'収録状況・会議目次')
 add(coverage,'p','本会議・目次の収録開始 '+Math.min(...dates)+'年。'+(committeeList.length?'委員会 '+committeeList.join('・')+'。':'委員会単独の会議録は未収録。')+'付録・例規・事業評価・録画は未収録。日付は開催日。公開日は未確認。出席台帳との不足 '+missing.length+'件、読込失敗 '+bad.length+'件 '+bad.join('、')+'。未掲載会議の有無は別途確認が必要です。')
 const source=(x,p=x.pg)=>x.doc.r.url.split('#')[0]+(p?'#page='+p.number:'')
 function dest(x){let u=new URL(url(x.doc.r),location.href);if(!x.doc.toc)u.searchParams.set('speech',x.pos);u.searchParams.set('rev',x.doc.r.sha256);return u.href}
 for(let d of [...docs].sort((a,b)=>b.date.localeCompare(a.date))){
  let p=add(coverage,'p');link(p,d.r.title,url(d.r));let toc=docs.find(t=>t.toc&&t.r.sha256===d.r.sha256)
  if(toc&&!d.toc)link(p,'目次',toc.r.url)
 }
 const read=(k,f=[])=>{try{return JSON.parse(localStorage.getItem('nakalab:'+k)??'null')??f}catch{return f}}
 const put=(k,v)=>{try{localStorage.setItem('nakalab:'+k,JSON.stringify(v));return true}catch{alert('端末に保存できません');return false}}
 const decisions=box(lab,'議決結果と発言を照合（2025年）')
 link(decisions,'中城村議会「会議の結果」','https://www.vill.nakagusuku.okinawa.jp/gikai/kekka/')
 add(decisions,'p','同じ回次で同じ番号を含む発言を候補表示。過年度への言及もあるため、件名は原本で確認してください。資料配布は採択に含めません。')
 const items=[]
 for(let [session,href,records,hash] of outcomes){
  let [yr,num]=session.split('-'),sessionTitle='令和'+yr+'年第'+num+'回',subset=main.filter(x=>x.doc.r.title.startsWith(sessionTitle))
  if(!subset.length)continue
  let block=box(decisions,sessionTitle+'　'+records.length+'件')
  link(block,'公式結果PDF',href)
  for(let [numId,day,status,pg] of records){
   let match=subset.filter(x=>x.doc.family==='plenary'&&(x.doc.ready?x.f.includes(fold(numId)):x.doc.postings.get(fold(numId))?.has(x.idx))),addr=href+'#page='+pg
   let line=add(block,'p');link(line,numId+'　'+day+'　'+status,addr)
   if(match.length)button(line,'関連発言 '+match.length+'件',()=>{hits=match.slice().sort((a,b)=>a.doc.date.localeCompare(b.doc.date));label=sessionTitle+' '+numId;at=0;lastState=null;show();result.scrollIntoView()})
   else line.append('番号一致なし')
   if(numId.includes('陳情')&&status==='採択'){
    let k='action:'+hash+numId,when=day.match(/(\d+)月(\d+)日/),date='2025-'+when[1].padStart(2,'0')+'-'+when[2].padStart(2,'0')
    let follow=box(block,numId+' 採択後の措置を記録（端末内）')
    let action=field(follow,'措置日',null,'date'),evidence=field(follow,'根拠となる公式資料URL'),summary=field(follow,'措置内容'),notice=add(follow,'p')
    function draw(){let v=read(k);[action.value,evidence.value,summary.value]=v.length?v:['','',''];notice.textContent=v.length?'利用者の記録　'+v[0]+' '+v[2]:'措置未確認'}
    draw()
    button(follow,'記録',()=>{if(action.value<=date||!/^https:\/\/www\.vill\.nakagusuku\.okinawa\.jp\//.test(evidence.value)||!summary.value.trim()){notice.textContent='採択後の日付、村公式URL、内容が必要です';return}
     put(k,[action.value,evidence.value,summary.value]);draw()})
    button(follow,'削除',()=>{put(k,[]);draw()})
   }
   for(let x of match)(x.bills??=[]).push([numId,status,addr])
  }
 }
 const versions=box(lab,'原本の版・ページ・発言の差分')
 add(versions,'p','公開本文の比較用に、この端末に基準版を保存します。公式の訂正日が不明なときは検出日と区別します。話者順が変わった箇所は目視確認してください。')
 let report=add(versions,'div')
 const localDB=async(mode,work)=>new Promise((resolve,reject)=>{
  let req=indexedDB.open('nakagusuku-review-v1',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('snapshots')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{let db=req.result,t=db.transaction('snapshots',mode),v=work(t.objectStore('snapshots'))
   t.oncomplete=()=>{db.close();resolve(v?.result)}
   t.onabort=()=>{db.close();reject(t.error)}
  }
 })
 button(versions,'現在版を保存・前回と比較',async ev=>{
  report.replaceChildren();ev.target.disabled=true
  try{
   if(!await need(docs))return
   let count=0,changed=0,now=new Date().toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo'})
   for(let d of docs){
    let k=[code,d.r.year,d.family,d.committeeKey,d.r.title].join('|'),prev=await localDB('readonly',s=>s.get(k))
    if(prev?.sha===d.r.sha256)continue
    let current={sha:d.r.sha256,date:now,pages:d.pp.map(p=>[p.number,p.text]),speech:d.items.map(x=>[x.role+x.name,x.body])}
    if(prev){
     changed++
     let delta=[]
     for(let type of ['pages','speech']){
      let old=prev[type],fresh=current[type]
      for(let i=0;i<Math.max(old.length,fresh.length);i++){
       let a=old[i],b=fresh[i]
       if(a?.[1]!==b?.[1]||a?.[0]!==b?.[0])delta.push([(type==='pages'?'ページ':'発言')+' '+(i+1),a,b])
      }
     }
     let id=k+'|'+prev.sha+'|'+current.sha
     await localDB('readwrite',s=>s.put({k,old:prev.sha,sha:current.sha,now,delta},'diff|'+id))
    }
    await localDB('readwrite',s=>{s.put(current,'version|'+k+'|'+current.sha);s.put(current,k)})
    count++
   }
   add(report,'p','初回保存 '+(count-changed)+'件 ／ 版変更 '+changed+'件 ／ 同じ版 '+(docs.length-count)+'件')
  }catch{add(report,'p','端末への保存に失敗しました。空き容量とブラウザの設定を確認してください。')}finally{ev.target.disabled=false}
 })
 button(versions,'差分履歴',async()=>{
  report.replaceChildren()
  try{let logs=await localDB('readonly',s=>s.getAll(IDBKeyRange.bound('diff|','diff|\uffff')))
   add(report,'p','変更履歴 '+logs.length+'件')
   for(let rec of logs){let card=box(report,rec.k+' 検出 '+rec.now)
    add(card,'p',rec.old+' → '+rec.sha)
    for(let [title,before,after] of rec.delta){let p=box(card,title);add(p,'p','旧　'+(before?.join(' ')||'なし'));add(p,'p','新　'+(after?.join(' ')||'なし'))}
   }
  }catch{add(report,'p','比較履歴を取得できません')}
 })
 button(versions,'比較データをすべて消去',async()=>{if(confirm('この端末の比較版と変更履歴をすべて消去しますか？')){await localDB('readwrite',s=>s.clear());report.textContent='消去しました'}})
 const quick=add(lab,'div'),form=grid(lab),q=field(form,'言葉・条件式'),type=field(form,'照合方法',['表記を統一','原文どおり','あいまい（1文字置換）']),docType=field(form,'資料',['会議本文','目次・前付','両方']),order=field(form,'順序',['古い順','新しい順','関連順'])
 q.placeholder='例　(保育 OR 子育て) AND 予算 NOT 補正'
 let extra=box(lab,'人・会議・期間を組み合わせる'),g=grid(extra)
 const multi=(label,a)=>{let e=field(g,label,uniq(a).sort());e.multiple=true;e.selectedIndex=-1;return e}
 const family=field(g,'会議の種類',['本会議・委員会など全て','本会議','委員会','分類未確認','全員協議会'])
 const committee=multi('委員会名（複数選択可）',committeeList)
 committee.parentElement.hidden=!committeeList.length
 if(!committeeList.length)family.options[2].disabled=true
 if(!docs.some(d=>d.family==='conference'))family.options[4].disabled=true
 const members=multi('議員（複数選択可）',main.filter(x=>x.member).map(x=>x.name)),officials=multi('理事者（複数選択可）',[...ledger.records.map(x=>x.name),...main.filter(x=>x.doc.r.added&&!x.member&&x.role).map(x=>x.name)]),sections=multi('部署（兼務を含む）',[...ledger.records.flatMap(x=>units(x.role)),...main.filter(x=>x.doc.r.added&&!x.member&&x.role).flatMap(x=>units(x.role))]),roles=multi('当時の役職',main.map(x=>x.role))
 let meeting=field(g,'会議名'),kind=field(g,'会議区分',['',...uniq(rows.map(r=>r.kind))]),start=field(g,'開始日',null,'date'),end=field(g,'終了日',null,'date'),cls=field(g,'区分',['','議事進行','質問候補','答弁候補','その他','判定不明']),person=field(g,'対象人物',['',...names]),how=field(g,'人物との関係',['本人','指名候補','他者の言及','出席記録のみ（理事者）']),a=field(g,'発言者 A',['',...names]),aw=field(g,'A の語句'),b=field(g,'発言者 B',['',...names]),bw=field(g,'B の語句')
 for(let o of members.options)if(readings[o.value])o.label='〇 '+o.value+'（'+readings[o.value]+'）'
 link(extra,'〇は2026年9月28日の村公式名簿と氏名一致。無印は未確認を含む','https://www.vill.nakagusuku.okinawa.jp/gikai/giin/')
 add(extra,'p','複数選択は Ctrl または ⌘。議員・理事者の選択は和集合。A・B は同じ会議日にそれぞれが指定語を発言した場合に限ります。会派は未確認。質問・答弁・指名は文言から推定しています。')
 const dict=field(extra,'同義語（例　子供=子ども=こども、複数組は区切りに ; ）'),syn=add(extra,'div')
 dict.value=read('dict','子供=子ども=こども;障害=障がい;保育園=保育所;ごみ=ゴミ')
 let aliases=[]
 function vocab(){syn.replaceChildren();aliases=[]
 for(let group of dict.value.split(';')){let vs=uniq(group.split('=').map(fold));for(let v of vs)if(vs.some(z=>z!==v&&fold(q.value).includes(z))){let l=add(syn,'span'),c=add(l,'input');c.type='checkbox';c.setAttribute('aria-label',v);l.append(v+' ');aliases.push([vs,v,c])}}}
 q.oninput=dict.oninput=vocab
 button(extra,'辞書を保存',()=>put('dict',dict.value))
 let actions=add(lab,'div'),memory=box(lab,'保存条件・新着確認・履歴（この端末）'),cross=box(lab,'ほかの議会も検索'),result=add(lab,'div'),out=add(lab,'div')
 let controls=[q,type,docType,order,members,officials,sections,roles,meeting,kind,start,end,cls,person,how,a,aw,b,bw,dict,family,committee]
 let selected=e=>Array.from(e.selectedOptions,o=>o.value)
 let state=()=>[controls.map(e=>e.multiple?selected(e):e.value),aliases.map(x=>x[2].checked)]
 function restore([values,flags]){controls.forEach((e,i)=>{if(e.multiple)for(let o of e.options)o.selected=(values[i]||[]).includes(o.value);else e.value=values[i]??e.options?.[0]?.value??""});vocab();aliases.forEach((x,i)=>x[2].checked=!!flags[i])}
 let blank=state(),hits=[],at=0,marks=new Set(),label='',picked=new Set(),lastState
 for(let [t,e] of [['言葉',q],['人',members],['会議',meeting],['期間',start]])button(quick,t,()=>{if(e!==q)extra.open=true;e.focus()})
 let themes=add(lab,'div');quick.after(themes)
 for(let t of ['子育て','学校給食','防災','上下水道','公共交通','ふるさと納税'])button(themes,t,()=>{restore(blank);q.value=t;vocab();run()})
 button(actions,'調査を開始',()=>run()).className='go'
 button(actions,'直近年',()=>{start.value=dates[0]+'-01-01';run()})
 button(actions,'前年も含める',()=>{start.value=Math.max(Math.min(...dates),Number((start.value||dates[0]+'').slice(0,4))-1)+'-01-01';run()})
 button(actions,'条件を解除',()=>{restore(blank);run()})
 q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();run()}}
 function track(k,value){if(!read('pause',false))put(k,[value,...read(k).filter(z=>z[0]!==value[0])].slice(0,20))}
 async function run(save=true){
  let token=++generation;rendering++
  out.replaceChildren();result.replaceChildren();hits=[];at=0;lastState=null
  try{
   if(start.value&&end.value&&start.value>end.value)throw Error('開始日と終了日が逆です')
   if((aw.value&&!a.value)||(bw.value&&!b.value))throw Error('語句に対応する発言者を選んでください')
   let test=parse(q.value),who=[...selected(members),...selected(officials)],jobs=selected(roles),depts=selected(sections),method=type.selectedIndex
   let pair=(d,e,w)=>!e.value||d.items.some(x=>x.name===e.value&&(!w.value||x.f.includes(fold(w.value))))
   const committees=selected(committee)
   let eligible=docs.filter(d=>(!family.selectedIndex||d.family===['','plenary','committee','unknown','conference'][family.selectedIndex])&&(!committees.length||committees.includes(d.committee))&&(docType.selectedIndex===2||d.toc===!!docType.selectedIndex)&&(!kind.value||d.r.kind===kind.value)&&fold(d.r.title).includes(fold(meeting.value))&&(!start.value||d.date>=start.value)&&(!end.value||d.date<=end.value))
   let term=fold(q.value.trim()),fast=!aw.value&&!bw.value&&!(person.value&&how.selectedIndex>0)&&(!q.value.trim()||(!method&&!aliases.some(x=>x[2].checked)&&topics.map(fold).includes(term)&&!/[\s"()]/.test(q.value.trim())))
   if(!fast){
    let expected=JSON.stringify(state())
    result.textContent='条件に該当する本文を照合中…'
    if(!await need(eligible)||token!==generation||expected!==JSON.stringify(state())){if(token===generation)result.textContent='もう一度検索してください';return}
   }
   eligible=eligible.filter(d=>pair(d,a,aw)&&pair(d,b,bw))
   if(person.value&&how.selectedIndex===3){
    for(let d of eligible)for(let r of ledger.records)if(r.name===person.value&&r.dates.some(([date,n])=>date===d.date&&!n))link(add(out,'p'),d.date+' '+r.name+' '+r.role+' 発言記録なし',d.r.url)
    result.textContent=out.children.length+'件 ｜ 出席のみの照合では発言条件は適用しません';return
   }
   for(let d of eligible)for(let x of d.items){
    if(who.length&&!who.includes(x.name)||jobs.length&&!jobs.includes(x.role)||depts.length&&!units(x.role).some(y=>depts.includes(y))||cls.value&&x.cls!==cls.value)continue
    if(fast){
     if(person.value&&x.name!==person.value)continue
     x.score=term?d.postings.get(term)?.get(x.idx):0
     if(term&&!x.score)continue
     x.matches=term?[term]:[];x.verbatim=false;hits.push(x);continue
    }
    if(person.value){let call=x.text.includes(person.value)&&/指名|許し|許可|お願いします/.test(x.text)
     if(![x.name===person.value,call&&x.name!==person.value,!call&&x.name!==person.value&&x.text.includes(person.value)][how.selectedIndex])continue}
    let found=[],body=method===1?x.body:x.f
    let ok=test(word=>{
     let w=method===1?word:fold(word)
     if(!w)return false
     let v=[w,...(method===1?[]:aliases.filter(([vs,z,c])=>c.checked&&vs.includes(w)).map(z=>z[1]))].find(z=>body.includes(z))
     if(!v&&method===2&&w.length>=3){
      for(let i=0;i<=body.length-w.length;i++){let diff=0;for(let j=0;j<w.length;j++)if(body[i+j]!==w[j]&&++diff>1)break
       if(diff===1){v=body.slice(i,i+w.length);break}}
     }
     if(v)found.push(v);return !!v
    })
    if(ok){x.verbatim=method===1;x.matches=uniq(found);x.score=x.matches.reduce((s,m)=>s+body.split(m).length-1,0);hits.push(x)}
   }
   hits.sort((x,y)=>(order.selectedIndex===2?y.score-x.score:0)||(order.selectedIndex===1?-1:1)*x.doc.date.localeCompare(y.doc.date)||x.doc.r.id.localeCompare(y.doc.r.id)||x.idx-y.idx)
   lastState=state();label=controls.map(e=>e.multiple?selected(e).join('・'):e===dict?'':e.value).filter(Boolean).join(' / ')
   if(save){prior=null;track('queries',[label,lastState]);history()}
   show()
  }catch(e){result.textContent=e.message}
 }

 const caption=x=>x.doc.date+'　'+x.role+' '+x.name
 function jump(p,x,t=caption(x)){button(p,t,()=>{prior={hits,at,label,lastState};hits=[x];at=0;label='関連発言';lastState=null;show();out.scrollIntoView()})}
 function ref(p,x){link(p,'発言本文',dest(x));link(p,x.pg?'公式PDF p.'+x.pg.number:'公式PDF',source(x))}
 const key=x=>x.doc.r.id+'-'+x.idx
 let prior
 function show(){
  generation++;rendering++
  result.replaceChildren();out.replaceChildren()
  if(prior)button(result,'前の調査結果に戻る',()=>{({hits,at,label,lastState}=prior);prior=null;show()})
  let info=add(result,'p',label+' ｜ '+hits.length+'件・'+new Set(hits.map(x=>x.doc)).size+'資料');info.role='status';info.id='nkCount'
  if(!hits.length)return
  const stats=box(result,'年別の発言量・発言者'),analysis=box(result,'議案・採決、金額、団体、質疑関係を調べる')
  for(let y of dates){
   let h=hits.filter(x=>!x.doc.toc&&x.doc.r.year===y),n=main.filter(x=>x.doc.r.year===y).length,p=add(stats,'p',y+'年　'+h.length+' / '+n+'発言・'+h.reduce((s,x)=>s+x.size,0)+'字　')
   let m=add(p,'meter');m.max=n||1;m.value=h.length
  }
  add(stats,'p','該当者　'+uniq(hits.map(x=>x.name)).join('、'))
  add(stats,'p','該当会議の全発言者　'+uniq([...new Set(hits.map(x=>x.doc))].flatMap(d=>d.items.map(x=>x.name))).join('、'))
  analyse(analysis)
  button(result,'結果一覧を印刷',async()=>{let w=window.open('','_blank'),batch=hits;if(!w)return;if(!await need(batch.map(x=>x.doc))||batch!==hits){w.close();return}printRows(batch.map(x=>[x,x.body.slice(0,150)]),w)})
  button(result,'選択を発言集へ',()=>{let ids=uniq([...read('collection'),...[...picked].map(x=>x.id)]);put('collection',ids);picked.clear();history();memory.open=true;paint();memory.scrollIntoView()})
  function move(i){if(i>=0&&i<hits.length){at=i;paint();out.scrollIntoView()}}
  for(let delta of [-1,1]){
   let t=delta<0?'前':'次'
   for(let [name,get] of [['発言',x=>x],['日程',x=>x.doc.r.id+x.chapter],['会議',x=>x.doc]])button(result,t+'の'+name,()=>{let i=at+delta;while(hits[i]&&get(hits[i])===get(hits[at]))i+=delta;move(i)})
  }
  async function paint(){
   let token=++rendering
   out.replaceChildren()
   const x=hits[at],d=x.doc
   if(!d.ready){
    out.textContent='該当発言を開いています…'
    if(!await need([d])||token!==rendering){if(token===rendering)out.textContent='本文取得失敗';return}
    out.replaceChildren()
   }
   let nav=add(out,'div')
   if(at)button(nav,'← 戻る',()=>move(at-1))
   add(nav,'strong',' '+(at+1)+' / '+hits.length+' ')
   if(at+1<hits.length)button(nav,'次へ →',()=>move(at+1))
   let page=box(out,'一覧から選択（30件ずつ）'),base=Math.floor(at/30)*30
   if(base)button(page,'前の30件',()=>{move(base-30);out.querySelector('details').open=true})
   if(base+30<hits.length)button(page,'次の30件',()=>{move(base+30);out.querySelector('details').open=true})
   function check(p,y){let e=add(p,'input');e.type='checkbox';e.checked=picked.has(y);e.setAttribute('aria-label',caption(y)+'を選択');e.onchange=()=>{if(e.checked)picked.add(y);else picked.delete(y);for(let c of out.querySelectorAll('input[type=checkbox]'))if(c.item===y)c.checked=e.checked};e.item=y}
   for(let [i,y] of hits.slice(base,base+30).entries()){let row=add(page,'div');check(row,y);button(row,caption(y)+' '+preview(y),()=>move(base+i))}
   let card=add(out,'article')
   add(card,'h3',d.r.title);check(card,x);add(card,'strong',caption(x)+'　'+x.cls);add(card,'p',x.chapter)
   ref(card,x)
   for(let [num,status,addr] of x.bills||[])link(add(card,'p'),'同回次・同番号の結果候補　'+num+' '+status,addr)
   let fixedLink=link(card,'発言の固定リンク',new URL('#research/'+x.id,location.href));fixedLink.target='_blank';fixedLink.rel='noopener'
   if(read('views')[0]?.[0]!==x.id){track('views',[x.id,caption(x)]);history()}
   button(card,'この位置を記録',()=>{track('views',[x.id,caption(x)]);history()})
   if(x.matches?.length)add(card,'p','一致表記　'+x.matches.join('・')+'（現在の照合方法で判定）')
   let tools=add(card,'div'),body=add(card,'div'),pos=-1
   function draw(group){
    body.replaceChildren();pos=-1
    for(let y of group){
     let p=add(body,'p')
     if(group.length>1&&y===x){p.style.cssText='background:#fff4c7;color:#15283a;padding:12px;border-left:5px solid #915000';add(p,'strong','【該当発言】　')}
     add(p,'strong',y.role+' '+y.name+'　')
     if(y!==x||!x.matches?.length){p.append(y.body);continue}
     let s=y.verbatim?y.body:y.f
     let indexes=[],ix=0
     if(s!==y.body)for(let m of y.body.matchAll(/取[り]?扱[い]?|申[し]?込[み]?|空き家|[〇一二三四五六七八九十百千]+(?=[年度月日回人件号万円])|[\s\S]/gu)){
      let l=/^[〇一二三四五六七八九十百千]+$/.test(m[0])?fold(m[0]+'年').length-1:fold(m[0]).length
      while(l--)indexes.push([m.index,m.index+m[0].length])
     }
     let cursor=0
     while(cursor<s.length){
      let hit=x.matches.map(w=>[s.indexOf(w,cursor),w]).filter(t=>t[0]>=0).sort((a,b)=>a[0]-b[0])[0];if(!hit)break
      let [k,w]=hit;cursor=k+w.length
      let left=indexes[k]?.[0]??k,right=indexes[cursor-1]?.[1]??cursor
      if(left<ix)continue
      p.append(y.body.slice(ix,left));let mark=add(p,'mark',y.body.slice(left,right));ix=right
      let offset=(y.bodyStart??y.pos)+left
      let page=d.pp.findLast(z=>z.start>=0&&z.start<=offset)
      if(page){mark.dataset.page=page.number;mark.title='PDF '+page.number+'頁'}
     }
     p.append(y.body.slice(ix))
    }
   }
   draw([x])
   for(let [t,f] of [['1発言',()=>[x]],['前後表示',()=>d.items.slice(Math.max(0,x.idx-5),x.idx+6)],['この人のみ',()=>d.items.filter(y=>y.name===x.name)],['会議全体',()=>d.items]])button(tools,t,()=>{draw(f());for(let btn of tools.querySelectorAll('button[aria-pressed]'))btn.setAttribute('aria-pressed',String(btn.textContent===t))}).setAttribute('aria-pressed',String(t==='1発言'))
   let pdf=add(tools,'span')
   for(let i of [-1,1])button(tools,i<0?'前の一致':'次の一致',()=>{let m=body.querySelectorAll('mark');if(!m.length)return
    if(pos>=0)m[pos].style.outline='';pos=pos<0?(i>0?0:m.length-1):(pos+i+m.length)%m.length;m[pos].style.outline='3px solid #aa5800';m[pos].scrollIntoView({block:'center'});pdf.replaceChildren()
    if(m[pos].dataset.page)link(pdf,'一致 '+(pos+1)+' / '+m.length+'・PDF '+m[pos].dataset.page+'頁',source(x,{number:m[pos].dataset.page}))})
   button(card,'抜粋印刷',()=>printRows([[x,x.body]]))
   if(x.pg){
    const view=add(card,'section');view.hidden=true
    const toggle=button(card,'2ページを表示',()=>{
     view.hidden=!view.hidden;toggle.textContent=view.hidden?'2ページを表示':'ページ表示を閉じる';toggle.setAttribute('aria-expanded',String(!view.hidden))
     if(view.hidden)return
     const current=d.pp.indexOf(x.pg)
     function pages(i){
      view.replaceChildren()
      const pair=d.pp.slice(i,i+2)
      add(view,'h4','印刷プレビュー（A4縦）　'+pair.map(p=>p.number).join('・')+'頁')
      add(view,'p','原本のページ単位で本文を表示します。図表・原本の配置は公式PDFで確認できます。')
      if(i>0)button(view,'前のページへ',()=>pages(i-1))
      if(i+2<d.pp.length)button(view,'次のページへ',()=>pages(i+1))
      let printButton=button(view,'印刷',()=>frame.contentWindow.print())
      printButton.disabled=true
      const frame=add(view,'iframe')
      frame.title='A4縦・印刷プレビュー';frame.style.cssText='border:0;display:block;width:100%;height:400px;max-width:100%;margin:10px auto'
      frame.onload=()=>{
       const w=frame.contentWindow,doc=w.document
       if(!doc.querySelector('main'))return
       const paper=doc.querySelector('main')
       for(let pg of pair){
        let page=add(paper,'section')
        add(page,'header','中城村議会　｜　'+d.r.title)
        let content=add(page,'div',pg.text.replace(/([^。！？：」』】\n])\s*\n(?![　○◎●◆〔【])/g,'$1')||'本文なし')
        let footer=add(page,'footer')
        let ref=link(footer,'公式PDF　'+pg.number+'頁 ↗',source(x,pg));ref.target='_blank';ref.rel='noopener noreferrer'
        add(footer,'span','議事録検索　｜　抽出本文')
        let lo=1,hi=17
        for(let i=0;i<10;i++){
         let mid=(lo+hi)/2;content.style.fontSize=mid+'px'
         if(content.scrollHeight>content.clientHeight||content.scrollWidth>content.clientWidth)hi=mid;else lo=mid
        }
        content.style.fontSize=Math.max(1,lo-.15)+'px'
       }
       function resize(){
        let z=Math.min(1,(doc.documentElement.clientWidth-16)/paper.offsetWidth)
        if(z<=0)return
        paper.style.transform='scale('+z+')'
        frame.style.height=Math.ceil(paper.offsetHeight*z+20)+'px'
       }
       w.addEventListener('resize',resize);resize()
       printButton.disabled=false
      }
      frame.srcdoc='<!doctype html><html lang="ja"><meta charset="utf-8"><title>中城村議会 会議録</title><style>*{box-sizing:border-box}body{margin:0;padding:8px 0;background:#dce3e9;overflow:hidden;font-family:"Yu Mincho","Noto Serif JP",serif}main{width:210mm;transform-origin:top left;margin:0 auto}section{display:grid;grid-template-rows:10mm minmax(0,1fr) 10mm;gap:4mm;background:white;color:#111;width:210mm;height:296.5mm;padding:14mm 16mm;box-shadow:0 2px 6px #24344042}section+section{margin-top:6mm;break-before:page}header,footer{font:14px/1.5 sans-serif;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid #777}footer{border:0;border-top:1px solid #777}a{color:#184970}div{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.35;min-height:0;min-width:0}@page{size:A4 portrait;margin:0}@media screen and (max-width:810px){main{margin-left:8px}}@media print{body{background:white;padding:0;overflow:visible}main{margin:0;transform:none!important}section{box-shadow:none}section+section{margin:0}}</style><main></main></html>'
      view.scrollIntoView({block:'start'})
     }
     const focus=Number(body.querySelectorAll('mark')[pos]?.dataset.page)
     const active=d.pp.findIndex(p=>p.number===focus)
     pages(Math.max(0,Math.min(active<0?current:active,d.pp.length-2)))
    })
    toggle.setAttribute('aria-expanded','false');view.before(toggle)
   }
   let follow=box(card,'付箋・後日回答・履行の追跡'),form=grid(follow)
   let fs=['強調したい語','メモ','担当','期限','回答資料・後続証拠','確認状況'].map((n,i)=>field(form,n,i===5?['未確認','後日回答予定','回答資料確認','履行を確認','要再確認']:null,i===3?'date':'text'))
   let note=read('n'+x.id);fs.forEach((f,i)=>f.value=note[i]??f.value)
   if(note[0]){let p=add(card,'p','付箋　');add(p,'mark',note[0]);p.append(' '+note[1])}
   button(follow,'端末に記録',()=>{if(put('n'+x.id,fs.map(f=>f.value))){put('collection',uniq([...read('collection'),x.id]));history();paint()}})
   button(follow,'付箋を消去',()=>{localStorage.removeItem('nakalab:n'+x.id);paint()})
   let rel=box(card,'引用・事業名変更・答弁の変化を関連付ける')
   const tag='evidence',relations=read(tag)
   let choice=field(rel,'発言集から比較元を選択',[''])
   for(let id of read('collection')){
    let y=all.find(z=>z.id===id)
    if(y&&y.id!==x.id)choice.add(new Option(caption(y)+' '+preview(y),id))
   }
   let why=field(rel,'関係',['引用','事業名変更','履行の根拠','答弁の変化候補','関連資料']),basis=field(rel,'根拠・確認箇所')
   button(rel,'関連付けを保存',()=>{
    if(!choice.value||!basis.value.trim())return alert('発言集の比較元と根拠を指定してください')
    put(tag,[...relations,[choice.value,x.id,why.value,basis.value]]);paint()
   })
   for(let [i,[a,b,t,m]] of relations.entries())if(a===x.id||b===x.id){
    let p=add(rel,'p',(a===x.id?'関連先':'関連元')+'（利用者の記録） '+t+' '+m)
    let y=all.find(z=>z.id===(x.id===a?b:a))
    if(y){jump(p,y);ref(p,y);add(p,'span',y.body?.slice(0,180)||y.chapter)}else p.append('別版・範囲外')
    button(p,'解除',()=>{relations.splice(i,1);put(tag,relations);paint()})
   }
   const chapters=box(card,'日程・章の一覧と見出しの修正')
   for(let y of d.items.filter(y=>y.head||!y.idx||read('heading'+y.id,''))){
    let p=add(chapters,'p');button(p,read('heading'+y.id,y.chapter),()=>draw(d.items.slice(y.idx,d.items.find(z=>z.idx>y.idx&&(z.head||read('heading'+z.id,'')))?.idx)));ref(p,y)
   }
   button(chapters,'この発言から章を追加・修正',()=>{let t=prompt('端末内の見出し。空欄で修正を解除',x.chapter);if(t!==null){if(t)put('heading'+x.id,t);else localStorage.removeItem('nakalab:heading'+x.id);paint()}})
   let cmp=box(card,'過去の類似発言・反復答弁を比較')
   button(cmp,'過去の本文と比較',async()=>{if(!await need(docs.filter(v=>v.date<d.date)))return;
    let plain=y=>y.f.replace(/ありがとうございます。|おはようございます。|お答えいたします。|よろしくお願いします。/g,'')
    let s=plain(x),g=grams(s)
    if(!g.size)return
    let best=[]
    for(let y of main){if(y.doc.date>=d.date)continue
     let z=grams(plain(y));let n=0;for(let w of z)if(g.has(w))n++
     if(n>=4)best.push([2*n/(g.size+z.size),y])}
    add(cmp,'p','共通する3文字の割合（Dice係数）。引用・方針転換と確定したものではありません。候補 '+best.length+'件の上位5件')
    for(let [score,y] of best.sort((a,b)=>b[0]-a[0]).slice(0,5)){
     let p=add(cmp,'p',caption(y)+' '+(100*score).toFixed(1)+'%　');ref(p,y)
     for(let sentence of y.body.split(/(?<=。)/)){if(trim(sentence).length>5&&x.f.includes(fold(sentence)))add(p,'mark',sentence);else p.append(sentence)}
    }
   })
  }
  paint()
 }
 function printRows(entries,w=window.open('','_blank')){
  if(!w)return alert('印刷画面を開けません')
  let p=w.document.body;w.document.title='中城村議会　調査資料';add(p,'h2','中城村議会　'+entries.length+'件');add(p,'p',label)
  for(let [x,t] of entries){let title=add(p,'h3',x.doc.r.title+' '+caption(x));if(x.role.startsWith('PDF ')&&x!==entries[0][0])title.style.breakBefore='page';add(p,'p',t).style.whiteSpace='pre-wrap';add(p,'small',source(x)).style.overflowWrap='anywhere'}
  w.print()
 }
 function analyse(el){
  let menu=field(el,'抽出対象',['議案・動議・採決','請願・陳情・意見書','実施表明・期限候補','後日回答候補','企業・団体の表記','金額','過去発言の引用候補','改称候補','質問 → 答弁候補'])
  let patterns=[/議案第|修正案|動議|採決|可決|否決|原案|起立多数|賛成多数/g,/請願|陳情|意見書|採択/g,/実施します|実施いたします|取り組んでまいります|予定しております|までに/g,/後日|改めて回答|持ち帰/g,/株式会社|有限会社|法人|協議会|組合|協会/g,money,/以前.*?答弁|前回.*?答弁|と発言|と述べ/g,/名称変更|改称|組織改編|名称を変更/g]
  let area=add(el,'div')
  button(el,'候補を一覧にする',async()=>{if(!await need(hits.map(x=>x.doc)))return;
   area.replaceChildren();let list=[]
   for(let x of hits){
    if(menu.selectedIndex===8){
     if(x.cls!=='質問候補')continue
     let replies=[]
     for(let y of x.doc.items.slice(x.idx+1)){if(y.cls==='議事進行')continue;if(y.member||y.head)break;if(y.role&&!/書記|議会事務局/.test(y.role))replies.push(y)}
     list.push([x,replies]);continue
    }
    for(let m of x.text.matchAll(patterns[menu.selectedIndex]))list.push([x,x.text.slice(Math.max(0,m.index-36),m.index+m[0].length+45)+(menu.selectedIndex===5?'　税区分 '+(x.text.slice(Math.max(0,m.index-20),m.index+25).match(/税込|税抜|税別/)?.[0]||'未確認'):'')])
   }
   add(area,'p',list.length+'候補。前後関係は原本でご確認ください。履行・採否・法人の同一性は自動確定しません。')
   let offset=0
   function more(){for(let [x,t] of list.slice(offset,offset+40)){
    let p=add(area,'p');jump(p,x);ref(p,x)
    if(Array.isArray(t)){p.append(' → ');for(let y of t)jump(p,y,y.name+' '+y.role);if(!t.length)p.append('対応不明')}
    else p.append(t)
   }offset+=40;next.hidden=offset>=list.length}
   let next=button(area,'続き',more);more()
  })
 }

 function history(){
  memory.replaceChildren();add(memory,'summary','保存条件・新着確認・調査資料・履歴（この端末）')
  button(memory,'検索条件を保存',()=>{if(!lastState)return alert('まず検索してください');let name=prompt('テーマ名');if(name){put('saved',[[name,lastState,hits.map(x=>x.id)],...read('saved').filter(x=>x[0]!==name)]);history()}})
  for(let [name,v,seen] of read('saved')){
   let p=add(memory,'p',name+'　');button(p,'再検索',()=>{restore(v);run()})
   button(p,'新着を確認',async()=>{restore(v);await run(false);if(!lastState)return;let old=new Set(seen),ids=hits.map(x=>x.id);hits=hits.filter(x=>!old.has(x.id));show();put('saved',read('saved').map(x=>x[0]===name?[name,v,uniq([...seen,...ids])]:x))})
   button(p,'削除',()=>{put('saved',read('saved').filter(x=>x[0]!==name));history()})
  }
  button(memory,read('pause',false)?'履歴を再開':'履歴を停止',()=>{put('pause',!read('pause',false));history()})
  for(let [k,t] of [['queries','検索履歴'],['views','閲覧履歴']]){
   let section=box(memory,t);button(section,'消去',()=>{put(k,[]);history()})
   for(let [name,v] of read(k))if(k==='queries')button(section,name,()=>{restore(v);run()});else{let x=all.find(y=>y.id===name);if(x)jump(section,x);else add(section,'p',v+'（別版・対象期間外）')}
  }
  let ids=read('collection'),data=ids.map(id=>all.find(x=>x.id===id)).filter(Boolean)
  add(memory,'h3','発言集　'+data.length+'件 ／ 別版・対象外 '+(ids.length-data.length)+'件')
  for(let x of data){
   let i=ids.indexOf(x.id),p=add(memory,'p');jump(p,x);p.append(preview(x)+' '+read('n'+x.id).join(' '))
   for(let [t,j] of [['↑',i-1],['↓',i+1]])if(ids[j])button(p,t,()=>{[ids[i],ids[j]]=[ids[j],ids[i]];put('collection',ids);history()})
   button(p,'外す',()=>{put('collection',ids.filter(id=>id!==x.id));history()})
  }
  if(!data.length)return
  if(data.some(x=>!x.doc.ready)){
   const loading=add(memory,'p','発言集の本文を取得中…')
   need(data.map(x=>x.doc)).then(ok=>{if(ok&&loading.isConnected)history()})
   return
  }
  button(memory,'CSV出力',()=>download([['会議','日付','発言者','役職','発言','出典','版','付箋','メモ','担当','期限','証拠','状態'],...data.map(x=>[x.doc.r.title,x.doc.date,x.name,x.role,x.body,source(x),x.doc.r.sha256,...read('n'+x.id)])]))
  for(let short of [true,false])button(memory,short?'重要文の抜粋（Word用）':'全文・メモ（Word用）',()=>{
   let doc=document.implementation.createHTMLDocument('中城村議会　調査資料')
   add(doc.head,'meta').charset='utf-8';add(doc.body,'h1','中城村議会　'+(short?'自動抜粋':'調査資料'))
   let freq=new Map()
   for(let x of data)for(let w of grams(x.f))freq.set(w,(freq.get(w)||0)+1)
   for(let x of data){
    let p=doc.body;add(p,'h2',x.doc.r.title+' '+caption(x))
    let sentences=x.body.split(/(?<=。)/).filter(s=>s.trim()).map(s=>[s,[...grams(fold(s))].reduce((n,w)=>n+(freq.get(w)||0),0)/Math.sqrt(s.length)])
    add(p,'p',short?sentences.sort((a,b)=>b[1]-a[1])[0]?.[0]:x.body)
    add(p,'p','調査メモ　'+read('n'+x.id).join(' ／ '));link(p,'公式原本',source(x));add(p,'p','SHA-256 '+x.doc.r.sha256)
   }
   let a=document.createElement('a');a.href=URL.createObjectURL(makeWord(doc));a.download='nakagusuku-report.docx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
  })
 }
 history()
 let grid2=grid(cross),areas=Object.entries(registry.areas),region=field(grid2,'地域',['',...uniq(areas.map(x=>x[1][0]))]),city=field(grid2,'自治体種別',['','市','町','村','区']),term=field(grid2,'名称・自治体コード'),k=field(grid2,'会議種別',['','定例','臨時','委員会']),word=field(grid2,'全文の語句')
 let targets=add(cross,'div'),chosen=new Set(read('group',['47328']))
 function options(){targets.replaceChildren()
 for(let [id,[pref,n]] of areas)if((!region.value||pref===region.value)&&n.endsWith(city.value)&&(n+id).includes(term.value)){
  let l=add(targets,'span'),c=add(l,'input');c.type='checkbox';c.checked=chosen.has(id);c.onchange=()=>c.checked?chosen.add(id):chosen.delete(id);l.append(pref+n+'　')
 }}
 region.onchange=city.onchange=term.oninput=options;options()
 button(cross,'選択を保存',()=>put('group',[...chosen]))
 button(cross,'選択を解除',()=>{chosen.clear();options()})
 add(cross,'p','選択した議会の本文を順次読み込みます。地域・種別・名称は候補を絞ります。通信量にご注意ください。')
 let live=add(cross,'p'),links=add(cross,'div'),stop=false
 button(cross,'停止',()=>stop=true)
 let go=button(cross,'選択議会を横断検索',async()=>{
  if(!fold(word.value)||!chosen.size){live.textContent='議会と語句を指定してください';return}
  stop=false;go.disabled=true;links.replaceChildren()
  let count=0,failed=0,n=0,w=fold(word.value),mode=k.value
  try{for(let [id,[pref,name]] of areas.filter(x=>chosen.has(x[0]))){
   if(stop)break
   try{
    let base=new URL('../'+id+'/',import.meta.url),storage=storageModes[id],m=await manifestFor(base,id,storage),cache=new Map()
    for(let r of m.records){
     if(stop)break
     if(mode&&!(r.title+(r.kind||'')).includes(mode))continue
     live.textContent=pref+name+' 照合中 '+(++n)+'件'
     try{
      let d
      if(storage==='archive'&&!r.added){
       let path=r.bundle||r.id+'.json.gz'
       if(!cache.has(path)){let res=await fetch(new URL('archive/'+path,base));if(!res.ok)throw Error();cache.set(path,await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).json())}
       let pack=cache.get(path);d=r.bundle?pack.documents.find(x=>x.id===r.id):pack
       if(d.id!==r.id||d.sourceSha!==r.sha256)throw Error()
      }else d=await documentFor(base,m,storage,r)
      if(fold(d.pages.map(p=>p.text).join('')).includes(w)){count++;link(add(links,'p'),pref+name+'　'+r.title,new URL('reader/?id='+r.id,base))}
     }catch{failed++}
    }
   }catch{failed++;add(links,'p',name+' 読込失敗')}
  }}finally{go.disabled=false;live.textContent=(stop?'停止　':'')+count+'資料一致 ／ '+n+'資料を対象・失敗 '+failed+'件'}
 })
 let fixed=location.hash.split('/')[1]
 if(fixed){let x=all.find(y=>y.id===fixed);if(x){hits=[x];label='固定リンク';show();result.scrollIntoView()}else result.textContent='この版の発言を確認できません。改訂前のリンクまたは収録範囲外です。'}
 lab.dataset.ready='yes'
}

const storageModes={"10523": "archive", "28464": "batch", "29441": "batch", "10421": "batch", "20543": "batch", "36401": "batch", "03322": "batch", "27383": "batch", "32202": "archive", "43403": "batch", "29427": "batch", "22302": "batch", "29343": "batch", "11341": "batch", "33346": "batch", "08442": "batch", "08443": "batch", "29386": "batch", "07344": "batch", "26407": "batch", "45382": "batch", "22301": "direct", "43444": "direct", "39387": "batch", "46525": "direct", "18501": "batch", "03483": "direct", "01520": "direct", "29342": "batch", "40205": "archive", "46529": "batch", "46468": "archive", "22344": "batch", "01586": "archive", "12441": "batch", "27321": "batch", "01571": "batch", "45443": "batch", "11362": "batch", "46527": "direct", "20451": "batch", "30421": "batch", "43348": "batch", "12426": "archive", "06365": "batch", "27381": "batch", "47350": "hae", "02445": "batch", "07521": "batch", "02304": "batch", "45361": "direct", "29344": "batch", "12403": "batch", "13308": "batch", "20304": "batch", "47328": "archive", "46490": "direct", "01459": "batch", "35344": "batch", "47327": "batch", "01547": "batch", "21303": "batch", "42321": "direct", "01664": "batch", "43423": "batch", "29362": "direct", "46501": "batch", "22305": "batch", "01432": "archive", "36403": "batch", "22304": "batch", "20350": "batch", "10444": "batch", "04445": "batch", "04444": "batch", "19365": "direct", "01407": "batch", "06324": "batch", "28586": "batch", "27366": "batch"}
