import importlib.util,unittest
from pathlib import Path
p=Path(__file__).resolve().parents[1]/'tools/committee-history.py'
spec=importlib.util.spec_from_file_location('committee_history',p)
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class CandidateTest(unittest.TestCase):
 def test_role_order(self):
  r,e=m.parse_candidate('2024年4月10日 総務委員会（要点記録）','総務委員会記録\n令和6年4月10日\n【委 員】甲委員長、乙副委員長\n丙委員\n【議長団】議長')
  self.assertIsNone(e);self.assertEqual([(x['name'],x['role']) for x in r[2]],[('甲','委員長'),('乙','副委員長'),('丙','委員')])
 def test_different_date_and_scope(self):
  self.assertEqual(m.parse_candidate('2024年4月10日 総務委員会','総務委員会記録\n令和6年4月11日\n【委員】甲委員長\n【事務局】')[1],'date-unconfirmed')
  self.assertEqual(m.parse_candidate('2024年4月10日 総務委員会','産業委員会記録\n令和6年4月10日\n【委員】甲委員長\n【事務局】')[1],'committee-unconfirmed')
 def test_reject_unsegmented_title_and_two_chairs(self):
  for v in ['甲委員長乙副委員長','甲委員長、乙委員長']:
   r,e=m.parse_candidate('2024年4月10日 総務委員会','総務委員会記録\n令和6年4月10日\n【委員】'+v+'\n【事務局】')
   self.assertIsNone(r);self.assertIsNotNone(e)
if __name__=='__main__':unittest.main()
