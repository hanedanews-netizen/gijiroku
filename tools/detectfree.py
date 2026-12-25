import re,fitz
from collections import defaultdict
def aligned(p,ruled):
    """Return runs of aligned column fragments, without assigning them to invented cells."""
    lines=defaultdict(list)
    for a,b,c,d,t,*_ in p.get_text('words'):
        if t.strip() and c>a and d-b>4:lines[round(d/3)].append((a,b,c,d,t))
    groups=[];group=[]
    for y,line in sorted(lines.items()):
        row=[]
        for a,b,c,d,t in sorted(line):
            if row and a-row[-1][2]<8:
                row[-1][2]=max(c,row[-1][2]);row[-1][4]+=t
            else:row.append([a,b,c,d,t])
        cells=''.join(x[4] for x in row)
        valid=len(row)>=2 and not re.search('[○●。！？]|^第.{1,5}号議案',cells) and len(cells)<90
        if group:
            last=group[-1]
            n=sum(any(abs(x[0]-z[0])<5 or abs(x[2]-z[2])<5 or abs(x[0]+x[2]-z[0]-z[2])<9 for z in last) for x in row)
            if not valid or n<2 or y*3-last[0][3]>36:
                groups.append(group);group=[]
        if valid:group.append(row)
    groups.append(group)
    for g in groups:
        if len(g)<3:continue
        cells=[x for row in g for x in row]
        t=''.join(x[4] for x in cells)
        if sum(len(row)>=3 for row in g)<3 and not re.search('改正前|改正後|現行|氏名|区分|金額|合計|議席|備考|予算額|決算額',t):continue
        b=fitz.Rect(min(x[0] for x in cells),min(x[1] for x in cells),max(x[2] for x in cells),max(x[3] for x in cells))
        if b.width<100 or any((b&fitz.Rect(z[0])).get_area()>b.get_area()*.15 for z in ruled):continue
        yield list((b+(-2,-2,2,2))&p.rect),len(g),t[:55]

def positions(page,box,entry):
    """Keep the origin of each glyph, including gaps within one PDF text run."""
    clip=fitz.Rect(box)&page.rect
    lines=[line for block in page.get_text('rawdict',clip=clip,flags=fitz.TEXTFLAGS_RAWDICT&~fitz.TEXT_PRESERVE_IMAGES)['blocks'] for line in block.get('lines',[])]
    if any(abs(line['dir'][1])>.01 for line in lines):return False
    spans=[s for line in lines for s in line['spans'] if any(c['c'].strip() for c in s['chars'])]
    if len(spans)!=len(entry['s']):return False
    for row,s in zip(entry['s'],spans):
        if row[4]!=''.join(c['c'] for c in s['chars']):return False
        row.append([round(c['origin'][0]-clip.x0,2) for c in s['chars']])
    return True

def collect_unruled(d,l,r):
  from build_table_layout import pack,grid
  candidates=[]
  rows=[]
  for num in range(l,r+1):
   page=d[num-1]
   for b,n,t in aligned(page,grid(page)):candidates.append([num,b,n,t])
  for num,b,n,t in candidates:
   if re.search('[。○●、！？]|[·…･]{3,}',t):continue
   if not re.search('議員|委員|議長|部長|次長|課長|教育|局長|町長|市長|村長|会計|参事|監査|主幹|理事|長補佐|所長|係長|議案|報告|氏名|番号|日程|令和|時刻|決算|歳入|歳出|現行|改正|金額|合計|総計|区分|出席|欠席|[０-９0-9]番|[０-９0-9],[0-9]|[０-９0-9]円',t):continue
   x=pack(d[num-1],[b])
   if not x or not x.get('s'):continue
   full=''.join(a[-1] for a in x['s'])
   if re.search('[。●]|[·…･]{3,}|(?:です|ます|ました|ございます)[、。]',full):continue
   if not positions(d[num-1],b,x):continue
   x['k']='aligned';rows.append(x)
  return rows
