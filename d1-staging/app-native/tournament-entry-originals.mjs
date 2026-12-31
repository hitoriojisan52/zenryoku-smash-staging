import {prepareEntryNamespaceProof,entryNamespaceExists} from './tournament-entry-namespace-proof.mjs';
import {crc32} from './tournament-entry-crc32.mjs';
// Original-file validation shared by registration and the administrator archive.
const fail=code=>{throw Object.assign(Error(code),{code});};
// Native byte codecs avoid allocating millions of boxed JS numbers. Legacy
// runtimes retain the original canonical decoder. Split text transport avoids
// converting large files into boxed byte arrays in either runtime.
const b64Alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function decodeCanonical(raw){
 try{
  // Native strict decoding already verifies alphabet, padding and pad bits.
  // Reject the five ASCII whitespace characters it otherwise permits.
  if(typeof Uint8Array.fromBase64==='function'){
   if(!raw.length||raw.length%4||/[\t\n\f\r ]/.test(raw))fail('invalid_input');
   return Uint8Array.fromBase64(raw,{lastChunkHandling:'strict'});
  }
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))fail('invalid_input');
  // Canonical pad bits, equivalent to re-encoding and comparing every byte.
  // Avoid a second full-size encoded string allocation in the Worker.
  const n=raw.length;if(raw.endsWith('==')&&(b64Alphabet.indexOf(raw[n-3])&15)||raw.endsWith('=')&&!raw.endsWith('==')&&(b64Alphabet.indexOf(raw[n-2])&3))fail('invalid_input');
  const b=atob(raw),bytes=new Uint8Array(b.length);for(let i=0;i<b.length;i++)bytes[i]=b.charCodeAt(i);return bytes;
 }catch{fail('invalid_input')}
}
// The actual template parser runs in the administrator browser. For storage,
// additionally bound ZIP32 directory structure; forbid known active/external
// content paths. This is not a malware scan or proof of the workbook contents.
function archiveBytes(raw){
 if(typeof raw!=='string'||raw.length>1398104||!raw.length||raw.length%4)fail('invalid_input');let bytes=decodeCanonical(raw);
 if(bytes.length<22||bytes.length>1048576)fail('invalid_input');return bytes;
}
function zipPackage(bytes,strict=false){
 const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u16=p=>d.getUint16(p,true),u32=p=>d.getUint32(p,true);let end=bytes.length-22;for(;end>=Math.max(0,bytes.length-65557);end--)if(u32(end)===0x06054b50&&end+22+u16(end+20)===bytes.length)break;
 if(end<Math.max(0,bytes.length-65557)||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail('invalid_input');const count=u16(end+10),start=u32(end+16);if(!count||count>500||start+u32(end+12)!==end)fail('invalid_input');let pos=start,total=0;const names=new Set(),ranges=[],entries=new Map();
 for(let i=0;i<count;i++){if(pos+46>end||u32(pos)!==0x02014b50)fail('invalid_input');const flags=u16(pos+8),method=u16(pos+10),size=u32(pos+24),compressed=u32(pos+20),nl=u16(pos+28),next=pos+46+nl+u16(pos+30)+u16(pos+32),offset=u32(pos+42);if(next>end||flags&~0x80e||![0,8].includes(method)||u16(pos+34)||(total+=size)>33554432||offset+30>start||u32(offset)!==0x04034b50||u16(offset+6)!==flags||u16(offset+8)!==method)fail('invalid_input');const decode=x=>new TextDecoder('utf-8',{fatal:true}).decode(x);let name;try{name=decode(bytes.subarray(pos+46,pos+46+nl));if(decode(bytes.subarray(offset+30,offset+30+u16(offset+26)))!==name)fail('invalid_input')}catch{fail('invalid_input')};const last=offset+30+u16(offset+26)+u16(offset+28)+compressed;if(last>start||!name||name.startsWith('/')||name.includes('\\')||name.split('/').some(x=>x==='..'||x==='.')||names.has(name)||/vbaProject|(?:externalLinks|embeddings|activeX|customUI)\/|connections\.xml|_xmlsignatures/i.test(name))fail('invalid_input');if(strict&&(flags!==0||method!==0||size!==compressed||u16(offset+28)||u16(pos+30)||u16(pos+32)||u32(offset+14)!==u32(pos+16)||u32(offset+18)!==compressed||u32(offset+22)!==size))fail('invalid_input');names.add(name);entries.set(name,{method,size,checksum:u32(pos+16),data:bytes.subarray(last-compressed,last)});ranges.push([offset,last]);pos=next;}
 ranges.sort((a,b)=>a[0]-b[0]);if(pos!==end||ranges.some((r,i)=>i&&r[0]<ranges[i-1][1]))fail('invalid_input');if(strict&&(u16(end+20)||ranges[0][0]!==0||ranges.at(-1)[1]!==start||ranges.some((r,i)=>i&&r[0]!==ranges[i-1][1])))fail('invalid_input');return {bytes,entries,total};
}
function workbookPackage(bytes){const z=zipPackage(bytes),n=z.entries;if(!n.has('[Content_Types].xml')||!n.has('xl/workbook.xml')||!n.has('xl/_rels/workbook.xml.rels')||![...n.keys()].some(k=>/^xl\/worksheets\/[^/]+\.xml$/.test(k)))fail('invalid_input');return z;}
function submissionPackage(raw){return workbookPackage(archiveBytes(raw));
}
export function validateEntrySubmissionBytes(bytes){if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>1048576)fail('invalid_input');return workbookPackage(bytes).bytes;}
export function submissionBytes(raw){return submissionPackage(raw).bytes;}
// A split is a single immutable ZIP of 2–20 ordinary XLSX copies. Never
// accept it as an original. Enforce contiguous filenames, exact CRC and
// global expansion bounds; no recursive archives or decompression here.
export function validateEntryPreparedSubmissionBytes(bytes,splitCount=null){
 if(splitCount===null)return validateEntrySubmissionBytes(bytes);
 if(!(bytes instanceof Uint8Array)||bytes.length<22||bytes.length>1048576||!Number.isSafeInteger(splitCount)||splitCount<2||splitCount>20)fail('invalid_input');
 const z=zipPackage(bytes,true);if(z.entries.size!==splitCount)fail('invalid_input');let total=0;
 for(let i=1;i<=splitCount;i++){const part=z.entries.get('entry-'+i+'.xlsx');if(!part||part.size<22||crc32(part.data)!==part.checksum)fail('invalid_input');const w=workbookPackage(part.data);if((total+=w.total)>33554432)fail('invalid_input');}
 return z.bytes;
}
export function preparedSubmissionBytes(raw,splitCount=null){return validateEntryPreparedSubmissionBytes(archiveBytes(raw),splitCount);}

// Preserve PDF bytes; never render/execute active content in the Worker or
// embed it in a page. Signature/EOF checks are not a malware scan.
export function validateEntryGuidanceEdges(size,head,tail){
 const dec=new TextDecoder();if(!Number.isSafeInteger(size)||size<14||size>2097152||!(head instanceof Uint8Array)||head.length!==Math.min(size,16)||!(tail instanceof Uint8Array)||tail.length!==Math.min(size,1024)||!/^%PDF-(?:1\.[0-7]|2\.0)(?:\r|\n)/.test(dec.decode(head))||! /%%EOF[\x00\t\n\f\r ]*$/.test(dec.decode(tail)))fail('invalid_input');return true;
}
export function validateEntryGuidanceBytes(bytes){if(!(bytes instanceof Uint8Array))fail('invalid_input');validateEntryGuidanceEdges(bytes.length,bytes.subarray(0,16),bytes.subarray(Math.max(0,bytes.length-1024)));return bytes;}
export function guidanceBytes(raw){
 if(typeof raw!=='string'||raw.length>2796204||!raw.length||raw.length%4)fail('invalid_input');return validateEntryGuidanceBytes(decodeCanonical(raw));
}

// Worker-side independent, bounded OOXML anchor validation. No DOM, network,
// evaluation, or package dependency. Unsupported syntax is rejected rather
// than treating an unrecognized cell as writable.
const spreadsheetNs='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relationshipNs='http://schemas.openxmlformats.org/package/2006/relationships';
const officeRel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const layoutFail=()=>{throw Object.assign(Error('invalid_input'),{code:'invalid_input',detail:'ENTRY_REGISTRATION_LAYOUT'});};
async function readXml(entries,name,budget){
 const entry=entries.get(name);if(!entry||entry.size>2*1024*1024||(budget.left-=entry.size)<0)layoutFail();let data=entry.data;
 if(entry.method===8){const r=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();let off=0;data=new Uint8Array(entry.size);try{for(;;){const part=await r.read();if(part.done)break;if(off+part.value.length>data.length){await r.cancel();layoutFail();}data.set(part.value,off);off+=part.value.length;}if(off!==data.length)layoutFail();}finally{r.releaseLock();}}
 if(data.length!==entry.size||crc32(data)!==entry.checksum)layoutFail();return new TextDecoder('utf-8',{fatal:true}).decode(data);
}
function xmlDecode(s){return s.replace(/&([^;]+);|&/g,(m,k)=>{const named={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"};if(Object.hasOwn(named,k))return named[k];if(!/^#(?:\d+|x[\da-fA-F]+)$/.test(k??''))layoutFail();const v=k[1]==='x'?parseInt(k.slice(2),16):Number(k.slice(1));if(!v||v>0x10ffff||v>=0xd800&&v<=0xdfff)layoutFail();return String.fromCodePoint(v);});}
function scanXml(xml,root,ns,visit){
 // Restrict core to ordinary OOXML default-namespace serialization; alternate
 // namespace prefixes or markup compatibility in cell structures fail closed.
 const src=xml.replace(/^\uFEFF?\s*<\?xml\s+[^?]*\?>/,'').replace(/^\uFEFF/,'');
 const token=/<\!--[\s\S]*?-->|<\/?[A-Za-z_][\w.:-]*(?:\s+(?:[^<>"']|"[^"]*"|'[^']*')*?)?\s*\/?>|[^<]+/gy;
 const stack=[],relationshipScope=[];let pos=0,seen=false,count=0;while(pos<src.length){token.lastIndex=pos;const hit=token.exec(src);if(!hit||++count>180000)layoutFail();pos=token.lastIndex;const t=hit[0];if(t.startsWith('<!--'))continue;if(!t.startsWith('<')){if(!stack.length&&t.trim())layoutFail();if(stack.length)visit('text',stack.at(-1),null,stack,xmlDecode(t));continue;}
  if(t.startsWith('</')){const name=t.slice(2,-1).trim();if(stack.at(-1)!==name)layoutFail();visit('end',name,null,stack);stack.pop();relationshipScope.pop();continue;}
  const open=/^<([A-Za-z_][\w.:-]*)/.exec(t),name=open[1],single=/\/\s*>$/.test(t),attrs=Object.create(null),rest=t.slice(open[0].length,single?t.lastIndexOf('/'):-1),attr=/\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/gy;let p=0;
  while(rest.slice(p).trim()){attr.lastIndex=p;const a=attr.exec(rest);if(!a||Object.hasOwn(attrs,a[1]))layoutFail();attrs[a[1]]=xmlDecode(a[2]??a[3]);p=attr.lastIndex;}
  if(!stack.length){if(seen||name!==root||attrs.xmlns!==ns)layoutFail();seen=true;}else if(Object.hasOwn(attrs,'xmlns')&&attrs.xmlns!==ns)layoutFail();
  if(Object.hasOwn(attrs,'xmlns:r')&&attrs['xmlns:r']!==officeRel)layoutFail();const bound=attrs['xmlns:r']===officeRel||relationshipScope.at(-1)===true;if(!bound&&Object.keys(attrs).some(k=>k.startsWith('r:')))layoutFail();
  if(stack.length>=64)layoutFail();stack.push(name);relationshipScope.push(bound);visit('start',name,attrs,stack);if(single){visit('end',name,null,stack);stack.pop();relationshipScope.pop();}
 }if(!seen||stack.length)layoutFail();
}
const coordinate=s=>{const m=/^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(s??'');if(!m)layoutFail();let col=0;for(const c of m[1])col=col*26+c.charCodeAt(0)-64;const row=Number(m[2]);if(col>16384||row>1048576)layoutFail();return {col,row,letters:m[1]};};
const roleLabel=text=>{const s=String(text).normalize('NFKC').replace(/\s+/g,'').toUpperCase();return /^(T|K|A)$/.test(s)?s:({'T(TOP)':'T','K(KEEP)':'K','A(ANCHOR)':'A'}[s]??null);};
async function readRoleStrings(entries,budget){
 const roles=new Map();if(!entries.has('xl/sharedStrings.xml'))return roles;
 let index=-1,value=null;scanXml(await readXml(entries,'xl/sharedStrings.xml',budget),'sst',spreadsheetNs,(event,tag,a,stack,text)=>{
  if(event==='start'&&tag==='si'){if(stack.length!==2||value!==null)layoutFail();index++;value='';}
  if(event==='text'&&value!==null&&tag==='t'&&!stack.includes('rPh'))value+=text;
  if(event==='end'&&tag==='si'){const role=roleLabel(value);if(role)roles.set(index,role);value=null;}
 });return roles;
}
export async function validateRegistrationWorkbook(raw,layout){return validateRegistrationWorkbookBytes(archiveBytes(raw),layout);}
export async function validateRegistrationWorkbookBytes(bytes,layout){
 try{
  const {entries}=workbookPackage(bytes),budget={left:4*1024*1024},sheets=new Map(),rels=new Map(),targets=new Map();
  for(const m of [...layout.rows,...layout.common]){if(!targets.has(m.sheet))targets.set(m.sheet,new Map());const cells=targets.get(m.sheet),a=coordinate(m.cell);for(let i=0;i<(m.capacity??1);i++){const ref=a.letters+(a.row+i*(m.step??1));if(cells.has(ref))layoutFail();cells.set(ref,{...coordinate(ref),mapping:m});}}
  scanXml(await readXml(entries,'xl/workbook.xml',budget),'workbook',spreadsheetNs,(event,name,a,stack)=>{if(event==='start'&&name==='sheet'){if(stack.join('/')!=='workbook/sheets/sheet'||!a.name||!a['r:id']||sheets.has(a.name)||sheets.size>=100)layoutFail();sheets.set(a.name,{id:a['r:id'],visible:!a.state||a.state==='visible'});}});
  scanXml(await readXml(entries,'xl/_rels/workbook.xml.rels',budget),'Relationships',relationshipNs,(event,name,a,stack)=>{if(event==='start'&&name==='Relationship'){if(stack.length!==2||!a.Id||rels.has(a.Id))layoutFail();rels.set(a.Id,a);}});
  const sharedRoles=await readRoleStrings(entries,budget),paths=new Set();for(const [name,targetsInSheet] of targets){const sheet=sheets.get(name),rel=rels.get(sheet?.id);if(!sheet?.visible||rel?.Type!==officeRel+'/worksheet'||rel.TargetMode&&rel.TargetMode!=='Internal')layoutFail();const path=rel.Target?.startsWith('/')?rel.Target.slice(1):'xl/'+rel.Target;if(!/^xl\/worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(path)||paths.has(path))layoutFail();paths.add(path);
   const seen=new Set(),blank=new Set(),markers=new Map(),roleColumns=new Map();let current=null,empty=false,type='',cellText='',formula=false;
   scanXml(await readXml(entries,path,budget),'worksheet',spreadsheetNs,(event,tag,a,stack,value)=>{
    const local=tag.split(':').at(-1);if(tag!==local&&['c','row','sheetData','mergeCell','sheetProtection','v','f','is'].includes(local))layoutFail();
    if(event==='start'&&tag==='sheetProtection')layoutFail();
    if(event==='start'&&tag==='mergeCell'){const range=a.ref?.split(':');if(range?.length!==2)layoutFail();const [lo,hi]=range.map(coordinate);if(lo.col>hi.col||lo.row>hi.row)layoutFail();for(const c of targetsInSheet.values())if(c.col>=lo.col&&c.col<=hi.col&&c.row>=lo.row&&c.row<=hi.row){if(c.col!==lo.col||c.row!==lo.row)layoutFail();if(layout.version===2){const b=layout.blocks.find(x=>x.id===c.mapping.blockId);if(b){const first=coordinate(b.first),last=coordinate(b.last),end=first.row+(Math.floor((c.row-first.row)/b.step)+1)*b.step-1;if(hi.col>last.col||hi.row>end)layoutFail();}else if(layout.blocks.some(x=>x.sheet===name&&(()=>{const first=coordinate(x.first),last=coordinate(x.last);return lo.col<=last.col&&hi.col>=first.col&&lo.row<=last.row&&hi.row>=first.row;})()))layoutFail();}}}
    if(event==='start'&&tag==='c'){if(stack.join('/')!=='worksheet/sheetData/row/c'||current!==null||!a.r||seen.has(a.r))layoutFail();coordinate(a.r);seen.add(a.r);current=a.r;type=a.t??'';cellText='';formula=false;empty=!a.t||a.t==='n'||a.t==='s'||a.t==='inlineStr'||a.t==='str';}
    else if(current!==null&&event==='start'){if(tag!=='v')empty=false;if(tag==='f')formula=true;}
    if(current!==null&&event==='text'&&value!==''){empty=false;if(tag==='v'||type==='inlineStr'&&tag==='t'&&!stack.includes('rPh'))cellText+=value;}
    if(event==='end'&&tag==='c'){
     if(empty)blank.add(current);
     if(!formula){const role=type==='s'&&/^\d+$/.test(cellText)?sharedRoles.get(Number(cellText)):roleLabel(cellText);if(role){const a=coordinate(current);if(!markers.has(a.row))markers.set(a.row,[]);markers.get(a.row).push({role,col:a.col});if(!roleColumns.has(a.col))roleColumns.set(a.col,new Set());roleColumns.get(a.col).add(role);}}
     current=null;
    }
   });
   for(const [ref,c] of targetsInSheet){
    if(!blank.has(ref))layoutFail();const m=c.mapping;if(!m.categoryId)continue;
    const [scope,slot]=m.source.split('|'),tka=layout.categories.find(x=>x.id===m.categoryId)?.fields.some(f=>f.id==='entry-tka-role'),rowRoles=markers.get(c.row)??[];
    if(scope==='role'||scope==='role-field'){if(rowRoles.length!==1||rowRoles[0].col>=c.col||rowRoles[0].role!==slot)layoutFail();}
    else if(tka&&['player','field'].includes(scope)&&rowRoles.some(r=>r.col<c.col&&roleColumns.get(r.col)?.size===3))layoutFail();
   }
  }
 }catch{layoutFail();}
}

// T01 compatibility reader: absent schema is legacy, partial/altered schema
// fails closed. Only the separately approved atomic migration enables writes.
const capacityTables={
 app_entry_originals:'app_entry_capacity_originals',
 app_entry_guidance_originals:'app_entry_capacity_guidance',
 app_entry_submission_copies:'app_entry_capacity_copies',
 app_entry_copy_originals:'app_entry_capacity_links',
 app_entry_submission_marks:'app_entry_capacity_marks'
};
const digestHex=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
// Both namespace reads are fixed, read-only and in the same D1 batch.
export async function capacityDb(db){return (await capacityDbRead(db,false)).db;}
export async function capacityDbAndUploadSchema(db){return capacityDbRead(db,true);}
export async function capacityDbAndUploadBegin(db,sub,uploadId,at){
 // Server-derived active/setup role, exact schema and bounded manifest/expiry
 // in one read transaction. All mutations still use the original fences.
 const actor="SELECT member_id FROM members WHERE active=1 AND is_admin=1 AND line_user_id=? AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
 const q=(sql,...v)=>db.prepare(sql).bind(...v);
 const reads=[q(actor,sub),
  q("SELECT * FROM app_entry_upload_sets WHERE upload_id=? AND actor_member_id=("+actor+")",uploadId,sub),
  q("SELECT f.*,v.content_hash AS sealed_hash FROM app_entry_upload_files f LEFT JOIN app_entry_upload_seals v USING(upload_id,file_no) JOIN app_entry_upload_sets s USING(upload_id) WHERE f.upload_id=? AND s.actor_member_id=("+actor+") ORDER BY file_no",uploadId,sub),
  q("SELECT upload_id FROM app_entry_upload_sets WHERE state='open' AND expires_at<=? AND EXISTS("+actor+") ORDER BY expires_at LIMIT 4",at,sub)];
 try{return await capacityDbRead(db,true,reads);}catch(e){if(['result_unknown','forbidden','unauthorized','conflict','unavailable'].includes(e?.code))throw e;fail('unavailable');}
}
// Combine the existing ready/actor query and namespace proof for PDF read
// only. No caching, same legacy/partial-schema decision and later schema fence.
export async function capacityDbAndGuidanceActor(db,sub,admin){
 if(typeof sub!=='string'||!/^U[a-f0-9]{32}$/i.test(sub)||typeof admin!=='boolean')fail('forbidden');
 const q=db.prepare("SELECT member_id,is_admin FROM members WHERE line_user_id=? AND active=1 AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)"+(admin?" AND is_admin=1":"")).bind(sub);
 const r=await capacityDbRead(db,false,[q],false),rows=r.beginRows?.[0];
 if(!Array.isArray(rows)||rows.length!==1||![0,1].includes(rows[0].is_admin)||admin&&rows[0].is_admin!==1)fail('forbidden');
 return {db:r.db,actor:rows[0]};
}
async function capacityDbRead(db,withUpload,reads=[],strict=reads.length>0){
 if(Object.hasOwn(db,'entryCapacity')){
  if(!withUpload){if(!reads.length)return {db};const r=await db.batch(reads);if(r?.length!==reads.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('unavailable');return {db,beginRows:r.map(x=>x.results)};}
  const checks=strict?[prepareEntryNamespaceProof(db,'capacity',true),prepareEntryNamespaceProof(db,'upload',true)]:[prepareEntryNamespaceProof(db,'upload')];
  const r=await db.batch([...checks,...reads]);
  if(r?.length!==checks.length+reads.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('unavailable');
  if(strict&&!entryNamespaceExists(r[0].results,'capacity',fail))fail('unavailable');
  return {db,uploadRows:r[checks.length-1].results,beginRows:r.slice(checks.length).map(x=>x.results)};
 }
 const r=await db.batch([prepareEntryNamespaceProof(db,'capacity',strict),...(withUpload?[prepareEntryNamespaceProof(db,'upload',strict)]:[]),...reads]);
 if(r?.length!==(withUpload?2:1)+reads.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('unavailable');
 const on=entryNamespaceExists(r[0].results,'capacity',fail);
 const wrapped={entryCapacity:on,prepare(sql){
   // Rewrite only internal, static read/guard FROM/JOIN table references.
   // Writes are explicit; never rewrite INSERT/UPDATE target identifiers.
   if(on&&/^\s*(?:SELECT|WITH)\b/i.test(sql))sql=sql.replace(/\b(FROM|JOIN)\s+(app_entry_(?:guidance_originals|originals|submission_copies|copy_originals|submission_marks))\b/gi,(_,cl,t)=>cl+' '+capacityTables[t]);
   return db.prepare(sql);
  },async batch(ss){
   // A request that straddles the approved schema cutover must restart by
   // ordinary user navigation, never commit a stale legacy decision.
   const fence=db.prepare("SELECT CASE WHEN (SELECT COUNT(*) FROM sqlite_master WHERE name GLOB 'app_entry_capacity_*')=? THEN 1 ELSE json_extract('ENTRY_CAPACITY_SCHEMA_CHANGED','$.ok') END AS capacity_guard").bind(on?28:0);
   const r=await db.batch([fence,...ss]);if(r?.length!==ss.length+1||r[0]?.success!==true||r[0].results?.[0]?.capacity_guard!==1)fail('unavailable');return r.slice(1);
  }};
 return {db:wrapped,...(withUpload?{uploadRows:r[1].results}:{}),...(reads.length||withUpload?{beginRows:r.slice(withUpload?2:1).map(x=>x.results)}:{})};
}
export const entryCapacityTotal=3145728;
// Friendly preflight; the immutable SQL budget trigger is authoritative in the
// write batch, including competing writers and multi-file operations.
export const capacityStorageBudget=262144000;
export const capacityStorageQuery=db=>db.prepare("SELECT COALESCE(SUM(size_bytes),0) AS total FROM (SELECT size_bytes FROM app_entry_originals UNION ALL SELECT size_bytes FROM app_entry_guidance_originals UNION ALL SELECT size_bytes FROM app_entry_submission_copies)").bind();
export function checkCapacityStorage(rows,addition){
 const total=rows?.[0]?.total;
 if(!Number.isSafeInteger(total)||total<0||!Number.isSafeInteger(addition)||addition<0)fail('unavailable');
 if(total+addition>capacityStorageBudget)throw Object.assign(Error('conflict'),{code:'conflict',detail:'ENTRY_DOCUMENT_STORAGE_LIMIT'});
}
export function assertCapacityBytes(db,kind,n){
 const limit=kind==='guidance'?1048576:524288;
 if(!db.entryCapacity&&n>limit)fail('invalid_input');
}
export function capacityInserts(db,{kind,tournamentId,version,operationId,contentHash,raw,bytes,associationYear=null,snapshotHash=null,applicationCount=null}){
 const q=(sql,...v)=>db.prepare(sql).bind(...v),n=bytes.length;
 assertCapacityBytes(db,kind,n);
 if(!db.entryCapacity){
  if(kind==='copy')return [q('INSERT INTO app_entry_submission_copies VALUES(?,?,?,?,?,?,?,?,?)',tournamentId,version,operationId,associationYear,snapshotHash,contentHash,raw,n,applicationCount)];
  return [q('INSERT INTO '+(kind==='guidance'?'app_entry_guidance_originals':'app_entry_originals')+' VALUES(?,?,?,?,?,?)',tournamentId,version,operationId,contentHash,raw,n)];
 }
 const count=Math.ceil(n/262143),ss=[q('INSERT INTO app_entry_capacity_versions VALUES(?,?,?,?,?,?,?,?,?,?)',kind,tournamentId,version,operationId,contentHash,n,count,associationYear,snapshotHash,applicationCount)];
 for(let i=0;i<count;i++){const p=raw.slice(i*349524,(i+1)*349524);ss.push(q('INSERT INTO app_entry_capacity_parts VALUES(?,?,?)',operationId,i,p));}
 ss.push(q("SELECT CASE WHEN COUNT(*)=? AND SUM(length(data))=? THEN 1 ELSE json_extract('ENTRY_CAPACITY_INCOMPLETE','$.ok') END AS complete FROM app_entry_capacity_parts WHERE operation_id=?",count,raw.length,operationId));
 return ss;
}
export const capacityLinkTable=db=>db.entryCapacity?'app_entry_capacity_copy_links':'app_entry_copy_originals';
export const capacityMarkTable=db=>db.entryCapacity?'app_entry_capacity_mark_rows':'app_entry_submission_marks';
// File reads select only one version. Joining on the operation key does not
// serialize the complete archive or any unrelated binary data.
export const capacityFileColumns=db=>db.entryCapacity?',c.part_count AS partCount,p.part_no AS partNo,p.data AS partData':'';
export const capacityFileJoin=db=>db.entryCapacity?' LEFT JOIN app_entry_capacity_parts p ON c.operation_id=p.operation_id':'';
export const capacityFileOrder=db=>db.entryCapacity?' ORDER BY p.part_no':'';

export async function capacityFile(rows,kind,entryPdfBinary=false){
 if(!rows.length)fail('not_found');const v=rows[0],count=v.partCount??0;
 let raw=v.fileBase64;
 if(count===0){if(rows.length!==1||typeof raw!=='string'||v.partNo!=null||v.partData!=null)fail('unavailable');}
 else{
  const max=kind==='guidance'?2097152:1048576;
  if(raw!==null||!Number.isSafeInteger(v.sizeBytes)||v.sizeBytes<1||v.sizeBytes>max||count!==Math.ceil(v.sizeBytes/262143)||rows.length!==count)fail('unavailable');
  const parts=[];
  for(const [i,r] of rows.entries()){
   const p=r.partData,expected=Math.ceil(Math.min(262143,v.sizeBytes-i*262143)/3)*4;
   if(typeof p!=='string'||p.length!==expected||i<count-1&&p.includes('=')||r.partNo!==i||r.partCount!==count||r.sizeBytes!==v.sizeBytes||r.contentHash!==v.contentHash||r.fileBase64!==null||r.splitCount!==v.splitCount)fail('unavailable');
   parts.push(p);
  }
  raw=parts.join('');
 }
 let bytes;try{bytes=(kind==='guidance'?guidanceBytes:kind==='copy'?x=>preparedSubmissionBytes(x,v.splitCount??null):submissionBytes)(raw);}catch{fail('unavailable');}
 if(bytes.length!==v.sizeBytes||await digestHex(bytes)!==v.contentHash)fail('unavailable');
 return {...(entryPdfBinary===true&&kind==='guidance'?{fileBytes:bytes}:{fileBase64:raw}),contentHash:v.contentHash,sizeBytes:v.sizeBytes,...(v.splitCount!=null?{splitCount:v.splitCount}:{})};
}
