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
// Match only printed names. No person is inferred from a position or date.
const printedNames={
 '11341':'教育委員会事務局長/澄川淳 教育長/上野修 教育長/馬場敏男 町長/大塚信一',
 '40205':'１２番/田中英美 ６番/兼本芳雄',
 '47328':'こども課長/比嘉昌子 まちづくり推進課長/金城勉 上下水道課長/下地良和 上下水道課長/仲村武宏 企画課長/比嘉健治 企画課長/金城勉 住民生活課長/仲村盛和 住民生活課長/新垣忍 住民生活課長/義間清 健康保険課長/仲松範三 健康保険課長/島袋かおり 副村長/新垣正 副村長/比嘉忠典 副議長/石原昌雄 建設常任委員長/新垣貞則 教育総務課主幹/宮城政光 教育総務課主幹/森本雅人 教育総務課主幹/永川幸徳 教育総務課長/我謝慎太郎 教育長/比嘉良治 文教社会常任委員長/安里清市 村長/比嘉麻乃 村長/浜田京介 生涯学習課長/渡久地真 産業振興課長兼農業委員会事務局長/仲村武宏 産業振興課長兼農業委員会事務局長/仲松範三 産業振興課長兼農業委員会事務局長/稲嶺盛昌 福祉課長/照屋淳 税務課長/比嘉聡 総務常任委員長/新垣博正 総務常任委員長/比嘉麻乃 総務課長/大湾朝也 総務課長/與儀忍 議会運営員会委員長/大城常良 議会運営委員長/大城常良 議長/伊佐則勝 農業委員会会長/比嘉盛安 都市建設課長/仲村盛和 都市建設課長/呉屋克行 １０番/比嘉麻乃 １３番/新垣博正 １５番/石原昌雄 ５番/新垣貞則 ６番/安里清市 ９番/大城常良'
};
const names=new Map(Object.entries(printedNames).map(([c,s])=>[c,new Set(s.split(' '))]));
const tight=s=>s.replace(/\s+/gu,'');
const isHeading=r=>isRole(r)||/(?:課長補佐|補佐|会長|教育次長|局長代理|次長|課長代理|主査|副主幹|室長代理|主事|係長代理|部長代理|統括監|事務長|事務局次長|管理職|統括官|館長|園長|校長|消防長|管理監|座長|分署長|会計管理者|仮[０-９0-9]+番)$/u.test(r);
const personal=/^[\p{Script=Han}々ヶぁ-ゖァ-ヶ]{1,12}$/u;
const agenda=/出席|欠席|応招|署名議員|説明員$|職務のため|議事日程|会議に付した|派遣|議長選挙|議案第/;
function structured(line,council,tail,started){
 const mark=line.match(/^[\t 　]*[○〇◯●◆◎][\t 　]*/u);
 const lead=mark?.[0]??line.match(/^[\t 　]*/)[0];
 const rest=line.slice(lead.length);
 if(!mark&&(!rest||!['01520','29441','29343','hamadaPlain'].includes(council)))return null;
 const make=(role,name,end)=>({role,name,speaker:name||role,side:side(role),headerLength:lead.length+end});
 if(!mark){
  if(council==='01520'&&/^(?:副議長|副委員長|代表監査委員|総務企画課長|住民生活課長|保健福祉課長|産業建設課長|議会事務局長|教育次長|事務局長)\s*$/u.test(rest))return null;
  if(council==='hamadaPlain'){
   const label=rest.trimEnd();
   if(!agenda.test(label)&&/^[\p{Script=Han}々ヶァ-ヶぁ-ゖー]{1,20}(?:委員長|委員|議長|議員|課長|部長|市長|室長|教育長|局長|所長|次長|参事|主幹|補佐|書記)$/u.test(label))return make(label,'',label.length);
   return null;
  }
  if(council==='01520'){
   const caption=rest.match(/^((?:[0-9０-９]{1,2}|副?議|副?町|委[ 　]*員)[ 　]+[番長]|[一-龥々]{1,18}(?:長|主幹|参事|補佐|委員|係長|管理者|代理))[ 　]+([\p{Script=Han}々ぁ-ゖァ-ヶ 　]{2,22})君[ 　]*$/u);
   if(caption&&!agenda.test(tight(caption[1]))&&personal.test(tight(caption[2])))return make(tight(caption[1]),tight(caption[2]),rest.trimEnd().length);
  }
  if(council==='01520'||council==='29441'){
   if(council==='29441'){
    if(/^[一-龥]+長\s+[一-龥々]{2,6}\s+[一-龥々]+長\s/u.test(rest))return null;
    const repeated=(rest+tail).match(/^([一-龥])([一-龥])課長[ 　]*\r?\n\1[ 　]+\2(?=[ 　])/u);
    if(repeated)return make('課長',repeated[1]+repeated[2],repeated[0].length);
   }
   if(!started&&!/^(?:(?!副|臨時|各|常任)[一-龥々﨑髙]{1,6}(?:議長|委員長)|臨時議長)(?:\s|$)/u.test(rest))return null;
   if(/^[^\s]+\s+[一-龥々](?:\s+[一-龥々]){2}/u.test(rest))return null;
   const m=rest.match(/^([一-龥々﨑髙]{1,12}?(?:議長|議員|委員長|委員|町長|課長|部長|教育長|局長|室長|次長))(?=\s|$)/u);
   if(m&&!agenda.test(m[1])&&!/^(?:議会|全|各|他の|前|元|新|当選|次の|本|関係)議員$/.test(m[1])&&(council==='29441'||!rest.slice(m[0].length).trim()))return make(m[1],'',m[0].length);
  }
  if(council!=='29343')return null;
 }
 if(agenda.test(rest.split(/[（(【\s]/u)[0]))return null;
 // Wraps inside a caption are matched against the original source string.
 const span=rest+tail;
 if(mark){
  const dual=span.match(/^([^。、「」()（）\s]{1,25}[（(](?:人権推進室長|定住支援室長|建設水道課長|会計管理者)[）)])[ 　]*[（(]([\p{Script=Han}々ぁ-ゖァ-ヶ 　]{2,18})[）)]/u);
  if(dual&&isHeading(dual[1].split(/[（(]/)[0])&&!agenda.test(dual[1])&&!/^(?:登壇|降壇|拍手|着席)$/.test(dual[2]))return make(dual[1],tight(dual[2]),dual[0].length);
  if(rest.startsWith('健康づくり係長（感染対策担当）')){
   const title='健康づくり係長（感染対策担当）';return make(title,'',title.length);
  }
  const job=span.match(/^([^○〇◯●◎◆（(。、「」\n]{1,38}?)[。]?[（(]([\p{Script=Han}々ぁ-ゖァ-ヶ 　\n]{1,22})[）)]/u);
  if(job){
   const title=tight(job[1]),who=tight(job[2]);
   if(!agenda.test(title)&&personal.test(who)&&!/(?:出席|欠席|人|名)$/.test(who)&&
    (/(?:書記長|グループ長|牧場長|班長|センター長|分署長|主任|主監|管理監|担当|参考人|公述人)$/.test(title)||
     ['住民環境課','理事兼総務企画課','町民課町','自衛隊対策室','町民'].includes(title)||
     (job[0].includes('。（')&&isHeading(title))))return make(title,who,job[0].length);
  }
  if(council==='46527'){
   const joined=rest.match(/^(勝元[ 　]+隆|屋[ 　]+浩仁|勝[ 　]+林太郎|則[ 　]+敏光|大司昭二|村山健一郎)(企画観光課長|生活環境課長|建設課長|副町長|大島地区消防組合龍郷消防分署長|島育ち産業館長)(?=\s|$)/u);
   if(joined)return make(joined[2],tight(joined[1]),joined[0].length);
  }
  if(council==='32202'){
   const caption=rest.match(/^(小寺|品川|福田|岡本|芦谷)(主任主事|指導主事|主事|臨時座長)(?=\s|$)/u);
   if(caption)return make(caption[2],caption[1],caption[0].length);
  }
 }
 const m=span.match(/^([^（(【】)）:：。、○◯〇◆◎●\r\n]{1,36})[（(【]([\p{Script=Han}々ヶぁ-ゖァ-ヶ\s・]{1,32})[）)】]/u);
 if(m){
  const role=tight(m[1]),name=tight(m[2]);
  if(!agenda.test(role)&&isHeading(role)&&name&&(!m[0].includes('\n')||personal.test(name))&&
    (m[0].includes('\n')||!mark||m[0].includes('【')||/\s/u.test(m[1].trim())||!isRole(role))){
   if(!mark&&!/^(?:[0-9０-９]+番(?:議員)?|(?:副|臨時)?議長|(?:副)?町長|教育長|[一-龥]{1,16}(?:長|主幹|管理者))$/u.test(role))return null;
   return make(role,name,m[0].length);
  }
 }
 if(!mark)return null;
 const glued=rest.match(/^([0-9０-９]{1,3}番|副?議長|副?委員長)([\p{Script=Han}々ぁ-ゖァ-ヶ]{2,8})(?:議員|委員)(?=\s|$)/u);
 if(glued&&council==='11341')return make(glued[1],glued[2],glued[0].length);
 const prefix=rest.match(/^([０-９0-9]{1,3}[ 　]+番|[^\s（）()【】、。:：]{1,30})(?=\s|$)/u);
 if(!prefix)return null;
 const role=tight(prefix[0]);
 if(!isHeading(role)||agenda.test(role))return null;
 if(council==='11341'&&/課長$/.test(role)&&/^\s*[一-龥﨑]{2,6}\s+(?:以上|[一-龥]+課長)/u.test(span.slice(prefix[0].length)))return null;
 const suffix=span.slice(prefix[0].length);
 const seat=/^[0-9０-９]+番(?:議員)?$/.test(role);
 if(seat&&council==='46490'){
  const chair=suffix.match(/^[ \t　]*\r?\n[ \t　]*([一-龥々]{1,5})議長[ \t　]*(?=\r?\n|$)/u);
  if(chair)return make(role+' 議長',chair[1],prefix[0].length+chair[0].trimEnd().length);
 }
 const honor=suffix.match(/^[ \t　]*\r?\n[ \t　]*([\p{Script=Han}々ぁ-ゖァ-ヶ]{1,7}?(?:[ \t　\r\n]{1,4}[\p{Script=Han}々ぁ-ゖァ-ヶ]{1,7})??)(議員|委員|君|さん)[ \t　]*(?=\r?\n|$)/u);
 if(honor&&(seat||/^(?:副|臨時)?(?:議長|委員長)$/.test(role))&&!/^(?:各|全|ほか|次の|出席|欠席|以上|議会|ただいま)/.test(honor[1])&&/^[\p{Script=Han}々]/u.test(honor[1]))return make(role,tight(honor[1]),prefix[0].length+honor[0].trimEnd().length);
 const local=names.get(council);
 if(local){
  const part=suffix.match(/^\s{1,5}([\p{Script=Han}々ぁ-ゖァ-ヶ]{1,12})(?:\s{1,5}([\p{Script=Han}々ぁ-ゖァ-ヶ]{1,6}))?(?=\s|$|[：:])/u);
  if(part)for(const token of [part[1],part[2]&&part[1]+part[2]]){
   if(!token)continue;
   const name=token.replace(/議員$/u,'');
   if(local.has(role+'/'+name)){
    const match=suffix.match(new RegExp('^\\s{1,5}'+[...token].join('\\s{0,5}'),'u'));
    if(match)return make(role,name,prefix[0].length+match[0].length);
   }
  }
 }
 return null;
}
function marker(line,council,tail='',started=false){
 const spaced=line.match(/^[\t 　]*[○〇◯●◆◎][\t 　]*((?:副[\t 　]*)?[町市村議][\t 　]+長)[\t 　]*$/u)
 if(spaced){const role=tight(spaced[1]);return {role,name:'',speaker:role,side:side(role),headerLength:line.trimEnd().length}}
 const extra=structured(line,council,tail,started);
 if(extra)return extra;
 const p=line.match(/^[\t 　]*[○〇◯●◆◎][\t 　]*/u);if(!p)return null;
 const rest=line.slice(p[0].length);
 if(agenda.test(rest.split(/[（(【\s]/u)[0]))return null;
 if(council==='11341'&&/^[一-龥]+課長\s+[一-龥﨑]{2,6}\s+(?:以上|[一-龥]+課長)/u.test(rest+tail))return null;
 if(/^(?:出席議員|欠席議員|出席者|出席説明員|説明員の職氏名|事務局職員|議事日程|会議に付した事件|議会の構成)(?:[\t 　:：]|$)/u.test(rest))return null;
 let m,role,name='',end=0;
 // Explicit seat + name (parenthesized or followed by an honorific/role).
 let seat=rest.match(/^([0-9０-９]{1,3}[\t 　]*番(?:議員|委員)?)[\t 　]*(?:[（(]([^()（）\r\n]{1,32})[）)]|[\t 　]+([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆ヶー]{1,16}?(?:[\t 　]+[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}々〆ヶー]{1,16})??)(議員|委員|君|さん|氏)(?=[\t 　:：。]|$))/u);
 if(seat){role=seat[1];name=clean(seat[2]||seat[3]);if(seat[4]==='委員'&&!role.endsWith('委員'))role+='委員';return {role,name,speaker:name,side:'assembly',headerLength:p[0].length+seat[0].length};}
 let bare=rest.match(/^([0-9０-９]{1,3}[\t 　]*番(?:議員|委員)?)(?=[\t 　:：]|$)/u);
 if(bare)return {role:bare[1],name:'',speaker:bare[1],side:'assembly',headerLength:p[0].length+bare[0].length};
 // Role/name in parentheses, used by Iizuka and similar minutes.
 m=rest.match(/^([^\s()（）:：、。]{1,30})[\t 　]*[（(]([^()（）\r\n]{1,42})[）)]/u);
 if(m&&isRole(m[1])){role=m[1];name=clean(m[2]);end=m[0].length;}
 else{
  // Haebaru: position, space, personal name with an explicit honorific.
  m=rest.match(/^([^\s()（）:：、。]{1,30})[\t 　]+([^\s()（）:：、。○〇◯●◆◎]{1,15}(?:[\t 　]+[^\s()（）:：、。○〇◯●◆◎]{1,15})??)[\t 　]*(さん|君|氏)(?=[\t 　:：。]|$)/u);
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
// Only split literal prefixes observed in these councils. A printed surname
// stays a surname, never substitute a roster's full name.
const printedPrefixes={
 '01520':'高橋秀之 高橋秀明 野々村 村上 深澤 齋賀 佐藤 植村 無量谷 青木 伊藤 西澤 岡田 早坂 角山 島田 岩川 山下 古草 岩田 高橋 新野 斎賀 若本 藤田',
 '01571':'竹林',
 '02304':'中川 小鹿 吉田 久慈 木村 稲葉 高田 坂本 乳井 髙田 柿﨑 八木澤 佐藤 高谷 川﨑 森',
 '29441':'野木康司 上滝義平 下中一平 藤本昌義 山本義史 中井 中西 上滝 西澤 辻内 山本 和田 長谷 土居 澤木 下中 野木 藤本 上',
 '32202':'西田清久 西田一平 戸津川 佐々木 小川 村木 岡本 柳楽 村武 三浦 川上 牛尾 西田 笹田 上野 芦谷 肥後 大谷 川神 沖田 布施 永見 田畑 足立 遠藤 花田 森谷 岡山 今田 澁谷 串崎',
 '46490':'浪瀨 新田 鎌田 小吉 笹原 落司 浪瀬 池田 水口',
 '46525':'伊東さおり',
 '46527':'竹田泰典 松尾昭宏 迫地政明 里園一樹 加藤寛之 園田徳一 竹山智幸 大吉正一郎 大司直美 碇山和宏 大司孝博 久保岳大 大山輝史 岡江敏幸 川畑進弥'
};
export function splitSpeeches(text,{pdf=false,council=""}={}){
 text=String(text??'');
 const prefixes=printedPrefixes[council]?.split(' ');
 if(council==='32202'&&(!/^[ \t　]*[○〇◯●◆◎]/mu.test(text)||/^[ \t　]*[一-龥々]{1,5}委員長[ \t　]*$/mu.test(text)))council='hamadaPlain';
 const starts=[];let offset=0,multiColumn=false,started=false;
 for(const hit of text.matchAll(/[^\n]*\n|[^\n]+$/g)){
  if(starts.length&&offset<starts.at(-1).headerEnd){offset+=hit[0].length;continue;}
  const line=hit[0].replace(/\r?\n$/,'');
  let found=marker(line,council,text.slice(offset+line.length,offset+line.length+75),started);
  if(!found){
   const duplicate=line.match(/^(?:○|〇議長)(?=○議長[（(])/u);
   if(duplicate){
    const next=marker(line.slice(duplicate[0].length),council,text.slice(offset+line.length,offset+line.length+75),started);
    if(next)found={...next,headerLength:next.headerLength+duplicate[0].length};
   }
  }
  if(found&&!found.name&&prefixes){
   const token=tight(found.role);
   const name=prefixes.find(n=>token.startsWith(n)&&isHeading(token.slice(n.length)));
   if(name&&token!=='佐藤副委員長委員'){
    found.name=name;found.speaker=name;found.role=token.slice(name.length);found.side=side(found.role);
   }
  }
  if(found)started=true;
  // A second real speaker marker on the same PDF line can be two-column extraction.
  // Do not attribute text to speakers if the column order is ambiguous.
  if(pdf&&/[\t 　]{2,}[○〇◯●◆◎]/u.test(line)){
   for(const inner of line.matchAll(/[\t 　]{2,}(?=[○〇◯●◆◎])/gu)){
    if(inner.index>0&&marker(line.slice(inner.index+inner[0].length),council)){multiColumn=true;break;}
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

// Recheck source offsets on both import and display. Uncertain words remain in the body.
export function inspectSpeakers(text,options={},parsed=splitSpeeches(text,options)){
 const issues=[],fields=[];let offset=0,named=0;
 const literal=s=>tight(s||'').normalize('NFKC');
 for(const b of parsed.blocks){
  if(b.start!==offset||b.start>b.headerEnd||b.headerEnd>b.end||b.end>text.length)throw Error('発言範囲の不整合');
  offset=b.end;
  if(b.type!=='speech')continue;
  const raw=literal(text.slice(b.start,b.headerEnd)),who=literal(b.name),job=literal(b.role);
  if(!raw.includes(who)||!job||(!raw.includes(job)&&!raw.replace(who,'').includes(job)))fields.push(b.start);
  if(b.name){named++;continue}
  if(!/^(?:(?:副|臨時)?(?:議長|委員長|町長|市長|村長)|教育長|[一-龥]{1,12}課長|[0-9０-９]{1,3}番(?:議員)?)$/u.test(tight(b.role)))continue;
  const rest=text.slice(b.headerEnd,Math.min(b.end,b.headerEnd+32));
  if(/^\s*([一-龥]{1,10}長)\s*\n[○〇◯◎●◆]\1(?:\s|$)/u.test(text.slice(b.headerEnd,b.end+20)))continue;
  if(/^\s{1,6}(?:[一-龥々髙﨑]{2,6}(?:議員|委員|君|さん)?|[一-龥々髙﨑]{1,4}[ 　][一-龥々髙﨑]{1,4})(?=\s|[：:])/u.test(rest)&&!/^\s*(?:議長|議員|委員長|委員|以上|休憩|開議|再開|事務局長|質問|答弁|異議なし|日程第|次第)(?:\s|$)/u.test(rest))issues.push(b.start);
 }
 if(offset!==text.length)throw Error('発言区間の欠落');
 return {speeches:parsed.speechCount,named,ambiguous:parsed.ambiguous,issues,fields};
}
export function speakerNotice(result){
 if(result.fields?.length)return '発言者欄の原文表記をご確認ください。';
 if(result.ambiguous)return '段組みの発言順を確認してください。';
 if(!result.speeches)return '発言者を自動判別できません。原文をご確認ください。';
 return result.issues.length?'発言者名が本文に残っている可能性があります（'+result.issues.length+'件）。原文をご確認ください。':'';
}
