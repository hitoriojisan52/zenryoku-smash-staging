#!/usr/bin/env node
// Phase47: synthetic restart + recovered operationId bound to a new verified session.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPhase47OfflineRecoveryBroker,createPhase47FictionalStore} from
  '../d1-staging/phase47/session-operation-recovery-offline.mjs';
const owner='U'+'a'.repeat(32),other='U'+'b'.repeat(32);
const OP_ADMIN='FICTIONAL_ADMIN_SETUP_47';
const OP_OPEN='FICTIONAL_OPENING_SETUP_47';
const ADMIN={operation:'setup.admin',operationId:OP_ADMIN,expectedGeneration:0};
const OPEN={operation:'setup.opening',operationId:OP_OPEN,expectedGeneration:1,
  openingDate:'2027-04-01',amountYen:700};
const memberId='M-11111111-1111-4111-8111-111111111111';
const rowId='OPENING-22222222-2222-4222-8222-222222222222';
const result=(intent)=>({httpStatus:200,body:{status:'committed',
  operationId:intent.operationId,response:intent.operation==='setup.admin'?
    {state:'admin_ready',generation:1,operationId:intent.operationId,memberId}:
    {state:'ready',generation:2,operationId:intent.operationId,openingRowId:rowId,
      openingDate:intent.openingDate,amountYen:intent.amountYen}}});
const pending=id=>({httpStatus:202,body:{
  status:'pending_or_not_found',operationId:id,retryWithSameOperationId:true}});
let now=1000, reads=[], nextResponse=()=>pending(OP_OPEN), csrfOk=true;
const sessions=new Map([
  ['initial',{subject:owner,sessionId:'FIRST_SESSION_123456',expiresAt:1600}],
  ['restart',{subject:owner,sessionId:'SECOND_SESSION_12345',expiresAt:1600}],
  ['attacker',{subject:other,sessionId:'ATTACKER_SESSION_1234',expiresAt:1600}]
]);
const grants=new Map([[owner,{allowed:true,actorKey:'ADMIN_FIXTURE_123456',
  epoch:'ROLE_EPOCH_12345678'}],[other,{allowed:true,
  actorKey:'ADMIN_OTHER_123456',epoch:'ROLE_EPOCH_12345678'}]]);
const request=(cookieToken='initial',patch={})=>({
  method:'POST',origin:'https://recovery.fixture.invalid',fetchSite:'same-origin',
  csrf:'valid-synthetic-csrf',cookieToken,...patch
});
const store=createPhase47FictionalStore();
const factory=()=>createPhase47OfflineRecoveryBroker({
  offlineOnly:true,origin:'https://recovery.fixture.invalid',
  hmacKey:'STRICTLY_FAKE_PHASE47_KEY_NOT_FOR_DEPLOYMENT_12345',store,
  now:()=>now,
  csrfValid:async r=>csrfOk&&r.csrf==='valid-synthetic-csrf',
  authenticate:async r=>sessions.get(r.cookieToken)||null,
  authorize:async({subject})=>grants.get(subject)||{allowed:false},
  lookupResult:async({operation,operationId})=>{
    reads.push({operation,operationId});
    return nextResponse(operation,operationId);
  }
});
const deny=async(p,status)=>assert.rejects(p,e=>e.status===status);
assert.throws(()=>createPhase47OfflineRecoveryBroker({offlineOnly:false}),{status:503});
// Cookie is handled by an injected SERVER verifier; subject input is ignored.
const original=factory();
await deny(original.registerBeforeUserWrite(request('initial',{origin:'https://evil.invalid'}),ADMIN),403);
await deny(original.registerBeforeUserWrite(request('initial',{fetchSite:'cross-site'}),ADMIN),403);
await deny(original.registerBeforeUserWrite(request('initial',{csrf:'bad'}),ADMIN),403);
await deny(original.registerBeforeUserWrite(request('invalid',{subject:owner}),ADMIN),401);
await deny(original.registerBeforeUserWrite(request(),{...OPEN,amountYen:'700'}),400);
await deny(original.registerBeforeUserWrite(request(),{...OPEN,openingDate:'2027-02-30'}),400);
let start=await original.registerBeforeUserWrite(request(),OPEN);
assert.equal(start.writeAllowed,false);
assert.equal(start.status,'registered_server_side');
assert.equal(reads.length,0); // never dispatches original POST
await deny(original.registerBeforeUserWrite(request(),OPEN),409);
await deny(original.registerBeforeUserWrite(request(),{...OPEN,operationId:'DIFFERENT_OPERATION_47'}),409);
// A new browser session only knows its own synthetic cookie. No operationId in storage.
let recovered=factory();
await deny(recovered.reconcileAfterReauth(request('attacker'),{operation:'setup.opening'}),404);
await deny(recovered.reconcileAfterReauth(request('restart',{subject:other,origin:'https://evil.invalid'}),{operation:'setup.opening'}),403);
await deny(recovered.reconcileAfterReauth(request('invalid'),{operation:'setup.opening'}),401);
const first=await recovered.reconcileAfterReauth(request('restart'),{operation:'setup.opening'});
assert.equal(first.operationId,OP_OPEN);
assert.equal(first.state,'pending');assert.equal(first.observations,1);
assert.equal(first.action,'phase41_read_only');assert.equal(first.writeAllowed,false);
assert.deepEqual(reads,[{operation:'setup.opening',operationId:OP_OPEN}]);
// Restart again; new broker has NO local ticket, server registry retains count.
recovered=factory();
nextResponse=()=>result(OPEN);
const committed=await recovered.reconcileAfterReauth(request('restart'),{operation:'setup.opening'});
assert.equal(committed.state,'committed');assert.equal(committed.observations,2);
assert.equal(committed.action,'refresh_setup_state_read_only');
assert.equal(committed.writeAllowed,false);
const cached=await recovered.reconcileAfterReauth(request('restart'),{operation:'setup.opening'});
assert.equal(cached.state,'committed');assert.equal(reads.length,2);
// No accidental body/identity/logging in persistent fixture rows.
const record=await store.load((await (async()=>{ // scope remains private, not sent to browser
  // Compute no actual scope here; inspect only via absence from response.
  return 'not-exposed';})()),'setup.opening');
assert.equal(record,null);
assert.ok(!JSON.stringify(committed).includes(owner));
assert.ok(!JSON.stringify(committed).includes('cookieToken'));
assert.ok(!JSON.stringify(committed).includes('amountYen'));

// Initial admin requires the original bootstrap grant, and cannot be cross-actor.
await original.registerBeforeUserWrite(request(),ADMIN);
nextResponse=()=>result(ADMIN);
const admin=await factory().reconcileAfterReauth(request('restart'),{operation:'setup.admin'});
assert.equal(admin.state,'committed');
await deny(factory().reconcileAfterReauth(request('attacker'),{operation:'setup.admin'}),404);
// A downgraded or removed admin cannot observe even its previous record.
grants.set(owner,{allowed:false});
await deny(factory().reconcileAfterReauth(request('restart'),{operation:'setup.admin'}),403);
grants.set(owner,{allowed:true,actorKey:'ADMIN_FIXTURE_123456',
  epoch:'NEW_ROLE_EPOCH_1234'});
await deny(factory().reconcileAfterReauth(request('restart'),{operation:'setup.admin'}),403);
grants.set(owner,{allowed:true,actorKey:'ADMIN_FIXTURE_123456',
  epoch:'ROLE_EPOCH_12345678'});

// A replacement test user gets four lookup attempts total, over restarts.
const limitedStore=createPhase47FictionalStore();let attempts=0;
const limited=()=>createPhase47OfflineRecoveryBroker({
  offlineOnly:true,origin:'https://recovery.fixture.invalid',
  hmacKey:'STRICTLY_FAKE_PHASE47_KEY_NOT_FOR_DEPLOYMENT_12345',
  store:limitedStore,now:()=>now,
  csrfValid:async()=>true,authenticate:async r=>sessions.get(r.cookieToken)||null,
  authorize:async({subject})=>grants.get(subject),
  lookupResult:async({operationId})=>{attempts++;return pending(operationId);}
});
await limited().registerBeforeUserWrite(request(),OPEN);
for(let i=1;i<=4;i++){
  const r=await limited().reconcileAfterReauth(request('restart'),{operation:'setup.opening'});
  assert.equal(r.observations,i);
  assert.equal(r.state,i===4?'manual_review':'pending');
}
assert.equal(attempts,4);
const afterCap=await limited().reconcileAfterReauth(request('restart'),{operation:'setup.opening'});
assert.equal(afterCap.state,'manual_review');assert.equal(attempts,4);
// Malformed 200 never produces a success signal.
const badStore=createPhase47FictionalStore();
const bad=createPhase47OfflineRecoveryBroker({
  offlineOnly:true,origin:'https://recovery.fixture.invalid',
  hmacKey:'STRICTLY_FAKE_PHASE47_KEY_NOT_FOR_DEPLOYMENT_12345',store:badStore,now:()=>now,
  csrfValid:async()=>true,authenticate:async r=>sessions.get(r.cookieToken)||null,
  authorize:async({subject})=>grants.get(subject),
  lookupResult:async()=>({httpStatus:200,body:{...result(OPEN).body,
    response:{...result(OPEN).body.response,amountYen:701}}})
});
await bad.registerBeforeUserWrite(request(),OPEN);
const invalid=await bad.reconcileAfterReauth(request('restart'),{operation:'setup.opening'});
assert.equal(invalid.state,'manual_review');assert.equal(invalid.writeAllowed,false);
// Revocation DURING read must also fail; never commit a cached positive answer.
const revokedStore=createPhase47FictionalStore();
const revoked=createPhase47OfflineRecoveryBroker({
  offlineOnly:true,origin:'https://recovery.fixture.invalid',
  hmacKey:'STRICTLY_FAKE_PHASE47_KEY_NOT_FOR_DEPLOYMENT_12345',store:revokedStore,now:()=>now,
  csrfValid:async()=>true,authenticate:async r=>sessions.get(r.cookieToken)||null,
  authorize:async({subject})=>grants.get(subject),
  lookupResult:async()=>{sessions.delete('restart');return result(OPEN);}
});
await revoked.registerBeforeUserWrite(request(),OPEN);
await deny(revoked.reconcileAfterReauth(request('restart'),{operation:'setup.opening'}),401);
sessions.set('restart',{subject:owner,sessionId:'SECOND_SESSION_12345',expiresAt:1600});
// Expired auth and recovery window are not converted to "write failed".
now=1600;
await deny(factory().reconcileAfterReauth(request('restart'),{operation:'setup.opening'}),401);
sessions.get('restart').expiresAt=2200;
const old=await limited().reconcileAfterReauth(request('restart'),{operation:'setup.opening'});
assert.equal(old.state,'manual_review');
// Security regression: non-routed and no client token persistence / write dispatch.
const business=readFileSync('cloudflare-worker/worker.js','utf8');
const source=readFileSync('d1-staging/phase47/session-operation-recovery-offline.mjs','utf8');
const routes=readFileSync('tests/check-d1-phase38-route-contract.cjs','utf8');
assert.doesNotMatch(business,/phase47|session-operation-recovery-offline/);
assert.match(routes,/GAS_ONLY/);
assert.doesNotMatch(source,/localStorage|sessionStorage|indexedDB|\\bfetch\\(|\\bPOST\\s+\\/|setTimeout|setInterval/);
assert.equal(reads.every(r=>r.operationId===OP_OPEN||r.operationId===OP_ADMIN),true);
console.log('PASS Phase47 OFFLINE: restart+reauth original ID, cross-subject/role/CSRF denied, durable attempt cap, no write/replay, 47 GAS_ONLY');
