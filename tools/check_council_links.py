"""Refresh external link observations. Run after generating the directory."""
import concurrent.futures, json, re, subprocess, time
from datetime import datetime, timezone, timedelta
from html.parser import HTMLParser
from urllib.parse import urlsplit, urldefrag, urljoin, quote
from collections import defaultdict
from council_overview import ROOT, rows

class Links(HTMLParser):
    def __init__(self):
        super().__init__()
        self.urls=defaultdict(list)
        self.code=None

    def handle_starttag(self,tag,attrs):
        attrs=dict(attrs)
        if tag=='article':
            self.code=next((attrs[k] for k in ('data-listed','data-town-code','data-source-code','data-tokyo','data-council') if k in attrs),None)
        if tag=='a' and self.code and attrs.get('href','').startswith(('http://','https://')):
            self.urls[urldefrag(attrs['href'])[0]].append(self.code)

    def handle_endtag(self,tag):
        if tag=='article':
            self.code=None

def sources():
    parser=Links()
    parser.feed((ROOT/'index.html').read_text())
    for r in rows('archive120/原典一覧.csv'):
        parser.urls[urldefrag(r[7])[0]].append(r[0])
    return parser.urls

def probe(url):
    target=quote(url,safe=':/?&=%.~-_+,;@()!$')
    p=subprocess.run(['curl','-sL','--proto','=https,http','--max-redirs','6','--max-time','20',
                      '--range','0-8191','--max-filesize','16000000','-w','\n%{http_code}',target],capture_output=True)
    data,_,status=p.stdout.rpartition(b'\n')
    title=re.search(br'<title[^>]*>(.*?)</title>',data[:50000],re.I|re.S)
    fmt='PDF' if b'%PDF-' in data[:150] else 'Word' if data.startswith((b'PK\x03\x04',b'\xd0\xcf\x11')) else 'HTML'
    return [url,int(status or 0),p.returncode,fmt,title[1].decode(errors='ignore') if title else '']

def problem(result):
    url,status,rc,fmt,title=result[:5]
    if status==404: return 'リンク切れ（404）'
    if status not in (200,206): return '接続要確認'+(f'（{status}）' if status else '')
    if re.search('メンテナンス|一時的にアクセスでき|利用停止中',title): return '一時休止・保守中'
    ext=urlsplit(url).path.lower()
    if re.search('404|not found|見つかりません|access denied',title,re.I): return 'ページ要確認'
    if (ext.endswith('.pdf') and fmt!='PDF') or (ext.endswith(('.doc','.docx')) and fmt!='Word'):
        return 'ファイル要確認'
    return ''

def write(urls,results):
    fallback=defaultdict(list)
    for v,codes in urls.items():
        if v in results and not problem(results[v]) and results[v][3]=='HTML' and v.startswith('https://'):
            for c in codes:
                if len(fallback[c])<4: fallback[c].append(v)
    issues={}
    for v,codes in urls.items():
        if v not in results or not (reason:=problem(results[v])): continue
        site=urljoin(v,'/')
        alt=next((s for s in fallback[codes[0]] if urlsplit(s).netloc==urlsplit(v).netloc),None)
        if not alt and site in results and not problem(results[site]) and site.startswith('https://'):
            alt=site
        if not alt: alt=next(iter(fallback[codes[0]]),None)
        issues[v]=[reason,alt]
    stamp=datetime.now(timezone(timedelta(hours=9))).date().isoformat()
    output='const linkCheckDate='+json.dumps(stamp)+';\nconst linkIssues='+json.dumps(issues,ensure_ascii=False,indent=1)+';\n'
    (ROOT/'assets/link-status.js').write_text(output)
    print(len(urls),'URL',len(issues),'要確認')

def main():
    urls=sources()
    hosts=defaultdict(list)
    for url in urls: hosts[urlsplit(url).hostname].append(url)
    def inspect(group):
        found={}
        for url in group:
            x=probe(url)
            if problem(x):
                time.sleep(1)
                x=probe(url)
            found[url]=x
            time.sleep(.2)
        if any(problem(x) for x in found.values()):
            root=urljoin(group[0],'/')
            if root not in found: found[root]=probe(root)
        return found
    results={}
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        for part in pool.map(inspect,hosts.values()): results.update(part)
    if sum(not x[1] for x in results.values())>len(urls)*.1:
        raise RuntimeError('通信環境を確認してください。既存の検査結果は維持します。')
    write(urls,results)

if __name__=='__main__': main()
