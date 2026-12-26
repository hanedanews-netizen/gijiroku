"""Run after node tools/audit-speakers.mjs --source. Read JSONL from stdin.
Argument: directory of original files named by SHA256. CSV goes to stdout.
Never put the originals or audit output inside the public tree.
"""
import csv,json,re,sys,hashlib,unicodedata
from pathlib import Path
from collections import Counter
from fast_diff_match_patch import diff
from originals import records
from original_text import decode
def norm(s):return ''.join(unicodedata.normalize('NFKC',s).split())
number=re.compile(r'^[○〇◯●◎◆◇△▲※]*第?([0-9]{1,3})番')
marker=re.compile(r'(?m)^[ \t　]*[○〇◯●◎◆][^。、\n]{1,24}(?:議長|委員|議員|番|課長|町長|村長|市長)[ （(【]+[一-龥々髙﨑 　]{2,10}[）)】]')
edge=re.compile(r'^(?:[─━―—–ー−-]*[0-9]{1,4}[─━―—–ー−-]*|\([0-9]{1,4}\))$')
running=re.compile(r'^令和\d+年\d+月\d+日_浜田市議会_[^。、]{1,55}$')
def compare(pages,parts):
 spans=[];buf=[];pos=0
 for part in parts:
  head,body=map(norm,part[1:3]);buf.extend((head,body))
  spans.append((pos,pos+len(head),pos+len(head)+len(body)))
  pos+=len(head)+len(body)
 text=''.join(buf)
 src=[];allowed=set();n=0
 page_lines=[[s for s in map(norm,page.splitlines()) if s] for page in pages]
 repeats=Counter(lines[0] for lines in page_lines if lines and running.fullmatch(lines[0]))
 for page_no,lines in enumerate(page_lines,1):
  start=n
  running_title=bool(lines and repeats[lines[0]]>=2)
  for k,s in enumerate(lines):
   if (k in (0,len(lines)-1) and edge.fullmatch(s)) or (k==0 and repeats[s]>=2):
    allowed.add((n,len(s)))
   if k==int(running_title) and s==f'{page_no}/{len(pages)}' and len(pages)>1:
    allowed.add((start,n+len(s)-start))
    if running_title:allowed.discard((start,len(lines[0])))
   src.append(s);n+=len(s)
 raw=''.join(src)
 # Repeated running titles can contain the same digits as seat labels.
 # Use the stripped candidate only if every remaining character matches.
 if allowed:
  pos=0;stripped=[]
  for start,size in sorted(allowed):
   stripped.append(raw[pos:start]);pos=start+size
  stripped.append(raw[pos:])
  if ''.join(stripped)==text:raw=text
 a=b=0;bad=[]
 for op,size in diff(text,raw,timelimit=0.2,checklines=False):
  if op=='-' :bad.append((a,a+size))
  if op=='+' and (b,size) not in allowed:bad.append((a,a))
  if op!='+':a+=size
  if op!='-':b+=size
 j=0
 for i,((start,mid,end),part) in enumerate(zip(spans,parts)):
  typ,label,body,role,name,person,seat,status=part
  flags=[]
  while j<len(bad) and bad[j][1]<start:j+=1
  for k in range(j,len(bad)):
   x,y=bad[k]
   if x>end:break
   if x==y and x in (start,mid,end):flags.append('join')
   if x<mid and y>start:flags.append('label')
   if x<end and y>mid:flags.append('text')
  if marker.search(body):flags.append('embedded')
  if typ=='speech':
   head=norm(label)
   if not role or norm(role) not in head and not (name and norm(role)==head.lstrip('○〇◯●◎◆').replace(norm(name),'',1)):flags.append('role')
   if name and norm(name) not in head:flags.append('name')
   m=number.match(head)
   if (int(m[1]) if m else 0)!=seat:flags.append('seat')
   if status in ('conflict','role-conflict','unresolved'):flags.append(status)
  yield i,typ,int(bool(name)),seat,'|'.join(sorted(set(flags)))
def main(path):
 refs={(c,i):h for c,i,h,u in records()}
 out=csv.writer(sys.stdout);out.writerow(['code','record','sha256','block','kind','named','seat','review'])
 for line in sys.stdin:
  c,i,nums,parts=json.loads(line)
  h=refs.pop((c,i));raw=(path/h).read_bytes()
  if hashlib.sha256(raw).hexdigest()!=h:raise ValueError(h)
  pages=decode(raw,c)
  if nums and len(pages)>1 and (c=='47328' or len(i)==24):
   if min(nums)<1 or max(nums)>len(pages):raise ValueError(i)
   pages=[pages[n-1] for n in nums]
  for row in compare(pages,parts):out.writerow([c,i,h,*row])
 if refs:raise ValueError('Missing records: '+str(len(refs)))
if __name__=='__main__':main(Path(sys.argv[1]))
