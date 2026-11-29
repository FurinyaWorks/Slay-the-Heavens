import argparse, hashlib, json, re
from pathlib import Path

p=argparse.ArgumentParser()
p.add_argument('capture',type=Path)
p.add_argument('--candidate',default='R3')
p.add_argument('--baseline',default='A0')
p.add_argument('--receipt',type=Path)
a=p.parse_args()
src={}
for line in a.capture.read_text().splitlines():
    line=line.removeprefix('SCENE ')
    try: x=json.loads(line)
    except ValueError: continue
    if isinstance(x,dict) and 'tree' in x and 'name' in x: src[x['name']]=x
b,c=(src[x] for x in (a.baseline,a.candidate))
assert [b[k] for k in ('act','floor','canvasWidth','canvasHeight')]==[c[k] for k in ('act','floor','canvasWidth','canvasHeight')]
bg='chapterBattleScene'
def plain(n, skip=False):
    if skip and n.get('name')==bg: return n['name']
    out=dict(n)
    if out.get('children'): out['children']=[plain(x,skip) for x in out['children']]
    return out
def find(n):
    if n.get('name')==bg: return n
    for x in n.get('children',[]):
        q=find(x)
        if q: return q
def walk(n, path=()):
    path=path+(n.get('name',''),)
    yield path,{k:v for k,v in n.items() if k!='children'},len(n.get('children',[]))
    for x in n.get('children',[]): yield from walk(x,path)
assert {k:v for k,v in b.items() if k not in ('name','tree')}=={k:v for k,v in c.items() if k not in ('name','tree')},'capture fixture metadata changed'
assert plain(b['tree'],True)==plain(c['tree'],True),'foreground/UI tree differs'
rows=[list(walk(find(z['tree']))) for z in (b,c)]
assert [[(x[0],x[2]) for x in r] for r in rows][0]==[[(x[0],x[2]) for x in r] for r in rows][1], 'background hierarchy or counts differ'
changes=[]
types=set()
for old,new in zip(*rows):
    path,o,_=old
    n=new[1]
    if o!=n:
        keys=sorted(k for k in o.keys()|n.keys() if o.get(k)!=n.get(k))
        changes.append([path[-1],keys,o.get('image'),n.get('image')])
        types.update(keys)
        assert n.get('image') in [100001,100003,o.get('image')],f'new/changed unverified primitive {new}'
        if len(path)>1 and not re.fullmatch(r'paintSlot\d+',path[-1]): raise ValueError(f'not a reusable paint slot: {path}')
assert changes
max_direct=max(z[2] for z in rows[1])
assert max_direct<=60
readback={'variants':[a.baseline,a.candidate], 'canvas':[b['canvasWidth'],b['canvasHeight']], 'environmentTreeNodes':len(rows[1]), 'maxDirectChildren':max_direct, 'changedCount':len(changes),'changedTypes':sorted(types),'changes':changes}
if a.receipt:
    f={x['variant']:x for x in json.loads(a.receipt.read_text())['frames']}
    x,y=(f[z] for z in (a.baseline,a.candidate))
    assert x['invariantForegroundPngSha256']==y['invariantForegroundPngSha256']
    assert x['paintItems']==y['paintItems'] and not (x.get('missingAtlas') or y.get('missingAtlas'))
    for v in (x,y):
        assert hashlib.sha256((a.receipt.parent/v['name']).read_bytes()).hexdigest()==v['sha256']
    assert x['sha256']!=y['sha256']
    readback.update({'unchangedForegroundPngSha256':x['invariantForegroundPngSha256'],'fullSceneSha256':[x['sha256'],y['sha256']], 'samePaintItems':x['paintItems']})
print(json.dumps(readback,indent=2,ensure_ascii=False))
