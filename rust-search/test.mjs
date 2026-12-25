// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {createRustEngine} from '../assets/rust-search.mjs';
import {createIndex,selectCandidates,planQuery,normalizeText,normalizeDemo,requiredShards} from '../assets/fulltext-index.mjs';
const wasm=await readFile(new URL('../assets/hdi-search-v1.wasm',import.meta.url));
const {instance}=await WebAssembly.instantiate(wasm,{});
const engine=createRustEngine(instance);
let seed=123456;function rnd(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
const vocab=['防災','佐藤（け）','佐藤健一','保育園','議会','😀','年度','ＡＢＣ','abc','\n','　','。','政策','カタカナ','半角ｶﾅ','𠮷','委員会','\ud800','議案'];
const fixture=['議会議会','議会。','ＡＢＣ','abc','😀','', '佐藤（け）','佐藤健一','\ud800','𠮷田'];
const queries=[['議'],['議会'],['😀'],['佐藤（け）'],['佐藤健一'],['存在しない','防災'],['防災','議会'],['abc','𠮷'],[''],['議案','年度','保育園'],['\ud800'],['　'],['議','会']];
let builds=0,checks=0,exact=0;
for(const size of [1,7,8,9,17,127,257]){
 for(const norm of [normalizeText,normalizeDemo]){
 const texts=Array.from({length:size},(_,i)=>norm(i<fixture.length?fixture[i]:Array.from({length:5+rnd(25)},()=>vocab[rnd(vocab.length)]).join('')));
 const js=createIndex(texts),rs=engine.build(texts);assert.equal(rs.count,size);assert.equal(rs.stride,js.stride);
 assert.deepEqual(rs.frequency,js.frequency);for(let j=0;j<8;j++)assert.deepEqual(rs.shards[j],js.shards[j]);builds++;
 for(const qs of queries.concat(Array.from({length:20},()=>[vocab[rnd(vocab.length)],vocab[rnd(vocab.length)]]))){
  const terms=qs.map(norm);
  for(const planned of [true,false]){
   const plan=planQuery(terms,planned?js.frequency:null);if(!plan.length)continue;
   const shards=planned?Object.fromEntries(requiredShards(terms,plan).map(i=>[i,js.shards[i]])):js.shards;
   for(const mode of ['and','or']){
    const want=selectCandidates(size,shards,terms,mode,plan),got=engine.select(size,shards,plan,mode);
    assert.deepEqual(got,want);checks++;
    const pred=t=>mode==='or'?terms.filter(Boolean).some(q=>t.includes(q)):terms.filter(Boolean).every(q=>t.includes(q));
    assert.deepEqual(got.filter(i=>pred(texts[i])),texts.flatMap((t,i)=>pred(t)?[i]:[]));exact++;
   }
  }
 }
 }
}
const texts=Array.from({length:2000},()=>Array.from({length:35},()=>vocab[rnd(vocab.length)]).join(''));
const js=createIndex(texts),plan=planQuery(['議会','防災'],js.frequency);
const a=()=>selectCandidates(texts.length,js.shards,['議会','防災'],'and',plan),b=()=>engine.select(texts.length,js.shards,plan,'and');
const samples=f=>{for(let i=0;i<20;i++)f();return Array.from({length:100},()=>{const t=performance.now();f();return performance.now()-t}).sort((a,b)=>a-b)[50]};
console.log(JSON.stringify({builds,checks,exact,jsMedianMs:samples(a),rustMedianMs:samples(b),sampleDocuments:2000,wasmBytes:wasm.length}));
