import json
from pathlib import Path
import tempfile
from unittest import TestCase
from unittest.mock import patch
from tools.minutes_sync import network, overview, watch, generic, towns
from tools.minutes_sync.register import REGISTRY, LIBRARIES
from tools.minutes_sync.test_watch import DRAFT,FINAL,NOW,TEXT,CORRECTED,missing,pdf

class CrossCouncil(TestCase):
    def test_no_false_promotion_across_councils(self):
        state={'records':{}}
        rows=[]
        source=network.Provider('17361',rows)
        doc=dict(DRAFT,url='https://www.town.tsubata.lg.jp/uploaded/attachment/8584.pdf')
        params={'now':NOW,'listed':[doc],'daily':False}
        with patch.object(source,'fetch',return_value=pdf(row=doc)):
            _,errors=watch.reconcile(rows,state,params,lambda _:TEXT,lambda _:None,source)
        self.assertFalse(errors)
        rid=rows[0]['id']
        params.update(listed=[],daily=True)
        final=dict(FINAL,url=doc['url'],origin='PDF')
        with patch.object(source,'fetch',side_effect=missing()),patch.object(towns,'finals',return_value=[final]) as lookup,patch.object(towns,'fetch_final',return_value=CORRECTED) as get:
            changes,errors=watch.reconcile(rows,state,params,lambda _:TEXT,lambda _:None,source)
            self.assertEqual(lookup.call_args.args[:2],('17361',[2026]))
            get.assert_called_once_with(final)
        self.assertFalse(errors)
        self.assertEqual(changes,{rid:CORRECTED})
        self.assertEqual(rows[0]['edition'],'正式版')
        self.assertEqual(watch.validate(rows,state),[])

    def test_daily_scan_and_no_change(self):
        root=Path(self.enterContext(tempfile.TemporaryDirectory()))
        slugs={'01400':{'name':'甲町議会','status':'nohit','source':'https://a.example/'},
               '01401':{'name':'乙町議会','status':'limited','source':'https://b.example/'}}
        network.save(root/REGISTRY,slugs)
        page={'text':'一般質問の採決速報','links':{},'final':'https://a.example/','status':'200'}
        with patch.object(network.survey,'read',return_value=page) as read:
            first=network.inspect(root,'2026-12-30T08:02:00+09:00')
            self.assertEqual(read.call_count,2)
            self.assertEqual(first['plans'],{})
            self.assertEqual(first['daily']['checks'],{'01400':'ok','01401':'ok'})
            network.save(root/network.DAILY,first['daily'])
            repeat=network.inspect(root,'2026-12-30T08:12:00+09:00')
            self.assertIsNone(repeat['daily'])
            self.assertEqual(read.call_count,2)

    def test_general_excludes_results_and_other_hosts(self):
        label='令和8年11月12日総務委員会会議録（速報版）'
        page={'final':'https://town.example/','links':{'https://town.example/1.pdf':label,
              'https://town.example/2.pdf':label+'採決結果','https://other.example/3.pdf':label,
              'https://town.example/4.pdf':'速報版　議会だより'}}
        doc,=generic.candidates(page)
        self.assertEqual(doc['date'],'2026-11-12')
        self.assertEqual(doc['url'],'https://town.example/1.pdf')
        self.assertEqual(generic.candidates(page,False),[])

    def test_reused_urls_across_years(self):
        old=dict(FINAL,id=watch.digest(DRAFT['url'])[:16],edition='正式版')
        rows=[old]
        state={'records':{old['id']:dict(promoted=NOW,meta={'url':DRAFT['url']})}}
        fresh=dict(DRAFT,date='2027-11-12')
        with patch.object(watch.prompt,'discover',return_value=[fresh]),patch.object(watch.prompt,'fetch',return_value=pdf()):
            plan=watch.prepare(rows,state,NOW)
            self.assertTrue(plan['needed'])
            _,errors=watch.reconcile(rows,state,plan,lambda _:TEXT,lambda _:None)
        self.assertFalse(errors)
        self.assertEqual(len(rows),2)
        self.assertNotEqual(rows[0]['id'],rows[1]['id'])

    def test_published_packs_and_state(self):
        root=watch.ROOT
        items=network.load(root/REGISTRY)
        self.assertEqual(set(items),set(__import__('re').findall('data-listed="(\\d{5})"',(root/'index.html').read_text())))
        for path in (root/LIBRARIES).glob('*.json'):
            code=path.stem
            rows,state=network.library(root,code)
            watch.validate(rows,state)
            if not rows:continue
            self.assertIn(code+'/bulletins.html',(root/'index.html').read_text())
            self.assertTrue((root/code/'bulletins.html').is_file())
            for name in set(r['pack'] for r in rows):
                actual=network.read_block(root,code,name)
                self.assertEqual({r['id']:r['size'] for r in rows if r['pack']==name},{k:len(v) for k,v in actual.items()})
