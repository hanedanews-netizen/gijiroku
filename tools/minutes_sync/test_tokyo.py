import unittest
from urllib.error import HTTPError
from urllib.parse import quote
from unittest.mock import patch

if __package__:
    from . import tokyo, towns
else:
    import tokyo, towns


def listed(code, label, path="/a.pdf"):
    return tokyo._parse(code, tokyo.SOURCES[code], f'速報版<a href="{path}">{label}</a>')[0]


def page(name, url):
    return f'<html><a href="{url}">{name}</a></html>'


def voice_link(label, serial):
    title = quote(label, encoding="cp932")
    return (f"winopen('voiweb.exe?ACT=200&KENSAKU=0&SORT=1&KTYP=0,1,2&KGTP=1"
            f"&FYY=2026&TYY=2026&TITL_SUBT={title}&KGNO=2&FINO={serial}&UNID=k_R08032500051')")


class TestTokyo(unittest.TestCase):
    def test_ota(self):
        row = listed("13111", "令和8年第4回定例会（第3日）令和8年12月7日（PDF：794KB）")
        self.assertEqual(row["date"], "2026-12-07")
        self.assertEqual(row["type"], "本会議・定例会")
        self.assertEqual(row["title"], "第4回定例会（第3日）（速報版）")
        self.assertEqual(row["published"], "")
        tokyo._validate_body(row, "令和８年第４回定例会第３日（12/7）大田区議会会議録速報版\n○議長　" + "発言。" * 100)
        with self.assertRaises(ValueError):
            listed("13111", "令和8年第4回定例会令和8年12月7日", "https://example.com/untrusted.pdf")

    def test_setagaya_excludes_ud_talk(self):
        doc = ("会議録（速報版）" + page("令和8年第4回定例会 令和8年11月25日【UDトーク】", "/ud.pdf")
               + page("企画総務常任委員会 令和8年11月25日（PDF：187KB）", "/kisou.pdf"))
        with patch.object(tokyo, "_html", return_value=doc):
            rows = tokyo.discover("13112")
        self.assertEqual([r["title"] for r in rows], ["企画総務常任委員会（速報版）"])

    def test_musashino(self):
        title = "総務委員会（11月9日） （PDF 501.3KB）"
        r = listed("13203", title, "/261109soumu.pdf")
        self.assertEqual(r["date"], "2026-11-09")
        with self.assertRaises(ValueError):
            listed("13203", title, "/261110soumu.pdf")

    def test_fuchu_excerpts_and_split(self):
        label = "令和8年第4回府中市議会定例会特別委員会記録（速報版）"
        document = (label + page("総務委員会記録（速報版）12月3日開催", "/soumu.pdf")
                    + page("学校施設老朽化対策特別委員会記録(速報版)(1)12月11日開催", "/school1.pdf")
                    + page("学校施設老朽化対策特別委員会記録(速報版)(2)12月11日開催", "/school2.pdf"))
        with patch.object(tokyo.time, "sleep"), patch.object(tokyo, "_html", side_effect=[
                "議会の審議情報" + page(label, "sample.html"), document]):
            draft, part1, part2 = tokyo.discover("13206")
        self.assertIn("審査部分", draft["title"])
        self.assertIn("説明部分", part1["title"])
        self.assertNotEqual(part1["title"], part2["title"])
        final = dict(draft, title="総務委員会", origin="公式検索", url="https://example.com/final")
        self.assertEqual(tokyo.match(draft, [final]), [final])
        self.assertEqual(tokyo.match(part1, [dict(final, title="学校施設老朽化対策特別委員会",
                                                date=part1["date"], type=part1["type"])]), [])

    def test_koganei_known_empty(self):
        empty = "<html>小金井市議会 会議録未定稿</html>"
        with patch.object(tokyo, "_html", return_value=empty):
            self.assertEqual(tokyo.discover("13210"), [])
        with patch.object(tokyo, "_html", return_value=empty + page("総務委員会 令和８年１１月２日", "/m.pdf")):
            self.assertEqual(tokyo.discover("13210")[0]["date"], "2026-11-02")
        with patch.object(tokyo, "_html", return_value="<html>メンテナンス中</html>"):
            with self.assertRaises(ValueError):
                tokyo.discover("13210")

    def test_conditional_pdf_validation(self):
        row = listed("13112", "議会運営委員会 令和8年11月26日")
        prev = dict(url=row["url"], etag='"sample"')
        with patch.object(tokyo, "_read", side_effect=HTTPError(row["url"], 304, "", {}, None)) as read:
            self.assertEqual(tokyo.fetch(row, prev), (None, prev))
            read.assert_called_once_with(row["url"], {"If-None-Match": '"sample"'})
        with patch.object(tokyo, "_read", return_value=(b"%PDF-1.4 corrupted", {})):
            with self.assertRaises(ValueError):
                tokyo.fetch(row)

    @patch.object(tokyo.time, "sleep")
    def test_voices_formal_replacement(self, sleep):
        row = listed("13111", "令和8年第1回定例会（第5日）令和8年3月25日")
        title = "令和　８年　第１回　定例会－03月25日-05号"
        listing = ("会議日程一覧 2件の日程がヒット" + voice_link(title.replace("05号", "目次"), 991)
                   + voice_link(title, 992))
        doc = (f'<TITLE>{title}</TITLE><A NAME="HUID414"></A>会議録<BR>○議長　'
               + "本会議。" * 100 + '<BR>閉会<FORM METHOD="POST">')
        with patch.object(tokyo, "_html", side_effect=[listing, doc, doc.replace("25日", "26日")]):
            candidates = tokyo.match(row, tokyo.finals("13111", [2026]))
            self.assertEqual(len(candidates), 1)
            self.assertIn("○議長", tokyo.fetch_final(candidates[0]))
            with self.assertRaises(ValueError):
                tokyo.fetch_final(candidates[0])

    @patch.object(tokyo.time, "sleep")
    def test_active_committee_is_checked_without_accepting_another_draft(self, sleep):
        row = listed("13112", "企画総務常任委員会 令和8年11月25日")
        title = "令和８年 １１月 企画総務常任委員会－11月25日-01号"
        listing = ("会議日程一覧 2件の日程がヒット" + voice_link(title, 991)
                   + voice_link(title.replace("委員会", "委員会（未定稿）"), 992))
        with patch.object(tokyo, "_html", return_value=listing) as read:
            candidates = tokyo.finals("13112", [2026], [row])
            self.assertEqual(read.call_count, 1)
            self.assertIn("KGTP=3", read.call_args.args[0])
        self.assertEqual(len(candidates), 1)
        self.assertEqual(tokyo.match(row, candidates), candidates)
        doc = (f'<TITLE>{title}</TITLE><A NAME="HUID414"></A>会議録（校正前）<BR>○委員長　'
               + "会議。" * 150 + '<BR>閉会<FORM METHOD="POST">')
        with patch.object(tokyo, "_html", return_value=doc), self.assertRaises(ValueError):
            tokyo.fetch_final(candidates[0])

    @patch.object(tokyo.time, "sleep")
    def test_dbsr_follows_only_active_committee(self, sleep):
        root = tokyo.DBSR["13203"]
        source = root + "100000?Template=list&QueryType=New&Cabinet=3&TermStart=2026-01-01&TermEnd=2026-12-31"
        home = "武蔵野市議会会議録" + page("総務委員会", source) + page("文教委員会", source.replace("=3&", "=4&"))
        draft = listed("13203", "総務委員会（11月9日）", "/261109soumu.pdf")
        item = (f'<div class="ans-title"><div class="ans-title__name"><a href="{root}'
                '256691?Template=document&Id=6135#all">令和８年　総務委員会　本文</a></div>'
                '<div class="ans-title__date">開催日: 2026-11-09</div></div>')
        with patch.object(tokyo, "_html", side_effect=[home, item + item.replace("本文", "名簿")]) as read:
            candidates = tokyo.finals("13203", [2026], [draft])
        self.assertEqual(len(candidates), 1)
        self.assertEqual(tokyo.match(draft, candidates), candidates)
        self.assertEqual([call.args[0] for call in read.call_args_list], [root, source])
        with patch.object(towns, "dbsr_body", return_value="正式な発言本文") as body:
            self.assertEqual(tokyo.fetch_final(candidates[0]), "正式な発言本文")
            body.assert_called_once_with(candidates[0], root, "武蔵野市議会")
        with patch.object(tokyo, "_html") as read:
            self.assertEqual(tokyo.finals("13203", [2026], []), [])
            read.assert_not_called()


if __name__ == "__main__":
    unittest.main()
