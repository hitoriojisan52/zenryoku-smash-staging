// SHA-256 (FIPS 180-4), bounded continuation state. Not a MAC; callers must
// authenticate and verify state binding before using any persisted state.
// Inputs and outputs are raw bytes; finalize never substitutes chunk hashes.
const K=Uint32Array.from([0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
const IV=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
const fail=()=>{throw Error('ENTRY_SHA256_STATE')};
const hex=b=>Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g)??[],x=>parseInt(x,16));
export const initialSha256State=()=>({v:1,n:0,h:IV.map(x=>x.toString(16).padStart(8,'0')).join(''),tail:''});
function valid(s){return s&&Object.keys(s).length===4&&s.v===1&&Number.isSafeInteger(s.n)&&s.n>=0&&s.n<=2097152&&/^[a-f0-9]{64}$/.test(s.h)&&typeof s.tail==='string'&&/^(?:[a-f0-9]{2}){0,63}$/.test(s.tail)&&s.tail.length===2*(s.n%64)}
function words(s){return Uint32Array.from(s.h.match(/.{8}/g),v=>parseInt(v,16))}
function compress(h,bytes,off,len){
 const w=new Uint32Array(64),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 for(let p=off;p<off+len;p+=64){
  for(let i=0;i<16;i++)w[i]=v.getUint32(p+i*4);
  for(let i=16;i<64;i++){const x=w[i-2],y=w[i-15],u=((x>>>17)|(x<<15))^((x>>>19)|(x<<13))^(x>>>10),v=((y>>>7)|(y<<25))^((y>>>18)|(y<<14))^(y>>>3);w[i]=(u+w[i-7]+v+w[i-16])|0;}
  let a=h[0]|0,b=h[1]|0,c=h[2]|0,d=h[3]|0,e=h[4]|0,f=h[5]|0,g=h[6]|0,x=h[7]|0;
  for(let i=0;i<64;i++){
   const u=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7)),t1=(x+u+((e&f)^(~e&g))+K[i]+w[i])|0;
   const v=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10)),t2=(v+((a&b)^(a&c)^(b&c)))|0;
   x=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;
  }
  h[0]=(h[0]+a)>>>0;h[1]=(h[1]+b)>>>0;h[2]=(h[2]+c)>>>0;h[3]=(h[3]+d)>>>0;h[4]=(h[4]+e)>>>0;h[5]=(h[5]+f)>>>0;h[6]=(h[6]+g)>>>0;h[7]=(h[7]+x)>>>0;
 }
}
const encode=h=>Array.from(h,x=>x.toString(16).padStart(8,'0')).join('');
export function advanceSha256State(s,b){
 if(!valid(s)||!(b instanceof Uint8Array)||!b.length||b.length>87381||s.n+b.length>2097152)fail();
 const h=words(s),tail=unhex(s.tail),n=s.n+b.length;
 let data=b;if(tail.length){data=new Uint8Array(tail.length+b.length);data.set(tail);data.set(b,tail.length);}
 const full=data.length-data.length%64;compress(h,data,0,full);
 return {v:1,n,h:encode(h),tail:hex(data.subarray(full))};
}
export function finishSha256State(s){
 if(!valid(s))fail();const h=words(s),tail=unhex(s.tail),b=new Uint8Array(tail.length<56?64:128);b.set(tail);b[tail.length]=128;
 const v=new DataView(b.buffer);v.setUint32(b.length-4,s.n*8);compress(h,b,0,b.length);return encode(h);
}
