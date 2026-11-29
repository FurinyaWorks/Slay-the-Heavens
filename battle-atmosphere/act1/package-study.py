"""Assemble the full comparison viewer and two label-blinded independent reviews."""
import base64, hashlib, json, sys, zipfile
from pathlib import Path
from PIL import Image,ImageDraw,ImageFont,ImageChops
here=Path(__file__).resolve().parent
raw=Path(sys.argv[1])
template=(here/'viewer.template.html').read_text()
assert template.count('__CONFIG__')==1
widths=[1280,1560]
variants=['A0','B1','B2']
asset=lambda width,variant: raw/f'final-rendered-{width}'/f'{width}-{variant}.png'
sha=lambda b: hashlib.sha256(b).hexdigest()
datauri=lambda f: 'data:image/png;base64,'+base64.b64encode(f.read_bytes()).decode()
actual={}
for w in widths:
    actual[w]={}
    for v in variants:
        f=asset(w,v); im=Image.open(f)
        assert im.size==(w,720) and im.mode=='RGBA'
        assert im.getchannel('A').getextrema()==(255,255),'no transparent letterbox/edge allowed'
        actual[w][v]=f
def render(folder, mapping, labels, intro, detail):
    cfg={'labels':labels,'intro':intro,'detail':detail,'files':{w:{k:datauri(actual[w][v]) for k,v in mapping.items()} for w in widths}}
    (folder/'index.html').write_text(template.replace('__CONFIG__',json.dumps(cfg,ensure_ascii=False,separators=(',',':'))))
render(here,{v:v for v in variants},{
 'A0':['A0 · 现有','原场景全部 229 图层行'],
 'B1':['B1 · 冷远 / 暗近','只调整两条现有颜色'],
 'B2':['B2 · 再加墙面暖光','另用一条现有图元槽，无新增']},
 '同一静帧的旅行者、敌人、手牌与 HUD。只比较场景光色，支持桌面与手机横屏。',
 '<h2>实验变量</h2><p>A0 保留全部生产图元与四条原生光贴图。B1 只改远处石色和近缘暗部。B2 再将原中心弱反光槽改到现有左墙石刻，色调偏暖，不多分配一个控件。</p><p>来源：32a15219 的第一幕场景及真 Lua 战斗静帧。PNG 由独立调用 BeyondSimulator 的原 Host PNG 渲染函数生成；这个页面只切换原像素，不运行原生渲染或游戏。正式 GIL / 设备未验证。</p>')
mappings={
 'blind-1':{'P':'B2','Q':'A0','R':'B1'},
 'blind-2':{'J':'B1','K':'B2','L':'A0'},
}
prompt='不看版本对应或改动说明。分别在 16:9 与 19.5:9 比较：哪张前／中／远最清楚？哪张保留主体与 HUD 的阅读、不会让光抢戏？按画幅给出偏好；看不出差异请明确写无明显差异。'
question=''+prompt+' 哪张更适合第一幕暗遗迹？指出一个画面证据，不评性能。'
fp=Path('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf')
assert fp.is_file()
font=ImageFont.truetype(str(fp),20)
for name,mapping in mappings.items():
    folder=here/name
    folder.mkdir(exist_ok=True)
    label={k:[k,'独立盲评样本'] for k in mapping}
    render(folder,mapping,label,'三个未标明身份的画面；两个画幅取自各自固定静帧。',f'<h2>盲评</h2><p>{question}</p>')
    (folder/'review.txt').write_text(question+'\n')
    for w in widths:
        thumb=900; h=round(720*thumb/w)
        canvas=Image.new('RGB',(thumb+32, 3*(h+42)+16),'#141519')
        draw=ImageDraw.Draw(canvas)
        for i,(key,v) in enumerate(mapping.items()):
            y=16+i*(h+42)
            draw.text((16,y),key,fill='#f2d3a0',font=font)
            current=Image.open(actual[w][v]).convert('RGB').resize((thumb,h),Image.Resampling.LANCZOS)
            canvas.paste(current,(16,y+29))
        tag='desktop' if w==1280 else 'mobile-wide'
        canvas.save(folder/(tag+'.png'),optimize=True)
    with zipfile.ZipFile(here/(name+'.zip'),'w',zipfile.ZIP_DEFLATED) as pack:
        for f in sorted(folder.iterdir()):
            z=zipfile.ZipInfo(f.name,(2000,1,1,0,0,0));z.compress_type=zipfile.ZIP_DEFLATED
            pack.writestr(z,f.read_bytes())
key={'mappings':mappings,'meaning':{'A0':'complete unmodified','B1':'two existing far/near tints','B2':'B1 + existing reflected-light slot adapted to anchored wall'},'frames':{}}
measure={}
for w in widths:
    key['frames'][w]={v:sha(actual[w][v].read_bytes()) for v in variants}
    ims={v:Image.open(f).convert('RGB') for v,f in actual[w].items()}
    measure[w]={}
    for a,b in [('A0','B1'),('B1','B2'),('A0','B2')]:
        diff=ImageChops.difference(ims[a],ims[b]); r,g,b_=diff.split()
        mx=ImageChops.lighter(r,ImageChops.lighter(g,b_)); hs=mx.histogram()
        measure[w][a+'→'+b]={'bbox':diff.getbbox(),'changedPixels':w*720-hs[0],'>=5delta':sum(hs[5:]),'maxRGBDelta':max(i for i,n in enumerate(hs) if n)}
        assert sum(hs[5:])>0
(here/'review-key.private.json').write_text(json.dumps(key,indent=2)+'\n')
(here/'pixel-deltas.json').write_text(json.dumps(measure,indent=2)+'\n')
print(json.dumps(measure))
