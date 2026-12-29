"""Conservative meeting identity for a single council's catalog, independent of URLs."""

from datetime import date
import re
import unicodedata

_DRAFT = re.compile(r"速報(?:版)?|未定稿|暫定版|仮会議録")
_PART = re.compile(
    r"(?:その|分冊|分割|part)(?:[0-9一二三四五六七八九十]+(?:/[0-9]+)?)?"
    r"|第?[0-9一二三四五六七八九十]+(?:分冊|分割|部|巻|/[0-9]+)"
    r"|前半|後半|前編|後編|上巻|下巻|午前(?:の部)?|午後(?:の部)?|\((?:[上中下]|[0-9]+)\)$",
    re.I,
)
_NUMBER = re.compile(r"第?([0-9]+)(回|号|日目)")
_NOTE = re.compile(r"要点|概要|抄録|目次|名簿|索引|開催案内|議事日程|資料編")
_BRACKETS = re.compile(r"[()【】\[\]「」]")


def _fold(value):
    return "".join(unicodedata.normalize("NFKC", value or "").split())


def _identity(title, year):
    # Remove only a matching calendar year. A fiscal year is part of a budget title.
    text = re.sub(r"^三鷹市議会", "", title)
    m = re.match(r"(令和|平成|昭和)?(元|[0-9]+)年(?!度)", text)
    if m:
        era, number = m.groups()
        y = {"令和": 2018, "平成": 1988, "昭和": 1925, None: 0}[era]
        if y + int(number.replace("元", "1")) != year:
            return None
        text = text[m.end():]
    text = _DRAFT.sub("", text)
    partial = bool(_PART.search(text))
    text = _BRACKETS.sub("", _PART.sub("", text))
    text = re.sub(r"(?:正式版|確定版|本文|会議録|議事録)+$", "", text)
    numbers = {}
    for number, unit in _NUMBER.findall(text):
        if unit in numbers:
            return None
        numbers[unit] = int(number)
    name = _NUMBER.sub("", text)
    return (name, numbers, partial) if name else None


def match(draft: dict, finals: list[dict]) -> list[dict]:
    """Return [] for no safe match, [one] for a unique match, >=2 for review.

    Callers supply records of the same council, and must separately ensure there
    is no competing draft for the same final. A lone part or uncertain number
    never qualifies as a replacement.
    """
    day = draft.get("date")
    try:
        when = date.fromisoformat(day)
    except (TypeError, ValueError):
        return []
    kind = _fold(draft.get("type"))
    title = _fold(draft.get("title"))
    if when.isoformat() != day or not kind or not _DRAFT.search(title) or _NOTE.search(title):
        return []
    target = _identity(title, when.year)
    if not target:
        return []
    name, numbers, partial = target
    possible = []
    uncertain = partial
    for row in finals:
        if row.get("date") != day or _fold(row.get("type")) != kind:
            continue
        label = _fold(row.get("title"))
        url = row.get("url", "")
        if not url or url == draft.get("url") or "prompt" in url.lower():
            continue
        if _DRAFT.search(label + _fold(row.get("origin"))) or _NOTE.search(label):
            continue
        candidate = _identity(label, when.year)
        if not candidate or candidate[0] != name:
            continue
        _, other, split = candidate
        if any(numbers[k] != other[k] for k in numbers.keys() & other.keys()):
            continue
        if re.search(r"[-_/](?:part|vol|split)[-_]?[0-9]+", url, re.I):
            split = True
        possible.append(row)
        uncertain = uncertain or split or numbers != other
    if len(possible) == 1 and uncertain:
        return []
    return possible
