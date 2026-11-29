"""Read final originals, verify frozen protected pixels+rows, and package review."""
import hashlib,sys,json,base64
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageChops
dst=Path(__file__).resolve().parent
other,tmpl,blind=map(Path,sys.argv[1:])
t=tmpl.read_text().replace('SLAY THE HEAVENS · ACT I','SLAY THE HEAVENS · ACT II').replace('玄武岩封印 · 光色对照','玉渠长廊 · 斜边复核')
W=[1280,1560]
read=lambda p:json.loads(p.read_text())
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
imgs={w:{'A':dst/'frames'/f'{w}-A.png','R1':other/'frames'/f'{w}-B.png','R2':dst/'frames'/f'{w}-B.png'} for w in W}
maps={'blind-1':{'P':'R2','Q':'R1'},'blind-2':{'J':'R1','K':'R2'}}
mapping={'A':'A','R1':'R1','R2':'R2'}
cfg={
 'labels':{'A':['A · 当前原景','原始 249 行'],'R1':['R1 · 添城市层次','独审认为方向有益，边缘过直'],'R2':['R2 · 边缘降矮、亭冠错位','复用同一批控件，待精确盲审']},
 'intro':'静态对照：同一个第二幕房间，角色、手牌、HUD、地面完全不变。用原画幅看轮廓和信息区。',
 'detail':'<h2>R2 只修上一轮指出的事</h2><p>两侧低斜封边替代高直块；主亭冠与窗对错位，上下台檐宽度分开。保留 R1 窗色、左右远城、柱和舞台，不增加控件。</p><p>图像由固定原 Host PNG 函数渲染。这是离线研究，不是游戏录屏或产品准入。</p>',
 'files':{w:{k:'data:image/png;base64,'+base64.b64encode(imgs[w][v].read_bytes()).decode() for k,v in mapping.items()} for w in W},
}
(dst/'index.html').write_text(t.replace('__CONFIG__',json.dumps(cfg,ensure_ascii=False,separators=(',',':'))))
f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',20)
def board(w,m,file):
 width=1000;h=round(width*720/w);stage=Image.new('RGB',(width+20,len(m)*(h+34)+10),'#16191e')
 d=ImageDraw.Draw(stage)
 for i,(k,v) in enumerate(m.items()):
  y=10+i*(h+34)
  d.text((10,y),k,font=f,fill='#e9c683')
  layer=Image.open(imgs[w][v]).convert('RGB').resize((width,h),Image.Resampling.LANCZOS)
  stage.paste(layer,(10,y+27))
 stage.save(file,quality=95)
summary={}
for w in W:
 A,one,two=(Image.open(imgs[w][v]) for v in ('A','R1','R2'))
 assert sha(imgs[w]['A'])==sha(other/'frames'/f'{w}-A.png')
 assert all(x.size==(w,720) and x.mode=='RGBA' and x.getchannel('A').getextrema()==(255,255) for x in (A,one,two))
 diff=ImageChops.difference(one.convert('RGB'),two.convert('RGB'));channels=diff.split()
 q=(w-1280)//2
 assert diff.crop((700+q,140,1150+q,225)).getbbox() is None
 assert diff.crop((0,428,w,720)).getbbox() is None
 hist=ImageChops.lighter(channels[0],ImageChops.lighter(channels[1],channels[2])).histogram()
 row1,row2=[read(p/'evidence'/f'row-diff-{w}.json') for p in (other,dst)]
 positions=[]
 for a,b in zip(row1['changes'],row2['changes']):
  assert a['slot']==b['slot'] and a['before']==b['before']
  if a['after']!=b['after']:positions.append(b['experiment'])
 assert len(positions)==19,positions
 a,b=[read(p/'evidence'/f'paint-{w}.json') for p in (other,dst)]
 proof=[f['invariantForegroundPngSha256'] for t in [a,b] for f in t['frames']]
 assert len(set(proof))==1
 summary[w]={'frames':{k:sha(p) for k,p in imgs[w].items()},'commonForegroundSha256':proof[0],
  'changedOriginalSlotsInR2':48,'changedR2OverR1Slots':positions,'newAllocatedControlCount':0,'visibleBackgroundRows':249,
  'r1_r2_difference':{'pixels':w*720-hist[0],'bbox':diff.getbbox(),'maxRGBDelta':max(i for i,n in enumerate(hist) if n),'groundCardsDifference':0,'enemyIntentDifference':0}}
 board(w,{'R1':'R1','R2':'R2'},dst/f'r1-r2-{w}.jpg')
for label,mp in maps.items():
 out=blind/label;out.mkdir(parents=True,exist_ok=True)
 for w in W:board(w,mp,out/f'blind-{w}.jpg')
 (out/'review.txt').write_text('同一真实战斗的静态构图。先盲看正常画幅、不查标签：哪张宽屏没有生硬边框？哪张中心真像空间中的一间亭而非矩形装饰？有没有影响三个敌人的意图？指出可见证据，按桌面 / 宽屏分开，不明显可写持平。\n')
(dst/'evidence/r2-over-r1.json').write_text(json.dumps(summary,indent=2)+'\n')
(blind/'blind-key.private.json').write_text(json.dumps(maps,indent=2)+'\n')
print(json.dumps({w:summary[w]['r1_r2_difference'] for w in W}))
