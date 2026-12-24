const names={'01432':'新十津川町','01586':'むかわ町','10523':'千代田町','12426':'長柄町','32202':'浜田市','40205':'飯塚市','46468':'大崎町','47328':'中城村','47350':'南風原町'};
const code=new URLSearchParams(location.search).get('council'),$=id=>document.getElementById(id),e=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
function link(url,t){const a=e('a',t);try{const u=new URL(url);if(u.protocol==='https:'){a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';}}catch{}return a;}
function table(host,head,rows){const wrap=e('div');wrap.className='profile-table';const t=e('table'),h=e('thead'),tr=e('tr');for(const c of head)tr.append(e('th',c));h.append(tr);t.append(h);const b=e('tbody');for(const row of rows){const tr=e('tr');for(const val of row){const td=e('td');td.append(typeof val==='string'?document.createTextNode(val):val);tr.append(td);}b.append(tr);}t.append(b);wrap.append(t);host.replaceChildren(wrap);if(!rows.length)host.append(e('p','該当する記録はありません。'));}
const dateText=d=>d.date||d.year+'年（日付未特定）';
function evidence(d){const span=e('span',dateText(d)+' ');span.append(link(d.url,d.title+(d.page?'｜抽出頁 '+d.page:'')));return span;}
if(!Object.hasOwn(names,code)){$('stats').textContent='議会を指定してください。';}
else{
 $('heading').textContent=names[code]+'議会｜議席番号の履歴';$('back').href='../'+code+'/members/';$('back').textContent='議員名簿へ戻る';$('edit-demo').href='../update-demo/?council='+code+'#seat-editor';$('committees-history').href='committee-history.html?council='+code;
 try{
 const [h,a]=await Promise.all(['seat-history.json','assignments.json'].map(f=>fetch('../'+code+'/'+f,{credentials:'omit'}).then(r=>{if(!r.ok)throw Error(f);return r.json();})));
 if(h.council!==code||a.council!==code||h.version!==1||a.version!==1)throw Error('形式不一致');
 table($('verified'),['番号','氏名・状態','有効開始日','有効終了日（その日は含まない）','公式資料'],a.assignments.map(x=>[x.seat+'番',x.status==='vacant'?'欠員':x.name,x.validFrom,x.validTo||'未設定（確認を要する）',link(x.source,'公式原本')]));
 if(!a.assignments.length)$('verified').append(e('p','正式割当の有効期間は未登録です。以下の観測履歴は参考情報です。'));
 table($('events'),['確認した変更・指定日','内容','公式原本'],(a.events||[]).map(x=>[x.date,x.detail,link(x.source,'原本（抽出頁 '+x.page+'）')]));
 table($('candidates'),['会議日（抽出候補）','会議録'],(h.eventCandidates||[]).map(x=>[dateText(x),evidence(x)]));
 const multi=new Map();for(const r of h.rows){const k=r.scope+':'+r.seat;if(!multi.has(k))multi.set(k,new Set());multi.get(k).add(r.name);}
 const n=s=>s.normalize('NFKC').replace(/\s+/g,'');
 function render(){
 const rs=h.rows.filter(r=>(!$('scope').value||r.scope===$('scope').value)&&(!$('seat').value||r.seat===Number($('seat').value))&&n(r.name).includes(n($('name').value))&&(!$('changed').checked||multi.get(r.scope+':'+r.seat).size>1));
 $('stats').textContent='調査対象 '+h.records.toLocaleString()+'会議録資料／番号・氏名併記 '+h.observations.toLocaleString()+'箇所／表示 '+rs.length+'組';
 table($('history'),['番号・区分','原本の氏名','初回観測・出典','最終観測・出典','観測日・未特定数','判定'],rs.map(r=>{
 const detail=e('details');detail.append(e('summary',r.dates.length+'日・日付未特定 '+r.undated+'箇所'));detail.append(e('p',r.dates.join('、')||'日単位の確認なし'));
 return [r.seat+'番（'+({plenary:'本会議',committee:'委員会等',unknown:'不明'}[r.scope]||r.scope)+'）',r.name,evidence(r.first),evidence(r.last),detail,multi.get(r.scope+':'+r.seat).size>1?'同番号に複数氏名・変更等要照合':'観測のみ'];
 }));
 }
 $('filters').addEventListener('input',render);$('filters').addEventListener('submit',ev=>ev.preventDefault());render();
 }catch(err){$('stats').textContent='履歴を読み込めませんでした。';}
}
