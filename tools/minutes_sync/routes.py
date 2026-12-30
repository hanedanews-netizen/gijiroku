"""Find moved listings only within a council's registered website."""
from datetime import date
from statistics import median
from urllib.parse import urljoin,urlsplit
from urllib.error import HTTPError
import re
from . import survey, generic
from .register import CANDIDATE

def allowed(primary,url):
    try:
        target=urlsplit(url)
        trusted=urlsplit(primary)
        # A few official directories still serve their public links over HTTP.
        # Never downgrade an HTTPS listing. Document downloads remain HTTPS-only.
        return ((target.scheme=='https' or target.scheme==trusted.scheme=='http')
                and target.netloc==trusted.netloc and target.hostname
                and not target.username and not re.search(r'[\s\\]',url)
                and not re.search(survey.FILE,url,re.I))
    except ValueError:return False

def alternatives(entry,primary,read,initial=None,limit=4):
    """Only follow a small number of same-origin, non-file links, without redirects."""
    queue={}
    seen={primary}
    def add(url,weight):
        if url not in seen and allowed(primary,url):
            queue[url]=max(weight,queue.get(url,0))
    def expand(page):
        for url,label in page.get('links',{}).items():
            rank=survey.score(url,label)
            if rank>=39:add(url,rank)
    if initial:
        if str(initial.get('status')) in ('403','429','503'):return
        expand(initial)
    for url in entry.get('previousSources',[]):add(url,78)
    for url in entry.get('seeds',[]):add(url,40)
    if entry.get('status') in ('yes','notice','limited','error','review','saved','linked','partial'):
        add(urljoin(primary,'./'),21)
        add(urljoin(primary,'/'),20)
    for _ in range(limit):
        if not queue:break
        url=max(queue,key=queue.get)
        priority=queue.pop(url)
        seen.add(url)
        page=read(url,redirects=0)
        if str(page.get('status')) in ('403','429','503'):break
        if page.get('error') or not allowed(primary,page.get('final','')):continue
        if priority>=78 or CANDIDATE.search(page.get('text','')) or any(
                generic.DRAFT.search(label) for label in page.get('links',{}).values()):
            yield page
        expand(page)

def specialized(entry,parse,read,widen):
    primary=entry['source']
    error=None
    try:
        listing=parse(primary)
        if listing or not widen:return listing,primary
    except Exception as exc:
        if not widen or isinstance(exc,HTTPError) and exc.code in (403,429,503):raise
        error=exc
    for page in alternatives(entry,primary,read):
        source=page['final']
        try:listing=parse(source)
        except HTTPError as exc:
            if exc.code in (403,429,503):raise
            continue
        except Exception:continue
        if listing:return listing,source
    if error:raise error
    return [],primary

def general(entry,read,widen):
    source=entry['source']
    page=read(source)
    if not page.get('error') and generic.candidates(page):return page
    if widen:
        for other in alternatives(entry,source,read,page,limit=3):
            if generic.candidates(other):return other
            if CANDIDATE.search(other.get('text','')):page['review']=other['final']
    return page

def remember(entry,source,rows,plan):
    old=entry['source']
    if old==source or not allowed(old,source):return False
    # A link or an HTTP 200 alone must never replace a verified location.
    verified={(r.get('source'),r['url']) for r in rows if r.get('edition')=='速報版'}
    if not any((r.get('source'),r['url']) in verified for r in plan['listed']):return False
    entry['previousSources']=[old]+[s for s in entry.get('previousSources',[]) if s!=source]
    entry['source']=source
    entry['checked']=plan['now']
    return True

def elapsed(start,end):
    if not start or not end:return None
    days=(date.fromisoformat(end[:10])-date.fromisoformat(start[:10])).days
    return days if days>=0 else None

def timings(rows,records):
    """Group by meeting type. Never substitute observation dates for official dates."""
    stats={}
    for r in rows:
        rec=records.get(r['id'])
        if not rec:continue
        day=rec.get('meetingDate',r['date'])
        kind=rec.get('meetingType',r['type'])
        group=stats.setdefault(kind,dict(count=0,urls=set(),draft=[],formal=[],seen=[],promoted=[]))
        group['count']+=1
        group['urls'].update(p['url'] for p in rec.get('locations',[]))
        if not rec.get('locations') and r.get('source') and not rec.get('promoted'):
            group['urls'].add(r['source'])
        for field,key in [('draft','published'),('formal','formalPublished'),('seen','firstSeen'),('promoted','promoted')]:
            lag=elapsed(day,rec.get(key))
            if lag is not None:group[field].append(lag)
    for group in stats.values():
        group['urls']=sorted(group['urls'])
        for field in ('draft','formal','seen','promoted'):
            values=group[field]
            group[field]=dict(n=len(values),median=median(values) if values else None)
    return stats
