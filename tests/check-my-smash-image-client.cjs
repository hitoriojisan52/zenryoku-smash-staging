'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
module.exports=async function(){
 const src=fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/d1-my-smash-image.js'),'utf8'),window={};let decoded=0,closed=0,drawn=0,canvas;
 const png=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.writeUInt32BE(13,8);png.write('IHDR',12);png.writeUInt32BE(1200,16);png.writeUInt32BE(800,20);
 // Minimal structural JPEG header fixture, not a pixel-decodable image. The server
 // validator is tested separately with a full JPEG; native canvas tested on device.
 const jpeg=(w,h)=>{const b=Buffer.alloc(19);b.set([255,216,255,192,0,11,8]);b.writeUInt16BE(h,7);b.writeUInt16BE(w,9);b[11]=1;b[12]=1;b[13]=17;b[14]=0;b[15]=255;b[16]=217;return b;};
 const file=b=>({size:b.length,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)});
 vm.runInNewContext(src,{window,Blob,btoa,createImageBitmap:async()=>{decoded++;return {width:1200,height:800,close(){closed++;}};},document:{createElement(){return canvas={width:0,height:0,getContext:()=>({fillRect(){},drawImage(){drawn++;}}),toBlob(f,m){f(new Blob([jpeg(canvas.width,canvas.height)],{type:m}));}};}}});
 const api=window.SMD1MySmashImage;assert.equal(api.dimensions(png).mime,'image/png');
 const out=await api.normalize(file(png));assert.equal(out.width,512);assert.equal(out.height,341);assert.equal(out.bytes,19);assert.equal(decoded,1);assert.equal(closed,1);assert.equal(drawn,1);assert.equal(canvas.width,1);
 await assert.rejects(api.normalize({size:5*1024*1024+1,arrayBuffer:async()=>{throw Error('must not read');}}));
 await assert.rejects(api.normalize(file(Buffer.from('<svg onload="alert(1)">'))));
 const huge=Buffer.from(png);huge.writeUInt32BE(100000,16);await assert.rejects(api.normalize(file(huge)));assert.equal(decoded,1);
 const webp=Buffer.alloc(30);webp.write('RIFF',0);webp.writeUInt32LE(22,4);webp.write('WEBPVP8X',8);webp.writeUInt32LE(10,16);webp[24]=31;webp[27]=47;assert.equal(api.dimensions(webp).width,32);assert.equal(api.dimensions(webp).height,48);
 console.log('My Smash image candidate client: input cap, dimensions, bounded canvas, cleanup, type denial PASS (mock decoder)');
};
