"""Pipe audit-speakers.mjs --source to this script. Only literal, recurrent forms are indexed."""
import json,re,sys,unicodedata,collections
from pathlib import Path
data=collections.defaultdict(collections.Counter)
for line in sys.stdin:
 c,i,p,blocks=json.loads(line)
 for typ,h,body,role,name,*_ in blocks:
  if typ!='speech':continue
  if not re.search('議員|番|議長',role):continue
  name=re.sub(r'(議員|さん|君|氏)$','',''.join(name.split()))
  if re.fullmatch('[一-龥ぁ-んァ-ヶ々髙﨑]{2,8}',name) and not re.search('委員|事務|議会|議長|職員|長$|欠席|出席|登壇|仮議|不明',name):data[c][name]+=1
out={c:[[n,k]for n,k in sorted(cnt.items())if k>=2]for c,cnt in data.items()}
json.dump(out,sys.stdout,ensure_ascii=False)
