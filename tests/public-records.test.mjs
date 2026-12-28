import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const html=read('index.html').split('<!-- official files -->')[1].split('<!-- end official files -->')[0];
test('公式会議録の掲載順・自治体・形式とリンクを検証',()=>{
 const codes=[];
 for(const [,code,body] of html.matchAll(/<article data-source-code="(\d{5})">([\s\S]*?)<\/article>/g)){
  codes.push(code);
  const name=body.match(/<strong>([^<]+)<\/strong>/)[1];
  assert.match(name,code.startsWith('132')?/市議会$/:/[町村]議会$/);
  const formats=[...body.matchAll(/data-format="(Word|PDF)"><a class="pr-file" href="(https:\/\/[^"]+)"/g)];
  assert.ok(formats.length>0);
  assert.equal(formats.length,new Set(formats.map(m=>m[1])).size);
  for(const [,fmt,url] of formats){
   assert.ok(new URL(url).hostname.endsWith('.jp'));
   assert.ok(body.includes('>'+fmt+'</a>'));
  }
 }
 assert.deepEqual(codes,[...new Set(codes)].sort());
 assert.ok(codes.includes('47350')&&codes.some(c=>c.startsWith('132')));
 assert.equal(html.match(/class="pr-file"/g).length,read('公開会議録.csv').trim().split('\n').length-1);
});
