"""node tools/audit-speakers.mjs --source | python tools/nakagusuku_history.py PRIVATE_SHA_CACHE"""
import sys,re,collections,json,unicodedata,hashlib,fitz
from pathlib import Path
root=Path(__file__).resolve().parents[1]/'47328'
clean=lambda t:unicodedata.normalize('NFKC',''.join(t.split()))
roles=sorted({'会計管理者'}|{x[2] for x in json.loads((root/'people.json').read_text())['rows'] if x[0]=='o'},key=lambda x:(-len(x),x))
docs={i:bs for line in sys.stdin if line.startswith('["47328"') for _,i,p,bs in [json.loads(line)]}
pdfs={};days={};history=collections.defaultdict(dict)
for r in json.loads((root/'archive/index.json').read_text())['records']:
 if '目次' in r['title']:continue
 i=r['id'];h=r['sha256']
 if h not in pdfs:
  raw=(Path(sys.argv[1])/h).read_bytes()
  if hashlib.sha256(raw).hexdigest()!=h:raise ValueError('原本不一致')
  pdfs[h]=fitz.open(stream=raw,filetype='pdf')
 src=clean(pdfs[h][int(r['url'].split('#page=')[1])-1].get_text())
 mo,da=re.findall(r'(\d+)月(\d+)日',clean(r['title']))[0]
 day='%04d-%02d-%02d'%(r['year'],int(mo),int(da))
 if day in days or f"令和{r['year']-2018}年{int(mo)}月{int(da)}日" not in src:raise ValueError(day)
 days[day]=i
 text=clean(''.join(b[1]+b[2]for b in docs[i])[:5500])
 m=re.search(r'121条.{0,15}?出席者(.{35,340}?)(?:本日|議事日程|令和|開議|日程第|第\d+号|○)',text)
 a=re.split('('+'|'.join(roles)+')',m[1])
 for role,n in zip(a[1::2],a[2::2]):
  if not n:continue
  if role+n not in src.split('121条',1)[1] or not re.fullmatch('[一-龥々ぁ-んァ-ヶ]{2,8}',n):raise ValueError((day,role,n))
  history[n,role][day]=0
 for typ,hdr,body,role,n,*_ in docs[i]:
  if typ=='speech' and role in roles:
   if day not in history[n,role]:raise ValueError((day,n,role))
   history[n,role][day]+=1
records=[dict(name=n,role=r,dates=sorted(v.items()))for (n,r),v in sorted(history.items())]
(root/'history.mjs').write_text('export default '+json.dumps(dict(days=days,records=records),ensure_ascii=False,separators=(',',':'))+';\n')
print(len(pdfs),len(days),len(records),sum(map(len,history.values())),sum(sum(v.values())for v in history.values()))
