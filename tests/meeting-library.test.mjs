import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
const catalog=code=>JSON.parse(read(code+'/catalog.js').slice('const meetings='.length).trim().slice(0,-1));
const home=read('index.html');
test('東大和の旧資料は日別に分割し、目次と原典を区別する',()=>{
 const data=catalog('13220');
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
 assert.equal(home.split('href="13220/"').length-1,1);
});

// 原典URLにはカンマを含むものがある。引用符のエスケープも復元する。
function csvFields(line){
 return [...(','+line).matchAll(/,(?:"((?:[^"]|"")*)"|([^",]*))(?=,|$)/g)]
  .map(([,quoted,plain])=>quoted?.replaceAll('""','"')??plain);
}
for(const code of ['13204','13208']){
 const rows=catalog(code);
 test(code+'の資料ID・原典が一意で、全件が原典台帳CSVと一致する',()=>{
  const [header,...sources]=read(code+'/sources.csv').trim().split(/\r?\n/).map(csvFields);
  const columns=['開催日','区分','会議名','原典形式','原典','掲載元','抽出文字数','発言見出し候補数','資料ID']
   .map(name=>header.indexOf(name));
  assert.ok(columns.every(i=>i>=0));
  assert.equal(rows.length,sources.length);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.equal(new Set(rows.map(r=>r.url)).size,rows.length);
  for(const [i,r] of rows.entries()){
   assert.equal(sources[i].length,header.length,r.id);
   assert.deepEqual(columns.map(j=>sources[i][j]),
    [r.date,r.type,r.title,r.origin,r.url,r.source,String(r.size),String(r.speeches),r.id],r.id);
   assert.ok(r.size>0&&r.pack.startsWith(r.date.slice(0,4))&&(!i||rows[i-1].date>=r.date),r.id);
  }
  assert.ok(rows.some(r=>r.type==='本会議・定例会'));
  assert.ok(rows.some(r=>r.type==='特別委員会'));
  assert.ok(rows.some(r=>r.origin.startsWith('公式')));
 });
 test(code+'のトップページ掲載期間・件数と検索リンクが収録内容に一致する',()=>{
  const card=home.split('data-listed="'+code+'"')[1].split('</article>')[0];
  const features=card.match(/data-features="([^"]+)"/)[1].split(' ');
  assert.ok(features.includes('pages')&&features.includes('archive'));
  if(rows.some(r=>r.origin==='PDF'))assert.ok(features.includes('file')&&features.includes('pdf'));
  const span=rows.at(-1).date+'～'+rows[0].date;
  assert.ok(card.includes(span+'（'+rows.length.toLocaleString('ja-JP')+'件）'),span);
  assert.ok(card.includes('href="'+code+'/"'));
  assert.ok(read(code+'/index.html').includes('全文検索'));
 });
 test(code+'の全本文ファイルを展開し文字数と照合する',async()=>{
  const {default:fzstd}=await import('../assets/fzstd.js');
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
