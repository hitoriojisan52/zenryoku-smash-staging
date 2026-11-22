#!/usr/bin/env node
// Purely fictional offline integration of Phase41 responses and Phase46 gate.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createPhase46RecoveryTicket,observePhase46Lookup} from '../d1-staging/phase46/unknown-result-recovery-offline.mjs';
import {handlePhase41SetupResult} from '../d1-staging/phase41/operation-result-api.mjs';

const operationId='FICTIONAL_SETUP_ADMIN_46';
const openingId='FICTIONAL_SETUP_OPENING_46';
const memberId='M-11111111-1111-4111-8111-111111111111';
const rowId='OPENING-22222222-2222-4222-8222-222222222222';
const sub='U'+'a'.repeat(32), other='U'+'b'.repeat(32);
const bootstrap='synthetic-key-'+('S'.repeat(40));
const sha=x=>createHash('sha256').update(x).digest('hex');
const env={LINE_LOGIN_CHANNEL_ID:'fictional-channel',
  PHASE39_BOOTSTRAP_KEY:bootstrap,PHASE39_BOOTSTRAP_SUB_SHA256:sha(sub),
  PHASE41_ISOLATED_FIXTURE:'true'};
const goodVerify=async()=>({aud:env.LINE_LOGIN_CHANNEL_ID,iss:'https://access.line.me',
  sub,exp:Math.floor(Date.now()/1000)+300});
const request=(operation,id,key=bootstrap)=>new Request('https://fixture.invalid/d1-pilot/setup/result',{
  method:'POST',headers:{'content-type':'application/json','authorization':'Bearer '+('z'.repeat(42)),
    'x-setup-authorization':key},body:JSON.stringify({operation,operationId:id})
});
let adminPresent=false,adminAudit=null,openingAudit=null;
const db={
  prepare(sql){
    return {
      bind(...params){
        return {
          async first(){
            if(sql.includes('FROM members'))return adminPresent && params[0]===sub?{member_id:memberId}:null;
            if(sql.includes('FROM operation_audit'))
              return params[0]===operationId?adminAudit:
                params[0]===openingId?openingAudit:null;
            throw new Error('unexpected mock SQL');
          }
        };
      }
    };
  }
};
const get=async(operation,id)=>handlePhase41SetupResult(request(operation,id),env,{
  db,verifyIdToken:goodVerify
});
const json=async r=>({httpStatus:r.status,body:await r.json()});
const newAdmin=()=>createPhase46RecoveryTicket({operation:'setup.admin',
  operationId,expectedGeneration:0});
const newOpening=()=>createPhase46RecoveryTicket({operation:'setup.opening',
  operationId:openingId,expectedGeneration:1,openingDate:'2027-04-01',amountYen:700});
const check=(t,phase,action)=>{assert.equal(t.phase,phase);assert.equal(t.action,action);
  assert.equal(t.writeAllowed,false);assert.ok(Object.isFrozen(t));};
const adminResponse={state:'admin_ready',generation:1,memberId,operationId};
const openingResponse={state:'ready',generation:2,openingRowId:rowId,
  openingDate:'2027-04-01',amountYen:700,operationId:openingId};
const audit=(operation,response)=>({operation,actor_member_id:memberId,
  result_json:JSON.stringify({requestHash:'f'.repeat(64),response})});

assert.throws(()=>createPhase46RecoveryTicket({operation:'setup.admin',
  operationId:'SHORT',expectedGeneration:0}),{status:409});
assert.throws(()=>createPhase46RecoveryTicket({operation:'setup.admin',
  operationId,expectedGeneration:1}),{status:409});
assert.throws(()=>createPhase46RecoveryTicket({operation:'setup.opening',
  operationId:openingId,expectedGeneration:1,openingDate:'2027-02-30',amountYen:0}),{status:409});
assert.throws(()=>createPhase46RecoveryTicket({operation:'setup.opening',
  operationId:openingId,expectedGeneration:1,openingDate:'2027-04-01',amountYen:'700'}),{status:409});
assert.throws(()=>createPhase46RecoveryTicket({operation:'setup.opening',
  operationId:openingId,expectedGeneration:1,openingDate:'2027-04-01',amountYen:-1}),{status:409});
let admin=newAdmin();
check(admin,'lookup_only','lookup_same_operation_id');
assert.throws(()=>{admin.operationId='ATTACKER_OP_1234567890'},TypeError);
const pending=await json(await get('setup.admin',operationId));
assert.equal(pending.httpStatus,202);
admin=observePhase46Lookup(admin,pending);
check(admin,'lookup_only','lookup_same_operation_id');
assert.equal(admin.lookups,1);
adminPresent=true;adminAudit=audit('setup.admin',adminResponse);
const committed=await json(await get('setup.admin',operationId));
assert.equal(committed.httpStatus,200);
admin=observePhase46Lookup(admin,committed);
check(admin,'committed','refresh_setup_state_read_only');
assert.throws(()=>observePhase46Lookup(admin,committed),{status:409});
assert.ok(!JSON.stringify(admin).includes(bootstrap));
assert.ok(!JSON.stringify(admin).includes(sub));

let opening=newOpening();
const pendingOpening=await json(await get('setup.opening',openingId));
assert.equal(pendingOpening.httpStatus,202);
opening=observePhase46Lookup(opening,pendingOpening);
openingAudit=audit('setup.opening',openingResponse);
const committedOpening=await json(await get('setup.opening',openingId));
assert.equal(committedOpening.httpStatus,200);
opening=observePhase46Lookup(opening,committedOpening);
check(opening,'committed','refresh_setup_state_read_only');
// A fake, wrong, partial or mismatched 200 cannot unlock user writes.
for(const bad of [
  {status:'committed',operationId:openingId,response:{...openingResponse,amountYen:701}},
  {status:'committed',operationId:openingId,response:{...openingResponse,openingDate:'2027-04-02'}},
  {status:'committed',operationId:'OTHER_OPERATION_123',response:openingResponse},
  {status:'committed',operationId:openingId,response:{...openingResponse,operationId:'OTHER_OPERATION_123'}},
  {status:'committed',operationId:openingId,response:{...openingResponse,generation:3}},
  {status:'pending_or_not_found',operationId:openingId},
  null
]){
  const t=observePhase46Lookup(newOpening(),{httpStatus:200,body:bad});
  check(t,'manual_review','manual_audit_only');
}
for(const outcome of [
  {httpStatus:202,body:{...pendingOpening.body,operationId:'OTHER_OPERATION_123'}},
  {httpStatus:503,body:{error:'audit_unavailable'}},
  {httpStatus:200,body:{...committed.body,operationId:'OTHER_OPERATION_123'}},
  {httpStatus:302,body:{}},
  {httpStatus:404,body:{error:'not_found'}},
  {httpStatus:401,body:{error:'unauthorized'}},
  {httpStatus:403,body:{error:'forbidden'}}
]){
  const t=observePhase46Lookup(newOpening(),outcome);
  assert.notEqual(t.phase,'committed');assert.equal(t.writeAllowed,false);
}
let slow=newOpening();
for(let k=0;k<3;k++){
  slow=observePhase46Lookup(slow,{httpStatus:202,body:pendingOpening.body});
  check(slow,'lookup_only','lookup_same_operation_id');
}
slow=observePhase46Lookup(slow,{transportFailure:true});
check(slow,'manual_review','manual_audit_only');
assert.equal(slow.lookups,4);
assert.throws(()=>observePhase46Lookup({...newOpening()},{httpStatus:202,body:pendingOpening.body}),{status:409});
const missing=observePhase46Lookup(newAdmin(),{httpStatus:503,body:{error:'result_unavailable'}});
check(missing,'lookup_only','lookup_same_operation_id');
const denied=observePhase46Lookup(newAdmin(),{httpStatus:401,body:{error:'unauthorized'}});
check(denied,'authorization_or_result_denied','reauth_then_manual_audit');

// Fail-closed server: corrupted opening audit must NOT return 200 committed.
for(const mutated of [
  {...openingResponse,openingDate:'2027-02-30'},
  {...openingResponse,amountYen:-1},
  {...openingResponse,amountYen:'700'},
  {...openingResponse,generation:3},
  {...openingResponse,openingRowId:'OPENING-not-a-uuid'}
]){
  openingAudit=audit('setup.opening',mutated);
  const answer=await json(await get('setup.opening',openingId));
  assert.equal(answer.httpStatus,503);
  assert.equal(answer.body.error,'audit_unavailable');
  check(observePhase46Lookup(newOpening(),answer),'manual_review','manual_audit_only');
}
openingAudit=audit('setup.opening',openingResponse);
// A different fictional identity cannot obtain the owner's operation result.
const otherClaims=async()=>({...await goodVerify(),sub:other});
const deniedByServer=await handlePhase41SetupResult(request('setup.opening',openingId),env,{
  db,verifyIdToken:otherClaims});
assert.equal(deniedByServer.status,403);
// Existing business Worker and 47 routing remain unchanged.
const business=readFileSync('cloudflare-worker/worker.js','utf8');
const routing=readFileSync('tests/check-d1-phase38-route-contract.cjs','utf8');
const phase46=readFileSync('d1-staging/phase46/unknown-result-recovery-offline.mjs','utf8');
assert.doesNotMatch(business,/phase46|unknown-result-recovery-offline/);
assert.match(routing,/GAS_ONLY/);
assert.doesNotMatch(phase46,/\bfetch\(|localStorage|sessionStorage|authorization:|setInterval|setTimeout/);
console.log('PASS Phase46 OFFLINE: true Phase41 202->200, audit corruption 503, 4-lookups cap, no new write, 47 GAS_ONLY');
