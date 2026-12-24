import {loadCommitteeHistory} from './committee-context.mjs?v=20261225-seat3';
const councils={'01432':'新十津川町','01586':'むかわ町','10523':'千代田町','12426':'長柄町','32202':'浜田市','40205':'飯塚市','46468':'大崎町','47328':'中城村','47350':'南風原町'};
const code=new URLSearchParams(location.search).get('council'),$=id=>document.getElementById(id),e=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n;};
const norm=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,'');
function source(url,page){let a=e('a','公式原本'+(page?'（'+page+'頁）':'')+' ↗');try{const u=new URL(url);if(u.protocol==='https:'){if(page&&!u.hash)u.hash='page='+page;a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';}}catch{}return a;}
function table(host,rows,candidate){
 const wrap=e('div');wrap.className='profile-table';const t=e('table'),h=e('thead'),tr=e('tr');
 for(const c of ['資料の時点','委員会','委員長','副委員長','委員','確認状態','出典']){const x=e('th',c);x.scope='col';tr.append(x);}
 h.append(tr);t.append(h);const b=e('tbody');
 for(const r of rows){const tr=e('tr');const types=['委員長','副委員長','委員'].map(role=>r.members.filter(x=>x.role===role).map(x=>x.name).join('、')||'記載未確認');const status=candidate?'自動抽出・要照合':r.autoResolve?'確認日限定で話者照合可':'資料時点の確認（自動補完なし）';for(const val of [r.dateLabel||r.date||'基準日なし',r.committee,...types,status,source(r.source,r.page)]){const td=e('td');td.append(val);tr.append(td);}b.append(tr);}
 t.append(b);wrap.append(t);host.replaceChildren(rows.length?wrap:e('p','該当する記録はありません。'));
}
if(!Object.hasOwn(councils,code))$('stats').textContent='議会を指定してください。';
else{
 $('heading').textContent=councils[code]+'議会｜委員会・役職の履歴';$('back').href='../'+code+'/committees/';$('back').textContent='委員会一覧へ戻る';$('seats').href='seat-history.html?council='+code;
 const d=await loadCommitteeHistory(code);
 if(!d)$('stats').textContent='履歴を読み込めませんでした。';
 else{
  const all=[...d.snapshots,...d.candidates];
  for(const c of [...new Set(all.map(r=>r.committee))].sort((a,b)=>a.localeCompare(b,'ja'))){const o=e('option',c);o.value=c;$('committee').append(o);}
  for(const y of [...new Set(all.map(r=>r.date?.slice(0,4)).filter(Boolean))].sort().reverse()){const o=e('option',y+'年');o.value=y;$('year').append(o);}
  function render(){
   const f=r=>(!$('committee').value||$('committee').value===r.committee)&&(!$('year').value||r.date?.startsWith($('year').value))&&(!$('name').value||r.members.some(x=>norm(x.name).includes(norm($('name').value))));
   const a=d.snapshots.filter(f),b=d.candidates.filter(f).sort((a,b)=>b.date.localeCompare(a.date));
   $('stats').textContent='公式資料 '+d.snapshots.length+'組／自動抽出候補 '+d.candidates.length+'会議｜表示 '+(a.length+b.length)+'組';
   if(d.scan?.documents)$('scan').textContent='会議録資料 '+d.scan.documents+'件を調査し、'+d.scan.parsed+'件の欄を抽出。残り '+(d.scan.documents-d.scan.parsed)+'件は日付・書式等の照合保留。';
   table($('verified'),a,false);table($('candidates'),b,true);
  }
  $('filters').addEventListener('input',render);$('filters').addEventListener('submit',ev=>ev.preventDefault());render();
 }
}
