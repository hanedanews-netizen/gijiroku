import assert from 'node:assert/strict';
import {normalizePdfPages} from '../assets/pdf-page-normalizer.mjs';
import {inspectUnknown,validateRule} from '../assets/pagination-rule-engine.mjs';
import {PAGINATION_RULES} from '../assets/pagination-rule-registry.mjs';
const f=(nums,prefix='1-',layout=true)=>nums.map((n,i)=>({number:i+1,status:'text',text:'○議長 発言の途中\n'+prefix+n,marginLines:layout?[1]:[],lineLayout:layout?{0:{x0:.1,x1:.9,y0:.5,y1:.52},1:{x0:.48,x1:.52,y0:.95,y1:.96}}:{}}));
let p=f([1,2,3,4]);
let n=normalizePdfPages(p,{rules:[]});assert.equal(n.uncertain.length,4);assert.equal(n.removed.length,0);
n=normalizePdfPages(p);assert.equal(n.removed.length,4);assert.equal(n.uncertain.length,0);
assert.equal(normalizePdfPages(f([1,2])).removed.length,0);
assert.equal(normalizePdfPages(f([1,3,5])).removed.length,0);
assert.equal(normalizePdfPages(f([1,2,3],'1-',false)).removed.length,0);
assert.equal(normalizePdfPages(f([1,2,3],'2026-')).removed.length,3); // with actual repeated isolated page geometry
p=f([1,2,3]);for(const q of p){q.lineLayout[1].y0=.7;q.lineLayout[1].y1=.72;}
assert.equal(normalizePdfPages(p).removed.length,0); // body values
p=f([1,2,3]);for(const q of p){q.lineLayout[0].y0=.925;q.lineLayout[0].y1=.943;}
assert.equal(normalizePdfPages(p).removed.length,0); // nearby body/table line
p=f([1,2,3]);p[1].lineLayout[1].y0=.02;p[1].lineLayout[1].y1=.03;
assert.equal(normalizePdfPages(p).removed.length,0);
p=f([1,2,3]);p[1].text+='\n1-2';p[1].lineLayout[2]={x0:.48,x1:.52,y0:.02,y1:.03};p[1].marginLines.push(2);
assert.equal(normalizePdfPages(p).removed.length,3); // a separately placed header is not the footer and is preserved
assert.equal(normalizePdfPages([{number:1,text:'会議\n1-1'},{number:2,text:'本文\n1-2'},{number:3,text:'本文\n1-3'}],{word:true}).removed.length,0);
assert.throws(()=>validateRule({...PAGINATION_RULES[0],literals:['','.*','']}),/Invalid/);
console.log('PASS unknown-candidate preservation, learned sequence, layout/gap/side/no-layout, Word, invalid registry guard');
