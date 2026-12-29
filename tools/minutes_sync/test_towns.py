import unittest
from unittest.mock import patch
from urllib.error import HTTPError

from lxml import html

if __package__:
    from . import towns
else:
    import towns


def listing(code, inner):
    return html.fromstring(f'<html><title>{towns._NAMES[code]}議会会議録</title><body>{inner}</body></html>')


def example(code, section, label, tail=''):
    return listing(code,f'<h2>{section}</h2><a href="/record.pdf">{label}</a>{tail}')


class TownTests(unittest.TestCase):
    def tearDown(self):
        towns._pending.clear()

    def test_tsubata_current_and_former_on_one_page(self):
        code = '17361'
        page = listing(code, """
        更新日 2026年12月25日
        <h2>議会会議録 速報版</h2>
        <p><a href="/a.pdf">津幡町議会12月会議 [PDF]</a>（令和８年12月４日～11日）</p>
        <p>速報版は正式版掲載後に削除します。</p>
        <h2>令和8年津幡町議会 会議録</h2>
        <p><a href="/b.pdf">津幡町議会10月会議</a>（令和8年10月21日）</p>""")
        with patch.object(towns,'_document',return_value=page):
            draft, = towns.discover(code)
            final, = towns.finals(code,[2026])
        self.assertEqual((draft['date'],draft['published'],draft['title']),('2026-12-04','','12月会議（速報版）'))
        self.assertEqual((final['date'],final['title']),('2026-10-21','10月会議'))
        annual = example(code,'令和8年津幡町議会 会議録','津幡町議会12月会議','（令和8年12月4日）')
        self.assertEqual(towns._listed(code,annual),[])
        self.assertEqual(towns._listed(code,annual,years={2026})[0]['title'],draft['title'].removesuffix('（速報版）'))

    def test_shinhidaka_year_from_section_and_explicit_unedited_label(self):
        code='01610'
        label='12月定例会（第7回）1日目◆9日（火曜日）'
        draft, = towns._listed(code,example(code,'令和7年定例会・臨時会','【未定稿】'+label))
        self.assertEqual(draft['type'],'本会議・定例会')
        self.assertEqual(draft['date'],'2025-12-09')
        final, = towns._listed(code,example(code,'令和7年定例会・臨時会',label),years={2025})
        self.assertEqual(final['url'],draft['url'])
        self.assertEqual(final['title'],draft['title'].removesuffix('（速報版）'))

    def test_kunimi_date_is_not_convocation_and_title_from_transcript(self):
        code='07303'
        page=example(code,'令和5年','令和5年第7回臨時会会議録（速報版）')
        body = ('令和５年 国見町議会 会議録 第７回定例会\n目次 第１号（１２月５日）\n'
                '招集告示 令和５年１１月２４日\n議長（議員君） '+'発言です。'*100)
        with patch.object(towns,'_pdf',return_value=(body,{})) as download, patch.object(towns.time,'sleep'):
            draft, = towns._listed(code,page)
            self.assertEqual((draft['date'],draft['type']),('2023-12-05','本会議・定例会'))
            self.assertEqual(towns.fetch(draft)[0],body)
            self.assertEqual(towns._listed(code,page,known=[draft]),[draft])
            download.assert_called_once()
        self.assertEqual(towns.finals(code,[2023]),[])
        with self.assertRaises(ValueError):
            towns._kunimi(body.replace('第１号','第２号'))

    def test_kunimi_checks_the_search_even_while_draft_remains(self):
        draft = towns._row('07303','2026-06-12','第2回定例会（6月）',towns.SOURCES['07303'])
        label = '令和8年6月12日 第2回国見町議会定例会 会議録 全日程'
        search = listing('07303',f'<a href="full.pdf">{label}</a>' * 2 +
                         f'<a href="draft.pdf">{label}（暫定版）</a>'
                         f'<a href="other.pdf">{label.replace("12日","13日")}</a>'
                         f'<a href="one.pdf">{label.replace("全日程","1日目")}</a>'
                         f'<a href="https://example.org/new.pdf">{label}</a>')
        with patch.object(towns,'_document',return_value=search) as get:
            row, = towns.finals('07303',[2026],[draft])
            get.assert_called_once_with(towns._KUNIMI)
        self.assertEqual(row['url'],'https://ssp.kaigiroku.net/tenant/kunimi/full.pdf')
        self.assertEqual(row['title'],'第2回定例会（6月）')
        text = '令和8年 国見町議会 会議録 第2回定例会 第1号（6月12日） 議長（氏名君）' + '本文'*170
        with patch.object(towns,'_pdf',return_value=(text,{})) as read:
            self.assertEqual(towns.fetch_final(row),text)
            read.assert_called_once_with(row['url'])
        with patch.object(towns,'_pdf',return_value=('校正前'+text,{})):
            with self.assertRaises(ValueError):
                towns.kunimi_final_body(row)
        with patch.object(towns,'_document') as get:
            self.assertEqual(towns.kunimi_finals([row]),[])
            get.assert_not_called()

    def test_tsubata_does_not_promote_a_simultaneously_marked_pdf(self):
        source = '<h2>令和8年津幡町議会 会議録</h2>'
        entry = '<p><a href="/same.pdf">津幡町議会12月会議</a>（令和8年12月4日）</p>'
        both = listing('17361',source + entry + '<h2>速報版</h2>' + entry)
        self.assertEqual(towns._listed('17361',both,years={2026}),[])
        self.assertEqual(len(towns._listed('17361',both)),1)
        distinct = listing('17361',source + entry + '<h2>速報版</h2>' + entry.replace('same','draft'))
        row,=towns._listed('17361',distinct,years={2026})
        self.assertTrue(row['url'].endswith('/same.pdf'))

    def test_hidaka_rejects_provisional_html_heading_or_body(self):
        url='https://www.shinhidaka-hokkaido.jp/gikai/kaigiroku/R06/R0612T_01.html'
        row=towns._row('01610','2024-12-10','第7回定例会（第1日目）',url,draft=False)
        head='令和6年第7回新ひだか町議会定例会会議録'
        text='新ひだか町議会 令和6年12月10日 議長（議員君）'+'本文'*170
        for title,body in [(head+'暫定版',text),(head,'未 定 稿'+text),(head,text.replace('10日','11日'))]:
            doc=html.fromstring(f'<title>{title}</title><body>{body}</body>')
            with patch.object(towns,'_document',return_value=doc), self.assertRaises(ValueError):
                towns.fetch_final(row)
        doc=html.fromstring(f'<title>{head}</title><body>{text}</body>')
        with patch.object(towns,'_document',return_value=doc):
            self.assertEqual(towns.fetch_final(row),text)

    def test_missing_or_invalid_publication_fails_closed(self):
        code='04323'
        page=example(code,'議会（本会議）会議録速報版','令和8年12月7日（月曜日）')
        self.assertEqual(towns._listed(code,page)[0]['date'],'2026-12-07')
        for inner in ('メンテナンス中','<h2>会議録速報版</h2><a href="/x.pdf">日付不明</a>',
                      '<h2>会議録速報版</h2><a href="https://example.org/x.pdf">令和8年12月7日</a>'):
            with self.assertRaises(ValueError):
                towns._listed(code,listing(code,inner))
        self.assertEqual(towns._listed(code,listing(code,'現在、掲載していません')),[])

    def test_daily_conditional_request_and_removed_pdf(self):
        row,=towns._listed('04323',example('04323','会議録速報版','令和8年12月7日'))
        prev=dict(url=row['url'],etag='xyz')
        with patch.object(towns,'_read',side_effect=HTTPError(row['url'],304,'',{},None)) as get:
            self.assertEqual(towns.fetch(row,prev),(None,prev))
            self.assertEqual(get.call_args.args[1],{'If-None-Match':'xyz'})
        with patch.object(towns,'_read',side_effect=HTTPError(row['url'],410,'',{},None)):
            with self.assertRaises(HTTPError) as exc:
                towns.fetch(row,prev)
            self.assertEqual(exc.exception.code,410)

    def test_dbsr_only_full_body_and_all_speeches(self):
        url=towns._DBSR+'100000?Template=document&Id=23'
        row=dict(url=url,title='1月会議',date='2026-01-28')
        page=('<title>柴田町議会</title><h1>令和７年度１月会議（第１号）本文 2026-01-28</h1>'
              '<div>発言者一覧 全2発言</div><ul id="page-list">'
              '<li data-voice_code="1"><p class="voice__text">◯議長<br>開会します。</p></li>'
              '<li data-voice_code="2"><p class="voice__text">◯町長'+'本文'*170+'</p></li></ul>')
        with patch.object(towns,'_document',return_value=html.fromstring(page)):
            text=towns.dbsr_body(row,towns._DBSR,'柴田町議会')
            self.assertIn('◯議長\n開会します。',text)
            self.assertNotIn('発言者一覧',text)
        for bad in (page.replace('全2発言','全3発言'),page.replace('本文 2026','速報版本文 2026'),
                    page.replace('2026-01-28','2026-01-29'),page.replace('data-voice_code="2"','data-voice_code="3"')):
            with patch.object(towns,'_document',return_value=html.fromstring(bad)):
                with self.assertRaises(ValueError):
                    towns.dbsr_body(row,towns._DBSR,'柴田町議会')

    def test_shibata_lookup_targets_matching_period_and_body_only(self):
        source=towns._DBSR+'100000?Template=list&Cabinet=1&TermStart=2026-01-28&TermEnd=2026-01-28'
        index=html.fromstring(f'<title>柴田町議会</title><a href="{source}">1月会議</a>')
        doc=html.fromstring("""
        <div class="ans-title">
        <a href="100000?Template=document&amp;Id=12">令和７年度１月会議（第１号）名簿</a>
        <a href="840023?Template=document&amp;Id=13#one">令和７年度１月会議（第１号） 本文</a>
        <div class="ans-title__date">開催日: 2026-01-28</div></div>""")
        with patch.object(towns,'_document',side_effect=[index,index,doc]),patch.object(towns.time,'sleep'):
            self.assertEqual(towns.finals('04323',[2026],[{'date':'2026-12-07'}]),[])
            final,=towns.finals('04323',[2026],[{'date':'2026-01-28'}])
        self.assertEqual(final['url'],towns._DBSR+'100000?Template=document&Id=13')
        self.assertEqual(final['title'],'1月会議')

    def test_tsubata_same_url_fetches_fresh_formal_body(self):
        code='17361'
        doc=example(code,'令和8年津幡町議会 会議録','津幡町議会12月会議','（令和8年12月4日）')
        final,=towns._listed(code,doc,years={2026})
        sample='津幡町議会会議録 令和8年12月4日再開 ○氏名議長 '+'会議録'*130
        with patch.object(towns,'_pdf',return_value=(sample,{})) as download:
            self.assertEqual(towns.fetch_final(final),sample)
            download.assert_called_once_with(final['url'],None)
        with patch.object(towns,'_pdf',return_value=('速報版'+sample,{})):
            with self.assertRaises(ValueError):
                towns.fetch_final(final)

    def test_hidaka_index_links_to_daily_documents(self):
        code='01610'
        listing_page=listing(code,"""
          <h2>令和６年定例会・臨時会</h2>
          <a href="/gikai/kaigiroku/R06/R0612T.html">12月定例会（第7回）</a>""")
        shell=html.fromstring('<title>令和６年第７回新ひだか町議会定例会会議録</title><frameset><frame name="index" src="R0612TM.html"></frameset>')
        menu=html.fromstring('<a href="R0612T_01.html">１号（１２月１０日）</a><a href="R0612T_01.html#cover">議事日程</a>')
        with patch.object(towns,'_document',side_effect=[listing_page,shell,menu]):
            final,=towns.finals(code,[2024])
        self.assertEqual(final['date'],'2024-12-10')
        self.assertEqual(final['title'],'第7回定例会（第1日目）')
        self.assertEqual(final['origin'],'公式HTML')


if __name__=='__main__':
    unittest.main()
