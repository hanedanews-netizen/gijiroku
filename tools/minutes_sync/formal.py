"""Read Mitaka's official 閲覧版. Only fetch() transfers transcript pages.

The municipal site's annual HTML listings are the source of the published
13204 catalog. This module does not request the separate DBSR search service.
"""
from datetime import date
from html import unescape
from html.parser import HTMLParser
import re
import time
import unicodedata
from urllib.parse import urljoin
from urllib.request import HTTPRedirectHandler, Request, build_opener

ROOT = "https://www.gikai.city.mitaka.tokyo.jp/reference/"
LIST = ROOT + "inspection.html"
_FOLDER = re.escape(ROOT) + r"(\d{4}|\d{2})/[a-z0-9-]+/"
_INDEX = re.compile(_FOLDER + r"index\.html")
_PAGE = re.compile(_FOLDER + r"no\d+_text\.html")
_DATE = re.compile(r"^(\d{4})[/.](\d{1,2})[/.](\d{1,2})\s*")
_ERA = re.compile(r"^(平成|令和)(元|\d+)年(?!度)")
_LIMIT = 12 * 1024 * 1024


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def _read(url):
    if url != LIST and not (_INDEX.fullmatch(url) or _PAGE.fullmatch(url)):
        raise ValueError(f"Unexpected formal URL: {url}")
    # One request at a time, including when there are many new documents.
    time.sleep(1)
    request = Request(url, headers={
        "User-Agent": "HanedaNews-Minutes/1.0 (+https://hanedanews.com/gijiroku/)",
        "Cache-Control": "no-cache",
    })
    with build_opener(_NoRedirect).open(request, timeout=35) as res:
        if res.status != 200 or res.headers.get_content_type() != "text/html":
            raise ValueError(f"Expected HTML: {url}")
        raw = res.read(_LIMIT + 1)
        if len(raw) > _LIMIT or int(res.headers.get("Content-Length", len(raw))) != len(raw):
            raise ValueError(f"Oversize or truncated HTML: {url}")
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("cp932")


class _Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.href = None
        self.label = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.href = dict(attrs).get("href")
            self.label = []

    def handle_data(self, data):
        if self.href:
            self.label.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self.href:
            self.links.append((self.href, "".join(self.label).strip()))
            self.href = None


def _links(url):
    page = _read(url)
    if "三鷹市議会" not in page or "</html>" not in page.lower():
        raise ValueError(f"Missing or incomplete listing: {url}")
    parser = _Links()
    parser.feed(page)
    parser.close()
    return parser.links


def _year(folder):
    # Through 2018 Mitaka used a two-digit Heisei year as the URL prefix.
    return int(folder) + (1988 if len(folder) == 2 else 0)


def _kind(title):
    for kind in ("定例会", "臨時会", "議会運営委員会", "広報委員会", "特別委員会",
                 "全員協議会", "連合審査会", "議会改革検討委員会"):
        if kind in title:
            return "本会議・" + kind if kind in ("定例会", "臨時会") else kind
    if "委員会" in title:
        return "常任委員会"
    raise ValueError(f"Unknown meeting type: {title}")


def _label(text, year):
    text = text.replace("　", " ").strip()
    stamp = _DATE.match(text)
    day = date(*map(int, stamp.groups())).isoformat() if stamp else None
    title = _DATE.sub("", text).replace("本文", "").strip()
    era = _ERA.match(title)
    if era:
        offset = 1988 if era[1] == "平成" else 2018
        if int(era[2].replace("元", "1")) + offset != year:
            raise ValueError(f"Inconsistent transcript year: {text}")
        title = title[era.end():].strip()
    if not title or "本文" not in text or "速報" in text:
        raise ValueError(f"Expected formal transcript title: {text}")
    return day, title


def discover(years: list[int]) -> list[dict]:
    """Discover formal metadata only. An as-yet unlisted year adds no rows."""
    requested = set(years)
    if not requested:
        return []
    groups = {}
    for href, _ in _links(LIST):
        url = urljoin(LIST, href)
        m = _INDEX.fullmatch(url)
        if m:
            groups[url] = _year(m[1])
        elif re.match(r"^\d{2,4}/", href):
            raise ValueError(f"Changed annual list format: {url}")
    if not groups:
        raise ValueError(f"No annual listings: {LIST}")
    result = {}
    for source, year in groups.items():
        if year not in requested:
            continue
        found = False
        for href, label in _links(source):
            if "本文" not in label and "_text" not in href:
                continue
            url = urljoin(source, href)
            if not _PAGE.fullmatch(url) or urljoin(url, "index.html") != source:
                raise ValueError(f"Unexpected transcript link: {url}")
            day, title = _label(label, year)
            if not day or int(day[:4]) != year:
                raise ValueError(f"Inconsistent transcript date: {label}")
            row = dict(date=day, title=title, type=_kind(title), url=url,
                       source=source, origin="公式HTML")
            if url in result and result[url] != row:
                raise ValueError(f"Conflicting transcript links: {url}")
            result[url] = row
            found = True
        if not found:
            raise ValueError(f"No transcript links: {source}")
    return list(result.values())


def _fold(title):
    # Older titles use both '(1)（要点）' and '（要点） (1)'.
    value = "".join(unicodedata.normalize("NFKC", title).split())
    return re.sub(r"\(要点\)(\(\d+\))$", r"\1(要点)", value)


def fetch(row: dict) -> str:
    """Always request a new official body and verify its identity before use."""
    url = row["url"]
    m = _PAGE.fullmatch(url)
    if not m or _year(m[1]) != date.fromisoformat(row["date"]).year:
        raise ValueError(f"Invalid formal page: {url}")
    page = _read(url)
    head = re.search(r"<h1\b[^>]*>(.*?)</h1>", page, re.I | re.S)
    section = re.search(r'<!--\s*InstanceBeginEditable name="contents"\s*-->(.*?)'
                        r'<!--\s*InstanceEndEditable\s*-->', page, re.S)
    if not head or not section or "三鷹市議会" not in page or "</html>" not in page.lower():
        raise ValueError(f"Missing formal body or heading: {url}")
    day, title = _label(unescape(re.sub(r"<[^>]*>", "", head[1])), _year(m[1]))
    if (day and day != row["date"]) or _fold(title) != _fold(row["title"]):
        raise ValueError(f"Heading mismatch: {url}")
    text = section[1]
    block = re.search(r"<tt>(.*?)</tt>", text, re.I | re.S)
    if block:
        text = block[1]
    text = re.sub(r"<(?:br|p|hr)\b[^>]*>", "\n", text, flags=re.I)
    body = unescape(re.sub(r"<[^>]+>", "", text)).replace("\r", "").strip()
    if (len(body) < 300 or "�" in body or "InstanceEndEditable" in body
            or not re.search(r"^\s*[○◯◆◎●◇]", body, re.M)
            or not re.search("散会|閉会|休憩|延会|閉議|終了|流会|閉じ|解散|中止", body[-600:])):
        raise ValueError(f"Incomplete formal transcript: {url}")
    return body
