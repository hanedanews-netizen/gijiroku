"""Exercise publication from a fresh PDF to a corrected official transcript."""
import re
import shutil
import tempfile
from pathlib import Path
from unittest import TestCase
from unittest.mock import patch
from urllib.error import HTTPError

from tools.minutes_sync import publish, watch

DRAFT = dict(date='2026-11-12',title='総務委員会（速報版）',type='常任委員会',
             source=watch.prompt.SOURCE, url=watch.formal.ROOT+'pdf/exampleprompt.pdf',
             published='',origin='PDF')
FINAL = dict(date=DRAFT['date'], title='総務委員会', type=DRAFT['type'], origin='公式HTML',
             source=watch.formal.ROOT+'2026/admin/index.html',
             url=watch.formal.ROOT+'2026/admin/no1_text.html')
TEXT = '○委員長　速報版の用語です。\n'*40
CORRECTED = '○委員長　正式な表記です。\n'*40
NOW = '2026-12-29T06:32:00+09:00'
LATER = '2026-12-30T06:32:00+09:00'
NEXT_DAY = '2026-12-31T06:32:00+09:00'


def pdf(text=TEXT, row=DRAFT):
    return text, dict(url=row['url'],sha256=watch.digest(text or TEXT))


def missing(code=404):
    return HTTPError(DRAFT['url'],code,'test',{},None)


class Cycle(TestCase):
    def setUp(self):
        self.rows = []
        self.state = dict(records={})
        self.texts = {}
        self.get = self.enterContext(patch.object(watch.prompt,'fetch',return_value=pdf()))
        self.listing = self.enterContext(patch.object(watch.prompt,'discover',return_value=[DRAFT]))
        self.finals = self.enterContext(patch.object(watch.formal,'discover',return_value=[]))
        self.read = self.enterContext(patch.object(watch.formal,'fetch',return_value=CORRECTED))
        self.assertFalse(self.sync())
        self.rid = self.rows[0]['id']
        self.rec = self.state['records'][self.rid]
        self.get.reset_mock()
        self.finals.reset_mock()

    def sync(self,now=NOW,daily=False):
        plan = watch.prepare(self.rows,self.state,now,daily)
        if not plan['needed']:
            return []
        self.delta,errors = watch.reconcile(self.rows,self.state,plan,
            lambda r:self.texts[r['id']],pause=lambda _:None)
        self.texts.update(self.delta)
        return errors

    def test_duplicate_checks_and_revisions(self):
        self.assertEqual(self.rows[0]['published'],'')
        self.assertEqual(self.rec['firstSeen'],NOW)
        self.sync()
        self.get.assert_not_called()
        self.finals.assert_not_called()
        self.get.return_value = pdf(None)
        self.sync(LATER)
        self.get.assert_called_once()
        self.finals.assert_called_once_with([2026])
        self.assertFalse(self.delta)
        self.get.return_value = pdf(CORRECTED)
        self.sync(LATER,daily=True)
        self.assertEqual(self.texts[self.rid],CORRECTED)
        self.assertEqual(self.rows[0]['edition'],'速報版')
        self.assertEqual(self.finals.call_count,2)

    def test_promote_while_listed_and_do_not_downgrade_next_day(self):
        self.get.return_value = pdf(None)
        self.finals.return_value = [FINAL]
        self.assertFalse(self.sync(LATER))
        self.finals.assert_called_once_with([2026])
        self.read.assert_called_once_with(FINAL)
        self.assertEqual(self.delta,{self.rid:CORRECTED})
        self.assertEqual(self.rec['promoted'],LATER)
        self.assertEqual(self.rec['draftTextSHA256'],watch.digest(TEXT))
        self.assertEqual(self.rec['formalTextSHA256'],watch.digest(CORRECTED))
        self.assertNotIn('delistedAt',self.rec)
        self.assertNotIn('removedAt',self.rec)
        self.get.reset_mock()
        # The council still links the PDF even after a temporary loss of its search result.
        self.finals.return_value = []
        self.assertFalse(self.sync(NEXT_DAY))
        self.get.assert_not_called()
        self.read.assert_called_once()
        row, = self.rows
        self.assertEqual((row['id'],row['edition'],row['url']),(self.rid,'正式版',FINAL['url']))
        self.assertEqual(self.rec['promoted'],LATER)
        self.assertEqual(self.texts,{self.rid:CORRECTED})
        self.assertFalse(self.delta)
        self.assertEqual(len(self.state['records']),1)
        self.assertFalse(watch.prepare(self.rows,self.state,NEXT_DAY)['needed'])

    def test_new_bulletin_and_final_in_the_same_daily_run(self):
        second = dict(DRAFT,date='2026-12-15',url=DRAFT['url']+'?new',published='2026-12-28')
        official = dict(FINAL,date=second['date'],url=FINAL['url']+'?new',published='2026-12-30')
        self.listing.return_value = [second,DRAFT]
        self.get.side_effect = lambda row,previous=None: pdf(None if previous else TEXT,row)
        self.finals.return_value = [official]
        self.assertFalse(self.sync(LATER))
        self.finals.assert_called_once_with([2026])
        self.read.assert_called_once_with(official)
        self.assertEqual(len(self.rows),2)
        self.assertEqual(self.state['formalCheckedCount'],2)
        new, = [r for r in self.rows if r['date']==second['date']]
        self.assertEqual((new['edition'],new['url']),('正式版',official['url']))
        rec = self.state['records'][new['id']]
        self.assertEqual((rec['firstSeen'],rec['promoted']),(LATER,LATER))
        self.assertEqual((new['published'],rec['formalPublished']),(second['published'],official['published']))
        self.assertEqual(rec['meta']['url'],second['url'])
        self.assertEqual(rec['draftTextSHA256'],watch.digest(TEXT))
        self.assertEqual(self.delta,{new['id']:CORRECTED})
        self.assertEqual(self.texts[self.rid],TEXT)

    def test_formal_service_outage_preserves_listed_draft_then_retries(self):
        self.get.return_value = pdf(None)
        self.finals.side_effect = TimeoutError('official listing unavailable')
        self.assertTrue(self.sync(LATER))
        self.read.assert_not_called()
        self.assertEqual(self.rows[0]['edition'],'速報版')
        self.assertFalse(self.rows[0]['sourceMissing'])
        self.assertNotIn('promoted',self.rec)
        self.assertFalse(self.delta)
        self.assertEqual(self.texts,{self.rid:TEXT})
        self.assertEqual(self.state['dailyFailures'],1)
        self.assertEqual(self.rec['lastFormalCheck'],NOW)
        self.finals.side_effect = None
        self.finals.return_value = [FINAL]
        self.assertFalse(self.sync(NEXT_DAY))
        self.assertEqual(self.finals.call_count,2)
        self.assertEqual(self.texts,{self.rid:CORRECTED})
        self.assertEqual(self.state['dailyFailures'],0)
        self.assertEqual(self.rec['lastFormalCheck'],NEXT_DAY)

    def test_final_body_must_be_verified_even_if_text_is_unchanged(self):
        self.get.return_value = pdf(None)
        self.finals.return_value = [FINAL]
        self.read.side_effect = TimeoutError('official body unavailable')
        self.assertTrue(self.sync(LATER))
        self.assertNotIn('promoted',self.rec)
        self.assertEqual(self.rows[0]['url'],DRAFT['url'])
        self.assertEqual(self.texts,{self.rid:TEXT})
        self.read.side_effect = None
        self.read.return_value = TEXT
        self.assertFalse(self.sync(NEXT_DAY))
        self.assertEqual(self.read.call_count,2)
        self.assertFalse(self.rec['textChanged'])
        self.assertEqual(self.rows[0]['url'],FINAL['url'])
        self.assertEqual(self.rows[0]['edition'],'正式版')
        self.assertEqual(self.texts,{self.rid:TEXT})

    def test_new_url_and_explicit_publication_date(self):
        revised = dict(DRAFT,url=DRAFT['url']+'?v=2',published='2026-12-28')
        self.listing.return_value = [revised]
        self.get.return_value = pdf(CORRECTED,revised)
        self.sync()
        self.assertEqual(len(self.rows),1)
        self.assertEqual(self.rows[0]['published'],'2026-12-28')
        self.assertEqual(self.rows[0]['id'],self.rid)
        self.assertEqual(self.rec['firstSeen'],NOW)
        self.assertEqual(self.texts[self.rid],CORRECTED)

    def test_disappeared_link_while_pdf_still_served(self):
        self.listing.return_value = []
        self.get.return_value = pdf(None)
        self.sync()
        self.finals.assert_called_once_with([2026])
        self.assertFalse(self.rows[0]['sourceMissing'])
        self.sync()
        self.get.assert_called_once()
        self.listing.return_value = [DRAFT]
        self.sync()
        self.assertNotIn('delistedAt',self.rec)

    def test_network_error_is_not_deletion(self):
        for exc in [missing(403),missing(503),TimeoutError('temporary')]:
            self.finals.reset_mock()
            self.get.side_effect = exc
            self.assertTrue(self.sync(LATER,True))
            self.assertFalse(self.rows[0]['sourceMissing'])
            self.finals.assert_called_once_with([2026])
        self.listing.side_effect = ValueError('layout changed')
        self.get.side_effect = None
        self.get.return_value = pdf(None)
        self.assertTrue(self.sync(LATER,True))
        self.assertNotIn('delistedAt',self.rec)
        self.assertEqual(self.get.call_count,4)

    def test_hold_bad_or_ambiguous_final(self):
        self.get.side_effect = missing(410)
        self.finals.return_value = [FINAL,dict(FINAL,url=FINAL['url']+'?v=2')]
        self.assertTrue(self.sync(LATER))
        self.read.assert_not_called()
        self.finals.return_value = [FINAL]
        self.read.side_effect = ValueError('truncated')
        self.assertTrue(self.sync(LATER,True))
        self.assertEqual(self.rows[0]['edition'],'速報版')
        self.assertEqual(self.texts[self.rid],TEXT)
        self.assertNotIn('promoted',self.rec)

    def test_missing_then_final_then_reappearing_pdf(self):
        self.get.side_effect = missing()
        self.sync(LATER)
        self.assertTrue(self.rows[0]['sourceMissing'])
        self.assertEqual(self.texts[self.rid],TEXT)
        self.assertEqual(self.rec['removedAt'],LATER)
        self.finals.return_value = [FINAL]
        self.sync(LATER,True)
        self.read.assert_called_once_with(FINAL)
        self.assertTrue(self.rec['textChanged'])
        self.assertEqual(self.rows[0]['id'],self.rid)
        self.assertEqual(self.rows[0]['url'],FINAL['url'])
        self.assertEqual(self.rows[0]['edition'],'正式版')
        self.assertEqual(self.texts[self.rid],CORRECTED)
        self.sync(LATER,True)
        self.assertEqual(len(self.rows),1)
        self.assertEqual(self.get.call_count,2)

    def test_real_search_packs_and_directory(self):
        root = Path(self.enterContext(tempfile.TemporaryDirectory()))
        (root/'13204/data').mkdir(parents=True)
        (root/'assets').mkdir()
        for name in ('index.html','13204/index.html','assets/meeting-library.js'):
            shutil.copyfile(watch.ROOT/name,root/name)
        (root/'13204/catalog.js').write_text('const meetings=[];\n')
        (root/publish.MANIFEST).write_text('old  13204/catalog.js\nold  index.html\n')
        publish.build(root,self.rows,self.delta)
        saved = watch.load_rows(root)[0]
        previous_page = (root/'13204/index.html').read_text()
        self.assertEqual(publish.body(root,saved),TEXT)
        self.assertIn(DRAFT['url'],(root/'index.html').read_text())
        self.get.return_value = pdf(None)
        self.finals.return_value = [FINAL]
        self.sync(LATER)
        publish.build(root,self.rows,self.delta)
        live, = watch.load_rows(root)
        page = (root/'13204/index.html').read_text()
        self.assertNotEqual(previous_page,page)
        from base64 import b64decode
        import zstandard
        parts = re.findall(r"unpackMinutes\('([^']+)'\)",page)
        decoded = [zstandard.ZstdDecompressor().decompress(b64decode(p)) for p in parts]
        self.assertEqual(decoded,[(root/'13204/catalog.js').read_bytes()[15:-2],(root/'13204/sources.csv').read_bytes()])
        self.assertEqual(publish.body(root,live),CORRECTED)
        self.assertNotEqual(live['pack'],saved['pack'])
        self.assertEqual(publish.body(root,saved),TEXT)
        self.assertNotIn(DRAFT['url'],(root/'index.html').read_text())
        self.assertIn('正式版',(root/'13204/sources.csv').read_text())
        self.assertIn(live['pack'],(root/publish.MANIFEST).read_text())
