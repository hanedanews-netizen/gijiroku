"""node tools/audit-speakers.mjs --source | python tools/people.py"""
import json,sys,re,collections,unicodedata as ud
from pathlib import Path
base=Path(__file__).resolve().parents[1]
D=collections.defaultdict(lambda:collections.defaultdict(set))
def clean(s):return re.sub(r'\s+','',s).strip('○〇◎◆●◯')
def valid(n):return re.fullmatch('[一-龥ぁ-んァ-ヶ々髙﨑濵神𠮷邊邉]{2,9}',n) and not re.search('議員|担当|委員|議長|事務|出席|欠席|課長|会議|町長|教育|説明|理事|登壇|報告|職員|事業|ます|から|です|次長|部長|局長|村長|市長|総務|長君',n)
cover={
'07521':'町長坂本浩之 副町長伊藤朗 副町長佐藤知憲 総務課長宮本久功 財務課長菊田誠子 企画政策課長渡辺淳 住民課長佐久間島宏',
'27366':'町長田代堯 副町長中口守可 副町長上田隆 副町長松岡裕二',
'27383':'村長菊井佳宏 村長南本斎 副村長稲山喜与一 副村長西井秀孝 教育長大門和喜 教育長栗山和之 総務部長池西昌夫 総務部長赤阪秀樹',
'29342':'町長西脇洋貴 副町長植田充彦',
'29441':'町長中井章太 副町長和田圭史 副町長永井聡 教育長土居正明 総務課長戸毛祥博 総務課長辻中哲也',
'39387':'町長古味実 町長片岡信博 副町長竹本雅浩 副町長下久保幹夫 教育長黒川一彦 総務課長大石浩平 企画振興課長荒木紀和 農林課長田代秀喜 農林課長奥田誠',
'46490':'町長新田敏郎 副町長有村智明 教育長鎌田広文'}

for line in sys.stdin:
 c,i,p,b=json.loads(line);t=D[c]
 if c in ('29342','27383','07521','39387','29441','46490','27366'):
  head=ud.normalize('NFKC',clean(''.join(x[1]+x[2] for x in b[:120])[:12000]))
  for group in re.findall('出席議員(.{12,440}?)欠席議員',head):
   for num,nm in re.findall(r'(\d{1,2})番([一-龥々髙﨑ぁ-んァ-ヶ]{2,7})(?=\d{1,2}番|$|[0-9]?[.、])',group):
    if valid(nm) and nm not in ("欠員","池田行德久本晃"):t['m',nm,num+'番'].add(i)
 if c in cover:
  title=clean(''.join(x[1]+x[2] for x in b[:120])[:14000])
  for z in cover[c].split():
   if z in title:
    r,n=z.split('長',1);t['o',n,r+'長'].add(i)
 for typ,h,body,r,n,x,seat,flag in b:
  if typ!='speech' or flag in ('conflict','role-conflict'):continue
  n=re.sub('(議員|さん|君|氏)$','',clean(n or x));r=clean(r)
  if not n:
   m=re.fullmatch('([一-龥々ぁ-ん]{3,6}?)((?:副)?(?:町長|村長|市長|議長)|教育長)',r)
   if m:n,r=m.groups()
  if n=='仮称' or n.endswith(('副','者')) or not valid(n) or len(r)>36:continue
  if re.search('議員|番|議長|委員長$|^委員$',r) and not re.search('教育委員会|監査委員|事務局|選挙管理',r):t['m',n,''].add(i)
  elif re.search('長|管理者|主幹|主査|監|理事|参事|委員|会計|補佐|係員|技師|主事|代理|次席|部員|専門官',r) and not re.search('議会事務|議事課|議長|書記',r):t['o',n,r].add(i)
for c,t in D.items():
 f=base/c/'people.json'
 rows=[]
 for (k,n,r),ids in sorted(t.items()):
  if any(key[0]==k and key[2]==r and ((n.startswith(key[1]) and len(key[1])>=3 and len(ids)==1 and len(other)>3) or (len(n)<=2 and len(key[1])>=3 and key[1].startswith(n))) for key,other in t.items()):continue
  rows.append([k,n,r,len(ids),sorted(ids)[0],sorted(ids) if (c in cover and k=='o' and r+n in cover[c].split()) or (k=='m' and r) else []])
 old=json.loads(f.read_text())if f.exists()else {}
 f.write_text(json.dumps(dict(old,code=c,rows=rows),ensure_ascii=False,separators=(',',':')))
 print(c,len(rows),sum(x[0]=='o' for x in rows))
