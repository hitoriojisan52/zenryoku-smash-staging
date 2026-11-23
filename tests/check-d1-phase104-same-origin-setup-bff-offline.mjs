import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createPhase104OfflineSetupStatusBff}
  from '../d1-staging/phase104/same-origin-setup-status-bff-offline.mjs';
import {createPhase101OfflineFirstRunScreen}
  from '../d1-staging/phase101/first-run-setup-screen-offline.mjs';

const ORIGIN='https://bff.fixture.invalid';
const S='S'.repeat(43),B='B'.repeat(43),C='C'.repeat(43),OTHER='X'.repeat(43);
const subject='U'+'a'.repeat(32);
const states=[
  {state:'uninitialized',generation:0},
  {state:'admin_ready',generation:1},
  {state:'ready',generation:2}
];
const sha=async s=>[...new Uint8Array(await crypto.subtle.digest(
  'SHA-256',new TextEncoder().encode(s)))]
  .map(x=>x.toString(16).padStart(2,'0')).join('');
const rootSession={
  subject,sessionId:'SYN_P104_SESSION_12345678',expiresAt:5000,
  browserDigest:await sha(B),csrfDigest:await sha(C),revoked:false
};
const req=(patch={})=>{
  const {url=ORIGIN+'/api/setup/status',method='GET',
    removeHeaders=[],...changed}=patch;
  const headers=new Headers({
    cookie:`__Host-zs_p45_session=${S}; __Host-zs_p45_browser=${B}`,
    'sec-fetch-site':'same-origin',
    'sec-fetch-mode':'cors',
    'x-csrf-token':C,...changed
  });
  for(const key of removeHeaders)headers.delete(key);
  return new Request(url,{method,headers});
};
function fixture(config={}){
  let currentState=config.state||states[0],currentSession={...rootSession};
  let readCount=0,sessionLoads=0,grantChecks=0,now=1000;
  const server=createPhase104OfflineSetupStatusBff({
    offlineOnly:true,origin:ORIGIN,
    now:()=>now,
    loadSession:async({sessionToken})=>{
      sessionLoads++;
      if(sessionToken!==S)return null;
      return config.loadSession?.({index:sessionLoads,currentSession})||
        {...currentSession};
    },
    authorize:async context=>{
      grantChecks++;
      if(config.authorize)return config.authorize(context,grantChecks);
      return {allowed:true,
        role:context.setupState==='uninitialized'?'bootstrap':'admin',
        epoch:'ROLE_P104_EPOCH_12345678'};
    },
    readStatus:async()=>{
      readCount++;
      if(config.readStatus)return config.readStatus(readCount,currentState);
      return {...currentState,secret:'UNRETURNED',amountYen:7777};
    }
  });
  return {server,request:req,setState:x=>{currentState=x;},
    setSession:p=>{currentSession={...currentSession,...p};},
    tick:t=>{now=t;},reads:()=>readCount,loads:()=>sessionLoads,
    grants:()=>grantChecks};
}
assert.throws(()=>createPhase104OfflineSetupStatusBff(),e=>e.status===503);
assert.throws(()=>createPhase104OfflineSetupStatusBff({
  offlineOnly:true,origin:'https://real.example',now:()=>1000,
  loadSession:async()=>rootSession,authorize:async()=>({allowed:true}),
  readStatus:async()=>states[0]
}),e=>e.status===503);

const ok=fixture();
const pass=await ok.server.readOnlySetupStatus(req({role:'admin',subject:'U'+'b'.repeat(32)}));
assert.equal(pass.httpStatus,200);
assert.deepEqual(pass.body,states[0]);
assert.equal(Object.isFrozen(pass.body),true);
assert.equal(pass.headers['cache-control'],'no-store');
assert.equal(pass.headers['referrer-policy'],'no-referrer');
assert.equal(pass.headers['set-cookie'],undefined);
assert.equal(pass.headers['access-control-allow-origin'],undefined);
assert.equal(ok.reads(),2);
assert.equal(ok.grants(),2);
assert.equal(ok.loads(),3);
const serialized=JSON.stringify(pass);
for(const secret of [S,B,C,subject,'UNRETURNED','7777','role','sessionId'])
  assert(!serialized.includes(secret));
ok.setState(states[1]);
assert.deepEqual((await ok.server.readOnlySetupStatus(req())).body,states[1]);
ok.setState(states[2]);
assert.deepEqual((await ok.server.readOnlySetupStatus(req())).body,states[2]);

const blocked=async(r,status,owner=ok)=>{
  const reply=await owner.server.readOnlySetupStatus(r);
  assert.equal(reply.httpStatus,status);
  assert(!JSON.stringify(reply).includes(S));
  assert(!JSON.stringify(reply).includes(subject));
};
await blocked(req({url:'https://evil.invalid/api/setup/status'}),403);
await blocked(req({url:ORIGIN+'/api/setup/status?sid=foo'}),404);
await blocked(req({url:ORIGIN+'/api/setup/status#fragment'}),403);
await blocked(req({url:ORIGIN+'/api/setup/opening'}),404);
await blocked(req({method:'POST'}),404);
await blocked(req({'sec-fetch-site':'cross-site'}),403);
await blocked(req({'sec-fetch-site':'same-site'}),403);
await blocked(req({'sec-fetch-mode':'navigate'}),403);
await blocked(req({removeHeaders:['sec-fetch-site']}),403);
await blocked(req({removeHeaders:['sec-fetch-mode']}),403);
await blocked(req({origin:'https://evil.invalid'}),403);
await blocked(req({host:'evil.invalid'}),403);
await blocked(req({'x-csrf-token':OTHER}),401);
await blocked(req({'x-csrf-token':'short'}),403);
await blocked(req({removeHeaders:['x-csrf-token']}),403);
await blocked(req({cookie:`__Host-zs_p45_session=${OTHER}; __Host-zs_p45_browser=${B}`}),401);
await blocked(req({cookie:`__Host-zs_p45_session=${S}; __Host-zs_p45_browser=${OTHER}`}),401);
await blocked(req({cookie:`__Host-zs_p45_session=${S}; __Host-zs_p45_session=${S}; __Host-zs_p45_browser=${B}`}),401);
await blocked(req({cookie:`__Host-zs_p45_session=${S}; __Host-zs_p45_browser=${B}; __Host-zs_p45_browser=${B}`}),401);
await blocked(req({cookie:''}),401);

const retired=fixture();retired.setSession({revoked:true});
await blocked(req(),401,retired);
const expired=fixture();expired.tick(5000);
await blocked(req(),401,expired);
const rotatedBrowser=fixture();rotatedBrowser.setSession({browserDigest:await sha(OTHER)});
await blocked(req(),401,rotatedBrowser);
const rotatedCsrf=fixture();rotatedCsrf.setSession({csrfDigest:await sha(OTHER)});
await blocked(req(),401,rotatedCsrf);
const denied=fixture({authorize:async()=>({
  allowed:false,role:'admin',epoch:'ROLE_P104_EPOCH_12345678'
})});
await blocked(req(),403,denied);
const bogusRole=fixture({authorize:async()=>({
  allowed:true,role:'admin',epoch:'ROLE_P104_EPOCH_12345678'
})});
await blocked(req({'x-role':'bootstrap','x-subject':subject}),403,bogusRole);
const changedState=fixture({readStatus:async count=>states[count===1?0:1]});
await blocked(req(),409,changedState);
const badState=fixture({readStatus:async()=>({state:'ready',generation:1})});
await blocked(req(),503,badState);
const interrupted=fixture({readStatus:async()=>{throw Error('private row dump');}});
await blocked(req(),503,interrupted);
const downgrade=fixture({authorize:async(ctx,count)=>({
  allowed:true,role:ctx.setupState==='uninitialized'?'bootstrap':'admin',
  epoch:count===1?'ROLE_P104_EPOCH_12345678':'ROLE_EPOCH_REVOKED_1234'
})});
await blocked(req(),403,downgrade);
const revokedDuringRead=fixture({loadSession:({index,currentSession})=>({
  ...currentSession,revoked:index>=3
})});
await blocked(req(),401,revokedDuringRead);
const csrfDuringRead=fixture({loadSession:({index,currentSession})=>({
  ...currentSession,csrfDigest:index>=3?
    '0'.repeat(64):currentSession.csrfDigest
})});
await blocked(req(),401,csrfDuringRead);
const browserDuringRead=fixture({loadSession:({index,currentSession})=>({
  ...currentSession,browserDigest:index>=3?
    '0'.repeat(64):currentSession.browserDigest
})});
await blocked(req(),401,browserDuringRead);
const sessionSwap=fixture({loadSession:({index,currentSession})=>({
  ...currentSession,sessionId:index>=3?'SYN_OTHER_SESSION_12345':currentSession.sessionId
})});
await blocked(req(),401,sessionSwap);

// Same-origin boundary + Phase103 state is used only as READ ONLY UI adapter.
// No real setup POST exists; simulate a write acknowledgement in the test only.
const bridge=fixture();let writes=0,operations=0;
const screen=createPhase101OfflineFirstRunScreen({
  offlineOnly:true,fixtureOrigin:'https://setup.fixture.invalid',
  newOperationId:()=>{operations++;return 'SYN_P104_OPERATION_'+String(operations).padStart(12,'0');},
  adapter:{
    readOnlyStatus:async()=>{
      const r=await bridge.server.readOnlySetupStatus(req());
      if(r.httpStatus!==200)throw Error('synthetic status unavailable');
      return r.body;
    },
    simulateWrite:async intent=>{
      writes++;
      return {httpStatus:201,body:{
        operationId:intent.operationId,state:'admin_ready',generation:1,
        memberId:'M-11111111-1111-4111-8111-111111111111'
      }};
    },
    readOnlyLookup:async()=>{throw Error('not called');}
  }
});
await screen.refresh();
assert.equal(screen.view().phase,'edit_admin');
screen.setField('displayName','架空管理者');
screen.setField('nameKana','カクウ');
screen.prepare();
await screen.confirm();
assert.equal(writes,1);
// stale successful HTTP state must not allow a new operation ID.
await screen.refresh();
assert.equal(screen.view().phase,'post_write_recheck');
screen.prepare();await screen.confirm();
assert.equal(writes,1);assert.equal(operations,1);
bridge.setState(states[1]);
await screen.refresh();
assert.equal(screen.view().phase,'edit_opening');
assert.equal(writes,1); // opening must never be automatically submitted

const source=readFileSync(new URL(
  '../d1-staging/phase104/same-origin-setup-status-bff-offline.mjs',import.meta.url),'utf8');
assert(!/\bfetch\s*\(|\blocalStorage\b|\bsessionStorage\b|\bdocument\.cookie\b/.test(source));
assert(!source.includes('cloudflare-worker/worker.js'));
console.log('PHASE104_OFFLINE_SAME_ORIGIN_COOKIE_CSRF_SESSION_STATE_BRIDGE_PASS');
