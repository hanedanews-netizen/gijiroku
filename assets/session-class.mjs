import evidence from './meeting-evidence.mjs'
export function revise(r){
 const v=evidence[r.id]
 if(v?.corrected&&r.title!==v.corrected){r.sourceTitle=r.title;r.title=v.corrected}
 if(v?.actual)r.actualDate=v.actual
 if(v?.warning)r.dateWarning=v.warning
 if(v?.duplicate)r.dateWarning='市の一覧では7月2日、PDFは7月15日です。同じ会議を二重に集計しないよう検索結果から除いています。'
 return r
}
export const distinct=r=>!evidence[r.id]?.duplicate
export function committeeName(r){
 const v=evidence[r.id]?.panel||r.committeeName||r.committee
 if(v)return v==='全員協議会'?'':v
 let title=(r.title||'').normalize('NFKC').replace(/\s/g,'')
 if(/全員協議会/.test(title.split('委員会')[0]))return ''
 const hit=title.match(/^.*?委員会/)
 if(!hit)return ''
 let name=hit[0].replace(/^.*?(?:定例会議?|臨時会議?)(?:\d+月会議)?/,'').replace(/^.*(?:\d+月\d+日|第\d+回|(?:令和|平成)?\d+年度?)/g,'')
 name=name.replace(/^.*?\d+月(?:会議)?/,'').replace(/^[(「【]+/,'').replace(/(?:令和|平成)\d+年度?|各会計/g,'').replace(/^[度・]/,'').replace(/[(「【]+$/,'').replace('進推特別','推進特別')
 return name==='委員会'?'名称未確認':name
}
export function category(r){
 if(committeeName(r))return '委員会'
 if(/全員協議会/.test([r.title,r.kind,r.committeeName,r.committee].join(' ')))return '全員協議会'
 return evidence[r.id]?.family||r.kind||['臨時会','定例会','本会議','審査会'].find(t=>r.title.includes(t))||'会議録'
}
export function accepts(r,value){
 if(!value)return true
 const type=category(r)
 if(value==='本会議')return ['定例会','臨時会','本会議'].includes(type)||!!evidence[r.id]?.mixed
 if(value.startsWith('委員会/'))return committeeName(r)===value.slice(4)
 return type===value||!!evidence[r.id]?.mixed&&r.title.includes(value)
}
export function kindOptions(select,rows){
 select.replaceChildren()
 for(const k of ['','本会議','定例会','臨時会','委員会','全員協議会','会議録','審査会','目次']){
  if(k&&!rows.some(r=>accepts(r,k)))continue
  select.add(new Option(k==='委員会'?'委員会（すべて）':k||'すべて',k))
 }
 let names=[...new Set(rows.map(committeeName).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ja'))
 if(names.length){
  const group=document.createElement('optgroup');group.label='委員会別'
  for(let n of names)group.append(new Option(n,'委員会/'+n))
  select.append(group)
 }
}
export function sessionLabel(r){
 const panel=committeeName(r)
 return panel?(evidence[r.id]?.mixed?'本会議・':'')+panel:category(r)
}
