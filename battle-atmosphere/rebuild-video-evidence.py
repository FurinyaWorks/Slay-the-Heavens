#!/usr/bin/env python3
"""Analytical extracts only. Input original media in the input dir; no network."""
import argparse, hashlib, json, subprocess, tempfile
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

FONT='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
sources={
 'player.mp4':'https://interfaceingame.com/screenshots/slay-the-spire-player-turn/',
 'attack.mp4':'https://interfaceingame.com/screenshots/slay-the-spire-attack-enemy-2/',
 'official.mp4':'https://store.steampowered.com/app/646570/Slay_the_Spire/',
}
cases=[
 ('I. Exordium','player.mp4',155,187,[('torch/halo',(910,85,1045,248)),('wall control',(690,105,825,268))]),
 ('II. The City','official.mp4',4254,4278,[('blue-light patch',(1370,5,1508,125)),('dark pillar control',(985,5,1100,147))]),
 ('III. The Beyond','official.mp4',1858,1878,[('deep arch',(820,75,1120,270)),('static rim control',(1730,40,1860,195))]),
]
def cmd(args): return subprocess.check_output(args,stderr=subprocess.DEVNULL)
def sha(p):
 with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def main():
 ap=argparse.ArgumentParser();ap.add_argument('sources',type=Path);ap.add_argument('output',type=Path);a=ap.parse_args()
 a.output.mkdir(parents=True,exist_ok=True)
 metadata=dict(sources={},cases=[])
 for f,u in sources.items():
  p=a.sources/f
  if not p.is_file():continue
  v=json.loads(cmd(['ffprobe','-v','error','-select_streams','v:0','-show_entries','stream=codec_name,width,height,r_frame_rate,avg_frame_rate,nb_frames,duration,start_time','-of','json',str(p)]))['streams'][0]
  metadata['sources'][f]=dict(source=u,sha256=sha(p),**v)
 with tempfile.TemporaryDirectory() as tmp:
  for title,media,first,last,rois in cases:
   out=Path(tmp)/'%d.png'
   draw=f"drawtext=fontfile={FONT}:text='%{{pts\\:hms}}':x=12:y=12:fontsize=28:fontcolor=white:box=1:boxcolor=black"
   cmd(['ffmpeg','-nostdin','-v','error','-y','-threads','2','-filter_threads','1','-i',str(a.sources/media),'-vf',f"{draw},select='eq(n,{first})+eq(n,{last})'",'-fps_mode','passthrough','-frames:v','2',str(out)])
   f0,f1=[Image.open(Path(tmp)/f'{i}.png').convert('RGB') for i in (1,2)]
   mat=Image.new('RGB',(1252,584),'#111720'); d=ImageDraw.Draw(mat)
   d.text((14,12),title+' | original source frame pair | 1920x1080',fill='white')
   for i,im in enumerate((f0,f1)):
    mat.paste(im.resize((604,340),Image.Resampling.LANCZOS),(14+620*i,36))
   m=dict(case=title,source=media,frame_indices=[first,last],roi=[])
   for i,(label,box) in enumerate(rois):
    x0,x1=[np.asarray(f.crop(box),dtype=np.int16) for f in (f0,f1)]
    diff=np.abs(x0-x1)
    mean=round(float(diff.mean()),3); fraction=round(float(np.mean(diff.max(axis=2)>12))*100,3)
    m['roi'].append(dict(name=label,xyxy=box,mean_abs_rgb_255=mean,share_max_rgb_gt12_percent=fraction))
    imd=Image.fromarray(np.minimum(255,diff.max(axis=2)*5).astype('uint8')).convert('RGB')
    offset=14+620*i
    d.text((offset,396),f'{label}  |  mean abs RGB {mean:.3f}/255  |  max >12: {fraction:.3f}%',fill='white')
    for k,im in enumerate((f0.crop(box),f1.crop(box),imd)):
      im.thumbnail((172,138),Image.Resampling.LANCZOS);mat.paste(im,(offset+176*k,422))
   d.text((14,570),'In each strip: first crop | second crop | abs(max RGB difference) x5. Compression floor is nonzero.',fill='#b5c1d0')
   name=title.split('.')[0].lower()+'-video-evidence.jpg'
   mat.save(a.output/name,quality=90,optimize=True)
   metadata['cases'].append(m)
 (a.output/'video-measurements.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2)+'\n')
if __name__=='__main__': main()
