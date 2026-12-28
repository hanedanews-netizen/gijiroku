"""Render the verified official file directory, separately from local full-text coverage."""
import csv,re
from html import escape
from pathlib import Path
from urllib.parse import urlsplit
from itertools import groupby

root=Path(__file__).resolve().parents[1]
def build():
    files={}
    with (root/'公開会議録.csv').open(encoding='utf-8-sig') as f:
        rows=csv.reader(f)
        next(rows)
        for code,pref,name,fmt,year,kind,url,source,sha in rows:
            assert re.fullmatch('[0-9]{5}',code) and re.fullmatch('[a-f0-9]{64}',sha)
            assert name.endswith(('町議会','村議会')) or (pref=='東京都' and name.endswith('市議会'))
            assert fmt in ['Word','PDF'] and (not year or re.fullmatch('[0-9]{4}',year))
            assert all(urlsplit(u).scheme=='https' and urlsplit(u).hostname.endswith('.jp') for u in (url,source))
            p,n,docs=files.setdefault(code,(pref,name,{}))
            assert (p,n)==(pref,name) and fmt not in docs
            docs[fmt]=(year,kind,url,source)
    with (root/'archive120/収録状況.csv').open(encoding='utf-8-sig') as f:
        archive={r[0]:[y for y,num in enumerate(r[4:],2021) if int(num)] for r in list(csv.reader(f))[1:]}
    total=len(files)
    cities=sum(c.startswith('132') for c in files)
    options=''.join(f'<option>{escape(p)}</option>' for p in dict.fromkeys(files[c][0] for c in sorted(files)))
    out=[f'''<section id="public-records" aria-labelledby="public-title">
<h2 id="public-title">公式会議録を探す（Word・PDF）</h2>
<p>全国の町村議会 <b>{total-cities}</b> 件と東京都の市議会 <b>{cities}</b> 件を都道府県コード順、自治体コード順に掲載しています。</p>
<p>公式サイトで本文を確認した資料の例です。掲載元でほかの会議もご確認ください。年はリンク先の会議の開催年です。速報版や要点記録も区別して掲載しています。</p>
<p><a href="#test-councils">全文検索に収録した議会と掲載期間を見る</a>　<a href="公開会議録.csv" download>公式ファイル一覧（CSV）</a></p>
<div class="pr-tools"><input type="search" aria-label="公式会議録を絞り込む" placeholder="議会名・自治体コード・会議種別"><select aria-label="掲載地域"><option value="">全都道府県</option>{options}</select><select aria-label="公開形式"><option value="">すべての形式</option><option>Word</option><option>PDF</option></select><button type="button">解除</button><output aria-live="polite">{total} / {total}議会</output></div>''']
    for pref,group in groupby(sorted(files),key=lambda c:files[c][0]):
        codes=list(group)
        out.append(f'<div class="pr-group" data-pref="{escape(pref)}"><h3>{escape(pref)} <small>{len(codes)}議会</small></h3>')
        for c in codes:
            _,name,docs=files[c]
            links=[]
            for fmt,(year,kind,url,source) in sorted(docs.items()):
                label=(year+'年 ' if year else '')+kind
                links.append(f'<div data-format="{fmt}"><a class="pr-file" href="{escape(url)}" target="_blank" rel="noopener noreferrer">{fmt}</a> <span>{escape(label)}</span> <a href="{escape(source)}" target="_blank" rel="noopener noreferrer">掲載元 ↗</a></div>')
            years=archive.get(c,[])
            coverage=''
            if years:
                span=f'{years[0]}～{years[-1]}' if len(years)>1 and len(years)==years[-1]-years[0]+1 else '・'.join(map(str,years))
                coverage=f'<a href="archive120/index.html?council={c}">本文検索 {span}年</a>'
            out.append(f'<article data-source-code="{c}"><div><small>{c}</small> <strong>{escape(name)}</strong></div><div>{"".join(links)}</div><div>{coverage}</div></article>')
        out.append('</div>')
    out.append('</section>\n<script src="assets/public-records.js"></script>')
    return '\n'.join(out)

if __name__=='__main__':
    path=root/'index.html'
    s=path.read_text()
    start='<!-- official files -->'
    stop='<!-- end official files -->'
    if start not in s:
        anchor='<section class="demo-section" id="test-councils"'
        assert s.count(anchor)==1
        s=s.replace(anchor,start+stop+'\n'+anchor).replace('</head>','<link rel="stylesheet" href="assets/public-records.css">\n</head>')
        s=s.replace('<a href="#test-councils">掲載議会一覧</a>', '<a href="#public-records">Word・PDF</a><a href="#test-councils">全文検索対象</a>')
        s=s.replace('掲載200議会の会議録','200議会の全文検索').replace('一部の年や会議は未収録です。','<a href="#public-records">全国の町村議会・東京都の市議会の公式会議録（Word・PDF）を見る</a></p><p>一部の年や会議は未収録です。',1)
    path.write_text(s.split(start)[0]+start+'\n'+build()+'\n'+stop+s.split(stop)[1])
