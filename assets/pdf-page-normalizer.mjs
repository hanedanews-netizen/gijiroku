import {rustMarkers} from './rust-text.mjs?v=2';
import {inspectUnknown} from './pagination-rule-engine.mjs?v=20261224-cross1';
import {PAGINATION_RULES} from './pagination-rule-registry.mjs?v=20261224-cross1';
// Common PDF pagination normalization. Source bytes and source page text are never overwritten.
// Only remove isolated page markers with strong layout/sequence evidence.
const DIG='[0-9０-９]', DASH='[-－―ー‐−–—ｰ一─━]';
const numberOf=s=>Number(s.normalize('NFKC').replace(/\s/gu,''));
export function classify(raw){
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

export function normalizePdfPages(input,{decisions=[],word=false,rules=PAGINATION_RULES}={}){
 const pages=input.map((p,i)=>({...p,number:Number.isInteger(p.number)?p.number:i+1,text:String(p.text??'')}));
 const lineSets=pages.map(p=>p.text.split(/\r?\n/));
 const headerFrequency=new Map();
 for(const lines of lineSets){const first=lines.find(l=>l.trim())?.trim();if(first&&titleHeader(first))headerFrequency.set(first,(headerFrequency.get(first)||0)+1);}
 const markerKeys=[],markerLines=[];
 for(let i=0;i<pages.length;i++){const p=pages[i],ls=lineSets[i],ne=ls.flatMap((l,j)=>l.trim()?[j]:[]);if(!ne.length||p.status==='missing')continue;
  for(const j of new Set([ne[0],ne.at(-1),ne[1],...(Array.isArray(p.marginLines)?p.marginLines.filter(j=>Number.isInteger(j)&&j>=0&&j<ls.length):[])])){if(j!==undefined){markerKeys.push(i+':'+j);markerLines.push(ls[j]);}}}
 const accelerated=rustMarkers(markerLines), markerMap=accelerated===null?null:new Map(markerKeys.map((k,i)=>[k,accelerated[i]]));
 const classifyAt=(i,j)=>markerMap?.has(i+':'+j)?markerMap.get(i+':'+j):classify(lineSets[i][j]);
 const groups=new Map(),candidates=[];
 for(let i=0;i<pages.length;i++){
  const p=pages[i],lines=lineSets[i],nonempty=lines.flatMap((l,j)=>l.trim()?[j]:[]);
  if(!nonempty.length||p.status==='missing')continue;
  const first=nonempty[0],last=nonempty.at(-1),header=lines[first].trim();
  const indexSet=new Set([first,last,...(Array.isArray(p.marginLines)?p.marginLines.filter(j=>Number.isInteger(j)&&j>=0&&j<lines.length):[])]);
  const second=nonempty[1];
  if(second!==undefined&&headerFrequency.get(header)>=2&&classifyAt(i,second)?.style==='counter')indexSet.add(second);
  for(const j of indexSet){
   const c=classifyAt(i,j);if(!c)continue;
   const side=j===first?'first':j===last?'last':j===second?'second':'margin';
   const margin=Array.isArray(p.marginLines)&&p.marginLines.includes(j);
   const key=[c.style,c.n-p.number,c.total??'',c.style==='counter'?'counter':side==='second'?'second':'edge'].join('|');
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
 const removed=[],uncertain=[],retained=[],headersSeen=new Set(),deleted=lineSets.map(()=>new Set());
 const decisionMap=new Map(decisions.map(d=>[d[0]+':'+d[1],d]));
 const tocPages=lineSets.map(lines=>lines.filter(l=>/[.…・·]{6,}/u.test(l)).length>=3);
 const tablePages=lineSets.map(lines=>lines.filter(l=>/^\s*[0-9０-９,，]+\s*$/u.test(l)).length>=4&&lines.some(l=>/(?:単位[：:]|予算現額|給料月額|資産|歳入|歳出|[0-9０-９][,，][0-9０-９]{3})/u.test(l)));
 const printMarkers=new Set(candidates.filter(c=>c.style==='dash'&&(c.side==='first'||c.side==='last')).map(c=>c.i));
 // Process in source page order so that a repeated running header is retained once.
 for(const c of candidates){
  const ev=evidence.get(c.key),p=pages[c.i];
  const isBoundary=c.side==='first'||c.side==='last';
  const sequence=ev.count>=3&&ev.adjacent>=2;
  const approved=decisionMap.get(p.number+':'+(c.j+1));
  const checked=approved&&approved[2]===c.style&&approved[3]===lineSets[c.i][c.j]?approved:null;
  const centered=Array.isArray(p.centeredMarginLines)&&p.centeredMarginLines.includes(c.j);
  const localPair=ev.adjacent>=1&&centered&&ev.ids.some(i=>Math.abs(i-c.i)===1&&candidates.some(x=>x.key===c.key&&x.i===i&&pages[i].centeredMarginLines?.includes(x.j)));
  const tocPair=c.style==='paren'&&ev.adjacent>=1&&tocPages[c.i]&&ev.ids.some(i=>Math.abs(i-c.i)===1&&tocPages[i])&&ev.ids.some(i=>lineSets[i].some(l=>/会議録\s*目次/u.test(l)));
  const bodyNumber=c.style==='bare'&&((tocPages[c.i]&&!centered)||(printMarkers.has(c.i)&&tablePages[c.i]));
  const entry={page:p.number,line:c.j+1,style:c.style};
  if(checked?.[4]==='retain'||(!checked&&bodyNumber)){retained.push({...entry,reason:checked?.[5]||'body-number'});continue;}
  const shortSequence=ev.count>=2&&ev.adjacent>=1&&ev.count===pages.length&&(c.style==='counter'||c.style==='label'||ev.margin);
  const counterExact=c.style==='counter'&&c.total===pages.length&&c.n===c.i+1&&(ev.count>=2||c.margin);
  const clearDash=c.style==='dash'&&isBoundary;
  // Bare/parenthesized numbers need a repeated sequence; a single isolated number is never removed.
  const accepted=checked?.[4]==='remove'||clearDash||(!word&&(sequence||shortSequence||counterExact||localPair||tocPair||(c.style==='label'&&c.margin)))||(word&&c.style==='counter'&&sequence&&counterExact);
  if(!accepted){uncertain.push({...entry,reason:'insufficient-evidence',raw:lineSets[c.i][c.j],layout:p.lineLayout?.[c.j]||null});continue;}
  if(deleted[c.i].has(c.j))continue;
  deleted[c.i].add(c.j);removed.push({page:p.number,line:c.j+1,style:c.style});
  if(c.header){
   const h=lineSets[c.i].findIndex(l=>l.trim()===c.header);
   if(headersSeen.has(c.header)&&h>=0){deleted[c.i].add(h);removed.push({page:p.number,line:h+1,style:'running-header'});}
   headersSeen.add(c.header);
  }
 }
 // Learned formats are isolated from legacy marker rules. Never delete a new
 // shape without an approved rule and consistent, actual page-layout evidence.
 const unknowns=inspectUnknown(pages,lineSets,new Set(candidates.map(c=>c.i+':'+c.j)),rules,{word});
 for(const r of unknowns){
  const entry={page:r.page,line:r.line,style:r.style,signature:r.shape.signature,ruleId:r.ruleId};
  if(r.ruleId){deleted[r.pageIndex].add(r.line-1);removed.push(entry);}
  else uncertain.push({...entry,reason:'unknown-format',raw:r.raw,layout:r.layout});
 }
 const cleaned=pages.map((p,i)=>({...p,text:lineSets[i].map((l,j)=>deleted[i].has(j)?'':l).join('\n')}));
 if(word){
  // Word retains paragraph and run boundaries; only the visual page break disappears.
  // Do not infer paragraph structure from PDF heuristics or trim run whitespace.
  const text=pages.map((p,i)=>lineSets[i].filter((_,j)=>!deleted[i].has(j)).join('\n')).join('');
  return {pages:cleaned,text,joined:pages.filter(p=>p.wordContinuation).length,removed,uncertain,retained};
 }
 return {pages:cleaned,...joinPdfPages(cleaned),removed,uncertain,retained};
}

// Keep the existing PDF.js text reading order. Record only lines whose every
// text item is in the page's top/bottom margin as extra layout evidence.
export function pdfItemsToPage(number,items,viewport){
 let text='',line=0;const meta=new Map(),centers=new Map(),geometry=new Map();
 for(const item of items){
  if(typeof item.str!=='string')continue;
  const raw=item.str,part=raw+(item.hasEOL?'\n':' ');
  let inMargin=false,centered=false,box=null;
  if(item.transform?.length>=6&&viewport?.convertToViewportPoint&&Number.isFinite(viewport.height)){
   const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
   const edge=Math.min(55,viewport.height*.075);
   inMargin=Number.isFinite(y)&&(y<=edge||y>=viewport.height-edge);
   centered=inMargin&&Number.isFinite(x)&&Number.isFinite(viewport.width)&&(x+(item.width||0)/2)>=viewport.width*.39&&(x+(item.width||0)/2)<=viewport.width*.61;
   if(Number.isFinite(x)&&Number.isFinite(y)&&viewport.width>0&&viewport.height>0){
    const w=Number.isFinite(item.width)?Math.abs(item.width):0;
    const h=Number.isFinite(item.height)?Math.abs(item.height):0;
    box={x0:x/viewport.width,x1:(x+w)/viewport.width,y0:(y-h)/viewport.height,y1:y/viewport.height};
   }
  }
  for(const chunk of part.split(/(\n)/u)){
   if(chunk==='\n'){line++;continue;}
   if(chunk.trim()){const prior=meta.get(line);meta.set(line,prior===undefined?inMargin:prior&&inMargin);const priorCenter=centers.get(line);centers.set(line,priorCenter===undefined?centered:priorCenter&&centered);
    const prev=geometry.get(line);
    if(box&&prev!==null)geometry.set(line,prev?{x0:Math.min(prev.x0,box.x0),x1:Math.max(prev.x1,box.x1),y0:Math.min(prev.y0,box.y0),y1:Math.max(prev.y1,box.y1)}:box);
    else geometry.set(line,null);}
  }
  text+=part;
 }
 return {number,status:'text',text,marginLines:[...meta].filter(([,v])=>v).map(([n])=>n),centeredMarginLines:[...centers].filter(([,v])=>v).map(([n])=>n),lineLayout:Object.fromEntries([...geometry].filter(([,b])=>b))};
}

