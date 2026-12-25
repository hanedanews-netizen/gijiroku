// Private, tab-session state. No server, URL payload, localStorage, or public data changes.
export const COUNCILS=Object.freeze({"19365":"身延町議会","22301":"東伊豆町議会","29362":"三宅町議会","42321":"東彼杵町議会","43444":"甲佐町議会","45361":"高原町議会","46490":"錦江町議会","46525":"瀬戸内町議会","46527":"龍郷町議会","01520":"幌延町議会","03483":"岩泉町議会",'47350':'南風原町議会','47328':'中城村議会','40205':'飯塚市議会','32202':'浜田市議会','10523':'千代田町議会','12426':'長柄町議会','46468':'大崎町議会','01432':'新十津川町議会','01586':'むかわ町議会'});
export const KEY='hdi-gijiroku-private-demo-v2';
export const TTL=3600000;
export function clearState(){try{sessionStorage.removeItem(KEY);sessionStorage.removeItem(KEY+'-seats')}catch{}}
export function loadState(now=Date.now()){
 try{
  const raw=sessionStorage.getItem(KEY);if(!raw)return null;
  const x=JSON.parse(raw);
  if(x.version!==2||!Object.hasOwn(COUNCILS,x.council)||!Number.isFinite(x.deadline)||x.deadline<=now||x.deadline>now+TTL||!Array.isArray(x.meetings)||x.meetings.length>10||!Array.isArray(x.pending)||x.pending.length+x.meetings.length>10){clearState();return null;}
  if(x.meetings.some(m=>!m||typeof m.id!=='string'||!/^2026-\d\d-\d\d$/.test(m.date)||typeof m.title!=='string'||typeof m.text!=='string'||!Number.isFinite(m.registeredAt))){clearState();return null;}
  return x;
 }catch{clearState();return null;}
}
export function saveState(council,deadline,meetings,pending=[]){
 if(!Object.hasOwn(COUNCILS,council)||deadline<=Date.now())throw Error('デモ有効期限が終了しました。');
 try{sessionStorage.setItem(KEY,JSON.stringify({version:2,council,deadline,meetings,pending}));}
 catch{throw Error('タブ内の一時保存容量を超えたか、一時保存が無効です。登録は確定していません。小さな原本を試すか、確認待ちのファイルを減らしてください。');}
}
export function compactMeeting(item){
 // A confirmed record needs only generated text, provenance and correction history.
 // Keep the original extraction only for pending (unconfirmed) work.
 const {originalText,sourceText,local,...m}=item;
 return {...m,id:item.id||crypto.randomUUID(),sourceText:item.realTraining&&!item.registeredMismatch?item.text:undefined};
}
export const baseURL=new URL('../',import.meta.url);
export function councilURL(code,path=''){if(Object.hasOwn({"19365":"身延町議会","22301":"東伊豆町議会","29362":"三宅町議会","42321":"東彼杵町議会","43444":"甲佐町議会","45361":"高原町議会","46490":"錦江町議会","46525":"瀬戸内町議会","46527":"龍郷町議会","01520":"幌延町議会","03483":"岩泉町議会"},code)&&/^202[345]\/$/.test(path))path='?year='+path.slice(0,4);return new URL(code+'/'+path,baseURL).href;}
export function meetingURL(code,id){const u=new URL(councilURL(code,'2026/'));u.searchParams.set('meeting',id);return u.href;}

