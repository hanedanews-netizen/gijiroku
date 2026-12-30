"""Build the online meeting viewer data from normalized UTF-8 JSON Lines.

Usage: python pack_meeting_library.py 13204 records.jsonl staging
Each row has id, date, title, type, source, url, origin, speeches and body.
Provide a new staging directory. Inspect counts and source URLs before publishing.
Requires zstandard.
"""
import csv, hashlib, json, re, sys, collections
from datetime import date
from pathlib import Path
from urllib.parse import urlsplit
import zstandard as z


def sha(buf):
    return hashlib.sha256(buf).hexdigest()[:16]


def generate(c, source, stage, level=12, *, reviewed_http=None):
    """Pack existing text without fetching anything.

    For an official listing still on HTTP, require an explicit per-record
    review of the source, link and UTF-8 text digest. Never infer approval
    of other files on the same host.
    """
    if not re.fullmatch(r'[0-9]{5}', c):
        raise ValueError('council code')
    groups = collections.defaultdict(list)
    ids, urls = set(), set()
    for line in source:
        record = json.loads(line)
        body = record.pop('body')
        r = {k:record[k] for k in ('id','date','type','title','url','source','origin','speeches')}
        if r['id'] in ids or r['url'] in urls or not re.fullmatch('[a-f0-9]{16}',r['id']):
            raise ValueError(r['id'])
        if not body.strip() or '�' in body:
            raise ValueError('missing text or decoding error')
        origin,link=(urlsplit(r[k]) for k in ('source','url'))
        if any(not u.hostname or u.username is not None or u.scheme not in ('http','https')
               for u in (origin,link)):
            raise ValueError('invalid URL')
        if 'http' in (origin.scheme,link.scheme):
            reviewed=(reviewed_http or {}).get((c,r['source'],r['url']))
            if (origin.netloc!=link.netloc or origin.scheme!='http'
                    or not link.path.lower().endswith('.pdf') or
                    reviewed!=hashlib.sha256(body.encode('utf-8')).hexdigest()):
                raise ValueError('expected HTTPS or separately verified public PDF')
        ids.add(r['id'])
        urls.add(r['url'])
        r['size'] = len(body)
        r['date'] = date.fromisoformat(r['date']).isoformat()
        groups[r['date'][:4]].append((r,body))
    if not ids:
        raise ValueError('no records')
    site = stage/c
    data = site/'data'
    data.mkdir(parents=True,exist_ok=False)
    rows=[];total=0
    def save(block,y):
        nonlocal total
        buf=json.dumps({m['id']:b for m,b in block},ensure_ascii=False,separators=(',',':')).encode()
        f=y+'-'+sha(buf)+'.bin';p=data/f
        if not p.exists():p.write_bytes(z.ZstdCompressor(level=level).compress(buf))
        total+=p.stat().st_size
        for r,b in block:
            rows.append(dict(r,pack=f))
    for y in sorted(groups,reverse=True):
        block=[];size=0
        for r,b in sorted(groups[y],key=lambda x:x[0]['date'],reverse=True):
            if block and size+r['size']>1400000:save(block,y);block=[];size=0
            block.append((r,b));size+=r['size']
        if block:save(block,y)
    assert len(set(x['id'] for x in rows))==len(rows)
    (site/'catalog.js').write_text('const meetings='+json.dumps(rows,ensure_ascii=False,separators=(',',':'))+';\n')
    with (site/'sources.csv').open('w',encoding='utf-8-sig',newline='')as f:
        w=csv.writer(f,lineterminator='\n');w.writerow(['開催日','区分','会議名','原典形式','原典','掲載元','抽出文字数','発言見出し候補数','資料ID'])
        for r in rows:w.writerow([r[k]for k in 'date type title origin url source size speeches id'.split()])
    print('summary',c,len(rows),total,sum(m['size']for m in rows),collections.Counter(m['type']for m in rows),flush=True)

if __name__ == '__main__':
    with open(sys.argv[2],encoding='utf-8') as src:
        generate(sys.argv[1],src,Path(sys.argv[3]))
