"""Offline municipal source inspection. Input directory contains originals named by SHA-256.
Run python tools/source_audit.py cache reports. Never publish these private reports.
Uses PyMuPDF 1.26.6, numpy, Pillow, lxml pypdf, scipy and olefile. Repeat after acquiring missing sources.
"""
import sys,json,re,io,hashlib,collections,base64,zipfile
from pathlib import Path
import fitz,numpy as np
from PIL import Image
from lxml import etree,html
from audit_tables import meet,tables,root
from build_table_layout import grid,pack
from detectfree import aligned
from continuation import missing
by=collections.defaultdict(list)
for key,items in tables():
 for x in items:by[meet[key]].append(x)
sources=collections.defaultdict(list)
for key,h in meet.items():sources[h].append(key)
def pixels(raw):
 return np.asarray(Image.open(io.BytesIO(raw)).convert('L'))
def layers(p,clip,angle,outline=False):
 # Split drawing and text operations on a disposable page, preserving glyph metrics.
 from pypdf.generic import ContentStream,DecodedStreamObject
 stream=DecodedStreamObject();stream.set_data(p.read_contents())
 commands=ContentStream(stream,None).operations
 with fitz.open() as scratch:
  scratch.insert_pdf(p.parent,from_page=p.number,to_page=p.number)
  page=scratch[0];page.wrap_contents()
  ref=scratch.get_new_xref();scratch.update_object(ref,'<<>>')
  result=[]
  for text in (True,False):
   cs=ContentStream(None,None)
   ops=[];curved=False;segments=0
   for args,op in commands:
    if op in [b'Do',b'INLINE IMAGE',b'sh']:continue
    if op in (b'c',b'v',b'y'):curved=True
    if op in (b'm',b'l'):segments+=1
    if op in b'S s f F f* B B* b b* n'.split():
     if text != (outline and (curved or segments>5)):op=b'n'
     curved=False;segments=0
    if not text and op in [b'Tj',b'TJ',b"'",b'"']:continue
    ops.append((args,op))
   cs.operations=ops
   scratch.update_stream(ref,cs.get_data());page.set_contents(ref)
   pix=page.get_pixmap(matrix=fitz.Matrix(2,2).prerotate(angle),clip=clip,colorspace=fitz.csGRAY)
   result.append(np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width))
  return result
def compare(p,boxes,x):
 im=pixels(base64.b64decode(x['img']))
 for box in boxes:
  clip=fitz.Rect(box[0])&p.rect
  for angle in (0,90):
   w,h=(clip.width,clip.height) if not angle else (clip.height,clip.width)
   if abs(w-x['w'])>.2 or abs(h-x['h'])>.2:continue
   src=p.get_pixmap(matrix=fitz.Matrix(2,2).prerotate(angle),clip=clip,colorspace=fitz.csGRAY)
   arr=np.frombuffer(src.samples,dtype=np.uint8).reshape(src.height,src.width)
   if not np.array_equal(arr,im):continue
   outline=not p.get_text(clip=clip).strip()
   t,r=layers(p,clip,angle,outline)
   return dict(page=p.number+1,clip=list(clip),angle=angle,outline=outline,equal=True,ink=int((t<128).sum()),rules=int((r<128).sum()),overlap=int(((t<128)&(r<128)).sum()),edge=int((t[[0,-1],:]<128).sum()+(t[:,[0,-1]]<128).sum()),residual=int(((im<128)&(np.minimum(t,r)>200)).sum()))
 return dict(page=p.number+1,equal=False)
def check_images(doc,items):
 return [compare(doc[x['p']-1],grid(doc[x['p']-1]),x) for x in items if 'img'in x]
def raster(p):
 from scipy.ndimage import binary_opening,label
 pix=p.get_pixmap(matrix=fitz.Matrix(1.35,1.35),colorspace=fitz.csGRAY)
 ink=np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width)<195
 h=binary_opening(ink,structure=np.ones((1,60)))
 v=binary_opening(ink,structure=np.ones((32,1)))
 return int(label(h&v)[1])
def inspect_pdf(doc,items):
 result={'pages':len(doc),'images':check_images(doc,items),'candidates':[],'raster':[]}
 indexed=collections.defaultdict(list)
 for x in items:indexed[x['p']].append(x)
 for p in doc:
  boxes=grid(p);page=p.number+1;old=list(indexed[page])
  for region in missing(p,boxes):
   result.setdefault('open',[]).append([page,list(region)])
  if not boxes and p.get_images() and max([0]+[fitz.Rect(im['bbox']).get_area() for im in p.get_image_info()])>p.rect.get_area()*.08:
   n=raster(p)
   if n>=6:result['raster'].append([page,n])
  for typ,rect in [('grid',b[0]) for b in boxes]+[('aligned',b) for b,n,t in aligned(p,boxes)]:
   clip=fitz.Rect(rect)&p.rect
   match=next((x for x in old if 'w'in x and any(abs(w-x['w'])<.25 and abs(h-x['h'])<.25 for w,h in [(clip.width,clip.height),(clip.height,clip.width)])),None)
   if match:
    old.remove(match);continue
   if typ=='grid' and any(fitz.Rect(z[0]).get_area()>clip.get_area()+1 and (fitz.Rect(z[0])+(-1,-1,1,1)).contains(clip) for z in boxes):continue
   text=re.sub(r'\s','',p.get_text(clip=clip))
   result['candidates'].append([page,typ,list(clip),text[:60],len(text)])
 return result
def inspect_file(path,h):
 raw=path.read_bytes()
 if hashlib.sha256(raw).hexdigest()!=h:raise ValueError('source mismatch')
 items=by[h]
 if b'%PDF' in raw[:1024]:
  with fitz.open(stream=raw,filetype='pdf')as doc:return inspect_pdf(doc,items)
 if raw.startswith(b'PK'):
  doc=etree.fromstring(zipfile.ZipFile(io.BytesIO(raw)).read('word/document.xml'),parser=etree.XMLParser(resolve_entities=False,no_network=True))
  return {'word':len(doc.findall('.//{*}tbl')),'drawings':len(doc.findall('.//{*}drawing'))}
 if raw.startswith(b'\xd0\xcf'):
  import olefile,struct
  with olefile.OleFileIO(io.BytesIO(raw)) as ole:
   word=ole.openstream('WordDocument').read()
   start,end=struct.unpack_from('<II',word,24)
   body=word[start:end].decode('utf-16le','replace')
   if not 0<start<end<=len(word) or '議会' not in body or '\x07' in body:return {'review':'legacy doc'}
   return {'legacy_no_cell_markers':True}
 data=json.loads(raw)
 from htmlcells import parse
 expected=[(int(e['page_no']),rows) for e in data['tenant_minutes'] if '<table' in (e['body'] or '').lower() for rows in parse(e['body'])]
 return {'html':len(expected),'equal':expected==[(x['p'],x['rows']) for x in items if 'rows'in x]}
def audit(h):
 p=cache/h;f=out/(h+'.json')
 if not p.exists():return 'missing'
 if not f.exists() or f.stat().st_mtime < p.stat().st_mtime:
  try:
   report=inspect_file(p,h)
   temp=f.with_suffix('.tmp');temp.write_text(json.dumps(report,ensure_ascii=False));temp.replace(f)
  except Exception as e:print(h,type(e).__name__,str(e)[:90],flush=True);return 'error'
 return 'done'
if __name__=='__main__':
 import multiprocessing as mp
 cache,out=map(Path,sys.argv[1:3]);out.mkdir(exist_ok=True)
 if 'fork' in mp.get_all_start_methods():
  with mp.get_context('fork').Pool(4) as pool:counts=collections.Counter(pool.imap_unordered(audit,sources))
 else:counts=collections.Counter(map(audit,sources))
 print(counts)
 incomplete=[]
 for h in sources:
  f=out/(h+'.json')
  if not f.exists():incomplete.append(h);continue
  r=json.loads(f.read_text())
  if r.get('review') or r.get('equal') is False or r.get('raster') or any(not i.get('equal') or not i.get('ink') or i.get('residual') for i in r.get('images',[])):
   incomplete.append(h)
 print('Unresolved sources:',len(incomplete))
 if incomplete or counts['done']!=len(sources):sys.exit(1)
