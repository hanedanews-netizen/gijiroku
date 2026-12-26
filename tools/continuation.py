"""Find open-ended table continuations with tall parallel column separators."""
import fitz
def continuations(page):
 rails=[]
 for draw in page.get_cdrawings():
  for item in draw['items']:
   if item[0]=='l':(x,y),(x2,y2)=item[1:3]
   elif item[0]=='re':x,y,x2,y2=item[1]
   else:continue
   if abs(x-x2)<2 and abs(y-y2)>12:rails.append((x,min(y,y2),max(y,y2)))
 merged=[]
 for x,t,b in sorted(rails,key=lambda v:v[1]):
  for r in merged:
   if abs(r[0]-x)<2 and r[2]>=t-3:
    r[2]=max(r[2],b);break
  else:merged.append([x,t,b])
 seen=set()
 for x,t,b in merged:
  if b-t<60:continue
  same=[r for r in merged if min(b,r[2])-max(t,r[1])>.92*(b-t)]
  if len(same)<3:continue
  l=min(r[0] for r in same);r=max(r[0] for r in same)
  if r-l<120:continue
  box=fitz.Rect(l-3,t-3,r+3,b+3)&page.rect
  if tuple(box) in seen:continue
  seen.add(tuple(box))
  yield box
def missing(page,boxes):
 """Remove nested and already covered segments, including side-by-side prior crops."""
 result=[]
 for box in sorted(continuations(page),key=lambda b:-b.get_area()):
  remaining=[box]
  for other in [fitz.Rect(z[0]) for z in boxes]+result:
   parts=[]
   for part in remaining:
    cut=part&other
    if cut.is_empty:parts.append(part);continue
    parts.extend([fitz.Rect(part.x0,part.y0,part.x1,cut.y0),fitz.Rect(part.x0,cut.y1,part.x1,part.y1),
                  fitz.Rect(part.x0,cut.y0,cut.x0,cut.y1),fitz.Rect(cut.x1,cut.y0,part.x1,cut.y1)])
   remaining=[r for r in parts if not r.is_empty]
  if sum(z.get_area() for z in remaining)>.16*box.get_area():result.append(box)
 return result
