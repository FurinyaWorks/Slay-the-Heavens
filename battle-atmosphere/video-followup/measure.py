#!/usr/bin/env python3
"""Analytical measurement of small background-only regions on the Steam trailer."""
import argparse, json, subprocess
from pathlib import Path
import numpy as np
from scipy.ndimage import label
from scipy.signal import correlate

p=argparse.ArgumentParser()
p.add_argument("source",type=Path)
a=p.parse_args()
font="/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
draw=r"drawtext=fontfile="+font+r":text='%{pts\:hms}':x=12:y=12:fontsize=30:fontcolor=white:box=1:boxcolor=black"
frames=[2130,2160,2190,2220,2250,2430,*range(4296,4321,3),4866,4884,4902,4920]
sel='+'.join('eq(n,%s)'%i for i in frames)
W,H=1920,1080
pr=subprocess.Popen(['ffmpeg','-nostdin','-v','error','-threads','2','-filter_threads','1','-i',str(a.source),'-vf',f"{draw},select='{sel}'",'-fps_mode','passthrough','-frames:v',str(len(frames)),'-an','-pix_fmt','rgb24','-f','rawvideo','-threads','1','-'],stdout=subprocess.PIPE)

def roi(im,box):
    x,y,xx,yy=box
    return im[y:yy,x:xx]
def components(im,box):
    x0,y0,_,_=box
    px=roi(im,box).astype(np.int16)
    mask=(px[:,:,1]>=140)&(px[:,:,2]>=150)&(px[:,:,1]-px[:,:,0]>=65)
    labels,count=label(mask,structure=np.ones((3,3)))
    ret=[]
    for i in range(1,count+1):
        yy,xx=np.where(labels==i)
        if len(xx)<8: continue
        ret.append(dict(n=len(xx),bbox=[int(xx.min()+x0),int(yy.min()+y0),int(xx.max()+x0+1),int(yy.max()+y0+1)],mean=[round(float(xx.mean()+x0),2),round(float(yy.mean()+y0),2)]))
    return sorted(ret,key=lambda x:x['n'],reverse=True)
def stats(im0,im1,box,match=True):
    diff=np.abs(roi(im0,box).astype(np.int16)-roi(im1,box))
    out={'meanAbsRGB':round(float(diff.mean()),4),'maxChannelGT12percent':round(float(np.mean(diff.max(axis=2)>12))*100,4)}
    if match:
        # ±6px background registration on image gradients; it rejects exposure-only deltas.
        x,y,xx,yy=box
        g=lambda a: np.diff(roi(a,(x,y,xx,yy)).astype(np.float32).mean(axis=2),axis=1)
        a,b=g(im0),g(im1); r=6; template=a[r:-r,r:-r]; score=correlate(b,template,mode='valid',method='fft')
        den=np.sqrt(correlate(b*b,np.ones_like(template),mode='valid',method='fft')*(template*template).sum())
        if den.min()>0:
            score=score/den
            py,px=np.unravel_index(score.argmax(),score.shape)
            out.update(bestFitShift=[int(px-r),int(py-r)],corr=round(float(score[py,px]),4))
    return out
boxes={
 'cyan-left':(570,453,741,556),
 'cyan-center':(853,376,1056,504),
 'cyan-right':(1155,295,1325,440),
 'architecture-control':(755,234,958,362),
}
comparisons={
2160:(2130,[(826,14,982,178),(626,5,782,169)]),
2190:(2130,[(826,14,982,178),(626,5,782,169)]),
2220:(2190,[(630,25,980,125)]),
2250:(2220,[(840,115,987,250),(629,100,776,235)]),
2430:(2220,[(840,115,987,250),(629,100,776,235)]),
4302:(4296,list(boxes.values())),
4314:(4296,list(boxes.values())),
4320:(4296,list(boxes.values())),
4884:(4866,[(345,170,490,285),(542,150,687,265)]),
4902:(4866,[(345,170,490,285),(542,150,687,265)]),
4920:(4866,[(345,170,490,285),(542,150,687,265)]),
}
d={}
r={'cityROIs':boxes,'cityCyan':{},'regionDiffs':{}}
for n in frames:
    d[n]=im=np.frombuffer(pr.stdout.read(W*H*3),dtype=np.uint8).reshape(H,W,3)
    if 4296<=n<=4320:
        r['cityCyan'][str(n)]={name:components(im,box)[:1] for name,box in boxes.items()}
    if n in comparisons:
        old,rs=comparisons[n]
        r['regionDiffs'][f'{old}->{n}']=[{'xyxy':box,**stats(d[old],im,box,n!=2220)} for box in rs]
assert pr.wait()==0
print(json.dumps(r,indent=2))
