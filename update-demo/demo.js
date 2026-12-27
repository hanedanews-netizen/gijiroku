import {begin,settings,draw} from './flow.mjs?v=80';
import {inspectDate} from '../assets/meeting-date.mjs';
import {wordTables,inspectPage,review,summary} from './layout-check.mjs';
import {inspectSpeakers,speakerNotice} from '../assets/demo-speakers.mjs?v=source3';
import {identify} from '../assets/council-identity.mjs';
const practiceFiles=new Set(['dc8552dc40dc74150f11aba676f29bf1b6511464c687b6ba9bb6684ed1e21889','0d45cb848aca1a067dcf64f3d3e7c87628aa2460926bb783d0af0fa75fc08dd5']);
function checkCouncil(sha,text,title=''){
 const code=$('council').value;
 const owners=new Set(Object.entries(window.realSamples).filter(([,v])=>v.files?.some(f=>f.sha===sha)).map(([c])=>c));
 if(Object.hasOwn(window.officialSamples,sha))owners.add('47350');
 if(sha===nakaHash)owners.add('47328');
 ensure(owners.size<=1,'複数の議会に紐付いたファイルです。');
 const practice=practiceFiles.has(sha)||Object.hasOwn(window.practiceSamples,sha);
 const result=identify({mode:'demo',code,text,title,sha,sampleOwner:[...owners][0]||(practice?code:null)});
 ensure(result.status==='pass',(result.status==='reject'?'議会不一致':'議会照合保留')+'：'+result.reason+'。登録先と公式原本を確認してください。');
 return practice?'練習用ファイルの照合済み':result.reason;
}
function checkNames(item){
 const result=inspectSpeakers(item.text,{council:$('council').value,pdf:item.ext==='pdf'});
 return result;
}
import {mountReader} from '../assets/demo-reader.mjs?v=source3';
import {verifyWordBody} from '../assets/word-integrity.mjs?v=calendar4';
import {initTextRust} from '../assets/rust-text.mjs?v=3';
import {mountSeatEditor,showSeatReview} from '../assets/seat-editor.mjs?v=20261226-seat4';
import {normalizePdfPages,pdfItemsToPage} from '../assets/pdf-page-normalizer.mjs?v=calendar4';
import {detectErrors,unresolvedErrors,applyCorrection,keepOriginal,makeWord,seedOfficialTraining,exactTrainingMatch,alternativeTrainingAnswer} from './err-tools.mjs?v=calendar4';
import {COUNCILS,standalone,firstPublicYear,loadState,saveState,clearState,compactMeeting,councilURL,meetingURL} from '../assets/demo-state.mjs?v=flow80';
const $=id=>document.getElementById(id), MAX=25*1024*1024, TTL=60*60*1000, NS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
let deadline=0, epoch=0, pending=[], meetings=[], selected=null, busy=false, pdfTask=null;
const downloadUrls=new Set();
const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(label,fn,cls)=>{const b=node('button',label,cls);b.type='button';b.addEventListener('click',()=>{if(active())fn();});return b;};
const link=(label,href,external=false)=>{const a=node('a',label);a.href=href;if(external){a.target='_blank';a.rel='noopener noreferrer';}return a;};
Object.assign(window.realSamples,{"19365":{"page":"https://www.town.minobu.lg.jp/page/1455.html","files":[]},"22301":{"page":"https://www.town.higashiizu.lg.jp/soshiki/gikai_jimukyoku/1/2/588.html","files":[]},"29362":{"page":"https://www.town.miyake.lg.jp/site/gikai/8736.html","files":[]},"42321":{"page":"https://www.town.higashisonogi.lg.jp/gyoseijoho/gikai/796.html","files":[]},"43444":{"page":"https://www.town.kosa.lg.jp/q/aview/149/464.html","files":[]},"45361":{"page":"https://www.town.takaharu.lg.jp/site/gikai/296447.html","files":[]},"46490":{"page":"https://www.town.kinko.lg.jp/gikai-h/chose/gikai/kaigiroku/kaigiroku.html","files":[]},"46525":{"page":"https://www.town.setouchi.lg.jp/gikai/gikaikaigiroku.html","files":[]},"46527":{"page":"https://www.town.tatsugo.lg.jp/gikai/r402teirei.html","files":[]},"01520":{"page":"https://www.town.horonobe.lg.jp/www4/section/gikai/le009f0000008a13.html","files":[]},"03483":{"page":"https://www.town.iwaizumi.lg.jp/docs/2018091200016/","files":[]}});
const nakaHash='4401d8ff9254fb2471db1d35b2e3a5903a19f1ab7fc9f2a25560e532735a394c';
const nakaNotice='【注意】2026年分の原本が用意されていないので、AIが作成した偽の議事録です。 発言・日程・議案・採決は架空です。議員名と議席は2025年3月4日の会議録を参考にしています。';
window.practiceSamples ??= {};
window.practiceSamples[nakaHash]={date:'2026-03-03',title:'【AI作成・偽の議事録】令和8年第2回中城村議会定例会（第2日目）',practice:true};
Object.assign(window.realSamples,{"01571":{"page":"https://www.town.toyoura.hokkaido.jp/hotnews/detail/00006367.html","files":[]},"20543":{"page":"https://www.vill.takayama.nagano.jp/docs/538546.html","files":[]},"01407":{"page":"https://www.town.niki.hokkaido.jp/section/gikai/irv97600000004s6.html","files":[]},"20451":{"page":"https://www.vill.asahi.nagano.jp/special/asahimuragikai/giketsu_kaigiroku/3957.html","files":[]},"01459":{"page":"https://www.town.biei.hokkaido.jp/administration/parliament/proceedings/proceedings7.html","files":[]},"20304":{"page":"https://www.vill.kawakami.nagano.jp/www/contents/1748241653956/index.html","files":[]},"01664":{"page":"https://town.shibecha.hokkaido.jp/gikai/gijiroku.html","files":[]},"02304":{"page":"https://www.vill.yomogita.lg.jp/sonsei/gikai/gijiroku.html","files":[]},"11341":{"page":"https://www.town.namegawa.saitama.jp/choseijoho/gikai/2236.html","files":[]},"43403":{"page":"https://www.town.ozu.kumamoto.jp/site/ozugikai/19659.html","files":[]},"29441":{"page":"https://www.town.yoshino.nara.jp/gikai/kaigiroku/1570.html","files":[]},"43348":{"page":"https://www.town.kumamoto-misato.lg.jp/soshiki/gikai_jimukyoku/1/1/2/590.html","files":[]},"47327":{"page":"https://www.vill.kitanakagusuku.lg.jp/kakuka/jimukyoku/giji/287.html","files":[]},"46529":{"page":"https://www.town.kikai.lg.jp/gikai/machi/gikai/kaigiroku.html","files":[]},"36403":{"page":"https://www.town.aizumi.lg.jp/gikai/minutes/r6.html","files":[]},"36401":{"page":"https://www.town.matsushige.tokushima.jp/docs/2015112600039/","files":[]},"29343":{"page":"https://www.town.sango.nara.jp/site/gikai/11721.html","files":[]},"29386":{"page":"https://www.vill.mitsue.nara.jp/kurashi/gyosei/gikai/887.html","files":[]},"13308":{"page":"https://www.town.okutama.tokyo.jp/gyosei/8/okutamachogikai/kaigiroku/index.html","files":[]},"46501":{"page":"https://town.nakatane.kagoshima.jp/gikai/kaigiroku/index.html","files":[]}});
Object.assign(window.realSamples,{"01547":{"page":"https://www.town.koshimizu.hokkaido.jp/gikai/detail/00009799.html","files":[]},"02445":{"page":"https://www.town.aomori-nanbu.lg.jp/site/gikai/6967.html","files":[]},"03322":{"page":"https://www.town.yahaba.iwate.jp/soshiki/gikai/yahabagikai/reiwa7gizi","files":[]},"04444":{"page":"https://www.town.shikama.miyagi.jp/soshiki/gikai/1/kaigiroku/3201.html","files":[]},"04445":{"page":"https://www.town.kami.miyagi.jp/choseijoho/kamimachigikai/gijiroku/4668.html","files":[]},"06324":{"page":"https://www.town.oe.yamagata.jp/government/chousei/council/chougikai_kaigiroku/1655","files":[]},"06365":{"page":"https://www.vill.ohkura.yamagata.jp/gyoseijoho/okurasongikai/2301.html","files":[]},"07344":{"page":"https://www.vill.tenei.fukushima.jp/site/gikai/kaigiroku-r07.html","files":[]},"07521":{"page":"https://www.town.miharu.fukushima.jp/site/gikai/kaigiroku07.html","files":[]},"08442":{"page":"https://www.vill.miho.lg.jp/gyousei/mihomura-annai/gikai/gikaikaigiroku/page016337.html","files":[]},"08443":{"page":"https://www.town.ami.lg.jp/0000000309.html","files":[]},"10421":{"page":"https://www.town.nakanojo.gunma.jp/site/nakanojo-gikai/1097.html","files":[]},"10444":{"page":"https://www.vill.kawaba.gunma.jp/kurashi/gikai/kaigiroku/","files":[]},"11362":{"page":"https://www.town.minano.saitama.jp/section/gikai/815/","files":[]},"12403":{"page":"https://www.town.kujukuri.chiba.jp/0000008719.html","files":[]},"12441":{"page":"https://www.town.otaki.chiba.jp/gyousei/gikai/1423.html","files":[]},"18501":{"page":"https://www.town.fukui-wakasa.lg.jp/soshiki/gikai_jimukyoku/gyomuannai/1/522.html","files":[]},"20350":{"page":"https://www.town.nagawa.nagano.jp/gyoseijoho/gikai/teireikai-rinjikai/1/2426.html","files":[]},"21303":{"page":"https://www.town.kasamatsu.gifu.jp/docs/2025030500045/","files":[]},"22302":{"page":"https://www.town.kawazu.shizuoka.jp/gyousei/gikai/kaigiroku/","files":[]},"22304":{"page":"https://www.town.minamiizu.shizuoka.jp/docs/2022012000012/","files":[]},"22305":{"page":"https://www.town.matsuzaki.shizuoka.jp/docs/2025102900018/","files":[]},"22344":{"page":"https://www.fuji-oyama.jp/page/1082.html","files":[]},"26407":{"page":"https://www.town.kyotamba.kyoto.jp/kakukakarasagasu/gikaijimukyoku/gyomuannai/1/1232.html","files":[]},"27321":{"page":"https://www.town.toyono.osaka.jp/gyousei/gikai/kaigi-jouhou-kekka/kaigiroku-honkaigi/page007194.html","files":[]},"27366":{"page":"https://www.town.misaki.osaka.jp/soshiki/gikai/chogikai/gijiroku/5473.html","files":[]},"27381":{"page":"https://www.town.taishi.osaka.jp/busyo/gikai_jimu/taishichougikai/kaigirokunoetsuran/6137.html","files":[]},"27383":{"page":"https://www.vill.chihayaakasaka.osaka.jp/kakuka/gikai/2_1/kaigiroku/11364.html","files":[]},"28464":{"page":"https://www.town.hyogo-taishi.lg.jp/soshikikarasagasu/taishityougikai/honkaiginnokaigiroku/7320.html","files":[]},"28586":{"page":"https://www.town.shinonsen.hyogo.jp/page/?mode=detail&page_id=1f8d048596a66797df1d173524b96774","files":[]},"29342":{"page":"https://www.town.heguri.nara.jp/site/gikai/15030.html","files":[]},"29344":{"page":"https://www.town.ikaruga.nara.jp/0000000419.html","files":[]},"29427":{"page":"https://www.town.kawai.nara.jp/10/1_1/1/2/7122.html","files":[]},"30421":{"page":"https://www.town.nachikatsuura.wakayama.jp/Info/1694","files":[]},"33346":{"page":"https://www.town.wake.lg.jp/soshiki/gikai/gyomu/1/378.html","files":[]},"35344":{"page":"https://www.town.hirao.lg.jp/soshiki/gikai/gikai/kaigiroku/2932.html","files":[]},"39387":{"page":"https://www.town.niyodogawa.lg.jp/life/life_dtl.php?hdnKey=3119","files":[]},"43423":{"page":"https://www.town.minamioguni.lg.jp/gikai/post_1.html","files":[]},"45382":{"page":"https://www.town.kunitomi.miyazaki.jp/main/administration/town_council/page000865.html","files":[]},"45443":{"page":"https://www.town.gokase.miyazaki.jp/kakuka/gikai/honkaigi/kaigiroku/2052.html","files":[]}});
for(const [code,name] of Object.entries(COUNCILS)){
 if(!Array.from($('council').options).some(o=>o.value===code))$('council').add(new Option(name,code))
 window.realSamples[code]??={files:[]}
}
const trialPages={"47301":"https://www.vill.kunigami.okinawa.jp/kaigiroku/","47306":"https://www.nakijin.jp/pagtop/kakuka/gikai/2/2/2/gijiroku/index.html","47308":"https://www.town.motobu.okinawa.jp/doc/2023103100062/","47314":"https://www.town.kin.okinawa.jp/gyoseijoho/gikai/1301.html","47324":"https://www.vill.yomitan.okinawa.jp/soshiki/yomitanson_gikai/gyomu/gikai/about_gikai/795.html","47329":"https://www.town.nishihara.okinawa.jp/life/5/19/106/","47348":"https://www.town.yonabaru.okinawa.jp/life/5/18/93/","47353":"https://www.vill.tokashiki.okinawa.jp/gyoseijoho/tokashikisongikai/1/reiwa7/3148.html","47354":"https://www.vill.zamami.okinawa.jp/sonsei/songikai/kaigiroku/","47360":"https://vill.izena.okinawa.jp/soshiki/gikai/kaigiroku/","47361":"https://www.town.kumejima.okinawa.jp/docs/2020080600011/","46392":"https://www.satsuma-net.jp/soshiki/yakuba/1001/1/gikai/gian_kaigikekka_kaigiroku/kaigiroku/9353.html","46505":"https://www.town.yakushima.kagoshima.jp/soshiki/gikai/yakushimamachigikai/2/index.html","46523":"https://www.vill.yamato.lg.jp/hpkanri/sonse/yamatosongikai/kaigiroku/kaigiroku.html","46531":"https://www.town.amagi.lg.jp/docs/410.html","46532":"https://www.town.isen.kagoshima.jp/gikai/chosejoho/gikai/r3kaigiroku.html","46533":"https://www.town.wadomari.lg.jp/gikai/wadomaricho/gikai/kaigiroku.html","46534":"https://www.town.china.lg.jp/soshiki/1020/213.html","45341":"https://www.town.mimata.lg.jp/contents/2219.html","45401":"https://www.town.takanabe.lg.jp/soshiki/gikai/1/3/4468.html","45402":"https://www.town.shintomi.lg.jp/soshiki/gikai/faq/1/1/642.html","45403":"https://www.vill.nishimera.lg.jp/village/category/c-00-admininfo/c-03/c-03-02","45404":"https://www.town.kijo.lg.jp/gyouseizyouhou/gikai/kaigiroku/2939.html","45405":"https://www.town.kawaminami.miyazaki.jp/site/gikai/1028.html","45431":"https://www.town.miyazaki-misato.lg.jp/gikai/kiji0031287/index.html","43364":"https://www.town.gyokuto.kumamoto.jp/kiji0031765/index.html","43367":"https://www.town.nankan.lg.jp/tyosei/gikai/gijiroku/honkaigi/4173.html","43369":"https://www.town.nagomi.lg.jp/soshiki/gikaijimukyoku/kaigiroku/","43404":"https://www.town.kikuyo.lg.jp/gikai/list00327.html","43424":"https://www.town.kumamoto-oguni.lg.jp/ogunitowngikai/gikai_kaigiroku/23582","43428":"https://www.town.kumamoto-takamori.lg.jp/site/gikai/5910.html","43432":"https://www.vill.nishihara.kumamoto.jp/gikai/list00412.html","43441":"https://www.town.mifune.kumamoto.jp/gikai/hpkiji/pub/List.aspx?c_id=3&class_id=6006&class_set_id=6","43442":"https://www.town.kumamoto-kashima.lg.jp/q/list/282.html","43443":"https://www.town.mashiki.lg.jp/list00651.html","43482":"https://www.town.ashikita.lg.jp/chosei/gikai/gikairoku/r7_kaigiroku/2079486","43506":"https://www.town.yunomae.lg.jp/gikai/kiji0034429/index.html","43510":"https://www.vill.sagara.lg.jp/q/aview/57/1988.html","43511":"https://www.vill.itsuki.lg.jp/kiji0032244/","43512":"https://www.vill.yamae.lg.jp/kiji0031444/index.html","32449":"https://www.town.ohnan.lg.jp/site/gikai/list11-61.html","11385":"https://www.town.kamisato.saitama.jp/1797.htm","25383":"https://www.town.shiga-hino.lg.jp/category/32-3-6-0-0-0-0-0-0-0.html","04606":"https://www.town.minamisanriku.miyagi.jp/gikai/minutes/index.html","30381":"https://www.town.wakayama-mihama.lg.jp/tyousei/12/06/","40344":"https://www.town.sue.fukuoka.jp/gyosei/gikai/1/index.html","07421":"https://www.town.aizubange.fukushima.jp/site/gikai/9700.html","31402":"https://www.town.hino.tottori.jp/1660.htm","08521":"https://www.town.ibaraki-yachiyo.lg.jp/page/dir000425.html","28443":"https://www.town.fukusaki.hyogo.jp/0000000984.html","10464":"https://www.town.tamamura.lg.jp/docs/2019052900044/","34462":"https://www.town.sera.hiroshima.jp/site/gikai/list79-240.html","01395":"https://www.town.niseko.lg.jp/chosei/gikai/kaigi/","41423":"https://www.town.omachi.lg.jp/gikai/list00518.html","06321":"https://www.town.kahoku.yamagata.jp/gyouseizyouhou/kahokutyougikai/kaigiroku/index.html","20382":"https://www.town.tatsuno.lg.jp/gyosei/soshiki/gikaijimukyoku/choseijoho/1/gikaigijiroku/index.html","22461":"https://www.town.morimachi.shizuoka.jp/gyosei/choseijoho/gikai/gikaikatsudo/1237.html","15581":"https://www.vill.sekikawa.niigata.jp/709/251/index.html","02402":"https://www.town.shichinohe.lg.jp/gyosei/gikai/gikai/index.html","03506":"https://www.vill.kunohe.iwate.jp/gyousei/50_gikaijimukyoku/kaigiroku/","44341":"https://www.town.hiji.lg.jp/gyoseijoho/hijimachigikai/gijiroku/index.html","21341":"https://www.town.yoro.gifu.jp/government/assembly/1002278/1002284/index.html","29345":"https://www.town.ando.nara.jp/category/10-6-3-0-0-0-0-0-0-0.html","17384":"https://www.town.shika.lg.jp/site/gikai/list23-19.html","38386":"https://www.kumakogen.jp/site/gikai/list149.html","43447":"https://www.town.kumamoto-yamato.lg.jp/gikai/kiji0036495/index.html","05363":"https://www.town.hachirogata.akita.jp/gikai/1001560/index.html","18404":"https://www.town.minamiechizen.lg.jp/tyougikai/kaigiroku/index.html","27382":"https://www.town.kanan.osaka.jp/gyoseijoho/gikai/1/index.html","12463":"https://www.town.kyonan.chiba.jp/site/machigikai/list23.html","32448":"https://gov.town.shimane-misato.lg.jp/gikai/1910/","25384":"https://www.town.ryuoh.shiga.jp/parliament/gijiroku/gijiroku.html","07461":"https://www.vill.nishigo.fukushima.jp/sonseijoho/nishigomuragikai/5410.html","01642":"https://www.town.hiroo.lg.jp/gikai/gikaikaigiroku/","41441":"https://www.town.tara.lg.jp/chosei/_1010/_1414.html","31325":"https://www.town.wakasa.tottori.jp/gyoseijoho/gikai/1469.html","03441":"https://www.town.sumita.iwate.jp/docs/2023021500012/","21361":"https://www.town.tarui.lg.jp/site/gikai/list32.html","40602":"https://www.town.soeda.fukuoka.jp/site/gikai/8255.html","10384":"https://www.town.kanra.lg.jp/gikai/kaigiroku/index.html","15405":"https://www.town.izumozaki.niigata.jp/gikai/kaigiroku/","08447":"https://www.town.ibaraki-kawachi.lg.jp/page/dir000122.html","17361":"https://www.town.tsubata.lg.jp/page/1738.html","06341":"https://www.town.oishida.yamagata.jp/chousei/chousei/kaigiroku/index.html","02442":"https://www.town.gonohe.aomori.jp/chosei/gikai/gikai_kaigiroku.html","04324":"https://www.town.kawasaki.miyagi.jp/site/gikai/list6-25.html","29424":"https://www.town.kanmaki.nara.jp/soshiki/gikaijimu/gyomu/gikai/about_gikai/353.html","11342":"https://www.town.ranzan.saitama.jp/category/2-19-9-0-0-0-0-0-0-0.html","12424":"https://www.town.shirako.lg.jp/category/11-16-0-0-0-0-0-0-0-0.html","01638":"https://www.vill.nakasatsunai.hokkaido.jp/gikai/kaigiroku/","07322":"https://www.vill.otama.fukushima.jp/otama_songikai/kaigiroku/","40381":"https://www.town.ashiya.lg.jp/site/gikai/list433-45.html","02446":"https://www.town.hashikami.lg.jp/index.cfm/9%2C0%2C46%2C438%2Chtml","03485":"https://www.vill.fudai.iwate.jp/docs/300.html","15361":"https://www.town.tagami.niigata.jp/gikai/kaigiroku/","21504":"https://www.hichiso.jp/top/gyosei/parlament/record/","10521":"https://www.town.itakura.gunma.jp/d000070/d000030/index.html","01639":"https://www.sarabetsu.jp/gikai/kaigiroku/","07504":"https://www.town.asakawa.fukushima.jp/gikai/kiroku/","40349":"https://www.town.kasuya.fukuoka.jp/li/080/030/index.html","21382":"https://town.wanouchi.gifu.jp/portal/town/parliament/kaigiroku-parliament/","01333":"https://www.town.shiriuchi.hokkaido.jp/chosei/gikai/kaigiroku/","07367":"https://www.town.tadami.lg.jp/parliament/minutes/index.html","21383":"https://www.town.anpachi.lg.jp/0000002752.html","01602":"https://www.town.biratori.hokkaido.jp/choseijoho/biratorichogikai/gikainokatsudo/1505.html","07466":"https://www.town.yabuki.fukushima.jp/page/dir000841.html","01394":"https://www.town.rankoshi.hokkaido.jp/administration/town/detail.html?content=301","01645":"https://www.toyokoro.jp/site/gikai/7050.html","01604":"https://www.niikappu.jp/gyose/gikai/gikai_kaigiroku.html","01371":"https://www.town.setana.lg.jp/gikai/kaigiroku/","01546":"https://www.town.kiyosato.hokkaido.jp/administration/?category=111","01646":"https://www.town.honbetsu.hokkaido.jp/web/parliament/parliament04.html","01550":"https://www.town.oketo.hokkaido.jp/gikai/kaigiroku/","01331":"https://www.town.matsumae.hokkaido.jp/hotnews/detail/00000317.html","01424":"https://www.town.naie.hokkaido.jp/gikai/g_kaigiroku/","01463":"https://www.vill.shimukappu.lg.jp/shimukappu/section/gikai/nmudtq000000cgh1.html?cp=nmudtq0000001pzr&cs=c3","01438":"https://www.town.numata.hokkaido.jp/section/gikai/juegn8000000165x.html","01303":"https://www.town.tobetsu.hokkaido.jp/life/4/64/249/","01635":"https://shintoku-town.jp/gyousei/gikai/kaigiroku/","01429":"https://www.town.kuriyama.hokkaido.jp/site/gikai/7389.html"};
function sourceLinks(){
 const code=$('council').value,catalog=window.realSamples[code],s=$('sources'),opts=$('officialExamples');
 s.replaceChildren();opts.replaceChildren();
 if(!document.documentElement.hasAttribute('data-offline')||document.documentElement.hasAttribute('data-archive'))s.append(node('p','2021～2025年の取得済み本文を検索できます。一部の年や会議は未収録です。'),
   link('収録本文を検索','../archive120/?council='+code,true),node('span','　'));
 if(trialPages[code]){
  s.append(link('公式会議録の案内',trialPages[code],true));
 }
 if(catalog.page)s.append(link('公式の会議録掲載ページ',catalog.page,true));
 if(catalog.search)s.append(node('p'),link('公式会議録検索システム',catalog.search,true));
 const trial=node('button','表の自動検査・修正を体験（Word＋PDF）');
 trial.type='button';
 trial.onclick=()=>{ $('trainingMode').checked=false;return importFiles(async()=>Promise.all([["layout-word.docx", "dc8552dc40dc74150f11aba676f29bf1b6511464c687b6ba9bb6684ed1e21889"], ["layout-pdf.pdf", "0d45cb848aca1a067dcf64f3d3e7c87628aa2460926bb783d0af0fa75fc08dd5"]].map(async ([name,hash])=>{
  const r=await fetch('examples/'+name);
  const bytes=await r.arrayBuffer();
  if(!r.ok||await digest(bytes)!==hash)throw Error('練習用原本を確認できません。再読み込みしてください。');
  return new File([bytes],name);
 })),false);};
 opts.append(trial,node('p','架空の資料で、二重線・セル結合・罫線のない表・新旧対照表の文字と罫線の重なりを検査します。誤記練習モードは解除されます。'));
 if(code==='47328'&&!document.documentElement.hasAttribute('data-offline')){
  const file='examples/nakagusuku-ai-demo.docx',btn=node('button','中城村の架空の定例会を読み込む（2026年3月・Word）');
  btn.type='button';
  btn.onclick=()=>{ $('trainingMode').checked=false;return importFiles(async()=>{
   const r=await fetch(file),bytes=await r.arrayBuffer();
   if(!r.ok||await digest(bytes)!==nakaHash)throw Error('練習資料を確認できません。再読み込みしてください。');
   return [new File([bytes],'中城村議会_AI作成_偽の議事録_20260303.docx')];
  },false);};
  const download=link('練習用Wordを保存（AI作成・偽の議事録）',file);download.download='中城村議会_AI作成_偽の議事録_20260303.docx';
  opts.prepend(node('h3','中城村議会｜令和８年３月の一般質問・条例審議を体験'),node('p','原稿確認後、担当者・上司・議員を切り替え、模擬メール、差戻し、再承認、最終決裁、掲載まで体験できます。'),node('p',nakaNotice,'warn'),btn,node('p','通学路・避難経路・観光案内に関する一般質問と、新旧対照表を収録。誤記練習モードは解除されます。'),download,node('hr'));
 }
 {
 const btn=node('button','架空のWordで追加・更新を体験');btn.type='button';btn.onclick=()=>importFiles(async()=>{
 $('trainingMode').checked=false; const sample=new File([makeWord(exampleText)],'令和8年第1回定例会.docx');practiceFiles.add(await digest(new Uint8Array(await sample.arrayBuffer())));return [sample]},false);opts.prepend(btn,node('p','このWordの誤記を訂正すると回覧を開始できます。架空の練習文書です。実際の会議録は下のファイル選択から読み込めます。'));
 }
 if(catalog.note&&code!=='47328')opts.append(node('p',catalog.note,'warn'));
 for(const f of catalog.files){
  const row=node('div',null,'source-card');
  row.append(node('strong',f.title+'（'+f.kind+'）'),node('p',f.date+'｜公式原本から誤記を生成'));
  row.append(link('公式原本をダウンロード',f.url,true));
  if(f.mode!=='manual'){
   const btn=node('button','原本を読み込んで訂正練習');btn.type='button';btn.className='source-load';btn.onclick=()=>loadReal(f);row.append(btn);
  }else row.append(node('p','原本をダウンロードし、下のファイル選択で読み込んでください。','small-note'));
  if(f.note)row.append(node('p',f.note,'warn'));
  opts.append(row);
 }
}
function setInputBusy(value){$('files').disabled=value;$('trainingMode').disabled=value;$('officialExamples').querySelectorAll('button').forEach(b=>b.disabled=value);}
function clearDemo(message='デモを終了しました。公開済み3年分の表示に戻りました。'){clearState();epoch++;deadline=0;for(const url of downloadUrls)URL.revokeObjectURL(url);downloadUrls.clear();pending=[];meetings=[];selected=null;busy=false;if(pdfTask){pdfTask.destroy().catch(()=>{});pdfTask=null;} $('files').value='';setInputBusy(false);$('review').replaceChildren();$('status').textContent='';$('import').hidden=true;$('reset').hidden=true;$('council').disabled=false;$('start').disabled=false;$('timer').textContent=message;render();}
function active(){if(!deadline)return false;if(Date.now()>=deadline){clearDemo('有効期限が終了しました。公開済み3年分の表示に戻りました。');return false;}return true;}
function tick(){if(active()){const sec=Math.max(0,Math.ceil((deadline-Date.now())/1000));$('timer').textContent='残り '+Math.floor(sec/60)+'分 '+String(sec%60).padStart(2,'0')+'秒';}}
function resumeControls(){ $('council').disabled=true;$('start').disabled=true;$('import').hidden=false;$('reset').hidden=false;tick(); }
$('start').onclick=()=>{if(deadline&&active())return;try{const next=Date.now()+TTL;saveState($('council').value,next,[],[]);deadline=next;epoch++;resumeControls();render();}catch(err){$('timer').textContent=err.message;}};
$('reset').onclick=()=>clearDemo();$('council').onchange=()=>{sourceLinks();render();};
setInterval(tick,1000);document.addEventListener('visibilitychange',tick);window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();else tick();});
const ensure=(cond,msg)=>{if(!cond)throw Error(msg);};
function alive(e){ensure(e===epoch&&active(),'デモが終了しました。');}
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');}
async function inflateLimited(bytes,limit){const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), parts=[];let n=0;try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.length;ensure(n<=limit,'展開上限を超えています。');parts.push(value);}}finally{await reader.cancel().catch(()=>{});}const all=new Uint8Array(n);let i=0;for(const part of parts){all.set(part,i);i+=part.length;}return all;}
async function docx(bytes){const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength), u16=o=>d.getUint16(o,true),u32=o=>d.getUint32(o,true);let end=-1;for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){end=i;break;}ensure(end>=0,'WordファイルのZIP構造を確認できません。');ensure(u16(end+4)===0&&u16(end+6)===0&&u16(end+8)===u16(end+10),'分割ZIPは未対応です。');let pos=u32(end+16), size=u32(end+12), count=u16(end+10), total=0, body=null;ensure(count<=2000&&pos+size===end,'Wordファイルの構造が上限外です。');const names=new Set(), decoder=new TextDecoder('utf-8',{fatal:true});
for(let i=0;i<count;i++){ensure(pos+46<=end&&u32(pos)===0x02014b50,'中央ディレクトリが破損しています。');const flag=u16(pos+8),method=u16(pos+10),crc=u32(pos+16),comp=u32(pos+20),raw=u32(pos+24),nl=u16(pos+28),el=u16(pos+30),cl=u16(pos+32),offset=u32(pos+42);ensure(pos+46+nl+el+cl<=end,'ZIP項目が破損しています。');const name=decoder.decode(bytes.subarray(pos+46,pos+46+nl));pos+=46+nl+el+cl;ensure(!(flag&1)&&!names.has(name)&&!name.includes('..')&&!name.includes('\\')&&!name.startsWith('/'),'暗号化または不正なZIP形式です。');names.add(name);total+=raw;ensure(total<=50*1024*1024,'Word展開サイズが上限を超えています。');ensure(!/vbaProject|word\/embeddings\//i.test(name),'マクロ・埋め込みオブジェクトを含むファイルは対象外です。');if(name!=='word/document.xml')continue;ensure(offset+30<=end&&u32(offset)===0x04034b50,'Word本文の位置が不正です。');const start=offset+30+u16(offset+26)+u16(offset+28);ensure(start+comp<=end&&raw<=30*1024*1024,'Word本文が上限外です。');ensure(method===0||method===8,'未対応の圧縮方式です。');body=method===0?bytes.subarray(start,start+comp):await inflateLimited(bytes.subarray(start,start+comp),raw);ensure(body.length===raw,'Word本文の展開サイズが一致しません。');verifyWordBody(body,crc);}
ensure(pos===end&&body,'Word本文が見つかりません。');const xml=decoder.decode(body);ensure(!/<!DOCTYPE|<!ENTITY/i.test(xml),'外部実体のあるXMLは対象外です。');const doc=new DOMParser().parseFromString(xml,'application/xml');ensure(!doc.querySelector('parsererror'),'Word本文XMLが破損しています。');const root=doc.getElementsByTagNameNS(NS,'body')[0];ensure(root,'Word本文がありません。');for(const tag of ['ins','del','moveFrom','moveTo','vanish','webHidden','object','altChunk'])ensure(!root.getElementsByTagNameNS(NS,tag).length,'変更履歴・非表示文字・埋め込み図版等があります。公式原本を確認してください。');
// Only a text-free, image-free horizontal line is presentation formatting.
for(const drawing of root.getElementsByTagNameNS(NS,'drawing')){
 const all=Array.from(drawing.getElementsByTagName('*')),extent=all.find(x=>x.localName==='extent'),geom=all.filter(x=>x.localName==='prstGeom');
 ensure(extent&&Number(extent.getAttribute('cy'))===0&&Number(extent.getAttribute('cx'))>0&&geom.length===1&&geom[0].getAttribute('prst')==='line'&&!all.some(x=>['t','txbx','txbxContent','blip','pic','chart','oleObj'].includes(x.localName))&&all.filter(x=>['headEnd','tailEnd'].includes(x.localName)).every(x=>!x.hasAttribute('type')||x.getAttribute('type')==='none'),'未対応の図版や図形があります。PDF原本をご利用ください。');
}
// A VML horizontal divider is formatting-only; reject all other VML pictures.
for(const pict of root.getElementsByTagNameNS(NS,'pict')){
 const rs=pict.getElementsByTagNameNS('urn:schemas-microsoft-com:vml','rect');
 const ls=pict.getElementsByTagNameNS('urn:schemas-microsoft-com:vml','line'),line=ls[0],from=line?.getAttribute('from')?.split(','),to=line?.getAttribute('to')?.split(',');
 const lineOnly=ls.length===1&&from?.length===2&&to?.length===2&&from[1].trim()===to[1].trim()&&from[0]!==to[0]&&Array.from(pict.getElementsByTagName('*')).every(e=>e.localName==='line');
 ensure((lineOnly||rs.length===1&&rs[0].getAttributeNS('urn:schemas-microsoft-com:office:office','hr')==='t'&&!pict.getElementsByTagNameNS(NS,'t').length&&Array.from(pict.getElementsByTagName('*')).every(e=>['rect','textbox'].includes(e.localName)))&&!pict.getElementsByTagNameNS(NS,'t').length,'未対応の図版や図形があります。PDF原本をご利用ください。');
}
// Word headers/footers are outside document.xml body. Do not guess a physical
// page for ordinary paragraphs: normalize only when explicit/rendered page breaks exist.
const paragraphs=Array.from(root.getElementsByTagNameNS(NS,'p'));
const pages=[{number:1,status:'text',text:''}];let explicitBreaks=0;
const current=()=>pages[pages.length-1];
function newPage(forceBreakBefore){if(!current().text.trim()){current().forceBreakBefore=!!forceBreakBefore;return;}explicitBreaks++;pages.push({number:pages.length+1,status:'text',text:'',forceBreakBefore:!!forceBreakBefore,wordContinuation:!forceBreakBefore});}
for(let j=0;j<paragraphs.length;j++){
 const p=paragraphs[j],nodes=Array.from(p.getElementsByTagNameNS(NS,'*'));
 const chunks=nodes.map(n=>n.localName==='t'?{text:n.textContent}:n.localName==='tab'?{text:'\t'}:(n.localName==='lastRenderedPageBreak'||(n.localName==='br'&&n.getAttributeNS(NS,'type')==='page'))?{page:true}:['br','cr'].includes(n.localName)?{text:'\n'}:{text:''});
 if(nodes.some(n=>n.localName==='pageBreakBefore'&&!['0','false','off'].includes(n.getAttributeNS(NS,'val'))))newPage(true);
 let hasText=false;
 for(let k=0;k<chunks.length;k++){
  const c=chunks[k];
  if(c.page){const later=chunks.slice(k+1).some(x=>x.text?.trim());newPage(!hasText||!later||/\n$/u.test(current().text));continue;}
  current().text+=c.text;if(c.text?.trim())hasText=true;
 }
 if(j<paragraphs.length-1)current().text+='\n';
 // A paragraph-level section break defaults to a new page unless continuous/column.
 const sect=Array.from(p.getElementsByTagNameNS(NS,'sectPr')).find(n=>n.parentNode?.localName==='pPr');
 if(sect&&j<paragraphs.length-1&&!['continuous','nextColumn'].includes(sect.getElementsByTagNameNS(NS,'type')[0]?.getAttributeNS(NS,'val')))newPage(true);
}
return {tables:wordTables(root),...(explicitBreaks?{...normalizePdfPages(pages,{word:true}),wordPageBreaks:explicitBreaks}:{text:pages[0].text,removed:[],joined:0,uncertain:[],wordPageBreaks:0})};}
async function pdf(bytes,e){ensure(bytes[0]===37&&bytes[1]===80&&bytes[2]===68&&bytes[3]===70,'PDF形式が確認できません。');const lib=await import('./vendor/pdf.min.mjs');alive(e);lib.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.min.mjs',import.meta.url).href;const {LocalCMapFactory}=await import('./vendor/cmaps/index.mjs?v=20261224-cross1');alive(e);const job=lib.getDocument({data:bytes,isEvalSupported:false,useWasm:false,disableFontFace:true,stopAtErrors:true,useWorkerFetch:false,cMapPacked:true,BinaryDataFactory:LocalCMapFactory});pdfTask=job;try{const doc=await job.promise;ensure(doc.numPages<=500,'500ページを超えるPDFは対象外です。');const parts=[],tables=[];let n=0;for(let i=1;i<=doc.numPages;i++){alive(e);const page=await doc.getPage(i),text=await page.getTextContent();const part=pdfItemsToPage(i,text.items,page.getViewport({scale:1}));ensure(part.text.trim().length>0,'文字情報がないページがあります。OCR済み原本を用意してください。');n+=part.text.length;ensure(n<=3000000,'抽出文字数が上限を超えています。');$('status').textContent='本文と表を検査中 '+i+' / '+doc.numPages+'ページ';tables.push(...await inspectPage(page,text.items,lib));alive(e);parts.push(part);page.cleanup();}return {...normalizePdfPages(parts),tables};}finally{if(pdfTask===job)pdfTask=null;await job.destroy().catch(()=>{});}}
function infer(text,file,sha){const source=window.realSamples[$('council').value]?.files.find(f=>f.sha===sha);if(source)return {...source,match:true};const practice=window.practiceSamples?.[sha];if(practice)return {...practice,match:false};const official=$('council').value==='47350'&&window.officialSamples[sha];if(official)return {...official,match:true};const t=(file+'\n'+text.slice(0,3500)).normalize('NFKC');const m=t.match(/(?:令和\s*8\s*年|2026\s*年)[度\s]*(?:第\s*(\d+)\s*回)?[^\n]{0,30}?(定例会|臨時会|本会議)/);const y=t.match(/(?:令和\s*8\s*年|2026\s*年)\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/)||t.match(/2026[-/.](\d{1,2})[-/.](\d{1,2})/);const date=y?'2026-'+y[1].padStart(2,'0')+'-'+y[2].padStart(2,'0'):'';return {title:m?'令和8年'+(m[1]?'第'+m[1]+'回':'')+m[2]:'',date,match:false,practice:text.trimStart().startsWith('【操作練習用・架空の会議録】'),reimported:true};}
async function importFiles(getFiles,training=false,expected=null){
 if(!active()||busy)return;
 const rustReady=initTextRust();
 busy=true;setInputBusy(true);const e=epoch;const errors=[];
 try{
  const files=await getFiles();alive(e);await rustReady;alive(e);
  ensure(pending.length+meetings.length+files.length<=10,'追加できる原本は合計10件までです。');
  for(const file of files){
   alive(e);$('status').textContent=file.name+' を読み込み中…';
   try{
    ensure(file.size>0&&file.size<=MAX,'ファイルは25MB以下にしてください。');
    const ext=file.name.toLowerCase().split('.').pop();ensure(['docx','pdf'].includes(ext),'DOCXまたはPDFを選んでください。');
    const bytes=new Uint8Array(await file.arrayBuffer());alive(e);const sha=await digest(bytes);alive(e);
    if(expected)ensure(expected.sha===sha,'公式原本の版が変更された可能性があります。公式サイトから直接取得して読み込み、内容を確認してください。');
    ensure(![...pending,...meetings].some(x=>x.sha===sha),'同じファイルはすでに読み込まれています。');
    const extracted=ext==='docx'?await docx(bytes):await pdf(bytes,e);const text=extracted.text;alive(e);
    ensure(text.trim().length>=30&&text.length<=3000000,'抽出本文が少なすぎるか多すぎます。');
    const identityNote=checkCouncil(sha,text);
    const registeredTables=extracted.tables||[],layoutReport=await review(registeredTables,text);alive(e);
    const meta=infer(text,file.name,sha);const warnings=[];
    const pageReport={version:'20261224-cross1',sourceSha:sha,file:file.name,format:ext,removed:extracted.removed.length,joined:extracted.joined,retained:extracted.retained?.length||0,pending:extracted.uncertain.map(x=>({page:x.page,line:x.line,style:x.style,raw:String(x.raw??'').slice(0,100),signature:x.signature||null,reason:x.reason||'insufficient-evidence',layout:x.layout||null}))};
    if(training&&meta.practice)throw Error('架空の練習文書はこのモードでは利用できません。2026年の公式原本をご用意ください。');
    if(!meta.match&&!meta.practice)warnings.push('公式原本の照合情報がないため会議名・開催日を確認してください。');
    if(ext==='pdf'){warnings.push('ページ番号・反復見出し '+extracted.removed.length+'箇所を除去、ページをまたぐ文 '+extracted.joined+'箇所を連結しました。'+(extracted.uncertain.length?'判定保留の数字 '+extracted.uncertain.length+'箇所は原文のままです。':'')+' PDFの段組み・文字順を必ず確認してください。');}
    if(ext==='docx'&&extracted.wordPageBreaks)warnings.push('Wordの明示的な改ページ情報に基づき、ページ番号・反復見出し '+extracted.removed.length+'箇所を除去、文 '+extracted.joined+'箇所を連結しました。'+(extracted.uncertain.length?'判定保留の数字 '+extracted.uncertain.length+'箇所は原文のままです。':''));
    if(/[\uFFFD\u0000]/.test(text))warnings.push('置換文字または不正文字候補があります。');
    if(/(.)\1{15,}/u.test(text))warnings.push('同一文字の長い連続があります（罫線等を含む）。');
    if(training){
     const seed=seedOfficialTraining(text);warnings.push('加工した文字は練習用です。元の会議録に誤記があったという意味ではありません。');
     pending.push({identityNote,sha,file:file.name,text:seed.text,originalText:seed.text,sourceText:text,realTraining:true,trainingTargets:seed.targets,trainingDiffs:[],sourceTitle:meta.match?meta.title:null,sourceDate:meta.match?meta.date:null,ext,...meta,registeredTables,layoutReport,warnings,pageReport,ack:[],changes:[],initialErrors:seed.targets.length,confirmed:false});
    }else pending.push({identityNote,sha,file:file.name,text,originalText:text,ext,...meta,registeredTables,layoutReport,warnings,pageReport,ack:[],changes:[],initialErrors:detectErrors(text).length,confirmed:false});
   }catch(err){if(e===epoch)errors.push(file.name+'：'+err.message);}
  }
 }catch(err){if(e===epoch)errors.push(err.message);}
 finally{
  if(e===epoch&&active()){
   busy=false;setInputBusy(false);
   $('status').textContent=(pending.length?'確認待ち '+pending.length+' 件。':'')+(errors.length?' '+errors.join(' / '):'');
   renderReview();
   if(pending.length)$('review').scrollIntoView({block:'nearest',behavior:'auto'});
  }
 }
}
$('files').onchange=()=>{const files=Array.from($('files').files);$('files').value='';importFiles(async()=>files,$('trainingMode').checked);};
function loadReal(f){
 importFiles(async()=>{
  let response;try{response=await fetch(f.local||f.url,{credentials:'omit',cache:'no-store'});}catch{throw Error('ブラウザからの直接読み込みができません。公式原本のダウンロードリンクから取得し、ファイル選択で読み込んでください。');}
  ensure(response.ok,'公式原本の取得に失敗しました。ダウンロードリンクから取得して読み込んでください。');
  return [new File([await response.blob()],f.title.replace(/[^\p{L}\p{N} -]/gu,'')+(f.kind==='PDF'?'.pdf':'.docx'))];
 },true,f);
}
function downloadWord(item,error){
 try{
  ensure(active(),'デモが終了しました。');
  ensure(unresolvedErrors(item).length===0,'未確認のERR候補を先に確認してください。');
  ensure(exactTrainingMatch(item),'公式原文との完全一致が必要です。');
  const blob=makeWord(item.text),url=URL.createObjectURL(blob);downloadUrls.add(url);
  const a=node('a');a.href=url;a.download=(item.practice?'練習用_':'')+(item.title||item.file).replace(/[\\/:*?"<>|]/g,'_').slice(0,100)+'_訂正済み本文.docx';
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>{URL.revokeObjectURL(url);downloadUrls.delete(url);},60000);
  if(error)error.textContent='訂正済み本文のWordをダウンロードする処理を開始しました。';
 }catch(err){if(error)error.textContent=err.message;}
}
function changeHistory(item){
 const d=node('details');d.className='change-history';d.append(node('summary','確認・訂正履歴（'+item.changes.length+'件）'));
 if(item.changes.length){const list=node('ol');for(const c of item.changes){const li=node('li');li.append(node('strong',c.status+'｜'+c.type),node('div',c.before+' → '+(c.after||'（削除）')));if(typeof c.expected==='string')li.append(node('small','原文：'+c.expected+'（試験用の不一致）','warn'));if(c.reason)li.append(node('small','理由：'+c.reason));list.append(li);}d.append(list);}else d.append(node('p','まだ訂正はありません。'));
 return d;
}
function trainingMismatch(item){return !!(item.realTraining&&!exactTrainingMatch(item));}
function mismatchCount(item){return (item.trainingDiffs||[]).length;}
function trainingBody(item){
 const pre=node('pre'),marks=[];let at=0;
 for(const diff of [...(item.trainingDiffs||[])].sort((a,b)=>a.start-b.start)){
  if(diff.start<at||item.text.slice(diff.start,diff.end)!==diff.actual)continue;
  pre.append(document.createTextNode(item.text.slice(at,diff.start)));
  const mark=node('mark',diff.actual,'training-mismatch');mark.title='原文：'+diff.expected+'｜試験用の誤記';if(!diff.actual)mark.setAttribute('aria-label','原文から削除された試験箇所');
  pre.append(mark);marks.push({diff,mark});at=diff.end;
 }
 pre.append(document.createTextNode(item.text.slice(at)));
 return {pre,marks};
}
function mismatchBox(item,marks=[]){
 const warning=node('aside',null,'mismatch-box');
 warning.append(node('strong','誤記を含む試験データ｜公式原本とは異なります'),node('p','原文との不一致 '+mismatchCount(item)+'件。選んだ内容がこのタブの会議録に反映されています。公式記録の誤りを示すものではありません。'));
 if(mismatchCount(item)){const list=node('ol',null,'mismatch-list');for(const d of item.trainingDiffs){
  const li=node('li');li.append(node('span','公式・読み込み原文：'+d.expected),node('strong','試験本文：'+(d.actual||'（削除）')));
  const m=marks.find(m=>m.diff===d);if(m)li.append(button('本文の該当箇所を表示',()=>m.mark.scrollIntoView({block:'center',behavior:'smooth'}),'secondary'));
  list.append(li);
 }warning.append(list);}
 return warning;
}
function errPanel(item){
 const panel=node('section',null,'err-panel'),remaining=unresolvedErrors(item),completed=item.changes.length;
 panel.append(node('h4','ERRチェック・一件ずつ確認'));
 const counter=node('p','検出 '+item.initialErrors+'件　｜　処理済み '+completed+'件　｜　未確認 '+remaining.length+'件','err-counter');counter.setAttribute('role','status');panel.append(counter);
 if(item.realTraining)panel.append(node('p','原文に復元 '+(completed-mismatchCount(item))+'件　｜　試験用の原本不一致 '+mismatchCount(item)+'件',mismatchCount(item)?'warn':'small-note'));
 const progress=node('progress');progress.max=Math.max(1,completed+remaining.length);progress.value=remaining.length?completed:progress.max;progress.setAttribute('aria-label','ERR確認の進捗');panel.append(progress);
 if(!remaining.length){
  if(item.realTraining){panel.append(node('p',trainingMismatch(item)?'確認完了：原文と不一致の箇所があります。試験データとして確認のうえ、選んだ本文で登録できます。':'原本照合完了：練習誤記をすべて訂正し、抽出した'+(item.match?'公式原文':'読み込み原文')+'と完全一致しました。',trainingMismatch(item)?'warn':'success-text'));}
  else panel.append(node('p','再検査完了：未確認のERR候補はありません。','success-text'));
  panel.append(node('p','機械検査の対象外の誤りがないことまでは保証しません。最終本文をご確認ください。','small-note'),changeHistory(item));return panel;
 }
 const q=remaining[0],line=item.text.slice(0,q.start).split('\n').length;
 panel.append(node('p','次の確認 '+(completed+1)+'件目｜本文 '+line+'行目','step-line'),node('h5',q.type),node('p',q.reason));
 const context=node('div',null,'err-context'),a=item.text.lastIndexOf('\n',q.start-1)+1,end=item.text.indexOf('\n',q.end),b=end===-1?item.text.length:end;
 context.append(document.createTextNode(item.text.slice(Math.max(a,q.start-150),q.start)),node('mark',q.original),document.createTextNode(item.text.slice(q.end,Math.min(b,q.end+150))));
 panel.append(node('label','該当箇所'),context);
 const compare=node('div',null,'err-compare');const before=node('div');before.append(node('span','訂正前'),node('p',q.original));const after=node('div');after.append(node('span','訂正候補'),node('p',q.suggestion===null?'正しい内容を原本で確認してください':q.suggestion===''?'（削除）':q.suggestion));compare.append(before,after);panel.append(compare);
 const replacement=node('input');replacement.type='text';replacement.maxLength=500;replacement.value=q.suggestion??'';replacement.setAttribute('aria-label','訂正後の内容');const lab=node('label','訂正後の内容');lab.append(replacement);
 if(item.realTraining){
  const choices=node('fieldset',null,'training-choices');choices.append(node('legend','訂正後の候補を選ぶ'));
  const options=[['原文と一致する候補',q.suggestion],['別の訂正候補（試験用）',alternativeTrainingAnswer(q)],['元の誤記のまま残す',q.original],['自由入力',null]];
  const radios=[];
  for(let i=0;i<options.length;i++){
   const [name,value]=options[i],radio=node('input'),label=node('label');radio.type='radio';radio.name='choice-'+item.sha;radio.checked=i===0;radio.value=String(i);radios.push(radio);
   label.append(radio,node('span',name+(value===null?'':'：'+value)));radio.onchange=()=>{if(radio.checked){if(value!==null)replacement.value=value;else replacement.focus();}};choices.append(label);
  }
  replacement.addEventListener('input',()=>{radios[3].checked=true;});
  panel.append(choices,node('p','原文と異なる候補を選ぶと、あえて誤記を残した試験ページを作れます。','small-note'));
 }
 panel.append(lab);
 if(q.suggestion===null)panel.append(node('p','自動候補がないため、正しい内容を確認して入力してください。','small-note'));
 const error=node('p',null,'warn');error.setAttribute('role','alert');
 const next=button('訂正して次へ',()=>{
  try{
   const val=replacement.value;
   if(item.practice&&q.suggestion!==null)ensure(val===q.suggestion,'この練習問題では、示した訂正候補に合わせてください。');
   if(q.suggestion===null)ensure(val.length>0,'正しい内容を入力してください。');
   ensure(val.length<=500,'訂正後の内容が長すぎます。');
   applyCorrection(item,q,val,{allowTrainingMismatch:!!item.realTraining});renderReview();focusReview(item);
  }catch(err){error.textContent=err.message;}
 });
 panel.append(next);
 if(!item.practice&&!item.realTraining){
  const keep=node('details');keep.append(node('summary','原文が正しい場合'));
  const reason=node('input');reason.type='text';reason.maxLength=500;reason.setAttribute('aria-label','原文を維持する理由');const rlabel=node('label','原文を維持する理由');rlabel.append(reason);
  keep.append(node('p','資料と照合し、誤検出だと確認した場合のみ原文を維持します。'),rlabel,button('原文維持を記録して次へ',()=>{try{keepOriginal(item,q,reason.value);renderReview();focusReview(item);}catch(err){error.textContent=err.message;}},'secondary'));panel.append(keep);
 }
 panel.append(error,changeHistory(item));return panel;
}
function pageReportPanel(item){
 const report=item.pageReport;if(!report||!Array.isArray(report.pending)||!report.pending.length)return null;
 const d=node('details'),summary=node('summary','ページ処理の判定保留（'+report.pending.length+'か所・原文維持）');d.append(summary);
 d.append(node('p','ページ番号か本文の数字かを確定できない箇所です。自動削除せずに維持しました。判定結果はこの端末内で確認・保存でき、他の利用者には送信しません。'));
 const ul=node('ul');for(const v of report.pending.slice(0,100))ul.append(node('li',v.page+'ページ '+v.line+'行：'+(v.raw||'（数字）')+'／'+(v.style==='unknown-format'?'未知の書式':'判定根拠不足')));
 d.append(ul);if(report.pending.length>100)d.append(node('p','全候補は下のJSONに保存できます。'));
 d.append(button('判定保留レポートをJSONで保存',()=>{
  const blob=new Blob([JSON.stringify(report,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob);downloadUrls.add(url);
  const a=node('a');a.href=url;a.download='pagination-review-'+report.sourceSha.slice(0,12)+'.json';document.body.append(a);a.click();a.remove();
  setTimeout(()=>{URL.revokeObjectURL(url);downloadUrls.delete(url);},60000);
 },'secondary'));return d;
}
function focusReview(item){const card=Array.from($('review').children).find(el=>el.dataset.sha===item.sha);card?.querySelector('.err-panel h4')?.scrollIntoView({block:'nearest'});}
function persistReview(item,next){
 ensure(active()&&pending.includes(item),'この原稿の体験は終了しました。')
 const list=pending.map(x=>x===item?next:x)
 saveState($('council').value,deadline,meetings,list)
 pending=list;renderReview()
 const card=Array.from($('review').children).find(c=>c.dataset.sha===item.sha)
 if(card)(card.querySelector('.flow')||card).scrollIntoView({block:'start'})
}
function postMeeting(item){
 const {flow,priorFlow,...publicItem}=item
 const record=compactMeeting({...publicItem,registeredAt:Date.now()}),nextMeetings=[...meetings,record],nextPending=pending.filter(x=>x!==item)
 saveState($('council').value,deadline,nextMeetings,nextPending)
 meetings=nextMeetings;pending=nextPending;selected=null;location.assign(councilURL($('council').value))
}
function renderReview(){
 const r=$('review');r.replaceChildren();
 if(!busy&&/^確認待ち|^$/.test($('status').textContent))$('status').textContent=pending.length?'確認待ち '+pending.length+' 件。':'';
 for(const item of pending){
  const box=node('div',null,'review-card'+(item.practice?' practice':''));box.dataset.sha=item.sha;
  box.append(node('p','議会照合　'+(item.identityNote||'登録時に再確認')));
  if(item.sha===nakaHash)box.append(node("p",nakaNotice,"warn"));else if(item.realTraining)box.append(node('span','公式原本を使用した訂正練習｜誤記はシステムが意図的に追加','practice-label'));else if(item.practice)box.append(node('span','架空の練習データ・実在の議事録ではありません','practice-label'));
  box.append(node('h3',item.file),node('p',item.realTraining?(item.match?'公式原本のSHA-256一致・練習誤記をブラウザ内で生成':'読み込んだ原文を基準に練習誤記を生成（公式原本かは利用者確認）'):item.practice?(item.reimported?'架空の練習データ・本文から会議情報を推定しました。':'練習用原本の照合済み・会議名と開催日を自動設定'):item.match?'公式原本のSHA-256一致・会議名と開催日を自動設定':'本文から会議情報を推定しました。',(item.match||item.practice)?'':'warn'),node('p','抽出文字数：'+item.originalText.length.toLocaleString()+'字'+(item.warnings.length?'｜読み込み時の注意：'+item.warnings.join('／'):'')));
  const code=$('council').value
  if(item.flow){
   draw(box,item,{button,save:flow=>persistReview(item,{...item,flow}),
    preview:target=>{const pane=node('div');target.append(pane);mountReader({...item,council:code},pane,node('div'))},
    revise:async text=>{
     ensure(text.trim(),'本文の入力が必要です。')
     if(item.sha===nakaHash)ensure(text.includes('AIが作成した偽の議事録')&&text.includes('【AI創作】'),'架空の議事録の注意書きを残してください。')
     const changed=text!==item.text
     const next={...item,text,confirmed:false,mismatchConfirmed:false,priorFlow:item.flow,flow:null,ack:changed?[]:item.ack}
     if(changed){
      next.initialErrors=detectErrors(text).length
      next.changes=[...item.changes,{rule:'回覧',type:'差戻し',before:item.text.length+'字',after:text.length+'字',status:'訂正'}]
     }
     next.layoutReport=await review(next.registeredTables,text)
     persistReview(item,next)
    },
    publish:()=>{
     const f=item.flow
     ensure(active()&&pending.includes(item)&&f.index===f.steps.length-1&&!f.back&&f.role==='事務局担当者'&&item.confirmed,'決裁状況を確認してください。')
     ensure(!meetings.some(m=>m.date===item.date&&m.title===item.title),'同名・同日会議が登録済みです。')
     checkCouncil(item.sha,item.text,item.title)
     ensure(!unresolvedErrors(item).length,'未処理の候補があります。')
     postMeeting(item)
    }})
   r.append(box);continue
  }
  if(item.priorFlow)box.append(node('p','差戻し理由　'+item.priorFlow.reason+'　／　再検査後は全員の再承認が必要です。','warn'))
  const inspected=checkNames(item);
  box.append(node('p','発言者の検査　発言 '+inspected.speeches+'件 ｜ 氏名を分離 '+inspected.named+'件'));
  if(speakerNotice(inspected))box.append(node('p',speakerNotice(inspected),'warn'));
  for(const pos of inspected.issues.slice(0,10))box.append(node('p',item.text.slice(pos,pos+55)));
  if(item.layoutReport){
   const view=node('details',null,'layout-preview'),desc=node('p',summary(item));
   view.append(node('summary','表の検査結果と全文プレビューを開く'));
   const pane=node('div');view.append(pane);
   view.ontoggle=()=>{if(view.open&&!pane.children.length)mountReader({...item,council:$('council').value},pane,node('div'));};
   const outcome=node('p');outcome.setAttribute('role','status');
   const rerun=button('訂正後の表示を再検査',async()=>{
    try{item.layoutReport=await review(item.registeredTables,item.text);desc.textContent=summary(item);outcome.textContent='再検査しました。'}catch(e){outcome.textContent=e.message}
   },'secondary');
   if(item.layoutReport.verify||item.layoutReport.after)desc.className='warn';
   box.append(desc,rerun,outcome,view);
   if(item.registeredTables.length)box.append(node('p','表は読込原本の内容です。本文を訂正しても原本の表は書き換えません。位置を特定できない表はプレビューの一覧から開けます。','small-note'));
  }
  const pagePanel=pageReportPanel(item);if(pagePanel)box.append(pagePanel);
  const title=node('input');title.type='text';title.value=item.title;if(item.sha===nakaHash)title.readOnly=true;title.maxLength=200;title.setAttribute('aria-label','会議名');title.oninput=()=>{item.title=title.value;item.confirmed=false;};
  const date=node('input');date.type='date';date.min='2026-01-01';date.max='2026-12-31';date.value=item.date;date.setAttribute('aria-label','開催日');date.oninput=()=>{item.date=date.value;item.confirmed=false;};
  const tl=node('label','会議名'),dl=node('label','開催日');tl.append(title);dl.append(date);if(item.realTraining&&item.match){title.readOnly=true;date.readOnly=true;}box.append(tl,dl);if(item.realTraining&&item.url)box.append(link('公式原本を確認',item.url,true));box.append(errPanel(item));
  const remaining=unresolvedErrors(item);
  if(remaining.length){
   const original=node('details');original.append(node('summary',item.realTraining?'練習用加工本文（意図的な誤記あり）':'読み込んだ原文（訂正前）'),node('pre',item.originalText));box.append(original,node('p','未確認のERR候補があるため、訂正済みWordの出力と試験登録はまだできません。','small-note'),button('取り消す',()=>{pending=pending.filter(x=>x!==item);saveState(code,deadline,meetings,pending);renderReview();},'secondary'));r.append(box);continue;
  }
  const mismatch=trainingMismatch(item),final=node('section',null,'final-review'+(mismatch?' mismatch-final':''));final.append(node('h4','訂正後の本文を確認'));
  const body=trainingBody(item),detail=node('details');detail.open=true;detail.append(node('summary','訂正後の全文（'+item.text.length.toLocaleString()+'字）'),body.pre);
  if(mismatch)final.append(mismatchBox(item,body.marks));
  const orig=node('details');orig.append(node('summary',item.realTraining?'練習用加工本文（訂正前）':'訂正前の原文'),node('pre',item.originalText));final.append(detail,orig);const seats=node('section');final.append(seats);const updateSeats=()=>showSeatReview(seats,{...item,registeredMismatch:trainingMismatch(item)},$('council').value);queueMicrotask(updateSeats);
  const error=node('p',null,'warn');error.setAttribute('role','status');
  if(mismatch)final.append(node('p','誤記を含むため、訂正済みWordとしてはダウンロードできません。試験登録は可能です。','warn'));
  else final.append(node('p','訂正後の本文を新しいWord文書に出力します。元のWordの書式・表の配置・図表は保持しません。ダウンロードした文書は端末に残ります。','small-note'),button('訂正済みWordをダウンロード',()=>downloadWord(item,error)));
  const check=node('input');check.type='checkbox';check.checked=item.confirmed;check.onchange=()=>{item.confirmed=check.checked;};
  title.oninput=()=>{item.title=title.value;item.confirmed=false;check.checked=false;updateSeats();};date.oninput=()=>{item.date=date.value;item.confirmed=false;check.checked=false;updateSeats();};
  const cl=node('label');cl.append(check,document.createTextNode(' 会議名・開催日・訂正後の全文と表の検査結果を確認しました'));
  final.append(cl);
  let mismatchCheck=null;
  if(mismatch){
   mismatchCheck=node('input');mismatchCheck.type='checkbox';mismatchCheck.checked=!!item.mismatchConfirmed;mismatchCheck.onchange=()=>{item.mismatchConfirmed=mismatchCheck.checked;};
   const mc=node('label',null,'mismatch-confirm');mc.append(mismatchCheck,document.createTextNode(' 原文と異なる誤記入りの試験データとして登録することを確認しました'));final.append(mc);
  }
  const route=!item.priorFlow?settings(final,item):null
  final.append(button(item.priorFlow?'修正版を再回覧する':mismatch?'誤記入りの試験原稿を回覧する':'担当者として回覧を開始',async()=>{
   try{
    const heading=text=>{
     if(item.sha!==nakaHash)return text
     const m=text.match(/開議\s*(令和[８8]年[３3]月[３3]日[（(]火[）)])/u)
     ensure(m&&date.value==='2026-03-03','練習原稿の開議日を確認してください。')
     return m[1]
    }
    const auditDate=inspectDate({year:2026,date:date.value,title:title.value,text:heading(item.sourceText||item.originalText||item.text)});
    ensure(!auditDate.errors.length,auditDate.errors.join('。')+'。原本の開催日を確認してください。');
    {
     const current=inspectDate({year:2026,date:date.value,title:title.value,text:heading(item.text)})
     ensure(!current.errors.length,current.errors.join('。'))
    }
    checkCouncil(item.sha,item.text,title.value);
    ensure(unresolvedErrors(item).length===0,'未確認のERR候補があります。');
    if(trainingMismatch(item))ensure(item.realTraining&&item.trainingTargets.length===0&&mismatchCheck?.checked&&item.mismatchConfirmed,'原本と異なる試験データとして登録する確認が必要です。');
    else ensure(exactTrainingMatch(item),'原文との照合が完了していません。');
    ensure(check.checked&&item.confirmed&&title.value.trim()&&/^2026-\d\d-\d\d$/.test(date.value)&&date.validity.valid,'会議名・2026年の開催日・最終確認チェックが必要です。');
    ensure(!meetings.some(m=>m.date===date.value&&m.title===title.value.trim()),'同名・同日会議がすでに追加されています。');
    const version=epoch,currentText=item.text;
    item.registeredTables??=[];
    item.layoutReport=await review(item.registeredTables,currentText);alive(version);
    ensure(pending.includes(item)&&item.text===currentText&&item.confirmed&&check.checked,'変更されました。もう一度確認してください。');
    checkNames(item);
    item.layoutSummary=summary(item);
    makeWord(item.text);item.title=title.value.trim();item.date=date.value;item.registeredAt=Date.now();item.registeredMismatch=trainingMismatch(item);
    {
     const flow=begin(item.priorFlow,item.priorFlow?.steps||route())
     persistReview(item,{...item,priorFlow:undefined,flow})
    }
   }catch(err){error.textContent=err.message;}
  },mismatch?'test-register':undefined),button('取り消す',()=>{pending=pending.filter(x=>x!==item);saveState(code,deadline,meetings,pending);renderReview();},'secondary'),error);
  box.append(final);r.append(box);
 }
}
function render(){
 mountSeatEditor($('seat-editor'));
 const council=$('council').value,years=$('years'),out=$('generated');years.replaceChildren();out.replaceChildren();
 if(!standalone(council))for(let y=firstPublicYear(council);y<=2025;y++)years.append(link(y+'年（公開版）',councilURL(council,y+'/')));
 if(!meetings.length)return;
 years.append(link('2026年（試験追加）',councilURL(council,'2026/')));
 out.append(node('h3','追加済み '+meetings.length+'件'),link('議会の年度別トップへ',councilURL(council)));
 for(const m of [...meetings].sort((a,b)=>a.date.localeCompare(b.date))){
  const card=node('div',null,'meeting');card.append(node('p',m.date+'　'+m.title),node('p',m.registeredMismatch?'誤記入り試験データ':'試験登録済み'),link('全文を閲覧',meetingURL(council,m.id)),button('試験登録を削除',()=>{try{const next=meetings.filter(x=>x.id!==m.id);saveState(council,deadline,next,pending);meetings=next;render();}catch(e){$('status').textContent=e.message;}},'secondary'));out.append(card);
 }
}
const exampleText='【操作練習用・架空の会議録】\\n令和8年3月5日 第1回定例会\\n○議長（練習議長）　これより本会議を開きます。\\n○１番（練習議員）　図書館の開館時間について、委員員会での検討結果を伺います。\\n○町長（練習町長）　次の会議で報告します。'.replaceAll('\\n','\n');
practiceFiles.add(await digest(new Uint8Array(await makeWord(exampleText).arrayBuffer())))
const requestedCouncil=new URLSearchParams(location.search).get('council')||'47350';if(requestedCouncil&&Object.hasOwn(COUNCILS,requestedCouncil))$('council').value=requestedCouncil;
const saved=loadState();if(saved){deadline=saved.deadline;$('council').value=saved.council;meetings=saved.meetings;pending=saved.pending;epoch++;resumeControls();}
sourceLinks();render();renderReview();
$('seat-editor').addEventListener('seat-draft-changed',renderReview);


