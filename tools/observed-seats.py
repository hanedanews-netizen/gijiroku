"""Read audit-speakers --source and add literal number/name pairs to the common history."""
from pathlib import Path
import json,sys,collections,re
root=Path(__file__).resolve().parents[1]
sets={}
for line in sys.stdin:
 c,i,_,blocks=json.loads(line);d=root/c
 if (d/'archive').exists() or c=='47350':continue
 if c not in sets:
  f=d/'minutes.json';m=json.loads((f if f.exists() else d/'catalogue.json').read_text());ls=m.get('items')or m['records']
  sets[c]=({x['id']:x for x in ls},{})
 idx,groups=sets[c];r=idx[i]
 for typ,head,body,role,name,person,seat,status in blocks:
  if typ!='speech'or not seat or not person:continue
  k=(seat,person)
  rec=groups.setdefault(k,[0,{}]);rec[0]+=1;rec[1][i]=dict(date=None,year=r['year'],id=i,title=r['title'],url=r['url'])
for c,(idx,groups)in sets.items():
 rows=[]
 for (seat,name),(count,docs)in sorted(groups.items()):
  ordered=sorted(docs.values(),key=lambda v:v['year'])
  rows.append(dict(scope='unknown',seat=seat,name=name,count=count,documents=len(docs),years=sorted(set(x['year'] for x in ordered)),dates=[],undated=count,first=ordered[0],last=ordered[-1]))
 def save(f,value):
  p=root/c/f
  p.write_text(json.dumps(dict(version=1,council=c,**value),ensure_ascii=False,separators=(',',':')));print(p.relative_to(root))
 save('seat-history.json',dict(records=len(idx),observations=sum(x['count'] for x in rows),rows=rows))
 for f,value in [('assignments.json',dict(assignments=[])),('committee-history.json',dict(snapshots=[],candidates=[]))]:
  if not (root/c/f).exists():save(f,value)
