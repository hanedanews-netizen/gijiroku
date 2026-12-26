import test from 'node:test';
import assert from 'node:assert/strict';
import {identify} from '../assets/council-identity.mjs';
import owners from '../assets/source-owners.mjs';
import registry from '../assets/council-registry.mjs';
const check=(opts,expected)=>assert.equal(identify({code:'27381',url:'https://www.town.taishi.osaka.jp/a',text:'令和9年大阪府南河内郡太子町議会定例会',...opts}).status,expected);
test('new year and ambiguous titles',()=>{
 check({},'pass');check({text:'太子町議会'},'review');check({text:'兵庫県揖保郡太子町議会'},'reject');check({pref:'兵庫県'},'reject');check({code:'00000'},'review');
 check({mode:'demo',text:'太子町議会'},'review');
 check({url:'https://www.town.taishi.osaka.jp.example.org/'},'reject');
 check({code:'32202',url:'https://ssp.kaigiroku.net/tenant/hamada/MinuteView.html?tenant_id=262&tenant_id=21',text:'浜田市議会'},'reject');
});
test('opposite Taishi municipality',()=>{
 let n=0;
 for(const [sha,id] of Object.entries(owners))if(['27381','28464'].includes(id)){
  const code=id==='27381'?'28464':'27381';
  check({code,sha,url:'https://'+registry.hosts[code]+'/',text:'太子町議会'},'reject');n++;
 }
 assert.ok(n>0);
});
