// CRC32 ISO-HDLC (same polynomial and initialization as existing ZIP parser).
// Non-cryptographic ZIP check only; does not replace any SHA256/HMAC.
let tables;
function crcTables(){
 if(tables)return tables;
 tables=Array.from({length:8},()=>new Uint32Array(256));
 for(let i=0;i<256;i++){let v=i;for(let j=0;j<8;j++)v=v&1?0xedb88320^(v>>>1):v>>>1;tables[0][i]=v>>>0;}
 for(let n=1;n<8;n++)for(let i=0;i<256;i++){const v=tables[n-1][i];tables[n][i]=((v>>>8)^tables[0][v&255])>>>0;}
 return tables;
}
export function crc32(bytes){
 if(!(bytes instanceof Uint8Array))throw TypeError('bytes');
 const [t0,t1,t2,t3,t4,t5,t6,t7]=crcTables(),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let c=0xffffffff,i=0;
 for(;i+8<=bytes.length;i+=8){const x=(c^view.getUint32(i,true))>>>0;c=(t7[x&255]^t6[(x>>>8)&255]^t5[(x>>>16)&255]^t4[x>>>24]^t3[bytes[i+4]]^t2[bytes[i+5]]^t1[bytes[i+6]]^t0[bytes[i+7]])>>>0;}
 for(;i<bytes.length;i++)c=(c>>>8)^t0[(c^bytes[i])&255];return (c^0xffffffff)>>>0;
}
