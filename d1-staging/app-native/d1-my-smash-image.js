/* Candidate client-side conversion only. No upload or personal data storage.
 * Decode only actual JPEG/PNG/WebP. Re-encode at most 512px into JPEG.
 * The server still independently checks, strips metadata and limits size. */
(function(w){
 'use strict';
 const INPUT=5*1024*1024,OUTPUT=160*1024,EDGE=512,PIXELS=64*1024*1024;
 const invalid=()=>{throw new Error('画像を読み込めません。JPEG・PNG・WebP（5MB以下）を選択してください。');};
 const u16=(a,i)=>a[i]*256+a[i+1],u32=(a,i)=>a[i]*16777216+a[i+1]*65536+a[i+2]*256+a[i+3],le24=(a,i)=>a[i]+256*a[i+1]+65536*a[i+2],le32=(a,i)=>le24(a,i)+16777216*a[i+3];
 const ascii=(a,i,s)=>i+s.length<=a.length&&[...s].every((c,k)=>a[i+k]===c.charCodeAt(0));
 function dimensions(a){
  let width=0,height=0,mime='';
  if(a.length<16)invalid();
  if(a[0]===255&&a[1]===216){
   mime='image/jpeg';let p=2;
   while(p+4<=a.length){if(a[p++]!==255)invalid();while(a[p]===255)p++;const m=a[p++];if(m===218||m===217||m===216||m===0||p+2>a.length)invalid();const n=u16(a,p);if(n<2||p+n>a.length)invalid();
    if([192,193,194].includes(m)){if(n<8)invalid();height=u16(a,p+3);width=u16(a,p+5);break;}p+=n;}
  }else if(a.length>=33&&a[0]===137&&ascii(a,1,'PNG')&&a[4]===13&&a[5]===10&&a[6]===26&&a[7]===10&&u32(a,8)===13&&ascii(a,12,'IHDR')){
   mime='image/png';width=u32(a,16);height=u32(a,20);
  }else if(ascii(a,0,'RIFF')&&ascii(a,8,'WEBP')&&le32(a,4)+8===a.length&&a.length>=30){
   mime='image/webp';const size=le32(a,16);if(size<5||20+size+(size&1)>a.length)invalid();
   if(ascii(a,12,'VP8X')&&size===10){width=1+le24(a,24);height=1+le24(a,27);}
   else if(ascii(a,12,'VP8L')&&a[20]===47){const b=le32(a,21);width=1+(b&16383);height=1+((b>>>14)&16383);}
   else if(ascii(a,12,'VP8 ')&&size>=10&&a[23]===157&&a[24]===1&&a[25]===42){width=(a[26]+256*a[27])&16383;height=(a[28]+256*a[29])&16383;}
   else invalid();
  }else invalid();
  if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||width>16384||height>16384||width*height>PIXELS)invalid();
  return {width,height,mime};
 }
 function base64(a){let s='';for(let i=0;i<a.length;i+=8192)s+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(s);}
 async function normalize(file){
  if(!file||!Number.isSafeInteger(file.size)||file.size<16||file.size>INPUT||typeof file.arrayBuffer!=='function')invalid();
  const raw=new Uint8Array(await file.arrayBuffer());if(raw.length!==file.size)invalid();
  const header=dimensions(raw);let bitmap,canvas;
  try{
   bitmap=await createImageBitmap(new Blob([raw],{type:header.mime}),{imageOrientation:'from-image'});
   if(!bitmap||!((bitmap.width===header.width&&bitmap.height===header.height)||(bitmap.width===header.height&&bitmap.height===header.width)))invalid();
   const factor=Math.min(1,EDGE/Math.max(bitmap.width,bitmap.height)),width=Math.max(1,Math.round(bitmap.width*factor)),height=Math.max(1,Math.round(bitmap.height*factor));
   canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
   const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)invalid();ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);ctx.drawImage(bitmap,0,0,width,height);
   for(const quality of [.9,.8,.7,.6,.5,.4,.3]){
    const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('encode')),'image/jpeg',quality));
    if(blob.type!=='image/jpeg'||blob.size<16)invalid();if(blob.size>OUTPUT)continue;
    const jpeg=new Uint8Array(await blob.arrayBuffer()),check=dimensions(jpeg);if(jpeg.length!==blob.size||check.mime!=='image/jpeg'||check.width!==width||check.height!==height)invalid();
    return {base64:base64(jpeg),width,height,bytes:jpeg.length};
   }
   throw Error('画像を軽量化できませんでした。別の画像を選択してください。');
  }finally{if(bitmap)bitmap.close();if(canvas){canvas.width=1;canvas.height=1;}}
 }
 w.SMD1MySmashImage=Object.freeze({normalize,dimensions});
})(window);
