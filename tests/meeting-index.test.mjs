import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {identity,restore} from '../assets/meeting-index.mjs'
import {fileURLToPath} from 'node:url'
import {mkdirSync} from 'node:fs'
const stage=mkdtempSync(join(tmpdir(),'meet-test-')),folder=join(stage,'registered')
mkdirSync(folder)
const hash=x=>createHash('sha256').update(x).digest('hex')
const run=(...args)=>execFileSync(process.execPath,[fileURLToPath(new URL('../tools/build-meeting-index.mjs',import.meta.url)),'99999','--registered',stage,...args],{encoding:'utf8',stdio:'pipe'})
const data=()=>JSON.parse(gunzipSync(readFileSync(join(folder,'99999-meeting-index.gz'))))
function row(title,body){
 const source=hash(body),raw=JSON.stringify({format:'word',source,pages:[{number:1,text:'○議長（試験太郎）　'+body+'。'}]})
 const payload=hash(raw)
 writeFileSync(join(folder,payload+'.json'),raw)
 return {id:source.slice(0,24),title:'2021年4月1日 '+title,year:2021,code:'99999',payload,sha256:source}
}
function write(...rows){writeFileSync(join(folder,'catalog.json'),JSON.stringify(rows))}
try{
 let a=row('本会議','子育てについて'),b=row('総務常任委員会','道路について'),c=row('予算特別委員会','財政について')
 write(a,b);assert.match(run(),/built: 2/);assert.match(run(),/reused: 2/)
 write(a,b,c);assert.throws(()=>run('--check'));assert.match(run(),/built: 1, reused: 2/)
 assert.equal(new Set([a,b,c].map(x=>identity(x).scope)).size,3)
 assert.equal(identity(a).family,'plenary');assert.equal(identity(c).committee,'予算特別委員会')
 let next=row('本会議','防災について');write(next,b,c);assert.match(run(),/built: 1, reused: 2, removed: 1/)
 assert(!data().records[a.id]);assert(restore(next,data().records[next.id]).postings.has('防災'))
 write(b,c);assert.match(run(),/built: 0, reused: 2, removed: 1/);run('--check')
}finally{rmSync(stage,{recursive:true,force:true})}
