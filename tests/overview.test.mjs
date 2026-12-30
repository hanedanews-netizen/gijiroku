import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const page=read('index.html');
const codes=k=>[...page.matchAll(new RegExp('data-'+k+'="([0-9]{5})"','g'))].map(m=>m[1]);
test('掲載総数は全台帳の自治体コードの和集合。本文検索件数とは独立',()=>{
 const listed=codes('listed'),full=codes('council');
 const expected=[...new Set(['town-code','tokyo','source-code','official','council'].flatMap(codes))].sort();
 assert.deepEqual(listed,expected);
 assert.ok(page.includes('掲載議会一覧（全'+listed.length.toLocaleString('ja')+'議会）'));
 assert.ok(page.includes(''+full.length+'議会の本文を横断検索'));
 const html=page.split('<section id="all-councils"')[1].split('</section>')[0];
 assert.deepEqual([...html.matchAll(/href="archive120\/index\.html\?council=(\d+)"/g)].map(m=>m[1]),full);
});
test('重複表示を同一議会内に限定し、別原典とタイトルを保持',()=>{
 const src=read('archive120/search.js');
 const ctx=vm.createContext({sameText:{'00001':[[0,1]]}});
 vm.runInContext(src.slice(src.indexOf('const displayTitle='),src.indexOf('const covered=')),ctx);
 assert.equal(vm.runInContext("displayTitle('会議[Word')",ctx),'会議（Word）');
 assert.equal(vm.runInContext("displayTitle('会議[PDF]')",ctx),'会議[PDF]');
 const rows=ctx.groupMatches([{code:'00001',idx:0},{code:'00001',idx:1},{code:'00002',idx:1}]);
 assert.equal(rows.length,2);assert.equal(rows[0].alternates[0].idx,1);
});
test('検査済み外部リンクの案内はHTTPSか代替先なし',()=>{
 const issues=vm.runInNewContext(read('assets/link-status.js')+';linkIssues');
 for(const [message,alt] of Object.values(issues)){
  assert.ok(message);if(alt){assert.equal(new URL(alt).protocol,'https:');assert.ok(!issues[alt])}
 }
});
test('47都道府県を閉じて開始。掲載議会を重複させず区分別に展開する',()=>{
 const directory=page.split('<section id="all-councils"')[1].split('</section>')[0];
 const groups=[...directory.matchAll(/<details class="area"><summary><span>([^<]+)<\/span><small>(\d+)議会<\/small><\/summary>(.*?)<\/details>/gs)];
 assert.equal(groups.length,47);
 assert.equal(groups.flatMap(g=>[...g[3].matchAll(/data-listed=/g)]).length,codes('listed').length);
 for(const group of groups)assert.equal(Number(group[2]),group[3].split('data-listed=').length-1);
 assert.equal(page.match(/<article /g).length,codes('listed').length);
 assert.equal(page.match(/<section id="all-councils"/g).length,1);
 assert.match(page,/<main[^>]*>\s*<section [^>]*id="purpose"/);
 assert.match(page,/<section id="all-councils"[^>]*>(?:(?!<section)[\s\S])*<\/section>\s*<\/main>/);
 assert.doesNotMatch(page,/id="(town-councils|test-councils|public-records|tokyo-cities|search120)"/);
});
test('無償提供の目的、導入時の注意、更新手順、体験・配布の説明を一覧より前に表示',()=>{
 const intro=page.split('<section id="all-councils"')[0];
 for(const text of ['無償で、全国の議会へ。','議会事務局の負担を軽く','運用保守','新しい会議録の更新イメージ','体験できること','公開プログラムについて','Apache License 2.0']){
  assert.ok(intro.includes(text),text);
 }
});

test('特別区の公式検索と当サイトの全文検索を区別する',()=>{
 for(const code of ['13108','13111','13112','13115']){
  const entry=page.split('data-listed="'+code+'"')[1].split('</article>')[0];
  assert.match(entry,/公式会議録検索/);
  assert.match(entry,/公式検索の掲載期間/);
 }
});
test('会議録検索の見出しとタブ名は選択中の議会名に合わせ、全体表示に戻せる',()=>{
 const src=read('archive120/search.js');
 const items={h1:{},'#total':{}},catalog=[['01303','北海道','当別町議会','',1,2],['01331','北海道','松前町議会','',4,5]];
 const ctx=vm.createContext({catalog,document:{},$:s=>items[s],number:String});
 vm.runInContext(src.slice(src.indexOf('function updateHeading('),src.indexOf("$('a[href=")),ctx);
 for(const [row,name,count] of [[catalog[0],'当別町議会',3],[catalog[1],'松前町議会',9],[null,'地方議会',12]]){
  ctx.updateHeading(row);
  assert.equal(items.h1.textContent,name+'の会議録を探す');
  assert.equal(ctx.document.title,items.h1.textContent);
  assert.ok(items['#total'].textContent.includes(' '+count+' 件'));
 }
});
