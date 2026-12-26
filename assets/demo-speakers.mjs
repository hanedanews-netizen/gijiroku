// Conservative source-span parser. Never changes, drops, or invents transcript text.
const roleSuffix=/^(?:[^\s()（）:：、。○〇◯●◆◎]{0,24})(?:副議長|議長|副委員長|委員長|議員|委員|副市長|副町長|副村長|市長|町長|村長|教育長|部長|課長|局長|次長|室長|支所長|所長|係長|主幹|参事|参与|管理者|書記|監査委員|事務局|説明員|職員|理事|総監)$/u;
const roleWords=/^(?:[0-9０-９]{1,3}[\t 　]*番(?:議員|委員)?)$/u;
const roles=/(?:副議長|議長|副委員長|委員長|議員|委員|副市長|副町長|副村長|市長|町長|村長|教育長|部長|課長|局長|次長|室長|支所長|所長|係長|主幹|参事|参与|管理者|書記|監査委員|事務局|説明員|職員|理事|総監)$/u;
const isRole=s=>roleWords.test(s)||roleSuffix.test(s);
const clean=s=>s.trim().replace(/[\t　 ]+/g,' ');
function side(role){
 if(/^(?:[0-9０-９]{1,3}[\t 　]*番(?:議員|委員)?)$|(?:議長|議員|委員長|委員)$/.test(role)&&!/(?:監査委員)$/.test(role))return 'assembly';
 if(/(?:市長|町長|村長|教育長|部長|課長|室長|所長|係長|主幹|参事|参与|管理者|理事|総監)$/.test(role)&&!/事務局|議会|議長/.test(role))return 'executive';
 return 'neutral';
}
// The Nakagusuku archive omits parentheses and honorifics. Require a
// reviewed role/name pair and a boundary; never infer a name from a role.
function marker(line,council){
 const p=line.match(/^[\t 　]*[○〇◯●◆◎][\t 　]*/u);if(!p)return null;
 const rest=line.slice(p[0].length);
 if(council==='47328'){
  const pair=rest.match(/^(議長[ \t　]+伊佐則勝|副議長[ \t　]+石原昌雄)(?=[ \t　:：]|$)/u);
  if(pair){
   const [role,name]=pair[1].split(/[ \t　]+/u);
   return {role,name,speaker:name,side:'assembly',headerLength:p[0].length+pair[1].length};
  }
 }
 if(/^(?:出席議員|欠席議員|出席者|出席説明員|説明員の職氏名|事務局職員|議事日程|会議に付した事件|議会の構成)(?:[\t 　:：]|$)/u.test(rest))return null;
 let m,role,name='',end=0;
 // Explicit seat + name (parenthesized or followed by an honorific/role).
 let seat=rest.match(/^([0-9０-９]{1,3}[\t 　]*番(?:議員|委員)?)[\t 　]*(?:[（(]([^()（）\r\n]{1,32})[）)]|[\t 　]+([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆ヶー]{1,16}(?:[\t 　]+[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆ヶー]{1,16})?)(議員|委員|君|さん|氏)(?=[\t 　:：。]|$))/u);
 if(seat){role=seat[1];name=clean(seat[2]||seat[3]);if(seat[4]==='委員'&&!role.endsWith('委員'))role+='委員';return {role,name,speaker:name,side:'assembly',headerLength:p[0].length+seat[0].length};}
 let bare=rest.match(/^([0-9０-９]{1,3}[\t 　]*番(?:議員|委員)?)(?=[\t 　:：]|$)/u);
 if(bare)return {role:bare[1],name:'',speaker:bare[1],side:'assembly',headerLength:p[0].length+bare[0].length};
 // Role/name in parentheses, used by Iizuka and similar minutes.
 m=rest.match(/^([^\s()（）:：、。]{1,30})[\t 　]*[（(]([^()（）\r\n]{1,42})[）)]/u);
 if(m&&isRole(m[1])){role=m[1];name=clean(m[2]);end=m[0].length;}
 else{
  // Haebaru: position, space, personal name with an explicit honorific.
  m=rest.match(/^([^\s()（）:：、。]{1,30})[\t 　]+([^\s()（）:：、。○〇◯●◆◎]{1,15}(?:[\t 　]+[^\s()（）:：、。○〇◯●◆◎]{1,15})?)[\t 　]*(さん|君|氏)(?=[\t 　:：。]|$)/u);
  if(m&&isRole(m[1])){role=m[1];name=clean(m[2]);end=m[0].length;}
  else{
   // Hamada: name and role run together on a heading, sometimes followed by speech.
   m=rest.match(/^([^\s()（）:：、。○〇◯●◆◎]{1,30})(?=[\t 　:：]|$)/u);
   if(!m||!isRole(m[1]))return null;
   const token=m[1];role=token;end=token.length;
   // Combined name+role is kept as printed; don't guess where a name ends.
   if(!roleWords.test(token)&&!roles.test(token))return null;
  }
 }
 if(!end)return null;
 return {role,name,speaker:name||role,side:side(role),headerLength:p[0].length+end};
}
function explicitProcedure(line){
 const t=line.trim();
 // Only standalone, clearly marked stage directions / agenda headings.
 return /^(?:日程第[0-9０-９一二三四五六七八九十]+[.．、\s　]|(?:開会|開議|休憩|再開|散会|閉会)[（(（\s　]|[（(][「『]?(?:異議なし|なし)[」』]?の声あり[）)]$)/u.test(t);
}
export function splitSpeeches(text,{pdf=false,council=""}={}){
 text=String(text??'');
 const starts=[];let offset=0,multiColumn=false;
 for(const hit of text.matchAll(/[^\n]*\n|[^\n]+$/g)){
  const line=hit[0].replace(/\r?\n$/,'');
  const found=marker(line,council);
  // A second real speaker marker on the same PDF line can be two-column extraction.
  // Do not attribute text to speakers if the column order is ambiguous.
  if(pdf&&/[\t 　]{2,}[○〇◯●◆◎]/u.test(line)){
   for(const inner of line.matchAll(/[\t 　]{2,}(?=[○〇◯●◆◎])/gu)){
    if(inner.index>0&&marker(line.slice(inner.index+inner[0].length))){multiColumn=true;break;}
   }
  }
  if(found)starts.push({start:offset,headerEnd:offset+found.headerLength,type:'speech',...found});
  else if(explicitProcedure(line))starts.push({start:offset,headerEnd:offset,type:'procedure'});
  else if(/^[\t 　]*[○〇◯●◆◎]/u.test(line))starts.push({start:offset,headerEnd:offset,type:'unknown'});
  offset+=hit[0].length;
 }
 if(multiColumn)return {blocks:text.length?[{start:0,end:text.length,headerEnd:0,type:'unknown'}]:[],speechCount:0,ambiguous:true};
 if(!starts.length)return {blocks:text.length?[{start:0,end:text.length,headerEnd:0,type:'unknown'}]:[],speechCount:0,ambiguous:false};
 // No speech markers: don't imply unidentified preamble is a speaker.
 const speechCount=starts.filter(x=>x.type==='speech').length;
 if(!speechCount)return {blocks:text.length?[{start:0,end:text.length,headerEnd:0,type:'unknown'}]:[],speechCount:0,ambiguous:false};
 const blocks=[];
 if(starts[0].start>0)blocks.push({start:0,end:starts[0].start,headerEnd:0,type:'unknown'});
 for(let i=0;i<starts.length;i++){
  const b=starts[i],end=starts[i+1]?.start??text.length;
  // Procedure headings may be followed by unmarked content. Do not fold that
  // unknown text into a procedural block: only the heading's own line is folded.
  if(b.type==='procedure'){
   const nl=text.indexOf('\n',b.start),lineEnd=nl<0?end:Math.min(end,nl+1);
   blocks.push({...b,end:lineEnd});
   if(lineEnd<end)blocks.push({start:lineEnd,end,headerEnd:lineEnd,type:'unknown'});
  }else blocks.push({...b,end});
 }
 return {blocks,speechCount,ambiguous:false};
}
export function speakerCounts(text,blocks){
 const map=new Map();for(const b of blocks){if(b.type!=='speech')continue;const key=b.personId||(b.personName?(b.identityStatus==='conflict'?b.role+'｜'+b.personName:b.personName):((b.identityStatus==='conflict'||b.identityStatus==='unresolved')?b.role+'｜保留':b.name||b.role));const v=map.get(key)||{speaker:b.displaySpeaker||b.name||b.role,role:b.role,count:0,characters:0};v.count++;v.characters+=text.slice(b.headerEnd,b.end).length;map.set(key,v);}return [...map.values()].sort((a,b)=>b.characters-a.characters||a.speaker.localeCompare(b.speaker,'ja'));
}
