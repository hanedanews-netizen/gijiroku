'use strict';
(()=>{
 // BEGIN generated minutes layout
const {cleanPages,appendLayout}=(()=>{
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
// Reflow a single display span. Parsing, search and source offsets stay unchanged.
const boundary=/^(?:[○◯〇●◎◆◇■□△▲▽▼※●①-⑳【〔［≪]|[0-9０-９]+番[（( 　]|[OoＯ]議長|日程第|議事日程|議案第|報告第|陳情第|請願第|出席議員|欠席議員|説明員|第[０-９0-9一二三四五六七八九十]+[章節条款項号]|[０-９0-9]+[、．.]\s|[（(][0-9０-９一二三四五六七八九十]+[）)]|午[前後]\s*[０-９0-9]|(?:開議|閉会|開会|散会|再開|休憩)(?:\s|$)|[─―━]{1,}|[^、。\s]{0,16}(?:議長|議員|委員長|委員|教育長|事務局長|課長|部長|町長|村長|市長)[（(：:\s])/u;
const prose=/[ぁ-ん、]/u,grid=/\t|[ 　]{3,}|(?:\d|[０-９])\s{2,}[0-9０-９]/u;
function readingFlow(text,speech=false){
 if(!text.includes('\n'))return text;
 const lines=text.split(/\r?\n/);
 let out=lines[0],prev=lines[0].trim();
 for(let i=1;i<lines.length;i++){
  const line=lines[i],next=line.trim();
  const join=prev&&next&&!/^[\t 　]/u.test(line)&&!/[。！？!?：:][」』】）)]*$/u.test(prev)
   &&(!boundary.test(next)||speech&&/(?:から|並びに|及び|追加|、|の|に基づく)$/u.test(prev)&&/^(?:午[前後]|[①-⑳]|第|日程第|議案第)/u.test(next))&&!grid.test(prev)&&!grid.test(next)
   &&!/^([─━―－-]+|[０-９0-9]+頁?$|【|〔|日程第|議事日程|出席議員|欠席議員)/u.test(prev)
   &&(speech||prev.length>=14&&prose.test(prev+next))
   &&(prev.length>=7||speech&&i===1&&prose.test(prev+next)||/[、，]$/u.test(prev));
  if(join)out=out.trimEnd()+(/[a-zA-Z]$/.test(prev)&&/^[a-zA-Z]/.test(next)?' ':'')+line;
  else out+='\n'+line;
  prev=next;
 }
 return out;
}


// Flat text has no coordinates. Require neighbouring evidence before removing
// numeric-only lines. Keep short runs, dates, amounts and isolated list items.
function cleanPages(text){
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
function blocks(text){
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
function excerpt(text){
 const lines=text.trim().split(/\r?\n/);
 if(lines.length>1&&classify(lines[0])?.style==='dash')lines.shift();
 return linesOf(lines.join('\n')).join(' ').replace(/\s+/g,' ');
}

// A single safe DOM writer for all three readers. Original source strings
// remain available to the raw view and offset-based correction tools.
function appendLayout(target,text){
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

return {cleanPages,appendLayout};})();
 // END generated minutes layout
 const $=id=>document.getElementById(id), views=window.HDITranscriptViews;
 const esc=v=>String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/gu,'');
 const key=m=>norm(m.date+' '+m.title+' '+m.type);
 const opt=(id,values)=>values.forEach(v=>$(id).add(new Option(v,v)));
 opt('year',[...new Set(meetings.map(m=>m.date.slice(0,4)))]);
 opt('kind',[...new Set(meetings.map(m=>m.type))]);
 for(const [v,t] of views.minutes)$('mode').add(new Option(t,v));
 const count=meetings.filter(m=>m.type!=='目次').length;
 $('summary').textContent='開催日別 '+count+'件　／　目次 '+(meetings.length-count)+'件　／　原典 '+new Set(meetings.map(m=>m.url)).size+'件';
 // A cached Mitaka catalog may still have only the original title marker.
 const isDraft=m=>m.edition==='速報版'||(!m.edition&&!!$('draftCount')&&/[（(]速報版[）)]/.test(m.title));
 function period(id,items){
  $(id+'Count').textContent=items.length.toLocaleString('ja-JP')+'件';
  const dates=items.map(m=>m.date).filter(Boolean).sort();
  $(id+'Period').textContent=dates.length?'開催日　'+dates[0]+(dates[0]!==dates.at(-1)?'〜'+dates.at(-1):''):'';
 }
 if($('draftCount')){
  period('draft',meetings.filter(isDraft));
  period('official',meetings.filter(m=>!isDraft(m)));
 }
 const jst=value=>value?value.slice(0,16).replace('T',' '):'記録なし';
 function editionInfo(m){
  const draft=isDraft(m);
  if(!draft&&m.edition!=='正式版')return null;
  const info=document.createElement('p');
  info.className='edition-info'+(draft?' draft':'');
  const label=document.createElement('b');
  label.textContent=draft?'速報版（校正前）':'正式版';
  info.append(label);
  const add=text=>{const span=document.createElement('span');span.textContent=text;info.append(span);return span};
  if(draft){
   if(m.sourceMissing)add('正式版照合待ち（速報版は保存分を表示）').className='missing';
   else if(m.delistedAt)add('市議会の速報一覧から削除・正式版照合待ち').className='missing';
   add('速報掲載日　'+(m.published||'公表なし'));
   add('初回確認（JST）　'+jst(m.firstSeen));
  }else if(m.promoted){
   add('速報版から正式版に更新（JST）　'+jst(m.promoted));
  }
  return info;
 }
 const recent=meetings.filter(m=>m.origin!=='PDF');
 if(recent.length&&$('recent'))$('recent').textContent='検索システムから取得した'+recent.length+'件を収録。';
 let raw=null,rows=[],offset=0,words=[],current=null,marks=[],markIndex=0;
 const online=!!meetings[0]?.pack;
 const snippets=new Map(),cache=new Map();
 let epoch=0,selected='';
 async function pack(file){
  if(!cache.has(file)){
   if(cache.size>=3)cache.delete(cache.keys().next().value);
   cache.set(file,(async()=>{
    const res=await fetch('data/'+file);
    if(!res.ok)throw Error(res.status);
    const bytes=fzstd.decompress(new Uint8Array(await res.arrayBuffer()));
    const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    for(const m of meetings)if(m.pack===file&&typeof data[m.id]!=='string')throw Error('data');
    return data;
   })());
  }
  try{return await cache.get(file)}catch(e){cache.delete(file);throw e}
 }
 async function filter(){
  const run=++epoch;
  words=$('query').value.trim().split(/\s+/).map(norm).filter(Boolean);
  const candidates=meetings.filter(m=>m.date.startsWith($('year').value)&&(!$('kind').value||m.type===$('kind').value));
  $('items').replaceChildren();offset=0;rows=[];snippets.clear();
  $('more').hidden=true;
  let failures=0;
  const groups=new Map();
  for(const m of candidates){
   const file=online&&words.length?m.pack:'';
   if(!groups.has(file))groups.set(file,[]);
   groups.get(file).push(m);
  }
  let checked=0;
  for(const [file,group] of groups){
   if(file)$('count').textContent='検索中　'+checked+' / '+candidates.length+'件　該当 '+rows.length+'件';
   let data=raw;
   try{if(file)data=await pack(file)}
   catch{if(run!==epoch)return;failures+=group.length;continue}
   if(run!==epoch)return;
   for(const m of group){
    checked++;
    if(!words.length){rows.push(m);continue}
    const body=data?norm(cleanPages(data[m.id])):'';
    if(!words.every(w=>key(m).includes(w)||body.includes(w)))continue;
    rows.push(m);
    const term=words.find(w=>body.includes(w));
    if(term){
     const start=Math.max(0,body.indexOf(term)-38);
     snippets.set(m.id,(start?'…':'')+body.slice(start,start+106)+'…');
    }
   }
   if(file){
    if(offset<30)more();
    await new Promise(resolve=>setTimeout(resolve,0));
    if(run!==epoch)return;
   }
  }
  $('count').textContent=rows.length+' 件'+(failures?'　通信エラーで未検索 '+failures+'件。もう一度検索してください。':!rows.length?'　条件を変更してください':'');
  if(offset<30)more();
  $('more').hidden=offset>=rows.length;
 }
 function more(){
  const end=Math.min(offset+(offset<30?30-offset:30),rows.length);
  for(const m of rows.slice(offset,end)){
   const a=document.createElement('article');a.className='row';
   a.innerHTML='<time>'+esc(m.date)+'</time><strong>'+esc(m.title)+'</strong><div><a target="_blank" rel="noopener">'+esc(m.origin)+' ↗</a></div>';
   const link=a.querySelector('a');
   if(!m.sourceMissing)link.href=m.url;
   const info=editionInfo(m);
   if(info)a.append(info);
   if(raw||online){
    const btn=document.createElement('button');btn.textContent='本文を読む';
    btn.onclick=async()=>{
     btn.disabled=true;btn.textContent='読込中…';
     try{
      const data=online?await pack(m.pack):raw;
      if(!btn.isConnected||$('reader').open)return;
      current=m;selected=data[m.id];$('reader').showModal();render();
      btn.textContent='本文を読む';
     }catch{btn.textContent='読込失敗・再試行'}
     finally{btn.disabled=false}
    };
    link.before(btn);
    if(snippets.has(m.id)){
     const preview=document.createElement('p');preview.textContent=snippets.get(m.id);a.append(preview);
    }
   }
   if(m.sourceMissing)link.remove();
   $('items').append(a);
  }
  offset=end;$('more').hidden=offset>=rows.length;
 }
 function speeches(b){
  const items=[],rx=current.origin==="公式検索"?/^[ \t　]*[○◎◆◯▽◇●△]([^\n　]{1,32}　[^　\n]{1,48})[　 \t]*/gmu:/^[ \t　]*[○◯](?!(?:出席委員|欠席委員|代理出席)[（(])((?:[^\n（(]{35,55}\n[^\n（(○]{1,42}|[^\n（(]{1,55})[（(][^）)\n]{1,42}[）)]|[^\n（(○]{1,35}(?:座長|委員長?|幹事長|局長|次長|主幹|課長|主任|議員|議長)(?=[ \t　]*$))[ \t　]*/gmu;
  let pos=0,name='';
  function append(to){
   const s=b.slice(pos,to).trim();if(!s&&!name)return;
   const role=!name?'procedure':/^(副?議長|副?委員長|仮議長|臨時議長)|座長$|　(?:副?議長|副?委員長)$/.test(name)?'chair':/議員|委員|番/.test(name)?'member':/市長|部長|課長|教育長|参事|局長|室長/.test(name)?'official':'unknown';
   items.push({name:name||'記録',role,type:name?'speech':'procedure',s});
  }
  for(const m of b.matchAll(rx)){append(m.index);name=m[1];pos=m.index+m[0].length}
  append(b.length);return items;
 }
 function highlight(){
  const walker=document.createTreeWalker($('body'),NodeFilter.SHOW_TEXT),nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  for(const node of nodes){
   const s=node.data,k=norm(s);if(!words.some(w=>k.includes(w)))continue;
   let flat='',pos=0;const at=[];
   for(const ch of s){const f=norm(ch);for(let i=0;i<f.length;i++)at.push(pos);flat+=f;pos+=ch.length}
   at.push(pos);
   const hits=[];
   for(const w of words)for(let i=flat.indexOf(w);i>=0;i=flat.indexOf(w,i+w.length))hits.push([at[i],at[i+w.length]]);
   const frag=document.createDocumentFragment();let last=0;
   for(const [a,b] of hits.sort((a,b)=>a[0]-b[0])){
    if(a<last||b<=a)continue;
    const tag=document.createElement('mark');tag.textContent=s.slice(a,b);frag.append(s.slice(last,a),tag);last=b;
   }
   frag.append(s.slice(last));node.replaceWith(frag);
  }
 }
 function render(){
  const m=current,b=selected,mode=$('mode').value;
  $('meeting').textContent=m.date+'　'+m.title;
  $('source').hidden=!!m.sourceMissing;
  if(m.sourceMissing)$('source').removeAttribute('href');
  else $('source').href=m.url;
  $('editionInfo')?.remove();
  const info=editionInfo(m);
  if(info){info.id='editionInfo';$('meeting').after(info)}
  $('notice').textContent=m.origin+'からの抽出・発言区切りは自動処理です。'+(m.sourceMissing?'速報版の原典リンクは現在確認できません。':'表や改行、発言者は公式原典と照合してください。');
  const label=x=>esc(x.name),content=x=>{
   const box=document.createElement('div');
   appendLayout(box,x.s);
   return box.innerHTML;
  },blank=()=>'';
  $('body').innerHTML=mode==='raw'?'<pre>'+esc(b)+'</pre>':views.render(mode,speeches(cleanPages(b)),{
   label,content,tag:blank,meta:blank,src:blank,jumpAttr:blank,date:()=>esc(m.date),
   h:x=>'<h3>'+label(x)+'</h3>',p:x=>'<div class="recordtext">'+content(x)+'</div>'
  });
  if(words.length)highlight();
  marks=Array.from($('body').querySelectorAll('mark'));markIndex=0;
  $('back').hidden=$('next').hidden=!marks.length;$('position').textContent='';
  $('reader').scrollTop=0;move(0);
 }
 function move(n){
  if(!marks.length)return;
  marks[markIndex].className='';markIndex=(markIndex+n+marks.length)%marks.length;
  const mark=marks[markIndex];mark.className='on';mark.scrollIntoView({block:'center'});
  $('position').textContent=(markIndex+1)+' / '+marks.length;
 }
 async function load(file){
  $('loading').textContent='読込中…';
  try{
   const data=await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).json();
   if(!meetings.every(m=>typeof data[m.id]==='string'&&Array.from(data[m.id]).length===m.size))throw Error();
   if($('pageStatus'))$('pageStatus').hidden=true;raw=data;$('scope').textContent='会議名・日付・全文検索';$('query').placeholder='例　学校 給食';
   $('loading').textContent='本文を読み込みました';$('local').open=false;filter();
  }catch{$('local').open=true;$('loading').textContent='読込失敗。この一覧と同じ版のデータを選択してください。'}
 }
 $('filter').onsubmit=e=>{e.preventDefault();filter()};
 $('filter').onreset=()=>setTimeout(filter);
 $('kind').onchange=$('year').onchange=filter;$('more').onclick=more;
 $('mode').onchange=render;$('close').onclick=()=>$('reader').close();
 $('back').onclick=()=>move(-1);$('next').onclick=()=>move(1);
 if($('upload'))$('upload').onchange=e=>{if(e.target.files.length)load(e.target.files[0])};
 filter();

 if(window.minutePack){
  $('local').open=true;
  load(new Blob([Uint8Array.from(atob(window.minutePack),c=>c.charCodeAt(0))]));
  window.minutePack=null;
 }
})();
