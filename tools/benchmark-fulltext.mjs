import {collect} from './build-fulltext-index.mjs';import {createIndex,selectCandidates,requiredShards,planQuery,normalizeText} from '../assets/fulltext-index.mjs';import {gzipSync,gunzipSync} from 'node:zlib';import assert from 'node:assert/strict';import {performance} from 'node:perf_hooks';
const codes=['01432','01586','10523','12426','32202','40205','46468','47328','47350'], all=codes.flatMap(c=>collect(c).map(r=>({...r,c})));
const queries=[['補正予算'],['学校給食費'],['町'],['検索試験用未登録語彙XYZ123'],['予算','学校'],['委員長','議長']];
const median=values=>values.sort((a,b)=>a-b)[Math.floor(values.length/2)];
for(const years of [3,10,20]){
 const data=[];for(let y=0;y<years;y++)data.push(...all.filter(r=>Number(r.year)===2023+y%3).map(r=>r.text));
 const t=performance.now(),idx=createIndex(data),build=performance.now()-t;const zip=idx.shards.map(a=>gzipSync(a,{level:6}));
 const vals=[];
 for(const raw of queries){const terms=raw.map(normalizeText);const plan=planQuery(terms,idx.frequency),need=requiredShards(terms,plan),cold=performance.now();const decoded=[];for(const n of need)decoded[n]=gunzipSync(zip[n]);const decode=performance.now()-cold;
 const times=[],scanTimes=[];let p=[],expected=[];for(let repeat=0;repeat<9;repeat++){
   let t=performance.now();expected=data.map((s,i)=>terms.every(q=>s.includes(q))?i:-1).filter(i=>i>=0);scanTimes.push(performance.now()-t);
   t=performance.now();p=selectCandidates(data.length,decoded,terms,'and',plan);const result=p.filter(i=>terms.every(q=>data[i].includes(q)));times.push(performance.now()-t);assert.deepEqual(result,expected);
 }
 vals.push({query:raw.join(' AND '),matches:expected.length,candidates:p.length,scanMs:+median(scanTimes).toFixed(3),indexAndVerifyMs:+median(times).toFixed(3),decodeMs:+decode.toFixed(3),shardBytes:need.reduce((n,i)=>n+zip[i].length,0)});
 }
 console.log(JSON.stringify({years,docs:data.length,characters:data.reduce((n,s)=>n+s.length,0),buildMs:Math.round(build),indexBytes:zip.reduce((n,b)=>n+b.length,0),queries:vals}));
}
