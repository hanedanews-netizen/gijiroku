import json
from pathlib import Path
import unittest

if __package__:
    from .identity import match
else:
    from identity import match


def row(title, *, day="2026-11-12", kind="常任委員会", url="https://www.gikai.city.mitaka.tokyo.jp/reference/2026/administration/no8_text.html"):
    return dict(date=day, title=title, type=kind, url=url, origin="公式HTML")


class TestIdentity(unittest.TestCase):
    def setUp(self):
        self.draft = dict(row("総務委員会（速報版）"), origin="PDF",
                          url="https://www.gikai.city.mitaka.tokyo.jp/reference/pdf/20261112soumuprompt.pdf")

    def test_real_catalog(self):
        path = Path(__file__).resolve().parents[2] / "13204" / "catalog.js"
        records = json.loads(path.read_text(encoding="utf8").split("=", 1)[1].strip().rstrip(";"))
        draft_titles = {r["title"] for r in records if "速報版" in r["title"]}
        # Construct a same-day pair from real titles without assuming any specific draft remains online.
        titles = draft_titles or {"総務委員会（速報版）"}
        for title in titles:
            official = next((r for r in records if r["title"] == title.replace("（速報版）", "")), None)
            if official is None:
                continue
            draft = dict(self.draft, date=official["date"], title=title, type=official["type"])
            self.assertEqual(match(draft, [official]), [official])
        self.assertTrue(any(r["title"] == "総務委員会" for r in records))

    def test_date_body_and_type(self):
        same = row("令和８年　総 務 委員会 会議録（本文）")
        self.assertEqual(match(self.draft, [
            row("総務委員会", day="2026-11-11"), row("厚生委員会"),
            row("総務委員会", kind="特別委員会"), row("令和７年総務委員会"), same,
        ]), [same])
        self.assertEqual(match(dict(self.draft,date=""), [row("総務委員会",day="")]), [])

    def test_provisional_or_abridged(self):
        self.assertEqual(match(self.draft, [
            row("総務委員会（速報版）"), row("総務委員会（要点）"),
            row("総務委員会", url=self.draft["url"]), row("総務委員会（未定稿）")
        ]), [])
        self.assertEqual(match(row("総務委員会"), [row("総務委員会")]), [])

    def test_numbers_and_multiple_candidates(self):
        draft = dict(self.draft,title="第３回定例会（第５号）【速報版】",type="本会議・定例会")
        a,b,c = [row(t,kind=draft["type"],url=f"https://example.org/{i}") for i,t in enumerate(
            ["第3回定例会（第5号）","第3回定例会（第4号）","第2回定例会（第5号）"])]
        self.assertEqual(match(draft,[a,b,c]), [a])
        self.assertEqual(match(draft,[b,c]), [])
        vague = dict(draft,title="第３回定例会（速報版）")
        self.assertEqual(match(vague,[a]), [])
        self.assertEqual(match(vague,[a,b]), [a,b])
        self.assertEqual(len(match(draft,[a,dict(a,url="https://example.org/other")])), 2)

    def test_parts(self):
        a,b = row("総務委員会（第１分冊）"),row("総務委員会（第２分冊）", url="https://example.org/2")
        self.assertEqual(match(self.draft,[a]), [])
        for left,right in [("（１）","（２）"), ("（上）","（下）"), ("（分冊1/2）","（分冊2/2）")]:
            parts = [row("総務委員会"+suffix, url=f"https://example.org/{i}")
                     for i,suffix in enumerate((left, right))]
            self.assertEqual(match(self.draft,parts), parts)
        self.assertEqual(match(self.draft,[a,b]), [a,b])
        self.assertEqual(match(self.draft,[a,row("総務委員会")]), [a,row("総務委員会")])
        self.assertEqual(match(self.draft,[row("総務委員会",url="https://example.org/data_part1.pdf")]), [])

    def test_budget_year(self):
        d = dict(self.draft,title="令和8年度予算審査特別委員会（速報版）", type="特別委員会")
        self.assertEqual(match(d,[row("令和7年度予算審査特別委員会",kind=d["type"])]), [])


if __name__ == "__main__":
    unittest.main()
