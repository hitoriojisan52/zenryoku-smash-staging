/**
 * Phase115 FULLY SYNTHETIC / OFFLINE ONLY. No HTTP/Worker/D1/LINE/real keys.
 * Assumes server is an already trusted DB+session snapshot injected by a
 * fictional same-origin BFF. NEVER use browser-supplied server/key objects.
 * Reauth evidence issuance, complete-history verification and native D1
 * transaction boundaries are NOT implemented here.
 */
import {createHmac, timingSafeEqual} from 'node:crypto';
import {planSyntheticBatch} from '../phase114/d1-batch-contract-offline.mjs';

const HASH=/^[0-9a-f]{64}$/;
const ID=/^[A-Za-z0-9_-]{12,80}$/;
const VERSION='SYN_P112_V1';
const reject=()=>{throw Error('SYN_P115_NO_GO');};
function object(x, names) {
  if (!x || typeof x!=='object' || Array.isArray(x) ||
      Object.keys(x).some(k=>!names.includes(k)) ||
      names.some(k=>!(k in x))) reject();
}
function canonical(value) {
  if (Array.isArray(value)) return '['+value.map(canonical).join(',')+']';
  if (value && typeof value==='object') {
    return '{'+Object.keys(value).sort().map(k=>
      JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';
  }
  return JSON.stringify(value);
}
function mac(key, arr) {
  if (!Buffer.isBuffer(key) || key.length<32) reject();
  return createHmac('sha256',key).update(canonical(arr),'utf8').digest('hex');
}
function matches(left,right) {
  return typeof right==='string' && HASH.test(right) &&
    timingSafeEqual(Buffer.from(left,'hex'),Buffer.from(right,'hex'));
}
function ring(source) {
  if (!source || typeof source!=='object' || Array.isArray(source)) reject();
  let active;
  for(const [kid,entry] of Object.entries(source)) {
    if(!ID.test(kid)) reject();
    object(entry,['key','status']);
    if(!Buffer.isBuffer(entry.key)||entry.key.length<32||
       !['active','verify_only','revoked'].includes(entry.status)) reject();
    if(entry.status==='active') {
      if(active) reject();
      active={kid,key:entry.key};
    }
  }
  if(!active) reject();
  return {active,read(kid) {
    if(!ID.test(kid) || !source[kid] ||
       source[kid].status==='revoked') reject();
    return source[kid].key;
  }};
}
function validDate(s) {
  if(typeof s!=='string'|| !/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const [y,m,d]=s.split('-').map(Number);
  const leap=(y%4===0&&y%100!==0)||y%400===0;
  return y>=1 && m>=1 && m<=12 && d>=1 &&
    d<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
}
function validateRequest(request) {
  object(request,['operation','operationId','payload']);
  const generation=request.operation==='setup.admin'?0:
                   request.operation==='setup.opening'?1:-1;
  if(generation<0||!ID.test(request.operationId))reject();
  const p=request.payload;
  if(generation===0) {
    object(p,['displayName','nameKana']);
    if(Object.values(p).some(v=>typeof v!=='string'||!v.trim()||v.length>100))
      reject();
  } else {
    object(p,['openingDate','amountYen']);
    if(!validDate(p.openingDate)||!Number.isSafeInteger(p.amountYen)||
       p.amountYen<0)reject();
  }
  return generation;
}

/** Return SQL plan only; no credentials and no browser-triggered write. */
export function syntheticSignedBatchPlan(request,server,keys) {
  const generation=validateRequest(request);
  object(server,['now','snapshot','session','reauth','previousAdmin']);
  object(keys,['intent','audit','reauthKey']);
  const intents=ring(keys.intent),audits=ring(keys.audit);
  if(!Buffer.isBuffer(keys.reauthKey)||keys.reauthKey.length<32 ||
     !Number.isSafeInteger(server.now)||server.now<=0)reject();
  const s=server.snapshot,ss=server.session,r=server.reauth;
  object(s,['state','generation','revision','subjectHash','actorKey',
    'role','roleEpoch','authorityEpoch','setupRevision','active',
    'historyComplete','nextRoleEpoch']);
  object(ss,['sessionHash','browserHash','csrfHash','subjectHash',
    'actorKey','expiresAt','revokedAt']);
  object(r,['issuedAt','proof']);
  if(s.generation!==generation ||s.revision!==generation+1||
     s.setupRevision!==s.revision ||s.state!==(
       generation===0?'uninitialized':'admin_ready') ||
     s.role!==(generation===0?'bootstrap':'admin') ||
     s.active!==true||s.historyComplete!==true||
     !HASH.test(s.subjectHash)||!ID.test(s.actorKey)||!ID.test(s.roleEpoch)||
     s.authorityEpoch!==s.roleEpoch ||
     ss.subjectHash!==s.subjectHash||ss.actorKey!==s.actorKey||
     ![ss.sessionHash,ss.browserHash,ss.csrfHash].every(x=>HASH.test(x))||
     !Number.isSafeInteger(ss.expiresAt)||ss.expiresAt<=server.now||
     ss.revokedAt!==null ||
     !Number.isSafeInteger(r.issuedAt)||r.issuedAt>server.now||
     server.now-r.issuedAt>300)reject();
  const proof=mac(keys.reauthKey,[VERSION,'reauth',ss.sessionHash,
    ss.browserHash,ss.csrfHash,s.subjectHash,s.actorKey,s.roleEpoch,r.issuedAt]);
  if(!matches(proof,r.proof))reject();
  if(generation===0) {
    if(!ID.test(s.nextRoleEpoch)||s.nextRoleEpoch===s.roleEpoch||
       server.previousAdmin!==null)reject();
  } else {
    if(s.nextRoleEpoch!==null)reject();
  }
  let previous=null;
  if(generation===1) {
    previous=server.previousAdmin;
    object(previous,['operationId','receiptMac','sealMac','intentKeyId',
      'auditKeyId','ownerSubjectHash','ownerActorKey','resultingGeneration',
      'expectedGeneration']);
    if(!ID.test(previous.operationId) ||
       previous.operationId===request.operationId ||
       !HASH.test(previous.receiptMac)||!HASH.test(previous.sealMac)||
       previous.ownerSubjectHash!==s.subjectHash||
       previous.ownerActorKey!==s.actorKey ||
       previous.expectedGeneration!==0||previous.resultingGeneration!==1)reject();
    // Prior intent MAC is an attested DB value, NOT reconstructed from raw
    // admin payload (which Phase114 does not durably store). Gap stays No-Go.
    intents.read(previous.intentKeyId);
    const check=mac(audits.read(previous.auditKeyId),[
      VERSION,previous.operationId,s.subjectHash,s.actorKey,
      'setup.admin',0,'committed',1,previous.receiptMac,
      previous.intentKeyId,previous.auditKeyId
    ]);
    if(!matches(check,previous.sealMac))reject();
  } else if(server.previousAdmin!==null)reject();
  // Current signing key IDs are chosen ONLY from server-owned active rings.
  const receiptMac=mac(intents.active.key,[
    request.operation,request.operationId,generation,request.payload]);
  const sealMac=mac(audits.active.key,[
    VERSION,request.operationId,s.subjectHash,s.actorKey,request.operation,
    generation,'committed',generation+1,receiptMac,
    intents.active.kid,audits.active.kid]);
  const input={
    operation:request.operation,operationId:request.operationId,
    expectedGeneration:generation,subjectHash:s.subjectHash,actorKey:s.actorKey,
    sessionHash:ss.sessionHash,browserHash:ss.browserHash,csrfHash:ss.csrfHash,
    now:server.now,roleEpoch:s.roleEpoch,receiptMac,sealMac,
    intentKeyId:intents.active.kid,auditKeyId:audits.active.kid
  };
  if(generation===0)input.nextRoleEpoch=s.nextRoleEpoch;
  else Object.assign(input,{
    openingDate:request.payload.openingDate,
    amountYen:request.payload.amountYen,
    previousAdminOperationId:previous.operationId,
    previousAdminReceiptMac:previous.receiptMac,
    previousAdminSealMac:previous.sealMac,
    previousAdminIntentKeyId:previous.intentKeyId,
    previousAdminAuditKeyId:previous.auditKeyId
  });
  return planSyntheticBatch(input);
}
