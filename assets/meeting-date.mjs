// Check dates from the meeting heading. Do not use filenames or publication dates.
export function inspectDate({year,title='',text='',date=''}) {
 const flat=s=>String(s).normalize('NFKC').replace(/\s+/g,'')
 const iso=(y,m,d)=>{
  const v=[Number(y),String(+m).padStart(2,'0'),String(+d).padStart(2,'0')].join('-')
  const dt=new Date(v+'T00:00:00Z')
  return Number.isFinite(+dt)&&dt.toISOString().slice(0,10)===v?v:null
 }
 const errors=[],issues=[]
 function dates(s,heading){
  const out=[]
  for(const m of flat(s).replace(/令(?=\d+年)/g,"令和").matchAll(/(?:(令和|平成)?(\d{1,4}|元)年)?(\d{1,2})月(\d{1,2})日(?:\(([日月火水木金土])(?:曜(?:日)?)?\))?|((?:19|20)\d{2})[-/](\d{1,2})[-/](\d{1,2})/g)){
   if(heading&&!m[2]&&!m[6])continue
   const y=m[6]||(!m[2]?year:({令和:2018,平成:1988}[m[1]]||0)+(m[2]==='元'?1:+m[2]))
   const value=iso(y,m[3]||m[7],m[4]||m[8])
   if(!value){errors.push('存在しない日付 '+m[0]);continue}
   if(m[5]&&'日月火水木金土'[new Date(value+'T00:00:00Z').getUTCDay()]!==m[5])errors.push('曜日が一致しません '+m[0])
   out.push(value)
  }
  return [...new Set(out)]
 }
 const labels=dates(title,false),header=flat(text).slice(0,260).split(/(?:日程第1|第1議案|出席議員|出席委員|【委員】|○議長)/)[0]
 const body=dates(header,true)
 if(date&&(!/^\d{4}-\d\d-\d\d$/.test(date)||iso(...date.split('-'))!==date))errors.push('登録日が不正です')
 const target=date||labels[0]
 if(target&&+target.slice(0,4)!==+year)errors.push('登録年と開催年が異なります')
 if(date&&labels.length===1&&date!==labels[0])errors.push('表題と開催日が異なります')
 if(target&&body.length&&target!==body[0]&&!(labels.length===1&&body.includes(target)))errors.push('原本冒頭の開催日候補 '+body[0]+' と登録日 '+target+' が異なります')
 if(!target&&body.length&&+body[0].slice(0,4)!==+year)errors.push('原本冒頭の年と登録年が異なります')
 if(!target&&body.length)issues.push('表題に単一の開催日なし')
 if(!body.length)issues.push('原本冒頭に年月日の明記なし')
 if(body.length>1)issues.push('複数の日付を含む資料')
 return {errors,issues,labels,body,status:errors.length?'review':!body.length?'unknown':!target?'heading':body.length>1?'multiple':'match'}
}
