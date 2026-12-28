"""Render the verified official file directory, separately from local full-text coverage."""
import csv,re
from html import escape
from pathlib import Path
from urllib.parse import urlsplit
from itertools import groupby

root=Path(__file__).resolve().parents[1]
def tokyo():
    with (root/'tokyo-cities.csv').open(encoding='utf-8-sig') as f:
        header,*rows=csv.reader(f)
    codes=['132%02d'%i for i in range(1,30) if i not in (16,17,26)]
    assert [r[0] for r in rows]==codes
    with (root/'公開会議録.csv').open(encoding='utf-8-sig') as f:
        examples={r[0]:r for r in csv.reader(f) if r[0].startswith('132')}
    types=['Word・PDFのみ','PDF・検索併用','検索を確認','判定保留']
    totals=''.join(f'<span>{t} <b>{sum(r[2]==t for r in rows)}市</b></span>' for t in types)
    out=[f"""<section id="tokyo-cities" aria-labelledby="tokyo-heading">
<h2 id="tokyo-heading">東京都26市の会議録公開状況</h2>
<p>2026年12月28日確認　<a href="tokyo-cities.csv" download>調査結果と出典（CSV）</a></p>
<div class="tc-totals">{totals}</div>
<p>Word・PDFのみと確認できた市はありません。</p><p>本会議のほか、委員会や議会内の検討会議も対象です。PDFと検索システムで対象の会議や年度が異なる場合や、速報版だけを一時公開する場合も「PDF・検索併用」に含めています。</p>
<p>「検索を確認」はWord・PDF本文の別途公開を確認できなかった市です。議案書や議会だより、ブラウザーの印刷機能は対象外です。</p>
<div class="tc-list">"""]
    for code,name,kind,note,guide,search,source,ref,date in rows:
        assert kind in types and all(not u or u.startswith('https://') for u in [guide,search,source,ref])
        assert bool(search)==(kind in types[1:3]) and bool(source)==(kind in types[:2])
        links=[]
        def link(u,label):
            links.append(f'<a href="{escape(u)}" target="_blank" rel="noopener noreferrer">{escape(label)}</a>')
        if (root/code/'catalog.js').is_file():links.append(f'<a href="{code}/">会議別一覧</a>')
        if search:link(search,'会議録検索')
        if code in examples:
            r=examples[code]
            assert r[2]==name and r[7]==source
            link(r[6],r[4]+'年のPDF')
        if source and source!=guide:link(source,'掲載元')
        if guide!=search:link(guide,'公式案内' if search else '市公式ページ（接続未確認）')
        if ref:link(ref,'市議の記事')
        out.append(f'<article data-tokyo="{code}"><div><small>{code}</small> <strong>{escape(name)}</strong></div><div><b class="tc-{types.index(kind)}">{kind}</b><br>{escape(note)}</div><div>{" ".join(links)}</div></article>')
    return '\n'.join(out+['</div></section>'])

def towns(files):
    with (root/'town-councils.csv').open(encoding='utf-8-sig') as f:
        header,*rows=csv.reader(f)
    codes=[r[0] for r in rows]
    assert len(codes)==926 and codes==sorted(set(codes))
    prefs=list(dict.fromkeys(r[1] for r in rows))
    assert len(prefs)==47
    types=['Word・PDFのみ確認','Word・PDFと検索を併用','検索を確認','判定保留','閲覧場所を確認','HTML本文を確認']
    totals=''.join(f'<span>{t} <b>{sum(r[3]==t for r in rows)}議会</b></span>' for t in types)
    with (root/'town-review-235.csv').open(encoding='utf-8-sig') as f:
        _,*review=csv.reader(f)
    targets={r[0] for r in review}
    assert len(targets)==235 and review==[r for r in rows if r[0] in targets]
    with (root/'town-review-185.csv').open(encoding='utf-8-sig') as f:
        _,*latest=csv.reader(f)
    rechecked={r[0] for r in latest}
    assert len(rechecked)==185 and rechecked<=targets
    assert latest==[r for r in rows if r[0] in rechecked]
    held=sum(r[3]=='判定保留' for r in latest)
    assert held==sum(r[3]=='判定保留' for r in rows)
    changes='、'.join(f'{label} {sum(r[3]==kind for r in latest)}議会' for kind,label in [
        (types[0],'PDF本文'),(types[5],'HTML本文'),(types[4],'閲覧場所')])
    assert all(r[7] for r in review)
    def options(items):
        return ''.join(f'<option>{escape(t)}</option>' for t in items)
    out=[f"""<section id="town-councils" aria-labelledby="town-heading">
<h2 id="town-heading">全国926町村議会の会議録公開状況</h2>
<p>2026年12月28日調査　743町・183村　<a href="town-councils.csv" download>全町村の区分と出典（CSV）</a></p>
<div class="tc-totals">{totals}</div>
<p><strong>前回保留の185議会を再調査</strong>　{changes}を確認しました。残る{held}議会は判定保留です。</p>
<p><a href="town-review-185.csv" download>今回の185議会（CSV）</a>　<a href="town-review-235.csv" download>当初の235議会の最新状況（CSV）</a></p>
<p>一般質問と答弁だけの記録や、質問・答弁の本文を掲載した進捗表も対象です。対象の会議や記録の範囲は各議会の注記をご覧ください。過去の広報で閲覧案内を確認した場合、現在の所蔵状況は各議会にご確認ください。</p>
<p>「閲覧場所を確認」は議会事務局や図書館などでの閲覧案内、「HTML本文を確認」はウェブページで読める会議録です。いずれもWord・PDFの公式公開や専用検索は未確認です。</p>
<p>「Word・PDFのみ確認」は本文ファイルの掲載を確認し、会議録専用の検索を確認できなかった議会です。「検索を確認」は別途公開の本文ファイルが未確認です。「判定保留」には接続できなかった場合も含みます。未確認は非公開を意味しません。</p>
<p>併用には、会議や年度によって公開方法が異なる場合、会議録PDF専用の検索、休止の案内がある場合を含みます。自治体サイト全体の検索や議会だよりは対象外です。<a href="#test-councils">当サイトで全文検索できる議会と期間</a>は別に掲載しています。</p>
<div class="pr-tools"><input type="search" aria-label="町村議会を絞り込む" placeholder="町村名・自治体コード"><select aria-label="町村の都道府県"><option value="">全都道府県</option>{options(prefs)}</select><select aria-label="町村の公開区分"><option value="">全公開区分</option>{options(types)}</select><label><input type="checkbox" id="review-185"> 今回の185議会のみ</label><button type="button">解除</button><output aria-live="polite">926 / 926議会</output></div>"""]
    for i,(pref,group) in enumerate(groupby(rows,key=lambda r:r[1]),1):
        group=list(group)
        out.append(f'<details class="tc-list" data-town-pref="{escape(pref)}"><summary>{escape(pref)}　<small>{len(group)}議会</small></summary>')
        for code,_,name,kind,fmt,guide,search,note,date,pdf,word in group:
            assert re.fullmatch(f'{i:02d}[0-9]{{3}}',code) and name.endswith(('町議会','村議会'))
            assert bool(search)==(kind in types[1:3]) and bool(fmt)==(kind in types[:2])
            listed=bool(fmt and not (pdf or word))
            assert guide and (not listed or 'PDF' in note)
            assert not (pdf or word) or fmt
            links=[]
            def link(u,label):
                assert urlsplit(u).scheme=='https' and urlsplit(u).hostname
                links.append(f'<a href="{escape(u)}" target="_blank" rel="noopener noreferrer">{escape(label)}</a>')
            for form,url in [('PDF',pdf),('Word',word)]:
                if url:
                    year,meeting,doc,_=files[code][2][form]
                    assert url==doc and files[code][:2]==(pref,name)
                    link(url,form+' '+(year+'年 ' if year else '')+meeting)
            if search:link(search,'検索案内' if code in ('01563','23445','47314') else '会議録検索')
            if guide not in [search,pdf,word]:
                label='公式サイト'
                if listed:label='PDF掲載情報' if '.pdf' not in guide.lower() else 'PDF（直接取得未確認）'
                if kind=='閲覧場所を確認':label='閲覧案内'
                if kind=='HTML本文を確認':label='会議録本文'
                if code=='45406':label='公開データの案内'
                if code=='23445':label='公式サイト'
                link(guide,label)
            detail='<br>'+escape(note) if note else ''
            marker=' data-rechecked' if code in rechecked else ''
            out.append(f'<article data-town-code="{code}" data-kind="{kind}"><div{marker}><small>{code}</small> <strong>{escape(name)}</strong></div><div><b class="tc-{types.index(kind)}">{kind}</b>{detail}</div><div>{" ".join(links)}</div></article>')
        out.append('</details>')
    return '\n'.join(out+['</section>'])

official_hosts={'07561':'shinchi-k.k-quick.net','01458':'higashikawa-town.jp','13362':'toshimamura.org','40448':'vill.toho-info.com','47315':'iegikai.iejima.org','01409': 'www.akaigawa.com', '04404': 'www.shichigahama.com', '20481': 'www.ikedamachi.net', '43513': 'www.kumamura.com', '46482': 'www.higashikushira.com', '46524': 'www.uken.net', '46530': 'www.tokunoshima-town.org'}

def build():
    files={}
    with (root/'公開会議録.csv').open(encoding='utf-8-sig') as f:
        rows=csv.reader(f)
        next(rows)
        for code,pref,name,fmt,year,kind,url,source,sha in rows:
            assert re.fullmatch('[0-9]{5}',code) and re.fullmatch('[a-f0-9]{64}',sha)
            assert name.endswith(('町議会','村議会')) or (pref=='東京都' and name.endswith('市議会'))
            assert fmt in ['Word','PDF'] and (not year or re.fullmatch('[0-9]{4}',year))
            assert all(urlsplit(u).scheme=='https' and (urlsplit(u).hostname.endswith('.jp') or urlsplit(u).hostname==official_hosts.get(code)) for u in (url,source))
            p,n,docs=files.setdefault(code,(pref,name,{}))
            assert (p,n)==(pref,name) and fmt not in docs
            docs[fmt]=(year,kind,url,source)
    with (root/'archive120/収録状況.csv').open(encoding='utf-8-sig') as f:
        archive={r[0]:[y for y,num in enumerate(r[4:],2021) if int(num)] for r in list(csv.reader(f))[1:]}
    total=len(files)
    cities=sum(c.startswith('132') for c in files)
    options=''.join(f'<option>{escape(p)}</option>' for p in dict.fromkeys(files[c][0] for c in sorted(files)))
    out=[towns(files),tokyo(),f'''<section id="public-records" aria-labelledby="public-title">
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
                parent=f' <a href="{escape(source)}" target="_blank" rel="noopener noreferrer">掲載元 ↗</a>' if source!=url else ''
                links.append(f'<div data-format="{fmt}"><a class="pr-file" href="{escape(url)}" target="_blank" rel="noopener noreferrer">{fmt}</a> <span>{escape(label)}</span>{parent}</div>')
            years=archive.get(c,[])
            coverage=''
            if years:
                span=f'{years[0]}～{years[-1]}' if len(years)>1 and len(years)==years[-1]-years[0]+1 else '・'.join(map(str,years))
                coverage=f'<a href="archive120/index.html?council={c}">本文検索 {span}年</a>'
            out.append(f'<article data-source-code="{c}"><div><small>{c}</small> <strong>{escape(name)}</strong></div><div>{"".join(links)}</div><div>{coverage}</div></article>')
        out.append('</div>')
    out.append('</section>\n<script src="assets/public-records.js?v=185"></script>')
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
    if 'href="#tokyo-cities"' not in s:
        s=s.replace('<a href="#public-records">全国の町村議会', '<a href="#tokyo-cities">東京都26市の公開状況を比較する</a>　<a href="#public-records">全国の町村議会')
    if 'href="#town-councils"' not in s:
        s=s.replace('<a href="#tokyo-cities">東京都26市','<a href="#town-councils">全国926町村の公開状況を見る</a>　<a href="#tokyo-cities">東京都26市')
    from council_overview import build as overview
    path.write_text(overview(s.split(start)[0]+start+'\n'+build()+'\n'+stop+s.split(stop)[1]))
