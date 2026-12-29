"""Display confirmed bulletins once per council and expose the complete survey."""
import csv
import io
import json
import re
from base64 import b64encode
from collections import Counter
from html import escape
from .register import REGISTRY, LIBRARIES, LABEL


def library(root,code):
    if code=='13204':
        rows=json.loads((root/'13204/catalog.js').read_text()[15:-2])
        return [r for r in rows if r.get('edition')]
    file=root/LIBRARIES/(code+'.json')
    return json.loads(file.read_text())['rows'] if file.exists() else []

def summary(root,registry):
    rows=[]
    for code,item in registry.items():
        docs=library(root,code)
        n=sum(m['edition']=='速報版' for m in docs)
        link=('13204/' if code=='13204' else code+'/bulletins.html') if docs else ''
        rows.append(dict(item,code=code,link=link,draft=n,final=len(docs)-n))
    return rows


def refresh(root,html):
    """Also applied when regenerating the top page with council_overview."""
    data=summary(root,json.loads((root/REGISTRY).read_text()))
    info={v['code']:v for v in data}
    seen=set()
    def card(m):
        code,block=m[1],m[0]
        if code in seen:raise ValueError(code)
        seen.add(code)
        if code not in info:return block
        v=info[code]
        block=re.sub(r'<small data-bulletin>.*?</small>','',block,flags=re.S)
        block=re.sub(r'<a data-library="bulletin".*?</a>','',block)
        block=re.sub(r'data-features="([^"]*)"',lambda a:'data-features="'+' '.join(x for x in a[1].split() if x not in ('drafts','draftinfo'))+'"',block)
        if v['status'] not in ('yes','notice','review'):return block
        flags='draftinfo'+(' drafts' if v['link'] else '')
        block=re.sub(r'data-features="([^"]*)"',lambda a:'data-features="'+a[1]+' '+flags+'"',block)
        if v['link']:
            text=f"速報版 {v['draft']}件"
            if v['final']:text+=f"／正式版に移行 {v['final']}件"
            if code!='13204':
                link=f'<a data-library="bulletin" href="{v["link"]}">速報版・移行後の会議録を検索</a>'
                block=block.replace('</div></article>',link+'</div></article>')
        else:
            text=LABEL[v['status']]
        if code!='13204':
            detail=v['detail']
            if code=='07303':
                detail+='。正式版の照合は原典確認待ち'
            caption=f'<small data-bulletin>{text}　{escape(detail)}</small>'
            i=block.rindex('</div><div>')
            block=block[:i]+caption+block[i:]
        # Keep the historical source ledger as-is. Do not send readers to a deleted sample.
        if v['link'] and code!='13204':
            docs=library(root,code)
            live=next((r for r in docs if r['edition']=='速報版' and not r.get('sourceMissing') and not r.get('delistedAt')),None)
            url=live['url'] if live else v['source']
            label=live['date']+' '+live['title'] if live else '速報版の掲載ページ'
            block=re.sub(r'(<a data-format="PDF" class="pr-file" href=")[^"]+("[^>]*>)PDF [^<]*</a>',
                         lambda a:a[1]+escape(url)+a[2]+'PDF '+escape(label)+'</a>',block)
        return block
    html=re.sub(r'<article data-listed="(\d{5})".*?</article>',card,html,flags=re.S)
    if set(info)-seen:raise ValueError('directory mismatch')
    n=sum(bool(v['link']) for v in data)
    total=sum(v['draft'] for v in data)
    banner=(f'<p id="bulletin-summary"><b>会議録の速報版</b>　{n}議会で速報版と移行後の記録を検索できます。'
            f'現在の速報版は{total:,}件です。校正前の資料や一部だけを収録した資料を含みます。'
            f'　<a href="assets/bulletin-survey.html">全{len(data):,}議会の調査結果・原典を確認</a></p>')
    html=re.sub(r'<p id="bulletin-summary">.*?</p>','',html)
    html=html.replace('<details class="downloads">',banner+'<details class="downloads">',1)
    html=re.sub(r'<option value="(?:drafts|draftinfo)">[^<]+</option>','',html)
    options='<option value="drafts">速報版の検索ページあり</option><option value="draftinfo">速報版の公開案内あり</option>'
    return html.replace('<option value="archive">',options+'<option value="archive">',1)


def report(root):
    data=summary(root,json.loads((root/REGISTRY).read_text()))
    table=[]
    stream=io.StringIO()
    writer=csv.writer(stream)
    columns=['自治体コード','都道府県','議会名','調査結果','掲載内容・備考','速報資料数','正式移行数','初回調査の取得ページ数','調査日時（日本時間）','公式確認先','検索ページ']
    writer.writerow(columns)
    for r in data:
        writer.writerow([r['code'],r['area'],r['name'],LABEL[r['status']],r['detail'],r['draft'],r['final'],
                         r['pages'],r['checked'],r['source'],'https://hanedanews.com/gijiroku/'+r['link'] if r['link'] else ''])
        target=f'<a href="../{r["link"]}">検索する</a>' if r['link'] else '—'
        if not r['source'].startswith(('https://','http://')):raise ValueError('invalid source')
        table.append(f"""<tr data-status="{r['status']}"><td>{r['code']}　{escape(r['area'])}<br><b>{escape(r['name'])}</b></td>
<td>{LABEL[r['status']]}<br><small>{escape(r['detail'])}</small></td><td>{r['draft']} ／ {r['final']}<br>{target}</td>
<td><a href="{escape(r['source'])}" rel="noopener" target="_blank">公式サイト ↗</a><br><small>{r['checked'][:10]}</small></td></tr>""")
    options=''
    count=Counter(r['status'] for r in data)
    for key,num in count.items():
        options+=f'<option value="{key}">{LABEL[key]}（{num}議会）</option>'
    payload=b64encode(stream.getvalue().encode('utf-8-sig')).decode()
    doc=f"""<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>会議録の速報版　公開状況調査</title><link rel="icon" href="../favicon.svg">
<style>body{{margin:2em auto;padding:0 5%;max-width:1050px;color:#153249;background:#f8fbfd;font:16px/1.8 system-ui,sans-serif}}h1{{font-size:clamp(23px,4vw,32px)}}a{{color:#076b72}}form{{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:1.3em 0}}input,select{{font:inherit;background:white;max-width:100%;padding:8px;border-radius:5px;border:1px solid #98aebc}}table{{border-collapse:collapse;width:100%;background:white}}td,th{{text-align:left;padding:12px;border-bottom:1px solid #cedfe3}}th{{color:white;background:#16495a}}small{{color:#486674}}@media(max-width:660px){{tr:not([hidden]){{display:grid;grid-template-columns:1fr 1fr}}tr{{border-bottom:3px solid #bdd7dc}}td,th{{font-size:14px;padding:9px}}}}</style>
<a href="../#all-councils">← 掲載議会一覧</a><h1>会議録の速報版　公開状況調査</h1>
<p>全{len(data):,}議会の公式ページを調べました。「速報版」には、未定稿など校正前に公開される会議録を含みます。採決結果、議会だより、録画の速報は対象外です。</p>
<p>「確認範囲で速報の記載なし」は、調査したページに記載が見当たらなかったことを示します。過去の掲載や今回確認できなかったページでの公開の可能性があります。国見町は公式検索の応答を確認できず、正式版との自動照合は未検証です。府中市など、分割された資料で対応が一意に決まらない場合は自動で置き換えません。</p>
<p>速報版の削除後は同じ会議の正式版を照合し、確認できるまで保存済みの速報版を残します。数値は資料単位で、複数日分をまとめたものや会議の一部だけを掲載したものがあります。</p>
<a id="download" download="速報版公開状況.csv">全件の調査結果をCSVでダウンロード</a>
<form onsubmit="return false"><input type="search" aria-label="議会を検索" placeholder="議会名・都道府県・コード"><select aria-label="調査結果"><option value="">すべての結果</option>{options}</select><output aria-live="polite">{len(data)}議会</output></form>
<table><thead><tr><th>自治体・議会</th><th>調査結果</th><th>速報 ／ 正式移行</th><th>出典・調査日</th></tr></thead><tbody>{''.join(table)}</tbody></table>
<script>const select=document.querySelector("select"),input=document.querySelector("input");
document.getElementById('download').href=URL.createObjectURL(new Blob([Uint8Array.from(atob('{payload}'),c=>c.charCodeAt(0))],{{type:'text/csv;charset=utf-8'}}));
function filter(){{let n=0;for(const r of document.querySelectorAll('tbody tr')){{r.hidden=!!((select.value&&select.value!==r.dataset.status)||!r.cells[0].textContent.includes(input.value.trim().normalize('NFKC')));if(!r.hidden)n++}}document.querySelector('output').textContent=n+'議会'}}
input.oninput=select.onchange=filter;</script></html>"""
    (root/'assets/bulletin-survey.html').write_text(doc)
