import coverage from '../years/coverage.mjs'
import additional from '../years/summary.mjs'
const publicYears=c=>Object.keys({...coverage[c],...additional[c]?.counts}).sort()
import {initRust} from './rust-search.mjs?v=1';
import {createIndex,selectCandidates,normalizeDemo} from './fulltext-index.mjs?v=rust2';
import {loadCommitteeHistory} from './committee-context.mjs?v=20261226-seat4';
import {readDraft,meetingContext} from './seat-draft.mjs?v=20261226-seat4';
import {loadSeatAssignments} from './seat-context.mjs?v=20261226-seat4';
import {mountReader} from './demo-reader.mjs?v=source3';
import {firstPublicYear,COUNCILS,loadState,clearState,baseURL,councilURL,meetingURL} from './demo-state.mjs?v=flow80';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const a=(text,href,cls)=>{const e=el('a',text,cls);e.href=href;return e;};
const relative=location.pathname.startsWith(baseURL.pathname)?location.pathname.slice(baseURL.pathname.length):'';
const parts=relative.replace(/index\.html$/,'').split('/').filter(Boolean),code=relative==='update-demo/preview.html'?new URLSearchParams(location.search).get('council'):parts[0]||'',main=document.querySelector('main');
const year=new URLSearchParams(location.search).get('year')||(/^202[3-6]$/.test(parts[1]||'')?parts[1]:(code==='47350'&&new URLSearchParams(location.search).get('from')===new URLSearchParams(location.search).get('to')&&/^202[3-5]$/.test(new URLSearchParams(location.search).get('from')||'')?new URLSearchParams(location.search).get('from'):''));
if(relative==='update-demo/preview.html'){
 const title=document.querySelector('#preview-title')
 if(title)title.textContent=(COUNCILS[code]||'議会')+'｜試験掲載'
}
const top=(parts.length<=1||relative==='update-demo/preview.html')&&!year&&!!COUNCILS[code];
const format=n=>Number(n).toLocaleString('ja-JP');
function stylesheet(){if(document.getElementById('hdi-demo-styles'))return;const s=el('link');s.id='hdi-demo-styles';s.rel='stylesheet';s.href=new URL('demo-session.css?v=20261224-reader',import.meta.url).href;document.head.append(s);}
function nav(state){const n=el('nav',null,'hdi-demo-nav');n.id='hdi-demo-years';n.setAttribute('aria-label','掲載年切替・体験用');for(let y of [...publicYears(state.council).map(Number),2026]){const link=a(y+'年'+(y===2026?'（試験追加）':'（令和'+(y-2018)+'年）'),councilURL(state.council,additional[state.council]?.counts[y]?'search/?year='+y:y+'/'),y===2026?'demo-year':'');if(String(y)===year)link.setAttribute('aria-current','page');n.append(link);}return n;}
function banner(state){const b=el('aside',null,'hdi-demo-banner');b.id='hdi-demo-banner';b.append(el('strong','あなた専用の更新デモが有効です'),el('p','2026年に '+state.meetings.length+'件を試験登録済み。公開済みの議事録には影響しません。'));
 const controls=el('div',null,'hdi-demo-actions'),timer=el('span');timer.id='hdi-demo-countdown';timer.setAttribute('aria-live','off');controls.append(a('2026年の会議録を見る',councilURL(state.council,'2026/'),'hdi-demo-primary'),a('会議録を追加・更新する',new URL('update-demo/',baseURL).href),timer);const reset=el('button','デモ終了');reset.type='button';reset.onclick=()=>{clearState();location.replace(councilURL(state.council));};controls.append(reset);b.append(controls);return b;
}
function typeOf(m){return /臨時会/.test(m.title)?'臨時会':/定例会/.test(m.title)?'定例会':/委員会/.test(m.title)?'委員会':'会議録';}
function status(m){return m.registeredMismatch?'誤記入り試験データ・原本不一致':m.practice?'架空の練習データ':m.realTraining&&m.match?'公式抽出原文と一致・試験登録':m.realTraining?'読み込み原文と一致・試験登録':'確認済み試験登録';}
function record(m,state,query=''){const row=el('article',null,'hdi-demo-record'),left=el('div'),href=meetingURL(state.council,m.id),title=el('h3');title.append(a(m.title,href));left.append(el('span',status(m),'hdi-demo-label'+(m.registeredMismatch?' hdi-demo-bad':'')),title,el('p',m.date+' ｜ '+typeOf(m)+' ｜ '+format(m.text.length)+'字'+(query?' ｜ 本文・会議名検索結果':''),'hdi-demo-meta'));row.append(left,a('会議録本文を見る',href,'hdi-demo-button'));return row;}
function topSection(state){const s=el('section',null,'hdi-demo-integrated');s.id='hdi-demo-top-section';s.append(el('h2','2026年（令和8年）の会議録・試験追加'),el('p','このタブで追加した '+state.meetings.length+'件。'),...state.meetings.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(m=>record(m,state)),a('2026年の一覧・全文検索へ',councilURL(state.council,'2026/'),'hdi-demo-button primary'));return s;}
function cleanup(){for(const id of ['hdi-demo-banner','hdi-demo-years','hdi-demo-top-section','hdi-demo-year-tile'])document.getElementById(id)?.remove();document.querySelectorAll('[data-demo-original-text]').forEach(n=>{n.textContent=n.dataset.demoOriginalText;delete n.dataset.demoOriginalText;});document.querySelectorAll('.hdi-demo-original-yearnav').forEach(n=>{n.hidden=false;n.classList.remove('hdi-demo-original-yearnav');});}
function augment(state){if(!main||!state?.meetings.length||code&&code!==state.council)return;stylesheet();if(document.getElementById('hdi-demo-banner'))return;
 const b=banner(state);main.prepend(b);
 if(code===state.council){const existing=main.querySelector('.yearnav');if(existing){existing.hidden=true;existing.classList.add('hdi-demo-original-yearnav');}b.after(nav(state));if(top){const hero=main.querySelector('.hero');const section=topSection(state);(hero||b).after(section);
  const yearsHeading=Array.from(main.querySelectorAll('h2')).find(h=>h.textContent.startsWith('年から探す（'));
  if(yearsHeading){yearsHeading.dataset.demoOriginalText=yearsHeading.textContent;yearsHeading.textContent='年から探す（'+publicYears(code).join('・')+'年＋2026年）';const grid=yearsHeading.parentElement.querySelector('.grid');if(grid){const tile=a('',councilURL(state.council,'2026/'),'tile');tile.id='hdi-demo-year-tile';tile.append(el('span','試験追加','label'),el('strong','2026年'),el('span',state.meetings.length+'件の試験登録　→'));grid.prepend(tile);}}
  if(code==='47350'){const guide=hero?.querySelector('p');if(guide){guide.dataset.demoOriginalText=guide.textContent;guide.textContent='収録期間：2021年〜2026年（公開5年分＋試験追加1年）。必要な期間や会議種別で絞り込めます。';}const count=Array.from(main.querySelectorAll('.kpi')).find(k=>k.querySelector('span')?.textContent==='収録年')?.querySelector('strong');if(count){count.dataset.demoOriginalText=count.textContent;count.textContent='6';}}
 }}
}
const officialHosts={'47350':'www.town.haebaru.lg.jp','47328':'www.vill.nakagusuku.okinawa.jp','40205':'www.city.iizuka.lg.jp','32202':'www.city.hamada.shimane.jp','10523':'www.town.chiyoda.gunma.jp','12426':'www.town.nagara.chiba.jp','46468':'www.town.kagoshima-osaki.lg.jp','01432':'www.town.shintotsukawa.lg.jp','01586':'www.town.mukawa.lg.jp'};
function source(m,state){try{const u=new URL(m.url);if(u.protocol==='https:'&&u.hostname===officialHosts[state.council]){const l=a('公式原本を確認 ↗',u.href);l.target='_blank';l.rel='noopener noreferrer';return l;}}catch{}return null;}
function detail(m,state,body){
 const heading=el('div',null,'hdi-demo-hero');heading.append(a('← 2026年 会議録一覧',councilURL(state.council,'2026/')),el('h1',(m.registeredMismatch?'【誤記入り試験】':m.practice?'【架空練習】':'')+m.title),el('p',m.date+' ｜ '+typeOf(m)+' ｜ '+format(m.text.length)+'文字','hdi-demo-meta'),el('p','試験ページ生成：'+new Date(m.registeredAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+'（日本時間）｜現在のタブ専用','hdi-demo-meta'),el('span',status(m),'hdi-demo-label'+(m.registeredMismatch?' hdi-demo-bad':'')));if(m.layoutSummary)heading.append(el('p',m.layoutSummary,'hdi-demo-meta'));const orig=source(m,state);if(orig){const p=el('p');p.append(orig);heading.append(p);}body.append(heading);
 const controls=el('div',null,'hdi-demo-actions');if(!m.registeredMismatch){const dl=el('button','訂正済みWordをダウンロード');dl.type='button';dl.onclick=async()=>{if(!loadState())return;const [{makeWord},{initTextRust}]=await Promise.all([import('../update-demo/err-tools.mjs?v=20261225-rusttext2'),import('./rust-text.mjs?v=2')]);await initTextRust();if(!loadState())return;const u=URL.createObjectURL(makeWord(m.text));const l=a('',u);l.download=m.title.replace(/[\\/:*?"<>|]/g,'_').slice(0,100)+'_訂正済み本文.docx';document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);};controls.append(dl);}
 const edit=a('議席番号・議員名の試験割当を編集',new URL('update-demo/?council='+state.council+'#seat-editor',baseURL));controls.append(edit);
 Promise.all([loadSeatAssignments(state.council),loadCommitteeHistory(state.council)]).then(([official,committeeHistory])=>{const now=loadState();if(!now||now.deadline!==state.deadline||now.council!==state.council||!body.isConnected)return;mountReader({...m,seatContext:meetingContext(m,state.council,official,readDraft(now),committeeHistory)},body,controls);});
}
function page2026(state){if(!main)return;stylesheet();main.replaceChildren();main.append(banner(state),nav(state));const body=el('section',null,'hdi-demo-section');body.id='hdi-demo-content';main.append(body);const id=new URLSearchParams(location.search).get('meeting'),m=state.meetings.find(m=>m.id===id);if(id&&m){detail(m,state,body);document.title=m.title+'｜'+COUNCILS[code]+'・試験登録';return;}
 body.append(el('h1','2026年（令和8年）の会議録'),el('p',COUNCILS[code]+'｜追加した会議録 '+state.meetings.length+'件・全文検索対応','hdi-demo-meta'));
 const form=el('div',null,'hdi-demo-search'),label=el('label','キーワードで全文検索');label.htmlFor='hdi-demo-q';const q=el('input');q.id='hdi-demo-q';q.type='search';q.placeholder='例：予算、議案、訂正した文字';const result=el('p');result.setAttribute('role','status');form.append(label,q,result);body.append(form);const list=el('div');body.append(list);
 const normalized=state.meetings.map(m=>normalizeDemo(m.title+' '+m.text));let index=createIndex(normalized);
 function filter(){const term=normalizeDemo(q.value).trim();const positions=selectCandidates(normalized.length,index.shards,[term]);const rows=positions.filter(i=>normalized[i].includes(term)).map(i=>state.meetings[i]).sort((a,b)=>b.date.localeCompare(a.date));result.textContent=rows.length+'件'+(term?'の検索結果（タブ内の検索索引・本文照合）':'');list.replaceChildren();for(const t of ['定例会','臨時会','委員会','会議録']){const group=rows.filter(m=>typeOf(m)===t);if(group.length)list.append(el('h2',t),...group.map(m=>record(m,state,term)));}if(!rows.length)list.append(el('p','該当する会議録がありません。'));}q.addEventListener('input',filter);filter();void initRust().then(engine=>{if(engine&&q.isConnected){index=createIndex(normalized);filter();}});
}
let current=loadState(),renderedSignature='';
const is2026=year==='2026'&&!!COUNCILS[code];
function signature(s){return s?JSON.stringify([s.council,s.deadline,s.meetings.map(m=>[m.id,m.registeredAt])]):'';}
function refresh(){
 const state=loadState(),sig=signature(state);
 if(is2026&&(!state||state.council!==code||!state.meetings.length)){if(main)main.replaceChildren(el('p','2026年の試験データはありません。公開済みの会議録のページへ戻ります。'));location.replace(councilURL(code));return;}
 if(sig!==renderedSignature){cleanup();renderedSignature=sig;current=state;if(is2026)page2026(state);else augment(state);}
 else if(!is2026&&state)augment(state);
 const timer=document.getElementById('hdi-demo-countdown');if(timer&&state){const sec=Math.max(0,Math.ceil((state.deadline-Date.now())/1000));timer.textContent='残り '+Math.floor(sec/60)+'分 '+String(sec%60).padStart(2,'0')+'秒';}
}
refresh();setInterval(refresh,1000);window.addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',refresh);
// The Haebaru catalogue renders asynchronously; reinstate the navigation if its main is replaced.
if(main&&!is2026&&current)new MutationObserver(()=>{if(!document.getElementById('hdi-demo-banner'))refresh();}).observe(main,{childList:true});




import './registered-nav.mjs';
