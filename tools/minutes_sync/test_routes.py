"""Discovery, publication timing and daily deduplication."""
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from tools.minutes_sync import network, routes, generic, overview
from tools.minutes_sync.test_watch import NOW, DRAFT

SITE='https://town.example/'
CURRENT=SITE+'minutes/'
NEW=SITE+'new/'
ENTRY=dict(name='甲町議会',status='yes',source=CURRENT)
LABEL='令和8年11月12日総務委員会会議録（速報版）【掲載日：令和8年11月23日】'

def page(url,links=None):
    return dict(text='甲町議会 会議録速報版',url=url,final=url,links=links or {},status='200')

class Routes(TestCase):
    def test_priority_and_relocation(self):
        attempts=[]
        def parse(url):
            attempts.append(url)
            return [dict(DRAFT,source=url)] if url==NEW else []
        def read(url,**kwargs):
            self.assertEqual(kwargs,dict(redirects=0))
            return page(url,{NEW:'会議録速報版'})
        item=dict(ENTRY,seeds=[NEW])
        records,location=routes.specialized(item,parse,read,True)
        self.assertEqual(attempts,[CURRENT,NEW])
        plan=dict(now=NOW,listed=records)
        self.assertFalse(routes.remember(item,location,[],plan))
        self.assertTrue(routes.remember(item,location,[dict(records[0],edition='速報版')],plan))
        self.assertEqual(item['previousSources'],[CURRENT])
        attempts.clear()
        routes.specialized(item,parse,read,True)
        self.assertEqual(attempts,[NEW])

    def test_no_automatic_external_hops_or_retries(self):
        for u in ('https://elsewhere.example/','http://town.example/','https://user@town.example/',NEW+'x.pdf'):
            self.assertFalse(routes.allowed(CURRENT,u))
        self.assertEqual(list(routes.alternatives(ENTRY,CURRENT,self.fail,{'status':'429'})),[])

    def test_legacy_official_directory(self):
        legacy='http://town.example/gikai/'
        self.assertTrue(routes.allowed(legacy,legacy+'minutes/'))
        self.assertTrue(routes.allowed(legacy,NEW))
        self.assertFalse(routes.allowed(NEW,legacy))
        self.assertFalse(routes.allowed(legacy,'http://outside.example/'))
        self.assertEqual(generic.candidates(page(legacy,{legacy+'1.pdf':LABEL})),[])

    def test_linked_notice_and_publication_date(self):
        def read(url,**kwargs):
            return page(url,{NEW:'会議録（速報版）','https://unrelated.example/':'速報版'}) if url==CURRENT else page(url,{NEW+'1.pdf':LABEL})
        result=routes.general(ENTRY,read,True)
        row,=generic.candidates(result)
        self.assertEqual(row['source'],NEW)
        self.assertEqual(row['date'],'2026-11-12')
        self.assertEqual(row['published'],'2026-11-23')
        self.assertEqual(row['title'],'総務委員会会議録（速報版）')

    def test_elapsed_uses_official_dates_only(self):
        rows=[dict(DRAFT,id='a'),dict(DRAFT,id='b')]
        records={'a':dict(firstSeen=NOW,acquiredAt=NOW),
                 'b':dict(firstSeen=NOW,published='2026-11-23',promoted=NOW)}
        group=routes.timings(rows,records)[DRAFT['type']]
        self.assertEqual(group['count'],2)
        self.assertEqual(group['draft'],dict(n=1,median=11))
        self.assertEqual(group['formal'],dict(n=0,median=None))
        self.assertEqual(group['seen']['n'],2)
        self.assertIsNone(routes.elapsed('2026-01-12','2026-01-01'))

    def test_one_daily_scan_even_with_active_drafts(self):
        root=Path(self.enterContext(TemporaryDirectory()))
        network.save(root/network.REGISTRY,{'13111':ENTRY})
        with patch.object(network.Provider,'discover',return_value=[DRAFT]) as poll:
            first=network.inspect(root,NOW)
            self.assertTrue(first['plans']['13111']['daily'])
            network.save(root/network.DAILY,first['daily'])
            self.assertEqual(network.inspect(root,NOW)['plans'],{})
            poll.assert_called_once_with(CURRENT)

    def test_active_draft_without_delisting_passed_to_db(self):
        draft=dict(DRAFT,edition='速報版')
        with patch.object(network.tokyo,'finals',return_value=[]) as search:
            network.Provider('13111',[draft,dict(DRAFT,edition='正式版')]).finals([2026])
            search.assert_called_once_with('13111',[2026],[draft])

    def test_http_exception_binds_source_url_and_exact_text(self):
        import json
        from tools.pack_meeting_library import generate
        row=dict(DRAFT,body='収録済みの本文',speeches=1,id='1234567890abcdef',
                 source='http://town.example/list',url='http://town.example/record.pdf')
        root=Path(self.enterContext(TemporaryDirectory()))
        def run(data,approved=None):
            generate('01234',[json.dumps(data)],root,reviewed_http=approved)
        key=('01234',row['source'],row['url'])
        proof={key:network.sha256(row['body'].encode()).hexdigest()}
        with self.assertRaises(ValueError):run(row)
        with self.assertRaises(ValueError):run(dict(row,body='未照合'),proof)
        with self.assertRaises(ValueError):run(dict(row,url='http://other.example/a.pdf'),proof)
        run(row,proof)
        self.assertTrue((root/'01234/catalog.js').is_file())

    def test_recheck_evidence(self):
        item=dict(source='https://town.example/',detail='会議録の案内')
        self.assertEqual(overview.review_fields(item),('', ['']*6, ''))
        batch=dict(kind='location',at='2026-12-30T12:00:00+09:00',locations=3,
                   note='資料 <標題>',evidence='https://town.example/list?a=1&x=2',
                   maintenanceEnd='2027-01-04 08:00')
        item['reviewBatch']=batch
        membership,cols,html=overview.review_fields(item)
        self.assertEqual(membership,'location maintenance')
        self.assertEqual(cols[1:4],[batch['at'],3,batch['note']])
        self.assertIn('資料 &lt;標題&gt;',html)
        self.assertIn('a=1&amp;x=2',html)
        self.assertIn('2027-01-04 08:00',html)
        batch.pop('maintenanceEnd')
        batch['kind']='formal'
        self.assertEqual(overview.review_fields(item)[0],'formal')
        for bad in ('javascript:alert(1)','//host/path','https://a@b/c','https://a/b c'):
            batch['evidence']=bad
            with self.assertRaises(ValueError):overview.review_fields(item)

    def test_published_supplement(self):
        root=network.ROOT
        extra=overview.additions(root)
        home=(root/'index.html').read_text()
        self.assertEqual(overview.refresh(root,home),home)
        for code,rows in extra.items():
            self.assertEqual(home.count('href="'+code+'/minutes.html"'),1)
            self.assertEqual(len(rows),len(set(r['url'] for r in rows)))
            actual={}
            for name in set(r['pack'] for r in rows):
                actual.update(network.read_block(root,code,name))
            self.assertEqual({k:len(v) for k,v in actual.items()},{r['id']:r['size'] for r in rows})
