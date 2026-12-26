import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectDate} from '../assets/meeting-date.mjs'
import {accepts,category,committeeName,revise} from '../assets/session-class.mjs'
test('council conference and committee filters are disjoint',()=>{
 const r={title:'2021年 全員協議会7月1日',kind:'委員会'}
 assert.equal(category(r),'全員協議会')
 assert(!accepts(r,'委員会'))
 assert(accepts(r,'全員協議会'))
})
test('committee labelled with start after a conference remains a committee',()=>{
 let r={title:'2021年 議会運営委員会9月29日(2)(本会議、全員協議会終了後)'}
 assert.equal(committeeName(r),'議会運営委員会')
 assert(accepts(r,'委員会/議会運営委員会'))
 assert(!accepts(r,'全員協議会'))
})
test('regular session budget committee has separate search results',()=>{
 const r={title:'令和４年９月定例会議 予算決算委員会 09月20日－03号'}
 assert(accepts(r,'委員会/予算決算委員会'))
 assert(!accepts(r,'本会議'))
 assert(!accepts(r,'定例会'))
})
test('nonexistent dates are held including non-leap February',()=>{
 for(const title of ['令和6年0月30日','2024年4月31日','2023-02-29'])assert(inspectDate({year:2024,title}).errors.length)
 assert.equal(inspectDate({year:2024,title:'令和6年2月29日',text:'令和６年２月２９日（木）'}).status,'match')
})
test('registration compares the heading, calendar and operator date',()=>{
 const v={title:'特別委員会',year:2026,text:'令和8年3月5日（木）'}
 assert.equal(inspectDate({...v,date:'2026-03-05'}).status,'match')
 assert.equal(inspectDate({...v,date:'2026-03-06'}).status,'review')
 assert.equal(inspectDate({...v,text:'令和8年3月5日（金）'}).status,'review')
 assert.equal(inspectDate({...v,text:''}).status,'unknown')
})
test('Hamada source correction leaves original title available',()=>{
 let r=revise({id:'fb11ef48ef8624b107ab',title:'2024年0月30日 議会改革推進特別委員会（要点記録）'})
 assert.match(r.title,/2024年3月4日/)
 assert.match(r.sourceTitle,/0月30日/)
})
