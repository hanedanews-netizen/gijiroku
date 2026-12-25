"""Generate a viewer layout for one approved PDF with PyMuPDF 1.26.
Pass the approved PDF, its source SHA-256, page range and a new output directory.
Install layout/<tag>.txt and merge the emitted entry into assets/table-index.mjs.
Use a masked copy or omit the layout if the source contains unpublished information.
"""
import argparse,hashlib,base64,gzip,json,re
from pathlib import Path
import fitz

def grid(p):
 hs=[];vs=[]
 def seg(a,b,x,y):
  if abs(x-a)>=5 and abs(y-b)<2:hs.append((min(a,x),b,max(a,x),b))
  if abs(y-b)>=5 and abs(x-a)<2:vs.append((a,min(b,y),a,max(b,y)))
 for d in p.get_cdrawings():
  for item in d['items']:
   if item[0]=='l':seg(*item[1],*item[2])
   if item[0]=='re':
    a,b,x,y=item[1]
    if x-a<3 or y-b<3:seg(a,b,x,y)
    elif 's' in d['type']:seg(a,b,x,b);seg(a,y,x,y);seg(a,b,a,y);seg(x,b,x,y)
 if len(vs)<3:return []
 boxes=[]
 for r in vs+hs:
  box=fitz.Rect(r)
  for j in range(len(boxes)-1,-1,-1):
   z=boxes[j]
   if box.x0<=z.x1+5 and box.x1>=z.x0-5 and box.y0<=z.y1+5 and box.y1>=z.y0-5:
    box=fitz.Rect(min(z.x0,box.x0),min(z.y0,box.y0),max(z.x1,box.x1),max(z.y1,box.y1));boxes.pop(j)
  boxes.append(box)
 out=[]
 for z in boxes:
  if max(z.width,z.height)<85 or min(z.width,z.height)<15:continue
  b=z+(-3,-3,3,3)
  def distinct(vals):
   n=0;prev=-10
   for v in sorted(vals):
    if v>prev+4:n+=1;prev=v
   return n
  cols=distinct(x for x,y,X,Y in vs if b.contains((x,y)))
  rows=distinct(y for x,y,X,Y in hs if b.contains((x,y)))
  if (cols>=3 and (rows>=2 or z.height>55)) or (cols==2 and rows>=3 and z.height>z.width*2):
   t=re.sub(r'\s','',p.get_text(clip=b));out.append([list(b),cols,rows,t[:70],len(t)])
 return out

def rnd(n):return round(n,1)
def pack(p,r):
 b=fitz.Rect(r[0]) & p.rect
 if b.is_empty:return
 lines=[l for block in p.get_text('dict',clip=b,flags=fitz.TEXTFLAGS_DICT&~fitz.TEXT_PRESERVE_IMAGES)['blocks'] for l in block.get('lines',[])]
 turns=sum(l['dir'][1]<-.8 for l in lines)>len(lines)/2
 angle=90 if turns else 0
 tr=fitz.Matrix(1,1).prerotate(angle)
 frame=b*tr
 tr.e=-frame.x0;tr.f=-frame.y0
 runs=[];label=''
 for line in lines:
  for s in line['spans']:
   txt=s['text']
   if not txt.strip():continue
   a=fitz.Point(s['origin'])*tr;z=fitz.Rect(s['bbox'])*tr
   runs.append([rnd(a.x),rnd(a.y),rnd(z.width),rnd(s['size']),txt])
   label+=txt
 compact=re.sub(r'\s','',label)
 cmp=bool(re.search('改正後改正前|改正前改正後|改正案現行|現行改正案|新旧対照表|改正前の規定改正後の規定',compact[:160]))
 grid=[]
 for d in p.get_cdrawings():
  for it in d['items']:
   if it[0]=='re':
    z=fitz.Rect(it[1])
    if not b.intersects(z):continue
    z=z*tr
    if min(z.width,z.height)<3:grid.append([rnd(t) for t in z]+[1])
    elif 's' in d['type']:grid.append([rnd(t) for t in z]+[0])
   if it[0]=='l':
    a=fitz.Point(it[1]);v=fitz.Point(it[2])
    if not (a in b or v in b):continue
    a=a*tr;v=v*tr;grid.append([rnd(a.x),rnd(a.y),rnd(v.x),rnd(v.y),2])
 entry={'p':p.number+1,'w':rnd(frame.width),'h':rnd(frame.height),'t':compact[:56],'k':'compare' if cmp else 'grid'}
 if cmp or not runs or any((abs(l['dir'][1])>.8)!=turns for l in lines):
  entry['img']=base64.b64encode(p.get_pixmap(matrix=fitz.Matrix(2,2).prerotate(angle),clip=b,colorspace=fitz.csGRAY).tobytes('png')).decode()
 else:entry.update(g=grid,s=runs)
 return entry

def collect(doc,start,end,speaker_grid=False):
    rows=[]
    for i in range(start-1,end):
        page=doc[i]
        boxes=sorted(grid(page),key=lambda b:b[0][1])
        for box in boxes:
            x=pack(page,box)
            if not x:continue
            rect=fitz.Rect(box[0])
            if x['k']=='compare':
                x['body']=re.sub(r'\s','',page.get_text(clip=rect))
            elif any(fitz.Rect(other[0]).get_area()>rect.get_area() and
                     (fitz.Rect(other[0])+(-1,-1,1,1)).contains(rect) for other in boxes):
                continue
            elif box[1]==3 and ('○' in x['t'] or '議長' in x['t']) and speaker_grid:
                x['k']='speech'
            rows.append(x)
    return rows

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pdf',type=Path)
    parser.add_argument('sha256')
    parser.add_argument('key',help='council code followed by a hyphen and the meeting ID')
    parser.add_argument('output',type=Path)
    parser.add_argument('--start',type=int,default=1)
    parser.add_argument('--end',type=int)
    parser.add_argument('--unruled',action='store_true',help='Include verified-source aligned text regions')
    parser.add_argument('--speaker-grid',action='store_true')
    args=parser.parse_args()
    source=args.pdf.read_bytes()
    if hashlib.sha256(source).hexdigest()!=args.sha256:parser.error('Source mismatch')
    with fitz.open(stream=source,filetype='pdf') as doc:
        end=args.end if args.end is not None else len(doc)
        if not 1<=args.start<=end<=len(doc):parser.error('Invalid page range')
        rows=collect(doc,args.start,end,args.speaker_grid)
        if args.unruled:
            from detectfree import collect_unruled
            rows+=collect_unruled(doc,args.start,end)
            rows.sort(key=lambda r:r['p'])
    if rows:
        payload=gzip.compress(json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode(),mtime=0)
        tag=hashlib.sha256(payload).hexdigest()[:24]
        dest=args.output/'layout'
        dest.mkdir(exist_ok=True,parents=True)
        (dest/(tag+'.txt')).write_bytes(base64.b64encode(payload))
        print(json.dumps({args.key:[tag,len(rows),args.sha256]}))
    else:print('{}')
