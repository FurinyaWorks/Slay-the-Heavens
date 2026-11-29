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
assert hashlib.sha256(raw).hexdigest()=='8ac91367d1ddc6b5c43e0c615d7dd9351337ec9a2cceabfef55a6eb154acdb80'
doc=json.loads(next(s[6:] for s in raw.decode().splitlines() if s.startswith('SCENE ')))
t=one(doc['tree'],'chapterBattleScene')
assert t['position']==[0,22]
rows=[]
for p in t['children']:
 for r in p['children']:
  rows.append({k:v for k,v in r.items() if k in ('name','position','size','rotation','image','opacity','colour','scale')})
assert len(rows)==229 and sum(r['image']==106057 for r in rows)==2 and sum(r['image']==106095 for r in rows)==2
assert set(r['image'] for r in rows)=={100001,100003,106057,106095}
ds={}
for i,sha in expected.items():
 p=(atlas/(i+'.png')).read_bytes()
 assert hashlib.sha256(p).hexdigest()==sha
 meta=json.loads((atlas/(i+'.json')).read_text())
 ds[i]={'uri':'data:image/png;base64,'+base64.b64encode(p).decode(),'border':meta['m_Border'],'sha256':sha}
template=(Path(__file__).parent/'template.html').read_text()
assert template.count('__CONFIG__')==1
out.write_text(template.replace('__CONFIG__',json.dumps({'rows':rows,'assets':ds},separators=(',',':'),ensure_ascii=False)))
