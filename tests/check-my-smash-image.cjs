const assert=require('node:assert/strict');
const sample='/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCAACAAMDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDgqKKK+/PhD//Z';
module.exports=async function(){
 const {sanitizeCardJpeg,MAX_CARD_JPEG_BYTES}=await import('../d1-staging/app-native/my-smash-image.mjs');
 const src=Buffer.from(sample,'base64'),san=sanitizeCardJpeg(sample);assert.equal(san.width,3);assert.equal(san.height,2);assert.equal(san.mime,'image/jpeg');assert(san.bytes<src.length);assert.deepEqual(sanitizeCardJpeg(san.base64),san);
 const metadata=Buffer.from('private EXIF data'),seg=Buffer.concat([Buffer.from([255,225,0,metadata.length+2]),metadata]),modified=Buffer.concat([src.subarray(0,2),seg,src.subarray(2)]);assert.deepEqual(sanitizeCardJpeg(modified.toString('base64')),san);
 const bad=x=>assert.throws(()=>sanitizeCardJpeg(x),{code:'invalid_input'});
 bad('data:image/jpeg;base64,'+sample);bad(sample+'\n');bad(Buffer.from('<svg onload=alert(1)>').toString('base64'));bad(Buffer.alloc(MAX_CARD_JPEG_BYTES+1).toString('base64'));bad(src.subarray(0,-2).toString('base64'));bad(Buffer.concat([src,Buffer.from('payload')]).toString('base64'));
 const frame=src.indexOf(Buffer.from([255,192]));assert(frame>0);
 const huge=Buffer.from(src);huge.writeUInt16BE(513,frame+7);bad(huge.toString('base64'));
 const progressive=Buffer.from(src);progressive[frame+1]=194;bad(progressive.toString('base64'));
 console.log('my smash card JPEG: bounded dimensions, canonical base64, metadata removal, invalid format rejection OK (structural only)');
};
if(require.main===module)module.exports().catch(e=>{console.error(e);process.exitCode=1;});

module.exports.sample=sample;
