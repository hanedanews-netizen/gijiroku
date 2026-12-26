export const firstPublicYear=code=>["01547","02445","03322","04444","04445","06324","06365","07344","07521","08442","08443","10421","10444","11362","12403","12441","18501","20350","21303","22302","22304","22305","22344","26407","27321","27366","27381","27383","28464","28586","29342","29344","29427","30421","33346","35344","39387","43423","45382","45443"].includes(code)?2022:2023;
// Private, tab-session state. No server, URL payload, localStorage, or public data changes.
export const COUNCILS=Object.freeze({"01547":"小清水町議会","02445":"南部町議会","03322":"矢巾町議会","04444":"色麻町議会","04445":"加美町議会","06324":"大江町議会","06365":"大蔵村議会","07344":"天栄村議会","07521":"三春町議会","08442":"美浦村議会","08443":"阿見町議会","10421":"中之条町議会","10444":"川場村議会","11362":"皆野町議会","12403":"九十九里町議会","12441":"大多喜町議会","18501":"若狭町議会","20350":"長和町議会","21303":"笠松町議会","22302":"河津町議会","22304":"南伊豆町議会","22305":"松崎町議会","22344":"小山町議会","26407":"京丹波町議会","27321":"豊能町議会","27366":"岬町議会","27381":"太子町議会","27383":"千早赤阪村議会","28464":"太子町議会","28586":"新温泉町議会","29342":"平群町議会","29344":"斑鳩町議会","29427":"河合町議会","30421":"那智勝浦町議会","33346":"和気町議会","35344":"平生町議会","39387":"仁淀川町議会","43423":"南小国町議会","45382":"国富町議会","45443":"五ヶ瀬町議会","01571":"豊浦町議会","20543":"高山村議会","01407":"仁木町議会","20451":"朝日村議会","01459":"美瑛町議会","20304":"川上村議会","01664":"標茶町議会","02304":"蓬田村議会","11341":"滑川町議会","43403":"大津町議会","29441":"吉野町議会","43348":"美里町議会","47327":"北中城村議会","46529":"喜界町議会","36403":"藍住町議会","36401":"松茂町議会","29343":"三郷町議会","29386":"御杖村議会","13308":"奥多摩町議会","46501":"中種子町議会","19365":"身延町議会","22301":"東伊豆町議会","29362":"三宅町議会","42321":"東彼杵町議会","43444":"甲佐町議会","45361":"高原町議会","46490":"錦江町議会","46525":"瀬戸内町議会","46527":"龍郷町議会","01520":"幌延町議会","03483":"岩泉町議会",'47350':'南風原町議会','47328':'中城村議会','40205':'飯塚市議会','32202':'浜田市議会','10523':'千代田町議会','12426':'長柄町議会','46468':'大崎町議会','01432':'新十津川町議会','01586':'むかわ町議会'});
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
export function councilURL(code,path=''){if(Object.hasOwn({"01547":"小清水町議会","02445":"南部町議会","03322":"矢巾町議会","04444":"色麻町議会","04445":"加美町議会","06324":"大江町議会","06365":"大蔵村議会","07344":"天栄村議会","07521":"三春町議会","08442":"美浦村議会","08443":"阿見町議会","10421":"中之条町議会","10444":"川場村議会","11362":"皆野町議会","12403":"九十九里町議会","12441":"大多喜町議会","18501":"若狭町議会","20350":"長和町議会","21303":"笠松町議会","22302":"河津町議会","22304":"南伊豆町議会","22305":"松崎町議会","22344":"小山町議会","26407":"京丹波町議会","27321":"豊能町議会","27366":"岬町議会","27381":"太子町議会","27383":"千早赤阪村議会","28464":"太子町議会","28586":"新温泉町議会","29342":"平群町議会","29344":"斑鳩町議会","29427":"河合町議会","30421":"那智勝浦町議会","33346":"和気町議会","35344":"平生町議会","39387":"仁淀川町議会","43423":"南小国町議会","45382":"国富町議会","45443":"五ヶ瀬町議会","01571":"豊浦町議会","20543":"高山村議会","01407":"仁木町議会","20451":"朝日村議会","01459":"美瑛町議会","20304":"川上村議会","01664":"標茶町議会","02304":"蓬田村議会","11341":"滑川町議会","43403":"大津町議会","29441":"吉野町議会","43348":"美里町議会","47327":"北中城村議会","46529":"喜界町議会","36403":"藍住町議会","36401":"松茂町議会","29343":"三郷町議会","29386":"御杖村議会","13308":"奥多摩町議会","46501":"中種子町議会","19365":"身延町議会","22301":"東伊豆町議会","29362":"三宅町議会","42321":"東彼杵町議会","43444":"甲佐町議会","45361":"高原町議会","46490":"錦江町議会","46525":"瀬戸内町議会","46527":"龍郷町議会","01520":"幌延町議会","03483":"岩泉町議会"},code)&&/^202[2345]\/$/.test(path))path='?year='+path.slice(0,4);return new URL(code+'/'+path,baseURL).href;}
export function meetingURL(code,id){const u=new URL(councilURL(code,'2026/'));u.searchParams.set('meeting',id);return u.href;}

