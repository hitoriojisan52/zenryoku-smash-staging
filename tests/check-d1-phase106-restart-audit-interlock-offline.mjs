import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createPhase104OfflineSetupStatusBff}
 from '../d1-staging/phase104/same-origin-setup-status-bff-offline.mjs';
import {createPhase106OfflineRestartInterlock}
 from '../d1-staging/phase106/restart-audit-interlock-offline.mjs';
import {createPhase101OfflineFirstRunScreen}
 from '../d1-staging/phase101/first-run-setup-screen-offline.mjs';

// Entire test remains SYN/OFFLINE. No real LINE, Cookie or D1 access.
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const SUBJECT='U'+'a'.repeat(32),OTHER='U'+'b'.repeat(32);
const S0='S'.repeat(43),S1='T'.repeat(43),SOTHER='V'.repeat(43);
const C0='C'.repeat(43),C1='D'.repeat(43),COTHER='E'.repeat(43);
const B='B'.repeat(43),ORIGIN='https://bff.fixture.invalid';
const OPADMIN='SYN_P106_OP_ADMIN_00001',OPOPEN='SYN_P106_OP_OPENING_0002';
const EPOCH='EPOCH_SYN_P106_12345678';
let now=1000,stage=0,revision=1,complete=true;
let operations=[],reads=0,lookups=0,writes=0,idsCreated=0;
let current={session:S0,csrf:C0,browser:B};
const sessions=new Map();
const digest=async s=>[...new Uint8Array(await crypto.subtle.digest(
 'SHA-256',new TextEncoder().encode(s)))]
 .map(v=>v.toString(16).padStart(2,'0')).join('');
async function addSession(token,csrf,subject=SUBJECT){
 sessions.set(token,{subject,sessionId:'SESSION_P106_'+token[0].repeat(15),
  expiresAt:now+900,browserDigest:await digest(B),
  csrfDigest:await digest(csrf),revoked:false,roleEpoch:EPOCH});
}
await addSession(S0,C0);await addSession(S1,C1);await addSession(SOTHER,COTHER,OTHER);
const states=[
 {state:'uninitialized',generation:0},
 {state:'admin_ready',generation:1},
 {state:'ready',generation:2}
];
const request=()=>new Request(ORIGIN+'/api/setup/status',{method:'GET',headers:{
 cookie:'__Host-zs_p45_session='+current.session+
  '; __Host-zs_p45_browser='+current.browser,
 'sec-fetch-site':'same-origin','sec-fetch-mode':'cors','x-csrf-token':current.csrf
}});
const bff=createPhase104OfflineSetupStatusBff({
 offlineOnly:true,origin:ORIGIN,now:()=>now,
 loadSession:async({sessionToken})=>sessions.get(sessionToken)||null,
 authorize:async({subject,setupState})=>{
  const row=sessions.get(current.session);
  return {allowed:subject===SUBJECT&&row?.subject===SUBJECT&&!row.revoked,
   role:setupState==='uninitialized'?'bootstrap':'admin',
   epoch:row?.roleEpoch||'NO_EPOCH_123456'};
 },readStatus:async()=>({...states[stage]})
});
const verifiedStatus=async()=>{reads++;return bff.readOnlySetupStatus(request());};
const registry=async()=>{
 lookups++;const session=sessions.get(current.session);
 if(!session||session.revoked||session.subject!==SUBJECT)
  throw Error('SYN_REQUIRE_VERIFIED_SESSION');
 return {historyComplete:complete,revision,authorityEpoch:session.roleEpoch,
  ...states[stage],operations:operations.map(x=>({...x}))};
};
const make=(r=verifiedStatus,a=registry)=>createPhase106OfflineRestartInterlock({
 offlineOnly:true,fixtureOrigin:'https://restart.fixture.invalid',
 readVerifiedStatus:r,readServerRegistry:a
});
const admin={operation:'setup.admin',operationId:OPADMIN,
 expectedGeneration:0,result:'committed'};
const opening={operation:'setup.opening',operationId:OPOPEN,
 expectedGeneration:1,result:'committed'};
async function allow(mode,generation){
 const r=await make().reviewAfterRestart();
 assert.equal(r.httpStatus,200);
 assert.equal(r.body.mode,mode);
 assert.equal(r.body.generation,generation);
 assert.equal(r.body.writeAllowed,false);
 assert.equal(r.body.requiresServerWriteAuthorization,true);
 return r;
}
async function block(handler=make(),code=409){
 const r=await handler.reviewAfterRestart();
 assert.equal(r.httpStatus,code);
 assert.equal(r.body.writeAllowed,false);
 assert.equal(r.body.mode,code===401?'reauth_required':
  code===403?'access_denied':'manual_review');
 assert(!Object.hasOwn(r.body,'state'));
 return r;
}
// Server registry has COMPLETE history even when its row list is empty.
// This may PREVIEW a form only; it is never an authorization to write.
await allow('preview_admin_only',0);
assert.equal(reads,2);assert.equal(lookups,2);
stage=1;operations=[admin];revision++;
current={session:S1,csrf:C1,browser:B};
await allow('preview_opening_only',1);
stage=2;operations=[admin,opening];revision++;
const verified=await allow('completed_read_only',2);
const json=JSON.stringify(verified);
for(const sensitive of [OPADMIN,OPOPEN,SUBJECT,S0,S1,C0,C1,B,EPOCH,
 'amountYen','openingDate','email'])assert(!json.includes(sensitive));
assert.equal(writes,0);assert.equal(idsCreated,0);

// New browser process has no Phase46 in-memory ticket. Unknown, pending or
// manual audit of original operation may NEVER permit a second POST.
stage=1;operations=[admin,{...opening,result:'unknown'}];revision++;await block();
operations=[admin,{...opening,result:'pending'}];revision++;await block();
operations=[admin,{...opening,result:'manual_review'}];revision++;await block();
stage=0;operations=[{...admin,result:'pending'}];revision++;
current={session:S0,csrf:C0,browser:B};await block();

// When a stale status page is reopened, Phase106 blocks the legacy screen's
// read-only adapter; no operation ID is created and simulateWrite is not called.
const freshScreen=createPhase101OfflineFirstRunScreen({
 offlineOnly:true,fixtureOrigin:'https://setup.fixture.invalid',
 newOperationId:()=>{idsCreated++;return 'SYN_P106_NO_REISSUE_123';},
 adapter:{
  readOnlyStatus:async()=>{const r=await make().reviewAfterRestart();
   if(r.httpStatus!==200)throw Error('manual_review_required');
   return {state:r.body.state,generation:r.body.generation};
  },
  simulateWrite:async()=>{writes++;throw Error('MUST_NOT_POST')},
  readOnlyLookup:async()=>{throw Error('MUST_NOT_LOOKUP')}
 }
});
await freshScreen.refresh();
assert.equal(freshScreen.view().phase,'blocked');
freshScreen.prepare();await freshScreen.confirm();
assert.equal(writes,0);assert.equal(idsCreated,0);
assert.equal(freshScreen.view().canConfirm,false);

// Committed business generation lacking its corresponding audit is unsafe.
stage=1;operations=[];revision++;
current={session:S1,csrf:C1,browser:B};await block();
stage=2;operations=[admin];revision++;await block();
operations=[opening,admin];revision++;
await allow('completed_read_only',2); // row order must not matter
for(const rows of [
 [admin,{...opening,operationId:OPADMIN}],
 [admin,{...admin,operationId:'SYN_P106_DUPLICATE_ADMIN'}],
 [admin,{...opening,expectedGeneration:0}],
 [{...admin,operationId:'x'},opening],
 [admin,{...opening,operation:'setup.delete'}]
]){operations=rows;revision++;await block();}
operations=[admin,opening];revision++;
complete=false;await block();
complete=true;
await block(make(verifiedStatus,async()=>({...await registry(),revision:0})));
await block(make(verifiedStatus,async()=>({...await registry(),historyComplete:null})));
await block(make(verifiedStatus,async()=>({...await registry(),
 operations:[admin,opening,{...admin,operationId:'SYN_P106_THIRD_ADMIN'}]})));

// Two authoritative reads must match operation IDs, revision and permission.
let calls=0;
const unstable=make(verifiedStatus,async()=>{
 const v=await registry();
 if(++calls===1)revision++;
 return v;
});
await block(unstable);
stage=2;operations=[admin,opening];revision++;
const inconsistent=make(async()=>{
 const v=await verifiedStatus();
 if(stage===2){stage=1;operations=[admin];revision++;}
 return v;
},registry);
await block(inconsistent);

// Reopened browser has no authority without fresh matching session/CSRF.
stage=1;operations=[admin];revision++;
current={session:SOTHER,csrf:COTHER,browser:B};await block(make(),403);
current={session:S1,csrf:C0,browser:B};await block(make(),401);
current={session:S1,csrf:C1,browser:B};
sessions.get(S1).revoked=true;await block(make(),401);
sessions.get(S1).revoked=false;
now=5000;await block(make(),401);
now=1000;await allow('preview_opening_only',1);

// Registry/CSRF validation failure, transport errors or incomplete evidence
// are never interpreted as an empty operation list.
await block(make(async()=>{throw Error('SYN_OFFLINE_READ_FAIL')},registry),503);
await block(make(async()=>({httpStatus:200,body:{state:'ready',generation:0}}),registry),503);
await block(make(verifiedStatus,async()=>{throw Error('SYN_AUDIT_UNAVAILABLE')}),503);
assert.throws(()=>createPhase106OfflineRestartInterlock({
 offlineOnly:false,fixtureOrigin:'https://restart.fixture.invalid',
 readVerifiedStatus:verifiedStatus,readServerRegistry:registry}));
assert.throws(()=>createPhase106OfflineRestartInterlock({
 offlineOnly:true,fixtureOrigin:'https://production.example.com',
 readVerifiedStatus:verifiedStatus,readServerRegistry:registry}));
const source=fs.readFileSync(path.join(ROOT,'d1-staging/phase106/restart-audit-interlock-offline.mjs'),'utf8');
for(const term of ['historyComplete!==true','writeAllowed:false',
 'readServerRegistry','authorityEpoch','revision','operations.length>2',
 'createPhase106OfflineRestartInterlock','manual_review'])
 assert(source.includes(term),'missing guard '+term);
assert(!/\b(localStorage|sessionStorage|indexedDB|document\.cookie|fetch\s*\(|wrangler|D1Database)\b/.test(source),
 'Phase106 cannot persist tokens or communicate outside');
console.log('PHASE106_RESTART_AFTER_UNKNOWN_RESULT_SERVER_AUDIT_ONLY_PASS');
console.log('PHASE106_NO_OPERATION_REISSUE_NO_DUPLICATE_WRITE_PASS');
console.log('PHASE106_TWO_READ_SESSION_ROLE_REVISION_MISMATCH_FAIL_CLOSED_PASS');
console.log('PHASE106_ALL_FIXTURES_OFFLINE_47_BUSINESS_GAS_ONLY_UNTOUCHED_PASS');
