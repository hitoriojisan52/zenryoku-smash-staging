// Shared layout metadata and administrator-confirmed prepared XLSX copies.
// No public object URL, arbitrary filename, external upload or submission.
import {readEntryExport} from './tournament-entry-export.mjs';
const fail=(code,detail)=>{throw Object.assign(Error(code),{code,detail})};
const q=(db,s,...v)=>db.prepare(s).bind(...v),enc=new TextEncoder();
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x),hashOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ver=x=>Number.isSafeInteger(x)&&x>=0;
const shape=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const text=(x,n)=>typeof x==='string'&&x.length>0&&x.length<=n&&!/[\u0000-\u001f]/.test(x);
const guard=(db,expr,...v)=>q(db,`SELECT CASE WHEN ${expr} THEN 1 ELSE json_extract('ENTRY_DOCUMENT_GUARD','$.ok') END AS authorized`,...v);
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
async function admin(db,sub){if(!/^U[a-f0-9]{32}$/i.test(sub??''))fail('forbidden');const a=await q(db,`SELECT member_id FROM members WHERE active=1 AND is_admin=1 AND line_user_id=? AND ${ready}`,sub).first();if(!a)fail('forbidden');return a.member_id;}
const auth=(db,sub,a)=>guard(db,ready+' AND EXISTS(SELECT 1 FROM members WHERE active=1 AND is_admin=1 AND line_user_id=? AND member_id=?)',sub,a);
async function batch(db,statements){const r=await db.batch(statements);if(!Array.isArray(r)||r.length!==statements.length||r.some(x=>x?.success!==true||!Array.isArray(x.results))||r[0].results[0]?.authorized!==1)fail('unavailable');return r.map(x=>x.results);}
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async b=>hex(await crypto.subtle.digest('SHA-256',b));
export const entrySnapshotHash=async s=>digest(enc.encode(JSON.stringify({...s,generatedAt:null})));
async function requestHash(key,b){if(typeof key!=='string'||key.length<32)fail('unavailable');const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,enc.encode(JSON.stringify(b))));}
function layoutSettings(settings){
 if(!shape(settings,['version','identity','mappings'])||settings.version!==1||!text(settings.identity,50000)||!Array.isArray(settings.mappings)||settings.mappings.length<1||settings.mappings.length>300)fail('invalid_input');
 let entries;try{entries=JSON.parse(settings.identity)}catch{fail('invalid_input')}
 if(!Array.isArray(entries)||!entries.length||entries.length>500||entries.some(e=>!Array.isArray(e)||e.length!==3||!text(e[0],300)||!ver(e[1])||e[1]>33554432||!ver(e[2])||e[2]>4294967295)||new Set(entries.map(e=>e[0])).size!==entries.length)fail('invalid_input');
 for(const m of settings.mappings){const manual=m?.source==='manual';if(!shape(m,manual?['sheet','cell','source']:['sheet','cell','category','sourceLabel','step','capacity','required'])||!text(m.sheet,100)||!/^([A-Z]{1,3})([1-9]\d{0,6})$/.test(m.cell)||!manual&&(!text(m.category,200)||!text(m.sourceLabel,300)||!ver(m.step)||m.step<1||m.step>200||!ver(m.capacity)||m.capacity<1||m.capacity>1000||typeof m.required!=='boolean'))fail('invalid_input');}
 const raw=JSON.stringify(settings);if(enc.encode(raw).length>64000)fail('invalid_input');return raw;
}
// The actual template parser runs in the administrator browser. For storage,
// additionally bound ZIP32 directory structure; forbid known active/external
// content paths. This is not a malware scan or proof of the workbook contents.
function submissionBytes(raw){
 if(typeof raw!=='string'||raw.length>699052||!raw.length||raw.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(raw))fail('invalid_input');let bytes;try{const b=atob(raw);if(btoa(b)!==raw)fail('invalid_input');bytes=Uint8Array.from(b,c=>c.charCodeAt(0));}catch{fail('invalid_input')}
 if(bytes.length<22||bytes.length>524288)fail('invalid_input');const d=new DataView(bytes.buffer),u16=p=>d.getUint16(p,true),u32=p=>d.getUint32(p,true);let end=bytes.length-22;for(;end>=Math.max(0,bytes.length-65557);end--)if(u32(end)===0x06054b50&&end+22+u16(end+20)===bytes.length)break;
 if(end<Math.max(0,bytes.length-65557)||u16(end+4)||u16(end+6)||u16(end+8)!==u16(end+10))fail('invalid_input');const count=u16(end+10),start=u32(end+16);if(!count||count>500||start+u32(end+12)!==end)fail('invalid_input');let pos=start,total=0;const names=new Set(),ranges=[];
 for(let i=0;i<count;i++){if(pos+46>end||u32(pos)!==0x02014b50)fail('invalid_input');const flags=u16(pos+8),method=u16(pos+10),size=u32(pos+24),compressed=u32(pos+20),nl=u16(pos+28),next=pos+46+nl+u16(pos+30)+u16(pos+32),offset=u32(pos+42);if(next>end||flags&~0x80e||![0,8].includes(method)||u16(pos+34)||(total+=size)>33554432||offset+30>start||u32(offset)!==0x04034b50||u16(offset+6)!==flags||u16(offset+8)!==method)fail('invalid_input');const decode=x=>new TextDecoder('utf-8',{fatal:true}).decode(x);let name;try{name=decode(bytes.subarray(pos+46,pos+46+nl));if(decode(bytes.subarray(offset+30,offset+30+u16(offset+26)))!==name)fail('invalid_input')}catch{fail('invalid_input')};const last=offset+30+u16(offset+26)+u16(offset+28)+compressed;if(last>start||!name||name.startsWith('/')||name.includes('\\')||name.split('/').some(x=>x==='..'||x==='.')||names.has(name)||/vbaProject|(?:externalLinks|embeddings|activeX|customUI)\/|connections\.xml|_xmlsignatures/i.test(name))fail('invalid_input');names.add(name);ranges.push([offset,last]);pos=next;}
 ranges.sort((a,b)=>a[0]-b[0]);if(pos!==end||ranges.some((r,i)=>i&&r[0]<ranges[i-1][1])||!names.has('[Content_Types].xml')||!names.has('xl/workbook.xml')||!names.has('xl/_rels/workbook.xml.rels')||![...names].some(n=>/^xl\/worksheets\/[^/]+\.xml$/.test(n)))fail('invalid_input');return bytes;
}
const prior=(rows,actor,h)=>{if(!rows.length)return null;if(rows[0].actor_member_id!==actor||rows[0].request_hash!==h)fail('conflict');return JSON.parse(rows[0].response_json);};
const receipt=(db,op)=>q(db,'SELECT actor_member_id,request_hash,response_json FROM app_entry_document_operations WHERE operation_id=?',op);
export async function readEntryDocument({db,verifiedLineSubject:sub,body:b,now=new Date()}){
 const actor=await admin(db,sub);let query;
 if(shape(b,['mode','templateHash'])&&b.mode==='layout'&&hashOk(b.templateHash)){
  query=q(db,'SELECT version,settings_json FROM app_entry_shared_layouts WHERE template_hash=? ORDER BY version DESC LIMIT 1',b.templateHash);const [,rows]=await batch(db,[auth(db,sub,actor),query]);return rows.length?{version:rows[0].version,settings:JSON.parse(rows[0].settings_json)}:{version:0,settings:null};
 }
 if(shape(b,['mode','tournamentId'])&&b.mode==='list'&&id(b.tournamentId)){
  const [,rows,originals]=await batch(db,[auth(db,sub,actor),q(db,`SELECT c.version,c.association_year AS associationYear,c.content_hash AS contentHash,c.size_bytes AS sizeBytes,c.application_count AS applicationCount,c.snapshot_hash AS snapshotHash,o.at_raw AS createdAt,l.original_version AS originalVersion,m.at_raw AS submittedAt FROM app_entry_submission_copies c JOIN app_entry_document_operations o ON o.operation_id=c.operation_id LEFT JOIN app_entry_copy_originals l ON l.tournament_id=c.tournament_id AND l.copy_version=c.version LEFT JOIN app_entry_submission_marks sm ON sm.tournament_id=c.tournament_id AND sm.copy_version=c.version LEFT JOIN app_entry_document_operations m ON m.operation_id=sm.operation_id WHERE c.tournament_id=? ORDER BY c.version DESC LIMIT 20`,b.tournamentId),q(db,'SELECT COALESCE(MAX(version),0) AS version FROM app_entry_originals WHERE tournament_id=?',b.tournamentId)]);
  // Only compare the latest prepared and latest marked copy. Never return the
  // live export snapshot (including personal details) in a list response.
  const latest=rows[0],submitted=rows.find(r=>r.submittedAt),hashes=new Map();
  for(const row of [latest,submitted].filter(Boolean))if(!hashes.has(row.associationYear)){
   try{const s=await readEntryExport({db,verifiedLineSubject:sub,body:{tournamentId:b.tournamentId,associationYear:row.associationYear},now});hashes.set(row.associationYear,s.warnings.length?null:await entrySnapshotHash(s));}catch{hashes.set(row.associationYear,null);}
  }
  const originalVersion=originals[0].version;
  return {copies:rows.map(({snapshotHash,...r})=>({...r,comparison:r.version!==latest?.version&&r.version!==submitted?.version?'not_checked':!hashes.get(r.associationYear)?'unknown':hashes.get(r.associationYear)!==snapshotHash||r.originalVersion!==null&&r.originalVersion!==originalVersion?'changed':r.originalVersion===null&&originalVersion>0?'unknown':'current'})),latestOriginalVersion:originalVersion,latestSubmittedVersion:submitted?.version??0};
 }
 if(shape(b,['mode','tournamentId'])&&b.mode==='original-list'&&id(b.tournamentId)){
  const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT c.version,c.content_hash AS contentHash,c.size_bytes AS sizeBytes,o.at_raw AS createdAt FROM app_entry_originals c JOIN app_entry_document_operations o USING(operation_id) WHERE c.tournament_id=? ORDER BY c.version DESC LIMIT 10',b.tournamentId)]);return {originals:rows};
 }
 if(shape(b,['mode','tournamentId','version'])&&b.mode==='original'&&id(b.tournamentId)&&ver(b.version)&&b.version>0){
  const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT file_base64 AS fileBase64,content_hash AS contentHash,size_bytes AS sizeBytes FROM app_entry_originals WHERE tournament_id=? AND version=?',b.tournamentId,b.version)]);if(rows.length!==1)fail('not_found');const row=rows[0],bytes=submissionBytes(row.fileBase64);if(bytes.length!==row.sizeBytes||await digest(bytes)!==row.contentHash)fail('unavailable');return row;
 }
 if(shape(b,['mode','tournamentId','version'])&&b.mode==='copy'&&id(b.tournamentId)&&ver(b.version)&&b.version>0){
  const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT file_base64 AS fileBase64,content_hash AS contentHash,size_bytes AS sizeBytes FROM app_entry_submission_copies WHERE tournament_id=? AND version=?',b.tournamentId,b.version)]);if(rows.length!==1)fail('not_found');const row=rows[0],bytes=submissionBytes(row.fileBase64);if(bytes.length!==row.sizeBytes||await digest(bytes)!==row.contentHash)fail('unavailable');return row;
 }fail('invalid_input');
}
export async function saveEntryDocument({db,verifiedLineSubject:sub,body:b,auditHmacKey,now=new Date()}){
 const actor=await admin(db,sub);if(!id(b?.operationId)||b.operationId.length<12||!ver(b.expectedVersion))fail('invalid_input');const h=await requestHash(auditHmacKey,b),check=await batch(db,[auth(db,sub,actor),receipt(db,b.operationId)]),replay=prior(check[1],actor,h);if(replay)return replay;
 const at=now.toISOString(),version=b.expectedVersion+1,ss=[auth(db,sub,actor)],response={operationId:b.operationId,mode:b.mode,version};let insert,link=null;
 if(shape(b,['mode','operationId','expectedVersion','settings'])&&b.mode==='layout'){
  const raw=layoutSettings(b.settings),key=await digest(enc.encode(b.settings.identity));if(version>20)fail('conflict','ENTRY_DOCUMENT_LIMIT');const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT COALESCE(MAX(version),0) AS version FROM app_entry_shared_layouts WHERE template_hash=?',key)]);if(rows[0]?.version!==b.expectedVersion)fail('conflict','ENTRY_STALE');ss.push(guard(db,'(SELECT COALESCE(MAX(version),0) FROM app_entry_shared_layouts WHERE template_hash=?)=? AND (SELECT COUNT(*) FROM app_entry_shared_layouts)<500',key,b.expectedVersion));insert=q(db,'INSERT INTO app_entry_shared_layouts VALUES(?,?,?,?)',key,version,b.operationId,raw);response.templateHash=key;
 }else if(shape(b,['mode','operationId','expectedVersion','tournamentId','fileBase64'])&&b.mode==='original'&&id(b.tournamentId)){
  const bytes=submissionBytes(b.fileBase64),contentHash=await digest(bytes);if(version>10)fail('conflict','ENTRY_DOCUMENT_LIMIT');
  const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT version,content_hash FROM app_entry_originals WHERE tournament_id=? ORDER BY version DESC LIMIT 1',b.tournamentId)]);if((rows[0]?.version??0)!==b.expectedVersion)fail('conflict','ENTRY_STALE');if(rows[0]?.content_hash===contentHash)fail('conflict','ENTRY_ORIGINAL_EXISTS');
  ss.push(guard(db,'EXISTS(SELECT 1 FROM app_entry_tournaments WHERE tournament_id=?) AND (SELECT COALESCE(MAX(version),0) FROM app_entry_originals WHERE tournament_id=?)=? AND (SELECT COUNT(*) FROM app_entry_originals)<100',b.tournamentId,b.tournamentId,b.expectedVersion));
  insert=q(db,'INSERT INTO app_entry_originals VALUES(?,?,?,?,?,?)',b.tournamentId,version,b.operationId,contentHash,b.fileBase64,bytes.length);Object.assign(response,{tournamentId:b.tournamentId,contentHash,sizeBytes:bytes.length});
 }else if(shape(b,['mode','operationId','expectedVersion','tournamentId','copyVersion','contentHash'])&&b.mode==='submitted'&&id(b.tournamentId)&&ver(b.copyVersion)&&b.copyVersion>0&&hashOk(b.contentHash)){
  const [,rows,copies]=await batch(db,[auth(db,sub,actor),q(db,'SELECT COALESCE(MAX(copy_version),0) AS version FROM app_entry_submission_marks WHERE tournament_id=?',b.tournamentId),q(db,'SELECT content_hash,file_base64,size_bytes FROM app_entry_submission_copies WHERE tournament_id=? AND version=?',b.tournamentId,b.copyVersion)]);
  if(rows[0]?.version!==b.expectedVersion||b.copyVersion<=b.expectedVersion||copies[0]?.content_hash!==b.contentHash)fail('conflict','ENTRY_STALE');
  const bytes=submissionBytes(copies[0].file_base64);if(bytes.length!==copies[0].size_bytes||await digest(bytes)!==b.contentHash)fail('unavailable');
  ss.push(guard(db,'(SELECT COALESCE(MAX(copy_version),0) FROM app_entry_submission_marks WHERE tournament_id=?)=? AND EXISTS(SELECT 1 FROM app_entry_submission_copies WHERE tournament_id=? AND version=? AND content_hash=?)',b.tournamentId,b.expectedVersion,b.tournamentId,b.copyVersion,b.contentHash));
  insert=q(db,'INSERT INTO app_entry_submission_marks VALUES(?,?,?)',b.tournamentId,b.copyVersion,b.operationId);Object.assign(response,{version:b.copyVersion,tournamentId:b.tournamentId,contentHash:b.contentHash,submittedAt:at});
 }else if((shape(b,['mode','operationId','expectedVersion','tournamentId','associationYear','snapshotHash','fileBase64'])||shape(b,['mode','operationId','expectedVersion','tournamentId','associationYear','snapshotHash','fileBase64','originalVersion','originalHash']))&&b.mode==='copy'&&id(b.tournamentId)&&hashOk(b.snapshotHash)){
  if(Object.hasOwn(b,'originalVersion')){
   if(!ver(b.originalVersion)||b.originalVersion<1||!hashOk(b.originalHash))fail('invalid_input');
   const [,original]=await batch(db,[auth(db,sub,actor),q(db,'SELECT content_hash FROM app_entry_originals WHERE tournament_id=? AND version=?',b.tournamentId,b.originalVersion)]);if(original[0]?.content_hash!==b.originalHash)fail('conflict','ENTRY_STALE');
   ss.push(guard(db,'EXISTS(SELECT 1 FROM app_entry_originals WHERE tournament_id=? AND version=? AND content_hash=?)',b.tournamentId,b.originalVersion,b.originalHash));link=q(db,'INSERT INTO app_entry_copy_originals VALUES(?,?,?)',b.tournamentId,version,b.originalVersion);response.originalVersion=b.originalVersion;
  }
  if(version>20)fail('conflict','ENTRY_DOCUMENT_LIMIT');const bytes=submissionBytes(b.fileBase64),proof={},snap=await readEntryExport({db,verifiedLineSubject:sub,body:{tournamentId:b.tournamentId,associationYear:b.associationYear},now,archiveProof:proof});if(!snap.applications.length||snap.warnings.length||await entrySnapshotHash(snap)!==b.snapshotHash)fail('conflict','ENTRY_STALE');const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT COALESCE(MAX(version),0) AS version FROM app_entry_submission_copies WHERE tournament_id=?',b.tournamentId)]);if(rows[0]?.version!==b.expectedVersion)fail('conflict','ENTRY_STALE');ss.push(...proof.guards,guard(db,'(SELECT COALESCE(MAX(version),0) FROM app_entry_submission_copies WHERE tournament_id=?)=? AND (SELECT COUNT(*) FROM app_entry_submission_copies)<200',b.tournamentId,b.expectedVersion));const contentHash=await digest(bytes);insert=q(db,'INSERT INTO app_entry_submission_copies VALUES(?,?,?,?,?,?,?,?,?)',b.tournamentId,version,b.operationId,b.associationYear,b.snapshotHash,contentHash,b.fileBase64,bytes.length,snap.applications.length);Object.assign(response,{tournamentId:b.tournamentId,contentHash,sizeBytes:bytes.length});
 }else fail('invalid_input');
 ss.push(q(db,'INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)',b.operationId,actor,h,JSON.stringify(response),at),insert);if(link)ss.push(link);
 try{await batch(db,ss);return response}catch{let rows;try{[,rows]=await batch(db,[auth(db,sub,actor),receipt(db,b.operationId)])}catch{fail('result_unknown')}return prior(rows,actor,h)??fail('result_unknown');}
}
