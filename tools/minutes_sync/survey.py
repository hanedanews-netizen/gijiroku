"""Inspect each public directory entry, following meeting-specific public links."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urlsplit, urljoin, urldefrag, quote
from hashlib import sha256
from datetime import datetime, timezone, timedelta
import csv,gzip,json,re,subprocess,sys,time,unicodedata
from lxml import html

ROOT=Path(__file__).resolve().parents[2]
JST=timezone(timedelta(hours=9))
SIGNAL=r'速報|未定稿|暫定版|校正前|未校正|未確定版|仮会議録|仮議事録|会議録[（(]?案[）)]|会議録[（(]?仮[）)]|会議録の?先行公開|会議録の?早期公開|速記録[（(]?仮'
MINUTES=r'会議録|議事録|会議の記録|本会議録|委員会記録|会議記録|議事の記録|速記録|議事抄録|議事日誌|発言記録|発言録'
FILE=r'\.(?:pdf|docx?|xls[xm]?|zip|jpg|png|mp4|pptx?)($|[?#])'
def compact(x):
    return re.sub(r'\s+','',unicodedata.normalize('NFKC',x or ''))

def inventory():
    d=html.parse(str(ROOT/'index.html'),parser=html.HTMLParser(encoding='utf-8'))
    result={}
    for a in d.xpath('//article[@data-listed]'):
        code=a.get('data-listed')
        if code in result: raise ValueError(code)
        name=a.xpath('.//strong')[0].text
        prefecture=a.xpath('.//small')[0].text.split()[0]
        sources={l.get('href'):l.text_content() for l in a.xpath('.//a[starts-with(@href,"http")][not(@data-format)]') if 'ameblo.jp' not in l.get('href')}
        result[code]=dict(name=name,area=prefecture,sources=sources)
    for file,idx in [('archive120/原典一覧.csv',8),('公開会議録.csv',7),('town-councils.csv',5)]:
        with (ROOT/file).open(encoding='utf-8-sig') as f:
            for r in list(csv.reader(f))[1:][::-1]:
                if r[0] not in result: continue
                sources=result[r[0]]['sources']
                if r[idx].startswith('https://') and len(sources)<5 and not re.search(FILE,r[idx],re.I):
                    sources.setdefault(r[idx],'過去の掲載元')
    for code,item in result.items():
        if not item['sources']:
            src=next(r[5] for r in csv.reader((ROOT/'town-councils.csv').open(encoding='utf-8-sig')) if r[0]==code)
            item['sources'][urljoin(src,'/')]='公式トップ'
    return result

def read(url,*,redirects=5):
    cmd=['curl','-sSL','--proto','=https,http','--max-time','15','--connect-timeout','7',
         '--max-redirs',str(redirects),'--max-filesize','4000000','--compressed',
         '-A','HanedaNews-Council-Minutes/1.0 (+https://hanedanews.com/gijiroku/)',
         '-w','\n%{http_code} %{url_effective}',quote(url,safe=':/?&=%.~-_+,;@()!$')]
    response=subprocess.run(cmd,capture_output=True,timeout=20)
    data,_,info=response.stdout.rpartition(b'\n')
    status,_,final=info.decode(errors='replace').partition(' ')
    item=dict(url=url,final=final,status=status,at=datetime.now(JST).isoformat(timespec='seconds'))
    if response.returncode or status!='200' or not data or b'%PDF' in data[:30]:
        return dict(item,error=f'curl {response.returncode} / HTTP {status}')
    item['sha256']=sha256(data).hexdigest()
    try:
        page=data.decode('euc_jp' if b'euc-jp' in data[:800].lower() else 'utf-8-sig')
    except UnicodeDecodeError: page=data.decode('cp932',errors='replace')
    doc=html.fromstring(re.sub(r'<\?xml.*?\?>','',page))
    for el in doc.xpath('//script|//style|//noscript'):el.drop_tree()
    title=' '.join(doc.xpath('//title/text()'))[:128]
    text=compact(doc.text_content())
    if len(text)<15 or re.search(r'404NotFound|ページが見つかりません|アクセスが拒否され|Justamoment|アクセス制限中|一時的にアクセスできません|メンテナンス中',compact(title)):
        item['error']='empty or error page'
    links={}
    for a in doc.xpath('//a[@href]|//area[@href]|//iframe[@src]|//frame[@src]'):
        try:
            target=urldefrag(urljoin(final,a.get('href') or a.get('src')))[0]
            label=compact(a.text_content()+''.join(a.xpath('.//img/@alt'))+(a.get('title') or ''))
            if target.startswith(('http://','https://')) and target!=final and label:
                links[target]=label[:170]
        except ValueError:continue
    return dict(item,title=title,text=text,links=links)

def score(url,label):
    if re.search(FILE,url,re.I):return 0
    if re.search(SIGNAL,label) or re.search('sokuhou|sokuho|prompt[.]html',url,re.I):return 90
    if re.search(MINUTES,label):
        if re.search(r'令和[1-6]年|平成|20[01]\d年|202[0-4]年',label):return 5
        return 60
    if re.search('kaigiroku|gijiroku|kaigi-roku|giji-roku|kaigikiroku',url):return 48
    if re.search(r'議会の?(情報|活動|ホーム|ページ|トップ|事務局)|[市区町村]議会$|^議会$|本会議$|議会について|議会\(',label):return 39
    if re.search('議会|議事|定例会|委員会',label) and not re.search('だより|選挙|審議会|協議会|議員|傍聴|議案|請願|議決|結果|構成|採決',label):return 22
    return 0

def crawl(entry):
    code,council=entry
    out=folder/(code+'.json.gz')
    if out.exists():return
    seeds=council['sources']
    queue={u:80 if '過去' not in t else 50 for u,t in seeds.items() if not re.search(FILE,u,re.I)}
    if not queue:
        queue={urljoin(next(iter(seeds)),'/'):70}
    allowed={urlsplit(u).hostname for u in seeds}
    def valid(u):
        host=urlsplit(u).hostname
        return host and any(host==s or host.endswith('.'+s.removeprefix('www.')) for s in allowed if s)
    pages=[]
    visited=set()
    for _ in range(6):
        if not queue: break
        u=max(queue,key=queue.get)
        if queue.pop(u)<20:break
        if pages:time.sleep(.55)
        visited.add(u)
        try:
            item=read(u)
            pages.append(item)
            if item.get('error'):
                home=urljoin(u,'/')
                if home not in visited:queue.setdefault(home,26)
                continue
            visited.add(item['final'])
            allowed.add(urlsplit(item['final']).hostname)
            for url,label in item['links'].items():
                if url not in visited and valid(url):
                    rank=score(url,label)
                    if rank:queue[url]=max(rank,queue.get(url,0))
        except Exception as e:
            pages.append(dict(url=u,error=type(e).__name__))
    with gzip.open(out.with_suffix('.tmp'),'wt',encoding='utf-8') as f:
        json.dump(pages,f,ensure_ascii=False)
    out.with_suffix('.tmp').replace(out)
    if any(re.search(SIGNAL,p.get('text','')) for p in pages):
        print(code,council['name'],len(pages),flush=True)

if __name__=='__main__':
    folder=Path(sys.argv[1])
    folder.mkdir(exist_ok=True,parents=True)
    councils=inventory()
    print(len(councils),'councils',flush=True)
    with ThreadPoolExecutor(28) as pool:list(pool.map(crawl,councils.items()))

def supplement(directory, code, item):
    path=directory/(code+'.json.gz')
    pages=json.load(gzip.open(path))
    pattern=re.compile(MINUTES)
    if any(not p.get('error') and pattern.search(p.get('text','')) for p in pages):return
    allowed={urlsplit(u).hostname for u in item['sources']}
    seen={p.get('url') for p in pages if not p.get('error')}
    queue={urljoin(u,'/'):40 for u in item['sources']}
    def put(url,label):
        if url in seen or re.search(FILE,url,re.I) or urlsplit(url).hostname not in allowed:return
        v=score(url,label)
        if re.search('サイトマップ|サイト案内',label):v=42
        if re.search('町政情報|村政情報|行政情報|町の組織|組織で探す',label):v=31
        if v>=25:queue[url]=max(v,queue.get(url,0))
    for p in pages:
        for url,l in p.get('links',{}).items():put(url,l)
    for i in range(7):
        for u in seen:queue.pop(u,None)
        if not queue:break
        u=max(queue,key=queue.get)
        queue.pop(u)
        seen.add(u)
        if i:time.sleep(.7)
        try:
            pg=read(u)
            pages.append(pg)
            if not pg.get('error'):
                allowed.add(urlsplit(pg['final']).hostname)
                for url,l in pg.get('links',{}).items():put(url,l)
        except Exception as e:pages.append(dict(url=u,error=type(e).__name__))
    with gzip.open(path.with_suffix('.more'),'wt',encoding='utf-8') as f:
        json.dump(pages,f,ensure_ascii=False)
    path.with_suffix('.more').replace(path)
