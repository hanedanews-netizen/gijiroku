from email.message import Message
from unittest import TestCase, main
from unittest.mock import call, patch

if __package__:
    from . import formal
else:
    import formal


def page(content):
    return "<html><title>三鷹市議会</title>" + content + "</html>"


GROUP = "2026/administration/index.html"
SOURCE = formal.ROOT + GROUP
URL = formal.ROOT + "2026/administration/no8_text.html"
ROW = dict(date="2026-11-12", title="総務委員会", type="常任委員会",
           url=URL, source=SOURCE, origin="公式HTML")
ANNUAL = page('<a href="18/admin/index.html">平成18年</a>'
              f'<a href="{GROUP}">総務委員会</a>' * 2)
LINK = '<a href="no8_text.html">2026/11/12 令和8年総務委員会<strong>本文</strong></a>'
BODY = "◯委員長　ただいまより総務委員会を開会します。" + ("議事録。" * 100)
HTML = page('<h1>2026/11/12 令和8年総務委員会本文</h1>'
            '<!-- InstanceBeginEditable name="contents" -->'
            f'<TT>{BODY}<br>午後5時　散会</TT>↑この画面のトップへ'
            '<!-- InstanceEndEditable -->')


class TestFormal(TestCase):
    def test_only_listings_for_requested_year(self):
        with patch.object(formal, "_read", side_effect={formal.LIST: ANNUAL,
                                                       SOURCE: page(LINK * 2)}.__getitem__) as read:
            self.assertEqual(formal.discover([]), [])
            self.assertEqual(formal.discover([2026, 2026]), [ROW])
            self.assertEqual(read.call_args_list, [call(formal.LIST), call(SOURCE)])
            self.assertEqual(formal.discover([2027]), [])

    def test_legacy_date_and_budget_year(self):
        label = "2006.06.21 平成18年　三鷹駅前再開発事業対策特別委員会　本文"
        self.assertEqual(formal._label(label, formal._year("18")),
                         ("2006-06-21", "三鷹駅前再開発事業対策特別委員会"))
        self.assertEqual(formal._label("2026/9/30 令和7年度決算審査特別委員会本文", 2026),
                         ("2026-09-30", "令和7年度決算審査特別委員会"))

    def test_invalid_or_conflicting_listing_fails_closed(self):
        for link in ("", LINK.replace("2026", "2025"), LINK.replace("11/12", "02/30"),
                     LINK.replace("本文", "速報版本文"), LINK.replace("令和8", "令和7"),
                     LINK.replace("no8_", "https://example.org/no8_"),
                     LINK.replace("no8_", "../custom1/no8_"),
                     LINK + LINK.replace("総務", "文教")):
            with self.subTest(link=link), patch.object(formal, "_read", side_effect=[ANNUAL, page(link)]):
                with self.assertRaises(ValueError):
                    formal.discover([2026])
        with patch.object(formal, "_read", return_value=page("メンテナンス中")):
            with self.assertRaises(ValueError):
                formal.discover([2026])

    def test_fetch_refreshes_and_strips_navigation(self):
        with patch.object(formal, "_read", side_effect=[HTML, HTML.replace("午後5", "午後6")]) as read:
            self.assertEqual(formal.fetch(ROW), BODY + "\n午後5時　散会")
            self.assertEqual(formal.fetch(ROW), BODY + "\n午後6時　散会")
            self.assertEqual(read.call_args_list, [call(URL), call(URL)])

    def test_wrong_or_incomplete_body_is_never_returned(self):
        for html in (HTML[:-10], HTML.replace("11/12", "11/11"), HTML.replace("総務", "文教"),
                     HTML.replace("令和8", "令和7"), HTML.replace("本文", "速報版本文"),
                     HTML.replace(BODY, ""), HTML.replace("散会", "")):
            with self.subTest(heading=html[:90]), patch.object(formal, "_read", return_value=html):
                with self.assertRaises(ValueError):
                    formal.fetch(ROW)
        with self.assertRaises(ValueError):
            formal.fetch(dict(ROW, url="https://example.org/no8_text.html"))

    @patch.object(formal.time, "sleep")
    @patch.object(formal, "build_opener")
    def test_encoding_and_short_read(self, opener, sleep):
        response = opener.return_value.open.return_value.__enter__.return_value
        response.status = 200
        response.headers = Message()
        response.headers["Content-Type"] = "text/html"
        for encoding in ("utf-8", "cp932"):
            response.read.return_value = ANNUAL.encode(encoding)
            self.assertEqual(formal._read(formal.LIST), ANNUAL)
        response.headers["Content-Length"] = str(len(response.read.return_value) + 1)
        with self.assertRaises(ValueError):
            formal._read(formal.LIST)
        self.assertEqual(sleep.call_count, 3)


if __name__ == "__main__":
    main()
