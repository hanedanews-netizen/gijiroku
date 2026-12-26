"""Read-only full audit. Private directory of SHA-256 named originals, output to stdout."""
import csv,gzip,hashlib,json,re,sys,subprocess,tempfile,os
from pathlib import Path
from originals import ROOT,records
from original_text import decode
import fitz
fitz.TOOLS.mupdf_display_errors(False)
from lxml import html
def check(cache):
 registry=json.loads((ROOT/'assets/council-registry.mjs').read_text().split('export default ')[1].strip().rstrip(';'))
 homes=html.parse(str(ROOT/'index.html'),parser=html.HTMLParser(encoding='utf-8'))
 cards={a.get('href').strip('/'):a.text_content() for a in homes.xpath('//a[contains(@class,"demo-card")]')}
 out=csv.writer(sys.stdout);out.writerow(['自治体コード','都道府県','議会','資料ID','SHA256','公式URL','判定','根拠','読み取り'])
 proc=subprocess.Popen(['node',str(ROOT/'tools/council-check.mjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf8')
 errors=0;owners={};previous=None
 try:
  for c,i,h,url in records():
   region,town=registry['areas'][c]
   if h!=previous:
    raw=(cache/h).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=h:raise ValueError('source hash mismatch '+h)
    text='\n'.join(decode(raw,c));kind='本文'
    if not text.strip() and b'%PDF' in raw[:1024]:
     kind='OCR'
     with fitz.open(stream=raw,filetype='pdf') as doc:
      for page in list(range(min(len(doc),5))):
       pic=doc[page].get_pixmap(matrix=fitz.Matrix(1.6,1.6),colorspace=fitz.csGRAY)
       text+=subprocess.check_output(['tesseract','stdin','stdout','-l','jpn','--psm','6'],input=pic.tobytes('png'),stderr=subprocess.DEVNULL).decode()
    previous=h
   name=town+'議会';meta=True
   if c in cards:
    meta=region in cards[c] and name in cards[c] and town in (ROOT/c/'index.html').read_text()
   elif not any(x['id']==i and x['code']==c and x['name']in (name,town)for x in json.loads((ROOT/'registered/catalog.json').read_text())):meta=False
   path=ROOT/c/'minutes.json'
   if path.exists():
    entry=json.loads(path.read_text())
    meta=meta and (entry['code'],entry['pref'],entry['name'])==(c,region,name)
   row=dict(code=c,name=name,pref=region,sha=h,url=url,text=text)
   proc.stdin.write(json.dumps(row,ensure_ascii=False)+'\n');proc.stdin.flush()
   r=json.loads(proc.stdout.readline())
   if owners.setdefault(h,c)!=c:r=dict(status='reject',reason='他自治体と原本重複')
   if not meta:r=dict(status='reject',reason='掲載先の表示情報不一致')
   if r['status']!='pass':errors+=1
   out.writerow([c,region,name,i,h,url,r['status'],r['reason'],kind])
 finally:
  proc.stdin.close()
  if proc.wait():raise RuntimeError('identity engine failed')
 return errors
if __name__=='__main__':sys.exit(int(bool(check(Path(sys.argv[1])))))
