import {classify} from '../assets/pdf-page-normalizer.mjs';

// Flat archives have no page coordinates. Require consecutive, isolated
// decorated numbers with intervening text. Never discard bare numeric cells.
export function cleanPages(text){
 const markers=[];
 for(const m of text.matchAll(/^[^\S\r\n]*[-－―ー‐−–—ｰ一─━]+[ \t　]*[0-9０-９][0-9０-９ \t　]{0,12}[-－―ー‐−–—ｰ一─━]+[^\S\r\n]*\r?$/gm)){
  const tag=classify(m[0]);
  if(tag?.style==='dash')markers.push({start:m.index,end:m.index+m[0].length,n:tag.n});
 }
 let at=0,out='';
 for(let i=0;i<markers.length;i++){
  const a=markers[i],b=markers[i+1];
  if(b && b.n===a.n+1 && /\S/.test(text.slice(a.end,b.start)))a.page=b.page=true;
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

// Return ordered blocks. Only whitespace may change between cleaned input
// and cells, so text searches spanning multiple cells retain their offsets.
export function blocks(text){
 const lines=linesOf(text),keys=lines.map(compact),out=[];
 let plain=[];
 function flush(){
  if(plain.length){out.push({text:plain.join('\n')});plain=[]}
 }
 for(let i=0;i<lines.length;){
  const k=keys[i],rows=[];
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
