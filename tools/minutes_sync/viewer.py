"""Render a council's bulletin-only library. Only the body packs live outside the page."""

from base64 import b64encode
import csv
from datetime import date
from hashlib import sha256
from html import escape
from io import StringIO
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

import zstandard


_FIELDS = {
    'date': '開催日', 'type': '区分', 'title': '会議名', 'origin': '原典形式',
    'url': '原典', 'source': '掲載元', 'size': '抽出文字数', 'speeches': '発言見出し候補数',
    'id': '資料ID', 'edition': '版', 'published': '速報掲載日', 'firstSeen': '速報初回確認日時',
    'promoted': '正式版反映日時', 'sourceMissing': '速報原典削除', 'delistedAt': '速報一覧削除確認日時',
}


SUPPLEMENT_EDITIONS={'委員会会議記録','一般質問・答弁','一般質問（掲載用）','正式版未確認','一般質問全文'}

def _public_catalog(rows, supplement=False):
    records = []
    seen = set()
    for row in rows:
        record = {key: row[key] for key in (*_FIELDS, 'pack') if key in row}
        if record['edition'] not in (SUPPLEMENT_EDITIONS | {'正式版'} if supplement else {'速報版','正式版'}):
            raise ValueError('版が不明です')
        if record['id'] in seen or not record['id']:
            raise ValueError('資料IDが未設定または重複しています')
        seen.add(record['id'])
        date.fromisoformat(record['date'])
        if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]*[.]bin', record['pack']):
            raise ValueError('本文ファイル名が不正です')
        for key in ('url', 'source'):
            if key == 'source' and not record.get(key):
                continue
            u = urlsplit(record[key])
            if u.scheme not in ('http', 'https') or not u.hostname or u.username is not None:
                raise ValueError('原典のURLが不正です')
        records.append(record)
    return sorted(records, key=lambda r: r['date'], reverse=True)


def _csv(records):
    def cell(value):
        if isinstance(value, str) and value.lstrip().startswith(('=', '+', '-', '@')):
            return "'" + value
        return value

    text = StringIO(newline='')
    writer = csv.writer(text, lineterminator='\r\n')
    writer.writerow(_FIELDS.values())
    for record in records:
        item = dict(record, sourceMissing='確認済み' if record.get('sourceMissing') else '')
        writer.writerow(cell(item.get(k, '')) for k in _FIELDS)
    return text.getvalue().encode('utf-8-sig')


def _compressed(raw):
    return b64encode(zstandard.ZstdCompressor(level=10).compress(raw)).decode('ascii')


def _asset(root, filename):
    text = (root / 'assets' / filename).read_text(encoding='utf8')
    if re.search(r'</(?:script|style)', text, re.I):
        raise ValueError('埋め込めないファイルです ' + filename)
    return text


# Keep the shared viewer's successful in-memory pack cache. A network error, a
# cached HTTP error or a wrong pack must not pin a stale response to this page.
_FETCH = """
async function fetchPack(path){
 const digest=digests[path.slice('data/'.length)];
 if(!Object.hasOwn(digests,path.slice('data/'.length)))throw Error('pack');
 for(const retry of [false,true]){
  try{
   const url=retry?path+'?retry='+Date.now():path;
   const response=await window.fetch(url,{cache:retry?'no-store':'no-cache'});
   if(!response.ok)throw Error(response.status);
   if(digest && window.crypto?.subtle){
    const bytes=await response.arrayBuffer();
    const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    if(Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('')!==digest)throw Error('pack mismatch');
    return new Response(bytes);
   }
   return response;
  }catch(e){if(retry)throw e}
 }
}
"""


def render(root: Path, code: str, name: str, rows: list[dict], *, supplement=False, notice='') -> str:
    """Return HTML for <code>/bulletins.html, leaving the source tree untouched."""
    if not re.fullmatch('[0-9]{5}', code):
        raise ValueError('自治体コードが不正です')
    council = escape(name if name.endswith('議会') else name + '議会')
    records = _public_catalog(rows,supplement)
    data = _compressed(json.dumps(records, ensure_ascii=False, separators=(',', ':')).encode())
    csv_data = _compressed(_csv(records))
    digests = {}
    for filename in sorted({r['pack'] for r in records}):
        file = root / code / 'data' / filename
        digests[filename] = sha256(file.read_bytes()).hexdigest() if file.is_file() else ''
    script = _asset(root, 'meeting-library.js').replace('市議会の速報一覧', '議会の速報一覧')
    if supplement:
        # Supplemental material may be partial or of unknown editorial status.
        # The data table and reader must agree on its label.
        script=script.replace("if(!draft&&m.edition!=='正式版')return null;", "if(!m.edition)return null;")
        script=script.replace("label.textContent=draft?'速報版（校正前）':'正式版';","label.textContent=m.edition;")
    link = next((m.get('source') for m in records if m.get('source') and m['source'] != m['url']), '')
    origin = (f'<a href="{escape(link)}" rel="noopener noreferrer" target="_blank">掲載元を開く ↗</a>'
              if link else '')
    page = f"""<!doctype html>
<html lang="ja"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{council}｜会議録の速報版と正式版</title>
<link rel="icon" href="../favicon.svg" type="image/svg+xml">
<style>
{_asset(root, 'transcript-views.css')}
{_asset(root, 'meeting-library.css')}
.edition-info{{display:flex;align-items:center;gap:4px 16px;flex-wrap:wrap;margin:8px 0;color:#455f69;font-size:14px}}
.edition-info b{{background:#e0f2ee;color:#145851;border-radius:5px;padding:2px 8px}}
.edition-info.draft b{{background:#fff1cc;color:#734205}}
.edition-info .missing{{font-weight:700;color:#873d0b}}
.row strong,.edition-info span{{min-width:0;overflow-wrap:anywhere}}
</style></head><body>
<header class="mast"><div><a href="../#all-councils">← 全国の議会一覧</a><span>{code}　／　非公式</span></div></header>
<main>
<h1>{council}の会議録</h1>
<p>このページでは速報版として収録した会議だけを検索できます。正式版に切り替えた会議も含みます。会議の一部を掲載している場合は会議名に明記しています。</p>
<p class="lead" id="summary"></p>
<div class="periods">
<section><h2>速報版 <small id="draftCount"></small></h2>
<p id="draftPeriod"></p>
<p>速報版は校正前の資料で、発言内容や表記が変わる場合があります。速報掲載日は議会が公表した日付、初回確認は当サイトが初めて確認した日時です。</p></section>
<section><h2>正式版に更新した会議 <small id="officialCount"></small></h2>
<p id="officialPeriod"></p>
<p>同じ会議の正式版を確認できたら差し替えます。照合中は保存した速報版を表示します。開催日の範囲内にも未収録の会議があります。</p></section>
</div>
<p>空白で区切るとすべての語を含む会議を検索します。本文は10種類の表示形式から選べます。</p>
<form id="filter">
<label>開催年<select id="year"><option value="">すべての年</option></select></label>
<label>会議種別<select id="kind"><option value="">すべての会議</option></select></label>
<label class="query"><span id="scope">会議名・日付・全文検索</span><input id="query" type="search" placeholder="例　学校 給食"></label>
<button>検索</button><button type="reset">解除</button>
</form>
<noscript>検索と本文の閲覧にはJavaScriptが必要です。</noscript>
<div class="counts"><strong id="count" aria-live="polite"></strong><a download="sources.csv" id="csv">原典台帳 CSV ↓</a></div>
<div id="items"></div>
<button id="more" hidden>さらに30件を表示</button>
<footer>出典　{council}が公開した会議録。{origin}　各資料の原典と掲載元は原典台帳で確認できます。</footer>
</main>
<dialog id="reader" aria-labelledby="meeting">
<div class="actions"><button id="close">閉じる</button><select id="mode" aria-label="表示形式"></select><a id="source" target="_blank" rel="noopener noreferrer">原典 ↗</a><button id="back">前へ</button><output id="position"></output><button id="next">次へ</button></div>
<div class="page"><h2 id="meeting"></h2><p id="notice"></p><div id="body" class="hdi-common-view"></div></div></dialog>
<!-- meeting-bundle -->
<script>{_asset(root, 'transcript-views.js')}</script>
<script>{_asset(root, 'fzstd.js')}</script>
<script>
'use strict';
const unpackMinutes=s=>fzstd.decompress(Uint8Array.from(atob(s),c=>c.charCodeAt(0)));
const meetings=JSON.parse(new TextDecoder().decode(unpackMinutes('{data}')));
const csvLink=document.getElementById('csv');
csvLink.href=URL.createObjectURL(new Blob([unpackMinutes('{csv_data}')],{{type:'text/csv;charset=utf-8'}}));
const digests={json.dumps(digests)};
{_FETCH}
((fetch)=>{{
{script}
}})(fetchPack);
</script>
<!-- /meeting-bundle -->
</body></html>
"""

    if supplement:
        if not records or any(row.get('promoted') for row in records):
            raise ValueError('追加収録分には速報版・移行履歴を含めません')
        page=page.replace('会議録の速報版と正式版','追加収録した会議録')
        start=page.index('<p>このページでは')
        end=page.index('<p>空白で区切ると',start)
        period=records[-1]['date']+' ～ '+records[0]['date'] if len(records)>1 else records[0]['date']
        intro=escape(notice) if notice else '追加収録した会議録の本文を検索できます。複数日分をまとめた資料は初日を表示しています。'
        page=page[:start]+f"""<p>{intro}</p><p>収録資料の日付　{period}。期間中でも未収録の会議があります。</p>
<p class="lead" id="summary"></p>
"""+page[end:]
        page=page.replace('開催日別 ','資料 ')
    return page
