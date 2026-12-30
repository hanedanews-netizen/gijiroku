import {classify} from './pdf-page-normalizer.mjs';
import {readingFlow} from './reading-flow.mjs?v=1';

// Flat text has no coordinates. Require neighbouring evidence before removing
// numeric-only lines. Keep short runs, dates, amounts and isolated list items.
export function cleanPages(text){
 const markers=[],numbers=[];
 const re=/^[ \t　]*(?:[-－―ー‐−–—ｰ─━_～~＝=﹣]+[ \t　]*[0-9０-９][0-9０-９ \t　]{0,12}[-－―ー‐−–—ｰ─━_～~＝=﹣]+|[0-9０-９]{1,4}(?:[ 　]*(?:頁|ページ))?)[ \t　]*\r?$/gm;
 for(const m of text.matchAll(re)){
  const tag=classify(m[0].replace(/[_～~＝=﹣]/g,'-'));
  if(!tag||tag.n<1)continue;
  const start=m.index,end=start+m[0].length;
  const x={start,end,n:tag.n};
  if(tag.style==='dash'||tag.style==='label'){
   const tail=text.slice(end,end+100).trimStart();
   const gap=/\n[ \t　]*\n$/.test(text.slice(Math.max(0,start-18),start))||
    /^\n[ \t　]*\n/.test(text.slice(end,end+18));
   // Some PDFs place a single footer at a section boundary, without blank lines.
   const context=tail.slice(0,56).replace(/\s/g,'');
   const section=/^(?:令和|平成|上記の会議|午[前後][0-9０-９]|(?:[0-9０-９]+月)?定例|.{1,14}議会(?:第|定例|臨時|会議録)|議案等?審[査議]|会議の経過|[ぁ-ん]{2,})/.test(context);
   const footer=tag.style==='dash'&&/^[-－―ー‐−–—ｰ─━]\s*[0-9０-９]{1,4}\s*[-－―ー‐−–—ｰ─━]$/.test(m[0].trim());
   // A standalone dash-framed leaf number in a long transcript also occurs
   // on blank pages or when intervening OCR page numbers are missing.
   x.page=(footer&&text.length>1200&&/(?:議会|会議録|議事日程|○議長|委員会)/.test(text.slice(0,1600)))||
    (footer&&section&&(text.length>240||start<3))||
    (footer&&text.length>1200&&start>120&&end<text.length-120&&/[、。日分会長）)」]$/.test(text.slice(0,start).trimEnd()))||
    (start===0&&/^(?:令和|平成|第|議事日程)/.test(tail))||
    (start>90&&end+100>=text.length&&!text.slice(end).trim())||
    (gap&&text.length>240&&tag.style==='dash'&&/[-－―ー‐−–—ｰ─━]/.test(m[0]))||
    /^(?:地方自治法第|上記のとおり|以上のとおり|会議規則第)/.test(tail);
   markers.push(x);
  }else if(/^[0-9０-９]/.test(m[0].trim())){
   x.margin=/\n[ \t　]*\n$/.test(text.slice(Math.max(0,start-24),start))||
    /^\n[ \t　]*\n/.test(text.slice(end,end+24))||/^ {5}/.test(m[0]);
   numbers.push(x);
  }
 }
 for(let i=1;i<markers.length;i++){
  const a=markers[i-1],b=markers[i];
  if(b.n===a.n+1&&/\S/.test(text.slice(a.end,b.start)))a.page=b.page=true;
 }
 for(let i=2;i<numbers.length;i++){
  const a=numbers[i-2],b=numbers[i-1],c=numbers[i];
  if(a.n+1!==b.n||b.n+1!==c.n)continue;
  const x=b.start-a.end,y=c.start-b.end;
  if(Math.min(x,y)>=110&&((a.margin&&b.margin&&c.margin)||
    (Math.min(x,y)>=380&&Math.max(x,y)<3*Math.min(x,y))))a.page=b.page=c.page=true;
 }
 let at=0,out='';
 for(const a of markers.concat(numbers).sort((a,b)=>a.start-b.start)){
  if(a.page){out+=text.slice(at,a.start);at=a.end+1}
 }
 return at?(out+text.slice(at)).replace(/\n(?:[ \t　]*\n){2,}/g,'\n\n'):text;
}

const compact=s=>s.replace(/\s/g,'');
const labels=['招集年月日','招集の場所','招集場所','開会・散会・閉会等日時','開会日時','閉会日時','開会','閉会','散会','開議','応招議員','出席議員','欠席議員','会議録署名議員','職務のため本会議に出席した者','地方自治法第121条の規定による本会議出席者','村長','町長','市長','区長','副村長','副町長','副市長','副区長','教育長','議席番号','氏名','日程','件名'];
const prefixes=new Set(labels.flatMap(s=>Array.from(s,(_,i)=>s.slice(0,i+1))));
const seat=/^(?:第)?[0-9０-９]+番$/;
const role=/^[一-龯ぁ-んァ-ヶー]{1,16}(?:長|主幹|管理者|職員|参事|監|次長|委員|書記)$/;
const person=/^[一-龯々ぁ-んァ-ヶー髙﨑]{2,12}$/;
const item=/^第[0-9０-９]+$/;
function linesOf(text){
 const src=text.split(/\r?\n/),lines=[];
 for(let i=0;i<src.length;i++){
  const raw=src[i],first=compact(raw);
  if(!first){if(lines.at(-1)!=='')lines.push('');continue}
  let value=raw,key=first;
  for(let j=i+1;prefixes.has(key)&&j<src.length&&src[j].trim();j++){
   key+=compact(src[j]);
   if(labels.includes(key)){value=key;i=j}
  }
  lines.push(value);
 }
 return lines;
}

const column=/^[ \t　]*((?:日[ 　]*程[ 　]*)?第[ 　]*[0-9０-９]+)[ \t　]+(.{1,160})$/;
const listHeader=/^(?:議席番号氏名){1,3}$/;
const namePair=/([0-9０-９]{1,2}[ 　]*番)[ 　]*([一-龥々ぁ-んァ-ヶ髙﨑 　]{2,38})/g;
function roster(line){
 if(!/^\s*[0-9０-９]{1,2}[ 　]*番/.test(line))return;
 const cells=[];
 for(const m of line.matchAll(namePair)){
  if(!person.test(compact(m[2])))return;
  cells.push(compact(m[1]),m[2].trim());
 }
 if(cells.length&&cells.map(compact).join('')===compact(line))return cells;
}
function parseGrid(lines,keys,i){
 let j=i,rows=[],header=false;
 if(listHeader.test(keys[j])){
  header=true;rows.push(keys[j].match(/議席番号|氏名/g));j++;
 }
 let width=0;
 while(j<lines.length){
  const cells=roster(lines[j]);
  if(!cells||width&&cells.length>width)break;
  width ||= cells.length;
  rows.push(cells);j++;
 }
 if(rows.length>=2&&(!header||rows[0].length===width))return {rows,header,j};
 j=i;rows=[];
 while(j<lines.length){
  const m=column.exec(lines[j]);
  if(!m||!compact(m[2])||/[。！？]$/.test(m[2].trim()))break;
  rows.push([compact(m[1]),m[2].trim()]);j++;
 }
 if(rows.length>=3||rows.length===2&&/^日程第/.test(rows[0][0]))return {rows,header:false,j};
 // Only recognize tab-separated source tables with a stable column count.
 j=i;rows=[];
 while(j<lines.length&&lines[j].includes('\t')){
  const cells=lines[j].trimEnd().split('\t').map(v=>v.trim());
  if(cells.length<2||cells.length>12||rows.length&&cells.length!==rows[0].length)break;
  rows.push(cells);j++;
 }
 if(rows.length>=3)return {rows,header:false,j};
}
function flowText(value){
 const s=value.replace(/^(?:[ \t　]*[一-龥ぁ-んァ-ヶ々][ \t　]*\n){2,}[ \t　]*[一-龥ぁ-んァ-ヶ々][ \t　]*$/gm,compact);
 return readingFlow(s.replace(/([ぁ-ん一-龥ァ-ヶ]{6})[ 　]*\n(?:[ 　]*\n)?(?=[ぁ-ん])/g,'$1'));
}
// Return ordered blocks. Only whitespace may change between cleaned input
// and cells, so text searches spanning multiple cells retain their offsets.
export function blocks(text){
 const lines=linesOf(text),keys=lines.map(compact),out=[];
 let plain=[];
 function flush(){
  if(plain.length){out.push({text:flowText(plain.join('\n'))});plain=[]}
 }
 for(let i=0;i<lines.length;){
  const k=keys[i],rows=[];
  if(/^(?:議席番号|日程第|第|[0-9０-９])/.test(k)||lines[i].includes('\t')){
   const table=parseGrid(lines,keys,i);
   if(table){flush();out.push(table);i=table.j;continue}
  }
  let j=i,header=false;
  if(/^(招集年月日|招集の?場所|開会日時|閉会日時|開会|閉会|散会|開議)$/.test(k)){
   while(j<lines.length){
    const name=keys[j],v=keys[j+1];
    if(name==='開会・散会・閉会等日時'){rows.push([name]);j++;continue}
    if(!v||!(/^(招集年月日|開会日時|閉会日時|開会|閉会|散会|開議)$/.test(name)&&/[年月時分]/.test(v)||/^招集の?場所$/.test(name)&&v.length<40))break;
    rows.push([name,lines[j+1].trim()]);j+=2;
   }
  }else if(k==='議席番号' || seat.test(k) || role.test(k)){
   const seats=k==='議席番号'||seat.test(k);
   const headings=[];
   while(keys[j]==='議席番号'&&keys[j+1]==='氏名'){headings.push('議席番号','氏名');j+=2}
   if(headings.length){header=true;rows.push(headings)}
   const width=headings.length||2;
   let row=[];
   while((seats?seat:role).test(keys[j])&&person.test(keys[j+1]||'')){
    row.push(keys[j],lines[j+1].trim());j+=2;
    if(row.length===width){rows.push(row);row=[];if(!keys[j]&&role.test(keys[j+1])&&!seats)j++}
   }
   if(row.length)rows.push(row);
   if(!header && rows.length===1 && !(seats&&/議員[）)]?$/.test(keys[i-1])))rows.length=0;
  }else if(k==='日程'&&keys[i+1]==='件名'&&item.test(keys[i+2])){
   header=true;rows.push(['日程','件名']);j+=2;
   while(item.test(keys[j])&&keys[j+1]&&!item.test(keys[j+1])){
    const num=keys[j++];
    let title=lines[j++].trim();
    while(!keys[j]&&lines[j+1]&&/^[ 　]{2,}\S/.test(lines[j+1])&&!item.test(keys[j+1])){
     title+=lines[j+1].trim();j+=2;
    }
    rows.push([num,title]);
   }
  }
  if(rows.length){flush();out.push({rows,header});i=j}
  else plain.push(lines[i++]);
 }
 flush();
 return out;
}

// Directory excerpts can end before the second page. Suppress a decorative
// first line only in the excerpt, leaving the full text decision to cleanPages.
export function excerpt(text){
 const lines=text.trim().split(/\r?\n/);
 if(lines.length>1&&classify(lines[0])?.style==='dash')lines.shift();
 return linesOf(lines.join('\n')).join(' ').replace(/\s+/g,' ');
}

// A single safe DOM writer for all three readers. Original source strings
// remain available to the raw view and offset-based correction tools.
export function appendLayout(target,text){
 for(const block of blocks(text)){
  if(!block.rows){target.append(block.text);continue}
  const wrap=document.createElement('div');
  wrap.style.cssText='overflow-x:auto;max-width:100%;margin:.5em 0';
  const table=document.createElement('table');
  table.className='minutes-grid';
  table.style.cssText='border-collapse:collapse;width:100%;white-space:normal;text-align:left;min-width:0';
  const width=block.rows.reduce((w,r)=>Math.max(w,r.length),0);
  block.rows.forEach((row,i)=>{
   const tr=table.insertRow();
   for(const value of row){
    const cell=document.createElement(block.header&&i===0?'th':'td');
    if(row.length===1)cell.colSpan=width;
    if(cell.tagName==='TH')cell.scope='col';
    cell.style.cssText='border:1px solid #9cb6b1;padding:.3em;vertical-align:top;white-space:normal;overflow-wrap:anywhere';
    cell.textContent=value;
    tr.append(cell);
   }
  });
  wrap.append(table);target.append(wrap);
 }
}
