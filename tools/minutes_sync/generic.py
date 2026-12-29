"""Conservative fallback for an official list with fully dated and labelled PDF links."""
import re, subprocess
from hashlib import sha256
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.error import HTTPError
from . import identity, prompt, survey

BAD=re.compile('選挙|広報|だより|議決|採決|報告書|録画|結果|申請|請求|議案書|会議資料|通告書|議事日程|要約|要旨|議事概要')
DRAFT=re.compile('速報版|未定稿|未校正|暫定版|校正前')
MEETING=re.compile(r'本会議|委員会|定例会|臨時会')
DOCUMENT=re.compile(r'会議録|議事録|委員会記録|会議記録|速記録')

def candidates(page, preliminary=True):
    if page.get('error'):raise ValueError('unavailable listing')
    result=[]
    host=urlsplit(page['final']).netloc
    for url,label in page['links'].items():
        target=urlsplit(url)
        if target.scheme!='https' or target.netloc!=host or not target.path.lower().endswith('.pdf'):
            continue
        if not DOCUMENT.search(label) or BAD.search(label) or not MEETING.search(label):continue
        if bool(DRAFT.search(label))!=preliminary:continue
        label,published=prompt.split_publication(label)
        when=list(prompt._DATE.finditer(label))
        if len(when)!=1:continue
        title=prompt._DATE.sub('',label)
        title=re.split(r'[（(【\[]?(?:PDF|pdf)',title)[0]
        title=re.sub(r'[（(【\[]?(?:速報版|未定稿|未校正|暫定版|校正前|確定版|正式版)[）)】\]]?','',title)
        if not 3<=len(title)<=80 or not DOCUMENT.search(title):continue
        kind=next((k for k in ('特別委員会','常任委員会','委員会','定例会','臨時会') if k in title),'本会議')
        result.append(dict(title=title+('（速報版）' if preliminary else ''),type=kind,date=prompt._iso(when[0]),
                           url=url,source=page['final'],origin='PDF',published=published))
    return result

class Closed(HTTPRedirectHandler):
    def redirect_request(self,*args):return None

class General:
    def __init__(self,entry,page=None):
        self.entry=entry
        self.page=page if page is not None else survey.read(entry['source'])
    match=staticmethod(identity.match)

    def discover(self):
        return candidates(self.page)

    def fetch(self,row,previous=None):
        url=row['url']
        if urlsplit(url).netloc!=urlsplit(row['source']).netloc or not url.startswith('https://'):
            raise ValueError('unexpected PDF host')
        old=previous if previous and previous['url']==url else {}
        hdr={'If-None-Match':old['etag']} if old.get('etag') else {}
        try:
            with build_opener(Closed()).open(Request(url,headers=hdr),timeout=40) as response:
                raw=response.read(40*1024*1024+1)
                if response.status!=200 or not raw.startswith(b'%PDF') or len(raw)>40*1024*1024 or b'%%EOF' not in raw[-1024:]:
                    raise ValueError('incomplete PDF')
                meta=dict(url=url,etag=response.headers.get('ETag',''),last_modified=response.headers.get('Last-Modified',''),sha256=sha256(raw).hexdigest())
        except HTTPError as e:
            if e.code==304 and hdr:
                e.close()
                return None,old
            raise
        if meta['sha256']==old.get('sha256'):return None,meta
        s=subprocess.run(['pdftotext','-enc','UTF-8','-layout','-','-'],input=raw,capture_output=True,check=True,timeout=80).stdout.decode().replace('\f','\n').strip()
        header=survey.compact(s[:2000])
        if (len(s)<500 or '�' in s or self.entry['name'] not in header or
            not any(prompt._iso(m)==row['date'] for m in prompt._DATE.finditer(header)) or
            bool(DRAFT.search(header))!=bool(DRAFT.search(row['title'])) or
            not re.search(r'^\s*[○◯〇◆◎●◇]',s,re.M)):
            raise ValueError('議会、日付、版または本文を確認できません')
        return s,meta

    def finals(self,years):
        return [r for r in candidates(self.page,False) if int(r['date'][:4]) in years]

    def fetch_final(self,row):
        return self.fetch(row)[0]
