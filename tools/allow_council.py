"""After independent official website verification: code prefecture municipality hostname."""
import sys,re,json,os,tempfile,fcntl
from pathlib import Path
p=Path(__file__).resolve().parents[1]/'assets/council-registry.mjs'
code,pref,name,host=sys.argv[1:]
with (p.parents[1]/'tools/register_minutes.py').open() as lock:
 fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
 data=json.loads(p.read_text().removeprefix('export default ').strip().rstrip(';'))
 h=data['hosts']
 if data['areas'].get(code)!=[pref,name] or code in h or host in h.values() or not re.fullmatch(r'(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){2,}jp',host) or 'kaigiroku.net' in host:
  sys.exit('自治体情報・専用ホスト名の再確認が必要です')
 h[code]=host
 with tempfile.NamedTemporaryFile('w',dir=p.parent,delete=False) as f:
  f.write('export default '+json.dumps(data,ensure_ascii=False,separators=(',',':'))+';\n')
 os.chmod(f.name,0o644)
 os.replace(f.name,p)
