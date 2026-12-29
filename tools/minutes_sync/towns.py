"""Town council bulletins. Keep multipage meetings together, keyed by their first sitting."""
from datetime import date
from hashlib import sha256
import re
import subprocess
import time
from urllib.error import HTTPError
from urllib.parse import parse_qs, urldefrag, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from lxml import html

if __package__:
    from .prompt import _compact, _DATE, _iso, split_publication
else:
    from prompt import _compact, _DATE, _iso, split_publication

SOURCES = {
    '01610': 'https://www.shinhidaka-hokkaido.jp/gikai/detail/00000185.html',
    '04323': 'https://www.town.shibata.miyagi.jp/index.cfm/82,45463,169,297,html',
    '07303': 'https://www.town.kunimi.fukushima.jp/site/gikai/7559.html',
    '17361': 'https://www.town.tsubata.lg.jp/page/1738.html',
}
_NAMES = {'01610': '新ひだか町', '04323': '柴田町', '07303': '国見町', '17361': '津幡町'}
_DBSR = 'https://www.town.shibata.miyagi.dbsr.jp/index.php/'
_DBSR_HOSTS = {'www.city.musashino.tokyo.dbsr.jp', 'www.city.fuchu.tokyo.dbsr.jp',
               'www.city.koganei.tokyo.dbsr.jp', urlsplit(_DBSR).netloc}
_DRAFT = '（速報版）'
_PRELIMINARY = re.compile(r'速報|未定稿|暫定版|仮会議録|未校正|校正前|未確定版|不確定原稿')
_YEAR = re.compile(r'(令和|平成)(元|\d+)年')
# Kunimi publishes only the year on the list. Keep new PDFs for the subsequent fetch.
_pending = {}


def _safe(url, source):
    parts = urlsplit(url)
    if parts.scheme != 'https' or parts.netloc != urlsplit(source).netloc or '\\' in url:
        raise ValueError(f'公式サイト外へのリンク: {url}')
    return url


class _SameSite(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, _safe(newurl, req.full_url))


def _read(url, headers=None, *, limit=4*1024*1024):
    if urlsplit(url).scheme!='https' or urlsplit(url).netloc not in _DBSR_HOSTS.union(
            urlsplit(src).netloc for src in [*SOURCES.values(), _KUNIMI]):
        raise ValueError(f'未登録の原典: {url}')
    req = Request(url, headers={'User-Agent': 'HanedaNews-Council-Minutes/1.0 (+https://hanedanews.com/gijiroku/)', **(headers or {})})
    with build_opener(_SameSite()).open(req, timeout=35) as response:
        _safe(response.url, url)
        data = response.read(limit+1)
        if (response.status != 200 or len(data) > limit or
                len(data) != int(response.headers.get('Content-Length', len(data)))):
            raise ValueError(f'原典の応答が不完全: {url}')
        return data, response.headers


def _document(url):
    data, _ = _read(url, limit=16*1024*1024)
    try:
        source = data.decode('utf-8-sig')
    except UnicodeDecodeError:
        source = data.decode('cp932')
    return html.fromstring(re.sub(r'<\?xml[^>]*>', '', source))


def _year(text):
    m = _YEAR.search(text)
    if not m:
        raise ValueError(f'年が不明: {text}')
    return (2018 if m[1]=='令和' else 1988) + int(m[2].replace('元','1'))


def _row(code, when, title, url, *, draft=True, source=None):
    kind = next(('本会議・'+w for w in ('臨時会','定例会') if w in title), '本会議')
    return dict(date=when, title=title+(_DRAFT if draft else ''), type=kind, url=url,
                source=source or SOURCES[code], origin='PDF' if urlsplit(url).path.lower().endswith('.pdf') else '公式HTML',
                published='')


def _kunimi(text):
    # Some older PDFs start with a notice of convocation, which predates the sitting.
    head = _compact(text[:3400])
    day = re.search(r'第1号\((\d+)月(\d+)日', head)
    meeting = re.search(r'第(\d+)回.{0,15}?(臨時会|定例会)', head[:150])
    if not day or not meeting or '国見町議会' not in head[:120]:
        raise ValueError('国見町会議録の第1号を確認できません')
    month = int(day[1])
    opening = re.search(r'((?:令和|平成)(?:元|\d+)年\d+月\d+日)(?:再開|開会)', head[:250])
    when = date(_year(opening[1] if opening else head[:80]), month, int(day[2])).isoformat()
    if opening and _iso(_DATE.search(opening[1])) != when:
        raise ValueError('国見町会議録の表紙と第1号の開催日が不一致')
    return when, f'第{int(meeting[1])}回{meeting[2]}（{month}月）'


def _listed(code, doc, *, years=None, known=None, cache=None, source=None):
    draft = years is None
    source = _safe(source or SOURCES[code], SOURCES[code])
    if _NAMES[code] not in _compact(doc.text_content()) or '会議録' not in doc.text_content():
        raise ValueError(f'{code} 会議録一覧を確認できません')
    old = {r['url']: r for r in known or []}
    wanted = {r['date'][:7] for r in known or []}
    rows = []
    still_marked = set()
    for a in doc.xpath('//a[@href]'):
        url = urldefrag(urljoin(source, a.get('href').strip())).url
        label = _compact(a.text_content())
        heading = a.xpath('preceding::h2[1]')
        section = _compact(heading[0].text_content()) if heading else ''
        marked = bool(_PRELIMINARY.search(section + label))
        if not draft and marked:
            still_marked.add(url)
            continue
        if not urlsplit(url).path.lower().endswith('.pdf'):
            if (not draft and code == '01610' and '/gikai/kaigiroku/' in url
                    and _YEAR.search(section) and _year(section) in years
                    and re.search('定例会|臨時会',label)):
                month = re.search(r'(\d+)月',label)
                if wanted and month and f'{_year(section)}-{int(month[1]):02d}' not in wanted:
                    continue
                rows.extend(_hidaka_finals(_safe(url.replace('http://','https://',1),source), _year(section), label))
            continue
        _safe(url, source)
        label, published = split_publication(label)
        if code == '04323':
            if not draft or '会議録速報版' not in section:
                continue
            match = _DATE.search(label)
            if not match:
                raise ValueError(f'柴田町の開催日不明: {label}')
            when = _iso(match)
            title = f'{int(when[5:7])}月会議'
        elif code == '17361':
            if draft != marked or '津幡町議会' not in label:
                continue
            if not draft and (not _YEAR.search(section) or _year(section) not in years):
                continue
            m = _DATE.search(_compact(a.tail or ''))
            month = re.search(r'(\d+)月会議',label)
            if not m or not month or int(month[1]) != int(m['month']):
                raise ValueError(f'津幡町の開催日不明: {label}')
            when, title = _iso(m), f'{int(month[1])}月会議'
        elif code == '01610':
            if draft != marked or not re.search('定例会|臨時会',label):
                continue
            m = re.search(r'(\d+)月(定例会|臨時会)\(第(\d+)回\)(?:(\d+)日目)?[◆・]?(\d+)日',label)
            if not m:
                raise ValueError(f'新ひだか町の会議名不明: {label}')
            when = date(_year(section), int(m[1]), int(m[5])).isoformat()
            title = f'第{int(m[3])}回{m[2]}' + (f'（第{int(m[4])}日目）' if m[4] else '')
        else:
            # The bulletin page also links three records without a preliminary label.
            if not draft or '速報版' not in label or '会議録' not in label:
                continue
            if url in old:
                when, title = old[url]['date'], old[url]['title'].removesuffix(_DRAFT)
            else:
                data = (cache or {}).get(url)
                if not data:
                    time.sleep(1)
                    data = _pdf(url)
                when, title = _kunimi(data[0])
                _pending[url] = data
            number = re.search(r'第(\d+)回', label)
            if not number or not when.startswith(str(_year(label))) or not title.startswith(f'第{int(number[1])}回'):
                raise ValueError(f'国見町の会議回次が不一致: {label}')
        if not draft and int(when[:4]) not in years:
            continue
        row = _row(code, when, title, url, draft=draft, source=source)
        row['published']=published
        if code=='07303' and url in _pending:
            _verify(code,row,_pending[url][0])
        if row not in rows:
            rows.append(row)
    if draft and not rows:
        no_drafts = re.search(r'(?:現在|ただいま).{0,45}(?:ありません|ございません|掲載していません)',_compact(doc.text_content()))
        # These pages contain both editions. An all-final list is a normal outcome.
        final_links = (
            (code=='17361' and doc.xpath('//a[contains(@href,".pdf") and contains(.,"津幡町議会")]'))
            or (code=='01610' and doc.xpath('//a[contains(@href,"/gikai/kaigiroku/")]')))
        if not no_drafts and not final_links:
            raise ValueError(f'{code} 速報版一覧の内容を確認できません')
    # Reusing the URL after its draft marker is removed is valid. Simultaneous
    # links with contradictory labels are not proof of final publication.
    rows = [r for r in rows if r['url'] not in still_marked and r['source'] not in still_marked]
    if len({r['url'] for r in rows}) != len(rows):
        raise ValueError(f'{code} 同一原典に複数会議')
    return rows


def discover(code, known=None, cache=None, source=None):
    """Pass existing rows as known to avoid re-reading Kunimi PDFs on each list check."""
    if code == '07303':
        _pending.clear()
    source = _safe(source or SOURCES[code], SOURCES[code])
    return _listed(code, _document(source), known=known, cache=cache, source=source)


def _pdf(url, previous=None):
    prev = previous if previous and previous.get('url')==url else {}
    headers = {}
    if prev.get('etag'):
        headers['If-None-Match'] = prev['etag']
    elif prev.get('last_modified'):
        headers['If-Modified-Since'] = prev['last_modified']
    try:
        raw, hdr = _read(url, headers, limit=40*1024*1024)
    except HTTPError as exc:
        if exc.code == 304 and headers:
            exc.close()
            return None, prev
        raise
    digest = sha256(raw).hexdigest()
    meta = dict(url=url, sha256=digest, etag=hdr.get('ETag',''), last_modified=hdr.get('Last-Modified',''))
    if digest == prev.get('sha256'):
        return None, meta
    if not raw.startswith(b'%PDF-') or b'%%EOF' not in raw[-1024:]:
        raise ValueError(f'不完全な会議録PDF: {url}')
    result = subprocess.run(['pdftotext','-layout','-enc','UTF-8','-','-'],input=raw,
                            capture_output=True,timeout=90,check=True)
    return result.stdout.decode().replace('\r','').replace('\f','\n').strip(), meta


def _verify(code, row, text):
    if len(text)<300 or '�' in text or not re.search(r'議\s*長\s*[（(]|[○◯〇]\S{1,12}議長\s',text):
        raise ValueError(f"会議録本文が不完全: {row['url']}")
    head = _compact(text[:5400])
    if _NAMES[code] not in (head if code!='01610' else _compact(text)):
        raise ValueError('町名が不一致')
    if code == '07303':
        when, title = _kunimi(text)
        if when != row['date'] or title != row['title'].removesuffix(_DRAFT):
            raise ValueError('国見町の会議が不一致')
    if code in ('04323','17361'):
        day = _DATE.search(head)
        if not day or _iso(day)!=row['date']:
            raise ValueError('会議録の日付不一致')
    if not row['title'].endswith(_DRAFT):
        if _PRELIMINARY.search(head[:350]):
            raise ValueError('正式記録ではありません')
        if code=='01610':
            day = _DATE.search(head[:650])
            if not day or _iso(day)!=row['date']:
                raise ValueError('新ひだか町会議録の日付が不一致')


def fetch(row, previous=None):
    code = next((c for c,s in SOURCES.items() if urlsplit(row['source']).netloc==urlsplit(s).netloc and row['source'].startswith('https://')), None)
    if not code or not urlsplit(row['url']).path.lower().endswith('.pdf'):
        raise ValueError('不明な会議録PDFの出典')
    url = _safe(row['url'], SOURCES[code])
    data = _pending.pop(url, None)
    text, meta = data if data and not previous else _pdf(url, previous)
    if text is not None:
        _verify(code,row,text)
    return text, meta


def _plain(element):
    for br in element.xpath('.//br'):
        br.tail = '\n' + (br.tail or '')
    return element.text_content().replace('\r','').strip()


def dbsr_body(row, home, council):
    """Read all speeches, not the navigation's list of speaker names."""
    url = _safe(row['url'],home)
    if urlsplit(url).netloc not in _DBSR_HOSTS or 'Template=document' not in url:
        raise ValueError('不明な会議録本文URL')
    doc = _document(url)
    heading = _compact(''.join(doc.xpath('//h1//text()')))
    page = _compact(doc.text_content())
    blocks = doc.xpath('//ul[@id="page-list"]//li[@data-voice_code]')
    count = re.search(r'全([\d,]+)発言',page)
    if (council not in page or row['date'] not in heading or '本文' not in heading or
            _PRELIMINARY.search(heading) or not blocks or not count or
            int(count[1].replace(',','')) != len(blocks)):
        raise ValueError(f'会議録の表題または全発言数が不一致: {url}')
    if _compact(row['title']) not in heading:
        raise ValueError(f'会議名が不一致: {heading}')
    texts = []
    for i,block in enumerate(blocks,1):
        parts = block.xpath('.//p[@class="voice__text"]')
        if len(parts)!=1 or int(block.get('data-voice_code'))!=i:
            raise ValueError(f'発言番号の不一致: {i}')
        texts.append(_plain(parts[0]))
    body = '\n'.join(texts)
    if not all(texts) or len(body)<300 or '�' in body:
        raise ValueError(f'不完全な発言本文: {url}')
    return body


def _hidaka_finals(url, year, label):
    """Shinhidaka's index frame links to one HTML transcript per sitting."""
    meeting = re.search(r'(\d+)月(臨時会|定例会)\(第(\d+)回\)',label)
    if not meeting:
        raise ValueError(f'新ひだか町正式掲載名不明: {label}')
    month, kind, number = meeting.groups()
    frame = _document(url)
    heading = _compact(''.join(frame.xpath('//title/text()')))
    if (_year(heading)!=year or f'第{number}回新ひだか町議会{kind}会議録' not in heading
            or _PRELIMINARY.search(heading)):
        raise ValueError(f'新ひだか町会議録の表題不一致: {url}')
    targets = frame.xpath('//frame[@name="index"]/@src')
    if len(targets)!=1:
        raise ValueError(f'会議録の目次不明: {url}')
    index = _safe(urljoin(url,targets[0]),url)
    rows = []
    for a in _document(index).xpath('//a[@href]'):
        day = re.fullmatch(r'第?(\d+)号\((\d+)月(\d+)日\)',_compact(a.text_content()))
        if not day:
            continue
        when = date(year, int(day[2]), int(day[3])).isoformat()
        link = _safe(urldefrag(urljoin(index,a.get('href'))).url,url)
        title = f'第{number}回{kind}' + (f'（第{int(day[1])}日目）' if kind=='定例会' else '')
        rows.append(_row('01610',when,title,link,source=url,draft=False))
    if not rows or int(rows[0]['date'][5:7]) != int(month):
        raise ValueError(f'新ひだか町会議録の目次不一致: {url}')
    return rows


def _shibata_finals(years, drafts):
    index = _document(_DBSR)
    if '柴田町議会' not in _compact(index.text_content()):
        raise ValueError('柴田町会議録検索を確認できません')
    found = {}
    for a in index.xpath('//a[@href]'):
        listing = urljoin(_DBSR,a.get('href'))
        query = parse_qs(urlsplit(listing).query)
        if query.get('Cabinet')!=['1'] or query.get('Template')!=['list']:
            continue
        start,end = (date.fromisoformat(query[k][0]) for k in ('TermStart','TermEnd'))
        if not any(start.year<=y<=end.year for y in years):
            continue
        if drafts and not any(start<=date.fromisoformat(r['date'])<=end for r in drafts):
            continue
        time.sleep(1)
        result = _document(_safe(listing,_DBSR))
        for entry in result.xpath('//div[@class="ans-title"]'):
            for link in entry.xpath('.//a[@href]'):
                label = _compact(link.text_content())
                if not label.endswith('本文') or _PRELIMINARY.search(label):
                    continue
                day = re.search(r'開催日:(\d{4}-\d\d-\d\d)',_compact(entry.text_content()))
                if not day or not start<=date.fromisoformat(day[1])<=end:
                    raise ValueError(f'柴田町の開催日を確認できません: {label}')
                document = _safe(urljoin(listing,link.get('href')),_DBSR)
                key = parse_qs(urlsplit(document).query).get('Id',[''])[0]
                if not key.isdigit():
                    raise ValueError(f'正式会議録の番号が不明: {document}')
                # Use the official site's stable public prefix, independent of a search session.
                url = _DBSR+'100000?Template=document&Id='+key
                title = f'{int(day[1][5:7])}月会議'
                if title not in label:
                    continue
                found[url] = _row('04323',day[1],title,url,source=listing,draft=False)
    return list(found.values())


def finals(code, years, drafts=None):
    years = set(map(int,years))
    if not years or drafts==[]:
        return []
    if code=='07303':
        return kunimi_finals([r for r in drafts or [] if int(r['date'][:4]) in years])
    if code=='04323':
        return _shibata_finals(years,drafts)
    return _listed(code,_document(SOURCES[code]),years=years,known=drafts)


def fetch_final(row):
    """Always re-read the official body, even if the former bulletin had the same URL."""
    if _PRELIMINARY.search(_compact(row['title'])):
        raise ValueError('速報版のままです')
    if row.get('source')==_KUNIMI:
        return kunimi_final_body(row)
    if row['origin']=='PDF':
        return fetch(row)[0]
    if urlsplit(row['url']).netloc==urlsplit(_DBSR).netloc:
        return dbsr_body(row,_DBSR,'柴田町議会')
    doc = _document(_safe(row['url'],SOURCES['01610']))
    head = _compact(''.join(doc.xpath('//title/text()')))
    match = re.match(r'第(\d+)回(臨時会|定例会)',row['title'])
    if not match or f'第{match[1]}回新ひだか町議会{match[2]}会議録' not in head:
        raise ValueError('新ひだか町会議名の不一致')
    for elem in doc.xpath('//style|//noscript|//script'):
        elem.drop_tree()
    body = doc.find('body')
    if body is None:
        raise ValueError('新ひだか町会議録の本文がありません')
    text = _plain(body)
    if _PRELIMINARY.search(head):
        raise ValueError('新ひだか町会議録の日付または版が不一致')
    _verify('01610',row,text)
    return text

_KUNIMI='https://ssp.kaigiroku.net/tenant/kunimi/SpTop.html'


def kunimi_finals(drafts):
    """Only an explicitly identified, complete meeting booklet can replace one."""
    drafts=[r for r in drafts if r['title'].endswith(_DRAFT)]
    if not drafts:
        return []
    doc=_document(_KUNIMI)
    if '国見町議会' not in _compact(doc.text_content()):
        raise ValueError('国見町の公式検索は画面上での確認が必要です')
    selected=[]
    for a in doc.xpath('//a[@href]'):
        link=urldefrag(urljoin(_KUNIMI,a.get('href'))).url
        label=_compact(a.text_content())
        if not link.startswith(urljoin(_KUNIMI,'./')) or not urlsplit(link).path.lower().endswith('.pdf'):continue
        if ('会議録' not in label or not re.search('全日程|全日分|全会議|一括|全録',label)
                or _PRELIMINARY.search(label) or re.search('抜粋|要旨|一部|分冊|目次|要点',label)):
            continue
        day=_DATE.search(label)
        for r in drafts:
            title=r['title'].removesuffix(_DRAFT)
            if day and _iso(day)==r['date'] and _compact(title.split('（')[0]) in label.replace('国見町議会',''):
                row=_row('07303',r['date'],title,link,draft=False,source=_KUNIMI)
                if row not in selected:
                    selected.append(row)
    return selected


def kunimi_final_body(row):
    if (row['source']!=_KUNIMI or not row['url'].startswith(urljoin(_KUNIMI,'./'))
            or not urlsplit(row['url']).path.lower().endswith('.pdf') or _PRELIMINARY.search(row['title'])):
        raise ValueError('unexpected formal document')
    text,_=_pdf(row['url'])
    _verify('07303',row,text)
    return text
