import base64
import csv
import hashlib
import io
import json
from pathlib import Path
import re
import unittest

import zstandard

from tools.minutes_sync.viewer import render


ROOT = Path(__file__).resolve().parents[2]
DRAFT = dict(id='0123456789abcdef', date='2026-12-10', type='本会議', title='本会議（一般質問のみ）',
             url='https://example.org/draft.pdf', source='https://example.org/list?a=1&b=2',
             origin='PDF', pack='2026-0123456789abcdef.bin', size=67, speeches=2,
             firstSeen='2026-12-11T10:30:00+09:00', published='', edition='速報版',
             sourceMissing=True, delistedAt='2026-12-20T08:10:01+09:00')


def decode(page):
    blocks = re.findall(r"unpackMinutes\('([A-Za-z0-9+/=]+)'\)", page)
    catalog, ledger = (zstandard.ZstdDecompressor().decompress(base64.b64decode(b)) for b in blocks)
    return json.loads(catalog), list(csv.DictReader(io.StringIO(ledger.decode('utf-8-sig'))))


class BulletinPage(unittest.TestCase):
    def test_versions_and_csv(self):
        final = dict(DRAFT, id='fedcba9876543210', date='2026-12-09', edition='正式版',
                     sourceMissing=False, promoted='2026-12-28T11:00:00+09:00', published='2026-12-10',
                     title='本会議', origin='公式HTML', url='https://example.org/official')
        rows = [final, DRAFT]
        page = render(ROOT, '13111', '大田区議会', rows)
        self.assertIn('大田区議会の会議録', page)
        self.assertIn('速報版として収録した会議だけ', page)
        self.assertIn('校正前', page)
        self.assertNotIn('市議会の速報一覧', page)
        self.assertIn('https://example.org/list?a=1&amp;b=2', page)
        self.assertNotIn('<script src=', page)
        self.assertIn('HDITranscriptViews', page)
        self.assertIn('createObjectURL', page)
        catalog, ledger = decode(page)
        self.assertEqual(catalog, [DRAFT, final])
        self.assertEqual(rows, [final, DRAFT])
        self.assertEqual(ledger[0]['会議名'], DRAFT['title'])
        self.assertEqual(ledger[0]['速報原典削除'], '確認済み')
        self.assertEqual(ledger[0]['速報一覧削除確認日時'], DRAFT['delistedAt'])
        self.assertEqual(ledger[0]['速報掲載日'], '')
        self.assertEqual(ledger[0]['速報初回確認日時'], DRAFT['firstSeen'])
        self.assertEqual(ledger[1]['正式版反映日時'], final['promoted'])
        self.assertEqual(ledger[1]['版'], '正式版')
        self.assertEqual(ledger[1]['原典'], final['url'])

    def test_escape_and_reject_unsafe_paths(self):
        title = '=1+1</script><script>oops()</script>'
        page = render(ROOT, '13111', '<非公式>区', [dict(DRAFT, title=title, private='PRIVATE_DATA')])
        self.assertNotIn(title, page)
        self.assertIn('&lt;非公式&gt;区議会', page)
        rows, ledger = decode(page)
        self.assertEqual(rows[0]['title'], title)
        self.assertNotIn('private', rows[0])
        self.assertEqual(ledger[0]['会議名'], "'" + title)
        for change in [dict(url='javascript:alert(1)'), dict(source='data:,X'),
                       dict(pack='../x.bin'), dict(edition='不明')]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                render(ROOT, '13111', '大田区', [dict(DRAFT, **change)])
        with self.assertRaises(ValueError):
            render(ROOT, '../', '大田区', [DRAFT])
        with self.assertRaises(ValueError):
            render(ROOT, '13111', '大田区', [DRAFT, DRAFT])

    def test_supplement_does_not_mislabel_other_material_as_final(self):
        for label in ('一般質問・答弁','一般質問（掲載用）','一般質問全文','正式版未確認'):
            row=dict(DRAFT,edition=label,title='会議の公開資料')
            page=render(ROOT,'01454','甲町議会',[row],supplement=True,notice='一般質問のみ <sample>')
            rows,ledger=decode(page)
            self.assertEqual(rows[0]['edition'],label)
            self.assertEqual(ledger[0]['版'],label)
            self.assertIn('一般質問のみ &lt;sample&gt;',page)
            self.assertIn("label.textContent=m.edition;",page)
            with self.assertRaises(ValueError):
                render(ROOT,'01454','甲町議会',[row])
        with self.assertRaises(ValueError):
            render(ROOT,'01454','甲町議会',[DRAFT],supplement=True)

    def test_existing_body_hash_and_retry(self):
        row = json.loads((ROOT/'13204/catalog.js').read_text(encoding='utf8').split('=',1)[1].strip().rstrip(';'))[0]
        page = render(ROOT, '13204', '三鷹市議会', [dict(row, edition='速報版')])
        self.assertIn(hashlib.sha256((ROOT/'13204/data'/row['pack']).read_bytes()).hexdigest(), page)
        self.assertIn('no-store', page)
        self.assertIn('?retry=', page)
        self.assertEqual(decode(render(ROOT,'13111','大田区',[])), ([], []))


if __name__ == '__main__':
    unittest.main()
