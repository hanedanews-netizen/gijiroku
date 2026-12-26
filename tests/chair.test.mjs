import test from 'node:test';
import assert from 'node:assert/strict';
import {splitSpeeches} from '../assets/demo-speakers.mjs';
import {normalizePdfPages} from '../assets/pdf-page-normalizer.mjs';
import {pageEvidence} from '../assets/page-evidence.mjs';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const read=f=>readFileSync(new URL('../47328/archive/'+f,import.meta.url));
test('Nakagusuku space-separated chair headings retain original offsets',()=>{
 const opts={council:'47328',pdf:true};
 for(const sample of ['○議長 伊佐則勝　開議します。','○副議長　石原昌雄 開議します。','○議長（伊佐則勝）　開議します。']){
  const x=splitSpeeches(sample,opts).blocks[0];
  assert.equal(sample.slice(x.headerEnd).trim(),'開議します。');
  assert.ok(['石原昌雄','伊佐則勝'].includes(x.name));
 }
 for(const sample of ['○議長 本日は開議します。','○議長 伊佐則勝議員について','○議長 石原昌雄 発言します。'])assert.equal(splitSpeeches(sample,opts).blocks[0].name,'');
 assert.equal(splitSpeeches('○議長 伊佐則勝 開議します。').blocks[0].name,'');
});
test('All published Nakagusuku chair names are in speaker spans',()=>{
 const docs=new Map(),count={};
 for(const r of JSON.parse(read('index.json')).records){
  if(!docs.has(r.bundle))docs.set(r.bundle,JSON.parse(gunzipSync(read(r.bundle))).documents);
  const d=docs.get(r.bundle).find(x=>x.id===r.id);
  const {text}=normalizePdfPages(d.pages,{decisions:pageEvidence(r.id,r.sha256)});
  const {blocks}=splitSpeeches(text,{pdf:true,council:'47328'});
  const pos=new Map(blocks.map(x=>[x.start,x]));
  for(const m of text.matchAll(/^[ \t　]*○(副?議長)\s+(伊佐則勝|石原昌雄)/gmu)){
   const b=pos.get(m.index);
   assert.equal(b?.name,m[2],r.id+' '+text.slice(m.index,m.index+29));
   assert.equal(b.headerEnd,m.index+m[0].length);
   count[m[2]]=(count[m[2]]||0)+1;
  }
 }
 console.log(count);
 assert.ok(count['伊佐則勝']>9000&&count['石原昌雄']>40);
});
