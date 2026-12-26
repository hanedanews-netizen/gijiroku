"""Package the offline registration CLI and reader, excluding meeting data."""
import zipfile,sys,json
from pathlib import Path
root=Path(__file__).resolve().parents[1]
with zipfile.ZipFile(sys.argv[1],'x',zipfile.ZIP_DEFLATED) as z:
 for d in ('assets','tools'):
  for f in (root/d).iterdir():
   if f.name in ('seat-context.mjs','committee-context.mjs'):
    # No official seat/committee history in the data-free trial.
    key='loadSeatAssignments' if f.name=='seat-context.mjs' else 'loadCommitteeHistory'
    token='export async function '+key+'(council){'
    if token not in f.read_text():raise ValueError(key)
    z.writestr(str(f.relative_to(root)),f.read_text().replace(token,token+"\n if(globalThis.document?.documentElement.hasAttribute('data-offline'))return "+('[]' if key=='loadSeatAssignments' else 'null')+';'))
    continue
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

 # Only the local demo, its dependencies and synthetic layout exercises.
 for filename in ('demo.js','err-tools.mjs','flow.css','flow.mjs','layout-check.mjs','style.css','preview.html','THIRD-PARTY-NOTICES.txt','examples/layout-word.docx','examples/layout-pdf.pdf','examples/FONT-LICENSE.txt'):
  path=root/'update-demo'/filename
  if filename=='preview.html':
   z.writestr('update-demo/preview.html',path.read_text().replace('<html lang="ja">','<html lang="ja" data-offline>'))
  else:z.write(path,path.relative_to(root))
 for vendor in (root/'update-demo/vendor').rglob('*'):
  if vendor.is_file() and not vendor.is_symlink() and (vendor.suffix=='.mjs' or vendor.name=='LICENSE'):
   z.write(vendor,vendor.relative_to(root))
 z.writestr('update-demo/samples.js','window.practiceSamples={};window.realSamples={};window.officialSamples={};')
 html=(root/'update-demo/index.html').read_text().replace('<html lang="ja">','<html lang="ja" data-offline>').replace(' https://www.city.iizuka.lg.jp','').replace('../#software','../')
 z.writestr('update-demo/index.html',html)
 for name in ('coverage','summary'):
  z.writestr('years/'+name+'.mjs','export default {};')
 z.write(root/'update-demo/vendor/LICENSE','LICENSE')
 z.writestr('README.md','''# 会議録の登録・閲覧と回覧・決裁体験
展開したフォルダで python -m http.server 8000 --bind 127.0.0.1 を実行し、同じ端末のブラウザで http://localhost:8000/ を開いてください。ファイルの直接起動はできません。別端末に設置する場合はHTTPSが必要です。
「2026年の追加・更新体験」で議会を選び、デモを開始してください。架空のWordの誤字を訂正し、確認欄にチェックを入れます。回覧先を設定し、担当者、上司、議員を切り替えて模擬受信箱から承認または差戻しを行います。修正後は全員が再承認し、担当者が決裁版を試験掲載します。
このデモの通知は模擬です。試験原稿は同じタブ内だけで扱い、有効期限は開始から60分です。実際の決裁・メール送信・公開には使用できません。機密資料を使わないでください。
新規議会は公式サイトの照合後、tools/REGISTER.md の allow_council.py に従って追加し、ページを再読込してください。配布版の承認済み会議録の登録・閲覧は同文書に従います。試験掲載とは分離しています。
プログラムは Apache License 2.0。第三者のライセンスは update-demo/THIRD-PARTY-NOTICES.txt と同梱の各ライセンスを参照してください。
''')
 z.writestr('index.html','<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>会議録</title><link rel="stylesheet" href="update-demo/style.css"><main class="wrap"><h1>会議録</h1><section class="panel"><a href="./registered/">会議録一覧</a></section><section class="panel"><a href="./update-demo/">2026年の追加・更新体験｜回覧・決裁</a><p>模擬メール、差戻し、再承認、最終決裁、試験掲載をこのタブ内で体験できます。</p></section></main><script type="module" src="assets/registered-nav.mjs"></script></html>')
