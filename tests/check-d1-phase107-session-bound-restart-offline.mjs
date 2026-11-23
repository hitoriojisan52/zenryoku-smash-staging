import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPhase106OfflineRestartInterlock}
  from '../d1-staging/phase106/restart-audit-interlock-offline.mjs';
import {createPhase107OfflineBoundRestartReview}
  from '../d1-staging/phase107/session-bound-restart-review-offline.mjs';
import {createPhase104OfflineSetupStatusBff}
  from '../d1-staging/phase104/same-origin-setup-status-bff-offline.mjs';
import {createPhase101OfflineFirstRunScreen}
  from '../d1-staging/phase101/first-run-setup-screen-offline.mjs';

// All data is invented and only the isolated, never-deployed Node fixture runs.
const ORIGIN='https://bff.fixture.invalid';
const A='U'+'a'.repeat(32),B='U'+'b'.repeat(32);
const S='S'.repeat(43),T='T'.repeat(43),C='C'.repeat(43),D='D'.repeat(43);
const BROWSER='B'.repeat(43);
const ACT_A='ACTOR_SYN_PHASE107_A01',ACT_B='ACTOR_SYN_PHASE107_B01';
const EPOCH='EPOCH_SYN_PHASE107_123';
const ADMIN_ID='SYN_PHASE107_ADMIN_OP0001',OPEN_ID='SYN_PHASE107_OPEN_OP_0001';
const admin={operation:'setup.admin',operationId:ADMIN_ID,expectedGeneration:0,result:'committed'};
const opening={operation:'setup.opening',operationId:OPEN_ID,expectedGeneration:1,result:'committed'};
const stages=[{state:'uninitialized',generation:0},
  {state:'admin_ready',generation:1},{state:'ready',generation:2}];
const dig=async s=>[...new Uint8Array(await crypto.subtle.digest(
  'SHA-256',new TextEncoder().encode(s)))]
  .map(x=>x.toString(16).padStart(2,'0')).join('');
const own=subject=>subject===A?ACT_A:ACT_B;
const assertNoAccess=response=>{
  assert.notEqual(response.httpStatus,200);
  assert.equal(response.body.writeAllowed,false);
  assert.equal(response.body.requiresServerWriteAuthorization,true);
  assert(!Object.hasOwn(response.body,'state'));
  for(const secret of [A,B,S,T,C,D,ADMIN_ID,OPEN_ID,ACT_A,ACT_B,EPOCH])
    assert(!JSON.stringify(response).includes(secret));
};
const parseCookie=(request,name)=>{
  const items=(request.headers.get('cookie')||'').split(';').map(s=>s.trim());
  const matches=items.filter(s=>s.startsWith(name+'='));
  return matches.length===1?matches[0].slice(name.length+1):null;
};
function request(token=S,csrf=C,patch={}){
  const headers=new Headers({
    cookie:'__Host-zs_p45_browser='+BROWSER+
      '; __Host-zs_p45_session='+token,
    'sec-fetch-site':'same-origin','sec-fetch-mode':'cors',
    'x-csrf-token':csrf,...(patch.headers||{})
  });
  return new Request(patch.url||ORIGIN+'/api/setup/status',
    {method:patch.method||'GET',headers});
}
async function fixture(stage=1,opts={}){
  let now=1000,seq=0,reviewed=0,registryReads=0;
  const records=new Map();
  async function add(token,csrf,subject=A){
    records.set(token,{subject,sessionId:'SESSION_SYN_PHASE107_'+token[0].repeat(8),
      expiresAt:2000,revoked:false,roleEpoch:EPOCH,
      csrf,browserDigest:await dig(BROWSER),csrfDigest:await dig(csrf)});
  }
  await add(S,C);await add(T,D,B);
  const authenticate=async req=>{
    const token=parseCookie(req,'__Host-zs_p45_session');
    const cookie=parseCookie(req,'__Host-zs_p45_browser');
    if(cookie!==BROWSER||!token)return null;
    const row=records.get(token);
    return row?{...row}:null;
  };
  const csrfValid=async(req,row)=>row&&
    req.headers.get('x-csrf-token')===row.csrf;
  const authorize=async({subject,setupState})=>{
    const token=opts.currentToken||S;
    const row=records.get(token);
    if(opts.authorize)return opts.authorize({subject,setupState,row});
    return {allowed:subject===A,role:setupState==='uninitialized'?'bootstrap':'admin',
      actorKey:own(subject),epoch:row.roleEpoch};
  };
  const bff=createPhase104OfflineSetupStatusBff({
    offlineOnly:true,origin:ORIGIN,now:()=>now,
    loadSession:async({sessionToken})=>records.get(sessionToken),
    authorize:async({subject,setupState})=>{
      // Phase104 checks its own injected current role, not client headers.
      const row=records.get(opts.currentToken||S);
      return {allowed:true,role:setupState==='uninitialized'?'bootstrap':'admin',
        epoch:row.roleEpoch};
    },
    readStatus:async()=>({...stages[stage]})
  });
  const readServerRegistry=async owner=>{
    registryReads++;
    const base={...stages[stage],historyComplete:true,revision:8,
      authorityEpoch:owner.authorityEpoch,ownerActorKey:owner.actorKey,
      boundSessionId:owner.sessionId,
      operations:stage===0?[]:stage===1?[admin]:[admin,opening]};
    return opts.onRegistry?opts.onRegistry({owner,base,records,read:registryReads}):base;
  };
  const coordinator=createPhase107OfflineBoundRestartReview({
    offlineOnly:true,fixtureOrigin:ORIGIN,now:()=>now,
    authenticate,csrfValid,authorize,
    readVerifiedStatus:async req=>{
      reviewed++;
      const result=await bff.readOnlySetupStatus(req);
      if(opts.onStatus)await opts.onStatus({records,stage,read:reviewed});
      return result;
    },
    readServerRegistry
  });
  return {coordinator,records,add,setTime:x=>{now=x;},
    statusReads:()=>reviewed,registryReads:()=>registryReads};
}
assert.throws(()=>createPhase107OfflineBoundRestartReview(),e=>e.status===503);
assert.throws(()=>createPhase107OfflineBoundRestartReview({
  offlineOnly:true,fixtureOrigin:'https://live.example',now:()=>1000,
  authenticate:async()=>null,csrfValid:async()=>true,
  authorize:async()=>null,readVerifiedStatus:async()=>null,
  readServerRegistry:async()=>null
}),e=>e.status===503);
for(let stage=0;stage<=2;stage++){
  const fixtureOk=await fixture(stage);
  const out=await fixtureOk.coordinator.reviewAfterRestart(request());
  assert.equal(out.httpStatus,200);
  assert.equal(out.body.mode,
    ['preview_admin_only','preview_opening_only','completed_read_only'][stage]);
  assert.equal(out.body.generation,stage);
  assert.equal(out.body.writeAllowed,false);
  assert.equal(out.body.requiresServerWriteAuthorization,true);
  assert.equal(fixtureOk.statusReads(),2);
  assert.equal(fixtureOk.registryReads(),2);
  for(const secret of [A,B,S,T,C,D,ADMIN_ID,OPEN_ID,ACT_A,ACT_B,EPOCH])
    assert(!JSON.stringify(out).includes(secret));
}
const wrongOrigin=await fixture();
assertNoAccess(await wrongOrigin.coordinator.reviewAfterRestart(
  request(S,C,{url:'https://other.invalid/api/setup/status'})));
assertNoAccess(await wrongOrigin.coordinator.reviewAfterRestart(
  request(S,C,{headers:{'sec-fetch-site':'same-site'}})));
assertNoAccess(await wrongOrigin.coordinator.reviewAfterRestart(
  request(S,C,{headers:{'sec-fetch-mode':'navigate'}})));
assertNoAccess(await wrongOrigin.coordinator.reviewAfterRestart(
  request(S,C,{url:ORIGIN+'/api/setup/status?force=1'})));
assertNoAccess(await wrongOrigin.coordinator.reviewAfterRestart(
  request(S,D)));
assertNoAccess(await wrongOrigin.coordinator.reviewAfterRestart(
  request(T,D)));
wrongOrigin.setTime(2000);
assertNoAccess(await wrongOrigin.coordinator.reviewAfterRestart(request()));

// Phase106's deliberately separate injected status/registry callbacks can
// produce identical values even when one callback reads another session.
// It has no session identity field by design; Phase107 binds the gap.
const raw106=createPhase106OfflineRestartInterlock({
  offlineOnly:true,fixtureOrigin:'https://restart.fixture.invalid',
  readVerifiedStatus:async()=>({httpStatus:200,body:stages[1]}),
  readServerRegistry:async()=>({historyComplete:true,revision:8,
    authorityEpoch:EPOCH,...stages[1],operations:[admin],
    ownerActorKey:ACT_B,boundSessionId:'SOME_OTHER_SYN_SESSION'})
});
assert.equal((await raw106.reviewAfterRestart()).httpStatus,200);
const ownerMismatched=await fixture(1,{onRegistry:({base})=>({
  ...base,ownerActorKey:ACT_B
})});
assertNoAccess(await ownerMismatched.coordinator.reviewAfterRestart(request()));
const sessionMismatched=await fixture(1,{onRegistry:({base})=>({
  ...base,boundSessionId:'SOME_OTHER_SYN_SESSION'
})});
assertNoAccess(await sessionMismatched.coordinator.reviewAfterRestart(request()));
const epochMismatched=await fixture(1,{onRegistry:({base})=>({
  ...base,authorityEpoch:'DIFFERENT_SYN_EPOCH_123'
})});
assertNoAccess(await epochMismatched.coordinator.reviewAfterRestart(request()));

// A same-looking status/registry changing to a different authenticated
// subject after the first read must not pass the later registry read.
const swapped=await fixture(1,{onRegistry:({base,records,read})=>{
  if(read===1)records.set(S,{...records.get(S),subject:B});
  return base;
}});
assertNoAccess(await swapped.coordinator.reviewAfterRestart(request()));
const sessionRotated=await fixture(1,{onRegistry:({base,records,read})=>{
  if(read===1)records.set(S,{...records.get(S),
    sessionId:'SESSION_SYN_REPLACED_12345'});
  return base;
}});
assertNoAccess(await sessionRotated.coordinator.reviewAfterRestart(request()));
const changedEpoch=await fixture(1,{onRegistry:({base,records,read})=>{
  if(read===1)records.set(S,{...records.get(S),
    roleEpoch:'REVOCATION_EPOCH_SYN_999'});
  return base;
}});
assertNoAccess(await changedEpoch.coordinator.reviewAfterRestart(request()));
const revokedMidRead=await fixture(1,{onRegistry:({base,records,read})=>{
  if(read===1)records.set(S,{...records.get(S),revoked:true});
  return base;
}});
assertNoAccess(await revokedMidRead.coordinator.reviewAfterRestart(request()));
const csrfRevoked=await fixture(1,{onRegistry:({base,records,read})=>{
  if(read===1)records.set(S,{...records.get(S),csrf:D,csrfDigest:'0'.repeat(64)});
  return base;
}});
assertNoAccess(await csrfRevoked.coordinator.reviewAfterRestart(request()));
const downgraded=await fixture(1,{authorize:()=>({
  allowed:true,role:'member',actorKey:ACT_A,epoch:EPOCH
})});
assertNoAccess(await downgraded.coordinator.reviewAfterRestart(request()));
const missingHistory=await fixture(1,{onRegistry:({base})=>({
  ...base,historyComplete:false
})});
assertNoAccess(await missingHistory.coordinator.reviewAfterRestart(request()));
const unknown=await fixture(1,{onRegistry:({base})=>({
  ...base,operations:[{...admin,result:'unknown'}]
})});
assertNoAccess(await unknown.coordinator.reviewAfterRestart(request()));
const changedRevision=await fixture(1,{onRegistry:({base,read})=>({
  ...base,revision:read===1?8:9
})});
assertNoAccess(await changedRevision.coordinator.reviewAfterRestart(request()));

// After restart an untrusted registry must not allow Phase101 to mint or
// send a new operation. The model must remain READ ONLY even on success.
let ids=0,writes=0;
const ui=createPhase101OfflineFirstRunScreen({
  offlineOnly:true,fixtureOrigin:'https://setup.fixture.invalid',
  newOperationId:()=>{ids++;return 'PHASE107_NOT_TO_BE_USED_1';},
  adapter:{
    readOnlyStatus:async()=>{
      const response=await unknown.coordinator.reviewAfterRestart(request());
      if(response.httpStatus!==200)throw Error('manual_audit_required');
      return {state:response.body.state,generation:response.body.generation};
    },
    simulateWrite:async()=>{writes++;throw Error('unauthorized write')},
    readOnlyLookup:async()=>{throw Error('no audit ticket')}
  }
});
await ui.refresh();
assert.equal(ui.view().phase,'blocked');
ui.prepare();await ui.confirm();
assert.equal(ids,0);assert.equal(writes,0);
const source=readFileSync(new URL(
  '../d1-staging/phase107/session-bound-restart-review-offline.mjs',
  import.meta.url),'utf8');
assert(!/\b(fetch\s*\(|localStorage|sessionStorage|indexedDB|document\.cookie|D1Database|wrangler)\b/.test(source));
console.log('PHASE107_BOUND_SUBJECT_SESSION_ACTOR_EPOCH_RESTART_READ_ONLY_PASS');
console.log('PHASE107_CROSS_CALLBACK_IDENTITY_SWAP_AND_AUDIT_OWNER_REJECT_PASS');
console.log('PHASE107_NO_DUPLICATE_OPERATION_OR_WRITE_47_GAS_ONLY_UNCHANGED_PASS');
