"""Generate the public inventory and shared display rules from the source ledgers."""
import csv, gzip, json, re
from html import escape
from pathlib import Path
from collections import defaultdict

ROOT = Path(__file__).resolve().parents[1]

def rows(file):
    with (ROOT/file).open(encoding='utf-8-sig', newline='') as f:
        data = csv.reader(f)
        next(data)
        yield from data

def inventory():
    councils = {}
    for file in ['town-councils.csv','tokyo-cities.csv','archive120/収録状況.csv','公開会議録.csv','tools/official-search.csv']:
        seen = set()
        for r in rows(file):
            if file=='tokyo-cities.csv':
                r.insert(1,'東京都')
            code,area,name = r[:3]
            if not re.fullmatch('[0-9]{5}',code) or (code in seen and file!='公開会議録.csv'):
                raise ValueError(f'{file}: {code}')
            seen.add(code)
            item = councils.setdefault(code,dict(area=area,name=name,method='',files=set(),years=[],notes=[]))
            if (area,name)!=(item['area'],item['name']):
                raise ValueError(f'議会名の不一致 {code}')
            if file=='tools/official-search.csv':
                item['official']=r[3:]
            elif file=='公開会議録.csv':
                item['files'].add(r[3])
            elif file.startswith('archive120/'):
                item['url']=r[3]
                item['count']=sum(map(int,r[4:]))
                item['years']=[str(2021+i) for i,n in enumerate(r[4:]) if int(n)]
                if not item['years']:
                    raise ValueError(f'検索対象に本文なし {code}')
            else:
                item['method']=r[3]
                if file=='town-councils.csv': item['detail']=r[7]
    for code,_,_,year,*rest in rows('archive120/収録点検.csv'):
        if rest[3] in ('未収録','要確認'):
            councils[code]['notes'].append(year+'年'+rest[3])
    return dict(sorted(councils.items()))

def overview(items):
    from build_public_records import build as official_records
    sources=defaultdict(dict)
    for code,body in re.findall(r'<article data-(?:tokyo|town-code|source-code)="(\d+)"[^>]*>(.*?)</article>',official_records(),re.S):
        for url,label in re.findall(r'<a [^>]*href="(https://[^"]+)"[^>]*>(.*?)</a>',body):
            sources[code].setdefault(url,label)
    for code,item in items.items():
        if 'official' not in item: continue
        search,guide,description=item['official']
        if not all(url.startswith('https://') for url in (search,guide)):
            raise ValueError(code)
        sources[code]={escape(search):'公式会議録検索',escape(guide):'公式検索の案内',**sources[code]}

    kinds=json.loads((ROOT/'archive120/会議種別.json').read_text())
    documents=defaultdict(dict)
    for code,_,_,fmt,year,title,url,*rest in rows('公開会議録.csv'):
        documents[code][escape(url)]=(fmt,escape((year+'年 ' if year else '')+title))
    reviewed={r[0] for r in rows('town-review-185.csv')}
    city_notes={r[0]:r[3] for r in rows('tokyo-cities.csv')}
    areas=list(dict.fromkeys(d['area'] for d in items.values()))
    options=''.join('<option>'+escape(p)+'</option>' for p in areas)
    n=len(items)
    lines=[f'''<section id="all-councils" aria-labelledby="all-title">
<h2 id="all-title">掲載議会一覧（全{n:,}議会）</h2>
<p>都道府県を開き、市・区・町・村を選んでください。掲載のある区分だけを表示します。議会名や自治体コードでも探せます。</p>
<details class="downloads"><summary>公開状況の調査資料（CSV）</summary>
<a href="town-councils.csv" download>全国の町村</a>　<a href="tokyo-cities.csv" download>東京都の市</a>　<a href="公開会議録.csv" download>公式資料の出典</a>　<a href="town-review-235.csv" download>再調査235議会</a>　<a href="town-review-185.csv" download>再調査185議会</a></details>
<div class="dir-tools"><input type="search" aria-label="全掲載議会を検索" placeholder="議会名・都道府県・自治体コード"><select aria-label="掲載地域"><option value="">全都道府県</option>{options}</select>
<select aria-label="掲載内容で絞り込み"><option value="">すべての掲載内容</option><option value="archive">全文検索対象</option><option value="pages">会議別の全文検索</option><option value="file">Word・PDF資料例</option><option value="pending">判定保留</option><option value="check">未収録年・要確認年あり</option><option value="rechecked">再調査した町村</option><option value="word">Word資料</option><option value="pdf">PDF資料</option></select>
<button type="button">リセット</button><output aria-live="polite">{n} / {n}議会</output></div>''']
    lines.append('<div class="pref-grid">')
    current=None
    for code,item in items.items():
        area=escape(item['area'])
        if area!=current:
            if current: lines.append('</details>')
            size=sum(x['area']==item['area'] for x in items.values())
            lines.append(f'<details class="area"><summary><span>{area}</span><small>{size}議会</small></summary>')
            current=area
        method=escape(item['method'])
        flags=[]
        links=[]
        attrs=[]
        if 'official' in item:
            attrs.append(f'data-official="{code}"')
        if method:
            attrs.append(f'data-{"tokyo" if code in city_notes else "town-code"}="{code}" data-kind="{method}"')
            if method=='判定保留': flags.append('pending')
        if item['files']:
            attrs.append(f'data-source-code="{code}"')
            flags.append('file')
        years=item['years']
        note='・'.join(item['notes'])
        if note:flags.append('check')
        coverage=''
        if years:
            flags.append('archive')
            attrs.append(f'data-council="{code}"')
            span='・'.join(years)
            if len(years)>1 and int(years[-1])-int(years[0])+1==len(years):
                span=years[0]+'～'+years[-1]
            labels=''.join(f'<span>{escape(k)}</span>' for k in kinds[code])
            coverage=f'<b>掲載期間</b> {span}年（{item["count"]:,}資料）<div class="meeting-kinds"><b>掲載内容</b>{labels}</div>'
            links.append(f'<a href="archive120/index.html?council={code}">全文検索</a>')
            if (ROOT/code/'index.html').is_file():
                links.append(f'<a href="{code}/">議会別ページ</a>')
            links.append(f'<a href="update-demo/index.html?council={code}">更新体験</a>')
            sources[code].setdefault(escape(item['url']),'議会の公式案内')
        elif (ROOT/code/'catalog.js').is_file():
            records=list(rows(code+'/sources.csv'))
            dates=sorted(r[0] for r in records if len(r[0])==10)
            live=(ROOT/code/'data').is_dir()
            if live:flags.extend(['pages','archive'])
            caption='会議別一覧・全文検索' if live else '会議別一覧'
            links.append(f'<a href="{code}/">{caption}</a>')
            count=len(dates)
            coverage=f'<b>掲載期間</b> {dates[0]}～{dates[-1]}（{count:,}件）'
            note='、'.join(sorted({r[1] for r in records if r[1]!='目次'}))
            if any('速報版' in r[2] for r in records):note+='。一部は速報版'
        if code in reviewed:flags.append('rechecked')
        flags.extend(sorted(x.lower() for x in item['files']))
        if note:coverage+=f'<small>{escape(note)}</small>'
        if code in city_notes:coverage+=f'<small>{escape(city_notes[code])}</small>'
        if 'official' in item:
            coverage+=f'<b>公式検索の掲載期間</b> {escape(item["official"][2])}'
            if 'archive' not in flags: coverage+='<small>本文は区議会の公式サイトで検索できます。当サイトの横断検索には含まれません。</small>'
        if item.get('detail'):coverage+=f'<small>{escape(item["detail"])}</small>'
        if not coverage:coverage='公式サイトで公開状況を確認できます。' if method!='判定保留' else '公開形式を確認中です。'
        for url,caption in sources[code].items():
            attr=''
            if url in documents[code]:
                fmt,desc=documents[code][url]
                caption=fmt+' '+desc
                attr=f' data-format="{fmt}" class="pr-file"'
            links.append(f'<a{attr} href="{url}" target="_blank" rel="noopener noreferrer">{caption}</a>')
        lines.append(f'<article data-listed="{code}" data-features="{" ".join(flags)}" {" ".join(attrs)}><div><small>{area} {code}</small><strong>{escape(item["name"])}</strong><small>{method}</small></div><div>{coverage}</div><div>{" ".join(links)}</div></article>')
    return '\n'.join(lines+['</details></div></section>'])

def build(s):
    items=inventory()
    content=overview(items)
    if (ROOT/'13204/catalog.js').is_file():
        from minutes_sync.directory import refresh
        content=refresh(content,json.loads((ROOT/'13204/catalog.js').read_text()[15:-2]))
    if (ROOT/'tools/minutes_sync/registry.json').exists():
        from minutes_sync.overview import refresh as bulletins
        content=bulletins(ROOT,content)
    s=re.sub(r'\d+議会の本文を横断検索',f'{sum(bool(x["years"]) for x in items.values())}議会の本文を横断検索',s)
    return s[:s.index('<section id="all-councils"')]+content+'\n'+s[s.index('</main>'):]

def generate_groups():
    # One display group per council, year and normalized transcript. Retain each source.
    groups=defaultdict(list)
    for r in rows('archive120/原典一覧.csv'):
        if re.fullmatch('[0-9a-f]{64}',r[-1]):
            groups[(r[0],r[3],r[-1])].append(r[7])
    duplicates={}
    for (code,year,_),urls in groups.items():
        if len(urls)<2: continue
        data=json.loads(gzip.decompress((ROOT/'archive120'/(code+'.bin')).read_bytes()))
        ids=[i for i,r in enumerate(data) if str(r[0])==year and r[3] in urls]
        if len(ids)!=len(urls): raise ValueError(code)
        duplicates.setdefault(code,[]).append(ids)
    (ROOT/'archive120/groups.js').write_text('const sameText='+json.dumps(duplicates)+';\n')
