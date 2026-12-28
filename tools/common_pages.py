"""Regenerate the shared static council interface. Run from a reviewed checkout."""
import gzip,base64,subprocess
import json,html,re,sys,collections
from pathlib import Path
from urllib.parse import quote
from lxml import html as dom
from favicon import with_icons
root=Path(__file__).resolve().parents[1]
esc=lambda t:html.escape(str(t),quote=True)
js=lambda d:json.dumps(d,ensure_ascii=False,separators=(',',':'))
reg=json.loads((root/'assets/council-registry.mjs').read_text().split('export default ')[1].strip().rstrip(';'))
names=json.load(open(sys.argv[1]))
routes={'':'会議録一覧','search':'全文・資料検索','members':'議員名簿','factions':'会派','committees':'委員会','about':'出典・案内'}
def put(path,s):
 if path.suffix==".html":s=with_icons(path,s)
 path.parent.mkdir(exist_ok=True,parents=True)
 if not path.exists()or path.read_text()!=s:path.write_text(s);print(path.relative_to(root))
def tile(href,title,caption,hint=''):
 return f'<a class="tile" href="{href}">'+(f'<span class="label">{hint}</span>'if hint else '')+f'<strong>{title}</strong><span>{caption} →</span></a>'
def ext(u,l):return f'<a class="source" href="{esc(u)}" target="_blank" rel="noopener noreferrer">{esc(l)} ↗</a>'
def generate(folder):
 c=folder.name;p,n=reg['areas'][c];name=n+'議会';old=(folder/'index.html').read_text();doc=dom.fromstring(old)
 raw='';hae=None
 if (folder/'minutes.json').exists():
  mode='batch';d=json.loads((folder/'minutes.json').read_text());rows=d['items'];source=d['url']
 elif (folder/'archive/index.json').exists():
  mode='archive';d=json.loads((folder/'archive/index.json').read_text());rows=d['records'];source=next(iter(doc.xpath('//a[starts-with(@href,"https://")]/@href')),rows[0]['url'])
 elif c=='47350':
  mode='hae';hae=json.loads((folder/'data.js').read_text().split('=',1)[1].strip().rstrip(';'));source=hae['official']
  rows=[dict(id=x['id'],year=x['year'],title=x['title'],url=x['word'],sha256=x['document']['sha256'],available=True,pages=1,sourceType='word',status='text',characters=x['document']['characters'])for x in hae['days'] if x.get('document')]
  put(folder/'catalogue.json',js(dict(council=c,name=name,records=rows,payloads=hae['payloads'])))
 else:
  mode='direct';rows=[]
  articles=re.findall('<article [^>]*data-sha=.*?</article>',old,re.S)
  for art in articles:
   a=dom.fromstring(art);sha=a.get('data-sha')
   rows.append(dict(id=sha,sha256=sha,year=int(a.get('data-year')),title=a.xpath('.//h3')[0].text_content(),url=a.xpath('.//a[@class="source"]/@href')[0],pages=int(a.get('data-n')),characters=len(gzip.decompress(base64.b64decode((root/'text'/(sha+'.txt')).read_bytes())).decode()),textHash=a.get('data-text'),available=True,status='text'))
  raw='<template id="source-index">'+''.join(articles)+'</template>'
  links=doc.xpath('//a[starts-with(@href,"https://") and not(ancestor::article)]/@href')
  source=next((x for x in links if reg['hosts'][c] in x),rows[0]['url'])
  put(folder/'catalogue.json',js(dict(council=c,name=name,records=rows)))
 assert rows and all(x['url'].startswith(('https://','http://')) for x in rows)
 # The page generator runs before publication, including the first council import.
 subprocess.run(['node',str(root/'tools/build-meeting-index.mjs'),c],cwd=root,check=True)
 if mode in ('archive','hae'):
  subprocess.run(['node',str(root/'tools/build-fulltext-index.mjs'),c],cwd=root,check=True)
 counts=collections.Counter(str(x['year'])for x in rows);coverage[c]=counts;years=sorted(counts);period=years[0]+'～'+years[-1]+'年';cnt=len(rows)
 def render(sub,title,body,archive=False):
  link='../' if sub else './';up='../../' if sub else '../';assets=up+'assets/'
  nav=''.join('<a href="'+link+(k+'/' if k else '')+'"'+(' aria-current="page"' if k==sub or not k and sub in years else '')+'>'+l+'</a>'for k,l in routes.items())
  styles=''.join(f'<link rel="stylesheet" href="{assets}{f}.css?v=uniform1">' for f in ['style','council-catalog','demo-session','archive','council-profile'])
  scripts=''.join(f'<script type="module" src="{assets}{m}.mjs?v=uniform1"></script>'for m in (['archive']if archive else ['council-route'] if not sub else [])+['demo-nav'])
  if c=='47328' and (folder/'pilot.mjs').exists():
   if sub=='search' or sub in years:styles+='<script type="importmap">{"imports":{"../../assets/find.mjs":"../pilot.mjs"}}</script>'
   if not sub:body=body.replace('<a href="../update-demo/', '<a href="search/#staff">理事者・部署から探す</a>　<a href="search/#research">発言の比較・調査</a>　<a href="../update-demo/',1)
  robots='<meta name="robots" content="noindex,nofollow,noarchive">' if sub=='2026' else ''
  put(folder/sub/'index.html',f'''<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">{robots}<title>{name}｜{title}</title>{styles}</head><body><a class="skip" href="#main">本文へ</a><header class="mast"><div class="wrap top"><a class="brand" href="{up}"><span class="logo">議</span><div>議会議事録<span>羽田ゆきまさ報道局</span></div></a><nav class="council-menu" aria-label="主要ナビゲーション">{nav}<a href="{up}update-demo/?council={c}">議事録の追加・更新</a></nav></div></header><main id="main" class="wrap">{body}</main>{raw if not sub else ''}<footer class="foot"><div class="wrap">羽田ゆきまさ報道局｜議事録検索システム無償提供プロジェクト・試験公開<br>各議会の公式サイトではありません。</div></footer>{scripts}</body></html>''')
 def hero(t,desc):return f'<section class="hero"><div class="eyebrow">{p}</div><h1>{name}{t}</h1>{desc}</section>'
 def group(title,t):return f'<section><h2>{title}</h2><div class="grid">{t}</div></section>'
 info=''.join(tile(k+'/',routes[k],'詳細と出典')for k in list(routes)[2:])
 tiles=''.join(tile(y+'/',y+'年',str(counts[y])+'件の本文検索','本文検索・原本案内')for y in years)
 src='<p>'+ext(source,'公式会議録・出典')+'</p>'
 render('','議会議事録',hero('',f'<p>{period}の会議録を、年・会議名・本文で検索できます。</p><div class="year-actions"><a href="search/">{len(years)}年分の全文検索</a>　<a href="../update-demo/?council={c}">議事録の更新体験</a></div>')+f'<aside class="notice">掲載 {cnt}件・本文検索 {cnt}件。公式原本から抽出した試験公開です。未掲載の会議や読み取り誤りがあり得ます。正確な内容は原本をご確認ください。</aside>'+group('年から探す（'+period+'）',tiles)+group('全文検索',tile('search/',str(len(years))+'年分の会議録','本文・会議名で検索','横断検索'))+src+group('議会情報',info))
 for sub in years+['search','reader']:
  yearly=sub in years;detail=sub=='reader';label=sub+'年' if yearly else '会議録本文' if detail else '全文検索'
  tabs='<nav class="yearnav" aria-label="掲載年切替">'+''.join(f'<a href="../{y}/"'+(' aria-current="page"'if sub==y else '')+f'>{y}年（令和{int(y)-2018}年）</a>'for y in years)+'</nav>'
  main=tabs+(hero(' '+label,'')if not detail else '')+f'<section id="archive" data-speech-index="1" data-council="{c}" data-storage="{mode}" data-mode="{"detail" if detail else "list"}" data-year="{sub if yearly else ""}" hidden></section><section id="archive-fallback"><p>会議録を読み込んでいます。</p></section>'
  if yearly and (folder/sub/'official-links.html').exists():main+='<p><a href="official-links.html">年度別公式資料案内</a></p>'
  if detail:main+='<p><a href="../search/">会議録検索へ</a></p>'
  render(sub,label,main+src,True)
 for k,title in list(routes.items())[2:]:
  path=folder/k/'index.html'
  if mode=='archive' and path.is_file():
   original=re.search(r'<main[^>]*>(.*?)</main>',path.read_text(),re.S)
   if original:render(k,title,original[1]);continue
  body=hero(' '+title,'')
  if k=='about':
   body+=f'<h2>公開内容</h2><p>{period}の会議録{cnt}件を掲載しています。会議録の追加・更新体験はこのタブ内の試験で、公開資料には影響しません。</p>'
   for y in years:
    url=next(x['url']for x in rows if str(x['year'])==y)
    body+=f'<p><a href="../{y}/">{y}年の掲載分（{counts[y]}件）</a>　'+ext(d.get('sources',{}).get(y,url) if mode=='batch' else url,'公式資料の例')+'</p>'
  elif hae:
   for x in hae[k]:
    text='　'.join(filter(None,[str(x.get('date','')),x.get('name',''),x.get('chair',''),x.get('leader',''),'、'.join(x.get('members',[]))]))
    body+='<p><a href="../search/?q='+quote(x['name'])+'">'+esc(text)+'</a>　'+ext(x['source'],'出典')+'</p>'
  elif k=='members':
   body+='<aside class="notice">発言者欄の議席番号・議員・議長表記から抽出した氏名候補です。姓のみ、異体字、同姓、改選前の議員を含む場合があります。現職名簿は未確認です。</aside>'
   body+=group('発言者名から探す',''.join(tile('../search/?q='+quote(t),esc(t),'会議録で検索')for t,count in names.get(c,[])))if names.get(c) else '<p>氏名を特定できないため名簿は未掲載です。</p>'
  else:
   body+='<aside class="notice">所属や役職を確認できる名簿は未掲載です。制度の有無は公式資料でご確認ください。</aside>'
   body+=group('会議録で調べる',''.join(tile('../search/?q='+quote(q),q,'本文を検索') for q in (['会派','会派代表','無所属']if k=='factions' else ['常任委員会','議会運営委員会','特別委員会','委員長'])))
  if k in ('members','committees'):
   tag='seat' if k=='members' else 'committee'
   text='議席番号の履歴・原本照合' if k=='members' else '委員会・役職の履歴と原本照合'
   body=body.replace('</section>',f'<p><a href="../../assets/{tag}-history.html?council={c}">{text}</a></p></section>',1)
  render(k,title,body+src)
 render('2026','追加・更新体験',f'<p role="status">このタブの試験登録を確認しています。</p><noscript><a href="../">{period}の公開会議録へ戻る</a></noscript>')
coverage={}
for f in sorted(root.glob('[0-9]'*5)):generate(f)
if (root/'years').exists():
 subprocess.run(['node',str(root/'tools/build-prior-years.mjs')],check=True)
 put(root/'years/coverage.mjs','export default '+js(coverage)+'\n')
