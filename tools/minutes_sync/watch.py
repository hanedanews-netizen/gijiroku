"""Monitor a council’s preliminary minutes and replace the corresponding meetings in place."""
import argparse
import json
import os
import re
import time
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
from urllib.error import HTTPError

from . import formal, identity, prompt

ROOT = Path(__file__).resolve().parents[2]
STATE = Path('tools/minutes_sync/mitaka.json')
SITE = Path('13204')
JST = timezone(timedelta(hours=9))


def digest(text):
    return sha256(text.encode()).hexdigest()


def load_rows(root):
    js = (root/SITE/'catalog.js').read_text()
    if not js.startswith('const meetings=') or not js.endswith(';\n'):
        raise ValueError('unexpected catalog')
    return json.loads(js[15:-2])


def key(row):
    return row['date'], row['type'], row['title']


def validate(rows, state):
    for field in ('id', 'url'):
        if len({r[field] for r in rows}) != len(rows):
            raise ValueError(f'duplicate {field}')
    active = {k:v for k,v in state['records'].items() if not v.get('promoted')}
    drafts = [r for r in rows if r.get('edition')=='速報版' or '速報版' in r['title']]
    if ({r['id']:r['url'] for r in drafts} != {k:v['meta']['url'] for k,v in active.items()}
            or len({key(r) for r in drafts}) != len(drafts)):
        raise ValueError('速報監視台帳とカタログが不一致')
    return drafts


def retired_keys(rows,state):
    dates={r['id']:r['date'] for r in rows}
    return {(v['meta']['url'],dates[k]) for k,v in state['records'].items() if v.get('promoted')}


def prepare(rows, state, now, force=False, discover=None):
    drafts = validate(rows, state)
    daily = force or (now[11:16] >= '06:30' and state.get('lastDaily','')[:10] != now[:10])
    try:
        listed = (discover or prompt.discover)()
    except Exception as exc:
        if not daily:
            raise
        # The home page and PDF hosting may fail independently. A broken list
        # does not prove any deletion, but the daily URL check is still due.
        listed = [r for r in drafts if not state['records'][r['id']].get('delistedAt')]
        return dict(now=now,daily=True,listed=listed,needed=True,listingError=str(exc))
    old = {r['url']:r for r in drafts}
    seen = {r['url'] for r in listed}
    retired = retired_keys(rows,state)
    changed = any(
        (r['url'] not in old and (r['url'],r['date']) not in retired)
        or (r['url'] in old and (key(r)!=key(old[r['url']]) or
            (r.get('source') and r.get('source')!=old[r['url']].get('source')) or
            (r.get('published') and r['published'] != old[r['url']].get('published'))))
        for r in listed)
    for r in drafts:
        if (r['url'] not in seen) != bool(state['records'][r['id']].get('delistedAt')):
            changed = True
    return dict(now=now, daily=daily, listed=listed, needed=daily or changed)


def reconcile(rows, state, plan, read_body, pause=time.sleep, provider=None):
    """Only stage valid revisions. Keep already published text on source failures."""
    drafts = validate(rows, state)
    now, daily = plan['now'], plan['daily']
    by_key = {key(r):r for r in drafts}
    by_url = {r['url']:r for r in rows}
    records = state['records']
    retired = retired_keys(rows,state)
    listed = {key(r):r for r in plan['listed']}
    if len(listed) != len(plan['listed']):
        raise ValueError('ambiguous draft list')
    bodies, errors, pending = {}, [], []
    if plan.get("listingError"):
        errors.append(plan["listingError"])
    official = [r for r in rows if r.get('edition')=='正式版' or r['origin']=='公式HTML']
    get_pdf = provider.fetch if provider else prompt.fetch
    list_finals = provider.finals if provider else formal.discover
    get_final = provider.fetch_final if provider else formal.fetch
    match = provider.match if provider else identity.match
    def problem(row, exc):
        errors.append(f"{row.get('date','')} {row.get('title','')} {type(exc).__name__} {exc}")
    def set_body(row, text):
        if len(text.strip()) < 300 or '�' in text:
            raise ValueError('invalid transcript')
        row.update(size=len(text), speeches=len(re.findall(r'^\s*[○◯〇◆◎●◇]',text,re.M)))
        bodies[row['id']] = text

    for k, src in listed.items():
        if (src['url'],src['date']) in retired:
            continue
        row = by_key.get(k)
        if src['url'] in by_url and by_url[src['url']] is not row:
            raise ValueError('速報URLが別の会議に再利用されています')
        if row is None and match(src,official):
            # An old PDF may be relisted after final publication.
            continue
        new = row is None
        rid = digest(src['url'])[:16] if new else row['id']
        rec = dict(firstSeen=now) if new else records[rid]
        if new and rid in records and records[rid].get('promoted'):
            rid = digest(src['date']+' '+src['url'])[:16]
        if new and rid in records:
            raise ValueError('id collision')
        moved = not new and src['url'] != row['url']
        reposted = not new and src.get('published') and src['published']!=rec.get('published')
        if new or moved or reposted:
            try:
                pause(1)
                text, meta = get_pdf(src)
                updated = dict(src, id=rid)
                set_body(updated, text)
            except Exception as exc:
                problem(src, exc)
                continue
            if new:
                row = updated
                rows.append(row)
                records[rid] = rec
            else:
                row.update(updated)
            if moved and not src.get('published'):
                rec.pop('published',None)
            rec.update(meta=meta, acquiredAt=now)
            rec.pop('removedAt',None)
        if src.get('source'):
            row['source']=src['source']
            locations=rec.setdefault('locations',[])
            if not locations or locations[-1]['url']!=src['source']:
                locations.append(dict(url=src['source'],observed=now))
        rec.update(meetingDate=row['date'],meetingType=row['type'])
        if src.get('published'):
            rec['published'] = src['published']

    drafts = validate(rows,state)
    for row in drafts:
        rec = records[row['id']]
        on_list = key(row) in listed
        if not on_list:
            rec.setdefault('delistedAt',now)
        else:
            rec.pop('delistedAt',None)
        # An absent link and a deleted file are different. Check the actual file
        # even if the council's listing has not been updated yet.
        check = daily or rec.get('delistedAt')==now
        if check and row['id'] not in bodies:
            try:
                pause(1)
                text, meta = get_pdf(row,rec['meta'])
                if text is not None and on_list:
                    set_body(row,text)
                    rec['acquiredAt'] = now
                if text is None or on_list:
                    rec['meta'] = meta
                rec.pop('removedAt',None)
            except HTTPError as exc:
                if exc.code in (404,410):
                    rec.setdefault('removedAt',now)
                else:
                    problem(row,exc)
                exc.close()
            except Exception as exc:
                problem(row,exc)
        row.update(edition='速報版',firstSeen=rec['firstSeen'],published=rec.get('published',''),
                   sourceMissing=bool(rec.get('removedAt')))
        if rec.get('delistedAt'):
            row['delistedAt'] = rec['delistedAt']
        else:
            row.pop('delistedAt',None)
        # The official DB can go live before (or without) PDF removal.
        # Include freshly acquired records and those whose PDF still returns 200.
        if daily or rec.get('delistedAt')==now:
            pending.append(row)

    if pending:
        try:
            finals = list_finals(sorted({int(r['date'][:4]) for r in pending}))
            state['lastFormalCheck']=now
            state['formalCheckedCount']=len(pending)
            for row in pending:
                records[row['id']]['lastFormalCheck']=now
        except Exception as exc:
            problem({},exc)
            finals = []
        for row in pending:
            candidates = match(row, finals)
            if not candidates:
                print('正式版照合待ち', row['date'], row['title'])
                continue
            final = candidates[0]
            if (len(candidates)!=1 or (final['url'] in by_url and by_url[final['url']] is not row) or
                    sum(bool(match(d,[final])) for d in drafts)!=1):
                problem(row, ValueError('正式版の対応が一意でないため保留'))
                continue
            rid = row['id']
            try:
                text = get_final(final)
                before = bodies[rid] if rid in bodies else read_body(row)
                set_body(row,text)
            except Exception as exc:
                problem(row,exc)
                continue
            rec = records[rid]
            rec.setdefault('meetingDate',row['date'])
            rec.setdefault('meetingType',row['type'])
            if row.get('source'):
                rec.setdefault('locations',[dict(url=row['source'],observed=rec['firstSeen'])])
            if final.get('published'):
                rec['formalPublished']=final['published']
            rec.update(formalURL=final['url'], promoted=now, draftTextSHA256=digest(before),
                       formalTextSHA256=digest(text), textChanged=(before!=text))
            row.update(final,edition='正式版',promoted=now,sourceMissing=False,
                       published=rec.get('published',''))
            row.pop('delistedAt',None)
            by_url[final['url']] = row
            print('正式版に更新',row['date'],row['title'],'本文差異',rec['textChanged'])
    if daily:
        state['lastDaily'] = now
        state['dailyFailures'] = len(errors)
    validate(rows,state)
    return bodies, errors


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--probe',type=Path,help='Plan only, save listing for the same run')
    parser.add_argument('--apply',type=Path,help='Apply this run’s saved plan to a clean checkout')
    parser.add_argument('--daily',action='store_true',help='Force URL checks now')
    args = parser.parse_args()
    rows = load_rows(ROOT)
    state = json.loads((ROOT/STATE).read_text())
    now = datetime.now(JST).isoformat(timespec='seconds')
    plan = json.loads(args.apply.read_text()) if args.apply else prepare(rows,state,now,args.daily)
    print('巡回',plan['now'],'速報一覧',len(plan['listed']),'件　日次点検',plan['daily'],'処理対象あり',plan['needed'])
    if args.probe:
        args.probe.write_text(json.dumps(plan))
        if os.getenv('GITHUB_OUTPUT'):
            with open(os.environ['GITHUB_OUTPUT'],'a') as f:
                print('needed='+str(plan['needed']).lower(),file=f)
        return
    if not plan['needed']:
        return
    from . import publish
    bodies, errors = reconcile(rows,state,plan,lambda row: publish.body(ROOT,row))
    if rows != load_rows(ROOT) or bodies:
        publish.build(ROOT,rows,bodies)
    (ROOT/STATE).write_text(json.dumps(state,ensure_ascii=False,indent=2,sort_keys=True)+'\n')
    for error in errors:
        print('要再確認',error)
    if errors:
        raise SystemExit(2)


if __name__=='__main__':
    main()
