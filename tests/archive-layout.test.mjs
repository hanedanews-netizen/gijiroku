import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {cleanPages,blocks,excerpt} from '../archive120/layout.mjs';

const raw=JSON.parse(gunzipSync(readFileSync(new URL('../archive120/47328.bin',import.meta.url)))).find(r=>r[1].includes('第1回中城村議会臨時会')&&r[1].includes('1月23日'))[4];
const text=cleanPages(raw),layout=blocks(text),tables=layout.filter(b=>b.rows).map(b=>b.rows);
assert.doesNotMatch(text,/─ *\d+ *─/);
assert.match(excerpt(raw.slice(0,120)),/^令和.*招集年月日/);
assert.equal(layout.map(b=>b.text??b.rows.flat().join('')).join('').replace(/\s/g,''),text.replace(/\s/g,''));
assert.equal(tables[0][0][0],'招集年月日');
assert.equal(tables[0][4][0],'閉会');
assert.deepEqual(tables[1][0],['議席番号','氏名','議席番号','氏名']);
assert.equal(tables[1].length,9);
assert.equal(tables.find(t=>t[0][0]==='日程').length,11);
assert.equal(cleanPages('ー１－\n発言\n－２－\n続き'),'発言\n続き');
for(const sample of ['1\n2\n3','─ 1 ─\n─ 2 ─','議案─ 2 ─','─ 1 ─\n本文\n─ 3 ─'])assert.equal(cleanPages(sample),sample);

const roster=blocks('出席議員\n議席番号 氏 名 議席番号 氏 名\n１番 田 中 太 郎 ２番 金 城 花 子\n３番 佐 藤 次 郎 ４番 欠 員');
assert.equal(roster.find(t=>t.header).rows[2][2],'４番');
assert.equal(blocks('日程第１ 署名議員の指名\n日程第２ 会期の決定\n日程第３ 予算審議')[0].rows.length,3);
assert.equal(blocks('副\n議\n長')[0].text,'副議長');
assert.equal(blocks('地域の交通計画に関し\nましてご説明します。')[0].text,'地域の交通計画に関しましてご説明します。');
assert.equal(blocks('○議長 発言します。\n○町長 回答します。')[0].text.split('\n').length,2);
const numbered=[1,2,3].map(n=>'本文'.repeat(80)+'\n\n'+n+'\n').join('');
assert.doesNotMatch(cleanPages(numbered),/\d/);
assert.equal(cleanPages('1\n議案\n2\n報告\n3\n確認'),'1\n議案\n2\n報告\n3\n確認');
for(const [path,pattern] of [
 ['archive120/index.html',/type="module" src="search\.js/],
 ['archive120/search.js',/appendLayout\(body,d\.body\)/],
 ['archive120/search.js',/body:cleanPages\(body\)/],
 ['assets/demo-reader.mjs',/appendLayout\(span,/],
 ['assets/meeting-library.js',/appendLayout\(box,x\.s\)/],
 ['assets/meeting-library.js',/speeches\(cleanPages\(b\)\)/],
 ['13208/index.html',/assets\/meeting-library\.js/],
 ['13220/index.html',/assets\/meeting-library\.js/]
])assert.match(readFileSync(new URL('../'+path,import.meta.url),'utf8'),pattern,path);
const single='議会会議録\n'+'長い発言です。'.repeat(200)+'\n－８－\n○議長 休憩します。';
assert(!cleanPages(single).includes('－８－'));
assert.equal(cleanPages('議案第１号\n予算額は－８－と表記する。'),'議案第１号\n予算額は－８－と表記する。');
