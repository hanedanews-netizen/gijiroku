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
