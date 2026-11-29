"""Offline HTML generator. Only original allowed texture IDs, no author-created pictures."""
import base64,hashlib,json,sys
from pathlib import Path
src,atlas,out=map(Path,sys.argv[1:4])
expected={'106057':'dc2484a8c1dc677deb2f7f28ca33932a83abf7c88ed320d69da903d37c11b963','106095':'6def3884d9f9de3654c673136661ec994be3d63a6520356d9094c2ed4bf7eebb'}
def one(tree,name):
 if tree['name']==name:return tree
 for child in tree.get('children',[]):
  match=one(child,name)
  if match:return match
raw=src.read_bytes()
candidates=[line for line in raw.splitlines() if line.startswith(b'SCENE ') and json.loads(line[6:])['name']=='01-jade-gallery-3-byrds']
assert len(candidates)==1
line=candidates[0]
assert hashlib.sha256(line).hexdigest()=='fecd10b42d0104a028e58e844ccda357eaac3c2c8401fee9111b7702af0c845f'
doc=json.loads(line[6:])
assert [doc[k] for k in ('act','backgroundVariant','backgroundSlots','canvasWidth','canvasHeight')]==[2,2,249,1280,720]
t=one(doc['tree'],'chapterBattleScene')
assert t['position']==[0,22]
rows=[]
for p in t['children']:
 for r in p['children']:
  rows.append({k:v for k,v in r.items() if k in ('name','position','size','rotation','image','opacity','colour','scale')})
assert len(rows)==249 and sum(r['image']==106057 for r in rows)==1 and sum(r['image']==106095 for r in rows)==2
assert set(r['image'] for r in rows)=={100001,100003,106057,106095}
ds={}
for i,sha in expected.items():
 p=(atlas/(i+'.png')).read_bytes()
 assert hashlib.sha256(p).hexdigest()==sha
 meta=json.loads((atlas/(i+'.json')).read_text())
 ds[i]={'uri':'data:image/png;base64,'+base64.b64encode(p).decode(),'border':meta['m_Border'],'sha256':sha}
template=(Path(__file__).parent/'template.html').read_text()
assert template.count('__CONFIG__')==1
out.write_text(template.replace('__CONFIG__',json.dumps({'rows':rows,'assets':ds,'depthEnd':81},separators=(',',':'),ensure_ascii=False)))
