import registry from './council-registry.mjs';
import owners from './source-owners.mjs';
const {areas,hosts}=registry;
const clean=s=>String(s||'').normalize('NFKC').replace(/[\s\u200b\ufeff]/gu,'');
const groups=new Map();
for(const [c,[pref,n]] of Object.entries(areas)){
 if(!groups.has(n))groups.set(n,[]);
 groups.get(n).push(c);
}
// Printed names are supporting evidence only. These observations are not terms of office.
const evidence={
 '01520':'深澤博幸 佐藤忠志 高橋秀明 高橋秀之 植村敦 無量谷隆 齋賀弘孝 西澤裕之 岡田英樹 藤田秀紀',
 '47350':'赤嶺奈津江 照屋仁士 浦崎みゆき',
 '27381':'森田忠彦 山田強 中村直幸 松井謙昌 斧田秀明 岡野秀子 早瀬和信 西田いく子 濵地知英 村井浩二 田中祐二 村岡篤',
 '28464':'松浦崇志 中島貞次 首藤佳隆 沖汐守彦 吉田智子 清原良典 田中秀彦 榮藤雅雄 糸井香代子',
 '02445':'夏堀文孝 工藤正孝 工藤祐直 工藤愛 松本啓吾 久保利樹 夏堀嘉一郎 坂本典男 滝田勉 八木田憲司 佐々木俊昭',
 '20304':'由井秀樹 由井明彦 中島修',
 '20543':'西原澄夫 藤沢敏和 内山信行 梨本進',
 '43348':'上田泰弘 上田孝 吉住慎二'
};
const hits=(code,s)=>(evidence[code]||'').split(' ').filter(x=>x&&s.includes(x)).length;
function source(code,url){
 try{
  const u=new URL(url);
  if(u.protocol!=='https:'||u.username||u.password||u.port)return false;
  if(u.hostname==='ssp.kaigiroku.net')return code==='32202'&&u.pathname==='/tenant/hamada/MinuteView.html'&&u.searchParams.getAll('tenant_id').join(',')==='262';
  return hosts[code]===u.hostname;
 }catch{return false}
}
const titles=[...groups.keys()].sort((a,b)=>b.length-a.length);
export function identify({code,name,pref,url,text,sha,title='',mode='register',sampleOwner}){
 const result=(status,reason)=>({status,reason});
 const stop=r=>result('reject',r),wait=r=>result('review',r),ok=r=>result('pass',r);
 if(!Object.hasOwn(areas,code)||!Object.hasOwn(hosts,code))return wait('自治体コード・公式サイトの確認が必要です');
 const [region,town]=areas[code],peers=groups.get(town),label=town+'議会';
 if(name&&![town,label,region+label,region+town].includes(clean(name))||pref&&pref!==region)return stop('自治体コードと地域・議会名が異なります');
 if(mode!=='demo'&&!source(code,url))return stop('公式配布元または会議録サービスの契約先が異なります');
 const owner=Object.hasOwn(owners,sha)?owners[sha]:null;
 if(owner&&owner!==code||sampleOwner&&sampleOwner!==code)return stop('別の議会に紐付く原本です');
 const body=clean(text),head=body.slice(0,4500),intro=head.slice(0,280),caption=clean(title);
 const count=hits(code,head+body.slice(-800));
 if(!body)return wait('原本の文字を読み取れません');
 const qualified=(s,r)=>new RegExp(r+"(?:[一-龥々ヶ]{1,9}郡)?"+town).test(s);
 for(const s of [caption,intro]){
  const pos=s.indexOf('議会');
  if(pos>=0){
   const m=titles.find(t=>s.slice(0,pos).endsWith(t));
   if(m&&m!==town)return stop('見出しの議会名が異なります');
  }
  if(peers.some(c=>c!==code&&qualified(s,areas[c][0])))return stop('同名自治体の都道府県が異なります');
 }
 for(const other of peers)if(other!==code&&hits(other,head)>=2)return stop('同名の別議会の出席者が複数一致します');
 if(mode==='demo'&&sampleOwner===code)return ok('配布見本の原本照合済み');
 if(!body.includes(town)){
  if(owner===code&&count>=2)return ok('原本と複数の人名を照合');
  return wait('本文に自治体名がなく、所属を特定できません');
 }
 if(peers.length>1){
  if(owner===code&&(count||qualified(head,region)))return ok('同名議会を原本と地域・人名で照合');
  if(!qualified(intro,region))return wait('同名の自治体があります。都道府県を含む原本表題または照合済み原本が必要です');
 }
 if(!owner&&!intro.includes(label)&&!qualified(intro,region)&&!head.includes(label+'会議録'))return wait('会議録の表題から登録先を特定できません');
 return ok(owner?'原本と自治体名を照合':'自治体の表題を照合');
}
