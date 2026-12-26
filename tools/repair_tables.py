"""Build image corrections and supplementary layouts only for exact approved source versions."""
from source_audit import *
from audit_tables import get
from detectfree import positions
import gzip
from scipy.ndimage import label
def repair(p,i):
 clip=fitz.Rect(i['clip']);angle=i['angle']
 if i['edge']:
  # Grow the crop to include the full adjacent heading, stopping at clear space.
  for gap in range(3,26,3):
   expanded=(clip+(-gap,-gap,gap,gap))&p.rect
   t,r=layers(p,expanded,angle)
   if t[:3].min()>245 and t[-3:].min()>245 and t[:,:3].min()>245 and t[:,-3:].min()>245:
    clip=expanded;break
  else:raise ValueError('no clear crop')
 pix=p.get_pixmap(matrix=fitz.Matrix(2,2).prerotate(angle),clip=clip,colorspace=fitz.csGRAY)
 if i['overlap']:
  t,r=layers(p,clip,angle)
  image=np.frombuffer(pix.samples,dtype=np.uint8).reshape(t.shape)
  assert not np.any((image<128)&(np.minimum(t,r)>200))
  # Shift complete lines as units. Never interpolate or drop a glyph.
  ids,n=label((t<255).any(axis=1))
  fixed=t.copy()
  for j in range(1,n+1):
   rows=np.where(ids==j)[0]
   if not np.any((t[rows]<128)&(r[rows]<128)):continue
   for step in [-2,-3,-4,2,3,4]:
    dest=rows+step
    if dest.min()<1 or dest.max()>=len(t)-1:continue
    if any(ids[k] not in (0,j) for k in range(dest.min()-1,dest.max()+2)):continue
    if any(np.any((t[rows]<128)&(r[dest+d]<128)) for d in [-1,0,1]):continue
    fixed[rows]=255;fixed[dest]=t[rows];break
   else:raise ValueError('unresolved overlap')
  assert np.array_equal(np.bincount(t.ravel()),np.bincount(fixed.ravel()))
  assert not np.any((fixed<128)&(r<128))
  pix=fitz.Pixmap(fitz.csGRAY,pix.width,pix.height,np.minimum(fixed,r).tobytes(),False)
 return {'p':i['page'],'w':pix.width/2,'h':pix.height/2,'img':base64.b64encode(pix.tobytes('png')).decode(),'note':'見出しを含めて再切り出し' if i['edge'] else '読みやすさのため文字と下線の間隔を調整'}
def keys_for(h,num,content=None):
 for key in sources[h]:
  code,k=key.split('-',1)
  f=root/code/'archive/index.json'
  if f.exists():
   d=next(z for z in json.loads(f.read_text())['records'] if z['id']==k)

   raw=json.loads(gzip.decompress((f.parent/d.get('bundle',k+'.json.gz')).read_bytes()))
   pages=[p['text'] for p in next(z for z in raw.get('documents',[raw]) if z['id']==k)['pages'] if p['number']==num]
   if not pages:continue
   if d.get('maskedCharacters'):
    if not content:continue
    visible=re.sub(r'\s','',pages[0])
    parts=[re.sub(r'\s','',run[4]) for run in content]
    # Match each whole source fragment against an unused published span, regardless of column order.
    for part in sorted(filter(bool,parts),key=len,reverse=True):
     if part not in visible:break
     visible=visible.replace(part,'\0',1)
    else:yield key
    continue
  yield key
catalog=list(tables())
def tables_for_hash(h):return [(k,items) for k,items in catalog if meet[k]==h]
if __name__=='__main__':
 cache,reports=map(Path,sys.argv[1:3])
 output={};stats=collections.Counter()
 for h in sources:
  report=reports/(h+'.json')
  if not report.exists():continue
  data=json.loads(report.read_text())
  if not data.get('open') and not data.get('candidates') and not data.get('images'):continue
  raw=(cache/h).read_bytes();assert hashlib.sha256(raw).hexdigest()==h
  with fitz.open(stream=raw,filetype='pdf')as doc:
   for i in data.get('images',[]):
    assert i['equal'] and i['ink'] and not i['residual']
    if not (i['edge'] or i['overlap']):continue
    fixed=repair(doc[i['page']-1],i)
    keys=[key for key,items in tables_for_hash(h) if any(x.get('img') and x['p']==i['page'] for x in items)]
    assert len(keys)==1
    output.setdefault(keys[0],{'fix':[],'add':[]})['fix'].append(fixed);stats['fixed']+=1
   for num,rect in data.get('open',[]):
    keys=list(keys_for(h,num))
    if len(keys)!=1:print('check scope',h[:8],num);stats['scope']+=1;continue
    x=pack(doc[num-1],[rect])
    if not x:raise ValueError('missing open region')
    if x.get('img') or any(re.search(r'[\x00-\x08\x0e-\x1f]',run[4]) for run in x.get('s',[])):
     print('bitmap needed',h[:8],num,flush=True)
    x['k']='continuation'
    output.setdefault(keys[0],{'fix':[],'add':[]})['add'].append(x);stats['open']+=1
   for num,kind,rect,heading,n in data.get('candidates',[]):
    if kind!='aligned':continue
    if any(z==num and fitz.Rect(box).intersects(fitz.Rect(rect)) for z,box in data.get('open',[])):stats['covered']+=1;continue
    page=doc[num-1];x=pack(page,[rect])
    if not x or not x.get('s') or not positions(page,rect,x):stats['other']+=1;continue
    text=''.join(z[4] for z in x['s'])
    if re.search(r'[·…･・.]{3,}|(?:です|ます|ました|ございます)[、。]|[○●。！？、]',text):stats['prose/index']+=1;continue
    keys=list(keys_for(h,num,x["s"]))
    if len(keys)!=1:print('check scope',h[:8],num);stats['scope']+=1;continue
    x['k']='aligned';key=keys[0]
    output.setdefault(key,{'fix':[],'add':[]})['add'].append(x);stats['added']+=1
 print(stats,len(output))
 dest=root/'layout3';dest.mkdir(exist_ok=True)
 index={}
 for code in sorted(set(k[:5] for k in output)):
  group={k:v for k,v in output.items() if k.startswith(code)}
  raw=gzip.compress(json.dumps(group,ensure_ascii=False,separators=(',',':')).encode(),mtime=0)
  tag=hashlib.sha256(raw).hexdigest()
  (dest/(tag+'.txt')).write_bytes(base64.b64encode(raw))
  for k in group:index[k]=[tag,meet[k]]
 (root/'assets/supplement.mjs').write_text('export const supplement='+json.dumps(index,separators=(',',':'))+'\n')
