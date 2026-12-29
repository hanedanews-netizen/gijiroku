import hashlib
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

if __package__:
    from . import prompt
else:
    import prompt


def listing(*items, encoding="cp932"):
    html = "<title>会議録（速報版）：三鷹市議会</title><p>委員会記録の速報版</p>"
    for path, label in items:
        html += f'<p><a href="{path}">{label}</a></p>'
    return html.encode(encoding)


ITEM = ("../reference/pdf/20261113kouseiprompt.pdf",
        "2026/11/13 令和8年厚生委員会会議記録（速報版）")
ROW = prompt.parse_listing(listing(ITEM))[0]
PDF = b"%PDF-1.6\n%%EOF"
TEXT = "[速報版]\n○委員長　ただいまから厚生委員会を開きます。\n" + "○委員　発言です。\n"*40


class PromptTest(unittest.TestCase):
    def test_listing(self):
        self.assertEqual(ROW, dict(date="2026-11-13", type="常任委員会",
            title="厚生委員会（速報版）", origin="PDF", source=prompt.SOURCE,
            url="https://www.gikai.city.mitaka.tokyo.jp/reference/pdf/20261113kouseiprompt.pdf",
            published=""))
        p = listing(("pdf/file.PDF?v=2#page=1", "令和８年９月７日　交通安全<em>特別委員会</em>速報版（掲載日：2026年10月3日）"), encoding="utf8")
        row, = prompt.parse_listing(p)
        self.assertEqual(row["date"], "2026-09-07")
        self.assertEqual(row["published"], "2026-10-03")
        self.assertEqual(row["title"], "交通安全特別委員会（速報版）")
        self.assertEqual(row["type"], "特別委員会")
        self.assertTrue(row["url"].endswith("/pdf/file.PDF?v=2"))

    def test_corrections_and_ambiguity(self):
        alt = ("new.pdf", ITEM[1] + "【訂正】")
        for pair in [(ITEM,alt), (alt,ITEM)]:
            rows = prompt.parse_listing(listing(*pair))
            self.assertEqual(len(rows),1)
            self.assertTrue(rows[0]["url"].endswith("/new.pdf"))
        with self.assertRaises(ValueError):
            prompt.parse_listing(listing(ITEM, ("other.pdf", ITEM[1])))

    def test_fail_closed(self):
        for data in [b"<title>maintenance</title>",listing(),listing(("//other.example/1.pdf", ITEM[1])),
                     listing(("x.pdf", "厚生委員会速報版")),listing(("x.pdf","2026年2月31日 厚生委員会"))]:
            with self.assertRaises(ValueError):
                prompt.parse_listing(data)
        empty = listing() + "現在、掲載中の速報版はありません。".encode("cp932")
        self.assertEqual(prompt.parse_listing(empty), [])

    @patch.object(prompt, "_read")
    def test_revalidation_and_removed_pdf(self, read):
        for key, header in [("etag","If-None-Match"), ("last_modified","If-Modified-Since")]:
            prev = {"url":ROW["url"], key:"abc"}
            read.side_effect = HTTPError(ROW["url"],304,"Not Modified",{},None)
            self.assertEqual(prompt.fetch(ROW,prev), (None,prev))
            self.assertEqual(read.call_args.args[2], {header:"abc"})
        for code in [404,410,429,500]:
            read.side_effect = HTTPError(ROW["url"],code,"error",{},None)
            with self.assertRaises(HTTPError) as err:
                prompt.fetch(ROW,prev)
            self.assertEqual(err.exception.code,code)

    @patch.object(prompt, "_read")
    def test_new_url_replaces_even_identical_bytes(self, read):
        read.return_value = PDF, {"ETag":'"b"',"Last-Modified":"Mon, 30 Nov 2026 05:15:24 GMT"}
        old = dict(url="https://www.gikai.city.mitaka.tokyo.jp/old.pdf",
                   sha256=hashlib.sha256(PDF).hexdigest(),etag='"a"')
        with tempfile.TemporaryDirectory() as temp, patch.object(subprocess, "run") as proc:
            proc.return_value.stdout = (TEXT+"\f").encode()
            body,meta = prompt.fetch(ROW,old,save_dir=temp)
            self.assertEqual(body,TEXT.strip())
            self.assertEqual(read.call_args.args[2],{})
            self.assertEqual(meta["etag"],'"b"')
            self.assertEqual((Path(temp)/(meta["sha256"]+".pdf")).read_bytes(),PDF)
            self.assertEqual(prompt.fetch(ROW,meta),(None,meta))
            self.assertEqual(proc.call_count,1)
            read.return_value = b"%PDF-1.7\n%%EOF", {"ETag":'"c"'}
            body,updated = prompt.fetch(ROW,meta,save_dir=temp)
            self.assertTrue(body)
            self.assertEqual(proc.call_count,2)
            self.assertNotEqual(updated["sha256"],meta["sha256"])
            self.assertEqual(len(list(Path(temp).glob("*.pdf"))),2)

    @patch.object(subprocess, "run")
    def test_pdf_validation(self, proc):
        for raw in (b"<html>Not found", b"%PDF-1.7"):
            with self.assertRaises(ValueError):
                prompt._extract(raw,ROW)
        proc.assert_not_called()
        for body in ("",TEXT.replace("厚生","文教"),TEXT.replace("速報版","正式"),TEXT+"\f\f"):
            proc.return_value.stdout = body.encode()
            with self.assertRaises(ValueError):
                prompt._extract(PDF,ROW)


if __name__=="__main__":
    unittest.main()
