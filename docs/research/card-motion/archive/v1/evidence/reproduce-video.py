#!/usr/bin/env python3
"""Make PTS logs and frame crops from locally obtained, unmodified source files."""
import argparse
import hashlib
import json
import pathlib
import subprocess
import tempfile

SOURCES = {
    'player': ('7ba9f5cf4858e3cecf6d519c09d94dd2b0c9ad23f4da355d400f8e51b4a8fda8', 0, 1000),
    'attack': ('628d59b2c996b0349f04e385badfd2870375e2afe2d17ee69ad6bd0bbbb1f815', 0, 1000),
    'exhaust': ('63d480c153b67f4ba0a7fbd2f10a85cfbabbfb2e7bcafd9d3e29854b2444bdb1', 768, 384),
}
SHEETS = {
    'player': [
        ('draw-source-frames', 760, 320, 590, 3, [17,18,19,20,22,24,26,28,30,31,32,36,43,44,55,56,123,124,128,136,144,148,156,168]),
        ('shuffle-source-frames', 760, 320, 590, 3, [56,60,62,64,65,66,67,68,72,76,84,92,100,108,112,116,120,123,124,128,132]),
    ],
    'exhaust': [
        ('exhaust-source-frames', 8, 200, 310, 4, [54,63,65,66,67,68,69,71,72,73,74,75,77,80,84,87,90,93,96,99,102,106,110,114]),
    ],
    'attack': [
        ('discard-source-frames', 340, 740, 590, 3, [198,204,208,216,218,219,220,221,222,224,225,228,231,234,237,240,243,246,248,249,252,260,264,267]),
    ],
}

def run(args):
    return subprocess.check_output(args)

def probe(k, src, outdir):
    out = json.loads(run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries',
        'stream=codec_name,width,height,r_frame_rate,avg_frame_rate,time_base,start_time,duration,nb_frames:'
        'frame=best_effort_timestamp,best_effort_timestamp_time,pkt_duration_time',
        '-show_frames', '-show_streams', '-of', 'json', str(src)]))
    actual = hashlib.file_digest(src.open('rb'), 'sha256').hexdigest()
    expected, origin, step = SOURCES[k]
    if actual != expected: raise ValueError(f'{k}: source differs from measured SHA-256: {actual}')
    pts = [f['best_effort_timestamp'] for f in out['frames']]
    if not pts or pts[0] != origin or any(b-a != step for a,b in zip(pts, pts[1:])):
        raise ValueError(f'{k}: non-original PTS sequence')
    lines=['source_frame,pts,pts_seconds']
    lines += [f'{i},{f["best_effort_timestamp"]},{f["best_effort_timestamp_time"]}' for i,f in enumerate(out['frames'])]
    (outdir / f'{k}-pts.csv').write_text('\n'.join(lines)+'\n')
    return dict(sha256=actual, frames=len(pts), pts_origin=origin, pts_step=step, **out['streams'][0])

def sheets(k, src, outdir, font):
    for title,y,h,w,cols,vals in SHEETS.get(k, []):
        rows=(len(vals)+cols-1)//cols
        choose='+'.join(f'eq(n,{i})' for i in vals)
        crop=f'224:{h}:181:{y}' if k=='exhaust' else f'1920:{h}:0:{y}'
        size=14 if k=='exhaust' else 42
        vf=(f'crop={crop},drawtext=fontfile={font}:'
            f"text='f%{{n}} / %{{pts}} s':x=8:y=6:fontcolor=white:fontsize={size}:box=1:boxcolor=black@0.8,"
            f"select='{choose}',scale={w}:-1,tile={cols}x{rows}:padding=3:color=black")
        run(['ffmpeg','-hide_banner','-loglevel','error','-copyts','-i',str(src),'-vf',vf,
            '-frames:v','1','-q:v','2','-y',str(outdir / f'{title}.jpg')])

def delta_sheet(srcs, outdir, font):
    # Optional diagnostic: visualise RGB change, never treat it as an object mask.
    from PIL import Image, ImageChops, ImageDraw, ImageFont
    targets = [
        ('player', 18, '380:304:0:776', 'Draw launch'),
        ('attack', 221, '450:440:840:348', 'Discard trail onset'),
        ('exhaust', 72, '224:200:181:8', 'Exhaust smoke vs card'),
    ]
    font_obj=ImageFont.truetype(font,19)
    result=Image.new('RGB',(1144,798),'#141620')
    draw=ImageDraw.Draw(result)
    with tempfile.TemporaryDirectory() as d:
        for j,(name,n,crop,title) in enumerate(targets):
            k=name=='exhaust'
            y=34+j*253
            draw.text((8,y-25),title+'  --  absolute RGB difference at right, gain 3x',font=font_obj, fill='#e2e5f2')
            for lbl in (0,1):
                label=(f",drawtext=fontfile={font}:text='f%{{n}} / %{{pts}} s':"
                      f'x=6:y=6:fontcolor=white:fontsize={14 if k else 22}:box=1:boxcolor=black@0.8') if lbl else ''
                run(['ffmpeg','-hide_banner','-loglevel','error','-copyts','-i',str(srcs[name]),
                     '-vf',f"crop={crop}{label},select='eq(n,{n})+eq(n,{n+1})'",
                     '-fps_mode','passthrough','-frames:v','2','-y',f'{d}/{j}-{lbl}-%02d.png'])
            raw=[Image.open(f'{d}/{j}-0-{i:02}.png').convert('RGB') for i in (1,2)]
            pair=[Image.open(f'{d}/{j}-1-{i:02}.png').convert('RGB') for i in (1,2)]
            difference=ImageChops.difference(*raw).point([min(255,i*3) for i in range(256)]*3)
            for col,im in enumerate([*pair,difference]):
                size=(round(im.width*204/im.height),204)
                result.paste(im.resize(size,Image.Resampling.BILINEAR),(8+col*380,y))
    draw.text((8,768),'Original adjacent frames; differences include compression and background motion.',font=font_obj,fill='#adb5d0')
    result.save(outdir/'adjacent-frame-deltas.jpg',quality=90)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--player',type=pathlib.Path,required=True)
    p.add_argument('--attack',type=pathlib.Path,required=True)
    p.add_argument('--exhaust',type=pathlib.Path,required=True)
    p.add_argument('--output',type=pathlib.Path,default=pathlib.Path('.'))
    p.add_argument('--font',default='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf')
    p.add_argument('--delta',action='store_true',help='render optional adjacent-frame RGB differences (requires Pillow)')
    args=p.parse_args(); args.output.mkdir(parents=True,exist_ok=True)
    meta={}
    for k,src in [('player',args.player),('attack',args.attack),('exhaust',args.exhaust)]:
        meta[k]=probe(k,src,args.output);sheets(k,src,args.output,args.font)
    (args.output/'video-metadata.json').write_text(json.dumps(meta,indent=2)+'\n')
    if args.delta: delta_sheet({'player':args.player,'attack':args.attack,'exhaust':args.exhaust},args.output,args.font)

if __name__=='__main__': main()
