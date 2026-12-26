"""Run with python tests/registration_test.py. Does not write to any remote."""
import sys,tempfile,unittest,io
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from register_minutes import build,extract,sha,web,word
from docx import Document

class Registration(unittest.TestCase):
 def test_html(self):
  pages,tables=web('<main><table border><tr><td rowspan="2">議員</td><td>１</td></tr><tr><td>２</td></tr></table></main>'.encode())
  self.assertEqual(tables[0]['rows'][0][0],['議員',2,1])
  self.assertEqual(tables[0]['sourceStyle'][:2],[1,2])
 def test_word(self):
  d=Document();t=d.add_table(rows=3,cols=2)
  t.cell(0,0).merge(t.cell(0,1)).text='委員会'
  t.cell(1,0).merge(t.cell(2,0)).text='総務'
  b=io.BytesIO();d.save(b)
  _,items=word(b.getvalue())
  self.assertEqual(items[0]['rows'][0],[['委員会',1,2]])
  self.assertEqual(items[0]['rows'][1][0],['総務',2,1])
 def test_block(self):
  with tempfile.TemporaryDirectory()as tmp:
   p=Path(tmp);(p/'registered').mkdir();cat=p/'registered/catalog.json';cat.write_text('[]')
   (p/'a').write_bytes(b'wrong')
   row=dict(code='99999',year=2027,name='試験',title='試験',url='https://example.org/a',file='a',sha256=sha(b'x'),approved=True,redactionChecked=True)
   for bad in [dict(approved=False),dict(redactionChecked=False),dict(url='http://localhost'),dict(code='../..'),dict(file='../a'),{}]:
    with self.assertRaises(ValueError):build([dict(row,**bad)],p,p)
   self.assertEqual(cat.read_text(),'[]')
 def test_bad_text(self):
  with self.assertRaises(ValueError):extract(('<main>議会'+'発言'*60+'�</main>').encode())
if __name__=='__main__':unittest.main()
