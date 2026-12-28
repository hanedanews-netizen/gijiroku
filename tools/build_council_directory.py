"""Build the same static council directory for the site and each distribution."""
from pathlib import Path
from collections import Counter
from html import escape
import csv, json, re

ROOT = Path(__file__).resolve().parents[1]
STYLE = """
#test-councils{color:#173d4a;scroll-margin-top:24px}
#test-councils [hidden]{display:none!important}
#test-councils a{color:#00665f;text-underline-offset:3px}
#test-councils .dir-tools{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:16px;background:#eaf3f1;border-radius:12px;margin:18px 0}
.dir-tools input,.dir-tools select,.dir-tools button{border:1px solid #95afa9;border-radius:6px;background:white;color:#153d45;font:inherit;padding:9px 12px;min-width:0;max-width:100%}
.dir-tools input{flex:1 1 220px}.dir-tools button{cursor:pointer}
#test-councils h3.dir-region{display:flex;align-items:center;gap:12px;font-size:20px;color:#153849;margin:26px 0 12px;border-left:4px solid #08736e;padding-left:12px}
.dir-region small{font-size:14px;font-weight:500;color:#49616e}
.dir-code{float:right;color:#51666b;letter-spacing:.06em;font-variant-numeric:tabular-nums}
#test-councils .dir-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,235px),1fr));gap:12px}
#test-councils .demo-card{display:flex;flex-direction:column;background:#fff;border:1px solid #cfdfdc;border-radius:10px;min-height:0;padding:16px;gap:6px}
#test-councils .prefecture{font-size:14px;color:#07685f;font-weight:bold}
#test-councils strong{font-size:21px;line-height:1.4;margin:0;color:#153849}
#test-councils .coverage{font-size:14px;margin:0 0 5px;color:#49616e}
#test-councils .meeting-kinds{display:grid;gap:3px;line-height:1.55;font-size:14px;color:#243e4b;margin-bottom:8px}
#test-councils .meeting-kinds b,#test-councils .coverage b{color:#00665f}
#test-councils .meeting-kinds span{overflow-wrap:anywhere}
.dir-links{display:flex;gap:6px 15px;flex-wrap:wrap;font-size:14px;border-top:1px solid #e1ebe8;padding-top:11px;margin-top:auto}
.dir-links a:first-child{font-weight:bold}
"""
SCRIPT = """
(()=>{
 const root=document.getElementById('test-councils'),q=root.querySelector('input'),pref=root.querySelector('select');
 const cards=[...root.querySelectorAll('[data-council]')],status=root.querySelector('output');
 const fold=s=>s.normalize('NFKC').replace(/\\s+/gu,'').toLowerCase();
 function apply(){
  const key=fold(q.value);let count=0;
  for(const card of cards){
   const area=card.querySelector('.prefecture').textContent;
   card.hidden=!!((pref.value&&pref.value!==area)||!fold(area+card.querySelector('strong').textContent+card.dataset.council+(card.querySelector('.meeting-kinds')?.textContent||'')).includes(key));
   if(!card.hidden)count++;
  }
  for(const group of root.querySelectorAll('[data-region]')){
   const visible=group.querySelectorAll('[data-council]:not([hidden])').length;
   group.hidden=!visible;
   group.querySelector('small').textContent=visible+'議会';
  }
  status.textContent=count?count+' / '+cards.length+'議会':'該当する議会がありません';
 }
 root.querySelector('button').onclick=()=>{q.value=pref.value='';apply();q.focus()};
 q.oninput=pref.onchange=apply;apply();
})();
"""

def directory(mode):
    registry=json.JSONDecoder().raw_decode((ROOT/'assets/council-registry.mjs').read_text().removeprefix('export default '))[0]
    options=re.findall(r'<option value="(\d{5})">',(ROOT/'update-demo/index.html').read_text())
    codes=sorted(registry['hosts'])
    if sorted(options)!=codes:
        raise ValueError('議会選択欄と登録台帳が一致しません')
    with (ROOT/'archive120/収録状況.csv').open(encoding='utf-8-sig') as f:
        header,*rows=csv.reader(f)
    if sorted(r[0] for r in rows)!=codes:
        raise ValueError('収録一覧と登録台帳が一致しません')
    rows.sort(key=lambda r:(int(r[0][:2]),int(r[0][2:])))
    kinds=json.loads((ROOT/'archive120/会議種別.json').read_text())
    if sorted(kinds)!=codes or any(not v or len(v)!=len(set(v)) for v in kinds.values()):
        raise ValueError('掲載議会と会議種別が一致しません')
    sizes=Counter(r[1] for r in rows)
    areas=list(sizes)
    options=''.join(f'<option>{escape(p)}</option>' for p in areas)
    intro={'demo':'各議会の更新体験と公式サイトを開けます。この無償配布版には会議録本文を含みません。',
           'list':'各議会の公式サイトを開けます。資料数は2021～2025年の収録分です。一部の会議は未収録です。'}.get(mode,
           '2021～2025年の収録年と資料数を表示しています。一部の会議は未収録です。<a href="archive120/index.html">収録済みの本文を横断検索</a>')
    if mode!='demo':
        intro+=' 掲載期間は本文がある年です。会議種別は資料名や本文で確認できたものを示し、すべての年に各種別がそろうとは限りません。'
    heading="全文検索対象" if mode=="site" else "掲載議会一覧"
    lines=[f'<section class="demo-section" id="test-councils" aria-labelledby="demo-title"><div id="trial-councils"><h2 id="demo-title">{heading}（全{len(codes)}議会）</h2>',
           f'<p>{intro}</p><p>都道府県コード順・各都道府県内は自治体コード順</p><div class="dir-tools"><input type="search" aria-label="議会名・都道府県・自治体コード" placeholder="議会名・都道府県・自治体コード"><select aria-label="都道府県"><option value="">全都道府県</option>{options}</select><button type="button">すべて表示</button><output aria-live="polite">{len(codes)} / {len(codes)}議会</output></div>']
    if mode!='demo':
        lines[-1]=lines[-1].replace('議会名・都道府県・自治体コード','議会名・都道府県・自治体コード・会議種別')
    current=None
    for code,pref,name,url,*counts in rows:
        if current!=pref:
            if current is not None:
                lines.append('</div></div>')
            current=pref
            lines.append(f'<div data-region="{code[:2]}"><h3 class="dir-region">{escape(pref)}<small>{sizes[pref]}議会</small></h3><div class="dir-grid">')
        if registry['areas'][code]!=[pref,name.removesuffix('議会')] or not url.startswith('https://'):
            raise ValueError(code)
        years=[int(y) for y,k in zip(header[4:],counts) if int(k)]
        span='・'.join(map(str,years))
        if len(years)>1 and years[-1]-years[0]+1==len(years):
            span=f'{years[0]}～{years[-1]}'
        info=''
        if mode!='demo':
            labels=''.join(f'<span>{escape(kind)}</span>' for kind in kinds[code])
            info=(f'<div class="coverage"><b>掲載期間</b> {span}年<br>計 {sum(map(int,counts)):,} 資料</div>'
                  f'<div class="meeting-kinds"><b>掲載内容</b>{labels}</div>')
        links=[]
        if mode in ('site','archive'):
            links.append(f'<a href="archive120/index.html?council={code}">会議録を検索</a>')
        if mode=='site' and (ROOT/code/'index.html').is_file():
            links.append(f'<a href="{code}/">議会別ページ</a>')
        if mode!='list':
            links.append(f'<a href="update-demo/index.html?council={code}">更新体験</a>')
        links.append(f'<a href="{escape(url)}" target="_blank" rel="noopener noreferrer">公式サイト ↗</a>')
        lines.append(f'<article class="demo-card" data-council="{code}"><div><span class="prefecture">{escape(pref)}</span><span class="dir-code">{code}</span></div><strong>{escape(name)}</strong>{info}<div class="dir-links">{"".join(links)}</div></article>')
    lines.append('</div></div></div></section><script>'+SCRIPT+'</script>')
    return '\n'.join(lines)

def home(mode):
    title='議事録検索システム無償提供プロジェクト'
    extras='' if mode=='list' else '<p><a href="registered/">登録した会議録一覧</a>　<a href="update-demo/">2026年の追加・更新体験</a></p>'
    script='' if mode=='list' else '<script type="module" src="assets/registered-nav.mjs"></script>'
    return f'''<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>掲載議会一覧｜{title}</title>
<style>*{{box-sizing:border-box}}body{{margin:0;background:#f5f8f7;font:16px/1.7 system-ui,sans-serif;color:#153849}}main{{max-width:1180px;margin:auto;padding:20px}}h1{{font-size:16px;color:#0a655f;margin:5px 0}}h2{{font-size:clamp(22px,4vw,31px);margin:14px 0 4px}}a{{color:#00665f}}{STYLE}</style></head>
<body><main><h1>{title}</h1>{extras}{directory(mode)}</main>{script}</body></html>'''

if __name__=='__main__':
    path=ROOT/'index.html'
    s=path.read_text()
    s=s[:s.index('<section class="demo-section" id="test-councils"')]+directory('site')+'\n'+s[s.index('</main>'):]
    s=re.sub(r'<style id="directory-style">.*?</style>\n','',s,flags=re.S)
    s=s.replace('</head>','<style id="directory-style">'+STYLE+'</style>\n</head>')
    s=s.replace('試験公開議会','掲載議会一覧').replace('新たに追加した九州・沖縄の40議会を見る','掲載議会一覧を見る').replace('href="#trial-councils"','href="#test-councils"')
    from council_overview import build, generate_groups
    generate_groups()
    path.write_text(build(s))
