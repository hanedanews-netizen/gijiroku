"""Display confirmed bulletins once per council and expose the complete survey."""
import csv
import io
import json
import re
from urllib.parse import urlsplit
from base64 import b64encode
from collections import Counter
from html import escape
from .register import REGISTRY, LIBRARIES, LABEL, FOLDER
from .routes import timings

SUPPLEMENT=FOLDER/'supplement.json'

def additions(root):
    return json.loads((root/SUPPLEMENT).read_text()) if (root/SUPPLEMENT).exists() else {}

def supplemental_card(block,code,docs,source):
    block=re.sub(r'<small data-addition>.*?</small>|<a data-library="additional".*?</a>','',block)
    if not docs:return block
    dates=sorted(m['date'] for m in docs)
    period=dates[0]+(' ～ '+dates[-1] if dates[0]!=dates[-1] else '')
    kinds='、'.join(sorted(set(m['type'] for m in docs)))
    editions={m['edition'] for m in docs}
    # Keep the dated survey files unchanged. Use the latest evidence on live cards.
    if 'data-kind="判定保留"' in block and '正式版' in editions:
        block=block.replace('判定保留','会議録PDFを確認')
        block=re.sub(r'<small>[^<]*(会議録本文の公開方法は未確認|公開形式を確認中です)。</small>','',block)
        block=block.replace('data-kind="会議録PDFを確認"','data-kind="会議録PDFを確認" data-addition-source')
    if 'data-addition-source' in block:
        sample=max(docs,key=lambda d:d['date'])
        links=f'<a href="{escape(source)}" target="_blank" rel="noopener noreferrer">会議録掲載元</a>'
        links+=f' <a href="{escape(sample["url"])}" target="_blank" rel="noopener noreferrer">PDF {escape(sample["date"])}</a>'
        if source.startswith('http://'):
            # Retain the municipality's own HTTPS gateway to the council website.
            gateway=re.search(r'<a href="https://[^"]+"[^>]*>公式サイト</a>',block)
            if gateway:links=gateway[0]+' '+links
        block=block[:block.rindex('</div><div>')]+'</div><div>'+links+'</div></article>'
    def flags(m):
        values=m[1].split()
        if 'data-addition-source' in block:
            values=[x for x in values if x!='pending']+['file','pdf']
        return 'data-features="'+' '.join(dict.fromkeys(values+['pages','archive']))+'"'
    block=re.sub(r'data-features="([^"]*)"',flags,block)
    cond='　正式版かどうか未確認' if '正式版未確認' in editions else ''
    caption=f'<small data-addition>追加収録　{escape(period)}　{escape(kinds)}　{len(docs)}資料{cond}</small>'
    block=block.replace('公式サイトで公開状況を確認できます。','').replace('<small>再調査で公式PDFを取得。</small>','')
    if editions-{'正式版'}:
        block=re.sub(r'<small>[^<>]{0,100}(?:開催年は未確認|再質問までの収録は未確認|答弁を収録したPDF)。</small>','',block)
    i=block.rindex('</div><div>')
    link=f'<a data-library="additional" href="{code}/minutes.html">追加収録分を全文検索</a>'
    return block[:i]+caption+block[i:].replace('</div></article>',link+'</div></article>')

def schedule(root,code,item):
    lines=[]
    for guide in item.get('guidance',[]):
        note='、'.join(k+guide[f] for f,k in [('draft','速報は'),('formal','正式版は')] if guide[f])
        lines.append(f'<a href="{escape(guide["url"])}" rel="noopener" target="_blank">{escape(guide["type"])}の目安 ↗</a>　{escape(note)}')
    if item['status']=='yes':
        if code=='13204':state=json.loads((root/FOLDER/'mitaka.json').read_text())
        else:state=json.loads((root/LIBRARIES/(code+'.json')).read_text())['state']
        check=item.get('formalReview')
        if check and state.get('lastFormalCheck','')<check['at']:
            lines.append(escape(check['at'][:10]+'　速報'+str(check['count'])+'件を確認。正式版の検索先はHTTP '+str(check['http'])+'のため照合を継続。'))
        groups=timings(library(root,code),state['records'])
        notices={(v.get('published'),v.get('publishedSource')) for v in state['records'].values()
                 if v.get('published') and v.get('publishedSource','').startswith('https://')}
        for day,url in sorted(notices,reverse=True)[:3]:
            lines.append(f'<a href="{escape(url)}" rel="noopener" target="_blank">{escape(day)}の速報掲載告知 ↗</a>')
        for kind,summary in sorted(groups.items()):
            facts=[]
            for key,label in [('draft','速報掲載'),('formal','正式掲載')]:
                metric=summary[key]
                if metric['n']:facts.append(f"{label}まで中央値{metric['median']:g}日（{metric['n']}資料）")
            if facts:lines.append(escape(kind+'　'+'、'.join(facts)))
    return '<br>'.join(lines)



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
    extra=additions(root)
    seen=set()
    def card(m):
        code,block=m[1],m[0]
        if code in seen:raise ValueError(code)
        seen.add(code)
        if code not in info:return block
        block=supplemental_card(block,code,extra.get(code),info[code]['source'])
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


REVIEW_GROUPS={'location':'会議録掲載先の再調査','formal':'正式版の再確認','maintenance':'計画メンテナンスの告知を確認'}

def review_fields(item):
    """Retain the date of the last manual review independently of daily checks."""
    batch=item.get('reviewBatch')
    if not batch:return '', ['', '', '', '', '', ''], ''
    kind=batch['kind']
    if kind not in ('location','formal'):raise ValueError('invalid review group')
    groups=[kind]
    end=batch.get('maintenanceEnd','')
    if end:groups.append('maintenance')
    url=batch.get('evidence','')
    if url:
        ref=urlsplit(url)
        if (ref.scheme not in ('https','http') or not ref.hostname or ref.username is not None
                or re.search(r'[\s\\]',url)):raise ValueError('invalid review source')
    note=batch['note']
    when=batch['at']
    n=batch['locations']
    label=REVIEW_GROUPS[kind]
    lines=[f'<small>{escape(when[:10])}　{label}（{n}か所）</small>']
    if url and url!=item['source']:
        caption='正式版の確認先' if kind=='formal' else '確認資料・関連ページ'
        lines.append(f'<a href="{escape(url)}" rel="noopener" target="_blank">{caption} ↗</a>')
    if end:
        lines.append(f'<small>告知時のメンテナンス終了予定　{escape(end)}</small>')
    if note and note!=item['detail']:
        lines.append('<small>'+escape(note)+'</small>')
    return ' '.join(groups), [label,when,n,note,url,end], '<br>'.join(lines)


def report(root):
    data=summary(root,json.loads((root/REGISTRY).read_text()))
    extra=additions(root)
    table=[]
    stream=io.StringIO()
    writer=csv.writer(stream)
    columns=['自治体コード','都道府県','議会名','調査結果','掲載内容・備考','速報資料数','正式移行数','初回調査の取得ページ数','調査日時（日本時間）','公式確認先','検索ページ','追加収録数','追加収録検索','公式案内の目安と出典']
    columns+=['再調査の対象','再調査日時（日本時間）','再調査の確認先数','再調査時の記録','再調査の出典','告知時のメンテナンス終了予定（日本時間）']
    groups=Counter()
    writer.writerow(columns)
    for r in data:
        code=r['code']
        addition=len(extra.get(code,[]))
        membership,fields,detail=review_fields(r)
        groups.update(membership.split())
        extra_link=f'{code}/minutes.html' if addition else ''
        guide=' | '.join(' '.join([i['type'],'速報',i['draft'] or '未確認','正式',i['formal'] or '未確認',i['url']]) for i in r.get('guidance',[]))
        writer.writerow([r['code'],r['area'],r['name'],LABEL[r['status']],r['detail'],r['draft'],r['final'],
                         r['pages'],r['checked'],r['source'],'https://hanedanews.com/gijiroku/'+r['link'] if r['link'] else '',addition,
                         'https://hanedanews.com/gijiroku/'+extra_link if extra_link else '',guide]+fields)
        target=f'<a href="../{r["link"]}">検索する</a>' if r['link'] else '—'
        if addition:target=f'<a href="../{extra_link}">追加収録 {addition}資料を検索</a>' if not r['link'] else target+f'<br><a href="../{extra_link}">追加収録 {addition}資料を検索</a>'
        timing=schedule(root,code,r)
        if not r['source'].startswith(('https://','http://')):raise ValueError('invalid source')
        table.append(f"""<tr data-status="{r['status']}" data-review="{membership}"><td>{r['code']}　{escape(r['area'])}<br><b>{escape(r['name'])}</b></td>
<td>{LABEL[r['status']]}<br><small>{escape(r['detail'])}{('<br>'+timing) if timing else ''}</small></td><td>{r['draft']} ／ {r['final']}<br>{target}</td>
<td><a href="{escape(r['source'])}" rel="noopener" target="_blank">公式サイト ↗</a><br>{detail or '<small>'+escape(r['checked'][:10])+'</small>'}</td></tr>""")
    options=''
    count=Counter(r['status'] for r in data)
    for key,num in count.items():
        options+=f'<option value="{key}">{LABEL[key]}（{num}議会）</option>'
    filters=''.join(f'<option value="{key}">{label}（{groups[key]}議会）</option>'
                    for key,label in REVIEW_GROUPS.items() if groups[key])
    payload=b64encode(stream.getvalue().encode('utf-8-sig')).decode()
    doc=f"""<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>会議録の速報版　公開状況調査</title><link rel="icon" href="../favicon.svg">
<style>body{{margin:2em auto;padding:0 5%;max-width:1050px;color:#153249;background:#f8fbfd;font:16px/1.8 system-ui,sans-serif}}h1{{font-size:clamp(23px,4vw,32px)}}a{{color:#076b72}}form{{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin:1.3em 0}}input,select{{font:inherit;background:white;max-width:100%;padding:8px;border-radius:5px;border:1px solid #98aebc}}table{{border-collapse:collapse;width:100%;background:white}}td,th{{overflow-wrap:anywhere;text-align:left;padding:12px;border-bottom:1px solid #cedfe3}}th{{color:white;background:#16495a}}small{{color:#486674}}@media(max-width:660px){{tr:not([hidden]){{display:grid;grid-template-columns:1fr 1fr}}tr{{border-bottom:3px solid #bdd7dc}}td,th{{font-size:14px;padding:9px}}}}</style>
<a href="../#all-councils">← 掲載議会一覧</a><h1>会議録の速報版　公開状況調査</h1>
<p>全{len(data):,}議会の公式ページを調べました。「速報版」には、未定稿など校正前に公開される会議録を含みます。採決結果、議会だより、録画の速報は対象外です。</p>
<p>「確認範囲で速報の記載なし」は、調査したページに記載が見当たらなかったことを示します。過去の掲載や今回確認できなかったページでの公開の可能性があります。府中市など、分割された資料で対応が一意に決まらない場合は自動で置き換えません。</p>
<p>毎日1回、速報版が掲載されたままでも正式な会議録を確認します。同じ会議の正式本文を特定できるまで保存済みの速報版を残します。数値は資料単位で、複数日分をまとめたものや会議の一部だけを掲載したものがあります。</p>
<p>掲載時期の目安は各議会の公式案内によります。実績は会議ごとの掲載日が公表された資料だけを集計し、当サイトの初回確認日は掲載日として扱いません。「追加収録」には一般質問だけを公開した資料や、正式版かどうかを確認できない原典を含みます。各検索ページに範囲を明記しています。</p>
<a id="download" download="速報版公開状況.csv">全件の調査結果をCSVでダウンロード</a>
<form onsubmit="return false"><input type="search" aria-label="議会を検索" placeholder="議会名・都道府県・コード"><select id="result" aria-label="調査結果"><option value="">すべての結果</option>{options}</select><select id="review" aria-label="再調査の対象"><option value="">全ての調査対象</option>{filters}</select><output aria-live="polite">{len(data)}議会</output></form>
<table><thead><tr><th>自治体・議会</th><th>調査結果</th><th>速報 ／ 正式移行</th><th>出典・調査日</th></tr></thead><tbody>{''.join(table)}</tbody></table>
<script>const select=document.getElementById("result"),review=document.getElementById("review"),input=document.querySelector("input");
document.getElementById('download').href=URL.createObjectURL(new Blob([Uint8Array.from(atob('{payload}'),c=>c.charCodeAt(0))],{{type:'text/csv;charset=utf-8'}}));
function filter(){{let n=0;for(const r of document.querySelectorAll('tbody tr')){{r.hidden=!!((select.value&&select.value!==r.dataset.status)||(review.value&&!r.dataset.review.split(' ').includes(review.value))||!r.cells[0].textContent.includes(input.value.trim().normalize('NFKC')));if(!r.hidden)n++}}document.querySelector('output').textContent=n+'議会'}}
const group=new URLSearchParams(location.search).get('review');
if([...review.options].some(o=>o.value===group))review.value=group;
input.oninput=select.onchange=filter;
review.onchange=()=>{{
 const url=new URL(location.href);
 if(review.value)url.searchParams.set('review',review.value);else url.searchParams.delete('review');
 if(location.protocol==='https:'||location.protocol==='http:')history.replaceState(null,'',url);
 filter()
}};
filter();</script></html>"""
    (root/'assets/bulletin-survey.html').write_text(doc)
