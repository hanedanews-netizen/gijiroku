import assert from 'node:assert/strict'
import {fold,parse} from '../47328/research.mjs'
import decisions from '../47328/decisions.mjs'
import readings from '../47328/readings.mjs'
import ledger from '../47328/history.mjs'
const match=(q,s)=>parse(q)(w=>s.includes(w))
assert.equal(match('(保育 OR 学校) AND 予算 NOT 補正','学校の予算'),true)
assert.equal(match('(保育 OR 学校) AND 予算 NOT 補正','学校の補正予算'),false)
assert.equal(match('保育 OR 学校 AND 予算','保育'),true)
assert.equal(match('"NOT" AND 議','NOT議'),true)
for(let expr of ['(','A OR','(B))','"abc','()'])assert.throws(()=>parse(expr))
assert.equal(fold('髙﨑　旧國 申込み 取り扱い 第十二号'),fold('高崎 舊国 申込 取扱 第１２号'))
assert.equal(Object.keys(readings).length,16)
assert.equal(Object.keys(ledger.days).length,86)
assert.equal(decisions.flatMap(x=>x[2]).length,124)
for(let [id,url,rows,hash] of decisions){
 assert.equal(new URL(url).hostname,'www.vill.nakagusuku.okinawa.jp')
 assert.match(hash,/^[a-f0-9]{64}$/)
 assert.equal(rows.length,new Set(rows.map(r=>r[0])).size)
 for(let [n,d,s,p] of rows){assert.ok(s&&p>=1);assert.match(n,/第\d+号$/)}
}
