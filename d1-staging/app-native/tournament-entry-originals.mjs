// Original-file validation shared by registration and the administrator archive.
const fail=code=>{throw Object.assign(Error(code),{code});};
// The actual template parser runs in the administrator browser. For storage,
// additionally bound ZIP32 directory structure; forbid known active/external
// content paths. This is not a malware scan or proof of the workbook contents.
export function submissionBytes(raw){
 if(typeof raw!=='string'||raw.length>699052||!raw.length||raw.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))fail('invalid_input');let bytes;try{const b=atob(raw);if(btoa(b)!==raw)fail('invalid_input');bytes=Uint8Array.from(b,c=>c.charCodeAt(0));}catch{fail('invalid_input')}
 if(bytes.length<22||bytes.length>524288)fail('invalid_input');const d=new DataView(bytes.buffer),u16=p=>d.getUint16(p,true),u32=p=>d.getUint32(p,true);let end=bytes.length-22;for(;end>=Math.max(0,bytes.length-65557);end--)if(u32(end)===0x06054b50&&end+22+u16(end+20)===bytes.length)break;
 if(end<Math.max(0,bytes.length-65557)||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail('invalid_input');const count=u16(end+10),start=u32(end+16);if(!count||count>500||start+u32(end+12)!==end)fail('invalid_input');let pos=start,total=0;const names=new Set(),ranges=[];
 for(let i=0;i<count;i++){if(pos+46>end||u32(pos)!==0x02014b50)fail('invalid_input');const flags=u16(pos+8),method=u16(pos+10),size=u32(pos+24),compressed=u32(pos+20),nl=u16(pos+28),next=pos+46+nl+u16(pos+30)+u16(pos+32),offset=u32(pos+42);if(next>end||flags&~0x80e||![0,8].includes(method)||u16(pos+34)||(total+=size)>33554432||offset+30>start||u32(offset)!==0x04034b50||u16(offset+6)!==flags||u16(offset+8)!==method)fail('invalid_input');const decode=x=>new TextDecoder('utf-8',{fatal:true}).decode(x);let name;try{name=decode(bytes.subarray(pos+46,pos+46+nl));if(decode(bytes.subarray(offset+30,offset+30+u16(offset+26)))!==name)fail('invalid_input')}catch{fail('invalid_input')};const last=offset+30+u16(offset+26)+u16(offset+28)+compressed;if(last>start||!name||name.startsWith('/')||name.includes('\\')||name.split('/').some(x=>x==='..'||x==='.')||names.has(name)||/vbaProject|(?:externalLinks|embeddings|activeX|customUI)\/|connections\.xml|_xmlsignatures/i.test(name))fail('invalid_input');names.add(name);ranges.push([offset,last]);pos=next;}
 ranges.sort((a,b)=>a[0]-b[0]);if(pos!==end||ranges.some((r,i)=>i&&r[0]<ranges[i-1][1])||!names.has('[Content_Types].xml')||!names.has('xl/workbook.xml')||!names.has('xl/_rels/workbook.xml.rels')||![...names].some(n=>/^xl\/worksheets\/[^/]+\.xml$/.test(n)))fail('invalid_input');return bytes;
}
// Preserve PDF bytes; never render/execute active content in the Worker or
// embed it in a page. Signature/EOF checks are not a malware scan.
export function guidanceBytes(raw){
 if(typeof raw!=='string'||raw.length>1398104||!raw.length||raw.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))fail('invalid_input');let bytes;
 try{const b=atob(raw);if(btoa(b)!==raw)fail('invalid_input');bytes=new Uint8Array(b.length);for(let i=0;i<b.length;i++)bytes[i]=b.charCodeAt(i);}catch{fail('invalid_input')}
 const dec=new TextDecoder();if(bytes.length<14||bytes.length>1048576||!/^%PDF-(?:1\.[0-7]|2\.0)(?:\r|\n)/.test(dec.decode(bytes.subarray(0,16)))||! /%%EOF[\x00\t\n\f\r ]*$/.test(dec.decode(bytes.subarray(Math.max(0,bytes.length-1024)))))fail('invalid_input');return bytes;
}
