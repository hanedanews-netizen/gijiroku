"""Rebuild dated committee snapshots and candidate observations, without altering source minutes."""
from pathlib import Path
import json, re, datetime as dt, gzip, unicodedata as U, collections
ROOT=Path(__file__).resolve().parents[1]
def write(p,obj): p.write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':'))+'\n')
def norm(s):return re.sub(r'\s+','',U.normalize('NFKC',str(s or '')))
def iso(s):
 m=re.search(r'(20\d\d)年(\d{1,2})月(\d{1,2})日',s or '')
 if not m:return None
 try:return dt.date(*map(int,m.groups())).isoformat()
 except ValueError:return None
def row(name,role,printed=None):return {'name':name,'role':role,**({'printed':printed} if printed else {})}
def snapshot(committee,date,label,source,rows,basis='profile',auto=False):
 assert source.startswith('https://') and committee and all(x['name'] for x in rows)
 assert len({(norm(x['name']),x['role']) for x in rows})==len(rows)
 assert len([x for x in rows if x['role']=='委員長'])<=1 and len([x for x in rows if x['role']=='副委員長'])<=1
 return {'committee':committee,'date':date,'dateLabel':label,'source':source,'basis':basis,'autoResolve':auto,'members':rows}
def profiles():
 # Reuse the already reviewed official-profile facts without executing HTML generation.
 p=ROOT/'tools/council-profiles.py';g={'__file__':str(p)}
 exec(compile(p.read_text().split('\nchanged=[]')[0],str(p),'exec'),g)
 return g['D']
def profile_snapshots():
 out=collections.defaultdict(list)
 for code,d in profiles().items():
  for committee,roles in d['committees'].items():
   url,label=d.get('committee_sources',{}).get(committee,(d['committee_url'],d['committee_date']))
   date=iso(label)
   rows=[row(d['names'][i-1],role) for role,ids in roles.items() if role in ('委員長','副委員長','委員') for i in ids]
   if rows:
    # Even a date marked "updated" or an attendance list is not proof of term start.
    # Only explicit as-of date or explicit dated committee document, not selection/appointment meeting.
    auto=bool(date and code=='32202' and committee in d.get('committee_sources',{}) and re.fullmatch(r'20\d\d年\d{1,2}月\d{1,2}日',label))
    out[code].append(snapshot(committee,date,label,url,rows,'profile',auto))
 d=json.loads((ROOT/'47350/data.js').read_text().removeprefix('window.COUNCIL_DATA=').rstrip(';\n'))
 for c in d['committees']:
  rows=[row(n,'委員長') for n in [c['chair']] if n]+[row(n,'副委員長') for n in [c['vice']] if n]+[row(n,'委員') for n in c['members']]
  out['47350'].append(snapshot(c['name'],c['date'],(c['date'] or '基準日なし')+'（第'+str(c['term'])+'期）',c['source'],rows,'profile',False))
 # Historic official roster: page update date is not an appointment date or a guaranteed valid period.
 hae='https://www.town.haebaru.lg.jp/uploaded/attachment/5268.pdf#page=1'
 for committee,chair,vice,mem in [
 ('総務民生常任委員会','大城雅史','玉城陽平','西銘多紀子 岡崎晋 大城勇太 照屋仁士 浦崎みゆき'),
 ('経済教育常任委員会','石垣大志','大城重太','當眞嗣春 伊佐園恵 大宜見洋文 金城憲治 知念富信'),
 ('議会広報常任委員会','大城勇太','伊佐園恵','玉城陽平 大城重太 岡崎晋 照屋仁士'),
 ('議会運営委員会','知念富信','大城勇太','玉城陽平 大城重太 大城雅史 石垣大志 照屋仁士')]:
  out['47350'].append(snapshot(committee,'2025-01-07','2025年1月7日（掲載ページ更新日・名簿の基準日不明）',hae,[row(chair,'委員長'),row(vice,'副委員長')]+[row(n,'委員') for n in mem.split()],'publication',False))
 # Previously checked Nagara minutes: two particular offices, not complete committee membership.
 out['12426'].append(snapshot('議会基本条例策定特別委員会','2023-12-08','2023年12月8日会議録（正副委員長のみ）','https://www.town.nagara.chiba.jp/uploaded/attachment/4799.pdf#page=155',[row('三枝新一','委員長'),row('古坂勇人','副委員長')],'partial-role',False))
 # Mukawa historical official roster, exact as-of date; roles and seats are independently recorded.
 muk='https://www.town.mukawa.lg.jp/secure/4460/R04_gikaigaiyou.pdf#page=3'
 for c,h,v,m in [('総務厚生常任委員会','大松紀美子','古内みゆき','伊藤恵美 中島勲 小坂利政 津川篤'),('経済文教常任委員会','東千吉','三上純一','栗原健一 奥野恵美子 佐藤守 北村修'),('議会運営委員会','佐藤守','古内みゆき','奥野恵美子 東千吉 大松紀美子 三上純一'),('議会広報委員会','奥野恵美子','佐藤守','栗原健一 伊藤恵美 古内みゆき 大松紀美子 津川篤')]:
  out['01586'].append(snapshot(c,'2022-04-25','2022年4月25日現在',muk,[row(h,'委員長'),row(v,'副委員長')]+[row(n,'委員') for n in m.split()],'official-asof',True))
 # Osaki official 2025 roster: unambiguous standing committee columns only.
 os='https://www.town.kagoshima-osaki.lg.jp/gj_shomu/machiannai/chogikai/gikai/documents/osaki_giin_meibo_070501.pdf#page=1'
 for c,h,v,m in [('総務厚生常任委員会','宮本昭一','稲留光晴','鷲東慎一 富重幸博 中倉広文'),('文教経済常任委員会','中山美幸','藤田香澄','草原正和 岡元修一 児玉孝德 神﨑文男')]:
  out['46468'].append(snapshot(c,'2025-05-01','2025年5月1日現在（後期議会構成）',os,[row(h,'委員長'),row(v,'副委員長')]+[row(n,'委員') for n in m.split()],'official-asof',False))
 return out
def parse_candidate(title,text):
 # Restrict to a bounded header and an explicitly delimited member list. Never infer given names.
 title=U.normalize('NFKC',title)
 t=re.match(r'(20\d\d)年(\d{1,2})月(\d{1,2})日\s+(.+?委員会)(?:[（(]|$)',title)
 if not t:return None,'title'
 date=dt.date(*map(int,t.groups()[:3])).isoformat()
 committee=norm(t[4])
 text=U.normalize('NFKC',text[:2500])
 ref=re.search(r'令和\s*(\d+)\s*年\s*(\d+)\s*月\s*(\d+)\s*日',text)
 if not ref or dt.date(int(ref[1])+2018,int(ref[2]),int(ref[3])).isoformat()!=date:return None,'date-unconfirmed'
 if committee not in norm(text[:300]):return None,'committee-unconfirmed'
 # [委員] / [出席者] followed by explicit role labels; stop before other groups.
 m=re.search(r'[【〔\[]\s*(?:委\s*員|出席者)\s*[】〕\]]\s*([^【〔\[]+?)(?=[【〔\[]|\n\s*議\s*題)',text)
 if not m:return None,'member-list-unrecognized'
 s=re.sub(r'(副委員長|委員長|委員)[\s　]+(?=[\u3400-\u9fff\u3005\u3040-\u30ff])',r'\1、',m[1]);s=norm(s).strip('、,。');chunks=re.split('[、,]',s)
 rows=[]
 for c in chunks:
  hit=re.fullmatch(r'([\u3400-\u9fff\u3005\u3040-\u30ff]{1,16}?)(副委員長|委員長|委員)',c)
  if not hit or re.search('委員|議長|欠席|出席|代理|議員|臨時',hit[1]):return None,'member-list-ambiguous'
  rows.append(row(hit[1],hit[2],hit[0]))
 if not rows or len({(x['name'],x['role']) for x in rows})!=len(rows) or sum(x['role']=='委員長' for x in rows)>1 or sum(x['role']=='副委員長' for x in rows)>1:return None,'member-list-conflict'
 return (committee,date,rows),None
def archival_candidates():
 p=ROOT/'32202/archive';manifest=json.loads((p/'index.json').read_text());cache={};out=[];stats=collections.Counter()
 for r in manifest['records']:
  if '委員会' not in r['title']:continue
  stats['documents']+=1
  if not r.get('available') or r.get('ocrPages') or r.get('missingPages'):stats['unavailable-or-ocr']+=1;continue
  fn=r.get('bundle') or r['id']+'.json.gz'
  if fn not in cache:
   o=json.loads(gzip.decompress((p/fn).read_bytes()));cache[fn]={x['id']:x for x in o.get('documents',[o])}
  d=cache[fn][r['id']]
  if d['sourceSha']!=r['sha256']:raise ValueError('source hash mismatch')
  try: parsed,reason=parse_candidate(r['title'],d['pages'][0]['text'])
  except ValueError:parsed,reason=None,'date-invalid'
  if not parsed:stats[reason]+=1;continue
  committee,date,rows=parsed
  out.append({'committee':committee,'date':date,'source':r['url'],'page':d['pages'][0]['number'],'sourceSha':r['sha256'],'meetingId':r['id'],'members':rows,'basis':'auto-candidate','autoResolve':False})
  stats['parsed']+=1;stats['mentions']+=len(rows)
 return out,dict(stats)
def main():
 out=profile_snapshots();cand,stats=archival_candidates()
 for code,items in sorted(out.items()):
  items.sort(key=lambda x:(x['date'] or '',x['committee']))
  data={'version':1,'council':code,'snapshots':items,'candidates':cand if code=='32202' else [],'scan':stats if code=='32202' else {}}
  write(ROOT/code/'committee-history.json',data)
  print(code,len(items),sum(len(x['members']) for x in items),len(data['candidates']),data['scan'])
if __name__=='__main__':main()
