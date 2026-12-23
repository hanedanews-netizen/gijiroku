function normalizeQuery(q){return String(q).normalize('NFKC').replace(/\s+/gu,'').toLowerCase()}
async function detailedSearch(){
 clear();const g=generation;view.append(el('h2','発言・細分類検索'),el('p','複数語は空白区切りです。全語を同じ分類区間に含む発言を検索します。'));
 try{const [ix,cl]=await Promise.all([getSpeakerIndex(),classification()]);if(g!==generation)return;
 const q=el('input');q.placeholder='例：予算 補聴器';q.setAttribute('aria-label','複数キーワード');
 const person=optionSelect('発言者','全発言者',ix.people.map(p=>[p.id,personLabel(p)]));
 const type=optionSelect('細分類','全細分類',Object.entries(cl.subtypeLabels));
 const date=optionSelect('会議日','全会議日',D.meetings.map(m=>[m.date,m.date+' '+m.title]));
 const status=el('p','条件を指定してください。','muted'),results=el('div');let runId=0;
 async function searchParts(){const id=++runId,terms=q.value.trim().split(/\s+/u).map(normalizeQuery).filter(Boolean);results.replaceChildren();status.textContent='検索中…';let count=0;
 try{for(const m of D.meetings){if(date.value&&date.value!==m.date)continue;const pp=await pages(m);if(g!==generation||id!==runId)return;const f=flow(pp,m.url),ts=verifiedTurns(ix,m,f),entry=assertClassification(cl,ix,m,ts,f);
 for(const [i,t] of ts.entries()){if(person.value&&+person.value!==t[3])continue;let off=t[1];for(const [k,len,n,sub] of entry[i]){const text=f.text.slice(off,off+len);off+=len;if(!n||(type.value&&sub!==type.value)||!terms.every(x=>normalizeQuery(text).includes(x)))continue;count++;if(count>200)continue;const card=el('article',undefined,'card');card.append(el('strong',m.date+' ｜ '+ix.people[t[3]-1].name+' ｜ '+cl.subtypeLabels[sub]),el('p',text.trim().slice(0,350)),link('該当発言',turnUrl(m,i+1,t[5],'line')));results.append(card)}}}status.textContent=count+'区間該当'+(count>200?'（先頭200区間を表示）':'')}catch(e){if(g===generation&&id===runId)status.textContent='検索エラー：'+e.message}}
 view.append(q,person,type,date,button('検索',searchParts),status,results);q.onkeydown=e=>{if(e.key==='Enter')searchParts()};
 }catch(e){fail(e,g)}
}
document.querySelector('nav').append(button('発言・細分類検索',()=>{history.replaceState(null,'',location.pathname+'?view=detailsearch');detailedSearch()}));
if(new URLSearchParams(location.search).get('view')==='detailsearch')detailedSearch();
async function researchIndex(){
 clear();const g=generation;view.append(el('h2','議案・質疑対応・委員会情報'),el('p','議案・質疑対応は本文から抽出した候補であり、議決結果や質問との完全な対応を保証しません。委員会の役職は令和7年版概要掲載分で、在任期間・会派は未確認です。','note'));
 try{const r=await fetch('quality-index.json?v=1');if(!r.ok)throw Error('調査索引の取得失敗');const d=await r.json();if(d.version!==1)throw Error('索引の版不一致');if(g!==generation)return;
 const sel=optionSelect('情報の種類','選択してください',[['agenda','議案候補'],['links','質問・答弁対応候補'],['committee','委員会役職']]);sel.value='agenda';
 const q=el('input');q.placeholder='議案番号・氏名・キーワード';q.setAttribute('aria-label','調査索引検索');const status=el('p'),box=el('div');function draw(){box.replaceChildren();const ts=q.value.trim().split(/\s+/).map(normalizeQuery).filter(Boolean),kind=sel.value||'agenda';const rows=d[kind].filter(x=>ts.every(t=>normalizeQuery(Object.values(x).join(' ')).includes(t)));status.textContent=rows.length+'件（先頭200件まで表示）';for(const x of rows.slice(0,200)){const card=el('article',undefined,'card');
 if(kind==='committee'){card.append(el('strong',x.committee+' '+x.position+' '+x.name),el('p',x.as_of),link('公式議会概要',x.source))}
 else{const m=D.meetings.find(m=>m.date===x.date);if(!m)continue;if(kind==='agenda'){card.append(el('strong',x.date+' '+x.kind+'第'+x.number+'号'),el('p',x.excerpt.slice(0,450)),link('原発言',turnUrl(m,x.turn,x.page,'line')))}else{card.append(el('strong',x.date+' '+x.questioner+' → '+x.responder),link('質問',turnUrl(m,x.question,x.questionPage,'line')),link('答弁候補',turnUrl(m,x.answer,x.answerPage,'line')))}}box.append(card)}}
 sel.onchange=draw;q.oninput=draw;view.append(sel,q,status,box);draw()
 }catch(e){fail(e,g)}
}
document.querySelector('nav').append(button('議案・質疑対応・委員会',()=>{history.replaceState(null,'',location.pathname+'?view=research');researchIndex()}));
if(new URLSearchParams(location.search).get('view')==='research')researchIndex();
