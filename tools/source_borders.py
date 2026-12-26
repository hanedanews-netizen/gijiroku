"""Run against verified municipal API files named by meeting ID."""
from pathlib import Path
import base64,gzip,json,hashlib,sys
from lxml import html
from htmlcells import parse

def appearance(table):
    def integer(attr, default):
        raw=table.get(attr,"").strip()
        return min(int(raw),64) if raw.isascii() and raw.isdecimal() and len(raw)<5 else default
    flags=''
    for cell in table.xpath('./tr|./tbody/tr|./thead/tr|./tfoot/tr'):
        for td in cell.xpath('./td|./th'):
            classes=td.get('class','').lower().split()
            align=td.get('align','center' if 'center' in classes else '').lower()
            code={'center':'c','right':'r','left':'l'}.get(align,'n')
            flags+=code.upper() if 'nowrap' in td.attrib or 'nowrap' in classes else code
    return [integer('border',int('border' in table.attrib)),integer('cellspacing',2),integer('cellpadding',5),flags]

def build(root,folder,code):
    index=json.loads((root/'assets/extra-tables.mjs').read_text().split('=',1)[1].strip().rstrip(';'))
    styles={}; cache={};tests=[]
    for key,(pack,sha) in sorted(index.items()):
        if not key.startswith(code+'-'): continue
        if pack not in cache:
            data=base64.b64decode((root/'layout2'/(pack+'.txt')).read_bytes())
            if hashlib.sha256(data).hexdigest()!=pack:raise ValueError(pack)
            cache[pack]=json.loads(gzip.decompress(data))
        expected=[x for x in cache[pack][key] if x.get('rows')]
        if not expected:continue
        raw=(folder/key[len(code)+1:]).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=sha:raise ValueError(key)
        result=[]
        for entry in json.loads(raw)['tenant_minutes']:
            body=entry['body'] or ''
            if '<table' not in body.lower():continue
            nodes=html.fragment_fromstring(body,create_parent=True).xpath('.//table')
            for node,rows in zip(nodes,parse(body),strict=True):
                x=expected[len(result)]
                if x['rows']!=rows or x['p']!=int(entry['page_no']):raise ValueError((key,x['p']))
                result.append(appearance(node))
                tests.append(dict(x,sourceStyle=result[-1]))
        if len(result)!=len(expected):raise ValueError(key)
        styles[sha]=result
    return styles,tests

if __name__=='__main__':
    root=Path(__file__).resolve().parents[1]
    styles,tests=build(root,Path(sys.argv[1]),sys.argv[2])
    if not styles:raise ValueError('empty source set')
    out=root/'assets/source-borders.mjs'
    prefix='export const borders='
    existing=json.loads(out.read_text().removeprefix(prefix)) if out.exists() else {}
    existing.update(styles)
    out.write_text(prefix+json.dumps(existing,sort_keys=True,separators=(',',':'))+'\n')
    print(len(styles),len(tests))
