"""Decode an official document without reading any published transcript."""
import gzip,io,json,hashlib,zipfile,struct,re
from pathlib import Path
import fitz
from lxml import etree,html
from originals import records
def doc_text(raw):
 import olefile
 with olefile.OleFileIO(io.BytesIO(raw)) as ole:
  body=ole.openstream('WordDocument').read()
  length=struct.unpack_from('<I',body,76)[0]
  start,count=struct.unpack_from('<II',body,418)
  table='1Table' if body[11]&2 else '0Table'
  clx=ole.openstream(table).read()[start:start+count]
  while clx[0]==1:clx=clx[3+int.from_bytes(clx[1:3],'little'):]
  if clx[0]!=2 or (len(clx)-9)%12:raise ValueError('DOC piece table')
  pieces=(len(clx)-9)//12
  cp=struct.unpack_from('<'+'I'*(pieces+1),clx,5)
  result=[]
  for i in range(pieces):
   if cp[i]>=length:break
   j=struct.unpack_from('<I',clx,9+4*pieces+8*i+2)[0]
   n=min(length,cp[i+1])-cp[i]
   if j&0x40000000:
    j=(j&0x3fffffff)//2
    result.append(body[j:j+n].decode('ascii'))
   else:result.append(body[j:j+2*n].decode('utf-16le'))
  return ''.join(result)
def decode(raw,c):
 if raw.startswith(b'PK'):
  with zipfile.ZipFile(io.BytesIO(raw))as z:
   if z.getinfo('word/document.xml').file_size>100_000_000:raise ValueError('Word size')
   root=etree.fromstring(z.read('word/document.xml'),etree.XMLParser(resolve_entities=False,no_network=True))
   ns={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
   return ['\n'.join(''.join(p.xpath('.//w:t/text()',namespaces=ns)) for p in root.xpath('//w:body//w:p',namespaces=ns))]
 if raw.startswith(b'\xd0\xcf'):return [doc_text(raw)]
 if b'%PDF' in raw[:1024]:
  with fitz.open(stream=raw,filetype='pdf')as f:
   pages=[]
   for p in f:
    if c=='29441':
     lines={}
     for x,y,_,__,s,*_ in p.get_text('words'):lines.setdefault(round(y/5),[]).append((x,s))
     pages.append('\n'.join(' '.join(s for x,s in sorted(row))for _,row in sorted(lines.items())))
    else:pages.append(p.get_text())
   return pages
 if not raw.lstrip().startswith(b'{'):
  root=html.fromstring(raw.decode('utf-8-sig'))
  section=root.xpath('//main|//article[not(ancestor::main)]')
  if len(section)!=1:raise ValueError('Missing article')
  for node in section[0].xpath('.//script|.//style|.//nav|.//noscript|.//form|.//*[@hidden]'):node.drop_tree()
  return [section[0].text_content()]
 data=json.loads(raw)
 return ['\n'.join(html.fragment_fromstring(x.get('body') or '',create_parent=True).text_content() for x in data['tenant_minutes'])]
def load(arg):
 c,h,cache,dest=arg
 path=cache/h
 if not path.exists():return 'missing',c,h
 raw=path.read_bytes()
 if hashlib.sha256(raw).hexdigest()!=h:return 'hash',c,h
 try:
  pages=decode(raw,c)
  (dest/h).write_bytes(gzip.compress(json.dumps(pages,ensure_ascii=False).encode(),compresslevel=1))
  return 'ok',c,h
 except Exception as e:return str(e),c,h
if __name__=='__main__':
 import sys,multiprocessing
 cache,dest=map(Path,sys.argv[1:3]);dest.mkdir(exist_ok=True)
 with multiprocessing.Pool(4) as pool:
  for result in pool.imap_unordered(load,[(c,h,cache,dest) for h,c in {h:c for c,i,h,u in records()}.items()]):
   if result[0]!='ok':print(*result,flush=True)
