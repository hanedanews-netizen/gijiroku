import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import registry from '../assets/council-registry.mjs';
import {identify} from '../assets/council-identity.mjs';
import {COUNCILS,standalone} from '../assets/demo-state.mjs';

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const html=read('update-demo/index.html');
const options=[...html.matchAll(/<option value="(\d{5})">/g)].map(m=>m[1]);
const links=JSON.parse(read('update-demo/demo.js').match(/const trialPages=(\{[^;]+\});/)[1]);
const home=read('index.html').split('id="all-councils"')[1];
test('議会コード、ホスト、選択欄に重複がない',()=>{
 assert.equal(options.length,new Set(options).size);
 assert.equal(new Set(Object.values(registry.hosts)).size,Object.keys(registry.hosts).length);
 assert.equal(options.length,200);
 for(const code of options)assert.ok(COUNCILS[code]);
 assert.equal(Object.keys(links).length,120);
});
for(const [code,url] of Object.entries(links)){
 const [pref,name]=registry.areas[code];
 test(pref+name+'の公式案内と登録先照合',()=>{
  assert.ok(standalone(code));
  assert.ok(options.includes(code));
  assert.equal(new URL(url).hostname,registry.hosts[code]);
  const card=home.split('</article>').find(x=>x.includes('?council='+code+'"'));
  assert.ok(card.replaceAll('&amp;','&').includes('href="'+url+'"')&&card.includes(name+'議会'));
  const text=pref+name+'議会定例会会議録';
  assert.equal(identify({code,url,text}).status,'pass');
  assert.equal(identify({code,url:'https://www.town.haebaru.lg.jp/',text}).status,'reject');
 });
}

test('掲載議会一覧は都道府県コード順・自治体コード順で全件を掲載する',()=>{
 const page=read('index.html');
 const sections=page.split('<details class="area">').slice(1).filter(s=>s.includes('data-council='));
 const expected=Object.keys(registry.hosts).sort();
 assert.deepEqual(sections.map(x=>x.match(/data-listed="(\d{2})/)[1]),[...new Set(expected.map(c=>c.slice(0,2)))]);
 const listed=[];
 for(const section of sections){
  const region=section.match(/data-listed="(\d{2})/)[1];
  for(const [,code,body] of section.matchAll(/<article [^>]*data-council="(\d{5})">([\s\S]*?)<\/article>/g)){
   listed.push(code);
   assert.equal(code.slice(0,2),region);
   const [pref,name]=registry.areas[code];
   assert.ok(body.includes('>'+pref+' '+code+'<')&&body.includes('>'+name+'議会<'));
   assert.ok(body.includes('href="archive120/index.html?council='+code+'"'));
   assert.ok(body.includes('href="update-demo/index.html?council='+code+'"'));
  }
 }
 assert.deepEqual(listed,expected);
});

test('全議会の掲載期間と会議種別を収録台帳に照合する',()=>{
 const kinds=JSON.parse(read('archive120/会議種別.json'));
 const rows=JSON.parse(read('archive120/catalog.js').split(';\nconst directory=')[0].slice('const catalog='.length));
 assert.deepEqual(Object.keys(kinds).sort(),rows.map(r=>r[0]));
 for(const [code,pref,name,url,...counts] of rows){
  const card=home.split('data-council="'+code+'">')[1].split('</article>')[0];
  const years=counts.flatMap((n,i)=>n?[2021+i]:[]);
  const span=years.length>1&&years.at(-1)-years[0]+1===years.length?years[0]+'～'+years.at(-1):years.join('・');
  assert.ok(card.includes('掲載期間</b> '+span+'年'),code);
  assert.ok(card.includes('掲載内容</b>')&&kinds[code].length);
  for(const kind of kinds[code])assert.ok(card.includes('<span>'+kind+'</span>'),code);
 }
});
