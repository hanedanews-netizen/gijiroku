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
   assert.ok(new URL(url).hostname.endsWith('.jp'));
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
