// Common PDF pagination normalization. Source bytes and source page text are never overwritten.
// Only remove isolated page markers with strong layout/sequence evidence.
const DIG='[0-9０-９]', DASH='[-－―ー‐−–—ｰ一─━]';
const numberOf=s=>Number(s.normalize('NFKC').replace(/\s/gu,''));
function classify(raw){
 const s=raw.trim();let m;
 if((m=s.match(new RegExp('^'+DASH+'+\\s*('+DIG+'(?:\\s*'+DIG+'){0,4})\\s*'+DASH+'+$','u'))))return {style:'dash',n:numberOf(m[1])};
 if((m=s.match(/^([0-9０-９]{1,5})\s*[／/]\s*([0-9０-９]{1,5})$/u))){const n=numberOf(m[1]),total=numberOf(m[2]);return n>=1&&n<=total?{style:'counter',n,total}:null;}
 if((m=s.match(/^(?:[Pp](?:age)?\.?\s*([0-9０-９]{1,5})|([0-9０-９]{1,5})\s*(?:ページ|頁))$/u)))return {style:'label',n:numberOf(m[1]||m[2])};
 if((m=s.match(/^[（(]\s*([0-9０-９]{1,5})\s*[）)]$/u)))return {style:'paren',n:numberOf(m[1])};
 if((m=s.match(/^([0-9０-９]{1,5})$/u)))return {style:'bare',n:numberOf(m[1])};
 return null;
}
const titleHeader=s=>/^(?:令和\s*[0-9０-９]+\s*年|平成\s*[0-9０-９]+\s*年|20[0-9０-９]{2}年).*(?:議会|委員会|会議録)/u.test(s)&&s.length<=120;
const speech=/^\s*[○〇◯●]\s*(?:[^\s]{0,24}(?:議長|議員|委員長|委員|村長|町長|市長|教育長|課長|部長|主幹|局長|次長|係長|室長|参事|参与|長)|[0-9０-９]{1,3}番)(?:[\s（(]|$)/mu;
const structural=/^(?:[\s　]|[○〇◯●◎◇◆■□]|(?:議事日程|日程第|開会|開議|休憩|再開|散会|閉会|出席議員|欠席議員|会議録|議会事務局|議案第|承認第|認定第|報告第|請願第|陳情第|第\s*[0-9０-９一二三四五六七八九十]+\s*[号項節条章]|記\s*$)|[（(][0-9０-９一二三四五六七八九十]+[）)]|[0-9０-９]+[.．、])/u;
const priorStructural=/^(?:\s*[○〇◯●◎◇◆■□]|\s*(?:日程第|議事日程|議案第|承認第|認定第|報告第|請願第|陳情第|出席議員|欠席議員))/u;
const speakerHasBody=/^\s*[○〇◯●][^\r\n（(]{1,40}[（(][^）)\r\n]{1,40}[）)]\s*\S/u;
const completeSentence=/[。！？!?][」』）)】]*$/u;

export function joinPdfPages(pages){
 const parts=[];let prevLine='',seenSpeech=false,canJoin=false,joined=0;
 for(const p of pages){
  const t=String(p.text??'').replace(/^(?:[ \t　]*\r?\n)+/u,'').trimEnd();
  if(!t){
   if(p.status==='missing'){parts.push((parts.length?'\n':'')+'［文字情報を確認できない箇所：公式原本をご確認ください］');seenSpeech=false;}
   canJoin=false;prevLine='';continue;
  }
  const first=t.split(/\r?\n/,1)[0];
  const join=canJoin&&!p.forceBreakBefore&&seenSpeech&&!structural.test(first)&&!completeSentence.test(prevLine.trimEnd())&&(!priorStructural.test(prevLine)||speakerHasBody.test(prevLine)||prevLine.trim().length>=20);
  if(parts.length){parts.push(join?'':'\n');if(join)joined++;}
  parts.push(t);prevLine=t.slice(t.lastIndexOf('\n')+1);canJoin=true;
  if(speech.test(t))seenSpeech=true;
 }
 return {text:parts.join(''),joined};
}

export function normalizePdfPages(input){
 const pages=input.map((p,i)=>({...p,number:Number.isInteger(p.number)?p.number:i+1,text:String(p.text??'')}));
 const lineSets=pages.map(p=>p.text.split(/\r?\n/));
 const headerFrequency=new Map();
 for(const lines of lineSets){const first=lines.find(l=>l.trim())?.trim();if(first&&titleHeader(first))headerFrequency.set(first,(headerFrequency.get(first)||0)+1);}
 const groups=new Map(),candidates=[];
 for(let i=0;i<pages.length;i++){
  const p=pages[i],lines=lineSets[i],nonempty=lines.flatMap((l,j)=>l.trim()?[j]:[]);
  if(!nonempty.length||p.status==='missing')continue;
  const first=nonempty[0],last=nonempty.at(-1),header=lines[first].trim();
  const indexSet=new Set([first,last,...(Array.isArray(p.marginLines)?p.marginLines.filter(j=>Number.isInteger(j)&&j>=0&&j<lines.length):[])]);
  const second=nonempty[1];
  if(second!==undefined&&headerFrequency.get(header)>=2&&classify(lines[second])?.style==='counter')indexSet.add(second);
  for(const j of indexSet){
   const c=classify(lines[j]);if(!c)continue;
   const side=j===first?'first':j===last?'last':j===second?'second':'margin';
   const margin=Array.isArray(p.marginLines)&&p.marginLines.includes(j);
   const key=[c.style,c.n-p.number,c.total??'',side==='second'?'second':'edge'].join('|');
   const item={...c,i,j,side,margin,key,header:side==='second'&&headerFrequency.get(header)>=2?header:null};
   candidates.push(item);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);
  }
 }
 const evidence=new Map();
 for(const [key,items] of groups){
  const ids=[...new Set(items.map(x=>x.i))].sort((a,b)=>a-b);
  const adjacent=ids.slice(1).filter((n,i)=>n===ids[i]+1).length;
  evidence.set(key,{count:ids.length,adjacent,margin:items.every(x=>x.margin),ids});
 }
 const removed=[],uncertain=[],headersSeen=new Set(),deleted=lineSets.map(()=>new Set());
 // Process in source page order so that a repeated running header is retained once.
 for(const c of candidates){
  const ev=evidence.get(c.key),p=pages[c.i];
  const isBoundary=c.side==='first'||c.side==='last';
  const sequence=ev.count>=3&&ev.adjacent>=2;
  const shortSequence=ev.count>=2&&ev.adjacent>=1&&ev.count===pages.length&&(c.style==='counter'||c.style==='label'||ev.margin);
  const counterExact=c.style==='counter'&&c.total===pages.length&&c.n===c.i+1&&(ev.count>=2||c.margin);
  const clearDash=c.style==='dash'&&isBoundary;
  // Bare/parenthesized numbers need a repeated sequence; a single isolated number is never removed.
  const accepted=clearDash||sequence||shortSequence||counterExact||(c.style==='label'&&c.margin);
  if(!accepted){uncertain.push({page:p.number,line:c.j+1,style:c.style});continue;}
  if(deleted[c.i].has(c.j))continue;
  deleted[c.i].add(c.j);removed.push({page:p.number,line:c.j+1,style:c.style});
  if(c.header){
   const h=lineSets[c.i].findIndex(l=>l.trim()===c.header);
   if(headersSeen.has(c.header)&&h>=0){deleted[c.i].add(h);removed.push({page:p.number,line:h+1,style:'running-header'});}
   headersSeen.add(c.header);
  }
 }
 const cleaned=pages.map((p,i)=>({...p,text:lineSets[i].map((l,j)=>deleted[i].has(j)?'':l).join('\n')}));
 return {pages:cleaned,...joinPdfPages(cleaned),removed,uncertain};
}

// Keep the existing PDF.js text reading order. Record only lines whose every
// text item is in the page's top/bottom margin as extra layout evidence.
export function pdfItemsToPage(number,items,viewport){
 let text='',line=0;const meta=new Map();
 for(const item of items){
  if(typeof item.str!=='string')continue;
  const raw=item.str,part=raw+(item.hasEOL?'\n':' ');
  let inMargin=false;
  if(item.transform?.length>=6&&viewport?.convertToViewportPoint&&Number.isFinite(viewport.height)){
   const [,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
   const edge=Math.min(55,viewport.height*.075);
   inMargin=Number.isFinite(y)&&(y<=edge||y>=viewport.height-edge);
  }
  for(const chunk of part.split(/(\n)/u)){
   if(chunk==='\n'){line++;continue;}
   if(chunk.trim()){const prior=meta.get(line);meta.set(line,prior===undefined?inMargin:prior&&inMargin);}
  }
  text+=part;
 }
 return {number,status:'text',text,marginLines:[...meta].filter(([,v])=>v).map(([n])=>n)};
}
