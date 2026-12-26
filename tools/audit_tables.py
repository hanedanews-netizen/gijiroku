"""Run python tools/audit_tables.py report.json with Playwright + Chromium installed.
Serve the checkout on loopback only. Exit nonzero for invalid data, failed
rendering or collisions. Report rows: scale, meeting key, zero-based layout
index, source page, error type and optional measurements. PNGs are tested
for decode/size only. Set SCALE for a single-scale diagnostic.
"""
from pathlib import Path as P
import json,gzip,base64,re,collections,hashlib
root=P(__file__).resolve().parents[1]
def index(f):return json.loads((root/'assets'/(f+'.mjs')).read_text().split('=',1)[1].strip().rstrip(';'))
def get(d,h):
 raw=base64.b64decode((root/d/(h+'.txt')).read_bytes())
 assert hashlib.sha256(raw).hexdigest().startswith(h)
 return json.loads(gzip.decompress(raw))
a=index('table-index');b=index('extra-tables');styles=index('source-borders')
def inspect(folder):
 f=folder/'archive/index.json'
 if f.exists():
  cache={}
  for record in json.loads(f.read_text())['records']:
   if not record['available']:continue
   k=record['id']
   name=record.get('bundle',k+'.json.gz')
   if name not in cache:
    payload=json.loads(gzip.decompress((f.parent/name).read_bytes()))
    cache[name]={d['id']:d for d in payload.get('documents',[payload])}
   doc=cache[name][k]
   assert doc['sourceSha']==record['sha256'] and len(doc['pages'])==record['pages']
   assert all(isinstance(p['text'],str) for p in doc['pages'])
   yield k,record['sha256']
 elif (folder/'minutes.json').is_file():
  catalog=json.loads((folder/'minutes.json').read_text())
  assert catalog['code']==folder.name
  for part in catalog['files']:
   assert part['file']==str(part['year'])+'.bin'
   raw=(folder/part['file']).read_bytes()
   assert hashlib.sha256(raw).hexdigest()==part['sha']
   pages=json.loads(gzip.decompress(raw))
   rows=[x for x in catalog['items'] if x['year']==part['year']]
   assert set(pages)=={x['id'] for x in rows}
   for row in rows:
    key=row['id']
    assert row['sha256'][:16]==key and len(pages[key])==row['pages']
    assert all(isinstance(v,str) for v in pages[key])
    yield key,row['sha256']
 elif folder.name=='47350':
  data=json.loads((folder/'data.js').read_text().split('=',1)[1].strip().rstrip(';'))
  for meta in data['payloads'].values():
   raw=b''.join((folder/'data'/name).read_bytes() for name in meta['parts'])
   assert hashlib.sha256(raw).hexdigest()==meta['sha256']
   for d in json.loads(gzip.decompress(raw)):
    assert d['document']['blocks']
    yield d['id'],d['document']['sha256']
 else:
  from html.parser import HTMLParser
  entries=[]
  class Cards(HTMLParser):
   def handle_starttag(self,tag,attrs):
    if tag=='article' and 'data-sha' in dict(attrs):entries.append(dict(attrs))
  Cards().feed((folder/'index.html').read_text())
  for card in entries:
   sha=card['data-sha']
   raw=gzip.decompress(base64.b64decode((root/'text'/(sha+'.txt')).read_bytes()))
   assert hashlib.sha256(raw).hexdigest()==card['data-text']
   yield sha,sha
meet={}
for folder in sorted(root.glob('[0-9]'*5)):
 code=folder.name;records=list(inspect(folder))
 assert records and len(records)==len(set(records))
 for k,sha in records:meet[code+'-'+k]=sha
 print(code,len(records),len(set(records)),sum(code+'-'+k in a or code+'-'+k in b for k,s in records))
print(len(meet),len((set(a)|set(b))-meet.keys()))
def tables():
 for key,(h,n,sha) in a.items():
  assert meet[key]==sha
  yield key,get('layout',h)
 for h in sorted(set(i[0] for i in b.values())):
  for key,items in get('layout2',h).items():
   assert b[key]==[h,meet[key]]
   web=[x for x in items if 'rows'in x]
   if web:
    for x,s in zip(web,styles[meet[key]],strict=True):x['sourceStyle']=s
   yield key,items
def supplements():
 catalog=index('supplement')
 for h in sorted(set(x[0] for x in catalog.values())):
  for k,data in get('layout3',h).items():
   assert catalog[k]==[h,meet[k]]
   yield k,data['fix']+data['add']
if __name__=='__main__':
 import os,sys,threading,http.server,functools
 from playwright.sync_api import sync_playwright
 class Local(http.server.SimpleHTTPRequestHandler):
  def log_message(self,*args):pass
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Local,directory=str(root)))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 scales=[float(os.environ["SCALE"])] if "SCALE" in os.environ else [1.6,2.56]
 assert all(.5<=n<=4 for n in scales)
 counts=collections.Counter();issues=[];batch=[];seen=set()
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox'])
  page=browser.new_page()
  page.goto('http://127.0.0.1:%d/assets/table-layout.css'%server.server_port)
  page.evaluate("""async()=>{document.body.replaceChildren();window.runAudit=(await import('/tools/audit_tables.mjs')).audit}""")
  for css in ['transcript-views','table-layout']:page.add_style_tag(path=str(root/'assets'/(css+'.css')))
  def flush():
   for scale in scales:
    results=page.evaluate('x=>runAudit(...x)',[batch,scale])
    issues.extend([scale,*row] for row in results)
   batch.clear()
   P(sys.argv[1]+'.partial').write_text(json.dumps(issues))
   print(sum(counts.values()),len(issues),flush=True)
  import itertools
  batches=supplements() if '--supplement' in sys.argv else itertools.chain(tables(),supplements())
  for k,items in batches:
   seen.add(k)
   for i,x in enumerate(items):
    counts['image' if x.get('img') else x['k']]+=1
    batch.append([k,i,x])
    if len(batch)>=40:flush()
  flush();browser.close()
 assert seen==(set(index('supplement')) if '--supplement' in sys.argv else set(a)|set(b)|set(index('supplement')))
 print(counts,collections.Counter(e[4] for e in issues))
 P(sys.argv[1]+'.partial').replace(sys.argv[1])
 sys.exit(bool(issues))
