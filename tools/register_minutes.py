"""Batch register approved council minutes. See REGISTER.md. Linux publisher."""
import argparse, contextlib, functools, hashlib, http.server, io, json, os, re, shutil
import subprocess, sys, tempfile, threading, time, urllib.parse, urllib.request, zipfile
from pathlib import Path
import fitz
from lxml import html
from playwright.sync_api import sync_playwright
from source_audit import inspect_pdf, compare
from repair_tables import repair
from build_table_layout import collect, pack, grid
from detectfree import positions
from source_borders import appearance
from htmlcells import parse
from audit_tables import root, meet

def sha(raw):return hashlib.sha256(raw).hexdigest()
def require(ok,msg):
 if not ok:raise ValueError(msg)
def encode(obj):return json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode()
def compact(text):return re.sub(r'\s','',text)
def page(n,text):return {'number':n,'text':text,'status':'text'}

def pdf(raw,first,last):
 with fitz.open(stream=raw,filetype='pdf') as doc:
  last=last or len(doc)
  require(1<=first<=last<=len(doc),'page range')
  pages=[]
  for n in range(first,last+1):
   p=doc[n-1]
   text=p.get_text()
   require(text.strip() or not(p.get_images() or p.get_cdrawings()),f'OCR required page {n}')
   pages.append(page(n,text))
  tables=collect(doc,first,last,True)
  audit=inspect_pdf(doc,tables)
  require(not any(first<=n<=last for n,_ in audit['raster']),'unverified raster grid')
  for n,rect in audit.get('open',[]):
   if first<=n<=last:
    item=pack(doc[n-1],[rect]);require(item,'open region')
    item['k']='continuation';tables.append(item)
  for n,kind,rect,heading,count in audit['candidates']:
   if not first<=n<=last:continue
   require(kind=='aligned',f'unmatched grid page {n}')
   if any(num==n and fitz.Rect(b).intersects(fitz.Rect(rect)) for num,b in audit.get('open',[])):continue
   p=doc[n-1];x=pack(p,[rect])
   require(x and x.get('s') and positions(p,rect,x),'uncertain column positions')
   text=''.join(run[4] for run in x['s'])
   if not re.search(r'[·…･・.]{3,}|[○●。！？、]',text):
    x['k']='aligned';tables.append(x)
  for i,x in enumerate(tables):
   p=doc[x['p']-1]
   if x.get('img'):
    boxes=grid(p)+[[b] for n,b in audit.get('open',[]) if n==x['p']]
    result=compare(p,boxes,x)
    require(result.get('equal') and result['ink'] and not result['residual'],'image layer mismatch')
    if result['edge'] or result['overlap']:
     tables[i]={**x,**repair(p,result),'original':x}
   else:
    text=compact(pages[x['p']-first]['text'])
    require(all(compact(z[4]) in text for z in x['s']),'glyph/source mismatch')
  return pages,sorted(tables,key=lambda x:x['p'])

def web(raw):
 if raw.lstrip().startswith(b'{'):
  data=json.loads(raw)['tenant_minutes']
  bodies=[(int(x['page_no']),x.get('body') or '') for x in data]
 else:
  doc=html.fromstring(raw.decode('utf-8-sig'))
  section=doc.xpath('//main|//article[not(ancestor::main)]')
  require(len(section)==1,'one minutes article required')
  bodies=[(1,html.tostring(section[0],encoding='unicode'))]
 parts={};tables=[]
 for n,body in bodies:
  node=html.fragment_fromstring(body,create_parent=True)
  for el in node.xpath('.//script|.//style|.//nav|.//noscript|.//form|.//*[@hidden]'):el.drop_tree()
  require(not node.xpath('.//table//table|.//img|.//iframe'),'embedded content needs review')
  for el in node.xpath('.//br|.//p|.//div|.//tr'):el.tail='\n'+(el.tail or '')
  for el in node.xpath('.//td|.//th'):el.tail='\t'+(el.tail or '')
  for tab in node.xpath('.//table'):
   fragment=html.tostring(tab,encoding='unicode',with_tail=False)
   rows,=parse(fragment)
   require(compact(tab.text_content())==compact(''.join(z[0] for row in rows for z in row)),'table mismatch')
   tables.append(dict(p=n,k='web',rows=rows,body=compact(tab.text_content()),sourceStyle=appearance(tab)))
  parts.setdefault(n,[]).append(node.text_content())
 return [page(n,'\n'.join(v)) for n,v in parts.items()],tables

def word(raw):
 from docx import Document
 from docx.table import Table
 from docx.text.paragraph import Paragraph
 doc=Document(io.BytesIO(raw));blocks=[];tables=[]
 require(not doc.element.xpath('.//w:del|.//w:ins|.//w:drawing|.//w:txbxContent|.//w:altChunk|.//w:sdt|.//w:tbl//w:tbl'),'complex Word document needs review')
 for block in doc.iter_inner_content():
  if isinstance(block,Paragraph):blocks.append(block.text);continue
  require(isinstance(block,Table),'unsupported Word block')
  matrix=[list(row.cells) for row in block.rows]
  require(len(set(map(len,matrix)))==1 and all(not row.grid_cols_before and not row.grid_cols_after for row in block.rows),'irregular Word grid')
  rows=[];seen=set()
  for i,line in enumerate(matrix):
   cells=[]
   for j,cell in enumerate(line):
    key=cell._tc
    if key in seen:continue
    seen.add(key)
    rs=1;cs=1
    while i+rs<len(matrix) and matrix[i+rs][j]._tc is key:rs+=1
    while j+cs<len(line) and line[j+cs]._tc is key:cs+=1
    require(all(matrix[y][x]._tc is key for y in range(i,i+rs) for x in range(j,j+cs)),'Word cell overlap')
    cells.append([cell.text,rs,cs])
   rows.append(cells)
  text='\n'.join('\t'.join(c[0] for c in row) for row in rows)
  blocks.append(text)
  borders=block._tbl.xpath('./w:tblPr/w:tblBorders/*')
  invisible=borders and all(z.get('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}val') in ('nil','none') for z in borders)
  tables.append(dict(p=1,k='word',rows=rows,body=compact(text),sourceStyle=[0 if invisible else 1,0,5,'n'*len(seen)]))
 text='\n'.join(blocks)
 require(compact(text)==compact(''.join(x.text or '' for x in doc.element.body.xpath('.//w:t'))),'Word text mismatch')
 return [page(1,text)],tables

def extract(raw,first=1,last=None):
 if b'%PDF' in raw[:1024]:
  pages,tables=pdf(raw,first,last);fmt='pdf'
 else:
  require(first==1 and last is None,'only PDF accepts page ranges')
  if raw.startswith(b'PK'):
   with zipfile.ZipFile(io.BytesIO(raw)) as z:
    require(sum(f.file_size for f in z.infolist())<128*1024**2,'Word too large')
   pages,tables=word(raw);fmt='docx'
  elif raw.startswith(b'\xd0\xcf'):
   import olefile,struct
   with olefile.OleFileIO(io.BytesIO(raw)) as ole:
    body=ole.openstream('WordDocument').read()
    length=struct.unpack_from('<I',body,76)[0]
    start,count=struct.unpack_from('<II',body,418)
    table='1Table' if body[11]&2 else '0Table'
    clx=ole.openstream(table).read()[start:start+count]
    while clx[0]==1:clx=clx[3+int.from_bytes(clx[1:3],'little'):]
    require(clx[0]==2 and (len(clx)-9)%12==0,'invalid DOC piece table')
    pieces=(len(clx)-9)//12
    cp=struct.unpack_from('<'+'I'*(pieces+1),clx,5)
    parts=[]
    for i in range(pieces):
     if cp[i]>=length:break
     offset=struct.unpack_from('<I',clx,9+4*pieces+8*i+2)[0]
     n=min(length,cp[i+1])-cp[i]
     require(n>0,'DOC piece order')
     if offset&0x40000000:
      offset=(offset&0x3fffffff)//2
      parts.append(body[offset:offset+n].decode('ascii'))
     else:parts.append(body[offset:offset+2*n].decode('utf-16le'))
    text=''.join(parts)
    require(len(text.encode('utf-16le'))==2*length and '\x07' not in text and '議会' in text,'complex DOC needs DOCX conversion')
    pages,tables,fmt=[page(1,text.replace('\r','\n').replace('\x0b','\n').replace('\x0c','\n'))],[],'doc'
  else:pages,tables=web(raw);fmt='html'
 text='\n'.join(p['text'] for p in pages)
 require(all(not re.search(r'[\x00-\x08\x0e-\x1f\ufffd]',p['text']) for p in pages),'unsupported characters')
 require(len(compact(text))>=60 and re.search('議会|議長|委員長|開議|開会',text),'not minutes')
 require(not re.search(r'[\w.+-]+@[\w.-]+\.[a-zA-Z]+|0[789]0[-ー]\d{4}[-ー]\d{4}|(?:[A-Z]:\\\\|192\.168\.)',text),'text or redaction needs review')
 return dict(format=fmt,pages=pages,tables=tables,source=sha(raw))

class Local(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass

def verify(stage,changes,cache):
 with http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Local,directory=str(stage))) as server, sync_playwright() as pw:
  threading.Thread(target=server.serve_forever,daemon=True).start()
  try:
   base='http://127.0.0.1:%d/'%server.server_port
   browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'))
   tab=browser.new_page()
   tab.route('**/*',lambda route:route.continue_() if route.request.url.startswith(base) else route.abort())
   if (stage/'index.html').is_file():
    tab.goto(base)
    for code in set(x['code'] for x in changes):
     tab.wait_for_selector('nav[aria-label="追加公開の会議録"] a[href$="code='+code+'"]',timeout=8000)
   tab.goto(base+'registered/')
   tab.wait_for_selector('#list article')
   tab.evaluate("async()=>{window.audit=(await import('/tools/audit_tables.mjs')).audit}")
   for css in ['transcript-views','table-layout']:tab.add_style_tag(path=str(stage/'assets'/(css+'.css')))
   for x in changes:
    raw=(stage/'registered'/(x['payload']+'.json')).read_bytes()
    require(sha(raw)==x['payload'],'payload mismatch')
    tables=json.loads(raw)['tables']
    for i in range(0,len(tables),16):
     batch=[[x['id'],j,t] for j,t in enumerate(tables[i:i+16],i)]
     for scale in (1.6,2.56):
      issues=tab.evaluate('args=>window.audit(...args)',[batch,scale])
      require(not issues,'layout conflict '+str(issues[:3]))
   for x in changes:
    query='?code='+x['code']+'&year='+str(x['year'])
    tab.goto(base+'registered/'+query)
    tab.wait_for_selector('a[href$="'+x['id']+'"]')
    tab.goto(base+'registered/'+query+'&id='+x['id'])
    tab.wait_for_selector('.hdi-reader-transcript',timeout=15000)
    result=json.loads(tab.locator('.hdi-reader[data-speaker-audit]').get_attribute('data-speaker-audit'))
    print('speaker-check',x['code'],x['id'],result['speeches'],result['named'],'review',result['issues'],'ambiguous',result['ambiguous'],flush=True)
    from verify_speeches import compare,decode
    source=(cache/x['sha256']).read_bytes()
    require(sha(source)==x['sha256'],'source changed before comparison')
    pages=decode(source,x['code'])
    payload=json.loads((stage/'registered'/(x['payload']+'.json')).read_bytes())
    if payload['format']=='pdf':pages=pages[x['first']-1:x['last']]
    parts=tab.evaluate(r"""async ([doc,council])=>{
     const {splitSpeeches}=await import('/assets/demo-speakers.mjs');
     const pdf=doc.format==='pdf';
     const text=pdf?(await import('/assets/pdf-page-normalizer.mjs')).normalizePdfPages(doc.pages).text:doc.pages.map(p=>p.text).join('\n\n');
     return globalThis.HDISeatIdentity.resolve(splitSpeeches(text,{pdf,council}).blocks,{council}).map(b=>
      [b.type,text.slice(b.start,b.headerEnd),text.slice(b.headerEnd,b.end),b.role||'',b.name||'',b.personName||'',b.seatNumber||0,b.identityStatus||'']);
    }""",[payload,x['code']])
    reviewed=list(compare(pages,parts))
    require(sum(v[1]=='speech' for v in reviewed)==result['speeches'],'speaker count mismatch')
    flags=[(v[0],v[-1]) for v in reviewed if v[-1]]
    print('original-check',x['id'],len(flags),flags[:20],flush=True)
    require(not any(set(f.split('|'))&{'role','seat','name','label','text','join','embedded'} for _,f in flags),'source differences require review')
    if x['tables']:
     tab.wait_for_selector('.mt-panel select')
     require(tab.locator('.mt-panel option').count()==x['tables'],'table index')
    for w,mode in [(1280,'標準'),(375,'LINE風')]:
     tab.set_viewport_size({'width':w,'height':800})
     tab.get_by_role('button',name=mode,exact=True).first.click()
     require(tab.locator('.hdi-reader-transcript').inner_text().strip(),'empty reader')
    tab.get_by_role('button',name='原文抽出',exact=True).first.click()
    require(len(tab.locator('.hdi-reader-raw-body').text_content().strip())>=60,'empty raw text')
   browser.close()
  finally:server.shutdown()

def identity(row,text):
 # Reconstruct the input from checked fields. Never accept an exemption from a manifest.
 evidence={k:row[k] for k in ('name','code','title','url')}
 evidence.update(pref=row.get('pref'),sha=row['sha256'],text=text)
 result=subprocess.run(['node',str(root/'tools/council-check.mjs')],input=json.dumps(evidence,ensure_ascii=False)+'\n',text=True,encoding='utf8',capture_output=True,check=True,timeout=45)
 decision=json.loads(result.stdout)
 require(decision['status']=='pass','議会照合 '+decision['status']+' '+decision['reason'])
 print('council-check',row['code'],decision['reason'],flush=True)

def build(records,cache,stage):
 folder=stage/'registered'
 catalog=json.loads((folder/'catalog.json').read_text())
 changes=[];seen=set()
 for row in records:
  code=row['code'];year=row['year'];h=row['sha256'];url=row['url']
  require(re.fullmatch('[0-9]{5}',code) and type(year)is int and 1800<=year<=2200,'invalid council/year')
  require(re.fullmatch('[0-9a-f]{64}',h),'invalid SHA')
  link=urllib.parse.urlsplit(url)
  require(link.scheme=='https' and not link.username and not link.password and link.port in (None,443) and
          re.fullmatch(r'(?:[a-z0-9-]+\.)+[a-z]{2,}',link.hostname or '') and not link.hostname.endswith(('.local','.internal','.lan')) and not re.search(r'[\\\s]',url),'non-public source URL')
  require(row.get('approved') is True and row.get('redactionChecked') is True,'missing release approval')
  for field in ('name','title'):
   require(1<=len(row[field].strip())<=250 and not re.search(r'[<>\x00-\x1f]|https?://|192\.168\.',row[field]),'invalid metadata')
  first=row.get('first',1);last=row.get('last')
  require(type(first)is int and first>=1 and (last is None or type(last)is int and last>=first),'bad range')
  require(h not in meet.values(),'already in legacy archive')
  path=cache/h
  if not path.exists() and 'file' in row:
   source=(cache/row['file']).resolve()
   require(source.is_relative_to(cache.resolve()) and source.is_file(),'source outside inbox')
   incoming=source.read_bytes()
   require(sha(incoming)==h,'input file hash mismatch')
   # The private verified copy can be reused by the full archive auditor.
   with tempfile.NamedTemporaryFile(dir=cache,delete=False) as tmp:
    tmp.write(incoming)
   os.replace(tmp.name,path)
  require(path.is_file() and not path.is_symlink(),'missing verified source file '+h)
  raw=path.read_bytes();require(sha(raw)==h,'source hash mismatch')
  key=sha((code+'|'+h+'|'+str(first)+'|'+str(last)).encode())[:24]
  require(key not in seen,'duplicate request');seen.add(key)
  if any(x['id']==key for x in catalog):
   old=next(x for x in catalog if x['id']==key)
   require(all(old[k]==row[k] for k in ['name','title','year','url','sha256']),'metadata conflict')
   require(sha((folder/(old['payload']+'.json')).read_bytes())==old['payload'],'damaged prior record')
   continue
  # An amendment must identify the exact approved revision. Never replace by title alone.
  if row.get('replaces'):
   prior=next((x for x in catalog if x['id']==row['replaces'] and x['code']==code),None)
   require(prior and prior['name']==row['name'] and prior['year']==year and prior['title']==row['title'] and prior['payload']==row.get('previousPayload'),'revision conflict')
   require(sha((folder/(prior['payload']+'.json')).read_bytes())==prior['payload'],'old payload mismatch')
   require(not any(x['id']==prior['id'] for x in changes),'multiple revisions in one batch')
   catalog.remove(prior)
  for old in catalog:
   if old['code']==code:
    require(old['name']==row['name'],'council name conflict')
    require((old['year'],old['title'])!=(year,row['title']),'possible revised meeting')
   if old['sha256']==h:
    require(old['code']==code and (old['last']<first or (last and last<old['first'])),'duplicate source range')
  data=extract(raw,first,last)
  review=subprocess.run(['node',str(Path(__file__).with_name('inspect-date.mjs'))],input=json.dumps(dict(year=year,title=row['title'],date=row.get('date')or '',text=''.join(p['text']for p in data['pages'])[:2000]))+'\n',text=True,capture_output=True,check=True)
  report=json.loads(review.stdout)
  require(not report['errors'],'開催日要確認 '+str(report['errors']))
  if report['issues']:print('開催日注記',key,report['issues'])
  identity(row,'\n'.join(p['text']for p in data['pages']))
  fingerprint=sha(compact(''.join(p['text']for p in data['pages'])).encode())
  require(not any(x['textHash']==fingerprint for x in catalog),'duplicate text')
  payload=encode(data);tag=sha(payload)
  require(len(payload)<95*1024**2,'oversized publication')
  (folder/(tag+'.json')).write_bytes(payload)
  meta={k:row[k] for k in ('code','year','title','name','url','sha256')}
  meta.update(id=key,payload=tag,first=first,last=data['pages'][-1]['number'],textHash=fingerprint,tables=len(data['tables']))
  if row.get('replaces'):meta['previousId']=row['replaces']
  for field in ['kind','committeeId','committeeName']:
   if field in row:
    require(isinstance(row[field],str) and re.fullmatch(r'[一-龥ぁ-んァ-ヶ０-９々ー0-9a-zA-Z_ ・（）-]{1,80}',row[field]),'invalid committee metadata')
    meta[field]=row[field]
  changes.append(meta);catalog.append(meta)
  print('checked',code,year,key,len(data['pages']),len(data['tables']),flush=True)
 if changes:
  catalog.sort(key=lambda m:(m['code'],-m['year'],m['title']))
  (folder/'catalog.json').write_bytes(encode(catalog)+b'\n')
  for code in sorted({r['code'] for r in changes}):
   cmd=['node',str(root/'tools/build-meeting-index.mjs'),code,'--registered',str(stage)]
   subprocess.run(cmd,check=True)
   subprocess.run(cmd+['--check'],check=True)
  verify(stage,changes,cache)
 return changes

def git(where,*args):
 return subprocess.run(['git',*args],cwd=where,stdout=subprocess.PIPE,text=True,check=True).stdout.strip()

def publish(stage,changes,remote,base):
 files=['registered/catalog.json']+['registered/'+c+'-meeting-index.gz' for c in sorted({r['code'] for r in changes})]+['registered/'+x['payload']+'.json' for x in changes]
 git(stage,'add','--',*files)
 require(set(git(stage,'diff','--cached','--name-only').splitlines())==set(files),'unexpected changes')
 git(stage,'-c','user.name=Council minutes publisher','-c','user.email=publisher@users.noreply.github.com','commit','-m','Publish verified minutes (%d)'%len(changes))
 require(git(stage,'rev-parse','HEAD^')==base,'stale branch')
 require(not (root/'STOP').exists() and not (root/'registered/STOP').exists(),'STOP')
 git(stage,'push',remote,'HEAD:refs/heads/main')
 print('published',git(stage,'rev-parse','HEAD'),flush=True)
 return files

def delivery(stage,files):
 pending=set(files)
 for attempt in range(30):
  time.sleep(6)
  for name in list(pending):
   if 'registered/catalog.json' in pending and name!='registered/catalog.json':continue
   try:
    with urllib.request.urlopen('https://hanedanews-netizen.github.io/gijiroku/'+name+'?check='+str(time.time_ns()),timeout=25)as resp:
     if resp.read()==(stage/name).read_bytes():pending.remove(name)
   except OSError:pass
  if not pending:return
 raise RuntimeError('commit pushed; delivery unconfirmed '+str(len(pending)))

def main():
 parser=argparse.ArgumentParser()
 parser.add_argument('manifest',type=Path);parser.add_argument('cache',type=Path)
 parser.add_argument('--publish',action='store_true')
 parser.add_argument('--export',type=Path)
 args=parser.parse_args()
 require(not args.publish or not (root/'DISTRIBUTION').exists(),'distribution is offline')
 if args.export:
  require(not args.publish and not args.export.exists() and not args.export.resolve().is_relative_to(root),'choose a new external folder')
 require(__debug__ and os.name=='posix','use Linux, with assertions enabled')
 import fcntl
 require(not (root/'STOP').exists() and not (root/'registered/STOP').exists(),'STOP')
 require(not args.cache.resolve().is_relative_to(root) and not args.manifest.resolve().is_relative_to(root),'keep originals and approvals private')
 records=json.loads(args.manifest.read_text())
 require(isinstance(records,list) and records,'empty registration')
 with (root/'tools/register_minutes.py').open() as lock,tempfile.TemporaryDirectory() as tmp:
  fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
  stage=Path(tmp)/'site'
  if args.publish:
   remote=git(root,'remote','get-url','origin')
   require(remote.removesuffix('.git') in ('https://github.com/hanedanews-netizen/gijiroku','git@github.com:hanedanews-netizen/gijiroku'),'wrong origin')
   require(git(root,'branch','--show-current')=='main','main checkout required')
   base=git(root,'rev-parse','HEAD')
   require(git(root,'ls-remote',remote,'refs/heads/main').split()[0]==base,'update checkout first')
   require(not git(root,'status','--porcelain','--untracked-files=no'),'modified checkout')
   git(root,'clone','--quiet','--no-hardlinks','--branch','main',str(root),str(stage))
   require(git(stage,'rev-parse','HEAD')==base,'wrong branch')
  else:
   for name in ('assets','registered'):shutil.copytree(root/name,stage/name)
   shutil.copy(root/'index.html',stage/'index.html')
   if (root/'DISTRIBUTION').exists():
    for name in ('update-demo','years'):shutil.copytree(root/name,stage/name)
    shutil.copy(root/'LICENSE',stage/'LICENSE')
   (stage/'tools').mkdir();shutil.copy(root/'tools/audit_tables.mjs',stage/'tools')
  changes=build(records,args.cache,stage)
  if args.export:
   require((root/'DISTRIBUTION').exists() and not (root/'STOP').exists() and not (root/'registered/STOP').exists(),'distribution only or STOP')
   shutil.copytree(stage,args.export,ignore=shutil.ignore_patterns('tools'))
  if changes and args.publish:
   files=publish(stage,changes,remote,base)
   delivery(stage,files)
   # Only fast-forward the dedicated publisher's unmodified main branch.
   if git(root,'rev-parse','HEAD')==base and not git(root,'status','--porcelain','--untracked-files=no'):
    git(root,'fetch','--quiet',str(stage),'HEAD')
    git(root,'merge','--ff-only','--quiet',git(stage,'rev-parse','HEAD'))
  print('delivery verified' if args.publish and changes else 'no push',len(changes))
if __name__=='__main__':main()
