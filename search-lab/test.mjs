import assert from 'node:assert/strict';
import {build,search,resolveSpeaker} from './speaker-search.mjs';
const source='https://example.invalid/roster', rosterSource=source;
const a=(label,extra={})=>({label,kind:'full',from:'2023-01-01',to:'2026-01-01',verified:true,source,...extra});
const people=[{id:'A',name:'試験太郎',aliases:[a('試験太郎'),a('試験',{kind:'surname',scope:'committee',committee:'総務',completeRoster:true,rosterSource})]},{id:'B',name:'試験花子',aliases:[a('試験花子'),a('試験',{kind:'surname',scope:'committee',committee:'福祉',completeRoster:true,rosterSource}),a('試験',{kind:'surname',scope:'committee',committee:'総務',from:'2025-01-01',completeRoster:true,rosterSource})]}];
const row=(id,speaker,scope,committee,date,body,role='議員')=>({id,speaker,scope,committee,date,body,role});
const rows=[row('1','試験太郎','plenary','','2024-04-01','学校給食費について'),row('2','試験','committee','総務','2024-05-01','学校給食費について','委員長'),row('3','試験','committee','福祉','2024-05-01','学校給食費について','委員'),row('4','試験','committee','総務','2025-05-01','学校給食費について','委員'),row('5','試験','committee','総務','2026-05-01','補正予算について','委員'),row('6','試験太郎','plenary','','2024-06-01','学校財政給食について')];
const idx=build(rows,people);
assert.deepEqual(idx.records.map(r=>r.identity.personId),['A','A','B',null,null,'A']);
assert.equal(idx.records[3].identity.status,'ambiguous');
assert.equal(idx.records[4].identity.status,'unresolved');
assert.equal(resolveSpeaker(row('7','試験','plenary','','2024-01-01','本文'),people).personId,null);
assert.equal(resolveSpeaker(rows[1],[{...people[0],aliases:[a('試験',{kind:'surname',scope:'committee',committee:'総務'})]}]).personId,null);
let n=0;for(let personId of ['','A','B'])for(let term of ['','学','学校','給食費','学校給食費','存在しない','学校財政給食'])for(let scope of ['','plenary','committee'])for(let includeUnresolved of [false,true]){
 const q={personId,term,scope,includeUnresolved},expected=search(idx,{...q,method:'scan'}).hits.map(r=>r.id);
 for(let method of ['bigram','trigram','auto']){assert.deepEqual(search(idx,{...q,method}).hits.map(r=>r.id),expected);n++;}
}
assert.deepEqual(search(idx,{personId:'A',term:'学校給食費'}).hits.map(r=>r.id),['1','2']);
assert.deepEqual(search(idx,{personId:'A',term:'学校給食費',includeUnresolved:true}).hits.map(r=>r.id),['1','2','4']);
console.log('PASS: '+n+' differential checks + identity and ambiguity checks');
export {rows,people};
