#!/usr/bin/env node
// Phase50 FICTIONAL .invalid only. No network, native D1, real cookies/LINE or money.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createPhase50OfflineAuditBff} from
  '../d1-staging/phase50/bff-audit-fence-offline.mjs';
const origin='https://audit.fixture.invalid';
const actualOrigin='https://audit.fixture.invalid'; // never a deployed URL
const path='/api/audit/manual/acknowledge';
const csrf='C'.repeat(43),sess='S'.repeat(43),browser='B'.repeat(43);
const owner='U'+'a'.repeat(32);
const ref='INSPECT_FAKE_PHASE50_00001',caseRef='CASE_FAKE_PHASE50_00001';
let now=1000,live=true,grantValid=true,grantRole='admin',grantEpoch='EPOCH_FAKE_000001';
let grantSource='same-atomic-fixture',authRevision=1,sessionRevoked=false;
let atomicRevoked=false,atomicRole='admin',atomicRevision=1,lossAfterWrite=false;
let onAtomic=()=>{},onGrant=()=>{};
let successes=0,audits=0,grantCalls=0;
const sha=s=>createHash('sha256').update(s).digest('hex');
const original={operation:'setup.opening',caseRef,inspectionRef:ref,confirm:true};
function request(patch={}){
  const payload=patch.body??original;
  const h=new Headers({
    origin, 'sec-fetch-site':'same-origin','content-type':'application/json',
    'x-csrf-token':csrf,
    cookie:'__Host-zs_p45_session='+sess+'; __Host-zs_p45_browser='+browser
  });
  for(const [k,v] of Object.entries(patch.headers||{})){
    if(v===null)h.delete(k);else h.set(k,v);
  }
  return new Request(patch.url??actualOrigin+path,{
    method:patch.method??'POST',
    headers:h,body:(patch.method??'POST')==='GET'?undefined:
      (typeof payload==='string'?payload:JSON.stringify(payload))
  });
}
const store={
  atomicAuthorityFence:true,
  async acknowledgeAtomic(record){
    onAtomic(record);
    if(atomicRevoked||atomicRole!=='admin'||atomicRevision!==record.revision||
      record.caseRef!==caseRef||record.inspectionRef!==ref||
      record.operation!=='setup.opening'||successes>0)return {changed:0,auditInserted:0};
    successes++;audits++;
    if(lossAfterWrite)throw new Error('synthetic_reply_lost');
    return {changed:1,auditInserted:1};
  }
};
const config=()=>({
  offlineOnly:true,authorityBoundary:'same-atomic-fixture',origin,
  hmacKey:'PHASE50_FAKE_HMAC_ISOLATED_ONLY_12345678',now:()=>now,
  store,verifySession:async({sessionToken,browserToken})=>{
    if(sessionToken!==sess||browserToken!==browser||!live)return null;
    return {subject:owner,sessionId:'SESSION_FAKE_001234',expiresAt:1200,
      revoked:sessionRevoked,csrfHash:sha(csrf)};
  },
  authorize:async({subject,operation})=>{
    grantCalls++;onGrant();
    if(subject!==owner||operation!=='setup.opening')return null;
    return {allowed:grantValid,role:grantRole,actorKey:'ACTOR_FAKE_001234',
      epoch:grantEpoch,revision:authRevision,authoritySource:grantSource};
  }
});
const make=()=>createPhase50OfflineAuditBff(config());
const status=async(req,bff=make())=>{
  const res=await bff.acknowledge(req);
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert.equal(res.headers.get('access-control-allow-origin'),null);
  const text=await res.text();
  for(const sensitive of [owner,sess,browser,csrf,'ACTOR_FAKE_001234',ref,
    'operationId','amountYen','openingDate'])assert.ok(!text.includes(sensitive),sensitive);
  return {code:res.status,body:JSON.parse(text)};
};
for(const invalid of [
  {offlineOnly:false},{authorityBoundary:'different-database'},
  {origin:'https://real.example.com'},{store:{atomicAuthorityFence:false,
    acknowledgeAtomic:async()=>({changed:1,auditInserted:1})}}
]){
  assert.throws(()=>createPhase50OfflineAuditBff({...config(),...invalid}),
    e=>e.status===503);
}
const deny=async(p,expected)=>{
  const out=await status(request(p));assert.equal(out.code,expected,p?.name);
  assert.equal(out.body.writeAllowed,false);
};
await deny({url:'https://evil.invalid'+path},403);
await deny({url:origin+'/api/audit/manual/acknowledge?actor=other'},404);
await deny({url:origin+'/api/audit/unlock'},404);
await deny({headers:{origin:'https://evil.invalid'}},403);
await deny({headers:{'sec-fetch-site':'cross-site'}},403);
await deny({headers:{'sec-fetch-site':'same-site'}},403);
await deny({headers:{'sec-fetch-site':null}},403);
await deny({headers:{'x-csrf-token':'X'.repeat(43)}},403);
await deny({headers:{'x-csrf-token':null}},403);
await deny({headers:{cookie:'__Host-zs_p45_session='+sess}},401);
await deny({headers:{cookie:'__Host-zs_p45_session='+sess+
    '; __Host-zs_p45_session='+sess+'; __Host-zs_p45_browser='+browser}},401);
await deny({headers:{cookie:'__Host-zs_p45_session='+sess+
    '; __Host-zs_p45_browser='+browser+'; __Host-zs_p45_browser='+browser}},401);
await deny({headers:{'content-type':'application/x-www-form-urlencoded'}},415);
await deny({body:{...original,operationId:'FORGED_OPERATION_999'}},400);
await deny({body:{...original,confirm:false}},400);
await deny({body:{...original,caseRef:'CASE_OTHER_FICTIONAL_000'}},409);
await deny({body:{...original,inspectionRef:'INSPECT_OTHER_FAKE_0001'}},409);
await deny({body:'{'},400);
await deny({body:' '.repeat(513)},400);
await deny({method:'GET'},403);
assert.equal(successes,0);

live=false;await deny({},401);live=true;
sessionRevoked=true;await deny({},401);sessionRevoked=false;
now=1200;await deny({},401);now=1000;
grantValid=false;await deny({},403);grantValid=true;
grantRole='member';await deny({},403);grantRole='admin';
grantSource='remote-mirror';await deny({},403);grantSource='same-atomic-fixture';
const normal=await status(request());
assert.equal(normal.code,200);
assert.deepEqual(normal.body,{status:'review_recorded',writeAllowed:false,
  canRetryWrite:false,canCreateOperationId:false,
  action:'external_manual_resolution_required'});
assert.equal(successes,1);assert.equal(audits,1);
assert.equal((await status(request())).code,409);
assert.equal(successes,1);assert.equal(audits,1);

function reset(){successes=0;audits=0;atomicRevoked=false;atomicRole='admin';
  atomicRevision=1;lossAfterWrite=false;onGrant=()=>{};onAtomic=()=>{};
  grantValid=true;grantRole='admin';grantSource='same-atomic-fixture';
  authRevision=1;grantEpoch='EPOCH_FAKE_000001';sessionRevoked=false;now=1000;}
reset();
atomicRevoked=true;await deny({},409);atomicRevoked=false;
atomicRole='member';await deny({},409);atomicRole='admin';
atomicRevision=2;await deny({},409);atomicRevision=1;
assert.equal(successes,0);
reset();
let hits=0;
onGrant=()=>{if(++hits===2){atomicRevoked=true;}};
await deny({},409);
assert.equal(successes,0);reset();
onGrant=()=>{if(++hits===4){grantEpoch='CHANGED_EPOCH_FAKE';}};
hits=0;
await deny({},403);
assert.equal(successes,0);reset();
lossAfterWrite=true;
const unknown=await status(request());
assert.equal(unknown.code,503,'lost reply cannot claim successful ack');
assert.equal(successes,1);assert.equal(audits,1);
assert.equal((await status(request())).code,409,'no automatic replay');
reset();

const requests=Array.from({length:8},()=>status(request()));
const results=await Promise.all(requests);
assert.equal(results.filter(r=>r.code===200).length,1);
assert.equal(results.filter(r=>r.code===409).length,7);
assert.equal(successes,1);assert.equal(audits,1);

console.log('PHASE50_FAKE_BFF_CSRF_ORIGIN_COOKIE_AND_INPUT_FAIL_CLOSED_PASS');
console.log('PHASE50_FAKE_AUTHORITY_FENCE_EXPIRY_REVOKE_AND_LOST_RESULT_PASS');
console.log('PHASE50_FAKE_8_CONCURRENT_ACK_ONE_WINNER_PASS');
console.log('PHASE50_NO_REAL_LINE_D1_WORKER_BFF_OR_BUSINESS_WRITES');
