"""Encode the actual offline render, preserve frame count/impact and verify output."""
import argparse, hashlib, json, subprocess
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('--dir',type=Path,required=True);p.add_argument('--clip',required=True)
a=p.parse_args()
manifest=json.loads((a.dir/'render-manifest.json').read_text())
frames={'COMMON':(54,55),'N':(49,67),'R':(49,67),'SR':(40,61),'UR':(56,78),'LR':(69,96)}
impact,count=frames[a.clip]
assert manifest['frames']==[[a.clip,i] for i in range(count)]
assert all((a.dir/f'{a.clip}-{i:03}.png').is_file() for i in range(count))
out=a.dir/(a.clip+'.mp4')
# Mild temporal denoise for the distribution's Cycles build without OIDN.
subprocess.run(['ffmpeg','-hide_banner','-loglevel','error','-y','-framerate','30','-i',str(a.dir/(a.clip+'-%03d.png')),'-vf','hqdn3d=2:1.5:3:2.25','-an','-c:v','libx264','-preset','slow','-crf','22','-maxrate','260k','-bufsize','180k','-pix_fmt','yuv420p','-movflags','+faststart',str(out)],check=True)
v=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(out)]))
assert len(v['streams'])==1
s=v['streams'][0]
assert s['codec_name']=='h264' and s['codec_type']=='video' and s['pix_fmt']=='yuv420p'
assert s['r_frame_rate']=='30/1' and int(s['nb_frames'])==count
assert s['width']==manifest['width'] and s['height']==manifest['height']
meta={'clip':a.clip,'frames':count,'impactFrame':impact,'fps':30,'width':s['width'],'height':s['height'],'bytes':out.stat().st_size,'sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'firstFrameSha256':hashlib.sha256((a.dir/f'{a.clip}-000.png').read_bytes()).hexdigest(),'impactFrameSha256':hashlib.sha256((a.dir/f'{a.clip}-{impact:03}.png').read_bytes()).hexdigest()}
(a.dir/(a.clip+'-encoded.json')).write_text(json.dumps(meta,indent=2))
print('CINEMATIC_ENCODED',json.dumps(meta),flush=True)
