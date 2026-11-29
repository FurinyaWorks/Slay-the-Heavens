import json,subprocess as sp,sys,numpy as np
from pathlib import Path
for name,lo,hi in [('player',137,208),('attack',20,65)]:
 path=str(Path(sys.argv[1])/f'{name}.mp4')
 reg={'west':(594,206,635,320),'center':(947,80,988,252),'east':(1246,291,1292,427),'wall':(700,190,741,304)}
 results={}
 for k,(x,y,X,Y) in reg.items():
  w,h=X-x,Y-y
  s=sp.check_output(['ffmpeg','-v','error','-threads','2','-filter_threads','1','-i',path,'-vf',f"select='between(n,{lo},{hi})',crop={w}:{h}:{x}:{y}:exact=1,format=rgb24",'-fps_mode','passthrough','-f','rawvideo','-'],stderr=sp.DEVNULL)
  a=np.frombuffer(s,np.uint8).reshape(-1,h,w,3).astype(np.int16)
  rgb=a.mean(axis=(1,2,3)); d=np.abs(np.diff(a,axis=0)).mean(axis=(1,2,3))
  warm=(a[:,:,:,0]>170)&(a[:,:,:,0]-a[:,:,:,2]>45)
  results[k]={'roi':[x,y,X,Y],'mean_rgb_range':np.round([rgb.min(),rgb.max()],3).tolist(),'adjacent_mean_abs_rgb_median':round(float(np.median(d)),3),'warm_pixel_range':[int(warm.sum(axis=(1,2)).min()),int(warm.sum(axis=(1,2)).max())]}
 print(json.dumps(dict(media=name,fps=60,indices=[lo,hi],results=results),ensure_ascii=False))
