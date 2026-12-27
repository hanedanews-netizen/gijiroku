// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {initTextRust} from '../assets/rust-text.mjs?v=3';
import {detectErrors} from '../update-demo/err-tools.mjs';
import {detectErrors as reference} from './reference/err-tools.mjs';
const data=new URL('../47350/data/',import.meta.url);
const read=path=>readFileSync(new URL(path,import.meta.url));
const raw=read('../assets/hdi-text-v2.wasm');
const sample='😀令和８年２月２９日、2024年2月29日（金曜日）、１，２３，４５６円、1.2.3人';
globalThis.document={documentElement:{dataset:{}}};
const flags=document.documentElement.dataset;
assert.deepEqual(detectErrors(sample,{engine:'rust'}),reference(sample));
assert.equal(flags.hdiErrCalendar,'javascript');
globalThis.fetch=async()=>new Response(raw);
const wasm=await initTextRust();
assert.ok(wasm);
let dates=0,numbers=0;
for(let y=1800;y<2200;y++)for(let m=0;m<=13;m++)for(let d=0;d<=32;d++){
 const dt=new Date(Date.UTC(y,m-1,d));
 const valid=dt.getUTCFullYear()===y&&dt.getUTCMonth()===m-1&&dt.getUTCDate()===d;
 assert.equal(wasm.weekday(y,m,d),valid?dt.getUTCDay():7);
 dates++;
}
function parity(text){
 const expected=reference(text);
 for(const engine of ['rust','javascript','auto']){
  const result=detectErrors(text,{engine});
  assert.deepEqual(result,expected);
  if(engine==='rust')assert.equal(flags.hdiErrCalendar,'rust-wasm');
  for(const q of result)assert.equal(text.slice(q.start,q.end),q.original);
 }
 return expected.length;
}
assert.equal(parity(sample),4);
assert.deepEqual(detectErrors(sample).map(x=>x.suggestion),[null,'2024年2月29日（木曜日）','123,456',null]);
parity('平成元年１月８日（月） 昭和６４年１月７日（土） 2月29日 2月30日');
for(const a of ['1','１２３','1234','００'])for(const b of ['１','12','456','7777'])
 for(const c of ['1','００','000','1234'])for(const x of [',','，','.','．'])for(const y of [',','，','.','．']){
  parity('😀'+a+x+b+y+c+'円');numbers++;
 }
const catalog=JSON.parse(read('../47350/catalogue.json')).records;
const ids=new Map(catalog.map(r=>[r.id,r.sha256]));
assert.equal(ids.size,catalog.length);
let documents=0,units=0,candidates=0;
const metadata=JSON.parse(read('../47350/data.js').toString().trim().slice('window.COUNCIL_DATA='.length,-1));
for(const manifest of Object.values(metadata.payloads)){
 const bytes=Buffer.concat(manifest.parts.map(n=>readFileSync(new URL(n,data))));
 assert.equal(bytes.length,manifest.bytes);
 assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.sha256);
 const records=JSON.parse(gunzipSync(bytes));
 assert.equal(records.length,manifest.count);
 for(const {id,document:doc} of records){
  assert.ok(ids.has(id),id);
  assert.equal(doc.sha256,ids.get(id));ids.delete(id);
  const text=doc.blocks.map(b=>b.raw).join('');
  assert.ok(text.length>0);
  candidates+=parity(text);units+=text.length;documents++;
 }
}
assert.ok(documents>0);
assert.equal(ids.size,0);
console.log({dates,numbers,documents,units,candidates});
