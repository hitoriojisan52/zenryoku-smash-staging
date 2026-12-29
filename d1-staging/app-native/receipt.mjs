import {effectiveDutySql} from './effective-role.mjs';
import {receiptRecoveryPendingFree,receiptRecoveryTerminalSql,receiptRecoverySchemaMatches,receiptCloseSchemaMatches} from './receipt-recovery-policy.mjs';
/** Candidate only: native D1 + separately authenticated approved Drive adapter.
 * No routes mounted; no external write until D1 claim commits.
 */
import {ScheduleWriteError,appNativeHashRequest} from './schedule-add.mjs';
import {ledgerEpoch,ledgerReadFence,ledgerMetadataPlan} from './ledger-integrity.mjs';
const fail=(c,detail)=>{throw new ScheduleWriteError(c,detail);};
const receiptReason=e=>['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION','RECEIPT_CHECK'].includes(e?.receiptReason)?e.receiptReason:undefined;
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('RECEIPT_GUARD_FAILED','$.ok') END AS authorized",...v);
const roles=db=>"(m.is_admin=1 OR "+effectiveDutySql(db.pinAuthorityEnabled===true)+")";
const exact=(b,keys)=>{if(!b||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,110}$/.test(x);
const op=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const fileId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{15,150}$/.test(x);
const version=x=>Number.isSafeInteger(x)&&x>=0&&x<Number.MAX_SAFE_INTEGER;
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const done=data=>({ok:true,data});
const extensions={'application/pdf':/\.pdf$/i,'image/png':/\.png$/i,'image/jpeg':/\.jpe?g$/i,'image/webp':/\.webp$/i};
const sha=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
export async function normalizeReceipt(b){
 const mime=b.mimeType,name=typeof b.fileName==='string'?b.fileName.replace(/[^\w.\-\u3040-\u30ff\u3400-\u9fff]/g,'_').slice(0,90):'';
 if(!Object.hasOwn(extensions,mime)||!extensions[mime].test(name)||typeof b.base64!=='string'||b.base64.length<8||b.base64.length>2000000||b.base64.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.base64))fail('invalid_input');
 let bytes;try{const raw=atob(b.base64);if(btoa(raw)!==b.base64)fail('invalid_input');bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));}catch{fail('invalid_input');}
 if(bytes.length<5||bytes.length>1500000)fail('invalid_input');
 const head=Array.from(bytes.slice(0,12)),sig=head.join(',');
 if(!(mime==='application/pdf'&&sig.startsWith('37,80,68,70,45')||mime==='image/png'&&head.slice(0,4).join(',')==='137,80,78,71'||mime==='image/jpeg'&&head.slice(0,3).join(',')==='255,216,255'||mime==='image/webp'&&head.slice(0,4).join(',')==='82,73,70,70'&&head.slice(8,12).join(',')==='87,69,66,80'))fail('invalid_input');
 return {fileName:name,mimeType:mime,size:bytes.length,sha256:await sha(bytes)};
}
async function actor(db,sub){
 if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))fail('forbidden');
 const m=await q(db,"SELECT m.member_id FROM members m WHERE m.line_user_id=? AND m.active=1 AND "+roles(db),sub).first();
 if(!m?.member_id)fail('forbidden');return m.member_id;
}
const auth=(db,sub,member)=>guard(db,"EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND "+roles(db)+") AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)",member,sub);
async function batch(db,stmts,write=false){
 let a;try{a=await db.batch(stmts);}catch{fail(write?'result_unknown':'unavailable');}
 if(!Array.isArray(a)||a.length!==stmts.length||a.some(x=>x?.success!==true||x.results?.some(y=>Object.hasOwn(y,'authorized')&&y.authorized!==1)))fail(write?'result_unknown':'unavailable');return a.map(x=>x.results);
}
const audit=(db,k)=>q(db,"SELECT operation_id,operation,actor_member_id,target_id,result_json,timestamp_raw FROM operation_audit WHERE operation_id=?",k);
const row=(db,k)=>q(db,"SELECT row_id,kind,status,version,receipt_file_id FROM ledger_rows WHERE row_id=?",k);
const allowedRow=r=>r&&['practice','reimbursement'].includes(r.kind);
const json=x=>{try{return JSON.parse(x.result_json);}catch{fail('conflict');}};
export const receiptPendingFree=receiptRecoveryPendingFree;
const trashPendingFree="NOT EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='receipt.trash.claim' AND c.target_id=? AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE a.operation_id=json_extract(c.result_json,'$.terminalId') AND a.operation='receipt.trash.done' AND a.target_id=c.target_id AND json_extract(a.result_json,'$.claimId')=c.operation_id AND json_extract(a.result_json,'$.requestHash')=json_extract(c.result_json,'$.requestHash')))";
const writeAudit=(db,k,kind,member,now,target,value)=>q(db,"INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)",k,kind,member,now.toISOString(),target,JSON.stringify(value));
const sameMeta=(a,b)=>a&&a.fileName===b.fileName&&a.mimeType===b.mimeType&&a.size===b.size&&a.sha256===b.sha256;
function checkClaim(c,member,b,hash,terminal){
 if(!c||c.operation!=='receipt.claim'||c.actor_member_id!==member||c.target_id!==b.rowId)fail('conflict');
 const v=json(c);if(v.requestHash!==hash||v.terminalId!==terminal||v.version!==b.expectedVersion)fail('conflict');return v;
}
function checkTerminal(a,c,member,b){
 if(!a||a.operation!=='receipt.attach'||a.actor_member_id!==member||a.target_id!==b.rowId)fail('result_unknown');
 const v=json(a);if(v.claimId!==b.operationId||v.requestHash!==c.requestHash||!fileId(v.fileId)||!sameMeta(v.meta,c.meta)||v.response?.rowId!==b.rowId||v.response.version!==b.expectedVersion+1||v.response.receiptAttached!==true||v.oldFileId!==c.oldFileId||v.response.replaced!==!!c.oldFileId)fail('result_unknown');
 return v.response;
}
async function verifyFile(store,claim,fid,verifiedFile){
 if(!fileId(fid))fail('result_unknown');
 let f,meta;try{f=verifiedFile===undefined?await store.read({marker:claim.marker,fileId:fid}):verifiedFile;meta=await normalizeReceipt(f);}catch(e){fail('result_unknown',receiptReason(e));}
 if(f.fileId!==fid||f.marker!==claim.marker||f.folderVerified!==true||!sameMeta(meta,claim.meta))fail('result_unknown');
 return f;
}
// Durable audit protection must be installed before any external request.
const receiptGuardNames=['tr_native_receipt_audit_update','tr_native_receipt_audit_delete','tr_native_receipt_pending_update','tr_native_receipt_pending_delete','tr_native_receipt_ledger_delete_update','tr_native_receipt_ledger_delete_delete'];
const schemaGuard="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name IN ("+receiptGuardNames.map(x=>"'"+x+"'").join(',')+"))="+receiptGuardNames.length;
async function requireReceiptGuards(db){
 const x=await q(db,'SELECT ('+schemaGuard+') AS ok').first();
 if(x?.ok!==1)fail('unavailable');
}
// V1 remains supported. V2 marker cannot be submitted to the legacy GAS create.
const noSaveReasons=['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION'];
const validClaimMarker=c=>c.protocol===2?/^RV2-[a-f0-9]{64}$/.test(c.marker||'')&&c.terminalId==='RA-'+c.marker.slice(4):c.protocol===undefined&&hex(c.marker)&&c.terminalId==='RA-'+c.marker;
const makeMarker=async(key,operationId,hash,v2)=>v2?'RV2-'+await appNativeHashRequest(key,['receipt.drive.v2',operationId,hash]):await appNativeHashRequest(key,['receipt.drive',operationId,hash]);
export async function receiptClaimIdentity(key,a,c){
 return validClaimMarker(c)&&await appNativeHashRequest(key,['receipt.claim',a.actor_member_id,a.target_id,c.version,c.meta])===c.requestHash&&await makeMarker(key,a.operation_id,c.requestHash,c.protocol===2)===c.marker;
}
const abortHash=(key,a,c,v)=>appNativeHashRequest(key,['receipt.abort.v2',a.operation_id,a.actor_member_id,a.target_id,c.terminalId,c.version,c.oldFileId,c.requestHash,c.marker,v.reason,v.proofMac]);
const notSaved=(a,c,v)=>({status:'not_saved',operationId:a.operation_id,rowId:a.target_id,expectedVersion:c.version,reason:v.reason});
async function checkAbort(a,c,t,key){
 if(c.protocol!==2||!t||t.operation!=='receipt.abort'||t.operation_id!==c.terminalId||t.actor_member_id!==a.actor_member_id||t.target_id!==a.target_id||!Number.isFinite(Date.parse(t.timestamp_raw))||!Number.isFinite(Date.parse(a.timestamp_raw))||Date.parse(t.timestamp_raw)<Date.parse(a.timestamp_raw))fail('result_unknown');
 let v;try{v=json(t);exact(v,['protocol','status','claimId','requestHash','marker','version','oldFileId','reason','proofMac','resultHash']);}catch{fail('result_unknown');}
 if(v.protocol!==2||v.status!=='not_saved'||v.claimId!==a.operation_id||v.requestHash!==c.requestHash||v.marker!==c.marker||v.version!==c.version||v.oldFileId!==c.oldFileId||!noSaveReasons.includes(v.reason)||!hex(v.proofMac)||!hex(v.resultHash)||!await receiptClaimIdentity(key,a,c)||await abortHash(key,a,c,v)!==v.resultHash)fail('result_unknown');
 return notSaved(a,c,v);
}
const closeReason='ADMIN_CLOSE_NO_FILE_OBSERVED';
const closeHash=(key,a,c,admin,v)=>appNativeHashRequest(key,['receipt.close.v1',a.operation_id,a.actor_member_id,a.target_id,c.terminalId,c.version,c.oldFileId,c.requestHash,c.marker,admin,v.reason,v.proofMac]);
const closed=(a,c)=>({status:'closed_unknown',operationId:a.operation_id,rowId:a.target_id,expectedVersion:c.version});
async function checkClose(a,c,t,key){
 if(c.protocol!==undefined||!t||t.operation!=='receipt.close'||t.operation_id!==c.terminalId||!id(t.actor_member_id)||t.target_id!==a.target_id||!Number.isFinite(Date.parse(t.timestamp_raw))||!Number.isFinite(Date.parse(a.timestamp_raw))||Date.parse(t.timestamp_raw)<Date.parse(a.timestamp_raw))fail('result_unknown');
 let v;try{v=json(t);exact(v,['protocol','status','claimId','originalActor','requestHash','marker','version','oldFileId','reason','proofMac','resultHash']);}catch{fail('result_unknown');}
 if(v.protocol!==1||v.status!=='closed_unknown'||v.claimId!==a.operation_id||v.originalActor!==a.actor_member_id||v.requestHash!==c.requestHash||v.marker!==c.marker||v.version!==c.version||v.oldFileId!==c.oldFileId||v.reason!==closeReason||!hex(v.proofMac)||!hex(v.resultHash)||!await receiptClaimIdentity(key,a,c)||await closeHash(key,a,c,t.actor_member_id,v)!==v.resultHash)fail('result_unknown');
 return closed(a,c);
}
async function requireCloseGuards(db){
 const v=await q(db,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'").all();
 if(v?.success!==true||!receiptCloseSchemaMatches(v.results))fail('unavailable');
}
async function requireRecoveryGuards(db){
 const v=await q(db,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'").all();
 if(v?.success!==true||!receiptRecoverySchemaMatches(v.results))fail('unavailable');
}
async function finishNoSave({db,sub,member,now,key,store,a,c,proof}){
 if(a.actor_member_id!==member||c.protocol!==2||!await receiptClaimIdentity(key,a,c)||!store?.verifyNoSaveProof||!await store.verifyNoSaveProof({marker:c.marker,requestHash:c.requestHash},proof)||!noSaveReasons.includes(proof.reason))fail('result_unknown');
 await requireRecoveryGuards(db);
 const v={protocol:2,status:'not_saved',claimId:a.operation_id,requestHash:c.requestHash,marker:c.marker,version:c.version,oldFileId:c.oldFileId,reason:proof.reason,proofMac:proof.proofMac};
 v.resultHash=await abortHash(key,a,c,v);
 // Same actor, current session and immutable claim; no update to ledger,
 // no file operation, no auto-resend. Unknown audit commit stays unknown.
 await batch(db,[auth(db,sub,member),guard(db,"EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND operation='receipt.claim' AND actor_member_id=? AND target_id=? AND result_json=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=? AND kind IN ('practice','reimbursement') AND status='open' AND version=? AND receipt_file_id=?) AND "+trashPendingFree,a.operation_id,member,a.target_id,a.result_json,c.terminalId,a.target_id,c.version,c.oldFileId,a.target_id),writeAudit(db,c.terminalId,'receipt.abort',member,now,a.target_id,v),guard(db,'changes()=1')],true);
 return notSaved(a,c,v);
}
// Stage-only read route, called before the browser creates its local upload
// journal. A successful precheck is not permission to bypass upload's CAS,
// role check, immutable claim, or fresh GAS ACL validation.
export async function preflightReceipt({db,verifiedLineSubject:sub,body:b,store,receiptRecoveryV2=false}={}){
 exact(b,['rowId','expectedVersion']);
 if(!id(b.rowId)||!version(b.expectedVersion)||!store?.probe)fail('invalid_input');
 const member=await actor(db,sub);await requireReceiptGuards(db);
 const r=await row(db,b.rowId).first();
 if(!allowedRow(r))fail('conflict','RECEIPT_ROW');
 if(r.status!=='open')fail('conflict','FINANCE_CONFIRMED');
 if(r.version!==b.expectedVersion)fail('conflict','VERSION_CHANGED');
 if(receiptRecoveryV2){const pending=await q(db,'SELECT ('+receiptPendingFree+') AS free',b.rowId).first();if(pending?.free===0)fail('conflict','RECEIPT_PENDING');if(pending?.free!==1)fail('unavailable');}
 const unchanged=()=>guard(db,"EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=? AND kind IN ('practice','reimbursement') AND status='open' AND version=? AND receipt_file_id=?) AND "+receiptPendingFree+" AND "+trashPendingFree,b.rowId,r.version,r.receipt_file_id,b.rowId,b.rowId);
 await batch(db,[auth(db,sub,member),unchanged()]);
 let proof;
 if(receiptRecoveryV2){await requireRecoveryGuards(db);try{proof=await store.probeV2();}catch(e){fail('unavailable',receiptReason(e));}if(proof?.ready!==true||proof.protocol!==2)fail('unavailable','RECEIPT_CHECK');}
 else{try{proof=await store.probe();}catch(e){fail('unavailable',receiptReason(e));}if(proof?.ready!==true||proof.storage!=='approved-receipt-folder'||proof.revision!=='receipt-management-v3'||proof.trashSupported!==true)fail('unavailable','RECEIPT_CHECK');}
 await batch(db,[auth(db,sub,member),unchanged()]);
 return done({readOnly:true,ready:true,rowId:b.rowId,version:r.version});
}
export async function uploadReceipt({db,verifiedLineSubject:sub,body:b,now,auditHmacKey,store,receiptRecoveryV2=false}={}){
 exact(b,['operationId','rowId','expectedVersion','fileName','mimeType','base64']);
 if(!op(b.operationId)||!id(b.rowId)||!version(b.expectedVersion)||!store?.create||!store?.read)fail('invalid_input');
 const member=await actor(db,sub),meta=await normalizeReceipt(b);await requireReceiptGuards(db);
 const hash=await appNativeHashRequest(auditHmacKey,['receipt.claim',member,b.rowId,b.expectedVersion,meta]);
 const prior=await audit(db,b.operationId).first(),v2=prior?json(prior).protocol===2:receiptRecoveryV2;
 const marker=await makeMarker(auditHmacKey,b.operationId,hash,v2),terminalId='RA-'+(v2?marker.slice(4):marker);
 if(prior){
  const c=checkClaim(prior,member,b,hash,terminalId),t=await audit(db,terminalId).first();
  if(!await receiptClaimIdentity(auditHmacKey,prior,c))fail('result_unknown');
  const replay=t?.operation==='receipt.abort'?await checkAbort(prior,c,t,auditHmacKey):t?.operation==='receipt.close'?await checkClose(prior,c,t,auditHmacKey):checkTerminal(t,c,member,b);
  await batch(db,[auth(db,sub,member)]);return done(replay);
 }
 const r=await row(db,b.rowId).first();
 if(!allowedRow(r))fail('conflict','RECEIPT_ROW');
 if(r.status!=='open')fail('conflict','FINANCE_CONFIRMED');
 if(r.version!==b.expectedVersion)fail('conflict','VERSION_CHANGED');
 await ledgerEpoch(db);
 const claim={...(v2?{protocol:2}:{}),requestHash:hash,marker,terminalId,meta,version:r.version,oldFileId:r.receipt_file_id};
 let history=null;
 if(v2){
  await requireRecoveryGuards(db);
  if(!store?.createV2||!store?.probeV2||!store?.verifyNoSaveProof)fail('unavailable');
  history=await verifyReceiptCustody(db,r,{auditHmacKey});
  let ready;try{ready=await store.probeV2();}catch(e){fail('unavailable',receiptReason(e));}if(ready?.ready!==true||ready.protocol!==2)fail('unavailable','RECEIPT_CHECK');
 }
 // Commit exactly one claim before any external upload. Unknown claim result
 // never authorizes a remote request. A pending row blocks a fresh operation.
 await batch(db,[auth(db,sub,member),...await ledgerReadFence(db),guard(db,"EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=? AND kind IN ('practice','reimbursement') AND status='open' AND version=? AND receipt_file_id=?) AND "+receiptPendingFree+" AND "+trashPendingFree+" AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id IN (?,?))",b.rowId,r.version,r.receipt_file_id,b.rowId,b.rowId,b.operationId,terminalId),
  ...(history?[custodyGuard(db,b.rowId,history.raw)]:[]),writeAudit(db,b.operationId,'receipt.claim',member,now,b.rowId,claim),guard(db,'changes()=1')],true);
 let result;try{result=v2?await store.createV2({marker,requestHash:hash,...meta,base64:b.base64}):await store.create({marker,...meta,base64:b.base64});}catch(e){fail('result_unknown',receiptReason(e));}
 if(v2&&result?.status==='not_saved')return done(await finishNoSave({db,sub,member,now,key:auditHmacKey,store,a:{operation_id:b.operationId,operation:'receipt.claim',actor_member_id:member,target_id:b.rowId,result_json:JSON.stringify(claim),timestamp_raw:now.toISOString()},c:claim,proof:result}));
 const f=await verifyFile(store,claim,result?.fileId,result?.verifiedFile);
 if(f.fileId===r.receipt_file_id)fail('result_unknown');
 const response={rowId:b.rowId,version:r.version+1,receiptAttached:true,replaced:!!r.receipt_file_id};
 let ledgerProof;try{ledgerProof=await ledgerMetadataPlan(db,b.rowId,{receipt_file_id:f.fileId});}catch{fail('result_unknown');}
 // Recheck live session, role, exact row version and previous reference. Preserve
 // old file ID in immutable evidence. Never delete an external file on failure.
 await batch(db,[auth(db,sub,member),...ledgerProof.before,guard(db,"EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND operation='receipt.claim' AND actor_member_id=? AND target_id=? AND result_json=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? OR (operation='receipt.attach' AND json_extract(result_json,'$.fileId')=?))",b.operationId,member,b.rowId,JSON.stringify(claim),terminalId,f.fileId),
  writeAudit(db,terminalId,'receipt.attach',member,now,b.rowId,{claimId:b.operationId,requestHash:hash,meta,fileId:f.fileId,oldFileId:r.receipt_file_id,response}),guard(db,'changes()=1'),
  q(db,"UPDATE ledger_rows SET receipt_file_id=?,version=version+1 WHERE row_id=? AND kind IN ('practice','reimbursement') AND status='open' AND version=? AND receipt_file_id=?",f.fileId,b.rowId,r.version,r.receipt_file_id),guard(db,'changes()=1'),...ledgerProof.after],true);
 return done(response);
}
export async function readReceipt({db,verifiedLineSubject:sub,body:b,store}={}){
 exact(b,['rowId']);if(!id(b.rowId)||!store?.read)fail('invalid_input');
 const member=await actor(db,sub);await requireReceiptGuards(db);
 const [_,rows]=await batch(db,[auth(db,sub,member),row(db,b.rowId)]);
 const r=rows?.[0];if(!allowedRow(r)||!fileId(r.receipt_file_id))fail('not_found');
 const a=await q(db,"SELECT operation_id,actor_member_id,target_id,result_json FROM operation_audit WHERE operation='receipt.attach' AND target_id=? AND json_extract(result_json,'$.fileId')=?",b.rowId,r.receipt_file_id).all();
 if(a?.success!==true||a.results?.length!==1)fail('conflict');
 const t=a.results[0],v=json(t),claim=await audit(db,v.claimId).first(),c=json(claim||{});
 if(!claim||claim.operation!=='receipt.claim'||claim.actor_member_id!==t.actor_member_id||claim.target_id!==b.rowId||c.terminalId!==t.operation_id||c.requestHash!==v.requestHash||!validClaimMarker(c)||!sameMeta(c.meta,v.meta)||v.response?.receiptAttached!==true)fail('conflict');
 const f=await verifyFile(store,c,r.receipt_file_id);
 await batch(db,[auth(db,sub,member),guard(db,"EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=? AND receipt_file_id=?)",b.rowId,r.receipt_file_id)]);
 return done({rowId:b.rowId,fileName:c.meta.fileName,mimeType:c.meta.mimeType,base64:f.base64});
}

 // Stable row IDs survive in immutable operation audit even after a physical
 // ledger deletion. All historical file references must form one linear chain.
 export const receiptCustodySql="SELECT json_group_array(json_object('operation_id',operation_id,'operation',operation,'actor_member_id',actor_member_id,'target_id',target_id,'result_json',result_json,'timestamp_raw',timestamp_raw)) AS payload FROM (SELECT operation_id,operation,actor_member_id,target_id,result_json,timestamp_raw FROM operation_audit WHERE target_id=? AND operation IN ('receipt.claim','receipt.attach','receipt.abort','receipt.close','receipt.trash.claim','receipt.trash.done') ORDER BY operation_id)";
 export async function verifyReceiptCustody(db,ledger,{store,auditHmacKey,external=false,pendingClaim=null,legacyClosing=false}={}){
  const raw=(await q(db,receiptCustodySql,ledger.row_id).first())?.payload;
  if(typeof raw!=='string'||raw.length>512000)fail('conflict');
  let all;try{all=JSON.parse(raw);}catch{fail('conflict');}
  if(!Array.isArray(all)||all.length>400)fail('conflict');
  // For positive recovery only, validate the complete prior chain after
  // excluding exactly the authenticated, still-pending V2 claim. The
  // returned raw witness always includes it for the transaction CAS.
  if(pendingClaim){
   if(external||pendingClaim.operation!=='receipt.claim'||pendingClaim.target_id!==ledger.row_id||!Number.isFinite(Date.parse(pendingClaim.timestamp_raw)))fail('conflict');
   const p=json(pendingClaim),same=all.filter(x=>x.operation_id===pendingClaim.operation_id);
   if((legacyClosing?p.protocol!==undefined:p.protocol!==2)||!allowedRow(ledger)||ledger.status!=='open'||p.version!==ledger.version||p.oldFileId!==ledger.receipt_file_id||!await receiptClaimIdentity(auditHmacKey,pendingClaim,p)||same.length!==1||['operation','actor_member_id','target_id','result_json','timestamp_raw'].some(k=>same[0][k]!==pendingClaim[k])||all.some(x=>x.operation_id===p.terminalId||!Number.isFinite(Date.parse(x.timestamp_raw))||Date.parse(x.timestamp_raw)>Date.parse(pendingClaim.timestamp_raw)))fail('conflict');
   all=all.filter(x=>x.operation_id!==pendingClaim.operation_id);
  }
  if(!all.length){if(ledger.receipt_file_id)fail('conflict');return {raw,files:[],disposals:[]};}
  await requireReceiptGuards(db);
  const claims=all.filter(x=>x.operation==='receipt.claim'),terminals=all.filter(x=>x.operation==='receipt.attach'),aborts=all.filter(x=>x.operation==='receipt.abort'||x.operation==='receipt.close');
  if(!claims.length||claims.length>100||claims.length!==terminals.length+aborts.length||!allowedRow(ledger))fail('conflict');
  const matched=[],rejected=[];
  for(const claim of claims){
   const c=json(claim);
   if(!op(claim.operation_id)||!id(claim.actor_member_id)||claim.target_id!==ledger.row_id||!version(c.version)||!hex(c.requestHash)||!validClaimMarker(c)||!c.meta||typeof c.meta.fileName!=='string'||!Object.hasOwn(extensions,c.meta.mimeType)||!Number.isSafeInteger(c.meta.size)||c.meta.size<5||c.meta.size>1500000||!hex(c.meta.sha256)||!(c.oldFileId===''||fileId(c.oldFileId)))fail('conflict');
   if(!await receiptClaimIdentity(auditHmacKey,claim,c))fail('conflict');
   const terminalsFor=[...terminals,...aborts].filter(x=>x.operation_id===c.terminalId);if(terminalsFor.length!==1)fail('conflict');
   if(terminalsFor[0].operation==='receipt.abort'||terminalsFor[0].operation==='receipt.close'){if(terminalsFor[0].operation==='receipt.close')await checkClose(claim,c,terminalsFor[0],auditHmacKey);else await checkAbort(claim,c,terminalsFor[0],auditHmacKey);rejected.push({claim,c,a:terminalsFor[0]});continue;}
   const a=terminalsFor[0],v=json(a);
   checkTerminal(a,c,claim.actor_member_id,{operationId:claim.operation_id,rowId:ledger.row_id,expectedVersion:c.version});
   if(v.fileId===c.oldFileId||a.timestamp_raw<claim.timestamp_raw)fail('conflict');
   matched.push({claim,c,a,v});
  }
  matched.sort((a,b)=>a.c.version-b.c.version);
  const seen=new Set();let previous='',versionBefore=-1;
  for(const {c,v} of matched){
   if(c.version<=versionBefore||c.oldFileId!==previous||seen.has(v.fileId)||c.version+1>ledger.version)fail('conflict');
   seen.add(v.fileId);previous=v.fileId;versionBefore=c.version;
  }
  if(previous!==ledger.receipt_file_id||seen.size!==terminals.length||rejected.length!==aborts.length||new Set(rejected.map(x=>x.a.operation_id)).size!==aborts.length)fail('conflict');
  for(const {c,a} of rejected){const preceding=matched.filter(x=>x.c.version<c.version).at(-1),sameOrLater=matched.find(x=>x.c.version>=c.version);if(c.version>ledger.version||c.oldFileId!==(preceding?.v.fileId??'')||preceding&&Date.parse(a.timestamp_raw)<Date.parse(preceding.a.timestamp_raw)||sameOrLater&&Date.parse(a.timestamp_raw)>Date.parse(sameOrLater.claim.timestamp_raw))fail('conflict');}
  const disposals=await validateTrashHistory(all,matched,ledger,auditHmacKey);
  if(disposals.length)await requireTrashGuards(db);
  if(external){
   if(disposals.some(x=>x.status==='pending'))fail('conflict','RECEIPT_TRASH_PENDING');
   const removed=new Set(disposals.filter(x=>x.status==='trashed').map(x=>x.fileId));
   for(const {c,v} of matched)if(!removed.has(v.fileId)){if(!store?.read)fail('conflict');await verifyFile(store,c,v.fileId);}
  }
  return {raw,disposals,files:matched.map(({claim,c,a,v})=>({claimId:claim.operation_id,terminalId:a.operation_id,fileId:v.fileId,oldFileId:c.oldFileId,sha256:c.meta.sha256,mimeType:c.meta.mimeType,size:c.meta.size,version:c.version+1}))};
 }
// Only the original authenticated V2 operation is completed. This never
// creates, deletes, replaces, or moves a Drive file. The existing attach
// terminal is immutable and retains the original actor and request hash.
async function finishStored({db,sub,member,now,key,store,a,c,proof}){
 if(a.actor_member_id!==member||c.protocol!==2||!now||!Number.isFinite(Date.parse(a.timestamp_raw))||now.getTime()<Date.parse(a.timestamp_raw)||!await receiptClaimIdentity(key,a,c)||!store?.verifyStoredProof||!await store.verifyStoredProof({marker:c.marker,requestHash:c.requestHash},proof)||!sameMeta(proof.meta,c.meta))fail('result_unknown');
 const f=await verifyFile(store,c,proof.verifiedFile.fileId,proof.verifiedFile),r=await row(db,a.target_id).first();
 if(!allowedRow(r)||r.status!=='open'||r.version!==c.version||r.receipt_file_id!==c.oldFileId||f.fileId===c.oldFileId)fail('result_unknown');
 const history=await verifyReceiptCustody(db,r,{auditHmacKey:key,pendingClaim:a});
 if(history.disposals.some(x=>x.status==='pending'))fail('result_unknown');
 const response={rowId:a.target_id,version:c.version+1,receiptAttached:true,replaced:!!c.oldFileId};
 let ledgerProof;try{ledgerProof=await ledgerMetadataPlan(db,a.target_id,{receipt_file_id:f.fileId});}catch{fail('result_unknown');}
 await batch(db,[auth(db,sub,member),...ledgerProof.before,custodyGuard(db,a.target_id,history.raw),guard(db,"EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND operation='receipt.claim' AND actor_member_id=? AND target_id=? AND result_json=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? OR (operation='receipt.attach' AND json_extract(result_json,'$.fileId')=?)) AND NOT EXISTS(SELECT 1 FROM ledger_rows WHERE receipt_file_id=?) AND EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=? AND kind IN ('practice','reimbursement') AND status='open' AND version=? AND receipt_file_id=?) AND "+trashPendingFree,a.operation_id,member,a.target_id,a.result_json,c.terminalId,f.fileId,f.fileId,a.target_id,c.version,c.oldFileId,a.target_id),
  writeAudit(db,c.terminalId,'receipt.attach',member,now,a.target_id,{claimId:a.operation_id,requestHash:c.requestHash,meta:c.meta,fileId:f.fileId,oldFileId:c.oldFileId,response}),guard(db,'changes()=1'),
  q(db,"UPDATE ledger_rows SET receipt_file_id=?,version=version+1 WHERE row_id=? AND kind IN ('practice','reimbursement') AND status='open' AND version=? AND receipt_file_id=?",f.fileId,a.target_id,c.version,c.oldFileId),guard(db,'changes()=1'),...ledgerProof.after],true);
 return response;
}
 export async function lookupReceipt({db,verifiedLineSubject:sub,body:b,auditHmacKey,store,now,receiptRecoveryV2=false}={}){
  const readOnly=b?.readOnly===true;
  exact(b,['operationId','rowId','expectedVersion',...(readOnly?['readOnly']:[])]);if(!op(b.operationId)||!id(b.rowId)||!version(b.expectedVersion)||readOnly&&!receiptRecoveryV2)fail('invalid_input');
  const member=await actor(db,sub);await requireReceiptGuards(db);
  if(readOnly)await requireRecoveryGuards(db);
  const c=await audit(db,b.operationId).first();
  // Do not disclose whether another actor's operation exists.
  // Absence of a matching claim is not proof of no save.
  if(!c||c.operation!=='receipt.claim'||c.actor_member_id!==member||c.target_id!==b.rowId){
   if(readOnly){await batch(db,[auth(db,sub,member)]);return done({status:'no_matching_claim'});}
   return done({status:'unknown'});
  }
  const v=json(c);if(v.version!==b.expectedVersion||!validClaimMarker(v)||readOnly&&!await receiptClaimIdentity(auditHmacKey,c,v))return done({status:'unknown'});
  const a=await audit(db,v.terminalId).first();
  if(!a){
   if(readOnly){await batch(db,[auth(db,sub,member)]);return done({status:'pending'});}
   if(!receiptRecoveryV2||v.protocol!==2||!store?.observeV2||!now||!await receiptClaimIdentity(auditHmacKey,c,v))return done({status:'unknown'});
   await requireRecoveryGuards(db);
   let proof;try{proof=await store.observeV2({marker:v.marker,requestHash:v.requestHash});}catch{return done({status:'unknown'});}
   if(proof?.status==='stored')return done({status:'committed',result:await finishStored({db,sub,member,now,key:auditHmacKey,store,a:c,c:v,proof})});
   if(proof?.status!=='not_saved')return done({status:'unknown'});
   return done(await finishNoSave({db,sub,member,now,key:auditHmacKey,store,a:c,c:v,proof}));
  }
  if(a.operation==='receipt.close'){const result=await checkClose(c,v,a,auditHmacKey);await batch(db,[auth(db,sub,member)]);return done(result);}
  if(a.operation==='receipt.abort'){const result=await checkAbort(c,v,a,auditHmacKey);await batch(db,[auth(db,sub,member)]);return done(result);}
  const result=checkTerminal(a,v,member,b);
  await batch(db,[auth(db,sub,member)]);
  return done({status:'committed',result});
 }

/** Admin-only read-only reconciliation. An observed absence is not proof of
 * no external write; a verified file is not permission to attach or delete.
 * Never return Drive IDs, markers, names, subjects, bytes or URLs. */
async function reviewAdmin(db,sub){
 if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))fail('forbidden');
 const m=await q(db,"SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1",sub).first();
 if(!m?.member_id)fail('forbidden');return m.member_id;
}
const reviewAuth=(db,sub,member)=>guard(db,"EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)",member,sub);
const pendingReviewSql="SELECT c.operation_id,c.actor_member_id,c.target_id,c.result_json,c.timestamp_raw,l.row_id,l.ledger_date,l.kind,l.status,l.version,l.receipt_file_id FROM operation_audit c LEFT JOIN ledger_rows l ON l.row_id=c.target_id WHERE c.operation='receipt.claim' AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE "+receiptRecoveryTerminalSql+")";
async function reviewClaim(r,key){
 const c=json(r),m=c.meta;
 if(!op(r.operation_id)||!id(r.actor_member_id)||!id(r.target_id)||r.row_id!==r.target_id||!allowedRow(r)||r.status!=='open'||!version(r.version)||r.version!==c.version||c.oldFileId!==r.receipt_file_id||!(c.oldFileId===''||fileId(c.oldFileId))||!hex(c.requestHash)||!validClaimMarker(c)||!m||Object.keys(m).length!==4||typeof m.fileName!=='string'||m.fileName.length>90||!Object.hasOwn(extensions,m.mimeType)||!extensions[m.mimeType].test(m.fileName)||!Number.isSafeInteger(m.size)||m.size<5||m.size>1500000||!hex(m.sha256)||!/^\d{4}-\d{2}-\d{2}$/.test(r.ledger_date)||!Number.isFinite(Date.parse(r.timestamp_raw)))fail('conflict');
 if(!await receiptClaimIdentity(key,r,c))fail('conflict');
 return c;
}
export async function listReceiptReview({db,verifiedLineSubject:sub,body:b,auditHmacKey}={}){
 exact(b,['after']);if(b.after!==null&&!op(b.after))fail('invalid_input');
 const member=await reviewAdmin(db,sub);await requireReceiptGuards(db);
 const [_,rows]=await batch(db,[reviewAuth(db,sub,member),q(db,pendingReviewSql+" AND c.operation_id>? ORDER BY c.operation_id LIMIT 6",b.after??'')]);
 const records=[];
 for(const r of rows.slice(0,5)){
  const c=await reviewClaim(r,auditHmacKey);
  records.push({operationId:r.operation_id,date:r.ledger_date,kind:r.kind,startedAt:r.timestamp_raw,replacement:!!c.oldFileId,status:'pending'});
 }
 await batch(db,[reviewAuth(db,sub,member)]);
 return done({readOnly:true,records,next:rows.length>5?records.at(-1).operationId:null});
}
export async function inspectReceiptReview({db,verifiedLineSubject:sub,body:b,auditHmacKey,store,receiptRecoveryDiagnostics=false,receiptLegacyCloseEnabled=false}={}){
 exact(b,['operationId']);if(!op(b.operationId)||!store?.find||!store?.read)fail('invalid_input');
 const member=await reviewAdmin(db,sub);await requireReceiptGuards(db);
 const [_,rows]=await batch(db,[reviewAuth(db,sub,member),q(db,pendingReviewSql+" AND c.operation_id=?",b.operationId)]);
 if(rows.length!==1)fail('not_found');
 const r=rows[0],c=await reviewClaim(r,auditHmacKey);
 let status='unknown',observed=null,diagnostic=null;
 try{
  const found=await store.find({marker:c.marker,...(receiptRecoveryDiagnostics?{diagnose:true}:{})});
  if(receiptRecoveryDiagnostics){
   const d=found?.diagnostic;
   if(!d||Object.keys(d).length!==2||!['none','unknown','done','closed','unrecognized'].includes(d.fence)||!['none','active','trashed','ambiguous'].includes(d.observation)||found.status!==(d.observation==='active'?'found':'unknown')||Object.keys(found).length!==(d.observation==='active'?3:2)||d.observation==='active'&&!fileId(found.fileId))fail('result_unknown');
   diagnostic={fence:d.fence,observation:d.observation};
  }
  if(found?.status==='found'&&fileId(found.fileId)&&found.fileId!==c.oldFileId){
   observed=found.fileId;
   await verifyFile(store,c,observed);
   status='verified_unattached';
  }
 }catch{status='unverifiable';}
 // Refuse to return a stale or cross-referenced observation. In particular
 // an in-flight upload may finish while the external GET is running.
 const checks=[reviewAuth(db,sub,member),q(db,pendingReviewSql+" AND c.operation_id=?",b.operationId)];
 if(observed)checks.push(q(db,"SELECT (SELECT COUNT(*) FROM ledger_rows WHERE receipt_file_id=?)+(SELECT COUNT(*) FROM operation_audit WHERE operation='receipt.attach' AND json_extract(result_json,'$.fileId')=?) AS refs",observed,observed));
 const v=await batch(db,checks);
 if(v[1].length!==1||JSON.stringify(v[1][0])!==JSON.stringify(r))fail('conflict');
 if(observed&&v[2]?.[0]?.refs!==0)status='unverifiable';
 return done({readOnly:true,operationId:r.operation_id,status,...(diagnostic?{diagnostic}:{}),...(receiptLegacyCloseEnabled&&c.protocol===undefined&&status==='unknown'&&diagnostic?.observation==='none'&&['none','unknown','closed'].includes(diagnostic.fence)?{closeEligible:true}:{})});
}

/** Admin closure preserves the original uncertainty and actual administrator
 * attribution. It is not a receipt.abort (not-saved certificate). */
export async function closeLegacyReceipt({db,verifiedLineSubject:sub,body:b,auditHmacKey:key,store,now,receiptLegacyCloseEnabled=false}={}){
 if(!receiptLegacyCloseEnabled)fail('forbidden');
 exact(b,['operationId','confirm']);if(!op(b.operationId)||b.confirm!=='close_legacy_unknown'||!store?.closeLegacy||!store?.verifyLegacyCloseProof||!now)fail('invalid_input');
 const admin=await reviewAdmin(db,sub);await requireCloseGuards(db);
 const claim=await audit(db,b.operationId).first();
 if(!claim||claim.operation!=='receipt.claim')fail('not_found');
 const c=json(claim);
 if(c.protocol!==undefined||!await receiptClaimIdentity(key,claim,c))fail('conflict');
 const prior=await audit(db,c.terminalId).first();
 if(prior){const result=await checkClose(claim,c,prior,key);await batch(db,[reviewAuth(db,sub,admin)]);return done(result);}
 const [_,rows]=await batch(db,[reviewAuth(db,sub,admin),q(db,pendingReviewSql+" AND c.operation_id=?",b.operationId)]);
 if(rows.length!==1)fail('conflict');const r=rows[0];await reviewClaim(r,key);
 if(r.result_json!==claim.result_json||now.getTime()<Date.parse(claim.timestamp_raw))fail('conflict');
 const history=await verifyReceiptCustody(db,r,{auditHmacKey:key,pendingClaim:claim,legacyClosing:true});
 if(history.disposals.some(x=>x.status==='pending'))fail('conflict');
 // No remote file writes. A lost freeze response is unknown; never resend
 // the original create. Only an explicit close with the same claim may
 // re-observe the permanent fence.
 let proof;try{proof=await store.closeLegacy({marker:c.marker,requestHash:c.requestHash});}catch(e){fail('result_unknown',receiptReason(e));}
 if(!await store.verifyLegacyCloseProof({marker:c.marker,requestHash:c.requestHash},proof)||proof.reason!==closeReason)fail('result_unknown');
 const v={protocol:1,status:'closed_unknown',claimId:claim.operation_id,originalActor:claim.actor_member_id,requestHash:c.requestHash,marker:c.marker,version:c.version,oldFileId:c.oldFileId,reason:proof.reason,proofMac:proof.proofMac};
 v.resultHash=await closeHash(key,claim,c,admin,v);
 await batch(db,[reviewAuth(db,sub,admin),custodyGuard(db,claim.target_id,history.raw),guard(db,"EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND operation='receipt.claim' AND actor_member_id=? AND target_id=? AND result_json=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=? AND kind IN ('practice','reimbursement') AND status='open' AND version=? AND receipt_file_id=?) AND "+trashPendingFree,claim.operation_id,claim.actor_member_id,claim.target_id,claim.result_json,c.terminalId,claim.target_id,c.version,c.oldFileId,claim.target_id),writeAudit(db,c.terminalId,'receipt.close',admin,now,claim.target_id,v),guard(db,'changes()=1')],true);
 return done(closed(claim,c));
}

/** Explicit administrator-authorized disposal of superseded native receipts.
 * No route should enable this until the additive guards, adapter and deployment
 * witness are installed. A claim with an unknown result is never retried. */
const trashGuardNames=['tr_native_receipt_trash_audit_update','tr_native_receipt_trash_audit_delete','tr_native_receipt_trash_pending_delete','tr_native_receipt_trash_pending_reference'];
async function requireTrashGuards(db){
 await requireReceiptGuards(db);
 const n=await q(db,"SELECT COUNT(*) AS n FROM sqlite_master WHERE type='trigger' AND name IN ("+trashGuardNames.map(x=>"'"+x+"'").join(',')+")").first();
 if(n?.n!==trashGuardNames.length)fail('unavailable');
}
const trashKeys=async(key,rowId,attachmentId,file)=>{
 const token=await appNativeHashRequest(key,['receipt.trash.identity',rowId,attachmentId,file]);
 return {claimId:'RT-'+token,terminalId:'RD-'+token};
};
const trashHash=(key,member,rowId,c)=>appNativeHashRequest(key,['receipt.trash.claim',member,rowId,c.attachmentId,c.fileId,c.currentFileId,c.version,c.terminalId]);
const trashDoneHash=(key,member,rowId,c)=>appNativeHashRequest(key,['receipt.trash.done',member,rowId,c.claimId,c.requestHash,c.fileId]);
async function validateTrashHistory(all,matched,ledger,key){
 const claims=all.filter(x=>x.operation==='receipt.trash.claim'),terminals=all.filter(x=>x.operation==='receipt.trash.done'),out=[],seen=new Set(),used=new Set();
 for(const a of claims){
  const c=json(a),old=matched.find(x=>x.a.operation_id===c.attachmentId),current=matched.filter(x=>x.c.version+1<=c.version).at(-1);
  if(!old||!current||old.c.version>=current.c.version||!id(a.actor_member_id)||a.target_id!==ledger.row_id||!version(c.version)||c.version>ledger.version||old.v.fileId!==c.fileId||current.v.fileId!==c.currentFileId||seen.has(c.fileId)||!hex(c.requestHash)||!Number.isFinite(Date.parse(a.timestamp_raw))||a.timestamp_raw<current.a.timestamp_raw)fail('conflict');
  const ids=await trashKeys(key,ledger.row_id,c.attachmentId,c.fileId);
  if(a.operation_id!==ids.claimId||c.terminalId!==ids.terminalId||c.requestHash!==await trashHash(key,a.actor_member_id,ledger.row_id,c))fail('conflict');
  seen.add(c.fileId);
  const ends=terminals.filter(x=>x.operation_id===c.terminalId);
  if(ends.length>1)fail('conflict');
  let status='pending';
  if(ends.length){
   const t=ends[0],v=json(t);
   if(!id(t.actor_member_id)||t.target_id!==ledger.row_id||v.claimId!==a.operation_id||v.fileId!==c.fileId||v.requestHash!==c.requestHash||v.status!=='trashed'||v.resultHash!==await trashDoneHash(key,t.actor_member_id,ledger.row_id,v)||!Number.isFinite(Date.parse(t.timestamp_raw))||t.timestamp_raw<a.timestamp_raw)fail('conflict');
   used.add(t.operation_id);status='trashed';
  }else if(c.currentFileId!==ledger.receipt_file_id)fail('conflict');
  out.push({attachmentId:c.attachmentId,fileId:c.fileId,claimId:a.operation_id,status});
 }
 if(used.size!==terminals.length||out.filter(x=>x.status==='pending').length>1)fail('conflict');
 return out;
}
const custodyGuard=(db,k,raw)=>guard(db,'('+receiptCustodySql.replace(' AS payload','')+')=?',k,raw);
async function trashTarget(db,body,key){
 const r=await row(db,body.rowId).first();if(!allowedRow(r)||!['open','confirmed'].includes(r.status))fail('conflict','RECEIPT_ROW');
 const custody=await verifyReceiptCustody(db,r,{auditHmacKey:key});
 const f=custody.files.find(x=>x.terminalId===body.attachmentId);
 if(!f||f.fileId===r.receipt_file_id||custody.files.at(-1)?.fileId!==r.receipt_file_id)fail('conflict','RECEIPT_TRASH_PROTECTED');
 const a=await audit(db,f.claimId).first(),c=json(a);
 const ids=await trashKeys(key,r.row_id,f.terminalId,f.fileId);
 return {r,custody,f,c,ids,prior:custody.disposals.find(x=>x.attachmentId===f.terminalId)};
}
const trashBody=b=>{exact(b,['rowId','attachmentId']);if(!id(b.rowId)||!/^RA-[a-f0-9]{64}$/.test(b.attachmentId))fail('invalid_input');};
const unreferenced=(db,k,f)=>guard(db,"NOT EXISTS(SELECT 1 FROM ledger_rows WHERE receipt_file_id=?) AND (SELECT COUNT(*) FROM operation_audit WHERE operation='receipt.attach' AND json_extract(result_json,'$.fileId')=?)=1 AND EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation='ledger.change' AND target_id=? AND json_extract(result_json,'$.response.action')='delete') AND NOT EXISTS(SELECT 1 FROM practice_delete_archive_chunks WHERE practice_id=(SELECT practice_id FROM ledger_rows WHERE row_id=?))",f,f,k,k,k);
const trashPayload=t=>({marker:t.c.marker,fileId:t.f.fileId,...t.c.meta});
async function trashFinish({db,sub,member,now,key,t,claim}){
 const data={claimId:t.ids.claimId,requestHash:claim.requestHash,fileId:t.f.fileId,status:'trashed'};
 data.resultHash=await trashDoneHash(key,member,t.r.row_id,data);
 // Only the currently authenticated administrator may record a verified result.
 // Receipt-reference changes and row deletion are fenced by the pending trigger.
 await batch(db,[reviewAuth(db,sub,member),unreferenced(db,t.r.row_id,t.f.fileId),
  guard(db,"EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND operation='receipt.trash.claim' AND target_id=? AND result_json=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?) AND EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=? AND receipt_file_id=?)",t.ids.claimId,t.r.row_id,JSON.stringify(claim),t.ids.terminalId,t.r.row_id,claim.currentFileId),
  writeAudit(db,t.ids.terminalId,'receipt.trash.done',member,now,t.r.row_id,data),guard(db,'changes()=1')],true);
 return done({status:'trashed',attachmentId:t.f.terminalId});
}
function checkTrashObservation(v,t,status='trashed'){if(v?.status!==status||v.fileId!==t.f.fileId||v.marker!==t.c.marker||v.folderVerified!==true||v.sha256!==t.c.meta.sha256||v.size!==t.c.meta.size||v.fileName!==t.c.meta.fileName||v.mimeType!==t.c.meta.mimeType)fail('result_unknown');}
export async function trashSupersededReceipt({db,verifiedLineSubject:sub,body:b,now,auditHmacKey:key,store}={}){
 trashBody(b);if(!store?.trash||!store?.trashCheck)fail('unavailable');
 const member=await reviewAdmin(db,sub);await requireTrashGuards(db);
 const t=await trashTarget(db,b,key);
 if(t.prior?.status==='trashed'){await batch(db,[reviewAuth(db,sub,member)]);return done({status:'trashed',attachmentId:b.attachmentId});}
 if(t.prior||t.custody.disposals.some(x=>x.status==='pending'))fail('result_unknown');
 // Detect existing cross-reference and lack of trash permission before creating
 // an external-write claim. Recheck the same conditions in the transaction.
 await batch(db,[reviewAuth(db,sub,member),custodyGuard(db,b.rowId,t.custody.raw),unreferenced(db,b.rowId,t.f.fileId)]);
 let readiness;try{readiness=await store.trashCheck(trashPayload(t));}catch(e){fail('unavailable',receiptReason(e)||'RECEIPT_TRASH_PRECHECK');}
 checkTrashObservation(readiness,t,'active');
 const claim={attachmentId:b.attachmentId,fileId:t.f.fileId,currentFileId:t.r.receipt_file_id,version:t.r.version,terminalId:t.ids.terminalId};
 claim.requestHash=await trashHash(key,member,b.rowId,claim);
 // Recheck all historical evidence and row identity within the claim transaction.
 // The archive verifier uses the same custody snapshot, so a concurrent archive
 // cannot commit across this claim. No Drive write precedes this durable claim.
 await batch(db,[reviewAuth(db,sub,member),custodyGuard(db,b.rowId,t.custody.raw),unreferenced(db,b.rowId,t.f.fileId),
  guard(db,"EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=? AND version=? AND receipt_file_id=?) AND "+receiptPendingFree+" AND "+trashPendingFree+" AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id IN (?,?))",b.rowId,t.r.version,t.r.receipt_file_id,b.rowId,b.rowId,t.ids.claimId,t.ids.terminalId),
  writeAudit(db,t.ids.claimId,'receipt.trash.claim',member,now,b.rowId,claim),guard(db,'changes()=1')],true);
 let result;try{result=await store.trash(trashPayload(t));}catch(e){fail('result_unknown',receiptReason(e));}
 checkTrashObservation(result,t);
 return trashFinish({db,sub,member,now,key,t,claim});
}
// Explicit reconciliation is read-only on Drive. It may finish the local audit
// only when a signed observation proves the exact previously claimed file is
// in trash. An absence, purge or uncertain response does not authorize a retry.
export async function reconcileReceiptTrash({db,verifiedLineSubject:sub,body:b,now,auditHmacKey:key,store}={}){
 trashBody(b);if(!store?.trashState)fail('unavailable');
 const member=await reviewAdmin(db,sub);await requireTrashGuards(db);
 const t=await trashTarget(db,b,key);
 if(t.prior?.status==='trashed'){await batch(db,[reviewAuth(db,sub,member)]);return done({status:'trashed',attachmentId:b.attachmentId});}
 if(t.prior?.status!=='pending')fail('not_found');
 const a=await audit(db,t.ids.claimId).first(),claim=json(a);
 let v;try{v=await store.trashState(trashPayload(t));}catch(e){fail('result_unknown',receiptReason(e));}
 checkTrashObservation(v,t);
 return trashFinish({db,sub,member,now,key,t,claim});
}
// Read the old receipt only when its authenticated ledger history proves that
// it is a superseded, not-yet-disposed native file. No direct ID/URL exposure.
export async function previewSupersededReceipt({db,verifiedLineSubject:sub,body:b,auditHmacKey:key,store}={}){
 trashBody(b);const member=await reviewAdmin(db,sub);await requireTrashGuards(db);
 const t=await trashTarget(db,b,key);if(t.prior||t.custody.disposals.some(x=>x.status==='pending'))fail('conflict');
 const f=await verifyFile(store,t.c,t.f.fileId);
 await batch(db,[reviewAuth(db,sub,member),custodyGuard(db,b.rowId,t.custody.raw),unreferenced(db,b.rowId,t.f.fileId)]);
 return done({rowId:b.rowId,fileName:t.c.meta.fileName,mimeType:t.c.meta.mimeType,base64:f.base64});
}

// Bounded audit-driven listing. No Drive enumeration or file reads. Counts are
// records in the returned page, not a claim about physical Drive file existence.
// The write and preview paths independently revalidate the full history.
const managementListSql=`SELECT a.operation_id,a.operation,a.target_id,a.result_json,a.timestamp_raw,
 l.row_id,l.ledger_date,l.kind,l.status,l.version,l.receipt_file_id,
 (SELECT COUNT(*) FROM ledger_rows z WHERE z.receipt_file_id=json_extract(a.result_json,'$.fileId')) AS live_refs,
 (SELECT COUNT(*) FROM operation_audit z WHERE z.operation='receipt.attach' AND json_extract(z.result_json,'$.fileId')=json_extract(a.result_json,'$.fileId')) AS attach_refs,
 EXISTS(SELECT 1 FROM operation_audit z WHERE z.operation='ledger.change' AND z.target_id=l.row_id AND json_extract(z.result_json,'$.response.action')='delete') AS deleted_ref,
 EXISTS(SELECT 1 FROM practice_delete_archive_chunks z WHERE z.practice_id=l.practice_id) AS archive_ref
 FROM operation_audit a LEFT JOIN ledger_rows l ON l.row_id=a.target_id
 WHERE a.operation_id>? AND (a.operation IN ('receipt.attach','receipt.close') OR (a.operation='receipt.claim' AND NOT EXISTS(SELECT 1 FROM operation_audit t WHERE ${receiptRecoveryTerminalSql.replace(/\ba\./g,'t.').replace(/\bc\./g,'a.')})))
 ORDER BY a.operation_id LIMIT 11`;
export async function listReceiptManagement({db,verifiedLineSubject:sub,body:b,auditHmacKey:key}={}){
 exact(b,['after']);if(b.after!==null&&!op(b.after))fail('invalid_input');
 const member=await reviewAdmin(db,sub);await requireTrashGuards(db);
 const [_,rows]=await batch(db,[reviewAuth(db,sub,member),q(db,managementListSql,b.after??'')]);
 const records=[],counts={used:0,eligible:0,protected:0,unknown:0,trashed:0},cache=new Map();
 for(const a of rows.slice(0,10)){
  if(!op(a.operation_id)||!id(a.target_id))fail('conflict');
  let state='protected',fileName='',size=null,mode=null;
  const isLive=allowedRow(a)&&a.row_id===a.target_id&&['open','confirmed'].includes(a.status);
  if(a.operation==='receipt.claim'){
   state='unknown';mode='upload';
  }else if(a.operation==='receipt.close'){
   // Historical marker remains quarantined; never a deletion candidate.
   state='protected';mode='closed';
  }else if(isLive){
   // A pending upload or invalid history must not make any old file eligible.
   if(!cache.has(a.target_id)){
    try{cache.set(a.target_id,await verifyReceiptCustody(db,a,{auditHmacKey:key}));}catch{cache.set(a.target_id,null);}
   }
   const c=cache.get(a.target_id),f=c?.files.find(x=>x.terminalId===a.operation_id),d=c?.disposals.find(x=>x.attachmentId===a.operation_id);
   if(f){
    const v=json(a);fileName=typeof v.meta?.fileName==='string'?v.meta.fileName:'';size=f.size;
    if(d?.status==='trashed')state='trashed';
    else if(d?.status==='pending'){state='unknown';mode='trash';}
    else if(f.fileId===a.receipt_file_id)state='used';
    else if(!c.disposals.some(x=>x.status==='pending')&&a.live_refs===0&&a.attach_refs===1&&!a.deleted_ref&&!a.archive_ref)state='eligible';
   }
  }
  counts[state]++;
  records.push({recordId:a.operation_id,rowId:a.target_id,date:isLive?a.ledger_date:null,kind:isLive?a.kind:null,recordedAt:a.timestamp_raw,state,fileName,size,mode});
 }
 await batch(db,[reviewAuth(db,sub,member)]);
 return done({records,counts,next:rows.length>10?records.at(-1).recordId:null});
}


// Optional attachment candidate: no route or activation is wired here.
// The only receipt.claim written by this protocol is committed atomically
// with receipt.attach and the ledger pointer. A storage outage cannot leave
// a new legacy pending claim. Old claims and all existing guards stay intact.
const optionalStageKinds="'receipt.optional.stage','receipt.optional.ready'";
const optionalImmutableKinds=optionalStageKinds+",'receipt.claim','receipt.attach'";
// A legacy Worker must not insert a locking claim for an optional reservation.
// Only the exact terminal inserted in this same atomic attach transaction
// can authorize its matching claim. The finance row is never locked by stage.
// Block all new legacy claims after overlay installation. Historical claims remain intact.
const optionalClaimCollision="NEW.operation='receipt.claim' AND NOT EXISTS(SELECT 1 FROM operation_audit s JOIN operation_audit a ON a.operation_id=json_extract(s.result_json,'$.claim.terminalId') JOIN operation_audit r ON r.operation='receipt.optional.ready' AND r.actor_member_id=s.actor_member_id AND r.target_id=s.target_id AND json_extract(r.result_json,'$.stageId')=s.operation_id WHERE s.operation='receipt.optional.stage' AND s.target_id=NEW.target_id AND s.actor_member_id=NEW.actor_member_id AND json_extract(s.result_json,'$.operationId')=NEW.operation_id AND julianday('now') < json_extract(s.result_json,'$.expiresAt')/86400000.0+2440587.5 AND json_extract(s.result_json,'$.claim')=NEW.result_json AND a.operation='receipt.attach' AND a.actor_member_id=s.actor_member_id AND a.target_id=s.target_id AND json_extract(a.result_json,'$.claimId')=NEW.operation_id AND json_extract(a.result_json,'$.requestHash')=json_extract(s.result_json,'$.claim.requestHash') AND json_extract(a.result_json,'$.fileId')=json_extract(r.result_json,'$.fileId'))";

export const optionalReceiptDefinitions=Object.freeze([
 {name:'tr_native_optional_receipt_insert',sql:"CREATE TRIGGER tr_native_optional_receipt_insert BEFORE INSERT ON operation_audit WHEN EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=NEW.operation_id AND (operation IN ("+optionalImmutableKinds+") OR NEW.operation IN ("+optionalStageKinds+"))) OR ("+optionalClaimCollision+") BEGIN SELECT RAISE(ABORT,'OPTIONAL_RECEIPT_IMMUTABLE'); END"},
 {name:'tr_native_optional_receipt_update',sql:"CREATE TRIGGER tr_native_optional_receipt_update BEFORE UPDATE ON operation_audit WHEN OLD.operation IN ("+optionalStageKinds+") OR NEW.operation IN ("+optionalStageKinds+") OR EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=NEW.operation_id AND operation IN ("+optionalImmutableKinds+")) OR NEW.operation='receipt.claim' BEGIN SELECT RAISE(ABORT,'OPTIONAL_RECEIPT_IMMUTABLE'); END"},
 {name:'tr_native_optional_receipt_delete',sql:"CREATE TRIGGER tr_native_optional_receipt_delete BEFORE DELETE ON operation_audit WHEN OLD.operation IN ("+optionalStageKinds+") BEGIN SELECT RAISE(ABORT,'OPTIONAL_RECEIPT_IMMUTABLE'); END"}
].map(Object.freeze));
async function requireOptionalGuards(db,enabled){
 if(enabled!==true)fail('unavailable');
 await requireCloseGuards(db);
 const x=await q(db,"SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_optional_receipt_%'").all();
 if(x?.success!==true||x.results?.length!==optionalReceiptDefinitions.length||!optionalReceiptDefinitions.every(d=>x.results.some(a=>a.name===d.name&&a.sql===d.sql)))fail('unavailable');
}
const optionalIds=async(key,operationId)=>({
 stage:'RS-'+await appNativeHashRequest(key,['receipt.optional.stage.v1',operationId]),
 ready:'RR-'+await appNativeHashRequest(key,['receipt.optional.ready.v1',operationId])
});
const optionalStageSeal=(key,member,rowId,s)=>appNativeHashRequest(key,['receipt.optional.stage.seal.v1',member,rowId,s.operationId,s.expiresAt,s.claim]);
export async function verifyOptionalStageEvidence(key,a){
 if(a?.operation!=='receipt.optional.stage'||!id(a.actor_member_id)||!id(a.target_id))fail('conflict');
 const s=json(a),c=s?.claim,m=c?.meta;
 exact(s,['protocol','operationId','expiresAt','claim','seal']);
 exact(c,['protocol','requestHash','marker','terminalId','meta','version','oldFileId']);
 exact(m,['fileName','mimeType','size','sha256']);
 if(s.protocol!==1||!op(s.operationId)||!Number.isSafeInteger(s.expiresAt)||s.expiresAt!==Date.parse(a.timestamp_raw)+60000||c.protocol!==2||!version(c.version)||!(c.oldFileId===''||fileId(c.oldFileId))||!hex(s.seal)||typeof m.fileName!=='string'||m.fileName.length>90||!Object.hasOwn(extensions,m.mimeType)||!extensions[m.mimeType].test(m.fileName)||!Number.isSafeInteger(m.size)||m.size<5||m.size>1500000||!hex(m.sha256)||a.operation_id!==(await optionalIds(key,s.operationId)).stage||!await receiptClaimIdentity(key,{operation_id:s.operationId,actor_member_id:a.actor_member_id,target_id:a.target_id},c)||s.seal!==await optionalStageSeal(key,a.actor_member_id,a.target_id,s))fail('conflict');
 return s;
}
export async function verifyOptionalReadyEvidence(key,a,s,v){
 if(v?.operation!=='receipt.optional.ready'||v.actor_member_id!==a.actor_member_id||v.target_id!==a.target_id||v.operation_id!==(await optionalIds(key,s.operationId)).ready)fail('conflict');
 const b=json(v);exact(b,['protocol','stageId','fileId','ticket']);
 const at=Date.parse(v.timestamp_raw);
 if(b.protocol!==1||b.stageId!==a.operation_id||!fileId(b.fileId)||b.fileId===s.claim.oldFileId||!hex(b.ticket)||!Number.isFinite(at)||at<Date.parse(a.timestamp_raw)||at>=s.expiresAt||b.ticket!==await optionalTicket(key,a.actor_member_id,a.target_id,a.result_json,b.fileId))fail('conflict');
 return b;
}
// Check the actual transaction clock as well as the Worker clock. A queued
// transaction may never commit a late attachment after the ticket expired.
const optionalDeadline=(db,s)=>guard(db,"julianday('now') < julianday(?)",new Date(s.expiresAt).toISOString());
const optionalTicket=(key,member,rowId,stageRaw,file)=>appNativeHashRequest(key,['receipt.optional.ticket.v1',member,rowId,stageRaw,file]);
const optionalRowGuard=(db,r)=>guard(db,"EXISTS(SELECT 1 FROM ledger_rows WHERE row_id=? AND kind IN ('practice','reimbursement') AND status='open' AND version=? AND receipt_file_id=?) AND "+receiptPendingFree+" AND "+trashPendingFree,r.row_id,r.version,r.receipt_file_id,r.row_id,r.row_id);
const optionalFree=(db,keys)=>guard(db,"NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id IN (?,?,?,?))",...keys);
const optionalExactAudit=(db,k,kind,member,rowId,raw)=>guard(db,"EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=? AND operation=? AND actor_member_id=? AND target_id=? AND result_json=?)",k,kind,member,rowId,raw);
const optionalClock=clock=>{const n=clock();if(!Number.isSafeInteger(n)||n<0||n>8640000000000000-60000)fail('unavailable');return n;};
const optionalSkipped=reason=>done({status:'skipped',reason});
const optionalReason=(e,fallback)=>receiptReason(e)||(['RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION','RECEIPT_CHECK'].includes(e?.detail)?e.detail:fallback);
export async function stageOptionalReceipt({db,verifiedLineSubject:sub,body:b,auditHmacKey:key,store,receiptOptionalEnabled=false,clock=Date.now}={}){
 exact(b,['operationId','rowId','expectedVersion','fileName','mimeType','base64']);
 if(!op(b.operationId)||!id(b.rowId)||!version(b.expectedVersion)||!store?.createV2||!store?.probeV2)fail('invalid_input');
 const member=await actor(db,sub),meta=await normalizeReceipt(b);
 await requireOptionalGuards(db,receiptOptionalEnabled);
 const r=await row(db,b.rowId).first();
 if(!allowedRow(r)||r.status!=='open'||r.version!==b.expectedVersion)fail('conflict');
 const history=await verifyReceiptCustody(db,r,{auditHmacKey:key});
 const requestHash=await appNativeHashRequest(key,['receipt.claim',member,b.rowId,r.version,meta]);
 const marker=await makeMarker(key,b.operationId,requestHash,true),terminalId='RA-'+marker.slice(4);
 const ids=await optionalIds(key,b.operationId),keys=[b.operationId,terminalId,ids.stage,ids.ready];
 const claim={protocol:2,requestHash,marker,terminalId,meta,version:r.version,oldFileId:r.receipt_file_id};
 const start=optionalClock(clock),stage={protocol:1,operationId:b.operationId,expiresAt:start+60000,claim};
 stage.seal=await optionalStageSeal(key,member,r.row_id,stage);
 const raw=JSON.stringify(stage);
 try{
  const p=await store.probeV2();if(p?.ready!==true||p.protocol!==2)return optionalSkipped('RECEIPT_CHECK');
  if(optionalClock(clock)>=stage.expiresAt)return optionalSkipped('RECEIPT_OPTIONAL_EXPIRED');
  // No external create unless the non-locking reservation was acknowledged.
  // An uncertain reservation remains inert, never replayed.
  await batch(db,[auth(db,sub,member),...await ledgerReadFence(db),optionalRowGuard(db,r),custodyGuard(db,r.row_id,history.raw),optionalFree(db,keys),optionalDeadline(db,stage),writeAudit(db,ids.stage,'receipt.optional.stage',member,new Date(start),r.row_id,stage),guard(db,'changes()=1')],true);
 }catch(e){return optionalSkipped(optionalReason(e,'RECEIPT_OPTIONAL_RESERVATION'));}
 if(optionalClock(clock)>=stage.expiresAt)return optionalSkipped('RECEIPT_OPTIONAL_EXPIRED');
 try{
  const result=await store.createV2({marker,requestHash,...meta,base64:b.base64});
  if(result?.status==='not_saved')return optionalSkipped(store?.verifyNoSaveProof&&noSaveReasons.includes(result.reason)&&await store.verifyNoSaveProof({marker,requestHash},result)?result.reason:'RECEIPT_OPTIONAL_STORE');
  const f=await verifyFile(store,claim,result?.fileId,result?.verifiedFile);
  if(f.fileId===r.receipt_file_id)return optionalSkipped('RECEIPT_OPTIONAL_VERIFY');
  if(optionalClock(clock)>=stage.expiresAt)return optionalSkipped('RECEIPT_OPTIONAL_EXPIRED');
  const ticket=await optionalTicket(key,member,r.row_id,raw,f.fileId),ready={protocol:1,stageId:ids.stage,fileId:f.fileId,ticket};
  const at=optionalClock(clock);if(at>=stage.expiresAt)return optionalSkipped('RECEIPT_OPTIONAL_EXPIRED');
  await batch(db,[auth(db,sub,member),optionalRowGuard(db,r),custodyGuard(db,r.row_id,history.raw),optionalExactAudit(db,ids.stage,'receipt.optional.stage',member,r.row_id,raw),guard(db,"NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id IN (?,?,?))",b.operationId,terminalId,ids.ready),optionalDeadline(db,stage),writeAudit(db,ids.ready,'receipt.optional.ready',member,new Date(at),r.row_id,ready),guard(db,'changes()=1')],true);
  // Never return a file ID or an attachment on the upload step.
  return done({status:'ready',operationId:b.operationId,rowId:r.row_id,ticket});
 }catch(e){return optionalSkipped(optionalReason(e,'RECEIPT_OPTIONAL_STORE'));}
}
export async function attachOptionalReceipt({db,verifiedLineSubject:sub,body:b,auditHmacKey:key,store,receiptOptionalEnabled=false,clock=Date.now}={}){
 exact(b,['operationId','rowId','ticket']);
 if(!op(b.operationId)||!id(b.rowId)||!hex(b.ticket)||!store?.read)fail('invalid_input');
 const member=await actor(db,sub);await requireOptionalGuards(db,receiptOptionalEnabled);
 const ids=await optionalIds(key,b.operationId),a=await audit(db,ids.stage).first(),v=await audit(db,ids.ready).first();
 if(a?.operation!=='receipt.optional.stage'||v?.operation!=='receipt.optional.ready'||a.actor_member_id!==member||v.actor_member_id!==member||a.target_id!==b.rowId||v.target_id!==b.rowId)fail('conflict');
 const stage=await verifyOptionalStageEvidence(key,a),ready=await verifyOptionalReadyEvidence(key,a,stage,v),c=stage.claim;
 if(stage.operationId!==b.operationId||ready.ticket!==b.ticket||optionalClock(clock)>=stage.expiresAt)fail('conflict');
 const r=await row(db,b.rowId).first();
 if(!allowedRow(r)||r.status!=='open'||r.version!==c.version||r.receipt_file_id!==c.oldFileId||ready.fileId===r.receipt_file_id)fail('conflict');
 const history=await verifyReceiptCustody(db,r,{auditHmacKey:key});
 // One normal final verification, never a recovery or retry after failure.
 try{await verifyFile(store,c,ready.fileId);}catch(e){return optionalSkipped(optionalReason(e,'RECEIPT_OPTIONAL_VERIFY'));}
 const at=optionalClock(clock);if(at>=stage.expiresAt)return optionalSkipped('RECEIPT_OPTIONAL_EXPIRED');
 const now=new Date(at),response={rowId:b.rowId,version:r.version+1,receiptAttached:true,replaced:!!r.receipt_file_id};
 try{
  const ledgerProof=await ledgerMetadataPlan(db,r.row_id,{receipt_file_id:ready.fileId});
  await batch(db,[auth(db,sub,member),...ledgerProof.before,optionalRowGuard(db,r),custodyGuard(db,r.row_id,history.raw),
   optionalExactAudit(db,ids.stage,a.operation,member,r.row_id,a.result_json),optionalExactAudit(db,ids.ready,v.operation,member,r.row_id,v.result_json),optionalDeadline(db,stage),
   guard(db,"NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id IN (?,?) OR (operation='receipt.attach' AND json_extract(result_json,'$.fileId')=?)) AND NOT EXISTS(SELECT 1 FROM ledger_rows WHERE receipt_file_id=?)",b.operationId,c.terminalId,ready.fileId,ready.fileId),
   // Terminal-first; both records and pointer still commit in one batch.
   writeAudit(db,c.terminalId,'receipt.attach',member,now,r.row_id,{claimId:b.operationId,requestHash:c.requestHash,meta:c.meta,fileId:ready.fileId,oldFileId:c.oldFileId,response}),guard(db,'changes()=1'),
   writeAudit(db,b.operationId,'receipt.claim',member,now,r.row_id,c),guard(db,'changes()=1'),
   q(db,"UPDATE ledger_rows SET receipt_file_id=?,version=version+1 WHERE row_id=? AND kind IN ('practice','reimbursement') AND status='open' AND version=? AND receipt_file_id=?",ready.fileId,r.row_id,r.version,r.receipt_file_id),guard(db,'changes()=1'),...ledgerProof.after],true);
 }catch{
  // The final database response can be lost after commit. Never assert
  // "not attached", never retry. The ordinary ledger read shows actual state.
  return done({status:'not_confirmed',reason:'RECEIPT_OPTIONAL_ACK'});
 }
 return done({status:'attached',...response});
}
