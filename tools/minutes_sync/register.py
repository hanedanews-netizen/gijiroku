"""Reproducible council-level survey. Absence of an online notice is not proof of absence."""
import argparse, csv, gzip, json, re
from pathlib import Path
from urllib.parse import urljoin
from .survey import ROOT, SIGNAL, MINUTES, FILE, inventory

FOLDER=Path('tools/minutes_sync')
REGISTRY=FOLDER/'registry.json'
LIBRARIES=FOLDER/'libraries'
KNOWN={
 '01610':('定例会・臨時会の未定稿','https://www.shinhidaka-hokkaido.jp/gikai/detail/00000185.html'),
 '04323':('本会議','https://www.town.shibata.miyagi.jp/index.cfm/82,45463,169,297,html'),
 '07303':('定例会・臨時会の速報版','https://www.town.kunimi.fukushima.jp/site/gikai/7559.html'),
 '13111':('本会議','https://www.city.ota.tokyo.jp/gikai/kugikai_katsudou/honkaigirokusokuhouban.html'),
 '13112':('委員会。音声の自動文字起こしを除く','https://www.city.setagaya.lg.jp/02030/29172.html'),
 '13203':('委員会','https://www.city.musashino.lg.jp/shigikai/kaigi_kekka/1001445.html'),
 '13204':('常任・特別委員会','https://www.gikai.city.mitaka.tokyo.jp/reference/prompt.html'),
 '13206':('委員会の説明・審査部分のみ','https://www.city.fuchu.tokyo.jp/gikai/shingi/index.html'),
 '13210':('会議録未定稿の公開案内。調査時は本文リンクなし','https://www.city.koganei.tokyo.dbsr.jp/100000?Template=search-draft'),
 '17361':('本会議。複数日をまとめた資料を含む','https://www.town.tsubata.lg.jp/page/1738.html')
}
EXCLUDED={'01469':'議会だよりの速報版','01642':'議会広報の速報','27301':'未校正原稿の閲覧申請','43510':'録画中継の速報配信'}
MATCH=re.compile(MINUTES)
CANDIDATE=re.compile(r'(?:会議録|議事録|委員会記録|会議記録|速記録)[の(【・:]{0,3}(?:速報|未定稿|未校正|仮版|暫定版|校正前)|(?:速報版|未定稿|未校正|暫定版|校正前)[の)】・:]{0,3}(?:会議録|議事録|委員会記録)|【未定稿】.{0,22}(?:委員会|定例会|臨時会)')
LABEL={'partial':'一般質問の本文を確認','saved':'保存原典を確認・現行版は未確認','linked':'検索先の案内のみ確認','yes':'速報版を確認','notice':'公開案内のみ確認','nohit':'確認範囲で速報の記載なし','other':'会議録本文の速報に該当せず','limited':'会議録ページを特定できず','error':'ページを取得できず','review':'要確認'}
def rank(p):
    t=p.get('text','')
    title=p.get('title','')
    return (bool(CANDIDATE.search(t)),bool(MATCH.search(title)),bool(MATCH.search(t)),
            bool(re.search('議会',title)),bool(re.search('議会',t)),not p.get('error'))

def classify(code,item,pages):
    valid=[p for p in pages if p.get('text') and not p.get('error')]
    best=max(valid,key=rank) if valid else {}
    url=best.get('final') or next(iter(item['sources']))
    if re.search(FILE,url,re.I):url=urljoin(url,'/')
    detail=''
    if code in KNOWN:
        status='notice' if code=='13210' else 'yes'
        detail,url=KNOWN[code]
    elif code in EXCLUDED and any(re.search(SIGNAL,p['text']) for p in valid):
        status,detail='other',EXCLUDED[code]
    elif any(CANDIDATE.search(p['text']) for p in valid):
        status='review'
    elif not valid:status='error'
    elif any(MATCH.search(p['text']) for p in valid):status='nohit'
    else:status='limited'
    return dict(name=item['name'],area=item['area'],status=status,detail=detail,source=url,
                pages=len(valid),tried=len(pages),checked=max((p.get('at','') for p in pages),default=''))

def write_survey(folder,extra):
    registry={}
    evidence={}
    for code,item in inventory().items():
        pages=json.load(gzip.open(folder/(code+'.json.gz')))
        if extra and (extra/(code+'.json')).is_file():
            pages+=json.loads((extra/(code+'.json')).read_text())
        pages=[p for p in pages if not re.search(r'https?://(?:www[.])?ameblo[.]jp/',p.get('url',''))]
        if not pages:raise ValueError('no inspection '+code)
        registry[code]=classify(code,item,pages)
        evidence[code]=[{k:p.get(k,'') for k in ('at','url','status','title','error','sha256')} for p in pages]
    (ROOT/REGISTRY).write_text(json.dumps(registry,ensure_ascii=False,indent=1)+'\n')
    return evidence

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('folder',type=Path)
    ap.add_argument('--extra',type=Path)
    ap.add_argument('--evidence',type=Path)
    a=ap.parse_args()
    evidence=write_survey(a.folder,a.extra)
    if a.evidence:a.evidence.write_text(json.dumps(evidence,ensure_ascii=False))
