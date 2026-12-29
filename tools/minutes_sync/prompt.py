"""Mitaka's preliminary committee minutes. No state is written unless save_dir is supplied."""
from datetime import date
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
import re
import subprocess
import unicodedata
from urllib.error import HTTPError
from urllib.parse import urldefrag, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

SOURCE = 'https://www.gikai.city.mitaka.tokyo.jp/reference/prompt.html'
_HOST = urlsplit(SOURCE).netloc
_SUFFIX = '（速報版）'
_MAX_PDF = 40 * 1024 * 1024


def _validate(url):
    u = urlsplit(url)
    if u.scheme != 'https' or u.netloc != _HOST or '\\' in url:
        raise ValueError('三鷹市議会の公式サイト外へのリンク')
    return url


class _SameSite(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return super().redirect_request(req, fp, code, msg, headers, _validate(newurl))


def _read(url, limit, headers=None):
    request = Request(_validate(url), headers=headers or {})
    with build_opener(_SameSite()).open(request, timeout=30) as response:
        _validate(response.url)
        if response.status != 200:
            raise ValueError(f'不完全な応答 HTTP {response.status}')
        data = response.read(limit + 1)
        if len(data) > limit or int(response.headers.get('Content-Length',len(data))) != len(data):
            raise ValueError('応答サイズ超過または取得中断')
        return data, response.headers


class _Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.href = None

    def handle_starttag(self, tag, attrs):
        if tag == 'a':
            self.href = dict(attrs).get('href')
            self.label = []

    def handle_data(self, data):
        if self.href:
            self.label.append(data)

    def handle_endtag(self, tag):
        if tag == 'a' and self.href:
            self.links.append((self.href, ''.join(self.label)))
            self.href = None


def _compact(text):
    return re.sub(r'\s+', '', unicodedata.normalize('NFKC', text))


_DATE = re.compile(r'(?:(?P<era>令和|平成)(?P<nen>元|\d{1,2})年|(?P<year>\d{4})[年./-])'
                   r'(?P<month>\d{1,2})[月./-](?P<day>\d{1,2})日?')


def _iso(m):
    year = int(m['year']) if m['year'] else (
        (2018 if m['era']=='令和' else 1988) + int(m['nen'].replace('元','1')))
    return date(year, int(m['month']), int(m['day'])).isoformat()


def split_publication(label):
    # Only a date explicitly tied to this item's 掲載/公開 label qualifies.
    dates=[]
    for m in _DATE.finditer(label):
        prefix=re.search(r'(?:掲載日|公開日)[:：]?$',label[:m.start()])
        suffix=re.match(r'(?:掲載|公開)',label[m.end():])
        if prefix or suffix:
            dates.append((_iso(m),prefix.start() if prefix else m.start(),m.end()+(suffix.end() if suffix else 0)))
    if not dates:return label,''
    if len(dates)!=1:raise ValueError('複数の掲載日')
    day,start,end=dates[0]
    return (label[:start]+label[end:]).replace('()','').replace('【】',''),day

def parse_listing(data,source=SOURCE):
    """Use the displayed meeting date, never the server timestamp or PDF filename."""
    try:
        page = data.decode('utf-8-sig')
    except UnicodeDecodeError:
        page = data.decode('cp932')
    if not ('三鷹市議会' in page and '速報版' in page and '委員会' in page):
        raise ValueError('三鷹市議会の速報版一覧を確認できません')
    parser = _Links()
    parser.feed(page)
    parser.close()
    rows = {}
    for href, label in parser.links:
        url = urldefrag(urljoin(source,href)).url
        text = _compact(label)
        if not urlsplit(url).path.lower().endswith('.pdf'):
            if '委員会' in text and '速報版' in text:
                raise ValueError(f'速報版リンクの形式変更: {text}')
            continue
        _validate(url)
        if not ('委員会' in text or '速報版' in text):
            continue
        # The date before the name is the meeting date. Only an explicit, separate
        # publication date after the title counts as published.
        meeting = _DATE.search(text)
        if not meeting:
            raise ValueError(f'速報版の開催日不明: {text}')
        day = _iso(meeting)
        rest = text[meeting.end():]
        rest = re.sub(r'^(?:[（(][月火水木金土日]曜?日?[）)]|(?:令和|平成)(?:元|\d+)年|三鷹市議会|【[^】]*】|[・:])+', '', rest)
        match = re.match(r'([^()【】<>]{1,90}?委員会)',rest)
        if not match:
            raise ValueError(f'速報版の委員会名不明: {text}')
        name = match[1]
        tail = rest[match.end():]
        published = ''
        for m in _DATE.finditer(tail):
            if re.search(r'(?:公開日|掲載日):?$',tail[:m.start()]) or re.match(r'(?:掲載|公開)',tail[m.end():]):
                published = _iso(m)
        row = dict(date=day,title=name+_SUFFIX,type='特別委員会' if '特別' in name else '常任委員会',
                   url=url,source=source,origin='PDF',published=published)
        key = day,name
        revised = bool(re.search('差替|差し替|訂正|修正版',text))
        if key in rows and rows[key][0]['url'] != url:
            if rows[key][1] == revised:
                raise ValueError(f'速報版の同一会議に複数の原典: {key}')
            if not revised:
                continue
        rows[key] = row,revised
    if not rows and not re.search(r'(?:現在|ただいま).{0,90}(?:ありません|ございません|掲載していません)',_compact(page)):
        raise ValueError('速報版一覧が空欄のため、自動更新を中断')
    result = [row for row,_ in rows.values()]
    if len({r['url'] for r in result}) != len(result):
        raise ValueError('異なる会議に同一の速報版URL')
    return result


def discover(source=SOURCE):
    return parse_listing(_read(source, 2*1024*1024)[0],source)


def _extract(raw,row):
    if not raw.startswith(b'%PDF-') or b'%%EOF' not in raw[-1024:]:
        raise ValueError('速報版PDFが不正または不完全')
    result = subprocess.run(['pdftotext','-layout','-enc','UTF-8','-','-'],
                            input=raw,capture_output=True,timeout=60,check=True)
    text = result.stdout.decode('utf-8').replace('\r','').replace('\f','\n').strip()
    pages = result.stdout.decode('utf-8').split('\f')
    name = _compact(row['title'].removesuffix(_SUFFIX))
    start = _compact(text[:600])
    if (len(text)<300 or '�' in text or '速報版' not in start or name not in start
            or not re.search(r'(?m)^\s*[○◯◎●◇◆]',text)
            or any(not p.strip() for p in pages[:-1])):
        raise ValueError(f"速報版PDFの本文を要確認: {row['date']} {name}")
    return text


def fetch(row, previous=None, *, save_dir=None):
    """Return (new text or None, JSON validators). Persist metadata only after publishing."""
    url = row['url']
    prev = previous if previous and previous.get('url') == url else {}
    headers = {}
    if prev.get('etag'):
        headers['If-None-Match'] = prev['etag']
    elif prev.get('last_modified'):
        headers['If-Modified-Since'] = prev['last_modified']
    try:
        raw, hdr = _read(url,_MAX_PDF,headers)
    except HTTPError as exc:
        if exc.code == 304 and headers:
            exc.close()
            return None,prev
        raise
    digest = sha256(raw).hexdigest()
    metadata = dict(url=url,sha256=digest,etag=hdr.get('ETag',''),
                    last_modified=hdr.get('Last-Modified',''))
    text = None if digest == prev.get('sha256') else _extract(raw,row)
    if save_dir is not None:
        path = Path(save_dir) / (digest+'.pdf')
        path.parent.mkdir(parents=True,exist_ok=True)
        if not path.exists():
            with path.open('xb') as f:
                f.write(raw)
        if sha256(path.read_bytes()).hexdigest()!=digest:
            raise ValueError('保存した速報原本の照合に失敗')
    return text,metadata
