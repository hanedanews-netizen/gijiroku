"""Validate all generated council routes before release."""
from pathlib import Path
from lxml import html
from urllib.parse import urljoin,urlsplit,unquote
root=Path(__file__).resolve().parents[1]
count=0
for council in sorted(root.glob('[0-9]'*5)):
 for path in [council/'index.html',*council.glob('*/index.html')]:
  doc=html.fromstring(path.read_text())
  menu=doc.xpath('//nav[@class="council-menu"]/a')
  labels=[''.join(a.itertext()).strip() for a in menu]
  if not count:baseline=labels
  if len(menu)!=7 or labels!=baseline:raise ValueError(path)
  for ref in doc.xpath('//a/@href|//script/@src|//link/@href'):
   u=urlsplit(urljoin('https://example.org/'+str(path.relative_to(root)),ref))
   if u.hostname!='example.org':continue
   target=root/unquote(u.path).strip('/')
   if target.is_dir():target/='index.html'
   if not target.is_file():raise ValueError((path,ref))
  count+=1
if not count:raise ValueError('no pages')
print(count,'pages OK')
