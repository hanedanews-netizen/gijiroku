import re,json,hashlib,collections
from pathlib import Path as P
from lxml import html
def parse(body):
 for node in html.fragment_fromstring(body,create_parent=True).xpath('.//table'):
  for br in node.xpath('.//br'):br.tail='\n'+(br.tail or '')
  rows=[];filled=set()
  for i,tr in enumerate(node.xpath('./tr|./tbody/tr|./thead/tr|./tfoot/tr')):
   cells=[];j=0
   for td in tr.xpath('./td|./th'):
    while (i,j) in filled:j+=1
    rs=int(td.get('rowspan','1'));cs=int(td.get('colspan','1'))
    assert 1<=rs<=500 and 1<=cs<=100
    for r in range(i,i+rs):
     for c in range(j,j+cs):
      assert (r,c) not in filled
      filled.add((r,c))
    value=td.text_content().strip()
    cells.append([value,rs,cs]);j+=cs
   rows.append(cells)
  if rows:yield rows
if __name__=='__main__':
 records=json.load(open('records'));agg={};stats=collections.Counter()
 for f in P('ham').glob('*'):
  key='32202-'+f.name;raw=f.read_bytes()
  if hashlib.sha256(raw).hexdigest()!=records[key][0]:stats['mismatch']+=1;continue
  stats['verified']+=1
  for entry in json.loads(raw)['tenant_minutes']:
   if '<table' not in (entry['body'] or '').lower():continue
   for rows in parse(entry['body']):
    agg.setdefault(key,[]).append([int(entry['page_no']),rows])
    stats['tables']+=1
    for row in rows:
     for v,rs,cs in row:stats['cells']+=1;stats['rowspan']+=rs>1;stats['colspan']+=cs>1
 print(len(agg),stats);P('webcells').write_text(json.dumps(agg,ensure_ascii=False))
