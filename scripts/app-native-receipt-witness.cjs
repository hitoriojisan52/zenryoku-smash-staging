'use strict';
// Read-only deployment witness; never logs IDs, names, metadata or file bytes.
const crypto=require('node:crypto');
const fail=()=>{throw Error('ZS_APP_STAGE_NO_GO_RECEIPT_CUSTODY_MISMATCH');};
const hex=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,110}$/.test(x);
const fid=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{15,150}$/.test(x);
const op=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const version=x=>Number.isSafeInteger(x)&&x>=0&&x<Number.MAX_SAFE_INTEGER;
const mime={'application/pdf':/\.pdf$/i,'image/png':/\.png$/i,'image/jpeg':/\.jpe?g$/i,'image/webp':/\.webp$/i};
function parse(s){try{return JSON.parse(s);}catch{fail();}}
async function verifyReceiptWitness({ledgers,audits,archives,known,auditKey,trashGuardsInstalled=false,closeGuardsInstalled=false,optionalGuardsInstalled=false}){
 if(![ledgers,audits,archives,known].every(Array.isArray)||!hex(auditKey))fail();
 const {verifyReceiptCustody,receiptCustodySql,receiptClaimIdentity}=await import('../d1-staging/app-native/receipt.mjs');
 const {appNativeHashRequest:hmac}=await import('../d1-staging/app-native/schedule-add.mjs');
 const rows=new Map(),groups=new Map(),files=new Set(),ops=new Set(),actors=new Set(known);
 const add=(row,archived,manifest)=>{
  if(!row||!id(row.row_id)||rows.has(row.row_id)||!version(row.version)||!['open','confirmed'].includes(row.status)||!(row.receipt_file_id===''||fid(row.receipt_file_id)))fail();
  rows.set(row.row_id,{row,archived,manifest});
 };
 for(const row of ledgers)add(row,false,null);
 for(const a of archives){if(!groups.has(a.operation_id))groups.set(a.operation_id,[]);groups.get(a.operation_id).push(a);}
 for(const g of groups.values()){
  const x=g[0],raw=g.map(a=>a.snapshot_chunk).join(''),a=parse(x.result_json),p=parse(raw);
  if(g.some((v,i)=>v.chunk_index!==i+1||v.chunk_count!==g.length||v.practice_id!==x.practice_id||v.status!=='completed'||v.result_json!==x.result_json)||crypto.createHash('sha256').update(raw).digest('hex')!==a.archiveSha256||!Array.isArray(p.ledgerRemoved)||p.practiceId!==x.practice_id)fail();
  const manifests=p.receiptManifest??[];if(!Array.isArray(manifests)||manifests.some(m=>!Array.isArray(m.files)||!m.files.length||p.ledgerRemoved.filter(l=>l.row_id===m.rowId).length!==1)||new Set(manifests.map(m=>m.rowId)).size!==manifests.length)fail();
  for(const row of p.ledgerRemoved)add(row,true,manifests.find(m=>m.rowId===row.row_id)?.files??[]);
 }
 for(const a of audits.filter(x=>x.operation==='ledger.change')){
  const v=parse(a.result_json);
  if(v.response?.action==='delete'){
   if(!v.before||v.before.row_id!==a.target_id||v.after!==null)fail();
   add(v.before,true,v.receiptManifest??[]);
  }
 }
 const receiptAudits=audits.filter(x=>['receipt.claim','receipt.attach','receipt.abort','receipt.close','receipt.trash.claim','receipt.trash.done'].includes(x.operation));
 if(receiptAudits.some(a=>a.operation==='receipt.close')&&(!trashGuardsInstalled||closeGuardsInstalled!==true))fail();
 const byRow=new Map();
 for(const a of receiptAudits){
  if(!rows.has(a.target_id)||!actors.has(a.actor_member_id)||!op(a.operation_id)||ops.has(a.operation_id)||!Number.isFinite(Date.parse(a.timestamp_raw)))fail();
  ops.add(a.operation_id);
  if(!byRow.has(a.target_id))byRow.set(a.target_id,[]);byRow.get(a.target_id).push(a);
 }
 const counts={live:0,archived:0,files:0,pending:0,trashed:0,trashPending:0};
 for(const {row,archived,manifest} of rows.values()){
  const all=byRow.get(row.row_id)??[];
  const pending=all.filter(a=>a.operation==='receipt.claim'&&!all.some(b=>['receipt.attach','receipt.abort','receipt.close'].includes(b.operation)&&b.operation_id===parse(a.result_json).terminalId));
  if(pending.length>1||pending.length&&(archived||row.status!=='open'))fail();
  if(pending.length){
   const a=pending[0],c=parse(a.result_json),m=c.meta;
   if(!['practice','reimbursement'].includes(row.kind)||!hex(c.requestHash)||c.version!==row.version||c.oldFileId!==row.receipt_file_id||
      !m||Object.keys(m).length!==4||typeof m.fileName!=='string'||m.fileName.length>90||!Object.hasOwn(mime,m.mimeType)||!mime[m.mimeType].test(m.fileName)||!Number.isSafeInteger(m.size)||m.size<5||m.size>1500000||!hex(m.sha256))fail();
   if(!await receiptClaimIdentity(auditKey,a,c))fail();
   counts.pending++;
  }
  const complete=all.filter(a=>!pending.includes(a)).sort((a,b)=>a.operation_id<b.operation_id?-1:a.operation_id>b.operation_id?1:0);
  // Reuse runtime custody verifier with a read-only in-memory view of the
  // observed D1 evidence. Trigger definitions are verified by verifySchema.
  const db={prepare(q){if(q===receiptCustodySql)return {bind(k){if(k!==row.row_id)fail();return {first:async()=>({payload:JSON.stringify(complete)})};}};
   if(q.startsWith('SELECT ((SELECT COUNT(*) FROM sqlite_master'))return {bind(){return {first:async()=>({ok:1})};}};
   if(q.startsWith('SELECT COUNT(*) AS n FROM sqlite_master'))return {bind(){return {first:async()=>({n:trashGuardsInstalled?4:0})};}};
   if(q.includes('sqlite_master'))return {bind(){return {first:async()=>({ok:1})};}};
   fail();
  }};
  let c;try{c=await verifyReceiptCustody(db,row,{auditHmacKey:auditKey});}catch{fail();}
  if(archived&&JSON.stringify(manifest)!==JSON.stringify(c.files))fail();
  const trashPending=c.disposals.filter(x=>x.status==='pending').length;if(trashPending&&(archived||pending.length))fail();
  counts.trashPending+=trashPending;counts.trashed+=c.disposals.filter(x=>x.status==='trashed').length;
  if(c.files.length){counts[archived?'archived':'live']++;for(const f of c.files){if(files.has(f.fileId))fail();files.add(f.fileId);}}
 }
 counts.files=files.size;
 const optional=audits.filter(a=>['receipt.optional.stage','receipt.optional.ready'].includes(a.operation));
 if(optional.length&&!optionalGuardsInstalled||optionalGuardsInstalled&&!closeGuardsInstalled)fail();
 if(optionalGuardsInstalled){
  const {verifyOptionalStageEvidence,verifyOptionalReadyEvidence}=await import('../d1-staging/app-native/receipt.mjs');
  const byId=new Map();for(const a of audits){if(byId.has(a.operation_id))fail();byId.set(a.operation_id,a);}
  const stages=new Map(),readyByStage=new Map(),readyFiles=new Set(),opIds=new Set();
  counts.optionalStages=0;counts.optionalStorageUnverified=0;counts.optionalUnattached=0;counts.optionalAttached=0;
  for(const a of optional){
   if(!rows.has(a.target_id)||!actors.has(a.actor_member_id)||!Number.isFinite(Date.parse(a.timestamp_raw)))fail();
   if(a.operation==='receipt.optional.stage'){
    let s;try{s=await verifyOptionalStageEvidence(auditKey,a);}catch{fail();}
    if(opIds.has(s.operationId)||s.claim.version>rows.get(a.target_id).row.version)fail();
    opIds.add(s.operationId);stages.set(a.operation_id,{a,s});counts.optionalStages++;
   }else{
    const v=parse(a.result_json);if(readyByStage.has(v.stageId))fail();readyByStage.set(v.stageId,a);
   }
  }
  for(const [stageId,{a,s}] of stages){
   const v=readyByStage.get(stageId),c=byId.get(s.operationId),t=byId.get(s.claim.terminalId);
   if(!v){if(c||t)fail();counts.optionalStorageUnverified++;continue;}
   readyByStage.delete(stageId);
   let ready;try{ready=await verifyOptionalReadyEvidence(auditKey,a,s,v);}catch{fail();}
   if(readyFiles.has(ready.fileId))fail();readyFiles.add(ready.fileId);
   if(!c&&!t){if(files.has(ready.fileId))fail();counts.optionalUnattached++;continue;}
   if(!c||!t||c.operation!=='receipt.claim'||t.operation!=='receipt.attach'||c.actor_member_id!==a.actor_member_id||t.actor_member_id!==a.actor_member_id||c.target_id!==a.target_id||t.target_id!==a.target_id||JSON.stringify(parse(c.result_json))!==JSON.stringify(s.claim)||parse(t.result_json).fileId!==ready.fileId||Date.parse(c.timestamp_raw)<Date.parse(v.timestamp_raw)||Date.parse(t.timestamp_raw)!==Date.parse(c.timestamp_raw)||Date.parse(t.timestamp_raw)>=s.expiresAt||!files.has(ready.fileId))fail();
   counts.optionalAttached++;
  }
  if(readyByStage.size)fail();
 }
 return counts;
}
// One-time read-only incident observation after verified custody and quota.
// Never expose marker, row, actor, file ID, bytes or exception text.
async function diagnosePendingReceipt({audits,counts,store}={}){
 if(counts?.pending!==1)return {state:'skipped_count'};
 try{
  const pending=audits.filter(a=>a.operation==='receipt.claim'&&!audits.some(t=>['receipt.attach','receipt.abort','receipt.close'].includes(t.operation)&&t.operation_id===parse(a.result_json).terminalId));
  if(pending.length!==1)return {state:'skipped_count'};
  const a=pending[0],c=parse(a.result_json),time=Date.parse(a.timestamp_raw);
  // Restrict to the incident between last known zero and first known one.
  if(!Number.isFinite(time)||time<Date.parse('2026-12-02T09:29:56Z')||time>Date.parse('2026-12-02T23:45:43Z'))return {state:'skipped_scope'};
  if(!hex(c.marker)||!store?.find)return {state:'unavailable'};
  const v=await store.find({marker:c.marker,diagnose:true}),d=v?.diagnostic;
  if(!d||Object.keys(d).length!==2||!['none','unknown','done','closed','unrecognized'].includes(d.fence)||!['none','active','trashed','ambiguous'].includes(d.observation)||v.status!==(d.observation==='active'?'found':'unknown')||Object.keys(v).length!==(d.observation==='active'?3:2))return {state:'unavailable'};
  let state='unknown';
  if(d.observation==='active'){
   if(!fid(v.fileId)||v.fileId===c.oldFileId||audits.some(t=>t.operation==='receipt.attach'&&parse(t.result_json).fileId===v.fileId))state='unverifiable';
   else{
    try{
     const f=await store.read({marker:c.marker,fileId:v.fileId}),{normalizeReceipt}=await import('../d1-staging/app-native/receipt.mjs'),m=await normalizeReceipt(f);
     state=f.fileId===v.fileId&&f.marker===c.marker&&f.folderVerified===true&&['fileName','mimeType','size','sha256'].every(k=>m[k]===c.meta[k])?'verified_unattached':'unverifiable';
    }catch{state='unverifiable';}
   }
  }
  return {state,fence:d.fence,observation:d.observation};
 }catch{return {state:'unavailable'};}
}
module.exports={verifyReceiptWitness,diagnosePendingReceipt};
