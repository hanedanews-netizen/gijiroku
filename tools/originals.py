"""Enumerate only the published public records. Keep source copies outside the site."""
from pathlib import Path
import json,re,html
ROOT=Path(__file__).resolve().parents[1]
def records():
 for d in sorted(ROOT.glob('[0-9]'*5)):
  c=d.name
  if (d/'minutes.json').exists():
   for x in json.loads((d/'minutes.json').read_text())['items']:yield c,x['id'],x['sha256'],x['url']
  elif (d/'archive/index.json').exists():
   for x in json.loads((d/'archive/index.json').read_text())['records']:yield c,x['id'],x['sha256'],x['url'].split('#')[0]
  elif c=='47350':
   for x in json.loads((d/'data.js').read_text().split('=',1)[1].strip().rstrip(';'))['days']:
    if x.get('document'):yield c,x['id'],x['document']['sha256'],x['word']
  else:
   for tag in re.findall('<article [^>]*data-sha=.*?</article>',(d/'index.html').read_text(),re.S):
    h=re.search('data-sha="([^"]+)',tag)[1]
    yield c,h,h,html.unescape(re.search('class="source" href="([^"]+)',tag)[1])
 for x in json.loads((ROOT/'registered/catalog.json').read_text()):yield x['code'],x['id'],x['sha256'],x['url']
