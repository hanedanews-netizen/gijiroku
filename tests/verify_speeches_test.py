import unittest,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from verify_speeches import compare
class Audit(unittest.TestCase):
 def check(self,raw,seat=3,name='甲乙',role='３番'):
  return next(compare([raw],[['speech','○３番（甲乙）','質問。',role,name,'',seat,'explicit']]))[-1]
 def test_page_edges(self):
  parts=[['speech','○3番(甲乙)','質問。','３番','甲乙','',3,'explicit']]
  title='令和5年10月10日_浜田市議会_福祉環境委員会'
  self.assertEqual(next(compare([title+'\n○3番(甲乙)質',title+'\n問。'],parts))[-1],'')
  self.assertEqual(next(compare(['─ 1 ─\n○3番(甲乙)質問。'],parts))[-1],'')
  self.assertEqual(next(compare(['1/2\n○3番(甲乙)質','2/2\n問。'],parts))[-1],'')
  self.assertIn('text',next(compare(['1/2\n○3番(甲乙)質','3/2\n問。'],parts))[-1])
  self.assertIn('text',next(compare(['○3番(甲乙)質─ 1 ─問。'],parts))[-1])
 def test_exact(self):self.assertEqual(self.check('○3番(甲 乙) 質問。'),'')
 def test_fields(self):self.assertEqual(self.check('○３番（甲乙）質問。',4,'丙丁','副議長'),'name|role|seat')
 def test_body(self):self.assertIn('text',self.check('○３番（甲乙）答弁。'))
 def test_head(self):self.assertIn('label',self.check('○３番（甲丙）質問。'))
 def test_boundary(self):self.assertIn('join',self.check('○３番（甲乙）追加質問。'))
if __name__=='__main__':unittest.main()
