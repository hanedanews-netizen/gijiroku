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
    for file in ['town-councils.csv','tokyo-cities.csv','archive120/収録状況.csv','公開会議録.csv']:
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
            if file=='公開会議録.csv':
                item['files'].add(r[3])
            elif file.startswith('archive120/'):
                item['years']=[str(2021+i) for i,n in enumerate(r[4:]) if int(n)]
                if not item['years']:
                    raise ValueError(f'検索対象に本文なし {code}')
            else:
                item['method']=r[3]
    for code,_,_,year,*rest in rows('archive120/収録点検.csv'):
        if rest[3] in ('未収録','要確認'):
            councils[code]['notes'].append(year+'年'+rest[3])
    return dict(sorted(councils.items()))

def overview(items):
    areas=list(dict.fromkeys(d['area'] for d in items.values()))
    options=''.join('<option>'+escape(p)+'</option>' for p in areas)
    n=len(items)
    lines=[f'''<section id="all-councils" aria-labelledby="all-title">
<h2 id="all-title">掲載議会一覧（全{n:,}議会）</h2>
<p>都道府県を開き、市・区・町・村を選んでください。掲載のある区分だけを表示します。議会名や自治体コードでも探せます。</p>
<div class="dir-tools"><input type="search" aria-label="全掲載議会を検索" placeholder="議会名・都道府県・自治体コード"><select aria-label="掲載地域"><option value="">全都道府県</option>{options}</select>
<select aria-label="掲載内容で絞り込み"><option value="">すべての掲載内容</option><option value="archive">全文検索対象</option><option value="pages">会議別の全文検索</option><option value="file">Word・PDF資料例</option><option value="pending">判定保留</option><option value="check">未収録年・要確認年あり</option></select>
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
        if method:
            if method=='判定保留': flags.append('pending')
            links.append(f'<a href="#{"tokyo-cities" if code.startswith("132") else "town-councils"}">{method}</a>')
        if (ROOT/code/'catalog.js').is_file():
            links.append(f'<a href="{code}/">会議別一覧</a>')
        if item['files']:
            flags.append('file')
            links.append('<a href="#public-records">'+escape('・'.join(sorted(item['files'])))+'資料例</a>')
        years=item['years']
        if years:
            flags.append('archive')
            links.append(f'<a href="archive120/?council={code}">全文検索</a><a href="#test-councils">収録内容</a>')
        if item['notes']: flags.append('check')
        note='・'.join(item['notes'])
        label='・'.join(years)+'年' if years else '当サイトの本文未収録'
        if len(years)>1 and int(years[-1])-int(years[0])+1==len(years):
            label=years[0]+'～'+years[-1]+'年'
        if (ROOT/code/'data').is_dir() and (ROOT/code/'catalog.js').is_file():
            records=list(rows(code+'/sources.csv'))
            dates=sorted(r[0] for r in records)
            label=f'{dates[0]}～{dates[-1]}（{len(records):,}件）'
            note='、'.join(sorted({r[1].replace('本会議・定例会','本会議（定例会）').replace('本会議・臨時会','本会議（臨時会）') for r in records}))+('。一部は速報版' if any('速報版' in r[2] for r in records) else '')
            flags.extend(['pages','archive'])
            links=[a.replace('会議別一覧','会議別一覧・全文検索') for a in links]
        lines.append(f'<article data-listed="{code}" data-features="{" ".join(flags)}"><div><small>{area} {code}</small><strong>{escape(item["name"])}</strong></div><div>{label}<small>{escape(note)}</small></div><div>{" ".join(links)}</div></article>')
    return '\n'.join(lines+['</details></div></section>'])

def build(s):
    items=inventory()
    n=len(items)
    count=sum(bool(d['years']) for d in items.values())
    libraries=[code for code in items if (ROOT/code/'data').is_dir() and (ROOT/code/'catalog.js').is_file()]
    direct='　'.join(f'<a href="{code}/">{escape(items[code]["name"])}</a>' for code in libraries)
    total=count+sum(not items[code]['years'] for code in libraries)
    documents=sum(bool(d['files']) for d in items.values())
    s=re.sub(r'<section id="all-councils".*?</section>\s*','',s,flags=re.S)
    start='<section class="project-hero"'
    s=s.replace(start,overview(items)+'\n'+start,1)
    s=re.sub(r'(<section class="panel" id="search120">).*?(<a class="demo-cta")',
             rf'\g<1><h2>掲載 {n:,}議会</h2><p><a href="#all-councils">全掲載議会を探す</a>　<a href="#public-records">Word・PDF資料例 {documents}議会</a></p><p>全文検索 {total}議会　<a href="#test-councils">横断検索 {count}議会</a>　会議別検索　{direct}</p>\g<2>',s)
    s=s.replace('2021～2025年の本文を検索する', '2021～2025年の収録本文を検索する')
    s=re.sub('更新体験は[0-9,]+議会',f'更新体験は{count}議会',s)
    s=s.replace('href="#test-councils">掲載議会一覧を見る','href="#all-councils">掲載議会一覧を見る')
    s=s.replace('<a href="#purpose">無償提供の取り組み</a>','<a href="#all-councils">掲載議会一覧</a><a href="#purpose">取り組み</a>')
    if 'assets/overview.css' not in s:
        s=s.replace('</head>','<link rel="stylesheet" href="assets/overview.css?v=dir3">\n<script defer src="assets/link-status.js"></script><script defer src="assets/source-guidance.js"></script><script defer src="assets/overview.js?v=dir3"></script>\n</head>')
    return s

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
