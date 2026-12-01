// Shared layout metadata and administrator-confirmed prepared XLSX copies.
// No public object URL, arbitrary filename, external upload or submission.
import {readEntryExport} from './tournament-entry-export.mjs';
import {encodeEntryReceipt,decodeEntryReceipt,entryRegistrationLayoutKey,normalizeEntryRegistrationLayout} from './tournament-entry-native.mjs';
import {submissionBytes,guidanceBytes,validateRegistrationWorkbook} from './tournament-entry-originals.mjs';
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
const originalTable=guidance=>guidance?'app_entry_guidance_originals':'app_entry_originals';
const prior=(rows,actor,h)=>{if(!rows.length)return null;if(rows[0].actor_member_id!==actor||rows[0].request_hash!==h)fail('conflict');return decodeEntryReceipt(rows[0].response_json);};
const receipt=(db,op)=>q(db,'SELECT actor_member_id,request_hash,response_json FROM app_entry_document_operations WHERE operation_id=?',op);
export async function readEntryDocument({db,verifiedLineSubject:sub,body:b,now=new Date()}){
 const actor=await admin(db,sub);let query;
 if(shape(b,['mode','tournamentId'])&&b.mode==='registration-layout'&&id(b.tournamentId)){const key=await entryRegistrationLayoutKey(b.tournamentId);const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT version,settings_json FROM app_entry_shared_layouts WHERE template_hash=? ORDER BY version DESC LIMIT 1',key)]);return rows.length?{version:rows[0].version,settings:JSON.parse(rows[0].settings_json)}:{version:0,settings:null};}
 if(shape(b,['mode','templateHash'])&&b.mode==='layout'&&hashOk(b.templateHash)){
  query=q(db,'SELECT version,settings_json FROM app_entry_shared_layouts WHERE template_hash=? ORDER BY version DESC LIMIT 1',b.templateHash);const [,rows]=await batch(db,[auth(db,sub,actor),query]);return rows.length?{version:rows[0].version,settings:JSON.parse(rows[0].settings_json)}:{version:0,settings:null};
 }
 if(shape(b,['mode','tournamentId'])&&b.mode==='list'&&id(b.tournamentId)){
  const [,rows,originals,history]=await batch(db,[auth(db,sub,actor),q(db,`SELECT c.version,c.association_year AS associationYear,c.content_hash AS contentHash,c.size_bytes AS sizeBytes,c.application_count AS applicationCount,c.snapshot_hash AS snapshotHash,o.at_raw AS createdAt,l.original_version AS originalVersion,CASE WHEN sm.action='submitted' THEN m.at_raw END AS submittedAt,CASE WHEN sm.action='corrected' THEN m.at_raw END AS correctedAt,CASE WHEN sm.action='corrected' THEN sm.reason END AS correctionReason FROM app_entry_submission_copies c JOIN app_entry_document_operations o ON o.operation_id=c.operation_id LEFT JOIN app_entry_copy_originals l ON l.tournament_id=c.tournament_id AND l.copy_version=c.version LEFT JOIN app_entry_submission_marks sm ON sm.tournament_id=c.tournament_id AND sm.revision=(SELECT MAX(z.revision) FROM app_entry_submission_marks z WHERE z.tournament_id=c.tournament_id AND z.copy_version=c.version) LEFT JOIN app_entry_document_operations m ON m.operation_id=sm.operation_id WHERE c.tournament_id=? ORDER BY c.version DESC LIMIT 20`,b.tournamentId),q(db,'SELECT COALESCE(MAX(version),0) AS version FROM app_entry_originals WHERE tournament_id=?',b.tournamentId),q(db,'SELECT s.revision,s.copy_version AS copyVersion,s.action,s.reason,o.at_raw AS at FROM app_entry_submission_marks s JOIN app_entry_document_operations o USING(operation_id) WHERE s.tournament_id=? ORDER BY s.revision DESC LIMIT 100',b.tournamentId)]);
  // Only compare the latest prepared and latest marked copy. Never return the
  // live export snapshot (including personal details) in a list response.
  const latest=rows[0],submitted=rows.find(r=>r.submittedAt),hashes=new Map();
  for(const row of [latest,submitted].filter(Boolean))if(!hashes.has(row.associationYear)){
   try{const s=await readEntryExport({db,verifiedLineSubject:sub,body:{tournamentId:b.tournamentId,associationYear:row.associationYear},now});hashes.set(row.associationYear,s.warnings.length?null:await entrySnapshotHash(s));}catch{hashes.set(row.associationYear,null);}
  }
  const originalVersion=originals[0].version;
  return {copies:rows.map(({snapshotHash,...r})=>({...r,comparison:r.version!==latest?.version&&r.version!==submitted?.version?'not_checked':!hashes.get(r.associationYear)?'unknown':hashes.get(r.associationYear)!==snapshotHash||r.originalVersion!==null&&r.originalVersion!==originalVersion?'changed':r.originalVersion===null&&originalVersion>0?'unknown':'current'})),latestOriginalVersion:originalVersion,latestSubmittedVersion:submitted?.version??0,submissionRevision:history[0]?.revision??0,submissionHistory:history};
 }
 if(shape(b,['mode','tournamentId'])&&['original-list','guidance-original-list'].includes(b.mode)&&id(b.tournamentId)){
  const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT c.version,c.content_hash AS contentHash,c.size_bytes AS sizeBytes,o.at_raw AS createdAt FROM '+originalTable(b.mode==='guidance-original-list')+' c JOIN app_entry_document_operations o USING(operation_id) WHERE c.tournament_id=? ORDER BY c.version DESC LIMIT 10',b.tournamentId)]);return {originals:rows};
 }
 if(shape(b,['mode','tournamentId','version'])&&['original','guidance-original'].includes(b.mode)&&id(b.tournamentId)&&ver(b.version)&&b.version>0){
  const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT file_base64 AS fileBase64,content_hash AS contentHash,size_bytes AS sizeBytes FROM '+originalTable(b.mode==='guidance-original')+' WHERE tournament_id=? AND version=?',b.tournamentId,b.version)]);if(rows.length!==1)fail('not_found');const row=rows[0],bytes=(b.mode==='guidance-original'?guidanceBytes:submissionBytes)(row.fileBase64);if(bytes.length!==row.sizeBytes||await digest(bytes)!==row.contentHash)fail('unavailable');return row;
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
 }else if(shape(b,['mode','operationId','expectedVersion','tournamentId','tournamentVersion','reviewed','layout','templateBase64'])&&b.mode==='registration-layout'&&id(b.tournamentId)){
  if(b.reviewed!==true||!ver(b.tournamentVersion)||b.tournamentVersion<1||version>20)fail('invalid_input','ENTRY_REGISTRATION_REVIEW');
  const key=await entryRegistrationLayoutKey(b.tournamentId),bytes=submissionBytes(b.templateBase64),contentHash=await digest(bytes);
  const [,ts,cs,ls,os]=await batch(db,[auth(db,sub,actor),q(db,'SELECT version FROM app_entry_tournaments WHERE tournament_id=?',b.tournamentId),q(db,'SELECT category_id,name,player_count,gender_rule,ranks_json,fields_json FROM app_entry_categories WHERE tournament_id=? ORDER BY category_id',b.tournamentId),q(db,'SELECT COALESCE(MAX(version),0) AS version FROM app_entry_shared_layouts WHERE template_hash=?',key),q(db,'SELECT version,content_hash FROM app_entry_originals WHERE tournament_id=? ORDER BY version DESC LIMIT 1',b.tournamentId)]);
  if(ts[0]?.version!==b.tournamentVersion||ls[0]?.version!==b.expectedVersion||os[0]&&os[0].content_hash!==contentHash)fail('conflict','ENTRY_STALE');
  const cats=cs.map(c=>({id:c.category_id,name:c.name,playerCount:c.player_count,genderRule:c.gender_rule,ranks:JSON.parse(c.ranks_json),fields:JSON.parse(c.fields_json)}));
  const normalized=normalizeEntryRegistrationLayout(b.layout,cats);if(!normalized||normalized.templateHash!==contentHash||!cats.length)fail('invalid_input','ENTRY_REGISTRATION_LAYOUT');await validateRegistrationWorkbook(b.templateBase64,normalized);
  ss.push(guard(db,'EXISTS(SELECT 1 FROM app_entry_tournaments WHERE tournament_id=? AND version=?) AND (SELECT COALESCE(MAX(version),0) FROM app_entry_shared_layouts WHERE template_hash=?)=? AND (SELECT COALESCE(MAX(version),0) FROM app_entry_originals WHERE tournament_id=?)=? AND (SELECT COUNT(*) FROM app_entry_shared_layouts)<500',b.tournamentId,b.tournamentVersion,key,b.expectedVersion,b.tournamentId,os[0]?.version??0));
  insert=q(db,'INSERT INTO app_entry_shared_layouts VALUES(?,?,?,?)',key,version,b.operationId,JSON.stringify(normalized));Object.assign(response,{tournamentId:b.tournamentId,templateHash:contentHash});
 }else if(shape(b,['mode','operationId','expectedVersion','tournamentId','fileBase64'])&&['original','guidance-original'].includes(b.mode)&&id(b.tournamentId)){
  const guidance=b.mode==='guidance-original',table=originalTable(guidance),bytes=(guidance?guidanceBytes:submissionBytes)(b.fileBase64),contentHash=await digest(bytes);if(version>10)fail('conflict','ENTRY_DOCUMENT_LIMIT');
  const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT version,content_hash FROM '+table+' WHERE tournament_id=? ORDER BY version DESC LIMIT 1',b.tournamentId)]);if((rows[0]?.version??0)!==b.expectedVersion)fail('conflict','ENTRY_STALE');if(rows[0]?.content_hash===contentHash)fail('conflict','ENTRY_ORIGINAL_EXISTS');
  ss.push(guard(db,'EXISTS(SELECT 1 FROM app_entry_tournaments WHERE tournament_id=?) AND (SELECT COALESCE(MAX(version),0) FROM '+table+' WHERE tournament_id=?)=? AND (SELECT COUNT(*) FROM '+table+')<100',b.tournamentId,b.tournamentId,b.expectedVersion));
  insert=q(db,'INSERT INTO '+table+' VALUES(?,?,?,?,?,?)',b.tournamentId,version,b.operationId,contentHash,b.fileBase64,bytes.length);Object.assign(response,{tournamentId:b.tournamentId,contentHash,sizeBytes:bytes.length});
 }else if((shape(b,['mode','operationId','expectedVersion','tournamentId','copyVersion','contentHash'])&&b.mode==='submitted'||shape(b,['mode','operationId','expectedVersion','tournamentId','copyVersion','contentHash','reason'])&&b.mode==='submission-correction')&&id(b.tournamentId)&&ver(b.copyVersion)&&b.copyVersion>0&&hashOk(b.contentHash)){
  const correction=b.mode==='submission-correction',reason=correction&&typeof b.reason==='string'?b.reason.trim():'';
  if(correction&&!text(reason,300))fail('invalid_input','ENTRY_REASON_REQUIRED');
  if(version>100)fail('conflict','ENTRY_DOCUMENT_LIMIT');
  const action=correction?'corrected':'submitted',latestAction=correction?'submitted':'corrected';
  const stateSql=`SELECT COALESCE(MAX(revision),0) AS revision FROM app_entry_submission_marks WHERE tournament_id=?`;
  const actionSql=`SELECT COALESCE((SELECT action FROM app_entry_submission_marks WHERE tournament_id=? AND copy_version=? ORDER BY revision DESC LIMIT 1),'corrected') AS action`;
  const latestSql=`SELECT COALESCE(MAX(s.copy_version),0) AS version FROM app_entry_submission_marks s WHERE s.tournament_id=? AND s.action='submitted' AND s.revision=(SELECT MAX(z.revision) FROM app_entry_submission_marks z WHERE z.tournament_id=s.tournament_id AND z.copy_version=s.copy_version)`;
  const [,rows,copies,actions,latest]=await batch(db,[auth(db,sub,actor),q(db,stateSql,b.tournamentId),q(db,'SELECT '+(correction?'content_hash':'content_hash,file_base64,size_bytes')+' FROM app_entry_submission_copies WHERE tournament_id=? AND version=?',b.tournamentId,b.copyVersion),q(db,actionSql,b.tournamentId,b.copyVersion),q(db,latestSql,b.tournamentId)]);
  if(rows[0]?.revision!==b.expectedVersion||actions[0]?.action!==latestAction||!correction&&b.copyVersion<=latest[0]?.version||copies[0]?.content_hash!==b.contentHash)fail('conflict','ENTRY_STALE');
  // Corrections affect only the submitted assertion, never the saved file.
  if(!correction){const bytes=submissionBytes(copies[0].file_base64);if(bytes.length!==copies[0].size_bytes||await digest(bytes)!==b.contentHash)fail('unavailable');}
  ss.push(guard(db,'('+stateSql+')=? AND EXISTS(SELECT 1 FROM app_entry_submission_copies WHERE tournament_id=? AND version=? AND content_hash=?) AND ('+actionSql+')=?',b.tournamentId,b.expectedVersion,b.tournamentId,b.copyVersion,b.contentHash,b.tournamentId,b.copyVersion,latestAction));
  insert=q(db,'INSERT INTO app_entry_submission_marks(tournament_id,copy_version,revision,action,reason,operation_id) VALUES(?,?,?,?,?,?)',b.tournamentId,b.copyVersion,version,action,reason,b.operationId);Object.assign(response,{version:b.copyVersion,submissionRevision:version,tournamentId:b.tournamentId,contentHash:b.contentHash,...(correction?{correctedAt:at}:{submittedAt:at})});
 }else if((shape(b,['mode','operationId','expectedVersion','tournamentId','associationYear','snapshotHash','fileBase64',...(Object.hasOwn(b,'registrationVersion')?['registrationVersion']:[])])||shape(b,['mode','operationId','expectedVersion','tournamentId','associationYear','snapshotHash','fileBase64','originalVersion','originalHash',...(Object.hasOwn(b,'registrationVersion')?['registrationVersion']:[])]))&&b.mode==='copy'&&id(b.tournamentId)&&hashOk(b.snapshotHash)){
  const key=await entryRegistrationLayoutKey(b.tournamentId);const [,ls]=await batch(db,[auth(db,sub,actor),q(db,'SELECT COALESCE(MAX(version),0) AS version FROM app_entry_shared_layouts WHERE template_hash=?',key)]);const current=ls[0]?.version;if(current!==(b.registrationVersion??0)||!ver(current))fail('conflict','ENTRY_STALE');ss.push(guard(db,'(SELECT COALESCE(MAX(version),0) FROM app_entry_shared_layouts WHERE template_hash=?)=?',key,current));
  if(Object.hasOwn(b,'originalVersion')){
   if(!ver(b.originalVersion)||b.originalVersion<1||!hashOk(b.originalHash))fail('invalid_input');
   const [,original]=await batch(db,[auth(db,sub,actor),q(db,'SELECT content_hash FROM app_entry_originals WHERE tournament_id=? AND version=?',b.tournamentId,b.originalVersion)]);if(original[0]?.content_hash!==b.originalHash)fail('conflict','ENTRY_STALE');
   ss.push(guard(db,'EXISTS(SELECT 1 FROM app_entry_originals WHERE tournament_id=? AND version=? AND content_hash=?)',b.tournamentId,b.originalVersion,b.originalHash));link=q(db,'INSERT INTO app_entry_copy_originals VALUES(?,?,?)',b.tournamentId,version,b.originalVersion);response.originalVersion=b.originalVersion;
  }
  if(version>20)fail('conflict','ENTRY_DOCUMENT_LIMIT');const bytes=submissionBytes(b.fileBase64),proof={},snap=await readEntryExport({db,verifiedLineSubject:sub,body:{tournamentId:b.tournamentId,associationYear:b.associationYear},now,archiveProof:proof});if(!snap.applications.length||snap.warnings.length||await entrySnapshotHash(snap)!==b.snapshotHash)fail('conflict','ENTRY_STALE');const [,rows]=await batch(db,[auth(db,sub,actor),q(db,'SELECT COALESCE(MAX(version),0) AS version FROM app_entry_submission_copies WHERE tournament_id=?',b.tournamentId)]);if(rows[0]?.version!==b.expectedVersion)fail('conflict','ENTRY_STALE');ss.push(...proof.guards,guard(db,'(SELECT COALESCE(MAX(version),0) FROM app_entry_submission_copies WHERE tournament_id=?)=? AND (SELECT COUNT(*) FROM app_entry_submission_copies)<200',b.tournamentId,b.expectedVersion));const contentHash=await digest(bytes);insert=q(db,'INSERT INTO app_entry_submission_copies VALUES(?,?,?,?,?,?,?,?,?)',b.tournamentId,version,b.operationId,b.associationYear,b.snapshotHash,contentHash,b.fileBase64,bytes.length,snap.applications.length);Object.assign(response,{tournamentId:b.tournamentId,contentHash,sizeBytes:bytes.length});
 }else fail('invalid_input');
 ss.push(q(db,'INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)',b.operationId,actor,h,encodeEntryReceipt(response),at),insert);if(link)ss.push(link);
 try{await batch(db,ss);return response}catch{let rows;try{[,rows]=await batch(db,[auth(db,sub,actor),receipt(db,b.operationId)])}catch{fail('result_unknown')}return prior(rows,actor,h)??fail('result_unknown');}
}
