"""Package the offline registration CLI and reader, excluding meeting data."""
import zipfile,sys,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
with zipfile.ZipFile(sys.argv[1],'x',zipfile.ZIP_DEFLATED) as z:
 for d in ('assets','tools'):
  for f in (root/d).iterdir():
   if f.name=='staff.mjs':
    db=json.loads(f.read_text().removeprefix('export default ').strip().rstrip(';'))
    for fp in root.glob('[0-9]'*5+'/people.json'):
     data=json.loads(fp.read_text())
     db.setdefault(data['code'],{})['roles']=[[n,r] for k,n,r,*_ in data['rows'] if k=='o']
    z.writestr('assets/staff.mjs','export default '+json.dumps(db,ensure_ascii=False,separators=(',',':'))+';')
    continue
   if f.name in ("table-index.mjs","extra-tables.mjs","source-borders.mjs"):
    z.writestr(str(f.relative_to(root)),f.read_text().split("=")[0]+"={};\n")
    continue
   if f.is_file() and not f.is_symlink() and f.suffix in ('.css','.mjs','.js','.wasm','.html','.py','.md','.txt'):
    z.write(f,f.relative_to(root))
 z.write(root/'registered/index.html','registered/index.html')
 z.write(root/'tests/council-identity.test.mjs','tests/council-identity.test.mjs')
 z.writestr('registered/catalog.json','[]')
 z.writestr('DISTRIBUTION','offline')
 z.writestr('README.md','会議録登録・閲覧用。tools/REGISTER.md 末尾の無償配布版手順を参照。')
 z.writestr('index.html','<!doctype html><html lang="ja"><meta charset="utf-8"><title>会議録</title><main><h1>会議録</h1><a href="./registered/">会議録一覧</a></main><script type="module" src="assets/registered-nav.mjs"></script></html>')
