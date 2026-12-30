"""Compare the checked records to the website's catalogs, without counting pack leftovers."""
from pathlib import Path
import gzip,json,sys

def read(p):return json.loads(Path(p).read_text())
def script(p):return json.loads(Path(p).read_text().splitlines()[0].split('=',1)[1].rstrip(';'))
def inventory(local):
    title={}
    catalog=Path('archive120/catalog.js').read_text()
    directory=json.JSONDecoder().raw_decode(catalog.split('const directory=')[1])[0]
    for code,rows in directory.items():
        for i,r in enumerate(rows):title['archive120/'+code+'.bin',str(i)]=r[1]
    for code in ['13204','13208']+(['13220'] if local else []):
        for r in script(code+'/catalog.js'):
            f='../13220/local.bin' if code=='13220' else code+'/data/'+r['pack']
            title[f,r['id']]=r['date']+' '+r['title']
    for f in Path('tools/minutes_sync/libraries').glob('*.json'):
        for r in read(f)['rows']:title[f.stem+'/data/'+r['pack'],r['id']]=r['title']
    for code,rows in read('tools/minutes_sync/supplement.json').items():
        for r in rows:title[code+'/data/'+r['pack'],r['id']]=r['title']
    for f in Path().glob('?????/minutes.json'):
        for r in read(f)['items']:title[str(f.parent/(str(r['year'])+'.bin')),r['id']]=r['title']
    for f in [*Path().glob('?????/archive/index.json'),*Path().glob('?????/catalogue.json')]:
        for r in read(f)['records']:title[str(f),r['id']]=r['title']
    for f in Path('years').glob('*/catalog.bin'):
        raw=f.read_bytes()+b''.join(p.read_bytes() for p in sorted(f.parent.glob('rest*.bin')))
        for r in json.loads(gzip.decompress(raw))['records']:
            title[str(f.parent/(r['pack'][:20]+'.bin')),r['id']]=r['title']
    return title

if __name__=='__main__':
    titles=inventory(len(sys.argv)>2)
    checked={}
    for file in sys.argv[1:]:
        for line in open(file):
            row=json.loads(line)
            k=tuple(row[:2])
            assert k not in checked,k
            checked[k]=row
    missing=titles.keys()-checked.keys()
    print('catalog',len(titles),'missing',len(missing),'outside catalog',len(checked.keys()-titles.keys()))
    if missing:raise SystemExit(str(sorted(missing)[:5]))
    for k in checked.keys()-titles.keys():print('outside catalog',k)
    print('councils',len({checked[k][2] for k in titles}),'unique texts',len({checked[k][-1] for k in titles}))
    print('review candidates', [sum(checked[k][i]>0 for k in titles) for i in range(6,13)])
    assert sum(checked[k][4] for k in titles)>0 and sum(checked[k][5] for k in titles)>0
    for i in (6,8,9):
        flagged=[k for k in titles if checked[k][i]]
        if flagged:raise SystemExit(f'New layout candidates (column {i}): {len(flagged)} {flagged[:4]}')
