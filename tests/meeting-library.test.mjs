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
 assert.equal(read('index.html').split('href="13220/"').length-1,1);
});
for(const [code,total,pdf] of [['13204',2335,19],['13208',3268,33]]){
 test(code+'の公式本文とPDFを統合し、原典と資料IDの重複がない',()=>{
  const rows=JSON.parse(read(code+'/catalog.js').slice(15).trim().slice(0,-1));
  assert.equal(rows.length,total);
  assert.equal(rows.filter(m=>m.origin==='PDF').length,pdf);
  assert.equal(new Set(rows.map(r=>r.id)).size,total);
  assert.equal(new Set(rows.map(r=>r.url)).size,total);
  assert.ok(rows.every((r,i)=>r.size>0&&r.pack.startsWith(r.date.slice(0,4))&&(!i||rows[i-1].date>=r.date)));
  assert.ok(rows.some(r=>r.type==='本会議・定例会'));
  assert.ok(rows.some(r=>r.type==='特別委員会'));
  assert.ok(read('index.html').includes('data-listed="'+code+'" data-features="file pages archive pdf"'));
  assert.ok(read(code+'/index.html').includes('全文検索'));
 });
 test(code+'の全本文ファイルを展開し文字数と照合する',async()=>{
  const {default:fzstd}=await import('../assets/fzstd.js');
  const rows=JSON.parse(read(code+'/catalog.js').slice(15).trim().slice(0,-1));
  for(const file of new Set(rows.map(m=>m.pack))){
   const buf=readFileSync(new URL('../'+code+'/data/'+file,import.meta.url));
   const block=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fzstd.decompress(buf)));
   const group=rows.filter(m=>m.pack===file);
   assert.equal(Object.keys(block).length,group.length);
   for(const m of group){
    const b=block[m.id];
    assert.equal(b.length-(b.match(/[\uDC00-\uDFFF]/g)||[]).length,m.size,m.id);
    assert.ok(!b.includes('�'));
   }
  }
 });
}
for(const [code,total,pdf] of [['13204',2335,19],['13208',3268,33]]){
 test(code+'の公式本文とPDFを統合し、原典と資料IDの重複がない',()=>{
  const rows=JSON.parse(read(code+'/catalog.js').slice(15).trim().slice(0,-1));
  assert.equal(rows.length,total);
  assert.equal(rows.filter(m=>m.origin==='PDF').length,pdf);
  assert.equal(new Set(rows.map(r=>r.id)).size,total);
  assert.equal(new Set(rows.map(r=>r.url)).size,total);
  assert.ok(rows.every((r,i)=>r.size>0&&r.pack.startsWith(r.date.slice(0,4))&&(!i||rows[i-1].date>=r.date)));
  assert.ok(rows.some(r=>r.type==='本会議・定例会'));
  assert.ok(rows.some(r=>r.type==='特別委員会'));
  assert.ok(read('index.html').includes('data-listed="'+code+'" data-features="file pages archive pdf"'));
  assert.ok(read(code+'/index.html').includes('全文検索'));
 });
 test(code+'の全本文ファイルを展開し文字数と照合する',async()=>{
  const {default:fzstd}=await import('../assets/fzstd.js');
  const rows=JSON.parse(read(code+'/catalog.js').slice(15).trim().slice(0,-1));
  for(const file of new Set(rows.map(m=>m.pack))){
   const buf=readFileSync(new URL('../'+code+'/data/'+file,import.meta.url));
   const block=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(fzstd.decompress(buf)));
   const group=rows.filter(m=>m.pack===file);
   assert.equal(Object.keys(block).length,group.length);
   for(const m of group){
    const b=block[m.id];
    assert.equal(b.length-(b.match(/[\uDC00-\uDFFF]/g)||[]).length,m.size,m.id);
    assert.ok(!b.includes('�'));
   }
  }
 });
}
