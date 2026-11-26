/** Candidate only: no route or D1 binding is enabled by importing this module.
 * The client must first re-encode JPEG/PNG/WebP into a bounded baseline JPEG.
 * This is a structural JPEG validator, not a full pixel decoder.
 */
export const MAX_CARD_JPEG_BYTES=160*1024;
export const MAX_CARD_IMAGE_EDGE=512;
function invalid(){throw Object.assign(Error('invalid_card_image'),{code:'invalid_input'});}
const u16=(a,i)=>(a[i]<<8)|a[i+1];
function decode(s){
 if(typeof s!=='string'||s.length===0||s.length>Math.ceil(MAX_CARD_JPEG_BYTES/3)*4||s.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))invalid();
 let raw;try{raw=atob(s);}catch{invalid();}
 if(raw.length>MAX_CARD_JPEG_BYTES||btoa(raw)!==s)invalid();
 return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
function encode(a){let raw='';for(let i=0;i<a.length;i+=8192)raw+=String.fromCharCode(...a.subarray(i,i+8192));return btoa(raw);}
export function sanitizeCardJpeg(base64){
 const a=decode(base64);
 if(a.length<32||a[0]!==255||a[1]!==216)invalid();
 let p=2,width=0,height=0,components=null,restart=0,scan=false;
 const quant=new Set(),dc=new Set(),ac=new Set(),chunks=[a.subarray(0,2)];
 while(p<a.length){
  const begin=p;if(a[p++]!==255)invalid();const marker=a[p++];
  if(marker===0||marker===255||marker===216||marker===217||p+2>a.length)invalid();
  const length=u16(a,p),end=p+length;
  if(length<2||end>a.length)invalid();
  const b=p+2;
  // Metadata is never retained, including EXIF, XMP, ICC and comments.
  if(marker>=224&&marker<=239||marker===254){p=end;continue;}
  if(marker===219){
   let k=b;while(k<end){const spec=a[k++];if(spec>3||k+64>end||quant.has(spec))invalid();for(let n=0;n<64;n++)if(!a[k+n])invalid();quant.add(spec);k+=64;}if(k!==end||b===end)invalid();
  }else if(marker===196){
   let k=b;while(k<end){const spec=a[k++],kind=spec>>4,id=spec&15,tables=kind===0?dc:ac;if(kind>1||id>3||tables.has(id)||k+16>end)invalid();let count=0,slots=1;for(let n=0;n<16;n++){slots=slots*2-a[k+n];if(slots<0)invalid();count+=a[k+n];}k+=16;if(!count||count>256||k+count>end)invalid();for(let n=0;n<count;n++){const sym=a[k+n];if(kind===0&&sym>11||kind===1&&(sym&15)>10||kind===1&&(sym&15)===0&&sym!==0&&sym!==240)invalid();}tables.add(id);k+=count;}if(k!==end||b===end)invalid();
  }else if(marker===192){
   if(components||length<11||a[b]!==8)invalid();height=u16(a,b+1);width=u16(a,b+3);const n=a[b+5];if(!width||!height||width>MAX_CARD_IMAGE_EDGE||height>MAX_CARD_IMAGE_EDGE||![1,3].includes(n)||length!==8+3*n)invalid();
   components=new Map();let blocks=0;for(let i=0;i<n;i++){const k=b+6+3*i,id=a[k],h=a[k+1]>>4,v=a[k+1]&15,t=a[k+2];if(components.has(id)||h<1||h>4||v<1||v>4||t>3)invalid();blocks+=h*v;components.set(id,t);}if(blocks>10)invalid();
  }else if(marker===221){
   if(length!==4||restart!==0)invalid();restart=u16(a,b);if(!restart)invalid();
  }else if(marker===218){
   if(!components||scan||a[b]!==components.size||length!==6+2*components.size)invalid();
   const seen=new Set();for(let i=0;i<components.size;i++){const id=a[b+1+2*i],sel=a[b+2+2*i];if(!components.has(id)||seen.has(id)||!quant.has(components.get(id))||!dc.has(sel>>4)||!ac.has(sel&15))invalid();seen.add(id);}
   if(a[end-3]!==0||a[end-2]!==63||a[end-1]!==0)invalid();
   scan=true;let i=end,bytes=0,nextRestart=208;
   while(i<a.length){if(a[i++]!==255){bytes++;continue;}if(i>=a.length)invalid();const m=a[i++];if(m===0){bytes++;continue;}if(m===217){if(i!==a.length||!bytes)invalid();chunks.push(a.subarray(begin,i));p=i;break;}if(restart&&m===nextRestart){nextRestart=208+(nextRestart-207)%8;continue;}invalid();}
   if(p!==a.length)invalid();break;
  }else invalid(); // Reject progressive, arithmetic, multiscan and other formats.
  chunks.push(a.subarray(begin,end));p=end;
 }
 if(!scan||p!==a.length)invalid();
 const out=new Uint8Array(chunks.reduce((n,b)=>n+b.length,0));let i=0;for(const b of chunks){out.set(b,i);i+=b.length;}
 return {mime:'image/jpeg',width,height,bytes:out.length,base64:encode(out)};
}

export async function cardImageHash(base64){const bytes=decode(base64);return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
