import test from 'node:test';import assert from 'node:assert/strict';
import {createIndex,selectCandidates,requiredShards,normalizeText,normalizeSouth,normalizeDemo,loadIndex,VERSION} from '../assets/fulltext-index.mjs';
const txt=['令和７年予算 予算案 学校給食費','議席変更　市長　教育','補正\n予算とＡＢＣ、😀','予算　教育長','空白なし',''].map(normalizeText);
const idx=createIndex(txt);
for(const [terms,mode] of [[['予算'],'and'],[['予'],'and'],[['予算','教育'],'and'],[['教育','abc'],'or'],[['補正予算'],'and'],[['😀'],'and'],[['存在しない語'],'and'],[['学校給食費'],'and'],[[],'and']])test(JSON.stringify({terms,mode}),()=>{
 const positions=selectCandidates(txt.length,idx.shards,terms,mode);const matches=txt.map((s,i)=>({s,i})).filter(({s})=>mode==='or'?terms.some(t=>s.includes(t)):terms.every(t=>s.includes(t))).map(({i})=>i);
 assert.deepEqual(positions.filter(i=>matches.includes(i)),matches);
});
test('required shards are enough; missing shard rejected',()=>{const terms=['学校給食費'];const selected=requiredShards(terms);const parts=idx.shards.map((v,i)=>selected.includes(i)?v:undefined);assert.deepEqual(selectCandidates(txt.length,parts,terms),selectCandidates(txt.length,idx.shards,terms));assert.throws(()=>selectCandidates(txt.length,[],terms));});
test('normalization preserves previous distinct modes',()=>{assert.equal(normalizeText('Ａ\nＢ'),'ab');assert.equal(normalizeSouth('Ａ\nＢ'),'ab');assert.equal(normalizeDemo('Ａ\nＢ'),'a\nb');});
test('static index mismatch falls back rather than excludes',async()=>{const prev=globalThis.fetch;globalThis.fetch=async()=>new Response(JSON.stringify({version:VERSION,records:['different'],shards:[]}));try{assert.equal(await loadIndex(new URL('https://example.test/fulltext/'),['current'],['予算']),null);}finally{globalThis.fetch=prev;}});
test('demo only indexes supplied session records',()=>{const a=createIndex(['第一回定例会 試験訂正A']),b=createIndex(['臨時会 試験訂正B']);assert.equal(selectCandidates(1,a.shards,['試験訂正A']).filter(i=>['第一回定例会 試験訂正A'][i].includes('試験訂正A')).length,1);assert.equal(selectCandidates(1,b.shards,['第一回定例会']).filter(i=>['臨時会 試験訂正B'][i].includes('第一回定例会')).length,0);});
test('frequency planning never drops exact matches and limits downloads',async()=>{
 const {planQuery}=await import('../assets/fulltext-index.mjs');
 for(const [terms,mode] of [[['学校給食費'],'and'],[['予算','教育'],'and'],[['教育','abc'],'or'],[['存在しない長い語'],'and']]){
  const plan=planQuery(terms,idx.frequency),needed=requiredShards(terms,plan),shards=idx.shards.map((v,i)=>needed.includes(i)?v:undefined);assert.ok(needed.length<=terms.length);
  const matches=txt.map((s,i)=>({s,i})).filter(({s})=>mode==='or'?terms.some(t=>s.includes(t)):terms.every(t=>s.includes(t))).map(({i})=>i);
  assert.deepEqual(selectCandidates(txt.length,shards,terms,mode,plan).filter(i=>matches.includes(i)),matches);
 }
});
