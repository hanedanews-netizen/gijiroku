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
        self.get.return_value = pdf(None)
        self.sync(LATER)
        self.get.assert_called_once()
        self.assertFalse(self.delta)
        self.get.return_value = pdf(CORRECTED)
        self.sync(LATER,daily=True)
        self.assertEqual(self.texts[self.rid],CORRECTED)
        self.assertEqual(self.rows[0]['edition'],'速報版')
        self.finals.assert_not_called()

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
            self.get.side_effect = exc
            self.assertTrue(self.sync(LATER,True))
            self.assertFalse(self.rows[0]['sourceMissing'])
            self.finals.assert_not_called()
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
        page = root/'13204/index.html'
        html = re.sub(r'versions/catalog-[a-f0-9]+[.]js','catalog.js',page.read_text())
        page.write_text(re.sub(r'versions/viewer-[a-f0-9]+[.]js','../assets/meeting-library.js',html))
        (root/'13204/catalog.js').write_text('const meetings=[];\n')
        (root/publish.MANIFEST).write_text('old  13204/catalog.js\nold  index.html\n')
        publish.build(root,self.rows,self.delta)
        saved = watch.load_rows(root)[0]
        previous, = (root/'13204/versions').glob('catalog-*.js')
        self.assertIn(previous.name,(root/'13204/index.html').read_text())
        self.assertEqual(publish.body(root,saved),TEXT)
        self.assertIn(DRAFT['url'],(root/'index.html').read_text())
        self.get.side_effect = missing()
        self.finals.return_value = [FINAL]
        self.sync(LATER)
        publish.build(root,self.rows,self.delta)
        live, = watch.load_rows(root)
        current, = [p for p in (root/'13204/versions').glob('catalog-*.js') if p!=previous]
        self.assertTrue(previous.exists())
        self.assertIn(current.name,(root/'13204/index.html').read_text())
        self.assertEqual(current.read_bytes(),(root/'13204/catalog.js').read_bytes())
        self.assertEqual(publish.body(root,live),CORRECTED)
        self.assertNotEqual(live['pack'],saved['pack'])
        self.assertEqual(publish.body(root,saved),TEXT)
        self.assertNotIn(DRAFT['url'],(root/'index.html').read_text())
        self.assertIn('正式版',(root/'13204/sources.csv').read_text())
        self.assertIn(live['pack'],(root/publish.MANIFEST).read_text())
