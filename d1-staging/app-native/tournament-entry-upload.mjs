import {entryNamespaceExists,prepareBothEntryNamespaceProof} from './tournament-entry-namespace-proof.mjs';
// T01 bounded archive transfer. Caller must use the existing session/role-fenced
// D1 adapter and server-owned LINE subject, HMAC key and clock.
import {capacityDb,capacityDbAndUploadSchema,capacityDbAndUploadBegin,validateEntryGuidanceBytes,validateEntrySubmissionBytes,validateEntryPreparedSubmissionBytes,validateEntryGuidanceEdges} from './tournament-entry-originals.mjs';
import {initialSha256State,advanceSha256State,finishSha256State} from './tournament-entry-sha256-state.mjs';
const fail=(code,detail)=>{throw Object.assign(Error(code),{code,detail});};
const q=(db,s,...v)=>db.prepare(s).bind(...v),enc=new TextEncoder();
export const uploadChunkBytes=87381,uploadBodyLimit=120000;
const maxSet=3145728,ttl=900,definitions=22;
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(x),op=x=>id(x)&&x.length>=12,hashOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const ver=x=>Number.isSafeInteger(x)&&x>=0&&x<Number.MAX_SAFE_INTEGER;
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const optional=(x,keys,extra)=>x&&typeof x==='object'&&!Array.isArray(x)&&keys.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>keys.includes(k)||extra.includes(k));
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async b=>hex(await crypto.subtle.digest('SHA-256',b));
const nowSeconds=now=>{const n=Math.floor(now.getTime()/1000);if(!Number.isSafeInteger(n)||n<=0)fail('unavailable');return n;};
const guard=(db,expr,...v)=>q(db,`SELECT CASE WHEN (${expr}) THEN 1 ELSE json_extract('ENTRY_UPLOAD_GUARD','$.ok') END AS authorized`,...v);
const auth=(db,sub,a)=>guard(db,ready+' AND EXISTS(SELECT 1 FROM members WHERE active=1 AND is_admin=1 AND line_user_id=? AND member_id=?)',sub,a);
async function batch(db,ss){const r=await db.batch(ss);if(!Array.isArray(r)||r.length!==ss.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('unavailable');return r.map(x=>x.results);}
async function actor(db,sub){if(!/^U[a-f0-9]{32}$/i.test(sub??''))fail('forbidden');const a=await q(db,`SELECT member_id FROM members WHERE active=1 AND is_admin=1 AND line_user_id=? AND ${ready}`,sub).first();if(!a)fail('forbidden');return a.member_id;}
async function hmac(key,data){if(typeof key!=='string'||key.length<32)fail('unavailable');const k=await crypto.subtle.importKey('raw',enc.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,enc.encode(JSON.stringify(data))));}
async function uploadSchemaValid(db,rows){
 const exists=entryNamespaceExists(rows,'upload',fail);if(!exists)return false;if(db.entryCapacity!==true)fail('unavailable');return true;
}
export async function entryUploadEnabled(raw){const {db,uploadRows}=await capacityDbAndUploadSchema(raw);return uploadSchemaValid(db,uploadRows);}
export const uploadSchemaEnabled=entryUploadEnabled;
async function checkedDb(raw){const {db,uploadRows}=await capacityDbAndUploadSchema(raw);if(!await uploadSchemaValid(db,uploadRows))fail('unavailable');return db;}
const schemaFence=db=>guard(db,"(SELECT COUNT(*) FROM sqlite_master WHERE name GLOB 'app_entry_upload_*')=?",definitions);
const purposes={tournament:['guidance','original'],'document-original':['original'],'document-guidance':['guidance'],'document-copy':['copy'],'document-layout':['original']};
function normalizeFiles(files,purpose){
 if(!Array.isArray(files)||!files.length||files.length>(purpose==='tournament'?6:1))fail('invalid_input');
 let total=0;
 return files.map((f,i)=>{
  if(!optional(f,['fileNo','kind','sizeBytes','contentHash'],['name','replaceVersion','splitCount'])||f.fileNo!==i||!purposes[purpose]?.includes(f.kind)||!hashOk(f.contentHash)||!Number.isSafeInteger(f.sizeBytes)||f.sizeBytes<1||f.sizeBytes>(f.kind==='guidance'?2097152:1048576)||(total+=f.sizeBytes)>maxSet)fail('invalid_input');
  const name=f.name??null,replaceVersion=f.replaceVersion??null,splitCount=f.splitCount??null;
  if(name!==null&&(typeof name!=='string'||name.length<1||name.length>120||/[\x00-\x1f\x7f]/.test(name))||replaceVersion!==null&&(!ver(replaceVersion)||replaceVersion===0||purpose!=='tournament')||splitCount!==null&&(f.kind!=='copy'||!Number.isSafeInteger(splitCount)||splitCount<2||splitCount>20))fail('invalid_input');
  return {fileNo:i,kind:f.kind,name,replaceVersion,sizeBytes:f.sizeBytes,contentHash:f.contentHash,splitCount,chunkCount:Math.ceil(f.sizeBytes/uploadChunkBytes)};
 });
}
const manifestValues=m=>['entry.upload.manifest.v1',m.uploadId,m.actor,m.tournamentId,m.expectedVersion,m.purpose,m.createdAt,m.expiresAt,m.files.map(f=>[f.fileNo,f.kind,f.name,f.replaceVersion,f.sizeBytes,f.contentHash,f.splitCount,f.chunkCount])];
const manifestQueries=(db,id,owner)=>[q(db,'SELECT * FROM app_entry_upload_sets WHERE upload_id=? AND actor_member_id=?',id,owner),q(db,`SELECT f.*,v.content_hash AS sealed_hash FROM app_entry_upload_files f LEFT JOIN app_entry_upload_seals v USING(upload_id,file_no) JOIN app_entry_upload_sets s USING(upload_id) WHERE f.upload_id=? AND s.actor_member_id=? ORDER BY file_no`,id,owner)];
async function readManifest(db,sub,a,key,id,owner=a){
 const [,ss,fs]=await batch(db,[auth(db,sub,a),...manifestQueries(db,id,owner)]);
 return decodeManifest(key,ss,fs);
}
async function decodeManifest(key,ss,fs){
 if(!ss.length)return null;if(ss.length!==1)fail('unavailable');const s=ss[0];
 const files=normalizeFiles(fs.map(f=>({fileNo:f.file_no,kind:f.kind,name:f.name,replaceVersion:f.replace_version,sizeBytes:f.size_bytes,contentHash:f.expected_hash,splitCount:f.split_count})),s.purpose);
 const m={uploadId:s.upload_id,actor:s.actor_member_id,tournamentId:s.target_id,purpose:s.purpose,expectedVersion:s.expected_version,createdAt:s.created_at,expiresAt:s.expires_at,manifestHash:s.manifest_hash,state:s.state,files};
 if(!['open','committed','expired'].includes(m.state)||await hmac(key,manifestValues(m))!==m.manifestHash||fs.some((f,i)=>f.chunk_count!==files[i].chunkCount||f.sealed_hash!==null&&f.sealed_hash!==files[i].contentHash))fail('unavailable');
 m.files=files.map((f,i)=>({...f,sealed:fs[i].sealed_hash===f.contentHash}));return m;
}
const scopeMatch=(a,b)=>a.uploadId===b.uploadId&&a.actor===b.actor&&a.tournamentId===b.tournamentId&&a.purpose===b.purpose&&a.expectedVersion===b.expectedVersion&&JSON.stringify(a.files.map(({sealed,...f})=>f))===JSON.stringify(b.files);
const beginResponse=m=>({uploadId:m.uploadId,manifestHash:m.manifestHash,expiresAt:m.expiresAt,files:m.files.map(f=>({fileNo:f.fileNo,chunkCount:f.chunkCount,chunkBytes:uploadChunkBytes}))});
async function atomicUploadBegin(raw,sub,key,b,files,at,session){
 const a=session.memberBinding,m={uploadId:b.uploadId,actor:a,tournamentId:b.tournamentId,purpose:b.purpose,expectedVersion:b.expectedVersion,createdAt:at,expiresAt:at+ttl,state:'open',files};
 m.manifestHash=await hmac(key,manifestValues(m));
 // Both exact namespace checks and existing setup/role are inside this
 // transaction, before any transient or business row mutation.
 const ss=[prepareBothEntryNamespaceProof(raw),auth(raw,sub,a),guard(raw,"NOT EXISTS(SELECT 1 FROM app_entry_upload_sets WHERE upload_id=?)",m.uploadId)];
 ss.push(q(raw,"UPDATE app_entry_upload_sets SET state='expired' WHERE upload_id IN (SELECT upload_id FROM app_entry_upload_sets WHERE state='open' AND expires_at<=? ORDER BY expires_at LIMIT 4) AND state='open' AND expires_at<=?",at,at));
 ss.push(q(raw,"INSERT INTO app_entry_upload_sets(upload_id,actor_member_id,target_id,purpose,expected_version,manifest_hash,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,?,'open')",m.uploadId,a,m.tournamentId,m.purpose,m.expectedVersion,m.manifestHash,at,m.expiresAt),...files.map(f=>q(raw,'INSERT INTO app_entry_upload_files(upload_id,file_no,kind,name,replace_version,split_count,size_bytes,expected_hash,chunk_count) VALUES(?,?,?,?,?,?,?,?,?)',m.uploadId,f.fileNo,f.kind,f.name,f.replaceVersion,f.splitCount,f.sizeBytes,f.contentHash,f.chunkCount)));
 try{
  const r=await batch(raw,ss);
  if(!Array.isArray(r[0])||r[0].length!==2)fail('unavailable');const byKind=new Map(r[0].map(row=>[row.kind,row]));
  if(byKind.size!==2||!byKind.has('capacity')||!byKind.has('upload')||!entryNamespaceExists([byKind.get('capacity')],'capacity',fail)||!entryNamespaceExists([byKind.get('upload')],'upload',fail))fail('unavailable');
  return beginResponse(m);
 }catch{
  const prior=await (async()=>{const db=await checkedDb(raw);return readManifest(db,sub,a,key,m.uploadId)})().catch(()=>null);
  if(prior){if(!scopeMatch(prior,m)||prior.state==='expired'||prior.state==='open'&&prior.expiresAt<=at)fail('conflict');return beginResponse(prior);}
  fail('result_unknown');
 }
}
export async function uploadBegin({db:raw,verifiedLineSubject:sub,auditHmacKey:key,body:b,now=new Date(),session}){
 if(!exact(b,['uploadId','tournamentId','expectedVersion','purpose','files'])||!op(b.uploadId)||!id(b.tournamentId)||!ver(b.expectedVersion)||!Object.hasOwn(purposes,b.purpose))fail('invalid_input');
 const files=normalizeFiles(b.files,b.purpose),at=nowSeconds(now);
 if(!/^U[a-f0-9]{32}$/i.test(sub??''))fail('forbidden');
 if(session?.entryPostProof&&typeof session.memberBinding==='string'&&session.memberBinding&&session.sub===sub)return atomicUploadBegin(raw,sub,key,b,files,at,session);
 const {db,uploadRows,beginRows}=await capacityDbAndUploadBegin(raw,sub,b.uploadId,at);
 if(!await uploadSchemaValid(db,uploadRows))fail('unavailable');
 const [actors,sets,storedFiles,expired]=beginRows;
 if(!Array.isArray(actors)||actors.length!==1||typeof actors[0].member_id!=='string'||!actors[0].member_id)fail('forbidden');
 const a=actors[0].member_id,m={uploadId:b.uploadId,actor:a,tournamentId:b.tournamentId,purpose:b.purpose,expectedVersion:b.expectedVersion,createdAt:at,expiresAt:at+ttl,state:'open',files};
 const old=await decodeManifest(key,sets,storedFiles);
 if(old){if(!scopeMatch(old,m)||old.state==='expired'||old.state==='open'&&old.expiresAt<=at)fail('conflict');return beginResponse(old);}
 m.manifestHash=await hmac(key,manifestValues(m));
 // Reclaim only transient bytes of the specific expired open sets observed in
 // this bounded query. Existing business records and manifest evidence remain.

 const ss=[schemaFence(db),auth(db,sub,a)];
 for(const x of expired){ss.push(q(db,"UPDATE app_entry_upload_sets SET state='expired' WHERE upload_id=? AND state='open' AND expires_at<=?",x.upload_id,at),q(db,"DELETE FROM app_entry_upload_proofs WHERE upload_id=? AND EXISTS(SELECT 1 FROM app_entry_upload_sets WHERE upload_id=? AND state='expired')",x.upload_id,x.upload_id),q(db,"DELETE FROM app_entry_upload_chunks WHERE upload_id=? AND EXISTS(SELECT 1 FROM app_entry_upload_sets WHERE upload_id=? AND state='expired')",x.upload_id,x.upload_id));}
 ss.push(q(db,"INSERT INTO app_entry_upload_sets(upload_id,actor_member_id,target_id,purpose,expected_version,manifest_hash,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,?,'open')",m.uploadId,a,m.tournamentId,m.purpose,m.expectedVersion,m.manifestHash,at,m.expiresAt),...files.map(f=>q(db,'INSERT INTO app_entry_upload_files(upload_id,file_no,kind,name,replace_version,split_count,size_bytes,expected_hash,chunk_count) VALUES(?,?,?,?,?,?,?,?,?)',m.uploadId,f.fileNo,f.kind,f.name,f.replaceVersion,f.splitCount,f.sizeBytes,f.contentHash,f.chunkCount)));
 try{await batch(db,ss);}catch{const prior=await readManifest(db,sub,a,key,m.uploadId).catch(()=>null);if(prior&&scopeMatch(prior,m))return beginResponse(prior);fail('result_unknown');}return beginResponse(m);
}
const openGuard=(db,m,at)=>guard(db,"EXISTS(SELECT 1 FROM app_entry_upload_sets WHERE upload_id=? AND actor_member_id=? AND manifest_hash=? AND state='open' AND expires_at>?)",m.uploadId,m.actor,m.manifestHash,at);
function openFile(m,fileNo,at){if(!m||m.state!=='open'||m.expiresAt<=at)fail('conflict');const f=m.files[fileNo];if(!f||f.fileNo!==fileNo)fail('invalid_input');return f;}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function decode(raw){
 try{
  if(typeof raw!=='string'||raw.length<4||raw.length>116508||raw.length%4||/[\t\n\f\r ]/.test(raw))fail('invalid_input');
  if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(raw,{lastChunkHandling:'strict'});
  if(!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)||raw.endsWith('==')&&(alphabet.indexOf(raw.at(-3))&15)||raw.endsWith('=')&&!raw.endsWith('==')&&(alphabet.indexOf(raw.at(-2))&3))fail('invalid_input');
  const s=atob(raw);return Uint8Array.from(s,c=>c.charCodeAt(0));
 }catch{fail('invalid_input');}
}
// Explicit administrator cancellation only before the final business commit.
export async function uploadCancel({db:raw,verifiedLineSubject:sub,auditHmacKey:key,body:b,now=new Date()}){
 if(!exact(b,['uploadId'])||!op(b.uploadId))fail('invalid_input');
 const db=await checkedDb(raw),a=await actor(db,sub),m=await readManifest(db,sub,a,key,b.uploadId);
 if(!m)fail('not_found');if(m.state==='committed')fail('conflict');
 const response={uploadId:m.uploadId,manifestHash:m.manifestHash,state:'expired'};
 if(m.state==='expired')return response;
 try{
  await batch(db,[schemaFence(db),auth(db,sub,a),guard(db,"EXISTS(SELECT 1 FROM app_entry_upload_sets WHERE upload_id=? AND actor_member_id=? AND manifest_hash=? AND state='open')",m.uploadId,a,m.manifestHash),q(db,"UPDATE app_entry_upload_sets SET state='expired' WHERE upload_id=? AND state='open'",m.uploadId),...deleteExpiredUploadStatements(db,m.uploadId)]);
  return response;
 }catch{const current=await readManifest(db,sub,a,key,b.uploadId).catch(()=>null);if(current?.manifestHash===m.manifestHash&&current.state==='expired')return response;fail('result_unknown');}
}
function deleteExpiredUploadStatements(db,uploadId){return [
 q(db,"DELETE FROM app_entry_upload_proofs WHERE upload_id=? AND EXISTS(SELECT 1 FROM app_entry_upload_sets WHERE upload_id=? AND state='expired')",uploadId,uploadId),
 q(db,"DELETE FROM app_entry_upload_chunks WHERE upload_id=? AND EXISTS(SELECT 1 FROM app_entry_upload_sets WHERE upload_id=? AND state='expired')",uploadId,uploadId)];}
// Existing guarded daily scheduler only. No public route, new crons, business
// archive mutations, or user information in output. TTL is access expiry;
// this adds a bounded physical retention sweep even if no further upload.
export async function cleanupExpiredUploadSets({db:raw,now=new Date()}){
 // Legacy production has no staging schema. A single read cannot initiate
 // a D1 batch or change any rows; partial nonzero schema still fails closed.
 const present=await q(raw,"SELECT COUNT(*) AS n FROM sqlite_master WHERE name GLOB 'app_entry_upload_*'").first();
 if(present?.n===0)return {checked:0,expired:0,skipped:true};
 if(!Number.isSafeInteger(present?.n)||present.n<1)fail('unavailable');
 const db=await capacityDb(raw);if(!await entryUploadEnabled(db))fail('unavailable');
 const at=nowSeconds(now),[,rows]=await batch(db,[schemaFence(db),q(db,"SELECT upload_id FROM app_entry_upload_sets WHERE state='open' AND expires_at<=? ORDER BY expires_at LIMIT 4",at)]);
 if(rows.length>4||rows.some(r=>!op(r.upload_id)))fail('unavailable');
 if(!rows.length)return {checked:0,expired:0};
 const ss=[schemaFence(db)];for(const r of rows){ss.push(q(db,"UPDATE app_entry_upload_sets SET state='expired' WHERE upload_id=? AND state='open' AND expires_at<=?",r.upload_id,at),...deleteExpiredUploadStatements(db,r.upload_id));}
 ss.push(q(db,"SELECT COUNT(*) AS n FROM app_entry_upload_sets WHERE state='expired' AND upload_id IN ("+rows.map(()=>'?').join(',')+")",...rows.map(r=>r.upload_id)));
 const result=await batch(db,ss),count=result.at(-1)?.[0]?.n;if(!Number.isSafeInteger(count)||count<0||count>rows.length)fail('result_unknown');
 return {checked:rows.length,expired:count};
}
export async function uploadChunk({db:raw,verifiedLineSubject:sub,auditHmacKey:key,body:b,now=new Date()}){
 if(!exact(b,['uploadId','fileNo','chunkNo','data'])||!op(b.uploadId)||!ver(b.fileNo)||!ver(b.chunkNo))fail('invalid_input');
 const db=await checkedDb(raw),a=await actor(db,sub),at=nowSeconds(now),m=await readManifest(db,sub,a,key,b.uploadId),f=openFile(m,b.fileNo,at);
 if(b.chunkNo>=f.chunkCount)fail('invalid_input');const bytes=decode(b.data),size=Math.min(uploadChunkBytes,f.sizeBytes-b.chunkNo*uploadChunkBytes);
 if(bytes.length!==size||b.data.length!==Math.ceil(size/3)*4)fail('invalid_input');
 const h=await digest(bytes),receipt=()=>q(db,'SELECT digest,size_bytes,data=? AS identical FROM app_entry_upload_chunks WHERE upload_id=? AND file_no=? AND chunk_no=?',b.data,m.uploadId,b.fileNo,b.chunkNo);
 const response=existing=>({uploadId:m.uploadId,fileNo:b.fileNo,chunkNo:b.chunkNo,digest:h,existing});
 const [,prior]=await batch(db,[auth(db,sub,a),receipt()]);
 const matches=r=>r?.length===1&&r[0].digest===h&&r[0].size_bytes===size&&r[0].identical===1;
 if(prior.length){if(!matches(prior))fail('conflict');return response(true);}
 if(f.sealed)fail('conflict');
 try{await batch(db,[schemaFence(db),auth(db,sub,a),openGuard(db,m,at),q(db,'INSERT INTO app_entry_upload_chunks VALUES(?,?,?,?,?,?)',m.uploadId,b.fileNo,b.chunkNo,size,h,b.data)]);}catch{
  let found;try{[,found]=await batch(db,[auth(db,sub,a),receipt()]);}catch{fail('result_unknown');}if(matches(found))return response(true);if(found.length)fail('conflict');fail('result_unknown');
 }return response(false);
}
const zeroMac='0'.repeat(64);
const proofMac=(key,m,f,i,d,previous,state)=>hmac(key,['entry.upload.sha-state.v1',m.manifestHash,m.uploadId,m.actor,f.fileNo,f.contentHash,i,d,previous,state]);
const proofRow=(db,m,f,i)=>q(db,'SELECT p.chunk_digest,p.previous_mac,p.state_json,p.state_mac,c.digest FROM app_entry_upload_proofs p JOIN app_entry_upload_chunks c USING(upload_id,file_no,chunk_no) WHERE p.upload_id=? AND p.file_no=? AND p.chunk_no=?',m.uploadId,f.fileNo,i);
async function validProof(key,m,f,i,r){
 if(!r||r.chunk_digest!==r.digest||!hashOk(r.digest)||!hashOk(r.previous_mac)||!hashOk(r.state_mac)||i===0&&r.previous_mac!==zeroMac||await proofMac(key,m,f,i,r.digest,r.previous_mac,r.state_json)!==r.state_mac)fail('unavailable');
 let state;try{state=JSON.parse(r.state_json);if(state.n!==Math.min((i+1)*uploadChunkBytes,f.sizeBytes))fail('unavailable');finishSha256State(state);}catch{fail('unavailable');}return state;
}
export async function uploadVerify({db:raw,verifiedLineSubject:sub,auditHmacKey:key,body:b,now=new Date()}){
 if(!exact(b,['uploadId','fileNo','chunkNo'])||!op(b.uploadId)||!ver(b.fileNo)||!ver(b.chunkNo))fail('invalid_input');
 const db=await checkedDb(raw),a=await actor(db,sub),at=nowSeconds(now),m=await readManifest(db,sub,a,key,b.uploadId),f=openFile(m,b.fileNo,at),i=b.chunkNo;
 if(i>=f.chunkCount)fail('invalid_input');
 const [,existing,prior,chunks]=await batch(db,[auth(db,sub,a),proofRow(db,m,f,i),proofRow(db,m,f,i-1),q(db,'SELECT size_bytes,digest,data FROM app_entry_upload_chunks WHERE upload_id=? AND file_no=? AND chunk_no=?',m.uploadId,f.fileNo,i)]);
 const response=(digest,existing)=>({uploadId:m.uploadId,fileNo:f.fileNo,chunkNo:i,digest,verified:true,existing});
 if(existing.length){await validProof(key,m,f,i,existing[0]);return response(existing[0].digest,true);}
 if(f.sealed||chunks.length!==1||i>0&&prior.length!==1)fail('conflict');
 const c=chunks[0],bytes=decode(c.data);if(bytes.length!==Math.min(uploadChunkBytes,f.sizeBytes-i*uploadChunkBytes)||bytes.length!==c.size_bytes||await digest(bytes)!==c.digest)fail('unavailable');
 const before=i===0?initialSha256State():await validProof(key,m,f,i-1,prior[0]),previous=i===0?zeroMac:prior[0].state_mac;
 const state=JSON.stringify(advanceSha256State(before,bytes)),mac=await proofMac(key,m,f,i,c.digest,previous,state);
 try{await batch(db,[schemaFence(db),auth(db,sub,a),openGuard(db,m,at),q(db,'INSERT INTO app_entry_upload_proofs VALUES(?,?,?,?,?,?,?)',m.uploadId,f.fileNo,i,c.digest,previous,state,mac)]);}
 catch{let found;try{[,found]=await batch(db,[auth(db,sub,a),proofRow(db,m,f,i)]);}catch{fail('result_unknown');}if(found.length===1&&found[0].state_mac===mac){await validProof(key,m,f,i,found[0]);return response(c.digest,true);}fail('result_unknown');}
 return response(c.digest,false);
}
const allProofsExpr="(SELECT COUNT(*) FROM app_entry_upload_proofs p JOIN app_entry_upload_chunks c USING(upload_id,file_no,chunk_no) WHERE p.upload_id=? AND p.file_no=? AND p.chunk_digest=c.digest AND (p.chunk_no=0 AND p.previous_mac=printf('%064d',0) OR p.chunk_no>0 AND EXISTS(SELECT 1 FROM app_entry_upload_proofs prev WHERE prev.upload_id=p.upload_id AND prev.file_no=p.file_no AND prev.chunk_no=p.chunk_no-1 AND prev.state_mac=p.previous_mac)))=?";
async function pdfEdges(db,sub,m,f){
 const start=Math.max(0,f.sizeBytes-1024),first=Math.floor(start/uploadChunkBytes),tail=[];
 const [,heads]=await batch(db,[auth(db,sub,m.actor),q(db,'SELECT substr(data,1,24) AS data FROM app_entry_upload_chunks WHERE upload_id=? AND file_no=? AND chunk_no=0',m.uploadId,f.fileNo)]);
 if(heads.length!==1)fail('unavailable');
 for(let i=first;i<f.chunkCount;i++){
  const offset=Math.floor(Math.max(0,start-i*uploadChunkBytes)/3)*3;
  const [,r]=await batch(db,[auth(db,sub,m.actor),q(db,'SELECT substr(data,?) AS data FROM app_entry_upload_chunks WHERE upload_id=? AND file_no=? AND chunk_no=?',offset/3*4+1,m.uploadId,f.fileNo,i)]);
  if(r.length!==1)fail('unavailable');const bytes=decode(r[0].data);
  if(bytes.length!==Math.min(uploadChunkBytes,f.sizeBytes-i*uploadChunkBytes)-offset)fail('unavailable');tail.push(bytes.subarray(Math.max(0,start-i*uploadChunkBytes-offset)));
 }
 const n=tail.reduce((sum,x)=>sum+x.length,0),all=new Uint8Array(n);let at=0;for(const x of tail){all.set(x,at);at+=x.length;}
 if(n!==Math.min(f.sizeBytes,1024))fail('unavailable');
 validateEntryGuidanceEdges(f.sizeBytes,decode(heads[0].data).subarray(0,16),all);
}
async function verifiedBytes(db,sub,m,f,materialize=true,proofAlreadyVerified=false){
 // At most three 87,381-byte chunks (= one permanent part) per D1 result;
 // only one file (max 2 MiB raw) is materialized. All per-chunk digests and
 // the whole exact raw SHA remain mandatory.
 const data=new Uint8Array(f.sizeBytes);let offset=0;
 for(let i=0;i<f.chunkCount;i+=3){
  const count=Math.min(3,f.chunkCount-i);
  const [,rows]=await batch(db,[auth(db,sub,m.actor),q(db,'SELECT chunk_no,size_bytes,digest,data FROM app_entry_upload_chunks WHERE upload_id=? AND file_no=? AND chunk_no>=? AND chunk_no<? ORDER BY chunk_no',m.uploadId,f.fileNo,i,i+count)]);
  if(rows.length!==count)fail('conflict');
  const pending=[];
  for(const [j,r] of rows.entries()){
   const bytes=decode(r.data);
   if(r.chunk_no!==i+j||bytes.length!==Math.min(uploadChunkBytes,f.sizeBytes-offset)||bytes.length!==r.size_bytes)fail('unavailable');
   if(!proofAlreadyVerified)pending.push(digest(bytes));data.set(bytes,offset);offset+=bytes.length;
  }
  const hashes=await Promise.all(pending);
  if(!proofAlreadyVerified&&rows.some((r,j)=>r.digest!==hashes[j]))fail('unavailable');
 }
 if(offset!==f.sizeBytes||await digest(data)!==f.contentHash)fail('invalid_input');
 if(f.kind==='guidance')validateEntryGuidanceBytes(data);
 else if(f.kind==='copy')validateEntryPreparedSubmissionBytes(data,f.splitCount);
 else validateEntrySubmissionBytes(data);
 return materialize?data:null;
}
export async function uploadSeal({db:raw,verifiedLineSubject:sub,auditHmacKey:key,body:b,now=new Date()}){
 if(!exact(b,['uploadId','fileNo'])||!op(b.uploadId)||!ver(b.fileNo))fail('invalid_input');
 const db=await checkedDb(raw),a=await actor(db,sub),at=nowSeconds(now),m=await readManifest(db,sub,a,key,b.uploadId),f=openFile(m,b.fileNo,at);
 const response={uploadId:m.uploadId,fileNo:f.fileNo,contentHash:f.contentHash,sizeBytes:f.sizeBytes,sealed:true};if(f.sealed)return response;
 const [,last,counts]=await batch(db,[auth(db,sub,a),proofRow(db,m,f,f.chunkCount-1),q(db,'SELECT '+allProofsExpr+' AS complete',m.uploadId,f.fileNo,f.chunkCount)]);
 if(last.length!==1||counts[0]?.complete!==1)fail('conflict');
 const state=await validProof(key,m,f,f.chunkCount-1,last[0]);
 if(finishSha256State(state)!==f.contentHash)fail('invalid_input');
 if(f.kind==='guidance')await pdfEdges(db,sub,m,f);else await verifiedBytes(db,sub,m,f,true,true);
 try{await batch(db,[schemaFence(db),auth(db,sub,a),openGuard(db,m,at),guard(db,allProofsExpr,m.uploadId,f.fileNo,f.chunkCount),guard(db,'EXISTS(SELECT 1 FROM app_entry_upload_proofs WHERE upload_id=? AND file_no=? AND chunk_no=? AND state_mac=?)',m.uploadId,f.fileNo,f.chunkCount-1,last[0].state_mac),q(db,'INSERT INTO app_entry_upload_seals VALUES(?,?,?,?,1)',m.uploadId,f.fileNo,f.contentHash,at)]);}catch{const prior=await readManifest(db,sub,a,key,m.uploadId).catch(()=>null);if(prior?.manifestHash===m.manifestHash&&prior.files[f.fileNo]?.sealed)return response;fail('result_unknown');}return response;
}
export async function uploadStatus({db:raw,verifiedLineSubject:sub,auditHmacKey:key,body:b,now=new Date()}){
 if(!exact(b,['uploadId'])||!op(b.uploadId))fail('invalid_input');
 const db=await checkedDb(raw),a=await actor(db,sub),at=nowSeconds(now),m=await readManifest(db,sub,a,key,b.uploadId);if(!m)fail('not_found');
 const [,chunks,latest]=await batch(db,[auth(db,sub,a),q(db,'SELECT c.file_no,c.chunk_no,c.digest,p.chunk_digest,p.previous_mac,p.state_json,p.state_mac,CASE WHEN p.chunk_digest=c.digest THEN 1 ELSE 0 END AS verified FROM app_entry_upload_chunks c LEFT JOIN app_entry_upload_proofs p USING(upload_id,file_no,chunk_no) WHERE c.upload_id=? ORDER BY c.file_no,c.chunk_no',m.uploadId),q(db,'SELECT state,manifest_hash FROM app_entry_upload_sets WHERE upload_id=? AND actor_member_id=?',m.uploadId,a)]);if(latest.length!==1||latest[0].state!==m.state||latest[0].manifest_hash!==m.manifestHash)fail('result_unknown');
 const byChunk=new Map(chunks.map(c=>[c.file_no+':'+c.chunk_no,c]));
 // Status is the readback route for unknown mutations. Validate proof MACs
 // before reporting verified, and never include proof state in response.
 await Promise.all(chunks.map(async c=>{if(c.state_mac===null)return;if(c.verified!==1||!m.files[c.file_no]||c.chunk_no>0&&byChunk.get(c.file_no+':'+(c.chunk_no-1))?.state_mac!==c.previous_mac)fail('unavailable');await validProof(key,m,m.files[c.file_no],c.chunk_no,c);}));

 const state=m.state==='committed'?'committed':m.state==='expired'||m.expiresAt<=at?'expired':m.files.every(f=>f.sealed)?'sealed':'pending';
 const result={uploadId:m.uploadId,manifestHash:m.manifestHash,expiresAt:m.expiresAt,manifest:{uploadId:m.uploadId,tournamentId:m.tournamentId,expectedVersion:m.expectedVersion,purpose:m.purpose,files:m.files.map(({fileNo,kind,name,replaceVersion,sizeBytes,contentHash,splitCount})=>({fileNo,kind,name,replaceVersion,sizeBytes,contentHash,splitCount}))},state,files:m.files.map(f=>({fileNo:f.fileNo,sealed:f.sealed,sizeBytes:f.sizeBytes,contentHash:f.contentHash,chunks:chunks.filter(c=>c.file_no===f.fileNo).map(c=>({chunkNo:c.chunk_no,digest:c.digest,verified:c.verified===1}))}))};
 if(state==='committed'){
  const table=m.purpose==='tournament'?'app_entry_tournament_operations':'app_entry_document_operations';
  const [,r]=await batch(db,[auth(db,sub,a),q(db,`SELECT operation_id FROM ${table} WHERE operation_id=? AND actor_member_id=?`,m.uploadId,a)]);if(r.length!==1)fail('unavailable');result.receipt={operationId:m.uploadId};
 }return result;
}
// Existing final business route supplies all target/owner/version fields, and
// must retain its own exact operation receipt, CAS, business validations and
// role/session adapter. This helper never performs a business write.
export async function loadUploadManifest({db:raw,verifiedLineSubject:sub,auditHmacKey:key,now=new Date()},{purpose,uploadId,tournamentId,expectedVersion,allowCommittedForReplay=false}){
 if(!op(uploadId)||!id(tournamentId)||!ver(expectedVersion)||!Object.hasOwn(purposes,purpose))fail('invalid_input');
 const db=await checkedDb(raw),a=await actor(db,sub),at=nowSeconds(now),m=await readManifest(db,sub,a,key,uploadId);
 if(!m||m.actor!==a||m.purpose!==purpose||m.tournamentId!==tournamentId||m.expectedVersion!==expectedVersion||!(m.state==='open'&&m.expiresAt>at||allowCommittedForReplay===true&&m.state==='committed')||!m.files.every(f=>f.sealed))fail('conflict');
 return {...m,checkedAt:at,verifiedLineSubject:sub};
}
export async function readSealedUploadBytes({db,verifiedLineSubject:sub},manifest,fileNo){
 if(manifest.state!=='open'||sub!==manifest.verifiedLineSubject||!manifest.files[fileNo]?.sealed)fail('conflict');return verifiedBytes(db,sub,manifest,manifest.files[fileNo],true);
}
export function uploadManifestGuard(db,m){
 return [schemaFence(db),auth(db,m.verifiedLineSubject,m.actor),openGuard(db,m,m.checkedAt),guard(db,`(SELECT COUNT(*) FROM app_entry_upload_files WHERE upload_id=?)=? AND NOT EXISTS(SELECT 1 FROM app_entry_upload_files f LEFT JOIN app_entry_upload_seals v USING(upload_id,file_no) WHERE f.upload_id=? AND (v.content_hash IS NULL OR v.content_hash<>f.expected_hash))`,m.uploadId,m.files.length,m.uploadId)];
}
export function stagedCapacityInserts(db,{manifest:m,fileNo,kind,tournamentId,version,operationId,contentHash,associationYear=null,snapshotHash=null,applicationCount=null}){
 const f=m.files[fileNo];if(m.state!=='open'||db.entryCapacity!==true||!f?.sealed||f.kind!==kind||m.tournamentId!==tournamentId||f.contentHash!==contentHash||!op(operationId)||!ver(version)||version<1)fail('conflict');
 const n=f.sizeBytes,count=Math.ceil(n/262143);
 return [...uploadManifestGuard(db,m),q(db,'INSERT INTO app_entry_capacity_versions VALUES(?,?,?,?,?,?,?,?,?,?)',kind,tournamentId,version,operationId,contentHash,n,count,associationYear,snapshotHash,applicationCount),
 q(db,`INSERT INTO app_entry_capacity_parts(operation_id,part_no,data)
 SELECT ?,a.chunk_no/3,a.data||COALESCE(b.data,'')||COALESCE(c.data,'') FROM app_entry_upload_chunks a
 LEFT JOIN app_entry_upload_chunks b ON b.upload_id=a.upload_id AND b.file_no=a.file_no AND b.chunk_no=a.chunk_no+1
 LEFT JOIN app_entry_upload_chunks c ON c.upload_id=a.upload_id AND c.file_no=a.file_no AND c.chunk_no=a.chunk_no+2
 WHERE a.upload_id=? AND a.file_no=? AND a.chunk_no%3=0 ORDER BY a.chunk_no`,operationId,m.uploadId,fileNo),
 guard(db,'(SELECT COUNT(*) FROM app_entry_capacity_parts WHERE operation_id=?)=? AND (SELECT SUM(length(data)) FROM app_entry_capacity_parts WHERE operation_id=?)=?',operationId,count,operationId,Math.ceil(n/3)*4)];
}
export function uploadCommitStatements(db,m,usedFileNos){
 if(m.state!=='open'||!Array.isArray(usedFileNos)||usedFileNos.length!==m.files.length||new Set(usedFileNos).size!==m.files.length||m.files.some(f=>!usedFileNos.includes(f.fileNo)))fail('conflict');
 const table=m.purpose==='tournament'?'app_entry_tournament_operations':'app_entry_document_operations';
 return [...uploadManifestGuard(db,m),guard(db,`EXISTS(SELECT 1 FROM ${table} WHERE operation_id=? AND actor_member_id=?)`,m.uploadId,m.actor),q(db,"UPDATE app_entry_upload_sets SET state='committed' WHERE upload_id=? AND state='open'",m.uploadId),guard(db,'changes()=1'),q(db,"DELETE FROM app_entry_upload_proofs WHERE upload_id=? AND EXISTS(SELECT 1 FROM app_entry_upload_sets WHERE upload_id=? AND state='committed')",m.uploadId,m.uploadId),q(db,"DELETE FROM app_entry_upload_chunks WHERE upload_id=? AND EXISTS(SELECT 1 FROM app_entry_upload_sets WHERE upload_id=? AND state='committed')",m.uploadId,m.uploadId)];
}

// A staged document-copy's full byte SHA and existing ZIP/CRC validation
// occurred before the exact immutable INSERT SELECT and receipt transaction.
// Reuse only that exact committed proof. Legacy copies still use capacityFile.
export async function committedUploadCopyProof({db:raw,verifiedLineSubject:sub,auditHmacKey:key},{operationId,tournamentId,version,contentHash,sizeBytes,splitCount}){
 if(!op(operationId)||!id(tournamentId)||!ver(version)||version<1||!hashOk(contentHash)||!Number.isSafeInteger(sizeBytes)||sizeBytes<1||sizeBytes>1048576)fail('unavailable');
 const db=await capacityDb(raw);if(!await entryUploadEnabled(db))return null;const a=await actor(db,sub);
 const [,r]=await batch(db,[auth(db,sub,a),q(db,"SELECT s.actor_member_id,s.state FROM app_entry_upload_sets s JOIN app_entry_document_operations o ON o.operation_id=s.upload_id AND o.actor_member_id=s.actor_member_id WHERE s.upload_id=? AND s.state='committed'",operationId)]);
 if(!r.length)return null;if(r.length!==1)fail('unavailable');
 const m=await readManifest(db,sub,a,key,operationId,r[0].actor_member_id),f=m?.files[0];
 if(!m||m.state!=='committed'||m.purpose!=='document-copy'||m.tournamentId!==tournamentId||m.expectedVersion+1!==version||m.files.length!==1||f.kind!=='copy'||!f.sealed||f.contentHash!==contentHash||f.sizeBytes!==sizeBytes||f.splitCount!==splitCount)fail('unavailable');
 const count=Math.ceil(sizeBytes/262143),encoded=Math.ceil(sizeBytes/3)*4;
 const expr="EXISTS(SELECT 1 FROM app_entry_capacity_versions c JOIN app_entry_document_operations o USING(operation_id) JOIN app_entry_upload_sets s ON s.upload_id=c.operation_id JOIN app_entry_upload_files f ON f.upload_id=s.upload_id AND f.file_no=0 JOIN app_entry_upload_seals v ON v.upload_id=f.upload_id AND v.file_no=f.file_no WHERE c.operation_id=? AND c.kind='copy' AND c.tournament_id=? AND c.version=? AND c.content_hash=? AND c.size_bytes=? AND c.part_count=? AND s.state='committed' AND s.manifest_hash=? AND s.actor_member_id=o.actor_member_id AND v.content_hash=c.content_hash AND f.expected_hash=c.content_hash AND (SELECT COUNT(*) FROM app_entry_capacity_parts p WHERE p.operation_id=c.operation_id)=? AND (SELECT SUM(length(p.data)) FROM app_entry_capacity_parts p WHERE p.operation_id=c.operation_id)=?)";
 const proof=guard(db,expr,operationId,tournamentId,version,contentHash,sizeBytes,count,m.manifestHash,count,encoded);
 await batch(db,[auth(db,sub,a),proof]);
 // Re-read and hash the *present* immutable archive, not just the historical
 // source seal. Bounded substrings avoid the large legacy JSON payload.
 const streaming=typeof crypto.DigestStream==='function',stream=streaming?new crypto.DigestStream('SHA-256'):null,writer=stream?.getWriter(),all=streaming?null:new Uint8Array(sizeBytes);
 let offset=0;
 for(let i=0;i<Math.ceil(sizeBytes/uploadChunkBytes);i++){
  const [,part]=await batch(db,[auth(db,sub,a),q(db,'SELECT substr(data,?,116508) AS data FROM app_entry_capacity_parts WHERE operation_id=? AND part_no=?',(i%3)*116508+1,operationId,Math.floor(i/3))]);
  if(part.length!==1)fail('unavailable');let bytes;try{bytes=decode(part[0].data);}catch{fail('unavailable');}
  if(bytes.length!==Math.min(uploadChunkBytes,sizeBytes-offset))fail('unavailable');
  if(writer)await writer.write(bytes);else all.set(bytes,offset);offset+=bytes.length;
 }
 if(writer)await writer.close();const actual=writer?hex(await stream.digest):await digest(all);
 if(offset!==sizeBytes||actual!==contentHash)fail('unavailable');
 return [schemaFence(db),proof];
}
