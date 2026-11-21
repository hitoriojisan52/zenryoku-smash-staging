#!/usr/bin/env node
'use strict';
// All subjects, keys, audit rows and dates are synthetic. No network I/O.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {handlePhase41SetupResult} from '../d1-staging/phase41/operation-result-api.mjs';

const subject='U'+'a'.repeat(32), other='U'+'b'.repeat(32);
const member='M-FICTIONAL-1', second='M-FICTIONAL-2';
const token='T'.repeat(40), secret='s'.repeat(48);
const env={
  PHASE41_ISOLATED_FIXTURE:'true',
  LINE_LOGIN_CHANNEL_ID:'fictional-channel',
  PHASE39_BOOTSTRAP_KEY:secret,
  PHASE39_BOOTSTRAP_SUB_SHA256:createHash('sha256').update(subject).digest('hex')
};
let actor=subject, valid=true, active=true, auditError=false, memberError=false;
const rows=new Map();
const hash='a'.repeat(64);
const claims=() => ({sub:actor,iss:'https://access.line.me',aud:env.LINE_LOGIN_CHANNEL_ID,
  exp:Math.floor(Date.now()/1000)+(valid?3600:-10)});
const db={
  prepare(sql) {
    return {
      args:[],bind(...args){this.args=args;return this;},
      async first(){
        if(sql.includes('FROM members WHERE line_user_id')){
          if(memberError) throw Error('fake D1 failure');
          if(!active) return null;
          if(this.args[0]===subject) return {member_id:member};
          if(this.args[0]===other) return {member_id:second};
          return null;
        }
        if(sql.includes('FROM operation_audit WHERE operation_id')){
          if(auditError) throw Error('fake D1 failure');
          return rows.get(this.args[0])||null;
        }
        throw Error('unexpected query');
      }
    };
  }
};
const verifyIdToken=async t => {
  if(t!==token) throw Error('fake token rejected');
  return claims();
};
async function call(operationId,operation='setup.admin',override={}) {
  const request=new Request('https://fictional.invalid/d1-pilot/setup/result',{
    method:'POST',
    headers:{'content-type':'application/json','authorization':'Bearer '+(override.token||token),
      'x-setup-authorization':override.secret||secret},
    body:JSON.stringify(override.body||{operationId,operation})
  });
  const response=await handlePhase41SetupResult(request,override.env||env,{
    db:override.db||db,verifyIdToken
  });
  return {status:response.status,data:await response.json(),
    headers:response.headers};
}
const adminId='OP-FICTIONAL-ADMIN',openingId='OP-FICTIONAL-OPENING';
const adminResponse={state:'admin_ready',generation:1,memberId:member,operationId:adminId};
const openingResponse={state:'ready',generation:2,
  openingRowId:'OPENING-12345678-1234-1234-1234-123456789012',
  openingDate:'2027-04-01',amountYen:700,operationId:openingId};
const setRow=(id,op,who,response)=>rows.set(id,{operation:op,actor_member_id:who,
  result_json:JSON.stringify({requestHash:hash,response})});

let r=await call(adminId,'setup.admin',{env:{...env,PHASE41_ISOLATED_FIXTURE:'false'}});
assert.equal(r.status,503);
assert.equal(rows.size,0);
// The initial admin member is not yet present during an in-flight write.
active=false;
r=await call(adminId);
assert.equal(r.status,202);
active=true;
r=await call(adminId);
assert.equal(r.status,202);
assert.equal(r.data.status,'pending_or_not_found');
assert.equal(r.data.retryWithSameOperationId,true);
assert.ok(!r.headers.get('cache-control')?.includes('public'));
assert.equal(r.headers.get('cache-control'),'no-store');
setRow(adminId,'setup.admin',member,adminResponse);
r=await call(adminId);
assert.equal(r.status,200);
assert.deepEqual(r.data.response,adminResponse);
assert.equal(r.data.status,'committed');
assert.ok(!JSON.stringify(r.data).includes(secret));
assert.ok(!JSON.stringify(r.data).includes(subject));
assert.ok(!JSON.stringify(r.data).includes(hash));

setRow(openingId,'setup.opening',member,openingResponse);
r=await call(openingId,'setup.opening');
assert.equal(r.status,200);
assert.equal(r.data.response.amountYen,700);
r=await call(adminId,'setup.opening');
assert.equal(r.status,404); // cross-operation
r=await call(adminId,'setup.admin',{secret:'WRONG'+secret});
assert.equal(r.status,403);
r=await call(adminId,'setup.admin',{token:'X'.repeat(40)});
assert.equal(r.status,401);
valid=false;
r=await call(adminId);
assert.equal(r.status,401);
valid=true;
actor=other;
r=await call(adminId);
assert.equal(r.status,403); // bootstrap subject hash
r=await call(openingId,'setup.opening');
assert.equal(r.status,404); // another currently valid admin cannot view
actor=subject;
active=false;
r=await call(openingId,'setup.opening');
assert.equal(r.status,403);
active=true;
r=await call(adminId,'setup.admin',{body:{operation:'setup.admin',operationId:adminId,role:'admin'}});
assert.equal(r.status,400);
r=await call('short');
assert.equal(r.status,400);
rows.set(openingId,{operation:'setup.opening',actor_member_id:member,result_json:'{corrupt'});
r=await call(openingId,'setup.opening');
assert.equal(r.status,503);
setRow(openingId,'setup.opening',member,openingResponse);
auditError=true;
r=await call(openingId,'setup.opening');
assert.equal(r.status,503);
auditError=false;
memberError=true;
r=await call(openingId,'setup.opening');
assert.equal(r.status,503);
memberError=false;
r=await call(openingId,'setup.opening',{db:{prepare:null}});
assert.equal(r.status,503);
assert.equal(rows.size,2); // read-only inquiry has not modified audit
console.log('PASS phase41 read-only inquiry: isolated-off switch, pending-or-unknown, '
  +'LINE/role/owner, admin bootstrap, audit response, no secrets, fail-closed');
