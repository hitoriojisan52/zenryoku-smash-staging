#!/usr/bin/env node
// Phase115 synthetic-only tests: no HTTP, external DB, env or secrets.
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {syntheticSignedBatchPlan} from '../d1-staging/phase115/synthetic-bff-signed-batch-offline.mjs';

const V='SYN_P112_V1';
const SUBJECT='a'.repeat(64), ACTOR='SYN_P115_OWNER_ACTOR_001';
const E0='SYN_P115_BOOTSTRAP_EPOCH', E1='SYN_P115_ADMIN_EPOCH_002';
const A='SYN_P115_ADMIN_OP_0001', O='SYN_P115_OPEN_OP_00002';
const K1='SYN_P115_INTENT_KEY_001',K2='SYN_P115_INTENT_KEY_002';
const J1='SYN_P115_AUDIT_KEY_001',J2='SYN_P115_AUDIT_KEY_002';
const REAUTH=Buffer.alloc(32,0x45);
const keys1={
  intent:{[K1]:{key:Buffer.alloc(32,0x31),status:'active'}},
  audit:{[J1]:{key:Buffer.alloc(32,0x41),status:'active'}},
  reauthKey:REAUTH
};
const keys2={
  intent:{[K1]:{key:Buffer.alloc(32,0x31),status:'verify_only'},
          [K2]:{key:Buffer.alloc(32,0x32),status:'active'}},
  audit:{[J1]:{key:Buffer.alloc(32,0x41),status:'verify_only'},
         [J2]:{key:Buffer.alloc(32,0x42),status:'active'}},
  reauthKey:REAUTH
};
function sorted(x) {
  if(Array.isArray(x))return '['+x.map(sorted).join(',')+']';
  if(x&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>
    JSON.stringify(k)+':'+sorted(x[k])).join(',')+'}';
  return JSON.stringify(x);
}
const sign=(key,arr)=>createHmac('sha256',key)
  .update(sorted(arr),'utf8').digest('hex');
function fixture(stage) {
  const epoch=stage?E1:E0;
  const session={
    sessionHash:(stage?'1':'0').repeat(64),
    browserHash:'b'.repeat(64),csrfHash:'c'.repeat(64),
    subjectHash:SUBJECT,actorKey:ACTOR,expiresAt:2000,revokedAt:null
  };
  const snapshot={
    state:stage?'admin_ready':'uninitialized',
    generation:stage,revision:stage+1,subjectHash:SUBJECT,actorKey:ACTOR,
    role:stage?'admin':'bootstrap',roleEpoch:epoch,authorityEpoch:epoch,
    setupRevision:stage+1,active:true,historyComplete:true,
    nextRoleEpoch:stage?null:E1
  };
  const reauth={issuedAt:900,proof:sign(REAUTH,[
    V,'reauth',session.sessionHash,session.browserHash,session.csrfHash,
    SUBJECT,ACTOR,epoch,900
  ])};
  return {now:1000,snapshot,session,reauth,previousAdmin:null};
}
const admin={operation:'setup.admin',operationId:A,
  payload:{displayName:'架空 管理者',nameKana:'カクウ'}};
const opening={operation:'setup.opening',operationId:O,
  payload:{openingDate:'2028-02-29',amountYen:0}};
const validAdmin=syntheticSignedBatchPlan(admin,fixture(0),keys1);
assert.deepEqual(validAdmin.map(s=>s.tag),[
  'state','barrier_state','operation','receipt','admin_witness',
  'grant','barrier_grant','session','barrier_session',
  'registry','barrier_registry','seal']);
const adminReceipt=validAdmin.find(s=>s.tag==='receipt').params[4];
const adminSeal=validAdmin.find(s=>s.tag==='seal').params[3];
assert.equal(adminReceipt,sign(keys1.intent[K1].key,
  ['setup.admin',A,0,admin.payload]));
assert.equal(adminSeal,sign(keys1.audit[J1].key,[
  V,A,SUBJECT,ACTOR,'setup.admin',0,'committed',1,adminReceipt,K1,J1]));
const stage1=fixture(1);
stage1.previousAdmin={
  operationId:A,receiptMac:adminReceipt,sealMac:adminSeal,
  intentKeyId:K1,auditKeyId:J1,ownerSubjectHash:SUBJECT,
  ownerActorKey:ACTOR,expectedGeneration:0,resultingGeneration:1
};
const validOpening=syntheticSignedBatchPlan(opening,stage1,keys2);
assert.deepEqual(validOpening.map(s=>s.tag),[
  'state','barrier_state','operation','receipt','opening_witness',
  'registry','barrier_registry','seal']);
const openReceipt=validOpening.find(s=>s.tag==='receipt').params[4];
const openSeal=validOpening.find(s=>s.tag==='seal').params[3];
assert.equal(openReceipt,sign(keys2.intent[K2].key,
  ['setup.opening',O,1,opening.payload]));
assert.equal(openSeal,sign(keys2.audit[J2].key,[
  V,O,SUBJECT,ACTOR,'setup.opening',1,'committed',2,openReceipt,K2,J2]));
const checkSQL=validOpening.find(s=>s.tag==='state');
assert(checkSQL.params.includes(adminReceipt));
assert(checkSQL.params.includes(adminSeal));
assert(checkSQL.params.includes(K1));
assert(checkSQL.params.includes(J1));
assert(!JSON.stringify(validOpening).includes('displayName'));
assert(!JSON.stringify(validOpening).includes('カクウ'));
assert(!JSON.stringify(validOpening).includes(REAUTH.toString('hex')));
const no=(request,server,keys,msg)=>{
  assert.throws(()=>syntheticSignedBatchPlan(request,server,keys),
    /SYN_P115_NO_GO|SYN_P114_/,msg);
};
const copy=x=>structuredClone(x);
let count=0;
const bad=(stage,mutate,description)=>{
  const req=copy(stage?opening:admin);
  const srv=copy(stage?stage1:fixture(0));
  const key=stage?keys2:keys1;
  mutate(req,srv);
  no(req,srv,key,description);
  count++;
};
bad(0,(r)=>r.role='admin','client role spoof');
bad(0,(r)=>r.receiptMac='a'.repeat(64),'client receipt spoof');
bad(0,(r)=>r.subjectHash=SUBJECT,'client owner spoof');
bad(0,(r)=>r.nextRoleEpoch='SYN_P115_FORGED','client epoch spoof');
bad(0,(r)=>r.operationId='bad','short operation ID');
bad(0,(r)=>r.payload.displayName=' ','blank admin');
bad(0,(r)=>r.payload.nameKana='x'.repeat(101),'oversized kana');
bad(0,(_,s)=>s.snapshot.role='admin','role mismatch');
bad(0,(_,s)=>s.snapshot.active=false,'inactive grant');
bad(0,(_,s)=>s.snapshot.roleEpoch='SYN_P115_CHANGED_EPOCH','epoch mismatch');
bad(0,(_,s)=>s.snapshot.historyComplete=false,'history flag absent');
bad(0,(_,s)=>s.snapshot.setupRevision=9,'revision mismatch');
bad(0,(_,s)=>s.session.subjectHash='b'.repeat(64),'owner mismatch');
bad(0,(_,s)=>s.session.expiresAt=1000,'expired session');
bad(0,(_,s)=>s.session.revokedAt=50,'revoked session');
bad(0,(_,s)=>s.session.csrfHash='d'.repeat(64),'wrong csrf');
bad(0,(_,s)=>s.reauth.proof='a'.repeat(64),'wrong reauth signature');
bad(0,(_,s)=>s.reauth.issuedAt=699,'stale reauth');
bad(0,(_,s)=>s.reauth.issuedAt=1001,'future reauth');
bad(0,(_,s)=>s.now=2001,'clock/expiry changed');
bad(0,(_,s)=>s.snapshot.nextRoleEpoch=E0,'unchanged role epoch');
bad(1,(r)=>r.payload.amountYen=-1,'negative opening');
bad(1,(r)=>r.payload.openingDate='2027-02-29','nonexistent leap date');
bad(1,(_,s)=>s.previousAdmin.sealMac='a'.repeat(64),'tampered prior audit');
bad(1,(_,s)=>s.previousAdmin.receiptMac='b'.repeat(64),'tampered prior receipt');
bad(1,(_,s)=>s.previousAdmin.ownerActorKey='SYN_P115_OTHER_OWNER','other owner');
bad(1,(_,s)=>s.previousAdmin.intentKeyId='SYN_P115_UNKNOWN_KEY','unknown prior key');
bad(1,(_,s)=>s.previousAdmin.operationId=O,'reuse prior operation ID');
bad(1,(_,s)=>s.previousAdmin=null,'missing prior proof');
bad(1,(_,s)=>s.snapshot.role='bootstrap','stage role mismatch');
bad(1,(_,s)=>s.snapshot.generation=2,'wrong generation');
bad(1,(r)=>r.auditKeyId=J2,'client key steering');
const revoked={
 ...keys2,
 intent:{...keys2.intent,[K1]:{key:keys2.intent[K1].key,status:'revoked'}}
};
no(opening,stage1,revoked,'revoked previous intent');
const revokedAudit={
 ...keys2,
 audit:{...keys2.audit,[J1]:{key:keys2.audit[J1].key,status:'revoked'}}
};
no(opening,stage1,revokedAudit,'revoked previous audit');
const ambiguous={
 ...keys1,
 intent:{...keys1.intent,[K2]:{key:keys2.intent[K2].key,status:'active'}}
};
no(admin,fixture(0),ambiguous,'two active intent keys');
const missingActive={
 ...keys1,
 intent:{[K1]:{key:keys1.intent[K1].key,status:'verify_only'}}
};
no(admin,fixture(0),missingActive,'no active signing key');
const shortKey={
 ...keys1,
 reauthKey:Buffer.from('short')
};
no(admin,fixture(0),shortKey,'weak reauth key');
const forgedReplay={...opening,operationId:A};
no(forgedReplay,stage1,keys2,'same prior operation');
const changedInput={...opening,payload:{...opening.payload,amountYen:1}};
const changedPlan=syntheticSignedBatchPlan(changedInput,stage1,keys2);
assert.notEqual(changedPlan.find(s=>s.tag==='receipt').params[4],openReceipt);
console.log('SYN Phase115 PASS: 2 plans, '+count+' request/session/history failures, key rotation and MAC binding; Cloudflare/LINE untouched');
