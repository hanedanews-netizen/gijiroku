"""Build evidence-only seat histories from published minutes; never extend observed dates.
The SQLite store is local; only compact public summaries are exported. Reviewed identities/intervals
are separate from automatic name observations, and can be supplied as a verified JSON registry.
"""
import argparse,collections,datetime,gzip,hashlib,json,re,sqlite3,unicodedata
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
N=lambda s:unicodedata.normalize('NFKC',str(s or ''))
NAME=re.compile(r'^[\u3005\u3006\u30a0-\u30ff\u3040-\u309f\u3400-\u9fff]{2,16}$')
MARK=re.compile(r'^\s*[○〇◯●◆◎]\s*(\d{1,3})\s*番(?:議員|委員)?(?:\s*[（(]([^()\r\n]{1,32})[）)]|[ \t]+([\u3005\u3006\u3040-\u30ff\u3400-\u9fff ]{2,32}?)(?:議員|委員|君|さん|氏)(?=[ \t:：。]|$))',re.M)
def name(s):
 s=re.sub(r'\s+','',N(s));s=re.sub(r'(?:議員|委員|君|さん|氏)+$','',s)
 return s if NAME.fullmatch(s) and not re.search(r'(議長|委員長|委員|議員|欠席|欠員|匿名|不明|事務局|議会|全員)$',s) else ''
def date(y,m,d):
 try:return datetime.date(int(y),int(m),int(d)).isoformat()
 except ValueError:return None
def title_date(r):
 t=N(r['title']);h=re.findall(r'(\d{1,2})月\s*(\d{1,2})日',t)
 return date(r['year'],*h[0]) if len(h)==1 and not re.search(r'[～〜~]|\d日\s*[-–―]\s*\d{1,2}日',t) else None
def page_date(text,y):
 # Only a dated meeting header near the start of the page, not a speech mentioning a date.
 t=N(text[:800])
 if '目次' in t or '………' in t:return None
 for m in re.finditer(r'^\s*(?:令和\s*(\d+)\s*年\s*|('+str(y)+r')\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*\([月火水木金土日](?:曜日)?\)[ \t]*(?:午[前後][^\n]{0,30})?\s*(?:開[会議])?\s*$',t,re.M):
  if m[1] and int(m[1])+2018!=y:continue
  if re.search(r'議事日程|開[会議]|出席議員',t[max(0,m.start()-100):m.end()+220]):return date(y,m[3],m[4])
 # Osaki's day header has no weekday, but contains the explicit meeting number and opening time.
 m=re.search(r'^\s*令和\s*(\d+)\s*年\s*(\d{1,2})月\s*(\d{1,2})日\s*\n\s*午[前後][^\n]{0,30}開[会議]',t,re.M)
 if m and int(m[1])+2018==y and re.search(r'会議録\s*\(第\d+号\)|議事日程',t[:m.end()+100]):return date(y,m[2],m[3])
 return None
def kind(t):
 return 'committee' if re.search('委員会|協議会|審査会',t) else 'plenary' if re.search('定例会|臨時会|本会議',t) else 'unknown'
def records():
 for f in sorted(ROOT.glob('*/archive/index.json')):
  code=f.parent.parent.name;cache={}
  for r in json.loads(f.read_text())['records']:
   if not r.get('available') or r.get('ocrPages') or r.get('missingPages'):continue
   fn=r.get('bundle') or r['id']+'.json.gz'
   if fn not in cache:
    obj=json.loads(gzip.decompress((f.parent/fn).read_bytes()))
    cache[fn]={x['id']:x for x in obj['documents']} if 'documents' in obj else {obj['id']:obj}
   obj=cache[fn][r['id']]
   if obj['sourceSha']!=r['sha256']:raise ValueError('source hash mismatch')
   yield code,r,obj['pages']
 d=json.loads((ROOT/'47350/data.js').read_text().strip().removeprefix('window.COUNCIL_DATA=').rstrip(';'))
 days={x['id']:x for x in d['days']}
 for y in (2023,2024,2025):
  for o in json.loads(gzip.decompress(b''.join(p.read_bytes() for p in sorted((ROOT/'47350/data').glob(f'{y}-*.part'))))):
   day=days[o['id']];doc=o['document'];r={'id':o['id'],'year':y,'title':day['title'],'url':day.get('word') or day['source'],'sha256':doc['sha256'],'exact':day['date'],'south':True}
   pages=[{'text':b['raw'],'number':None,'block':b['id'],'role':b.get('role'),'speaker':b.get('speaker')} for b in doc['blocks'] if b['type']=='speech']
   yield '47350',r,pages
SCHEMA='''
PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS person(person_id TEXT PRIMARY KEY,council TEXT NOT NULL,canonical_name TEXT NOT NULL,identity_source TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS assignment(assignment_id TEXT PRIMARY KEY,council TEXT NOT NULL,scope TEXT NOT NULL,seat INTEGER NOT NULL CHECK(seat>0),person_id TEXT REFERENCES person(person_id),status TEXT NOT NULL CHECK(status IN ('verified','vacant')),valid_from TEXT NOT NULL,valid_to TEXT,source TEXT NOT NULL,CHECK(valid_to IS NULL OR valid_to>valid_from),CHECK((status='vacant' AND person_id IS NULL) OR (status='verified' AND person_id IS NOT NULL)));
CREATE TRIGGER IF NOT EXISTS no_overlap BEFORE INSERT ON assignment BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM assignment a WHERE a.council=NEW.council AND a.scope=NEW.scope AND (a.seat=NEW.seat OR (NEW.person_id IS NOT NULL AND a.person_id=NEW.person_id)) AND a.valid_from<coalesce(NEW.valid_to,'9999-12-31') AND NEW.valid_from<coalesce(a.valid_to,'9999-12-31')) THEN RAISE(ABORT,'overlapping assignment') END;
 SELECT CASE WHEN NEW.person_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM person p WHERE p.person_id=NEW.person_id AND p.council=NEW.council) THEN RAISE(ABORT,'person belongs to another council') END;
END;
CREATE TRIGGER IF NOT EXISTS no_assignment_update BEFORE UPDATE ON assignment BEGIN SELECT RAISE(ABORT,'replace via reviewed registry; preserve evidence'); END;
CREATE TABLE IF NOT EXISTS observation(council TEXT NOT NULL,meeting_id TEXT NOT NULL,year INTEGER NOT NULL,meeting_date TEXT,scope TEXT NOT NULL,seat INTEGER NOT NULL,printed_name TEXT NOT NULL,source TEXT NOT NULL,source_sha TEXT NOT NULL,page INTEGER,block_id TEXT,title TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS seat_event(council TEXT NOT NULL,meeting_id TEXT NOT NULL,event_date TEXT NOT NULL,detail TEXT NOT NULL,source TEXT NOT NULL,source_sha TEXT NOT NULL,page INTEGER,boundary TEXT NOT NULL,PRIMARY KEY(council,meeting_id,page));
CREATE INDEX IF NOT EXISTS observation_lookup ON observation(council,scope,seat,meeting_date);
CREATE TABLE IF NOT EXISTS committee_snapshot(snapshot_id TEXT PRIMARY KEY,council TEXT NOT NULL,committee TEXT NOT NULL,observed_date TEXT,date_label TEXT NOT NULL,source TEXT NOT NULL,basis TEXT NOT NULL,auto_resolve INTEGER NOT NULL CHECK(auto_resolve IN(0,1)));
CREATE TABLE IF NOT EXISTS committee_snapshot_member(snapshot_id TEXT NOT NULL REFERENCES committee_snapshot(snapshot_id),name TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('委員長','副委員長','委員')),PRIMARY KEY(snapshot_id,name,role));
CREATE TABLE IF NOT EXISTS committee_role_candidate(council TEXT NOT NULL,meeting_id TEXT NOT NULL,committee TEXT NOT NULL,meeting_date TEXT NOT NULL,printed_name TEXT NOT NULL,role TEXT NOT NULL,source TEXT NOT NULL,source_sha TEXT NOT NULL,page INTEGER,PRIMARY KEY(council,meeting_id,printed_name,role));
CREATE INDEX IF NOT EXISTS committee_history_lookup ON committee_snapshot(council,committee,observed_date);

'''
def load_registry(code,db):
 p=ROOT/code/'assignments.json'
 if not p.exists():p.write_text(json.dumps({'version':1,'council':code,'assignments':[]},ensure_ascii=False)+'\n')
 registry=json.loads(p.read_text());assert registry['council']==code and registry['version']==1
 for event in registry.get('events',[]):
  assert event['status']=='verified-event' and event['boundary']=='within-meeting' and event['date']==datetime.date.fromisoformat(event['date']).isoformat()
  db.execute('INSERT INTO seat_event VALUES(?,?,?,?,?,?,?,?)',(code,event['meetingId'],event['date'],event['detail'],event['source'],event['sourceSha'],event['page'],event['boundary']))
 for i,a in enumerate(registry['assignments']):
  assert a['council']==code and a['validFrom']==datetime.date.fromisoformat(a['validFrom']).isoformat()
  assert a.get('validTo'), 'Use a bounded verified observation or confirmed interval; do not extend to unknown dates'
  assert a['validTo']==datetime.date.fromisoformat(a['validTo']).isoformat()
  assert a['source'].startswith('https://') and a['scope']=='plenary'
  if a['status']=='verified':
   db.execute('INSERT OR IGNORE INTO person VALUES(?,?,?,?)',(a['personId'],code,a['name'],a['source']))
   assert db.execute('SELECT council,canonical_name FROM person WHERE person_id=?',(a['personId'],)).fetchone()==(code,a['name'])
  db.execute('INSERT INTO assignment VALUES(?,?,?,?,?,?,?,?,?)',(a.get('id',code+'-'+str(i)),code,a['scope'],a['seat'],a.get('personId'),a['status'],a['validFrom'],a.get('validTo'),a['source']))
def load_committee_history(code,db):
 p=ROOT/code/'committee-history.json'
 if not p.exists():return
 d=json.loads(p.read_text());assert d['version']==1 and d['council']==code
 for s in d['snapshots']:
  assert s['source'].startswith('https://') and (not s['autoResolve'] or s['date'])
  if s['date']:assert datetime.date.fromisoformat(s['date']).isoformat()==s['date']
  key=hashlib.sha256(json.dumps([code,s['committee'],s['date'],s['source'],s['basis']],ensure_ascii=False).encode()).hexdigest()
  db.execute('INSERT INTO committee_snapshot VALUES(?,?,?,?,?,?,?,?)',(key,code,s['committee'],s['date'],s['dateLabel'],s['source'],s['basis'],int(s['autoResolve'])))
  db.executemany('INSERT INTO committee_snapshot_member VALUES(?,?,?)',[(key,m['name'],m['role']) for m in s['members']])
 for s in d['candidates']:
  assert s['basis']=='auto-candidate' and not s['autoResolve'] and s['source'].startswith('https://')
  db.executemany('INSERT INTO committee_role_candidate VALUES(?,?,?,?,?,?,?,?,?)',[(code,s['meetingId'],s['committee'],s['date'],m['name'],m['role'],s['source'],s['sourceSha'],s['page']) for m in s['members']])
def main():
 ap=argparse.ArgumentParser();ap.add_argument('--db',required=True);a=ap.parse_args();db=sqlite3.connect(a.db);db.executescript(SCHEMA)
 assert not db.execute('SELECT count(*) FROM observation').fetchone()[0], 'Use a new database path (no overwrite)'
 codes=sorted(x.name for x in ROOT.iterdir() if re.fullmatch(r'\d{5}',x.name))
 for code in codes:load_registry(code,db);load_committee_history(code,db)
 by=collections.defaultdict(list); candidates=collections.defaultdict(dict); stats=collections.Counter()
 for code,r,pages in records():
  scope=kind(r['title']);exact=r.get('exact') or title_date(r);dt=exact;stats[(code,'records')]+=1
  for p in pages:
   if not exact:
    # Do not carry a guessed date over an unrecognized day boundary. Only page with a date heading has exact date.
    header=page_date(p['text'],r['year'])
    if header:dt=header
    elif re.search(r'議事日程\s*\(第\s*\d+号\)|会議録\s*\(第\s*\d+号\)',N(p['text'][:300])):dt=None
   matches=[]
   # A mention may not be a decision. Record only a review candidate and keep the source.
   if re.search(r'議席(?:の)?(?:指定|変更)|仮議席の指定',N(p['text'])) and re.search(r'[○〇◯●◆◎]\s*(?:臨時)?議長',N(p['text'])):
    candidates[code].setdefault(r['id'],{'date':dt,'year':r['year'],'id':r['id'],'title':r['title'],'url':r['url'],'page':p.get('number'),'block':p.get('block'),'sha256':r['sha256']})
   if r.get('south'):
    m=re.fullmatch(r'(\d{1,3})番(?:議員|委員)?',re.sub(r'\s+','',N(p.get('role'))))
    if m:matches=[(int(m[1]),name(p.get('speaker')))]
   else:
    matches=[(int(m[1]),name(m[2] or m[3])) for m in MARK.finditer(N(p['text']))]
   for seat,n in matches:
    if not n or not 0<seat<1000:continue
    by[code].append((code,r['id'],r['year'],dt,scope,seat,n,r['url'],r['sha256'],p.get('number'),p.get('block'),r['title']))
    stats[(code,'observations')]+=1
   if not exact and re.search(r'^\s*午[前後][^\n]{0,30}(?:散会|閉会)\s*$',N(p['text']),re.M):dt=None
 for code in codes:
  rows=by[code];db.executemany('INSERT INTO observation VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',rows)
  grouped=collections.defaultdict(list)
  for row in rows:grouped[(row[4],row[5],row[6])].append(row)
  summary=[]
  for (scope,seat,n), group in sorted(grouped.items()):
   dated=sorted([r for r in group if r[3]],key=lambda r:r[3]);other=sorted(group,key=lambda r:(r[2],r[1]))
   def ev(r):return {'date':r[3],'year':r[2],'id':r[1],'title':r[11],'url':r[7],'page':r[9],'block':r[10],'sha256':r[8]}
   # Exact dates + a source per date, and one undated example. Not an inferred interval.
   days={}
   for r in dated:days.setdefault(r[3],ev(r))
   summary.append({'scope':scope,'seat':seat,'name':n,'count':len(group),'documents':len({r[1] for r in group}),'years':sorted({r[2] for r in group}),'dates':sorted(days),'first':ev(dated[0] if dated else other[0]),'last':ev(dated[-1] if dated else other[-1]),'undated':sum(r[3] is None for r in group)})
  out={'version':1,'council':code,'records':stats[(code,'records')],'observations':stats[(code,'observations')],'rows':summary,'eventCandidates':list(candidates[code].values())}
  (ROOT/code/'seat-history.json').write_text(json.dumps(out,ensure_ascii=False,separators=(',',':'))+'\n')
  print(code,out['records'],out['observations'],len(summary),sum(bool(x['dates']) for x in summary))
 db.commit();db.close()
if __name__=='__main__':main()
