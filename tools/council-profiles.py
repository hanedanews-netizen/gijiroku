"""Generate public council profiles from verified official roster facts; no personal contacts."""
from pathlib import Path
from html import escape as E
from urllib.parse import quote
from collections import defaultdict
import re,json
ROOT=Path(__file__).resolve().parents[1]
D={}
def put(code,name,date,url,names,roles={},parties={},factions={},committees={},committee_url=None,committee_date=None,faction_note='',faction_url=None,numbered=True,committee_note=''):
    ns=names.split('|')
    D[code]=dict(name=name,date=date,url=url,names=ns,roles=roles,parties=parties,factions=factions,committees=committees,committee_url=committee_url or url,committee_date=committee_date or date,faction_note=faction_note,faction_url=faction_url or url,numbered=numbered,committee_note=committee_note)
def groups(*items):return dict(items)
def party(names,overrides={}):return {i:overrides.get(i,'無所属') for i,n in enumerate(names.split('|'),1) if n!='欠員'}
def c(chair,vice,*members):return {'委員長':[chair] if chair else [],'副委員長':[vice] if vice else [],'委員':list(members)}
n='石原 昌雄|大城 常良|真栄城 小百合|比嘉 護|東江 洋学|末吉 義良|小橋川 恵美|玉那覇 登|屋良 照枝|安里 清市|新垣 修|桃原 清|金城 章|新垣 貞則|新垣 博正|新垣 善功'
put('47328','中城村議会','2026年9月28日現在','https://www.vill.nakagusuku.okinawa.jp/gikai/giin/',n,{1:'議長',2:'副議長',8:'監査委員'},party(n),committees=groups(('総務常任委員会',c(7,9,6,8,15)),('建設常任委員会',c(11,4,5,10,13)),('文教社会常任委員会',c(12,3,2,14,16)),('議会運営委員会',c(12,7,3,4,6,9,11)),('議会だより編集委員会',c(11,7,3,4,5,6))),numbered=False)
n='城丸 秀髙|深町 善文|光根 正宣|奥山 亮一|欠員|欠員|藤間 隆太|藤堂 彰|佐藤 清和|田中 武春|川上 直喜|金子 加代|石川 華子|田中 裕二|赤尾 嘉則|土居 幸則|吉松 信之|吉田 健一|田中 博文|鯉川 信二|秀村 長利|永末 雄大|兼本 芳雄|小幡 俊之|江口 徹|瀬戸 元|坂平 末雄|道祖 満'
put('40205','飯塚市議会','2026年10月7日更新','https://www.city.iizuka.lg.jp/site/shigikai/1059.html',n,{1:'議長',2:'副議長',22:'監査委員'},committees=groups(('議会運営委員会',c(17,3,8,10,11,12,15,18,24)),('総務委員会',c(10,8,1,3,19,21,24)),('福祉文教委員会',c(18,7,2,13,14,17)),('協働環境委員会',c(4,15,9,16,20,23,25)),('経済建設委員会',c(27,28,11,12,22,26))),committee_url='https://www.city.iizuka.lg.jp/uploaded/attachment/13036.pdf',committee_date='2026年3月2日現在',faction_note='現行会派の構成員名簿は未確認です。過年度の政務活動費資料を現在の会派として扱いません。')
n='西田 一平|今田 実延|岡山 令子|遠藤 祐之|花田 香|戸津川 美二|村木 勝也|森谷 公昭|大谷 学|沖田 真治|足立 豪|川上 幾雄|柳楽 真智子|串﨑 利行|小川 稔宏|笹田 卓|岡本 正友|芦谷 英夫|佐々木 豊治|澁谷 幹雄|西田 清久|川神 裕司'
put('32202','浜田市議会','2026年6月16日名簿','https://www.city.hamada.shimane.jp/www/gikai/contents/1071000000011/simple/kaihabetumeibo.pdf',n,factions=groups(('浜風の郷',[1,2,3,5,7,10,11,16]),('創政クラブ',[9,12,14,17,20,21,22]),('市民クラブ',[6,15,18]),('公明クラブ',[13,19]),('参政',[4]),('立憲民主党（6月時点）',[8])),committee_url='https://www.city.hamada.shimane.jp/www/gikai/contents/1071000000010/index.html',committee_date='2026年10月1日現在の議会概要（構成員は未照合）',faction_note='2026年6月16日付の会派別名簿。10月1日付概要では浜風の郷8、創政クラブ7、市民クラブ3、公明クラブ2、参政1、キャッチボール1。変更後の個別所属は未照合のため、6月時点の名簿として掲載。',faction_url='https://www.city.hamada.shimane.jp/www/gikai/contents/1071000000015/simple/R0810_shigikaigaiyou.pdf#page=7',committees={x:{'人数':y} for x,y in [('総務委員会','現員7人'),('文教厚生委員会','7人'),('産業建設委員会','7人'),('予算決算委員会','21人'),('議会広報広聴委員会','10人'),('議会運営委員会','9人'),('議員定数等議会活性化特別委員会','定数8人')]},committee_note='委員会名と人数は2026年10月1日付議会概要。個別委員名は公式の委員会別名簿から確認してください。')
n='畑中 弘司|茂木 琴絵|金子 浩二|橋本 博之|原口 剛|大澤 成樹|橋本 和之|大谷 純一|森 雅哉|柿沼 英己|酒巻 広明'
put('10523','千代田町議会','公式名簿（基準日記載なし）','https://www.town.chiyoda.gunma.jp/gikai/gikai02.html',n,{6:'副議長',11:'議長'},factions={'無所属（公式の所属会派欄）':list(range(1,12))},committees=groups(('総務産業常任委員会',c(3,1,10,8,7)),('文教民生常任委員会',c(4,2,9,6,5)),('議会改革推進特別委員会',c(5,1,10,9,8,7,6,4,3,2)),('議会運営委員会',c(10,7,9,6,4,3)),('議会広報編集委員会',c(6,2,7,5,4,3,1))),committee_url='https://www.town.chiyoda.gunma.jp/gikai/gikai03.html',committee_date='2026年4月1日現在')
n='蒔田 雄也|金坂 光章|佐久間 繁英|神﨑 清美|岡部 弘安|欠員|鶴岡 喜豊|池沢 俊雄|本吉 敏子|古坂 勇人|高橋 智恵子|三枝 新一'
put('12426','長柄町議会','2026年9月1日更新','https://www.town.nagara.chiba.jp/site/gikai/23.html',n,{5:'監査委員',11:'副議長',12:'議長'},committees=groups(('総務事業常任委員会',c(4,7,1,5,12)),('住民教育常任委員会',c(3,2,8,9,10,11)),('議会運営委員会',c(8,7,2,3,4,5)),('議会広報編集特別委員会',c(5,2,1,3,4,12)),('議会基本条例策定特別委員会',c(None,10,1,2,3,4,5,7,8,9,11)),('議会改革特別委員会',c(11,2,1,3,4,5,7,8,9,10,12))))
n='吉原 信雄|鷲東 慎一|藤田 香澄|岡元 修一|富重 幸博|児玉 孝德|稲留 光晴|神﨑 文男|宮本 昭一|中倉 広文|中山 美幸'
put('46468','大崎町議会','2026年4月3日更新','https://www.town.kagoshima-osaki.lg.jp/gj_shomu/machiannai/chogikai/gikai/giinmeibo.html',n,{1:'議長',2:'副議長'},party(n,{7:'日本共産党'}),committees=groups(('総務厚生常任委員会',c(7,5,10,9,2)),('文教経済常任委員会',c(11,3,8,6,4)),('広報広聴常任委員会',c(4,10,11,9,8,7)),('議会運営委員会',c(6,5,9,4,3))),committee_url='https://www.town.kagoshima-osaki.lg.jp/gj_shomu/machiannai/chogikai/gikai/gikaikousei.html',numbered=False)
n='村上 敏晃|工藤 健|深瀬 美奈子|三師 優美|大畠 光敬|欠員|杉本 初美|鈴井 康裕|樋坂 里子|西内 陽美|小玉 博崇'
put('01432','新十津川町議会','2026年3月5日現在','https://www.town.shintotsukawa.lg.jp/hotnews/detail/00000604.html',n,{10:'副議長',11:'議長'},party(n,{9:'日本共産党'}),committees=groups(('議会運営委員会',c(8,7,5,1)),('総務民生常任委員会',c(5,4,2,7,10)),('経済文教常任委員会',c(1,3,8,9,10)),('広報広聴常任委員会',c(3,2,1,4,5,7,8,9,10))),committee_url='https://www.town.shintotsukawa.lg.jp/hotnews/detail/00000603.html')
n='栗原 健一|伊藤 恵美|古内 みゆき|奥野 恵美子|東 千吉|大松 紀美子|三上 純一|野田 省一|津川 篤|北村 修|小坂 利政'
put('01586','むかわ町議会','2026年4月24日現在','https://www.town.mukawa.lg.jp/3043.htm',n,{10:'副議長',11:'議長'},party(n,{5:'公明党',6:'日本共産党',10:'日本共産党'}),committees=groups(('総務厚生常任委員会',c(6,3,1,4,9)),('経済文教常任委員会',c(2,5,7,8,10)),('議会運営委員会',c(3,6,2,4,5,7)),('議会広報委員会',c(4,7,2,3,6,8,10))))
# Supplemental official-source reconciliation (2026-12-24).
I=D['40205']
I.update(factions=groups(('飯塚みらい会',[24,13,23]),('いつか会',[21,22,2,15]),('公明党',[4,3,14]),('而今会',[17,1,16]),('同志会',[20,19,18]),('有和会',[12,25]),('立憲民主党',[28,10,9])),
    individual_labels={'日本維新の会':[7],'日本共産党':[11],'無所属':[8,26,27]},
    faction_date='2026年9月定例会（議会だより2026年12月1日号）',
    faction_url='https://www.city.iizuka.lg.jp/uploaded/attachment/19002.pdf#page=12',
    faction_note='議会だより第86号の議案賛否表の会派名欄を全26人について照合。複数人の会派と個人の所属表記を区別しています。9月定例会時点の資料であり、その後の異動は未確認です。')
H=D['32202']
H.update(date='公式議員名簿（2026年10月1日付議会概要と照合）',url='https://www.city.hamada.shimane.jp/www/gikai/contents/1760574607095/index.html',
    factions=groups(('浜風の郷',[1,2,3,5,7,10,11,16]),('創政クラブ',[9,12,14,17,20,21,22]),('市民クラブ',[6,15,18]),('公明クラブ',[13,19]),('参政',[4]),('キャッチボール',[8])),
    roles={20:'議長',16:'副議長',22:'監査委員（2025年12月名簿）'},
    faction_url='https://www.city.hamada.shimane.jp/www/gikai/contents/1760574607095/index.html',
    faction_date='公式議員名簿・2026年10月1日現在の議会概要',
    faction_note='公式議員名簿の所属会派を全22人について照合。10月1日付議会概要の会派別人数（8・7・3・2・1・1）と一致。',
    faction_evidence=[('https://www.city.hamada.shimane.jp/www/gikai/contents/1071000000015/simple/R0810_shigikaigaiyou.pdf#page=7','2026年10月1日付議会概要')],
    committee_url='https://www.city.hamada.shimane.jp/www/gikai/contents/1071000000222/simple/R071217_giinmeibo_iinkai.pdf#page=1',
    committee_date='2025年12月17日名簿・2026年各委員会資料で照合',
    committee_note='委員長・副委員長・構成員を委員会別名簿と2026年の委員会資料で照合。10月1日付議会概要の人数とも一致しています。個別氏名の基準日は委員会別に記載し、その後の変更は未確認です。',
    committees=groups(('総務委員会',c(10,13,6,17,19,21,22)),('文教厚生委員会',c(11,4,3,5,8,14,18)),('産業建設委員会',c(7,1,2,9,12,15,16)),('予算決算委員会',c(14,12,*[i for i in range(1,23) if i not in (14,12,20)])),('議会広報広聴委員会',c(9,3,1,2,4,5,6,10,16,17)),('議会運営委員会',c(17,15,2,7,9,10,11,13,21)),('議員定数等議会活性化特別委員会',c(22,19,2,4,11,16,18,21))),
    committee_sources={
        '総務委員会':('https://www.city.hamada.shimane.jp/www/gikai/contents/1763451310392/simple/R080909_soumukaigiroku.pdf#page=1','2026年9月9日'),
        '文教厚生委員会':('https://www.city.hamada.shimane.jp/www/gikai/contents/1763451310392/simple/R080910_bunnkyoukousei_gaigiroku.pdf#page=1','2026年9月10日'),
        '産業建設委員会':('https://www.city.hamada.shimane.jp/www/gikai/contents/1763451310392/simple/R080911_sangyou_kaigiroku.pdf#page=1','2026年9月11日'),
        '予算決算委員会':('https://www.city.hamada.shimane.jp/www/gikai/contents/1763451310392/simple/R080917_yosan_siryou.pdf#page=1','2026年9月17日'),
        '議会広報広聴委員会':('https://www.city.hamada.shimane.jp/www/gikai/contents/1762932593954/simple/R080408_kouhoukoucho_kaigiroku.pdf.pdf#page=1','2026年4月8日'),
        '議会運営委員会':('https://www.city.hamada.shimane.jp/www/gikai/contents/1762933147367/simple/R080611_gikaiunnei_siryou.pdf#page=1','2026年6月11日'),
        '議員定数等議会活性化特別委員会':('https://www.city.hamada.shimane.jp/www/gikai/contents/1763447917538/simple/R080518_gikaikasseika_shiryou.pdf#page=1','2026年5月18日')})
for code,extra,note in [
    ('47328',[('https://www.vill.nakagusuku.okinawa.jp/gikai/','議会公式ページ'),('https://www.vill.nakagusuku.okinawa.jp/gikaidayori/1787720156/','議会だより（2026年8月25日）')],'公式議員名簿（改選後）では16人全員の党派が無所属ですが、会派欄はありません。改選前の議会だよりから現任期の会派を推定しません。'),
    ('12426',[('https://www.town.nagara.chiba.jp/uploaded/attachment/7240.pdf','議会だより（2026年11月）'),('https://www.town.nagara.chiba.jp/soshiki/10/9674.html','議会の仕組み')],'公式議員名簿・議会の仕組み・議会だよりを照合しましたが、現任期の会派構成は確認できませんでした。'),
    ('46468',[('https://www.town.kagoshima-osaki.lg.jp/gj_shomu/machiannai/chogikai/gikaidayori/2026/documents/181_all.pdf','議会だより第181号（2026年11月13日）')],'公式議員名簿の党派欄と議会だよりを確認しましたが、現任期の会派構成は確認できませんでした。'),
    ('01432',[('https://www.town.shintotsukawa.lg.jp/hotnews/detail/00000603.html','委員会構成'),('https://www.town.shintotsukawa.lg.jp/hotnews/detail/00005681.html','議会だより第111号掲載案内（2026年11月）')],'公式議員名簿・委員会構成・議会だより掲載案内を調べましたが、現任期の会派構成は確認できませんでした。'),
    ('01586',[('https://www.town.mukawa.lg.jp/2865.htm','議会の概要'),('https://www.town.mukawa.lg.jp/item/4544.htm','議会だより第77号掲載案内（2026年10月）')],'公式議員名簿・議会概要・議会だより掲載案内を調べましたが、現任期の会派構成は確認できませんでした。')]:
    D[code].update(faction_note=note+' 会派制度の有無も未確認です。政党・党派を会派に読み替えません。',faction_evidence=extra)
D['10523'].update(faction_note='公式議員名簿の所属会派欄で全11人が無所属と記載されています。無所属を1つの会派として集計しません。',individual_labels={'無所属':list(range(1,12))},factions={})
# Distinguish documented non-adoption, absence of evidence, and unidentified membership.
# Archive search counts refer to the public 2023–2025 conversion bundles, not all official records.
for code,count,findings,refs in [
    ('47328',23,'議会基本条例・会議規則・委員会条例に会派制度を定める記載は見当たりません。政務活動費条例第3条は議員個人を交付対象としています。現行の公式名簿は全員無所属（党派）で、会派名は記載されていません。会派制度を採用していない可能性が高いものの、制度の有無について事務局の確認は得ていません。',[
        ('https://www1.g-reiki.net/vill.nakagusuku/reiki_honbun/q927RG00000016.html','議会基本条例'),('https://www1.g-reiki.net/vill.nakagusuku/reiki_honbun/q927RG00000021.html','議会会議規則'),('https://www1.g-reiki.net/vill.nakagusuku/reiki_honbun/q927RG00000020.html','議会委員会条例'),('https://www1.g-reiki.net/vill.nakagusuku/reiki_honbun/q927RG00000033.html','政務活動費交付条例（第3条）')]),
    ('12426',14,'議会基本条例・会議規則・委員会条例及び例規集の議会関係目次を調べましたが、会派制度の根拠規定は見当たりません。政務活動費の公式説明は議員個人への交付です。会派制度を採用していない可能性が高いものの、事務局の確認は得ていません。',[
        ('https://www1.g-reiki.net/nagara/reiki_honbun/g066RG00000701.html','議会基本条例'),('https://www1.g-reiki.net/nagara/reiki_honbun/g066RG00000019.html','議会会議規則'),('https://www1.g-reiki.net/nagara/reiki_honbun/g066RG00000018.html','議会委員会条例'),('https://www1.g-reiki.net/nagara/reiki_taikei/r_taikei_03.html','例規集の議会関係目次'),('https://www.town.nagara.chiba.jp/soshiki/10/9655.html','政務活動費の公式説明')]),
    ('46468',15,'議会基本条例・会議規則・委員会条例及び議会関係例規の目次を照合しましたが、会派制度の根拠規定は見当たりません。議会だより第181号では政務活動費の導入が見送られたことも確認しました。会派制度を採用していない可能性がありますが、制度の有無を断定できる公式記載は未確認です。',[
        ('https://www1.g-reiki.net/town.kagoshima-osaki/reiki_honbun/q771RG00000008.html','議会基本条例'),('https://www1.g-reiki.net/town.kagoshima-osaki/reiki_honbun/q771RG00000011.html','議会会議規則'),('https://www1.g-reiki.net/town.kagoshima-osaki/reiki_honbun/q771RG00000012.html','議会委員会条例'),('https://www1.g-reiki.net/town.kagoshima-osaki/reiki_taikei/r_taikei_02.html','議会関係例規目次')]),
    ('01432',26,'2026年6月29日現在の例規集で議会会議規則・委員会条例を確認しましたが、会派制度を定める記載は見当たりません。会派制度を採用していない可能性がありますが、制度の有無を断定できる公式記載は未確認です。',[
        ('https://www.town.shintotsukawa.lg.jp/reiki/reiki.html','例規集（2026年6月29日現在）'),('https://www.town.shintotsukawa.lg.jp/reiki/H362915100002/H362915100002.html','議会会議規則'),('https://www.town.shintotsukawa.lg.jp/reiki/H362901010014/H362901010014.html','議会委員会条例')]),
    ('01586',24,'2017年第1回定例会の公式会議録（委員会報告）に、むかわ町議会が会派制度を採用していない旨の明記があります。2022年度議会概要（議会基本条例を含む）・2026年の議会概要及び改選後の名簿にも、会派制度の導入を示す記載は確認できません。現時点でも非採用が継続している可能性が高いですが、最新の例規集本文は取得できず、現行制度の有無について事務局の確認は得ていません。',[
        ('https://www.town.mukawa.lg.jp/secure/8403/H290305-H29-1teirei.pdf#page=36','2017年第1回定例会会議録（会派制度非採用の記録）'),('https://www.town.mukawa.lg.jp/secure/4460/R04_gikaigaiyou.pdf','2022年度議会概要（基本条例収録）')])
]:
    D[code].update(faction_status='過去の制度非採用を公式確認・現在は未確定' if code=='01586' else '会派制度の採用を確認できず（非採用の可能性）',
        faction_note=findings+f' 公開版の2023～2025年会議録収録データ（{count}ファイル）のテキスト検索でも、当該議会自身の会派を示す記載は確認できませんでした。抽出・OCRの限界があり、制度不存在を証明するものではありません。党派と会派は区別しています。',
        faction_date='2026年12月24日追加調査',
        faction_evidence=D[code]['faction_evidence']+refs)
D['46468']['committees']['議会改革等調査特別委員会']=c(2,7,3,4,6,11)
D['46468']['committee_sources']={'議会改革等調査特別委員会':('https://www.town.kagoshima-osaki.lg.jp/gj_shomu/machiannai/chogikai/kaigiroku/documents/202603_kaigiroku.pdf#page=259','2026年3月18日選任・互選')}
D['46468']['committee_details']={'議会改革等調査特別委員会':('2026年3月18日定例会で6人の選任と正副委員長の互選を確認。11月13日号の議会だよりでも6人の参加が確認できますが、その後の個別異動又は閉会後の設置状況は未確認です。',[('https://www.town.kagoshima-osaki.lg.jp/gj_shomu/machiannai/chogikai/gikaidayori/2026/documents/181_all.pdf#page=14','議会だより第181号（2026年11月13日）')])}
D['12426']['committee_note']='議会基本条例策定特別委員会の現任委員長は公式名簿に記載がなく、2026年の公開会議録でも確認できませんでした。過去の役職と現任役職を区別しています。'
D['12426']['committee_sources']={'議会基本条例策定特別委員会':('https://www.town.nagara.chiba.jp/site/gikai/23.html','2026年9月1日更新名簿・9月24日会議録で照合')}
D['12426']['committee_details']={'議会基本条例策定特別委員会':('2023年12月8日の会議録では三枝新一が委員長、古坂勇人が副委員長。三枝氏は2025年8月5日から議長となり、現行名簿では当委員会に所属していません。2026年9月の名簿では古坂氏の副委員長を確認。特別委員会規程第4条では正副委員長は互選とされ、委員会条例では委員長欠員時に副委員長が職務を代行する規定があります。ただし現任委員長や実際の職務代行は未確認です。',[
    ('https://www.town.nagara.chiba.jp/uploaded/attachment/4799.pdf#page=155','2023年12月8日会議録（過去の正副委員長）'),
    ('https://www.town.nagara.chiba.jp/uploaded/attachment/6402.pdf#page=1','2025年8月5日議長選出資料'),
    ('https://www.town.nagara.chiba.jp/uploaded/attachment/7238.pdf#page=11','2026年9月24日会議録（新委員の選任）'),
    ('https://www1.g-reiki.net/nagara/reiki_honbun/g066RG00000684.html','議会基本条例策定特別委員会規程'),
    ('https://www1.g-reiki.net/nagara/reiki_honbun/g066RG00000018.html','議会委員会条例')])}

NAV=[('','会議録一覧'),('search','全文・資料検索'),('members','議員名簿'),('factions','会派'),('committees','委員会'),('about','出典・案内'),('demo','議事録の追加・更新')]
def nav(code,route,base):
    return '<nav class="council-menu" aria-label="主要ナビゲーション">'+''.join(f'<a href="{base+("../update-demo/?council="+code if k=="demo" else (k+"/" if k else ""))}"'+(' aria-current="page"' if route==k else '')+'>'+v+'</a>' for k,v in NAV)+'</nav>'
def link(url,label):return f'<a href="{E(url,quote=True)}" target="_blank" rel="noopener noreferrer">{E(label)} ↗</a>'
def search(name):return f'<a href="../search/?q={quote(name.replace(" ",""))}">{E(name)}</a>'
def source(url,date,label='公式資料'):return '<p class="profile-source">基準日：'+E(date)+' ｜ '+link(url,label)+'</p>'
def table(head,rows):return '<div class="profile-table"><table><thead><tr>'+''.join('<th scope="col">'+E(t)+'</th>' for t in head)+'</tr></thead><tbody>'+''.join('<tr>'+''.join('<td>'+v+'</td>' for v in r)+'</tr>' for r in rows)+'</tbody></table></div>'
changed=[]
for code,d in D.items():
    name=d['name']; ns=d['names']; names={i:n for i,n in enumerate(ns,1)}
    for vals in d['committees'].values():
        for k,ids in vals.items():
            if k!='人数':assert all(i in names and names[i]!='欠員' for i in ids)
    path=ROOT/code
    original=(path/'index.html').read_text()
    official=re.search(r'href="(https://[^"]+)"[^>]*>公式',original).group(1)
    fact={i:k for k,v in d['factions'].items() for i in v}
    individual=d.get('individual_labels',{})
    indiv={i:k for k,v in individual.items() for i in v}
    assert not set(fact)&set(indiv)
    if code in ('40205','32202','10523'):assert set(fact)|set(indiv)=={i for i,n in names.items() if n!='欠員'}
    memrows=[]
    for i,n in names.items():
        memrows.append([E(str(i) if d['numbered'] else '—'), E(n) if n=='欠員' else search(n),E(d['roles'].get(i,'—')),E(fact.get(i,'個人表記：'+indiv[i] if i in indiv else ('—' if n=='欠員' else ('制度調査結果参照' if d.get('faction_status') else '会派未確認')))),E(d['parties'].get(i,'—'))])
    content={}
    content['members']='<p><a href="../../assets/seat-history.html?council='+code+'">議席番号の履歴・原本照合</a></p>'+source(d['url'],d['date'],'公式議員名簿')+f'<p>名簿掲載議員 {len(ns)-ns.count("欠員")}人'+(f'・欠員 {ns.count("欠員")}席' if '欠員' in ns else '')+'。氏名をクリックすると、公開会議録の本文検索へ移動します。氏名の出現を検索するもので、本人発言だけに限定されません。</p>'+table(['議席','氏名（本文検索）','役職','会派（資料時点）','政党・党派'],memrows)
    f=d['factions']; p=d['parties']
    content['factions']=source(d['faction_url'],d.get('faction_date',d['date']),'公式資料')+'<p>'+E(d['faction_note'] or ('公式資料の会派欄に基づき掲載しています。' if f else '公式資料で会派の構成員を確認できていません。政党・党派と会派は異なるため、推定で登録しません。'))+'</p>'
    if d.get('faction_status'):content['factions']='<h2>'+E(d['faction_status'])+'</h2>'+content['factions']
    if f:content['factions']+=table(['会派（資料時点）','人数','構成員'],[[E(k),str(len(ids)),'、'.join(search(names[i]) for i in ids)] for k,ids in f.items()])
    if individual:content['factions']+='<h2>個人の所属表記（会派として集計しない）</h2>'+table(['所属表記','人数','議員'],[[E(k),str(len(ids)),'、'.join(search(names[i]) for i in ids)] for k,ids in individual.items()])
    if d.get('faction_evidence'):content['factions']+='<h2>追加照合資料</h2><ul>'+''.join('<li>'+link(u,l)+'</li>' for u,l in d['faction_evidence'])+'</ul>'
    if p:
        pg=defaultdict(list)
        for i,k in p.items():pg[k].append(i)
        content['factions']+='<h2>政党・党派（会派とは別）</h2>'+table(['政党・党派','人数','議員'],[[E(k),str(len(ids)),'、'.join(search(names[i]) for i in ids)] for k,ids in pg.items()])
    content['committees']='<p><a href="../../assets/committee-history.html?council='+code+'">委員会・役職の履歴と原本照合</a></p>'+source(d['committee_url'],d['committee_date'],'公式委員会資料')+('<p>'+E(d['committee_note'])+'</p>' if d['committee_note'] else '<p>委員会の役職・所属は資料の基準日時点です。</p>')
    for group,vals in d['committees'].items():
        evidence=d.get('committee_sources',{}).get(group)
        detail=source(*evidence,'個別委員会の公式資料') if evidence else ''
        extra=d.get('committee_details',{}).get(group)
        if extra:detail+='<p>'+E(extra[0])+'</p><ul>'+''.join('<li>'+link(u,l)+'</li>' for u,l in extra[1])+'</ul>'
        if '人数' not in vals:detail+='<p>構成員 '+str(sum(len(v) for v in vals.values()))+'人</p>'
        content['committees']+='<section class="profile-panel"><h2>'+E(group)+'</h2>'+detail+(' <p>'+E(vals['人数'])+'</p>' if '人数' in vals else table(['役職','構成員'],[[E(role),'、'.join(search(names[i]) for i in ids) if ids else '現任者未確認'] for role,ids in vals.items() if ids or (extra and role=='委員長')]))+'</section>'
    content['about']='<h2>公開内容</h2><p>2023～2025年の公式会議録を対象とした非公式の試験公開です。抽出・整形された本文は公式原本と照合してください。2026年の更新体験は現在のタブ内だけの試験データで、公式記録や公開済みの本文を変更しません。</p><h2>公式出典</h2><ul>'+''.join('<li>'+link(u,l)+'</li>' for u,l in [(official,'会議録掲載ページ'),(d['url'],'議員名簿'),(d['committee_url'],'委員会資料'),(d['faction_url'],'会派関連資料')]+d.get('faction_evidence',[])+[item for _,links in d.get('committee_details',{}).values() for item in links]+[(u,k+'（'+date+'）') for k,(u,date) in d.get('committee_sources',{}).items()])+'</ul><h2>無償提供について</h2><p>議事録検索システムの導入費用を抑えるための試験公開です。プログラム本体の Apache License 2.0 による公開を準備中です。</p><p><a href="../../">試験公開議会一覧・プロジェクト説明</a></p>'
    for route,body in content.items():
        title=dict(NAV)[route]; dest=path/route/'index.html';dest.parent.mkdir(exist_ok=True)
        dest.write_text(f'<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{name}｜{title}</title><link rel="stylesheet" href="../../assets/style.css"><link rel="stylesheet" href="../../assets/council-profile.css?v=20261224-profile"><link rel="stylesheet" href="../../assets/demo-session.css?v=20261224-reader"></head><body><a class="skip" href="#main">本文へ</a><header class="mast"><div class="wrap top"><a class="brand" href="../../"><span class="logo">議</span><div>議会議事録<span>羽田ゆきまさ報道局</span></div></a>{nav(code,route,"../")}</div></header><main class="wrap profile-page" id="main"><section class="hero"><div class="eyebrow">{name}</div><h1>{title}</h1></section>{body}</main><footer class="foot"><div class="wrap">羽田ゆきまさ報道局｜議事録検索システム無償提供プロジェクト・非公式試験公開</div></footer><script type="module" src="../../assets/demo-nav.mjs?v=20261224-views"></script></body></html>',encoding='utf-8')
        changed.append(str(dest.relative_to(ROOT)))
    for dest in [path/'index.html']+[path/r/'index.html' for r in ['2023','2024','2025','2026','reader','search','archive']]:
        if not dest.exists():continue
        s=dest.read_text();base='./' if dest.parent==path else '../';route='' if dest.parent==path else dest.parent.name
        s,num=re.subn(r'<nav(?: [^>]*)?>.*?</nav>',lambda m:nav(code,route,base),s,count=1,flags=re.S);assert num,(code,route)
        if 'council-profile.css' not in s:s=s.replace('</head>',f'<link rel="stylesheet" href="{base}../assets/council-profile.css?v=20261224-profile"></head>')
        if route=='' and 'profile-shortcuts' not in s:s=s.replace('</main>','<section class="profile-shortcuts"><h2>議会情報</h2><div class="grid">'+''.join(f'<a class="tile" href="{r}/"><strong>{dict(NAV)[r]}</strong><span>公式資料・出典を確認 →</span></a>' for r in content)+'</div></section></main>')
        dest.write_text(s);changed.append(str(dest.relative_to(ROOT)))
print(json.dumps(changed,ensure_ascii=False))
