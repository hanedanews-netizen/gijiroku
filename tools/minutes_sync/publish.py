"""Build only affected annual packs. A single git revision publishes the complete set."""
from base64 import b64encode
import csv
import json
import re
import tempfile
from hashlib import sha256
from pathlib import Path
from shutil import copyfile

import zstandard

from tools.pack_meeting_library import generate
from .directory import refresh
from .watch import SITE, load_rows

MANIFEST = Path('assets/meeting-library.sha256')


def block(root, file):
    if not re.fullmatch(r'\d{4}-[a-f0-9]{16}\.bin',file):
        raise ValueError(file)
    raw = zstandard.ZstdDecompressor().decompress((root/SITE/'data'/file).read_bytes())
    if sha256(raw).hexdigest()[:16]!=file[5:21]:
        raise ValueError('本文ハッシュ不一致 '+file)
    return json.loads(raw)


def body(root,row):
    return block(root,row['pack'])[row['id']]


def regenerate(root,rows,bodies,stage):
    years = {r['date'][:4] for r in rows if r['id'] in bodies}
    if not years:
        return
    affected = [r for r in rows if r['date'][:4] in years]
    def source():
        old = {}
        for r in affected:
            rid = r['id']
            if rid in bodies:
                text = bodies[rid]
            else:
                if r['pack'] not in old:
                    old[r['pack']] = block(root,r['pack'])
                text = old[r['pack']][rid]
            if len(text)!=r['size']:
                raise ValueError(rid)
            yield json.dumps(dict(r,body=text),ensure_ascii=False)
    generate(str(SITE),source(),stage,level=10)
    packed = {r['id']:r for r in load_rows(stage)}
    for r in affected:
        r['pack'] = packed[r['id']]['pack']
    for p in (stage/SITE/'data').glob('*.bin'):
        dest = root/SITE/'data'/p.name
        if not dest.exists():
            copyfile(p,dest)
        data = block(root,p.name)
        expected = {r['id']:r['size'] for r in affected if r['pack']==p.name}
        if expected != {k:len(v) for k,v in data.items()}:
            raise ValueError(p.name)
        for k in data.keys() & bodies.keys():
            if data[k]!=bodies[k]:
                raise ValueError('更新した本文が検索用データと不一致')


def build(root,rows,bodies):
    previous = load_rows(root)
    if not {r['id'] for r in previous}.issubset({r['id'] for r in rows}):
        raise ValueError('会議欠落')
    rows.sort(key=lambda r:r['date'],reverse=True)
    with tempfile.TemporaryDirectory() as stage:
        regenerate(root,rows,bodies,Path(stage))
    catalog = root/SITE/'catalog.js'
    catalog.write_text('const meetings='+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+';\n')
    fields = 'date type title origin url source size speeches id edition published firstSeen promoted sourceMissing'.split()
    with (root/SITE/'sources.csv').open('w',encoding='utf-8-sig',newline='') as f:
        w = csv.writer(f,lineterminator='\n')
        w.writerow('開催日 区分 会議名 原典形式 原典 掲載元 抽出文字数 発言見出し候補数 資料ID 版 速報掲載日 速報初回確認日時 正式版反映日時 速報原典削除'.split())
        for r in rows:
            record = dict(r)
            record.setdefault('edition','正式版')
            record['sourceMissing'] = ('確認済み' if r.get('sourceMissing') else '')
            w.writerow([record.get(k,'') for k in fields])
    top = root/'index.html'
    top.write_text(refresh(top.read_text(),rows))
    files = {r['pack'] for r in rows}
    total = sum((root/SITE/'data'/p).stat().st_size for p in files)
    viewer = root/SITE/'index.html'
    page = re.sub(r'約\d+ MB',f'約{round(total/1e6)} MB',viewer.read_text())
    # Some CDN paths can stay stale after publication. Deliver the catalog,
    # the downloadable CSV and the corresponding viewer in the same HTML response.
    def compressed(data):
        return b64encode(zstandard.ZstdCompressor(level=10).compress(data)).decode('ascii')
    data = compressed(catalog.read_bytes()[15:-2])
    csv_data = compressed((root/SITE/'sources.csv').read_bytes())
    script = (root/'assets/meeting-library.js').read_text()
    if '</script' in script.lower():
        raise ValueError('invalid inline script')
    bundle = """<!-- meeting-bundle -->
<script src="../assets/fzstd.js"></script>
<script>
'use strict';
const unpackMinutes=s=>fzstd.decompress(Uint8Array.from(atob(s),c=>c.charCodeAt(0)));
const meetings=JSON.parse(new TextDecoder().decode(unpackMinutes('%s')));
const csvLink=document.getElementById('csv');
csvLink.download='sources.csv';
csvLink.href=URL.createObjectURL(new Blob([unpackMinutes('%s')],{type:'text/csv;charset=utf-8'}));
%s
</script>
<!-- /meeting-bundle -->""" % (data,csv_data,script)
    page,n = re.subn(r'<!-- meeting-bundle -->.*?<!-- /meeting-bundle -->',lambda _:bundle,page,flags=re.S)
    if n!=1:
        raise ValueError('missing meeting bundle')
    # Retain immutable scripts referenced by pages already in the cache.
    keep = [p.name for p in (root/SITE/'versions').glob('*.js')]
    csv_hash = sha256((root/SITE/'sources.csv').read_bytes()).hexdigest()[:16]
    page, n = re.subn(r'href="sources\.csv(?:\?v=[a-f0-9]+)?"',f'href="sources.csv?v={csv_hash}"',page)
    if n!=1:
        raise ValueError('sources.csv')
    viewer.write_text(page)
    # Keep the preceding release readable by browsers with a cached catalog.
    old = {r['pack'] for r in previous}
    known = {Path(line.split('  ',1)[1]).name for line in (root/MANIFEST).read_text().splitlines()
             if '  '+str(SITE)+'/data/' in line}
    for name in known-old-files:
        if not re.fullmatch(r'\d{4}-[a-f0-9]{16}\.bin',name):
            raise ValueError(name)
        (root/SITE/'data'/name).unlink()
    files |= old
    manifest = root/MANIFEST
    lines = []
    paths = sorted([SITE/'catalog.js',SITE/'index.html',SITE/'sources.csv',*(SITE/'data'/p for p in files),
                    *(SITE/'versions'/p for p in keep)])
    def entry(p):
        return sha256((root/p).read_bytes()).hexdigest()+'  '+str(p)
    for line in manifest.read_text().splitlines():
        _, name = line.split('  ',1)
        if name.startswith(str(SITE)+'/'):
            if paths:
                lines.extend(map(entry,paths))
                paths.clear()
        elif name in ('index.html','assets/meeting-library.js'):
            lines.append(entry(name))
        else:
            lines.append(line)
    if paths:
        raise ValueError('manifest missing city')
    manifest.write_text('\n'.join(lines)+'\n')
