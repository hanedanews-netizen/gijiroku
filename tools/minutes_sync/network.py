"""One scheduler, one publication transaction, and separate data for each legislature."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from hashlib import sha256
from pathlib import Path
from threading import Lock
from urllib.parse import urlsplit
import argparse, copy, json, os, re, shutil, tempfile, time

from . import generic, identity, routes, overview, prompt, survey, tokyo, towns, watch
from .register import REGISTRY, LIBRARIES, FOLDER, CANDIDATE
from .watch import ROOT, JST

DAILY=FOLDER/'daily.json'
MANIFEST=Path('assets/meeting-library.sha256')

def load(path,default=None):
    return json.loads(path.read_text()) if path.is_file() else default

def save(path,data):
    path.parent.mkdir(exist_ok=True,parents=True)
    path.write_text(json.dumps(data,ensure_ascii=False,indent=1,sort_keys=True)+'\n')

def library(root,code):
    if code=='13204':return watch.load_rows(root),load(root/watch.STATE)
    db=load(root/LIBRARIES/(code+'.json'),dict(rows=[],state=dict(records={})))
    return db['rows'],db['state']

class Provider:
    def __init__(self,code,rows,cache=None):
        self.code=code
        self.rows=rows
        self.module=towns if code in towns.SOURCES else tokyo
        self.cache=cache if cache is not None else {}

    def discover(self,source=None):
        if self.module is towns:return towns.discover(self.code,known=self.rows,cache=self.cache,source=source)
        return tokyo.discover(self.code,source=source)

    def fetch(self,row,previous=None):
        if previous is None and row['url'] in self.cache:
            return self.cache[row['url']]
        return self.module.fetch(row,previous)

    def finals(self,years):
        active=[r for r in self.rows if r.get('edition')=='速報版']
        if self.code=='07303':return towns.kunimi_finals(active)
        return self.module.finals(self.code,years,active)

    def match(self,draft,finals):
        if self.module is tokyo:return tokyo.match(draft,finals)
        # A council may post the corrected PDF at exactly the same URL.
        # Only that council's validated final listing can authorize this transition.
        return identity.match(dict(draft,url=''),finals)

    def fetch_final(self,row):
        if self.code=='07303':return towns.kunimi_final_body(row)
        return self.module.fetch_final(row)


def inspect(root,now,force=False):
    registry=load(root/REGISTRY)
    last=load(root/DAILY,{})
    all_due=force or last.get('date','')!=now[:10]
    if not all_due:
        return dict(plans={},errors=[],daily=None)
    results,errors,scans={},[],{}
    locks={urlsplit(item['source']).netloc:Lock() for item in registry.values()}
    previous={}
    review={}
    blocked=set()
    def sample(url,**options):
        host=urlsplit(url).netloc
        with locks[host]:
            if host in blocked:return dict(error='rate limited')
            if host in previous:time.sleep(max(0,1-(time.monotonic()-previous[host])))
            previous[host]=time.monotonic()
            page=survey.read(url,**options)
            if page.get('status') in ('429','403','503'):blocked.add(host)
            return page
    def probe(code):
        entry=registry[code]
        rows,state=library(root,code)
        provider=None
        primary=entry['source']
        widen=True
        if code=='13204' or code in tokyo.SOURCES or code in towns.SOURCES:
            if code!='13204':provider=Provider(code,rows)
            def discover():
                nonlocal primary
                items,primary=routes.specialized(entry,provider.discover if provider else prompt.discover,sample,widen)
                return items
        else:
            try:
                data=routes.general(entry,sample,widen)
                primary=data.get('final') or primary
                scans[code]='error' if data.get('error') else 'review' if data.get('review') or CANDIDATE.search(data['text']) else 'ok'
                if data.get('review'):review[code]=data['review']
                provider=generic.General(entry,data)
                if not rows and (data.get('error') or not provider.discover()):return
                discover=provider.discover
            except Exception as exc:
                scans[code]='error'
                if not rows:return
                def discover():
                    raise ValueError('unavailable listing')
        try:
            plan=watch.prepare(rows,state,now,True,discover)
            if plan['needed'] or primary!=entry['source']:
                plan['primary']=primary
                if isinstance(provider,generic.General):
                    plan['listing']={k:v for k,v in provider.page.items() if k in ('final','links','error')}
                if code in towns.SOURCES:
                    pending={r['url']:towns._pending[r['url']] for r in plan['listed'] if r['url'] in towns._pending}
                    if pending:plan['cache']=pending
                results[code]=plan
        except Exception as exc:
            errors.append(f'{code} {type(exc).__name__} {exc}')
    with ThreadPoolExecutor(16) as pool:list(pool.map(probe,registry))
    record=None
    if all_due:
        record=dict(date=now[:10],checkedAt=now,checks=scans,review=review,active=sorted(set(registry)-set(scans)))
    print('議会数',len(registry),'収録点検',len(results),'全体巡回',len(scans),'要確認',len(errors))
    return dict(plans=results,errors=errors,daily=record)


def build_one(root,code,entry,rows,bodies,*,supplement=False,reviewed_http=None):
    from . import viewer
    from tools.pack_meeting_library import generate
    dest=root/code
    (dest/'data').mkdir(parents=True,exist_ok=True)
    rows.sort(key=lambda r:r['date'],reverse=True)
    if bodies:
        cache={}
        def source():
            for r in rows:
                if r['id'] in bodies:
                    body=bodies[r['id']]
                else:
                    p=r['pack']
                    if p not in cache:cache[p]=read_block(root,code,p)
                    body=cache[p][r['id']]
                if len(body)!=r['size']:raise ValueError('character count mismatch')
                yield json.dumps(dict(r,body=body),ensure_ascii=False)
        with tempfile.TemporaryDirectory() as temp:
            stage=Path(temp)
            generate(code,source(),stage,level=10,reviewed_http=reviewed_http if supplement else None)
            index=json.loads((stage/code/'catalog.js').read_text()[15:-2])
            packed={r['id']:r['pack'] for r in index}
            for file in (stage/code/'data').glob('*.bin'):
                path=dest/'data'/file.name
                if not path.exists():shutil.copyfile(file,path)
            for r in rows:r['pack']=packed[r['id']]
        for name in set(packed.values()):
            group=read_block(root,code,name)
            if {r['id']:r['size'] for r in rows if r['pack']==name}!={k:len(v) for k,v in group.items()}:
                raise ValueError('incomplete search pack')
            if any(group[k]!=bodies[k] for k in group.keys() & bodies.keys()):
                raise ValueError('stale search pack')
    page=viewer.render(root,code,entry['name'],rows,supplement=supplement,notice=entry.get('additionNote',''))
    (dest/('minutes.html' if supplement else 'bulletins.html')).write_text(page)


def read_block(root,code,file):
    import zstandard
    if not re.fullmatch(r'\d{4}-[0-9a-f]{16}\.bin',file):raise ValueError(file)
    raw=zstandard.ZstdDecompressor().decompress((root/code/'data'/file).read_bytes())
    if sha256(raw).hexdigest()[:16]!=file[5:21]:raise ValueError('pack digest mismatch')
    return json.loads(raw)


def publish_overview(root):
    registry=load(root/REGISTRY)
    home=root/'index.html'
    home.write_text(overview.refresh(root,home.read_text()))
    overview.report(root)
    checks={name:digest for digest,name in (line.split('  ',1) for line in (root/MANIFEST).read_text().splitlines())}
    keys=['index.html','assets/bulletin-survey.html']
    for code,rows in load(root/overview.SUPPLEMENT,{}).items():
        if not rows or code not in registry or not re.fullmatch('[0-9]{5}',code):raise ValueError(code)
        keys.append(code+'/minutes.html')
        keys.extend(sorted({code+'/data/'+r['pack'] for r in rows}))
    for file in (root/LIBRARIES).glob('*.json'):
        code=file.stem
        rows=load(file)['rows']
        if not rows:continue
        if not re.fullmatch('[0-9]{5}',code) or code not in registry:raise ValueError(code)
        keys.append(code+'/bulletins.html')
        keys.extend(sorted({code+'/data/'+r['pack'] for r in rows}))
    for key in keys:checks[key]=sha256((root/key).read_bytes()).hexdigest()
    (root/MANIFEST).write_text(''.join(v+'  '+k+'\n' for k,v in checks.items()))


def apply(root,inspection,cache=None,regenerate=False):
    from . import publish
    registry=load(root/REGISTRY)
    errors=inspection['errors']
    changed=regenerate
    if inspection['daily']:
        save(root/DAILY,inspection['daily'])
        for code,status in inspection['daily']['checks'].items():
            info=registry[code]
            if status=='review' and info['status'] not in ('yes','notice','other','review'):
                info.update(status='review',detail='速報版に関する記載を検知。本文を照合中')
                changed=True
    for code,plan in sorted(inspection['plans'].items()):
        if code not in registry or not re.fullmatch('[0-9]{5}',code):raise ValueError(code)
        entry=registry[code]
        rows,state=library(root,code)
        before=copy.deepcopy(rows)
        provider=None
        if code!='13204':
            if code in towns.SOURCES or code in tokyo.SOURCES:
                provider=Provider(code,rows,cache or plan.get('cache'))
            else:
                # Read the official list once per run, including on recovery from timeouts.
                provider=generic.General(entry,plan.get('listing',{'error':'unavailable listing'}))
        delta,failures=watch.reconcile(rows,state,plan,lambda r:read_block(root,code,r['pack'])[r['id']],
                                       pause=(lambda _:None) if cache else time.sleep,provider=provider)
        print(code,entry['name'],len(rows),'資料','本文更新',len(delta),'失敗',len(failures),flush=True)
        errors.extend(code+' '+e for e in failures)
        if not {r['id'] for r in before}.issubset({r['id'] for r in rows}):raise ValueError('lost records')
        if routes.remember(entry,plan.get('primary',entry['source']),rows,plan):
            changed=True
        if code=='13204':
            if rows!=before or delta:
                publish.build(root,rows,delta)
                changed=True
            (root/watch.STATE).write_text(json.dumps(state,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
        else:
            if rows and (rows!=before or delta or regenerate):
                if entry['status']!='yes':
                    entry.update(status='yes',detail='会議録の速報版')
                build_one(root,code,entry,rows,delta)
                changed=True
            save(root/LIBRARIES/(code+'.json'),dict(rows=rows,state=state))
    if changed:
        save(root/REGISTRY,registry)
        publish_overview(root)
    for err in errors:print('要再確認',err)
    return errors


def main():
    args=argparse.ArgumentParser()
    args.add_argument('--probe',type=Path)
    args.add_argument('--apply',type=Path)
    args.add_argument('--daily',action='store_true')
    options=args.parse_args()
    if options.apply:
        if apply(ROOT,load(options.apply)):raise SystemExit(2)
        return
    inspection=inspect(ROOT,datetime.now(JST).isoformat(timespec='seconds'),options.daily)
    needed=bool(inspection['plans'] or inspection['daily'])
    if options.probe:
        save(options.probe,inspection)
        if os.getenv('GITHUB_OUTPUT'):
            with open(os.environ['GITHUB_OUTPUT'],'a') as f:print('needed='+str(needed).lower(),file=f)
        if not needed and inspection['errors']:
            for error in inspection['errors']:print('要再確認',error)
            raise SystemExit(2)
    elif apply(ROOT,inspection):raise SystemExit(2)


if __name__=='__main__':main()
