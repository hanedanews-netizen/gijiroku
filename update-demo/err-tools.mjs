import {calendarEngine,rustLiterals,rustSymbolLiterals,rustCrc,textRustStatus} from '../assets/rust-text.mjs?v=3';
// Browser-local subset of MIN-ERR mechanical screening concepts. Candidates require human review.
// E02 repeat, E03 conversion, E08 dates, E09 number notation, E10 symbols; selected V4 literal rules.
const literal=[
 ['V4-定型語','ご説明明','ご説明','文字の重複'],
 ['V4-定型語','委員員会','委員会','文字の重複'],
 ['V4-定型語','予算算案','予算案','文字の重複'],
 ['V4-定型語','ご覧覧','ご覧','文字の重複'],
 ['V4-定型語','しなけれれば','しなければ','文字の重複'],
 ['V4-定型語','いただけけ','いただけ','文字の重複'],
 ['V4-定型語','議案案第','議案第','文字の重複'],
 ['V4-定型語','ご協力力','ご協力','文字の重複'],
 ['V4-定型語','ご理解解','ご理解','文字の重複'],
 ['E03-001','条例を施工','条例を施行','法令の用語・誤変換候補'],
 ['E03-002','法律を施工','法律を施行','法令の用語・誤変換候補'],
 ['E03-003','工事を施行','工事を施工','工事用語・誤変換候補'],
 ['E03-005','電子決裁サービス','電子決済サービス','誤変換候補'],
 ['E03-006','議会の回帰','議会の会期','誤変換候補']
];
const words=['考えております','申し上げまして','お願い申し上げ','いただきまして','ご報告いたし','ご説明申し上げ','させていただき','しなければなら','する必要があり','ということでござい'];
const weekdays='日月火水木金土';
// Per-size policy: benchmark once only when the verified engine is ready.
const engineChoice=new Map();
const markLiteral=value=>{if(typeof document!=='undefined')document.documentElement.dataset.hdiErrLiteral=value;};
function jsLiteralHits(text,rules){const out=[];for(let id=0;id<rules.length;id++){const r=rules[id];let at=0;while((at=text.indexOf(r.bad,at))!==-1){out.push([id,at]);at+=r.bad.length;}}return out;}
function literalHits(text,rules,mode){
 const js=()=>jsLiteralHits(text,rules),rust=()=>rustLiterals(text,rules.map(r=>r.bad));
 const finish=(v,name)=>{markLiteral(name);return v;};
 if(mode==='javascript'||(mode==='auto'&&(text.length<256||textRustStatus()!=='rust-wasm')))return finish(js(),'javascript');
 if(mode==='rust'){const r=rust();return r===null?finish(js(),'javascript'):finish(r,'rust-wasm');}
 const bucket=Math.floor(Math.log2(Math.max(text.length,1))/2);
 if(engineChoice.has(bucket)){if(engineChoice.get(bucket)==='rust'){const r=rust();if(r!==null)return finish(r,'rust-wasm');}return finish(js(),'javascript');}
 const t=performance.now(),j=js(),jsMs=performance.now()-t,t2=performance.now(),r=rust(),rustMs=performance.now()-t2;
 const order=(a,b)=>a[0]-b[0]||a[1]-b[1];
 const same=r!==null&&r.length===j.length&&r.slice().sort(order).every((x,i)=>x[0]===j[i][0]&&x[1]===j[i][1]);
 const use=same&&rustMs<jsMs*.8;engineChoice.set(bucket,use?'rust':'javascript');return finish(use?r:j,use?'rust-wasm':'javascript');
}
// ASCII-only lowercasing preserves UTF-16 offsets, including malformed surrogates.
const entities={'&amp;':'&','&lt;':'<','&gt;':'>','&nbsp;':' ','&quot;':'"'};
const badSymbols=['\ufffd','\u200b','\u2060','\ufeff'];
const symbolPatterns=[...Object.keys(entities),...badSymbols];
const symbolChoice=new Map();
function symbolRecord(text,id,at){
 const original=text.slice(at,at+symbolPatterns[id].length);
 return id<5?{rule:'E10-001',type:'HTML実体参照の残存',start:at,original,suggestion:entities[symbolPatterns[id]],reason:'文字の変換記号が残っています。原文の文字を確認してください。'}:{rule:'E10-003',type:'異常・不可視文字',start:at,original,suggestion:original==='\ufffd'?null:'',reason:'抽出時の異常文字候補です。元の資料を確認してください。'};
}
function symbolCandidates(text,mode){
 const js=()=>{
  const hits=[];
  for(const m of text.matchAll(/&(?:amp|lt|gt|nbsp|quot);/gi))hits.push(symbolRecord(text,symbolPatterns.indexOf(m[0].toLowerCase()),m.index));
  for(const m of text.matchAll(/[\ufffd\u200b\u2060\ufeff]/g))hits.push(symbolRecord(text,symbolPatterns.indexOf(m[0]),m.index));
  return hits;
 };
 const rust=()=>{
  const lowered=text.replace(/[A-Z]/g,c=>c.toLowerCase());
  const hits=rustSymbolLiterals(lowered,symbolPatterns);
  return hits===null?null:hits.sort((a,b)=>(a[0]>=5)-(b[0]>=5)||a[1]-b[1]).map(([id,at])=>symbolRecord(text,id,at));
 };
 const finish=(v,engine)=>{if(typeof document!=='undefined')document.documentElement.dataset.hdiErrSymbol=engine;return v;};
 if(mode==='javascript'||textRustStatus()!=='rust-wasm'||(mode==='auto'&&text.length<256))return finish(js(),'javascript');
 if(mode==='rust'){const r=rust();return r===null?finish(js(),'javascript'):finish(r,'rust-wasm');}
 const bucket=Math.floor(Math.log2(Math.max(text.length,1))/2);
 if(symbolChoice.has(bucket)){if(symbolChoice.get(bucket)==='rust'){const r=rust();if(r!==null)return finish(r,'rust-wasm');}return finish(js(),'javascript');}
 const t=performance.now(),j=js(),jms=performance.now()-t,t2=performance.now(),r=rust(),rms=performance.now()-t2;
 const use=r!==null&&JSON.stringify(r)===JSON.stringify(j)&&rms<jms*.8;
 symbolChoice.set(bucket,use?'rust':'javascript');return finish(use?r:j,use?'rust-wasm':'javascript');
}
const jsCalendar={
 weekday(y,month,day){
  const dt=new Date(Date.UTC(y,month-1,day));
  if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==month-1||dt.getUTCDate()!==day)return 7;
  return dt.getUTCDay();
 },
 numberCheck(a){
  if((a.match(/\./g)||[]).length>1||a.includes(',')&&!/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(a))return /^\d+(?:,\d+)+$/.test(a)?2:1;
  return 0;
 }
};
function checkCalendar(text,validator){
 const rows=[];
 const add=(...row)=>rows.push(row);
 // Full-width digits are normalized for validation; replacement changes only the weekday.
 const num=x=>Number(x.normalize('NFKC'));
 const rx=/(?:(令和|平成|昭和)(元|[0-9０-９]{1,2})年|([12１２][0-9０-９]{3})年)?([0-9０-９]{1,2})月([0-9０-９]{1,2})日(?:[（(]([月火水木金土日])(?:曜(?:日)?)?[）)])?/g;
 for(const m of text.matchAll(rx)){
  const year=m[1]?({令和:2018,平成:1988,昭和:1925}[m[1]]+(m[2]==='元'?1:num(m[2]))):m[3]?num(m[3]):null;
  const month=num(m[4]),day=num(m[5]), y=year??2000,weekday=validator.weekday(y,month,day);
  if(weekday===7){add('E08-001','存在しない日付',m.index,m[0],null,'暦上に存在しない日付です。正しい日付を資料で確認して入力してください。');continue;}
  if(year&&m[6]&&weekdays[weekday]!==m[6]){
   const correct=weekdays[weekday];
   add('E08-002','日付と曜日の不一致',m.index,m[0],m[0].replace(/([（(])[月火水木金土日]((?:曜(?:日)?)?[）)])$/, '$1'+correct+'$2'),'記載された年月日を暦で計算すると'+correct+'曜日です。日付自体が正しいか確認してください。');
  }
 }
 for(const m of text.matchAll(/(?<![0-9０-９])([0-9０-９]+(?:[,.，．][0-9０-９]+){2,})(?=円|人|件|％|%|平方メートル)/g)){
  const a=m[0].normalize('NFKC');
  const issue=validator.numberCheck(a);
  if(issue){
   // Grouping only; never guess a different numerical value.
   const suggestion=issue===2?a.replace(/,/g,'').replace(/\B(?=(\d{3})+(?!\d))/g,','):null;
   add('E09-001','数値の桁区切り・小数点',m.index,m[0],suggestion,'数字と桁区切りが不自然です。金額・人数などの数値そのものは必ず資料で照合してください。');
  }
 }
 return rows;
}
const calendarChoice=new Map();
function calendarCandidates(text,mode){
 const finish=(rows,name)=>{
  if(typeof document!=='undefined')document.documentElement.dataset.hdiErrCalendar=name;
  return rows;
 };
 const js=()=>checkCalendar(text,jsCalendar);
 const wasm=calendarEngine();
 const bucket=Math.floor(Math.log2(Math.max(1,text.length))/2);
 const choice=calendarChoice.get(bucket);
 if(!wasm||mode==='javascript'||(mode==='auto'&&(text.length<256||choice===false)))
  return finish(js(),'javascript');
 try{
  if(mode==='rust'||choice===true)return finish(checkCalendar(text,wasm),'rust-wasm');
  const start=performance.now(),baseline=js(),mid=performance.now();
  const result=checkCalendar(text,wasm),elapsed=performance.now()-mid;
  const use=elapsed<(mid-start)*0.8&&JSON.stringify(result)===JSON.stringify(baseline);
  calendarChoice.set(bucket,use);
  return use?finish(result,'rust-wasm'):finish(baseline,'javascript');
 }catch{
  calendarChoice.set(bucket,false);
  return finish(js(),'javascript');
 }
}
export function detectErrors(text,{engine='auto'}={}){
 const found=[];
 const add=(rule,type,start,original,suggestion,reason)=>{if(original.length&&original!==suggestion)found.push({rule,type,start,end:start+original.length,original,suggestion,reason});};
 for(const [id,at] of literalHits(text,literalRules,engine)){const r=literalRules[id];add(r.rule,r.type,at,r.bad,r.good,r.reason);}
 for(const q of calendarCandidates(text,engine))add(...q);
 for(const q of symbolCandidates(text,engine))add(q.rule,q.type,q.start,q.original,q.suggestion,q.reason);
 // Stable document order; overlapping candidates are re-evaluated after each decision.
 const out=[];
 for(const q of found.sort((a,b)=>a.start-b.start||b.original.length-a.original.length||a.rule.localeCompare(b.rule))){if(!out.some(p=>p.start<q.end&&q.start<p.end))out.push(q);}
 return out;
}
export function unresolvedErrors(item){
 const all=detectErrors(item.text);
 if(item.realTraining)return item.trainingTargets.map(t=>all.find(q=>t.start===q.start&&t.original===q.original&&t.suggestion===q.suggestion)||{...t,rule:t.rule||'TRAINING',type:t.type||'練習用誤記',reason:'練習用に追加された未確認箇所です。本文と原本を照合してください。'}).sort((a,b)=>a.start-b.start);
 return all.filter(q=>!item.ack.some(a=>a.rule===q.rule&&a.start===q.start&&a.original===q.original));
}
export function applyCorrection(item,q,replacement,{allowTrainingMismatch=false}={}){
 if(item.text.slice(q.start,q.end)!==q.original)throw Error('対象の本文が変更されています。再検査してください。');
 const trainingMismatch=item.realTraining&&replacement!==q.suggestion;
 if(replacement===q.original&&!(item.realTraining&&allowTrainingMismatch))throw Error('訂正前と同じ内容です。');
 if(trainingMismatch&&!allowTrainingMismatch)throw Error('原文と一致する訂正候補を入力してください。');
 if(item.realTraining&&!item.trainingTargets.some(t=>t.start===q.start&&t.original===q.original&&t.suggestion===q.suggestion))throw Error('対象の練習項目が見つかりません。');
 const delta=replacement.length-q.original.length;
 item.text=item.text.slice(0,q.start)+replacement+item.text.slice(q.end);
 if(item.realTraining){
  item.trainingTargets=item.trainingTargets.filter(t=>!(t.start===q.start&&t.original===q.original)).map(t=>t.start>=q.end?{...t,start:t.start+delta,end:t.end+delta}:t);
  item.trainingDiffs=(item.trainingDiffs||[]).map(t=>t.start>=q.end?{...t,start:t.start+delta,end:t.end+delta}:t);
  if(trainingMismatch)item.trainingDiffs.push({start:q.start,end:q.start+replacement.length,actual:replacement,expected:q.suggestion});
  item.mismatchConfirmed=false;
 }
 item.ack=item.ack.flatMap(a=>a.start>=q.end?[{...a,start:a.start+delta,end:a.end+delta}]:a.end<=q.start?[a]:[]);
 item.changes.push({rule:q.rule,type:q.type,before:q.original,after:replacement,status:trainingMismatch?'試験用の原本不一致':'訂正',...(trainingMismatch?{expected:q.suggestion}: {})});
 item.confirmed=false;
}
export function keepOriginal(item,q,reason){
 if(!reason.trim())throw Error('原文を維持する理由を入力してください。');
 item.ack.push({rule:q.rule,start:q.start,end:q.end,original:q.original});
 item.changes.push({rule:q.rule,type:q.type,before:q.original,after:q.original,status:'原文維持',reason:reason.trim()});
 item.confirmed=false;
}
// Minimal standards-based Word document: regenerated paragraphs, no macros or external relationships.
const enc=new TextEncoder();
const xmlEscape=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const xmlOk=s=>!/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(s);
const table=new Uint32Array(256);for(let i=0;i<256;i++){let x=i;for(let k=0;k<8;k++)x=x&1?0xedb88320^(x>>>1):x>>>1;table[i]=x>>>0;}
function crc32(bytes){const accelerated=rustCrc(bytes);if(accelerated!==null)return accelerated;let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function packZip(files){
 const blocks=[],central=[];let off=0,cs=0;
 const make=n=>new Uint8Array(n);
 const put16=(a,o,v)=>new DataView(a.buffer).setUint16(o,v,true);
 const put32=(a,o,v)=>new DataView(a.buffer).setUint32(o,v,true);
 for(const [name,content] of files){
  const n=enc.encode(name), data=enc.encode(content),crc=crc32(data),l=make(30+n.length),c=make(46+n.length);
  put32(l,0,0x04034b50);put16(l,4,20);put16(l,6,0x800);put16(l,12,0x21);put32(l,14,crc);put32(l,18,data.length);put32(l,22,data.length);put16(l,26,n.length);l.set(n,30);
  put32(c,0,0x02014b50);put16(c,4,20);put16(c,6,20);put16(c,8,0x800);put16(c,14,0x21);put32(c,16,crc);put32(c,20,data.length);put32(c,24,data.length);put16(c,28,n.length);put32(c,42,off);c.set(n,46);
  blocks.push(l,data);central.push(c);off+=l.length+data.length;cs+=c.length;
 }
 const end=make(22);put32(end,0,0x06054b50);put16(end,8,files.length);put16(end,10,files.length);put32(end,12,cs);put32(end,16,off);
 return new Blob([...blocks,...central,end],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
export function makeWord(text){
 if(!xmlOk(text))throw Error('Word XMLに保存できない文字が含まれます。本文を確認してください。');
 const p=text.split('\n').map(line=>'<w:p><w:r>'+line.split('\t').map((piece,i)=>(i?'<w:tab/>':'')+'<w:t xml:space="preserve">'+xmlEscape(piece)+'</w:t>').join('')+'</w:r></w:p>').join('');
 const prefix='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
 const doc=prefix+'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+p+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>';
 return packZip([
 ['[Content_Types].xml',prefix+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
 ['_rels/.rels',prefix+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
 ['word/document.xml',doc]
 ]);
}

// Generate an isolated training copy from extracted official text. Only reversible
// spelling/spacing errors are introduced. No decisions, names or numbers are changed.
const trainingPairs=[
 ...literal.filter(x=>x[3]==='文字の重複'||x[0]==='E03-006').map(x=>[x[2],x[1]]),
 ...words.map(w=>[w,w+w]),
 ['議会','議議会'],['会議','会会議'],['説明','説説明'],['出席','出出席'],
 ['質問','質質問'],['資料','資資料'],['議事','議議事'],['確認','確確認']
];
const trainingRepeat=[['議議会','議会'],['会会議','会議'],['説説明','説明'],['出出席','出席'],['質質問','質問'],['資資料','資料'],['議議事','議事'],['確確認','確認']];
for(const [bad,good] of trainingRepeat)literal.push(['V4-練習用定型語',bad,good,'文字の重複']);
const literalRules=literal.map(([rule,bad,good,type])=>({rule,bad,good,type,reason:'定型語の表記や文脈を原本・資料と照合してください。'})).concat(words.filter(Boolean).map(word=>({rule:'E02-001',bad:word+word,good:word,type:'語句の連続重複',reason:'同じ語句が続いています。発言の意図と原本を確認してください。'})));
export function seedOfficialTraining(original,limit=6){
 if(typeof original!=='string'||original.length<30)throw Error('練習用原文が短すぎます。');
 let text=original;const targets=[];
 const seen=new Set();
 // Search throughout the document, preserving the exact original segment. Pick each type once first.
 const choices=[];
 for(const [good,bad] of trainingPairs){
  if(seen.has(good))continue;seen.add(good);
  for(let at=original.indexOf(good);at!==-1;at=original.indexOf(good,at+good.length)){
   if(choices.some(c=>Math.abs(c.at-at)<35))continue;
   // Test the existing detector on a short surrounding window.
   const lo=Math.max(0,at-20),hi=Math.min(original.length,at+good.length+20);
   const sample=original.slice(lo,at)+bad+original.slice(at+good.length,hi);
   const q=detectErrors(sample).find(q=>q.start===at-lo&&q.original===bad&&q.suggestion===good);
   if(q){choices.push({at,good,bad});break;}
  }
  if(choices.length>=limit)break;
 }
 choices.sort((a,b)=>a.at-b.at);
 let shift=0;
 for(const c of choices){
  let start=c.at+shift;
  text=text.slice(0,start)+c.bad+text.slice(start+c.good.length);
  targets.push({start,end:start+c.bad.length,original:c.bad,suggestion:c.good});shift+=c.bad.length-c.good.length;
 }
 const detected=detectErrors(text);
 if(!targets.length||targets.some(t=>!detected.some(q=>q.start===t.start&&q.original===t.original&&q.suggestion===t.suggestion)))throw Error('原文から安全な練習用の誤記を生成できませんでした。');
 for(const t of targets){const q=detected.find(q=>q.start===t.start&&q.original===t.original&&q.suggestion===t.suggestion);t.rule=q.rule;t.type=q.type;}
 return {text,targets};
}
export function exactTrainingMatch(item){
 return !item.realTraining||(!item.trainingTargets.length&&item.text===item.sourceText&&(!item.sourceDate||item.date===item.sourceDate)&&(!item.sourceTitle||item.title===item.sourceTitle));
}

// Create a visibly different, typographical (not factual) training alternative.
export function alternativeTrainingAnswer(q){
 const good=q.suggestion??'',chars=Array.from(good);
 if(!chars.length)return q.original+'（練習）';
 for(const c of [chars[0]+good,good+chars.at(-1),good+chars.at(-1)+chars.at(-1)])if(c!==q.original&&c!==good)return c;
 return good+'（練習）';
}

