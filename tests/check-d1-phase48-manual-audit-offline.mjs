#!/usr/bin/env node
// Phase48 OFFLINE fixture: no network, real cookies, LINE subjects, D1 or real money.
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createPhase48OfflineManualAudit,createPhase48FictionalStore} from
  '../d1-staging/phase48/manual-audit-recovery-offline.mjs';
import {createPhase48OfflineScreen,renderPhase48OfflineMarkup} from
  '../d1-staging/phase48/manual-audit-screen-offline.mjs';

const origin='https://recovery.fixture.invalid';
const secret='STRICTLY_FAKE_PHASE47_KEY_NOT_FOR_DEPLOYMENT_12345';
const owner='U'+'a'.repeat(32),other='U'+'b'.repeat(32);
const OP_OPEN='FICTIONAL_OPENING_SETUP_48';
const OP_ADMIN='FICTIONAL_ADMIN_SETUP_48';
const caseOpen='CASE_SYNTHETIC_OPEN_0048',caseAdmin='CASE_SYNTHETIC_ADMIN_0048';
const scope=operation=>createHmac('sha256',secret).update('scope\n'+owner+'\n'+operation).digest('hex');
const binding=(actor,epoch)=>createHmac('sha256',secret)
  .update('binding\n'+owner+'\n'+actor+'\n'+epoch).digest('hex');
const actor='ADMIN_FIXTURE_123456',epoch='ROLE_EPOCH_12345678';
let now=1000,lookupCount=0,inspectionCounter=0;
const sessions=new Map([
  ['owner',{subject:owner,sessionId:'SESSION_48_1234567890',expiresAt:2000}],
  ['other',{subject:other,sessionId:'ATTACKER_48_12345678',expiresAt:2000}]
]);
const grants=new Map([
  ['setup.opening',{allowed:true,actorKey:actor,epoch,role:'admin'}],
  ['setup.admin',{allowed:true,actorKey:actor,epoch,role:'bootstrap'}]
]);
const opening={scope:scope('setup.opening'),binding:binding(actor,epoch),
  operation:'setup.opening',operationId:OP_OPEN,caseRef:caseOpen,
  state:'manual_review',observations:4,recoveryUntil:900,
  expectedGeneration:1,openingDate:'2027-04-01',amountYen:700};
const admin={scope:scope('setup.admin'),binding:binding(actor,epoch),
  operation:'setup.admin',operationId:OP_ADMIN,caseRef:caseAdmin,
  state:'manual_review',observations:4,recoveryUntil:900,expectedGeneration:0};
const store=createPhase48FictionalStore([opening,admin]);
const good200=()=>({httpStatus:200,body:{status:'committed',operationId:OP_OPEN,
  response:{state:'ready',generation:2,operationId:OP_OPEN,
    openingRowId:'OPENING-22222222-2222-4222-8222-222222222222',
    openingDate:'2027-04-01',amountYen:700}}});
const pending=()=>({httpStatus:202,body:{status:'pending_or_not_found',
  operationId:OP_OPEN,retryWithSameOperationId:true}});
let reply=pending,afterLookup=()=>{},block=null;
const request=(cookieToken='owner',patch={})=>({
  method:'POST',origin,fetchSite:'same-origin',
  csrf:'synthetic-valid-csrf',cookieToken,...patch
});
const makeBroker=()=>createPhase48OfflineManualAudit({
  offlineOnly:true,origin,hmacKey:secret,now:()=>now,
  newInspectionRef:()=>('INSPECT_SYNTHETIC_'+String(++inspectionCounter).padStart(5,'0')),
  store,
  authenticate:async r=>sessions.get(r.cookieToken)||null,
  csrfValid:async r=>r.csrf==='synthetic-valid-csrf',
  authorize:async({subject,operation})=>subject===owner?grants.get(operation):null,
  lookupResult:async arg=>{
    lookupCount++;
    if(block)await block;
    afterLookup(arg);
    return reply(arg);
  }
});
const deny=async(p,status)=>assert.rejects(p,e=>e.status===status);

assert.throws(()=>createPhase48OfflineManualAudit({offlineOnly:false}),{status:503});
const api=makeBroker();
await deny(api.openCase(request('owner',{origin:'https://evil.invalid'}),
  {operation:'setup.opening'}),403);
await deny(api.openCase(request('owner',{fetchSite:'cross-site'}),
  {operation:'setup.opening'}),403);
await deny(api.openCase(request('owner',{csrf:'bad'}),{operation:'setup.opening'}),403);
await deny(api.openCase(request('unknown'),{operation:'setup.opening'}),401);
await deny(api.openCase(request('other'),{operation:'setup.opening'}),403);
await deny(api.openCase(request(),{operation:'unexpected'}),400);
const caseInfo=await api.openCase(request(),{operation:'setup.opening'});
assert.deepEqual(caseInfo,{caseRef:caseOpen,operation:'setup.opening',
  label:'初期残高',state:'manual_review',observations:4,
  writeAllowed:false,canInspect:true,canRetryWrite:false,canCreateOperationId:false});
assert.equal(lookupCount,0); // opening the UI never causes an automatic read/retry
for(const forbidden of [owner,OP_OPEN,'700','2027-04-01',secret])
  assert.ok(!JSON.stringify(caseInfo).includes(forbidden),'no protected field in UI');
await deny(api.inspectOnce(request(),{operation:'setup.opening',caseRef:caseAdmin}),404);
grants.get('setup.opening').epoch='REPLACED_ROLE_EPOCH_48';
await deny(api.openCase(request(),{operation:'setup.opening'}),403);
grants.get('setup.opening').epoch=epoch;
grants.get('setup.opening').allowed=false;
await deny(api.openCase(request(),{operation:'setup.opening'}),403);
grants.get('setup.opening').allowed=true;
grants.get('setup.opening').role='member';
await deny(api.openCase(request(),{operation:'setup.opening'}),403);
grants.get('setup.opening').role='admin';

const unknown=await api.inspectOnce(request(),{operation:'setup.opening',caseRef:caseOpen});
assert.equal(lookupCount,1);
assert.equal(unknown.finding,'unresolved');
assert.equal(unknown.writeAllowed,false);
await deny(api.acknowledgeReview(request(),{operation:'setup.opening',
  caseRef:caseOpen,inspectionRef:unknown.inspectionRef,confirm:false}),400);
const recorded=await api.acknowledgeReview(request(),{operation:'setup.opening',
  caseRef:caseOpen,inspectionRef:unknown.inspectionRef,confirm:true});
assert.equal(recorded.action,'external_manual_resolution_required');
assert.equal(recorded.writeAllowed,false);
await deny(api.acknowledgeReview(request(),{operation:'setup.opening',
  caseRef:caseOpen,inspectionRef:unknown.inspectionRef,confirm:true}),409);
assert.equal(lookupCount,1,'acknowledge never replays a lookup/write');
assert.equal(store.inspectionSummaries()[0].finding,'unresolved');
assert.equal(store.inspectionSummaries()[0].acknowledgedAt,now);

reply=good200;
const confirmed=await api.inspectOnce(request(),{operation:'setup.opening',caseRef:caseOpen});
assert.equal(confirmed.finding,'audit_confirmed');
assert.equal(confirmed.writeAllowed,false);
const fakeResponses=[
  {...good200(),body:{...good200().body,response:{...good200().body.response,amountYen:701}}},
  {...good200(),body:{...good200().body,response:{...good200().body.response,
    openingDate:'2027-02-30'}}},
  {...good200(),body:{...good200().body,operationId:'DIFFERENT_OPERATION_48'}},
  {httpStatus:503,body:{error:'audit_unavailable'}},
  pending()
];
for(const fake of fakeResponses){
  reply=()=>fake;
  const out=await api.inspectOnce(request(),{operation:'setup.opening',caseRef:caseOpen});
  assert.equal(out.finding,'unresolved');
  assert.equal(out.writeAllowed,false);
}
reply=good200;
const adminCase=await api.openCase(request(),{operation:'setup.admin'});
assert.equal(adminCase.label,'初期管理者');
assert.equal(adminCase.writeAllowed,false);
assert.equal(lookupCount,7);
const before=store.inspectionSummaries().length;
afterLookup=()=>{sessions.delete('owner');};
await deny(api.inspectOnce(request(),{operation:'setup.opening',caseRef:caseOpen}),401);
assert.equal(store.inspectionSummaries().length,before,
  'revoked session during lookup must not persist a positive finding');
sessions.set('owner',{subject:owner,sessionId:'SESSION_48_1234567890',expiresAt:2000});
afterLookup=()=>{grants.get('setup.opening').epoch='REPLACED_ROLE_EPOCH_48';};
await deny(api.inspectOnce(request(),{operation:'setup.opening',caseRef:caseOpen}),403);
grants.get('setup.opening').epoch=epoch;afterLookup=()=>{};

const unacked=await api.inspectOnce(request(),{operation:'setup.opening',caseRef:caseOpen});
now=1301;
await deny(api.acknowledgeReview(request(),{operation:'setup.opening',
  caseRef:caseOpen,inspectionRef:unacked.inspectionRef,confirm:true}),409);
now=1000;
const concurrency=await api.inspectOnce(request(),{operation:'setup.opening',caseRef:caseOpen});
const promises=await Promise.allSettled([1,2].map(()=>api.acknowledgeReview(request(),{
  operation:'setup.opening',caseRef:caseOpen,
  inspectionRef:concurrency.inspectionRef,confirm:true})));
assert.equal(promises.filter(x=>x.status==='fulfilled').length,1);
assert.equal(promises.filter(x=>x.status==='rejected'&&x.reason.status===409).length,1);

// UI: manual click only, no auto retry, distinct loading/success/warning/error, all buttons locked.
reply=pending;let release;
block=new Promise(resolve=>{release=resolve;});
const screen=createPhase48OfflineScreen({broker:api,makeRequest:()=>request()});
assert.equal(screen.view().canInspect,false);
await screen.open();
assert.equal(screen.view().phase,'case');
const beforeUi=lookupCount;
const inProgress=screen.inspect();
assert.equal(screen.view().busy,true);
assert.equal(screen.view().message.spinner,true);
assert.equal(screen.view().canClose,false);
assert.equal(screen.view().canInspect,false);
const doubleTap=screen.inspect();
release();await Promise.all([inProgress,doubleTap]);block=null;
assert.equal(lookupCount,beforeUi+1);
assert.equal(screen.view().phase,'inspected');
assert.equal(screen.view().message.tone,'warning');
const html=renderPhase48OfflineMarkup(screen.view());
assert.match(html,/role="status" aria-live="polite"/);
assert.match(html,/system-message--warning/);
assert.match(html,/初期残高/);
assert.doesNotMatch(html,/FICTIONAL_OPENING_SETUP_48|700|2027-04-01/);
await screen.acknowledge();
assert.equal(screen.view().phase,'recorded');
assert.equal(screen.view().message.tone,'success');
assert.equal(screen.view().canInspect,false);
screen.close();assert.equal(screen.view().phase,'idle');
const escaped=renderPhase48OfflineMarkup({...screen.view(),
  caseInfo:{caseRef:'<script>alert(1)</script>'},
  message:{tone:'error',text:'<img src=x>',spinner:false}});
assert.match(escaped,/&lt;script&gt;/);
assert.match(escaped,/&lt;img src=x&gt;/);
assert.doesNotMatch(escaped,/<script>|<img src=x>/);
const prior=lookupCount;await screen.open();assert.equal(lookupCount,prior);

// Session expiry must fail closed; never infer write failure or authorize a new ID.
now=2000;
await deny(api.openCase(request(),{operation:'setup.opening'}),401);
// Statically prove no integration into business Worker / no client persist or HTTP dispatch.
const worker=readFileSync('cloudflare-worker/worker.js','utf8');
const server=readFileSync('d1-staging/phase48/manual-audit-recovery-offline.mjs','utf8');
const viewSource=readFileSync('d1-staging/phase48/manual-audit-screen-offline.mjs','utf8');
const matrix=JSON.parse(readFileSync('d1-staging/phase38/api-domain-map.json','utf8'));
assert.equal(matrix.routes.length,47);
assert.ok(matrix.routes.every(x=>x.routing==='GAS_ONLY'));
assert.doesNotMatch(worker,/phase48|manual-audit-recovery-offline/);
assert.doesNotMatch(server+viewSource,/localStorage|sessionStorage|indexedDB|window\.location|fetch\(|setInterval|setTimeout/);
assert.doesNotMatch(server,/bootstrapKey|idToken|Bearer |INSERT INTO|UPDATE .*members/i);
console.log('PASS Phase48 OFFLINE: admin/bootstrap actor+epoch, explicit audit-only, no replay, CAS receipt, escaped UI, GAS_ONLY');
