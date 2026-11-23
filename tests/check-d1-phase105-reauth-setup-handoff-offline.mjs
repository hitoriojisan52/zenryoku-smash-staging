import assert from 'node:assert/strict';
import {createPhase101OfflineFirstRunScreen}
  from '../d1-staging/phase101/first-run-setup-screen-offline.mjs';
import {createPhase104OfflineSetupStatusBff}
  from '../d1-staging/phase104/same-origin-setup-status-bff-offline.mjs';

// Phase105: all credentials/data and simulated posts are fictional.
// No LINE SDK, Worker route, D1, external network or browser storage.
const ORIGIN='https://bff.fixture.invalid';
const USER='U'+'a'.repeat(32),OTHER='U'+'b'.repeat(32);
const B='B'.repeat(43),S0='S'.repeat(43),S1='T'.repeat(43),S2='V'.repeat(43);
const C0='C'.repeat(43),C1='D'.repeat(43),C2='E'.repeat(43);
const states=[
  {state:'uninitialized',generation:0},
  {state:'admin_ready',generation:1},
  {state:'ready',generation:2}
];
const digest=async s=>[...new Uint8Array(await crypto.subtle.digest(
  'SHA-256',new TextEncoder().encode(s)))]
  .map(b=>b.toString(16).padStart(2,'0')).join('');
const memberId='M-11111111-1111-4111-8111-111111111111';
const openingRowId='OPENING-22222222-2222-4222-8222-222222222222';

let stage=0, clock=1000, opCount=0, writes=0, audits=0;
let current={session:S0,csrf:C0,browser:B};
const sessionRows=new Map();
const addSession=async(token,csrf,subject=USER,roleEpoch='EPOCH_SYN_P105_123456')=>{
  sessionRows.set(token,{subject,sessionId:'SESSION_SYN_P105_'+token[0].repeat(12),
    expiresAt:clock+900,browserDigest:await digest(B),
    csrfDigest:await digest(csrf),revoked:false,roleEpoch});
};
await addSession(S0,C0);
const revoke=token=>{const rec=sessionRows.get(token);
  if(rec)sessionRows.set(token,{...rec,revoked:true});};
const request=()=>new Request(ORIGIN+'/api/setup/status',{method:'GET',headers:{
  cookie:`__Host-zs_p45_session=${current.session}; __Host-zs_p45_browser=${current.browser}`,
  'sec-fetch-site':'same-origin','sec-fetch-mode':'cors',
  'x-csrf-token':current.csrf
}});
const bff=createPhase104OfflineSetupStatusBff({
  offlineOnly:true,origin:ORIGIN,now:()=>clock,
  loadSession:async({sessionToken})=>sessionRows.get(sessionToken)||null,
  authorize:async({subject,setupState})=>{
    const actual=sessionRows.get(current.session);
    // This fixture intentionally rechecks active subject/role on every
    // call. Caller-added role headers cannot grant bootstrap/admin rights.
    return {allowed:subject===USER&&actual?.subject===USER&&!actual.revoked,
      role:setupState==='uninitialized'?'bootstrap':'admin',
      epoch:actual?.roleEpoch||'NO_EPOCH_12345678'};
  },
  readStatus:async()=>({...states[stage]})
});
const status=async()=>bff.readOnlySetupStatus(request());
const active=()=>sessionRows.get(current.session);
const authorizedWrite=(expectedStage)=>{
  const rec=active();
  assert(rec&&!rec.revoked&&rec.subject===USER&&rec.expiresAt>clock);
  assert.equal(stage,expectedStage);
};
const screen=createPhase101OfflineFirstRunScreen({
  offlineOnly:true,fixtureOrigin:'https://setup.fixture.invalid',
  newOperationId:()=>{opCount++;return 'SYN_P105_OP_'+String(opCount).padStart(12,'0');},
  adapter:{
    readOnlyStatus:async()=>{
      const response=await status();
      if(response.httpStatus!==200)throw Error('synthetic auth required');
      return response.body;
    },
    simulateWrite:async intent=>{
      writes++;
      authorizedWrite(intent.operation==='setup.admin'?0:1);
      const oldSession=current.session;
      if(intent.operation==='setup.admin'){
        stage=1;revoke(oldSession);
        return {httpStatus:201,body:{operationId:intent.operationId,
          state:'admin_ready',generation:1,memberId}};
      }
      stage=2;revoke(oldSession);
      // Simulate a committed write for which the HTTP response was LOST.
      return {httpStatus:503,body:{error:'synthetic_unknown'}};
    },
    readOnlyLookup:async query=>{
      audits++;
      // A distinct new authenticated session is necessary; old cookie is
      // forbidden. Real Phase41 uses current verified subject/admin grant.
      const rec=active();
      if(!rec||rec.revoked||rec.subject!==USER||rec.expiresAt<=clock)
        return {httpStatus:401,body:{error:'unauthorized'}};
      return {httpStatus:200,body:{status:'committed',
        operationId:query.operationId,response:{
          operationId:query.operationId,state:'ready',generation:2,
          openingRowId,openingDate:'2028-02-29',amountYen:0
        }}};
    }
  }
});

// Beginning: verified bootstrap session, no implicit opening/date/amount.
assert.equal((await status()).httpStatus,200);
await screen.refresh();
assert.equal(screen.view().phase,'edit_admin');
assert.equal(screen.view().fields.amountYen,'');
screen.setField('displayName','架空管理者');
screen.setField('nameKana','カクウ');
screen.prepare();await screen.confirm();
assert.equal(writes,1);assert.equal(opCount,1);
assert.equal(screen.view().phase,'saved_requires_refresh');

// Server has committed admin and revoked old bootstrap session.
assert.equal((await status()).httpStatus,401);
await screen.refresh();
assert.equal(screen.view().phase,'post_write_recheck');
assert.equal(screen.view().canRefresh,true);
assert.equal(screen.view().canConfirm,false);
screen.prepare();await screen.confirm();
assert.equal(writes,1);assert.equal(opCount,1);

// New session with old CSRF cannot be used: both hash pairs are server-bound.
await addSession(S1,C1);
current={session:S1,csrf:C0,browser:B};
assert.equal((await status()).httpStatus,401);
await screen.refresh();
assert.equal(screen.view().phase,'post_write_recheck');
assert.equal(opCount,1);

// An attacker with a valid, distinct session cannot impersonate our admin.
await addSession(S2,C2,OTHER);
current={session:S2,csrf:C2,browser:B};
assert.equal((await status()).httpStatus,403);
await screen.refresh();
assert.equal(screen.view().phase,'post_write_recheck');
assert.equal(writes,1);

// Explicit reauthentication as the SAME verified subject uses newly bound
// session+CSRF to read-only continue. No automatic repeat of setup.admin.
current={session:S1,csrf:C1,browser:B};
assert.equal((await status()).httpStatus,200);
await screen.refresh();
assert.equal(screen.view().phase,'edit_opening');
assert.equal(writes,1);assert.equal(opCount,1);
screen.setField('openingDate','2028-02-29');
screen.setField('amountYen','0');
screen.prepare();await screen.confirm();
assert.equal(writes,2);assert.equal(opCount,2);
assert.equal(screen.view().phase,'result_unknown'); // HTTP503 does NOT prove failure
assert.equal(screen.view().canRefresh,false);
assert.equal(screen.view().canRetryWrite,false);

// Post-commit admin session is revoked. Do NOT attempt an unauthorized
// lookup: Phase46 intentionally escalates HTTP401 to manual audit, not retry.
assert.equal((await status()).httpStatus,401);
await screen.refresh();
await screen.confirm();
assert.equal(screen.view().phase,'result_unknown');
assert.equal(audits,0);
assert.equal(opCount,2);
assert.equal(writes,2);

// Reauthenticate first. The new same-subject session may then inquire about
// ONLY the ORIGINAL operationId. Never generate another write on uncertainty.
const S3='W'.repeat(43),C3='F'.repeat(43);
await addSession(S3,C3);
current={session:S3,csrf:C3,browser:B};
await screen.lookup();
assert.equal(audits,1);
assert.equal(screen.view().phase,'lookup_committed');
assert.equal(screen.view().canConfirm,false);
assert.equal(writes,2);assert.equal(opCount,2);
await screen.refresh();
assert.equal(screen.view().phase,'done');
assert.equal(screen.view().fields.openingDate,'');
assert.equal(screen.view().fields.amountYen,'');
assert.equal(writes,2);assert.equal(opCount,2);

// Even after a completed session handoff, expired sessions cannot read data.
clock=5000;
assert.equal((await status()).httpStatus,401);
assert.equal(screen.view().canConfirm,false);

// Negative branch: user who actually presses audit lookup while unauthorized
// must enter manual_review. A later reauthentication MUST NOT auto-unlock this
// irreversible local safety state; Phase48 manual review is a separate path.
let deniedWrites=0,deniedIds=0;
const unauthorizedScreen=createPhase101OfflineFirstRunScreen({
  offlineOnly:true,fixtureOrigin:'https://setup.fixture.invalid',
  newOperationId:()=>{deniedIds++;return 'SYN_P105_DENIED_OP_12345678';},
  adapter:{
    readOnlyStatus:async()=>states[1],
    simulateWrite:async()=>{deniedWrites++;
      return {httpStatus:503,body:{error:'synthetic_lost_reply'}};
    },
    readOnlyLookup:async()=>({httpStatus:401,body:{error:'unauthorized'}})
  }
});
await unauthorizedScreen.refresh();
unauthorizedScreen.setField('openingDate','2028-02-29');
unauthorizedScreen.setField('amountYen','0');
unauthorizedScreen.prepare();await unauthorizedScreen.confirm();
assert.equal(unauthorizedScreen.view().phase,'result_unknown');
await unauthorizedScreen.lookup();
assert.equal(unauthorizedScreen.view().phase,'manual_review');
assert.equal(unauthorizedScreen.view().canRefresh,false);
assert.equal(unauthorizedScreen.view().canLookup,false);
await unauthorizedScreen.refresh();await unauthorizedScreen.confirm();
assert.equal(deniedWrites,1);assert.equal(deniedIds,1);

console.log('PHASE105_SESSION_REAUTH_SETUP_UNKNOWN_RESULT_NO_REPOST_OFFLINE_PASS');
