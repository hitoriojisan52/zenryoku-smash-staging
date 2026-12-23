'use strict';
// Stage V16/V17 recovery only. Exact RGBA, never perceptual comparison.
const {spawnSync}=require('node:child_process'),{createHash}=require('node:crypto'),{isAbsolute}=require('node:path');
const MAX=1000000;
const PY=`
import base64,io,json,struct,sys,zlib
from PIL import Image,ImageFile
Image.MAX_IMAGE_PIXELS=1200*810
ImageFile.LOAD_TRUNCATED_IMAGES=False
def pixels(s):
 b=base64.b64decode(s,validate=True)
 if len(b)>1000000 or b[:8]!=bytes.fromhex("89504e470d0a1a0a"): raise ValueError("png")
 i=8; seen=set(); idat=False; ended=False; palette=0; parts=[]
 while i<len(b):
  if i+12>len(b): raise ValueError("chunk")
  n=struct.unpack_from(">I",b,i)[0]; t=b[i+4:i+8]; j=i+8+n
  if j+4>len(b) or zlib.crc32(b[i+4:j])!=struct.unpack_from(">I",b,j)[0]: raise ValueError("crc")
  d=b[i+8:j]; i=j+4
  if not seen and t!=b"IHDR": raise ValueError("header")
  if t not in (b"IDAT",b"tEXt") and t in seen: raise ValueError("duplicate")
  if t==b"IHDR":
   if len(d)!=13: raise ValueError("ihdr")
   w,h,depth,colour,comp,fil,inter=struct.unpack(">IIBBBBB",d)
   if (w,h)!=(1200,810) or depth!=8 or colour not in (0,2,3,4,6) or comp or fil or inter not in (0,1): raise ValueError("shape")
  elif t==b"IDAT":
   if ended: raise ValueError("idat")
   if colour==3 and palette==0: raise ValueError("missing palette")
   idat=True;parts.append(d)
  elif t==b"IEND":
   if n or not idat or i!=len(b): raise ValueError("end")
   seen.add(t);break
  elif t==b"sRGB":
   if idat or palette or len(d)!=1 or d[0]!=0: raise ValueError("colour")
  elif t==b"gAMA":
   if idat or palette or d!=struct.pack(">I",45455): raise ValueError("gamma")
  elif t==b"cHRM":
   if idat or palette or d!=struct.pack(">8I",31270,32900,64000,33000,30000,60000,15000,6000): raise ValueError("chromaticity")
  elif t==b"pHYs":
   if idat or len(d)!=9 or d[:4]!=d[4:8] or d[8]>1: raise ValueError("aspect")
  elif t==b"PLTE":
   if idat or b"tRNS" in seen or colour not in (2,3,6) or not (3<=n<=768) or n%3: raise ValueError("palette")
   palette=n//3
  elif t==b"tRNS":
   if idat or colour not in (0,2,3): raise ValueError("transparency")
   if colour==0 and (n!=2 or struct.unpack(">H",d)[0]>255): raise ValueError("gray transparency")
   if colour==2 and (n!=6 or max(struct.unpack(">3H",d))>255): raise ValueError("rgb transparency")
   if colour==3 and not (1<=n<=palette): raise ValueError("palette transparency")
  elif t==b"tEXt":
   key,sep,val=d.partition(bytes([0]))
   if n>65536 or not sep or not (1<=len(key)<=79) or key[:1]==b" " or key[-1:]==b" " or b"  " in key or any(not (32<=v<=126 or 161<=v<=255) for v in key) or any(not (v==10 or 32<=v<=126 or 161<=v<=255) for v in val): raise ValueError("text")
  else: raise ValueError("unsupported chunk")
  if idat and t!=b"IDAT": ended=True
  seen.add(t)
 if b"IEND" not in seen: raise ValueError("end missing")
 # Validate bounded zlib data and every scanline filter before Pillow decode.
 channels={0:1,2:3,3:1,4:2,6:4}[colour]
 passes=[(0,0,1,1)] if inter==0 else [(0,0,8,8),(4,0,8,8),(0,4,4,8),(2,0,4,4),(0,2,2,4),(1,0,2,2),(0,1,1,2)]
 rows=[]
 for x,y,dx,dy in passes:
  pw=(w-x+dx-1)//dx; ph=(h-y+dy-1)//dy
  if pw>0 and ph>0: rows.extend([1+pw*channels]*ph)
 expected=sum(rows); z=zlib.decompressobj(); raw=z.decompress(b"".join(parts),expected+1)
 if len(raw)!=expected or not z.eof or z.unused_data or z.unconsumed_tail: raise ValueError("zlib")
 pos=0
 for stride in rows:
  if raw[pos]>4: raise ValueError("filter")
  pos+=stride
 with Image.open(io.BytesIO(b),formats=("PNG",)) as im: im.verify()
 with Image.open(io.BytesIO(b),formats=("PNG",)) as im:
  if im.size!=(1200,810) or getattr(im,"n_frames",1)!=1 or im.mode not in ("L","LA","P","RGB","RGBA"): raise ValueError("shape")
  im.load()
  if colour==3 and (im.mode!="P" or im.getextrema()[1]>=palette): raise ValueError("palette index")
  return im.convert("RGBA").tobytes()
a,b=json.load(sys.stdin)
print("MATCH" if pixels(a)==pixels(b) else "DIFFERENT")
`;
function exactPixels(a,b){
 if(!(a instanceof Uint8Array)||!(b instanceof Uint8Array)||a.length<100||b.length<100||a.length>MAX||b.length>MAX)return 'INVALID';
 const python=process.env.ZS_NR_ART_PYTHON;
 if(!python||!isAbsolute(python))return 'UNAVAILABLE_OR_INVALID';
 try{
  const p=spawnSync(python,['-I','-c',PY],{input:JSON.stringify([Buffer.from(a).toString('base64'),Buffer.from(b).toString('base64')]),encoding:'utf8',timeout:6000,maxBuffer:4096,env:{PATH:process.env.PATH||'/usr/bin:/bin'}});
  const v=p.stdout?.trim();
  return p.status===0&&['MATCH','DIFFERENT'].includes(v)?v:'UNAVAILABLE_OR_INVALID';
 }catch{return 'UNAVAILABLE_OR_INVALID';}
}
const sha=b=>createHash('sha256').update(b).digest('hex');
function exactImage(a,b){return a instanceof Uint8Array&&b instanceof Uint8Array&&a.length<=MAX&&b.length<=MAX&&a.length>=100&&b.length>=100&&(sha(a)===sha(b)||exactPixels(a,b)==='MATCH');}
async function boundedPng(r){
 const type=r.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
 if(type!=='image/png')throw Error('V4_PIXEL_NO_GO');
 const len=r.headers.get('content-length');
 if(len!==null&&(!/^\d{1,9}$/.test(len)||Number(len)>MAX))throw Error('V4_PIXEL_NO_GO');
 const reader=r.body?.getReader();if(!reader)throw Error('V4_PIXEL_NO_GO');
 let size=0;const chunks=[];
 try{for(;;){const v=await reader.read();if(v.done)break;size+=v.value.length;if(size>MAX){void reader.cancel();throw Error('V4_PIXEL_NO_GO');}chunks.push(Buffer.from(v.value));}}finally{reader.releaseLock();}
 return Buffer.concat(chunks,size);
}
module.exports={exactPixels,exactImage,boundedPng};
