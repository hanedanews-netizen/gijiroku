#!/usr/bin/env python3
"""Independent layout audit. Requires locally installed Poppler pdftotext.
Usage: python pagination-verify-layout.py private-corpus.json verified-corpus.json
Never publishes; uncertain or conflicted evidence remains unlabelled.
"""
import collections,hashlib,json,pathlib,re,subprocess,sys,unicodedata,xml.etree.ElementTree as ET
def norm(s):return re.sub(r'\s+','',unicodedata.normalize('NFKC',s))
def shape(s):
 s=norm(s);m=list(re.finditer(r'[0-9]{1,5}',s))
 if not m or len(m)>3 or len(s)>28 or re.search('[0-9]{6}',s):return None
 lit=[];end=0
 for t in m:lit.append(s[end:t.start()]);end=t.end()
 lit.append(s[end:])
 if not any(lit):return None
 return tuple(lit),tuple(int(t.group()) for t in m)
def get_layout(pdf):
 # The executable is an independent, locally installed tool, not bundled or uploaded.
 x=subprocess.run(['pdftotext','-bbox-layout','-enc','UTF-8',str(pdf),'-'],capture_output=True,check=True,timeout=180)
 # Some PDFs have malformed document-title metadata in the XHTML head.
 # Do not alter any page text: parse the emitted page fragments independently.
 fragments=re.findall(rb'<page\s[^>]*>.*?</page>',x.stdout,re.S)
 result=[]
 for fragment in fragments:
  p=ET.fromstring(fragment)
  w,h=float(p.attrib['width']),float(p.attrib['height']);lines=[]
  for l in p.findall('.//{*}line'):
   words=l.findall('{*}word')
   if not words:continue
   text=' '.join(''.join(t.itertext()) for t in words)
   b=tuple(float(l.attrib[k])/d for k,d in [('xMin',w),('yMin',h),('xMax',w),('yMax',h)])
   lines.append((norm(text),b))
  result.append(lines)
 return result
def match_outer(lines,raw):
 result=[]
 for i,(t,b) in enumerate(lines):
  if t!=norm(raw):continue
  x0,y0,x1,y1=b;x=(x0+x1)/2;y=(y0+y1)/2
  if x1-x0>.18 or y1-y0>.025 or not(y1<=.075 or y0>=.925):continue
  if any(max(other[1]-y1,y0-other[3])<.010 for j,(_,other) in enumerate(lines) if j!=i):continue
  anchor='left' if x<.39 else 'right' if x>.61 else 'centered'
  result.append((x,y,anchor,'top' if y1<=.075 else 'bottom'))
 return result[0] if len(result)==1 else None
def verify_doc(doc,source):
 actual=hashlib.sha256(source.read_bytes()).hexdigest()
 if actual!=doc['sourceSha']:raise ValueError('source hash mismatch')
 if doc.get('missingPages'):return [],[]
 bypage=get_layout(source)
 if len(bypage)!=len(doc['pages']):raise ValueError('page count mismatch')
 candidates=[]
 for v in doc.get('uncertain',[]):
  if v['style']!='unknown-format':continue # Known ambiguous numbers require separate original review.
  p=v['page'];ln=v['line'];raw=doc['pages'][p-1]['text'].split('\n')[ln-1]
  if raw!=v.get('raw'):continue
  sh,box=shape(raw),match_outer(bypage[p-1],raw)
  if sh and box:candidates.append((p,ln,raw,sh,box))
 groups=collections.defaultdict(list)
 for r in candidates:
  p,ln,raw,(lits,nums),(x,y,anchor,band)=r
  for i,n in enumerate(nums):
   if n>=1:groups[(lits,i,tuple(v for j,v in enumerate(nums) if j!=i),n-p,anchor,band)].append(r)
 accepted={}
 for k,rr in groups.items():
  count=collections.Counter(r[0] for r in rr);run=[]
  def flush():
   if len(run)>=3:
    for r in run:accepted[(r[0],r[1])]=r
   run.clear()
  for r in sorted(rr):
   if count[r[0]]!=1:continue
   if run and (r[0]!=run[-1][0]+1 or abs(r[4][0]-run[0][4][0])>.045 or abs(r[4][1]-run[0][4][1])>.012):flush()
   run.append(r)
  flush()
 labels=[];families=[]
 for r in accepted.values():
  p,ln,raw,(lits,nums),(x,y,anchor,band)=r
  labels.append({'sourceSha':actual,'page':p,'line':ln,'raw':raw,'action':'remove','method':'independent-pdf-layout','scope':anchor+'-outer-margin','sourceXY':[round(x,5),round(y,5)]})
  families.append((lits,anchor))
 return labels,families
def main(src,out):
 src=pathlib.Path(src).resolve();out=pathlib.Path(out).resolve()
 if out.parent!=src.parent:raise ValueError('Keep verified corpus in the same private directory')
 docs=json.loads(src.read_text());families=collections.defaultdict(set);errors=[]
 for i,d in enumerate(docs):
  try:
   d['verifications'],ff=verify_doc(d,(src.parent/d['sourceFile']).resolve());d['partition']='discovery'
   for family in ff:families[family].add(i)
  except Exception as e:d['verifications']=[];d['partition']='discovery';errors.append({'sourceSha':d['sourceSha'],'error':str(e)})
 # Hold back a source file per independent signature. Never reuse it for rule discovery.
 for ids in families.values():
  if len(ids)>=3:
   hold=sorted(ids,key=lambda i:docs[i]['sourceSha'])[-1];docs[hold]['partition']='holdout'
 out.write_text(json.dumps(docs,ensure_ascii=False,separators=(',',':')))
 pathlib.Path(str(out)+'.errors.json').write_text(json.dumps(errors,ensure_ascii=False,indent=2))
 print('sources',len(docs),'verified locations',sum(len(d['verifications']) for d in docs),'errors',len(errors))
 return 2 if errors else 0
if __name__=='__main__':
 if len(sys.argv)!=3:raise SystemExit(__doc__)
 raise SystemExit(main(*sys.argv[1:]))
