'use strict';
// Diagnostic only. Never grants a write or replaces the exact byte hash gate.
// Inputs are bounded, held in memory, and only anonymous classifications leave
// this module. Pixel equality is useful for distinguishing a re-encoding.
const {createHash}=require('node:crypto'),{spawnSync}=require('node:child_process');
const digest=b=>createHash('sha256').update(b).digest('hex');
const shape=b=>{
 if(!Buffer.isBuffer(b)||b.length<1||b.length>1000000)return {format:'INVALID',width:null,height:null,bytes:b?.length??null};
 if(b.length>=24&&b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&b.toString('ascii',12,16)==='IHDR')return {format:'PNG',width:b.readUInt32BE(16),height:b.readUInt32BE(20),bytes:b.length};
 if(b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255)return {format:'JPEG',width:null,height:null,bytes:b.length};
 return {format:'OTHER',width:null,height:null,bytes:b.length};
};
const PY=`
import base64,io,json,sys
from PIL import Image
Image.MAX_IMAGE_PIXELS=1200*810
a,b=json.load(sys.stdin)
def pix(s):
 im=Image.open(io.BytesIO(base64.b64decode(s,validate=True)),formats=("PNG","JPEG"))
 if im.size!=(1200,810) or getattr(im,"n_frames",1)!=1: raise ValueError("shape")
 im.load()
 return im.convert("RGBA").tobytes()
print("MATCH" if pix(a)==pix(b) else "DIFFERENT")
`;
function comparePixels(a,b){
 const aa=shape(a),bb=shape(b);
 if(aa.format!=='PNG'||aa.width!==1200||aa.height!==810||!['PNG','JPEG'].includes(bb.format)||bb.format==='PNG'&&(bb.width!==1200||bb.height!==810))return 'NOT_COMPARABLE';
 try{
  const p=spawnSync('python3',['-I','-c',PY],{input:JSON.stringify([a.toString('base64'),b.toString('base64')]),encoding:'utf8',timeout:6000,maxBuffer:4096,env:{PATH:process.env.PATH||'/usr/bin:/bin'}});
  const result=p.stdout?.trim();
  if(p.status===0&&['MATCH','DIFFERENT'].includes(result))return result;
  return 'UNAVAILABLE_OR_INVALID';
 }catch{return 'UNAVAILABLE_OR_INVALID';}
}
function imageFacts(expected,actual){
 const same=digest(expected)===digest(actual);
 return {reference:shape(expected),observed:shape(actual),byteMatch:same,pixelMatch:same?'EXACT_BYTES':comparePixels(expected,actual)};
}
function responseFacts(r){
 const type=r?.headers?.get?.('content-type')?.split(';')[0]?.trim().toLowerCase();
 const len=r?.headers?.get?.('content-length');
 return {status:Number.isInteger(r?.status)?r.status:null,ok:r?.ok===true,redirected:r?.redirected===true,redirectedKnown:typeof r?.redirected==='boolean',retryAfter:r?.headers?.get?.('retry-after')!=null,format:type==='image/png'?'PNG':type==='image/jpeg'?'JPEG':type==='application/json'?'JSON':type?'OTHER':'UNSET',contentLength:typeof len==='string'&&/^\d{1,9}$/.test(len)?Number(len):null};
}
module.exports={imageFacts,responseFacts};
