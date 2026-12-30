"""Rebuild the offline viewer without an extra network request. Use --check in CI."""
from pathlib import Path
import hashlib,re,sys

def asset(name):
    return Path('assets',name).read_text()

def bundle():
    pagination=asset('pdf-page-normalizer.mjs')
    src=pagination[pagination.index('const DIG='):pagination.index('const titleHeader=')]
    src+=asset('reading-flow.mjs')+'\n'+asset('minutes-layout.mjs')
    src=re.sub(r'^import .*?;\n','',src,flags=re.M).replace('export function ','function ')
    assert '</script' not in src.lower()
    return 'const {cleanPages,appendLayout}=(()=>{\n'+src+'\nreturn {cleanPages,appendLayout};})();\n'

def save(path,value):
    if path.read_text()==value:return
    if '--check' in sys.argv:raise SystemExit('Stale layout in '+str(path))
    path.write_text(value)

lib=Path('assets/meeting-library.js')
script=re.sub(r'(?s)(?<=// BEGIN generated minutes layout\n).*?(?= // END generated minutes layout)',lambda _:bundle(),lib.read_text())
save(lib,script)
pages=[Path('13204/index.html'),*Path('.').glob('[0-9]????/minutes.html'),*Path('.').glob('[0-9]????/bulletins.html')]
for page in pages:
    html=page.read_text()
    # Preserve the edition and summary labels selected by the publishing job.
    start=html.rindex("'use strict';\n(()=>{")
    stop=html.index('\n})();',start)+len('\n})();')
    prior=html[start:stop]
    variant=script.strip()
    if '市議会の速報一覧' not in prior:variant=variant.replace('市議会の速報一覧','議会の速報一覧')
    if "textContent='資料 '" in prior:variant=variant.replace("textContent='開催日別 '","textContent='資料 '")
    if 'if(!m.edition)return null;' in prior:
        variant=variant.replace("if(!draft&&m.edition!=='正式版')return null;","if(!m.edition)return null;").replace("label.textContent=draft?'速報版（校正前）':'正式版';","label.textContent=m.edition;")
    save(page,html[:start]+variant+html[stop:])
manifest=Path('assets/meeting-library.sha256')
changed={str(p) for p in [lib,*pages]}
lines=[]
for line in manifest.read_text().splitlines():
    digest,name=line.split('  ',1)
    if name in changed:
        digest=hashlib.sha256(Path(name).read_bytes()).hexdigest()
        changed.remove(name)
    lines.append(digest+'  '+name)
assert not changed,changed
save(manifest,'\n'.join(lines)+'\n')
