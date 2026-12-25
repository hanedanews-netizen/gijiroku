// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {makeTextEngine,initTextRust,textRustStatus} from '../assets/rust-text.mjs?v=2';
import {normalizePdfPages,classify} from '../assets/pdf-page-normalizer.mjs';
import {normalizePdfPages as baselinePage,classify as refMarker} from './reference/page-baseline.mjs';
import * as err from '../update-demo/err-tools.mjs';
import * as ref from './reference/err-tools.mjs';
import {inputCrc32,verifyWordBody} from '../assets/word-integrity.mjs';
globalThis.crypto??=webcrypto;
const raw=await readFile(new URL('../assets/hdi-text-v1.wasm',import.meta.url));globalThis.fetch=async()=>new Response(raw);
assert.equal(inputCrc32(new TextEncoder().encode('123456789')),0xcbf43926);
assert.ok(await initTextRust());assert.equal(textRustStatus(),'rust-wasm');
const engine=makeTextEngine((await WebAssembly.instantiate(raw,{})).instance);
let seed=419;function rnd(n){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n}
const white=['',' ','\t','　','\ufeff','\u0085','\u200b','\u2028','\r','\n'];
const d=['-','－','―','ー','‐','−','–','—','ｰ','一','─','━','x'];
const nums=['0','1','１２','01','０００００','123456','1 2','１\t２','１２３４５','９９９９９','１\u0085２','1,2','①',''];
const markers=['-１０－','ー１０－','１２/２０','P.33','page.３','Page３','PAGE3','２０ページ','（２）','(2）','0/1','2/1','1/0','１','会議録','😀','\ud800','\ufeffー　１　０ －','\u0085-1-','Ｐ１','p .1','Page 01','－１－  ','1 2','1頁','1 頁'];
for(let i=0;i<15000;i++){const n=nums[rnd(nums.length)],w=white[rnd(white.length)],dash=d[rnd(d.length)],z=nums[rnd(nums.length)];const forms=[dash+w+n+w+d[rnd(d.length)],n+w+'/'+w+z,['P','p','Page','page','P.','page.','PAGE','Ｐ'][rnd(8)]+w+n,n+w+['頁','ページ','page','ページ目'][rnd(4)],['(','（'][rnd(2)]+w+n+w+[')','）'][rnd(2)],n];markers.push(w+forms[rnd(forms.length)]+white[rnd(white.length)]);}
const found=engine.markers(markers);for(let i=0;i<markers.length;i++)assert.deepEqual(found[i],refMarker(markers[i]),JSON.stringify(markers[i]));
let pageCases=0;
for(let i=0;i<150;i++){const pages=Array.from({length:1+rnd(10)},(_,j)=>{let n=j+1,tag=['－'+n+'－','（'+n+'）',String(n),'Page '+n,n+'/'+10][rnd(5)];return {number:n,status:rnd(20)===0?'missing':'text',text:['令和8年 会議録','○議長（議長）議事を進めます','議案の説明','予算現額\n123\n456\n123,456\n789'][rnd(4)]+'\n'+tag,marginLines:rnd(2)?[1]:[],centeredMarginLines:rnd(2)?[1]:[],wordContinuation:rnd(2)>0}});for(const word of [false,true]){assert.deepEqual(normalizePdfPages(pages,{word}),baselinePage(pages,{word}));pageCases++;}}
const vocab=['議会の回帰','工事を施行','条例を施工','ご説明明','委員員会','ご覧覧','しなけれれば','議議会','説明','考えております考えております','ご協力力','令和8年2月30日','令和8年3月3日（水）','1,2,345円','1.2.3人','&AMP;','\u200b','\ufeff','\ufffd','😀','\ud800','語句','。','予算算案','議案案第','会会議','いただけけ','ご理解解'];
let errors=0,word=0,training=0;
for(let i=0;i<350;i++){const s=Array.from({length:1+rnd(90)},()=>vocab[rnd(vocab.length)]).join(rnd(2)?'':'\n');assert.deepEqual(err.detectErrors(s,{engine:'rust'}),ref.detectErrors(s));assert.deepEqual(err.detectErrors(s),ref.detectErrors(s));errors++;
 if(i<30&&!(/[\ud800]/.test(s))){const a=new Uint8Array(await err.makeWord(s).arrayBuffer()),b=new Uint8Array(await ref.makeWord(s).arrayBuffer());assert.deepEqual(a,b);word++;}
}
for(let i=0;i<40;i++){const s=('議会の予算案をご説明申し上げます。会議の委員会についてご確認ください。\n'+'資料を説明して質問させていただきます。\n').repeat(10+i);const a=err.seedOfficialTraining(s),b=ref.seedOfficialTraining(s);assert.deepEqual(a,b);training++;const item={text:a.text,sourceText:s,realTraining:true,trainingTargets:a.targets,ack:[],changes:[]};while(item.trainingTargets.length){const q=err.unresolvedErrors(item)[0];err.applyCorrection(item,q,q.suggestion);}assert.equal(item.text,s);assert.ok(err.exactTrainingMatch(item));}
for(const s of ['','😀\r\n\t議案','A&B< >','議会'.repeat(10000)]){assert.deepEqual(new Uint8Array(await err.makeWord(s).arrayBuffer()),new Uint8Array(await ref.makeWord(s).arrayBuffer()));word++;}
const measure=f=>{for(let i=0;i<5;i++)f();const a=Array.from({length:25},()=>{const t=performance.now();f();return performance.now()-t}).sort((a,b)=>a-b);return a[12];};
const sample=('議会の予算案と委員会のご説明申し上げます。令和8年3月3日（火）議案案第。\n').repeat(600);
const jsMs=measure(()=>ref.detectErrors(sample)),rustMs=measure(()=>err.detectErrors(sample,{engine:'rust'})),autoMs=measure(()=>err.detectErrors(sample));
console.log(JSON.stringify({markers:markers.length,pageCases,errors,word,training,jsMs,rustMs,autoMs,sampleUnits:sample.length,wasm:raw.length}));

// Mixed-case HTML entities, non-ASCII case equivalents, malformed surrogates and offsets.
let symbolCases=0,crcCases=0;
const symbolWords=['&amp;','&AMP;','&aMp;','&nBsP;','&QuOT;','&lt;','&Gt;','&unknown;','&AMp','&amp;amp;','\u200b','\u2060','\ufeff','\ufffd','😀','\ud800','İ','ſ','K','議案','1.2.3人','令和8年3月3日（水）'];
for(let i=0;i<500;i++){
 const s=Array.from({length:1+rnd(80)},()=>symbolWords[rnd(symbolWords.length)]).join(i%3?'':'\n');
 assert.deepEqual(err.detectErrors(s,{engine:'rust'}),ref.detectErrors(s));
 assert.deepEqual(err.detectErrors(s,{engine:'javascript'}),ref.detectErrors(s));
 assert.deepEqual(err.detectErrors(s),ref.detectErrors(s));
 symbolCases++;
}
for(let i=0;i<32;i++){
 const body=new TextEncoder().encode(('議事録😀'+i).repeat(i+1)),crc=engine.crc(body);
 assert.equal(inputCrc32(body),crc);assert.equal(verifyWordBody(body,crc),body);
 const damaged=body.slice();damaged[i%damaged.length]^=1;
 assert.throws(()=>verifyWordBody(damaged,crc),/CRC/);crcCases++;
}
const wordBytes=new Uint8Array(await err.makeWord('議会の議事録\n原本の本文😀').arrayBuffer());
const dv=new DataView(wordBytes.buffer),eocd=wordBytes.length-22;
let pos=dv.getUint32(eocd+16,true),foundBody=false;
for(let i=0;i<dv.getUint16(eocd+10,true);i++){
 const nl=dv.getUint16(pos+28,true),el=dv.getUint16(pos+30,true),cl=dv.getUint16(pos+32,true),name=new TextDecoder().decode(wordBytes.subarray(pos+46,pos+46+nl));
 if(name==='word/document.xml'){
  const off=dv.getUint32(pos+42,true),start=off+30+dv.getUint16(off+26,true)+dv.getUint16(off+28,true),body=wordBytes.subarray(start,start+dv.getUint32(pos+20,true)),crc=dv.getUint32(pos+16,true);
  assert.equal(verifyWordBody(body,crc),body);const copy=body.slice();copy[0]^=1;assert.throws(()=>verifyWordBody(copy,crc),/CRC/);foundBody=true;crcCases++;
 }
 pos+=46+nl+el+cl;
}
assert.ok(foundBody);
console.log(JSON.stringify({symbolCases,crcCases,parity:'0 differences'}));
