import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const data=JSON.parse(read('13220/catalog.js').slice('const meetings='.length).trim().slice(0,-1));
test('東大和の旧資料は日別に分割し、目次と原典を区別する',()=>{
 const pdf=data.filter(m=>m.origin==='PDF');
 assert.equal(new Set(pdf.map(m=>m.url)).size,337);
 assert.equal(pdf.filter(m=>m.type==='目次').length,20);
 assert.equal(pdf.filter(m=>m.type!=='目次').length,335);
 assert.equal(new Set(data.map(m=>m.id)).size,data.length);
 for(const m of data){
  assert.ok(!('body' in m));
  assert.equal(new URL(m.url).protocol,'https:');
  if(m.type==='目次')continue;
  assert.match(m.date,/^\d{4}-\d\d-\d\d$/);
  assert.ok(m.size>0&&m.speeches>0);
 }
 assert.equal(read('index.html').split('href="13220/"').length-1,2);
});
for(const [code,total,first,last] of [['13204',19,'2026-08-03','2026-11-13'],['13208',33,'2011-10-04','2013-05-27']]){
 test(code+'の試行対象は開催日順・原典重複なし・トップの両一覧から参照可能',()=>{
  const rows=JSON.parse(read(code+'/catalog.js').slice('const meetings='.length).trim().slice(0,-1));
  assert.equal(rows.length,total);
  assert.equal(new Set(rows.map(r=>r.url)).size,total);
  assert.equal(rows[0].date,last);
  assert.equal(rows.at(-1).date,first);
  assert.ok(rows.every((r,i)=>r.size>0&&r.speeches>0&&!('body' in r)&&(!i||rows[i-1].date>=r.date)));
  assert.equal(read('index.html').split('href="'+code+'/"').length-1,2);
 });
}
