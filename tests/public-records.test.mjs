import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const html=read('index.html').split('<!-- official files -->')[1].split('<!-- end official files -->')[0];
test('公式会議録の掲載順・自治体・形式とリンクを検証',()=>{
 const codes=[];
 for(const [,code,body] of html.matchAll(/<article data-source-code="(\d{5})">([\s\S]*?)<\/article>/g)){
  codes.push(code);
  const name=body.match(/<strong>([^<]+)<\/strong>/)[1];
  assert.match(name,code.startsWith('132')?/市議会$/:/[町村]議会$/);
  const formats=[...body.matchAll(/data-format="(Word|PDF)"><a class="pr-file" href="(https:\/\/[^"]+)"/g)];
  assert.ok(formats.length>0);
  assert.equal(formats.length,new Set(formats.map(m=>m[1])).size);
  for(const [,fmt,url] of formats){
   const officialHosts={"01409": "www.akaigawa.com", "04404": "www.shichigahama.com", "20481": "www.ikedamachi.net", "43513": "www.kumamura.com", "46482": "www.higashikushira.com", "46524": "www.uken.net", "46530": "www.tokunoshima-town.org"};
   assert.ok(new URL(url).hostname.endsWith('.jp')||new URL(url).hostname===officialHosts[code]);
   assert.ok(body.includes('>'+fmt+'</a>'));
  }
 }
 assert.deepEqual(codes,[...new Set(codes)].sort());
 assert.ok(codes.includes('47350')&&codes.some(c=>c.startsWith('132')));
 assert.equal(html.match(/class="pr-file"/g).length,read('公開会議録.csv').trim().split('\n').length-1);
});
test('東京都26市は自治体コード順で全件を掲載し、確認区分と出典を一致させる',()=>{
 const rows=[...html.matchAll(/<article data-tokyo="(132\d\d)">([\s\S]*?)<\/article>/g)];
 const cities=Array.from({length:29},(_,i)=>String(13201+i)).filter(c=>!['13216','13217','13226'].includes(c));
 assert.deepEqual(rows.map(r=>r[1]),cities);
 for(const [,c,body] of rows){
  assert.match(body,/市議会<\/strong>/);
  assert.match(body,/https:\/\//);
  if(body.includes('PDF・検索併用')){
   assert.ok(body.includes('会議録検索'));
   assert.ok(body.includes('年のPDF')||body.includes('先行公開'));
  }
  if(body.includes('検索を確認'))assert.ok(body.includes('別途公開は未確認'));
  if(body.includes('判定保留'))assert.ok(!body.includes('PDF・検索併用'));
 }
});
test('全国町村の区分・公開先・順序を検証',()=>{
 const rows=[...html.matchAll(/<article data-town-code="(\d{5})" data-kind="([^"]+)">([\s\S]*?)<\/article>/g)];
 const codes=rows.map(r=>r[1]);
 assert.equal(codes.length,926);
 assert.deepEqual(codes,[...new Set(codes)].sort());
 assert.equal(html.match(/data-town-pref=/g).length,47);
 assert.equal(rows.filter(r=>r[3].includes('町議会</strong>')).length,743);
 assert.equal(rows.filter(r=>r[3].includes('村議会</strong>')).length,183);
 for(const [,code,kind,body] of rows){
  assert.match(body,/href="https:\/\//);
  assert.equal(/>(会議録検索|検索案内)<\/a>/.test(body),kind.includes('検索'));
  assert.equal(/>(Word|PDF) /.test(body)||code==='23445',kind.includes('PDF'));
 }
});
