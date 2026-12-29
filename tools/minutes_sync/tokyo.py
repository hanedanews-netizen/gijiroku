"""Official preliminary PDFs and corresponding VOICES records outside Mitaka."""
from datetime import date
from hashlib import sha256
from html import unescape
from html.parser import HTMLParser
import re
import subprocess
import time
import unicodedata
from urllib.error import HTTPError
from urllib.parse import parse_qs, quote, unquote, urldefrag, urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from lxml import html

if __package__:
    from . import identity, prompt
else:
    import identity, prompt

SOURCES = {
    "13111": "https://www.city.ota.tokyo.jp/gikai/kugikai_katsudou/honkaigirokusokuhouban.html",
    "13112": "https://www.city.setagaya.lg.jp/02030/29172.html",
    "13203": "https://www.city.musashino.lg.jp/shigikai/kaigi_kekka/1001445.html",
    "13206": "https://www.city.fuchu.tokyo.jp/gikai/shingi/index.html",
    "13210": "https://www.city.koganei.tokyo.dbsr.jp/100000?Template=search-draft",
}
VOICES = {
    "13111": "https://www.gikai-ota-tokyo.jp/ota/cgi/voiweb.exe",
    "13112": "https://kugi.city.setagaya.tokyo.jp/voices/CGI/voiweb.exe",
}
DBSR = {
    "13203": "https://www.city.musashino.tokyo.dbsr.jp/",
    "13206": "https://www.city.fuchu.tokyo.dbsr.jp/",
    "13210": "https://www.city.koganei.tokyo.dbsr.jp/100000?Template=search-library",
}
_HOSTS = {urlsplit(s).netloc: c for c, s in SOURCES.items()}
_HOSTS["www.city.koganei.lg.jp"] = "13210"
_DATE = re.compile(r"令和(元|\d+)年(\d+)月(\d+)日")
_SUFFIX = "（速報版）"
_UNOFFICIAL = re.compile(r"速報|未定稿|暫定|仮会議録|未校正|校正前|未確定版|不確定原稿|UDトーク")


def _norm(text):
    return "".join(unicodedata.normalize("NFKC", text).split())


def _site(url):
    u = urlsplit(url)
    if u.scheme != "https" or u.netloc not in _HOSTS or "\\" in url:
        raise ValueError(f"Unexpected PDF source: {url}")
    return _HOSTS[u.netloc]


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def _read(url, headers=None):
    limit = 40 * 1024 * 1024 if urlsplit(url).path.lower().endswith(".pdf") else 8 * 1024 * 1024
    req = Request(url, headers={"User-Agent": "HanedaNews-Minutes/1.0 (+https://hanedanews.com/gijiroku/)",
                                "Cache-Control": "no-cache", **(headers or {})})
    with build_opener(_NoRedirect).open(req, timeout=35) as response:
        raw = response.read(limit + 1)
        if (response.status != 200 or len(raw) > limit or
                len(raw) != int(response.headers.get("Content-Length", len(raw)))):
            raise ValueError(f"Incomplete document: {url}")
        return raw, response.headers


def _html(url):
    raw = _read(url)[0]
    try:
        page = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        page = raw.decode("cp932")
    if "</html>" not in page.lower():
        raise ValueError(f"Missing HTML: {url}")
    return page


class _Links(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.source, self.links, self.href, self.text = source, [], None, []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.href, self.text = dict(attrs).get("href"), []

    def handle_data(self, data):
        if self.href:
            self.text.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self.href:
            url = urldefrag(urljoin(self.source, self.href)).url
            self.links.append((_norm("".join(self.text)), url))
            self.href = None


def _links(page, source):
    links = _Links(source)
    links.feed(page)
    links.close()
    return links.links


def _kind(title):
    for kind in ("定例会", "臨時会"):
        if kind in title:
            return "本会議・" + kind
    if "議会運営委員会" in title:
        return "議会運営委員会"
    if "委員会" in title:
        return "特別委員会" if "特別委員会" in title else "常任委員会"
    raise ValueError(f"Unknown meeting: {title}")


def _year(number):
    return 2018 + int(number.replace("元", "1"))


def _meeting(code, label, url, year):
    if code in ("13111", "13112", "13210"):
        m = _DATE.search(label)
        if not m:
            raise ValueError(f"Meeting date missing: {label}")
        day = date(_year(m[1]), int(m[2]), int(m[3]))
        title = label[:m.start()].replace("(速報版)", "")
        if code == "13210":
            title = (title or label[m.end():].split("(PDF")[0]).replace("(未定稿)", "")
        title = re.sub(r"^令和(?:元|\d+)年", "", title)
        title = re.sub(r"\(第(\d+)日\)", r"（第\1日）", title)
    elif code == "13203":
        # The label supplies the month/day, the official filename supplies YY.
        m = re.match(r"(.+?委員会)\((\d+)月(\d+)日\)", label)
        stamp = re.match(r"(\d\d)(\d\d)(\d\d)", urlsplit(url).path.split("/")[-1])
        if not m or not stamp or tuple(map(int, m.groups()[1:])) != tuple(map(int, stamp.groups()[1:])):
            raise ValueError(f"Inconsistent meeting date: {label}")
        day, title = date(2000 + int(stamp[1]), int(m[2]), int(m[3])), m[1]
    else:
        # Fuchu explicitly publishes excerpts, sometimes split across PDFs.
        m = re.match(r"(.+?委員会)記録\(速報版\)(?:\((\d+)\))?(\d+)月(\d+)日", label)
        if not m or year is None:
            raise ValueError(f"Unknown Fuchu excerpt: {label}")
        day = date(year, int(m[3]), int(m[4]))
        scope = "市長部局の説明部分" if "特別委員会" in m[1] else "議案・陳情の審査部分"
        title = m[1] + "（" + scope + "）" + (f"（{m[2]}）" if m[2] else "")
    return day.isoformat(), title


def _parse(code, source, page):
    koganei = code == "13210" and "会議録未定稿" in page and "小金井市議会" in page
    if _site(source) != code or ("速報版" not in page and not koganei):
        raise ValueError(f"Not a preliminary minutes page: {source}")
    m = re.search(r"令和(元|\d+)年第\d+回府中市議会", _norm(page))
    year = _year(m[1]) if m else None
    rows = []
    for label, url in _links(page, source):
        if not urlsplit(url).path.lower().endswith(".pdf"):
            continue
        # Setagaya labels UD Talk as an uncorrected live stream, pre-dating the draft.
        if "UDトーク" in label:
            continue
        if _site(url) != code:
            raise ValueError(url)
        label, published = prompt.split_publication(label)
        day, title = _meeting(code, label, url, year)
        rows.append(dict(date=day, title=title + _SUFFIX, type=_kind(title), url=url,
                         source=source, origin="PDF", published=published))
    if not rows and not koganei and not re.search(r"(?:現在|ただいま).{0,50}(?:ありません|ございません|掲載していません)", _norm(page)):
        raise ValueError(f"PDF list unexpectedly empty: {source}")
    return rows


def discover(code,source=None):
    """Read listings only. Empty, missing and unparseable are distinct states."""
    code = str(code)
    source = source or SOURCES[code]
    if _site(source)!=code:raise ValueError("議会コード不一致")
    page = _html(source)
    if code != "13206":
        rows = _parse(code, source, page)
    else:
        if "議会の審議情報" not in page or "府中市" not in page:
            raise ValueError("Missing Fuchu council directory")
        rows = []
        for label, url in _links(page, source):
            if "速報版" in label and "委員会記録" in label:
                if _site(url) != code:
                    raise ValueError(url)
                time.sleep(1)
                rows.extend(_parse(code, url, _html(url)))
    if len({r["url"] for r in rows}) != len(rows) or len({(r["date"], r["title"]) for r in rows}) != len(rows):
        raise ValueError(f"Conflicting PDFs: {source}")
    return rows


def _validate_body(row, text):
    code = _site(row["url"])
    day = date.fromisoformat(row["date"])
    name = _norm(row["title"].removesuffix(_SUFFIX))
    start = _norm(text[:5500])
    if code == "13203":
        ok = "不確定原稿" in start[:80] and name in start
    elif code == "13111":
        title = name.replace("(", "").replace(")", "")
        ok = (f"令和{day.year-2018}年{title}({day.month}/{day.day})" in start[:100]
              and "大田区議会会議録速報版" in start[:100])
    else:
        stamp = f"令和{day.year-2018}年{day.month}月{day.day}日"
        ok = (stamp in start[:180] and name.split("(")[0] in start[:180]
              and ("速報版" in start[:180] or (code == "13210" and "未定稿" in start[:180])))
    if (not ok or len(text) < 300 or "�" in text or
            not re.search(r"(?m)^\s*[○◯◆◎●◇]", text)):
        raise ValueError(f"Unverified PDF: {row['url']}")


def fetch(row, previous=None):
    url = row["url"]
    if _site(url) != _site(row["source"]) or not urlsplit(url).path.lower().endswith(".pdf"):
        raise ValueError(url)
    prev = previous if previous and previous.get("url") == url else {}
    headers = {}
    if prev.get("etag"):
        headers["If-None-Match"] = prev["etag"]
    elif prev.get("last_modified"):
        headers["If-Modified-Since"] = prev["last_modified"]
    try:
        raw, hdr = _read(url, headers)
    except HTTPError as exc:
        if exc.code == 304 and headers:
            exc.close()
            return None, prev
        raise
    if not raw.startswith(b"%PDF-") or b"%%EOF" not in raw[-1024:]:
        raise ValueError(f"Incomplete PDF: {url}")
    digest = sha256(raw).hexdigest()
    meta = dict(url=url, sha256=digest, etag=hdr.get("ETag", ""), last_modified=hdr.get("Last-Modified", ""))
    if digest == prev.get("sha256"):
        return None, meta
    proc = subprocess.run(["pdftotext", "-layout", "-enc", "UTF-8", "-", "-"], input=raw,
                          capture_output=True, timeout=60, check=True)
    text = proc.stdout.decode().replace("\r", "").replace("\f", "\n").strip()
    _validate_body(row, text)
    return text, meta


def for_matching(draft):
    """Ignore only known excerpt labels. Never remove a split-document marker."""
    title = draft["title"]
    if draft.get("source", "").startswith(urljoin(SOURCES["13206"], ".")):
        title = re.sub(r"（(?:市長部局の説明部分|議案・陳情の審査部分)）", "", title)
    return dict(draft, title=title)


def match(draft, finals):
    item = for_matching(draft)
    if re.search(r"（\d+）（速報版）$", item["title"]):
        return []
    return identity.match(item, finals)


def _dbsr_targets(code, page, years, drafts):
    source = DBSR[code]
    target = None if drafts is None else [
        (_norm(for_matching(row)["title"].removesuffix(_SUFFIX)), row["date"]) for row in drafts
    ]
    seen = set()
    for name, url in _links(page, source):
        if not url.startswith(urljoin(source, "/")):
            continue
        args = {key.lower(): v[0] for key, v in parse_qs(urlsplit(url).query).items()}
        if args.get("template", "").lower() != "list" or not ("cabinet" in args or "cabinetname" in args):
            continue
        begin, end = args.get("termstart", ""), args.get("termend", "")
        if not begin or not end or date.fromisoformat(begin).year not in years:
            continue
        if not re.search(r"委員会|定例会|臨時会", name):
            continue
        if target is not None and not any(t == name and begin <= day <= end for t, day in target):
            continue
        if url not in seen:
            seen.add(url)
            yield url


def _dbsr_rows(code, source, page):
    root = urljoin(DBSR[code], "/")
    items = html.fromstring(page).xpath('//div[@class="ans-title"]')
    if not items and not re.search(r"該当.*ありません|0件", _norm(page)):
        raise ValueError(f"Missing DBSR results: {source}")
    for item in items:
        links = item.xpath('.//div[@class="ans-title__name"]/a[@href]')
        dates = item.xpath('.//div[@class="ans-title__date"]')
        if len(links) != 1 or len(dates) != 1:
            raise ValueError(f"Incomplete DBSR result: {source}")
        label = _norm(links[0].text_content())
        if not label.endswith("本文") or _UNOFFICIAL.search(label) or re.search(r"抄録|要点", label):
            continue
        stamp = re.search(r"\d{4}-\d\d-\d\d", dates[0].text_content())
        url = urljoin(source, links[0].get("href"))
        if not stamp or not re.fullmatch(re.escape(root) + r"\d{6}\?Template=document&Id=\d+(?:#all|#one)?", url):
            raise ValueError(f"Unexpected DBSR metadata: {source}")
        day = date.fromisoformat(stamp[0])
        title = label.removeprefix(f"令和{day.year-2018}年").removesuffix("本文")
        yield dict(date=day.isoformat(), title=title, type=_kind(title), url=url, source=source, origin="公式検索")


def _dbsr_listings(code, years, drafts):
    # Read only the target council's public directory and linked meeting lists.
    # No text, directory search, retries or archived queries during discovery.
    if not years or drafts == []:
        return []
    directory = _html(DBSR[code])
    if "会議録" not in directory:
        raise ValueError(f"Missing DBSR directory: {code}")
    result = {}
    for source in _dbsr_targets(code, directory, years, drafts):
        time.sleep(1)
        for row in _dbsr_rows(code, source, _html(source)):
            if int(row["date"][:4]) not in years:
                raise ValueError(f"Inconsistent DBSR year: {source}")
            uid = parse_qs(urlsplit(row["url"]).query)["Id"][0]
            result[uid] = row
    return list(result.values())


def _dbsr_fetch(row):
    if __package__:
        from .towns import dbsr_body
    else:
        from towns import dbsr_body
    names = {"13203": "武蔵野市議会", "13206": "府中市議会", "13210": "小金井市議会"}
    for code, name in names.items():
        home = urljoin(DBSR[code], "/")
        if row["url"].startswith(home) and row["source"].startswith(home):
            return dbsr_body(row, home, name)
    raise ValueError(f"Unexpected DBSR site: {row['url']}")


def _formal_metadata(code, label):
    label = _norm(label).replace("−", "-")
    m = re.fullmatch(r"令和(元|\d+)年(?:\d+月)?(.+?)-(\d+)月(\d+)日-(\d+)号", label)
    if not m or _UNOFFICIAL.search(label):
        raise ValueError(f"Unrecognized formal meeting: {label}")
    day = date(_year(m[1]), int(m[3]), int(m[4]))
    title = m[2]
    if code == "13111" and "定例会" in title:
        # Ota labels the same sitting 第N日 on its PDF and NN号 in VOICES.
        title += f"（第{int(m[5])}日）"
    return day.isoformat(), title, _kind(title)


def _formal_page(code, year, source, page):
    if "会議日程一覧" not in page:
        raise ValueError(f"Unexpected VOICES listing: {source}")
    if "該当する発言は存在しませんでした" in page:
        return [], 0, 0
    hits = re.search(r"(\d+)件の日程がヒット", page)
    links = re.findall(r"winopen\('(voiweb\.exe\?ACT=200&[^']+)'\)", page)
    if not hits or not links:
        raise ValueError(f"Invalid VOICES index: {source}")
    rows = []
    for href in links:
        m = re.fullmatch(r"voiweb\.exe\?ACT=200(&[A-Z0-9_,=&]+&TITL_SUBT=)([^&]+)"
                         r"&KGNO=\d+(&FINO=\d+&UNID=[a-zA-Z0-9_]+)", href)
        if not m:
            raise ValueError(f"Unexpected VOICES link: {source}")
        label = unquote(m[2], encoding="cp932", errors="strict")
        if label.endswith("目次") or _UNOFFICIAL.search(_norm(label)):
            continue
        day, title, kind = _formal_metadata(code, label)
        if int(day[:4]) != year:
            raise ValueError(f"Unexpected VOICES year: {label}")
        encoded = quote(label, safe="", encoding="cp932")
        url = VOICES[code] + "?ACT=203" + m[1] + encoded + m[3] + "&HATSUGENMODE=1&HYOUJIMODE=0&STYLE=0"
        rows.append(dict(date=day, title=title, type=kind, origin="公式検索", source=source, url=url))
    return rows, len(links), int(hits[1])


def finals(code, years, drafts=None):
    """Read listing metadata only. Supply active drafts to limit committee lookups."""
    code = str(code)
    if drafts == []:
        return []
    if code in DBSR:
        return _dbsr_listings(code, set(map(int, years)), drafts)
    base = VOICES[code]
    result = {}
    for year in sorted(set(map(int, years))):
        if not 2019 <= year <= 2099:
            raise ValueError(f"Unexpected formal year: {year}")
        groups = ("1,2", "3") if code == "13112" else ("1,2",)
        for group in groups:
            if drafts is not None and not any(
                int(r["date"][:4]) == year and ("委員会" in r["type"]) == (group == "3")
                for r in drafts
            ):
                continue
            options = "KTYP=2,3,0" if code == "13112" else "KTYP=0,1,2,3"
            source = f"{base}?ACT=100&{options}&KGTP={group}&FYY={year}&TYY={year}&SORT=1"
            index, seen, total = source, 0, None
            for number in range(1, 21):
                time.sleep(1)
                page = _html(index)
                rows, count, hits = _formal_page(code, year, source, page)
                if total is not None and hits != total:
                    raise ValueError(f"VOICES listing changed during fetch: {source}")
                total, seen = hits, seen + count
                for row in rows:
                    if row["url"] in result:
                        raise ValueError(f"Duplicate document in VOICES: {row['url']}")
                    result[row["url"]] = row
                if seen == hits:
                    break
                # Only follow a numbered next-page link on the same result set.
                next_link = re.search(r'HREF="(voiweb\.exe\?ACT=100&[A-Z0-9_,=&]+&PAGE='
                                      + str(number + 1) + r'&HIT=\d+&AHIT=-1)"', page)
                if not next_link:
                    raise ValueError(f"Missing VOICES page after {index}")
                index = urljoin(base, next_link[1])
            else:
                raise ValueError(f"Too many VOICES pages: {source}")
    return list(result.values())


def fetch_final(row):
    """Always fetch the original text anew and verify the indexed meeting."""
    if _UNOFFICIAL.search(_norm(row["title"])):
        raise ValueError("Unconfirmed official title")
    url = row["url"]
    if any(url.startswith(urljoin(base, "/")) for base in DBSR.values()):
        return _dbsr_fetch(row)
    code = next((c for c, base in VOICES.items() if url.startswith(base + "?ACT=203&")), None)
    if code is None or not re.fullmatch(r"[A-Za-z0-9_%=&,.-]+", urlsplit(url).query):
        raise ValueError(f"Unexpected VOICES transcript URL: {url}")
    time.sleep(1)
    page = _html(url)
    head = re.search(r"<TITLE>(.*?)</TITLE>", page, re.I)
    section = re.search(r'(<A NAME="HUID\d+">.+?)<FORM\s+METHOD=', page, re.I | re.S)
    expected = row["date"], row["title"], row["type"]
    if not head or not section or _formal_metadata(code, unescape(head[1])) != expected:
        raise ValueError(f"VOICES heading mismatch: {url}")
    if re.search("<img\\b", section[1], re.I):
        raise ValueError(f"VOICES text contains unresolved images: {url}")
    raw = re.sub(r"<BR\s*/?>", "\n", section[1], flags=re.I)
    text = unescape(re.sub(r"<[^>]+>", "", raw)).replace("\r", "").strip()
    preamble = re.split(r"(?m)^\s*[○◯◆◎●◇]", text[:500], maxsplit=1)[0]
    if _UNOFFICIAL.search(_norm(preamble)):
        raise ValueError(f"VOICES transcript is still provisional: {url}")
    if (len(text) < 300 or "�" in text or not re.search(r"(?m)^\s*[○◯◆◎●◇]", text) or
            not re.search("散会|延会|閉会|閉議|終了|休憩|流会|閉じ", _norm(text[-800:]))):
        raise ValueError(f"Invalid or incomplete VOICES transcript: {url}")
    return text
