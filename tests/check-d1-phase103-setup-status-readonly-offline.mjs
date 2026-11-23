import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createPhase103OfflineSetupStatus} from
  '../d1-staging/phase103/setup-status-readonly-offline.mjs';
import {createPhase101OfflineFirstRunScreen} from
  '../d1-staging/phase101/first-run-setup-screen-offline.mjs';

const owner='U'+'a'.repeat(32),stranger='U'+'b'.repeat(32);
const origin='https://status.fixture.invalid';
const state0={state:'uninitialized',generation:0};
const state1={state:'admin_ready',generation:1};
const state2={state:'ready',generation:2};
const request=(patch={})=>({method:'GET',origin,fetchSite:'same-origin',
  csrf:'synthetic-csrf',cookieToken:'owner',...patch});
const session={subject:owner,sessionId:'SYN_SESSION_12345678',expiresAt:2000};
const access=({setupState})=>({
  allowed:true,role:setupState==='uninitialized'?'bootstrap':'admin',
  epoch:'ROLE_EPOCH_12345678'
});
const factory=(overrides={})=>createPhase103OfflineSetupStatus({
  offlineOnly:true,fixtureOrigin:origin,now:()=>1000,
  authenticate:async r=>r.cookieToken==='owner'?session:null,
  csrfValid:async r=>r.csrf==='synthetic-csrf',
  authorize:async ctx=>access(ctx),
  readStatus:async()=>({...state0,secret:'NOT_EXPOSED'}),
  ...overrides
});
const deny=async(p,status)=>assert.rejects(p,e=>e.status===status);
assert.throws(()=>factory({offlineOnly:false}),e=>e.status===503);
assert.throws(()=>factory({fixtureOrigin:'https://live.invalid'}),e=>e.status===503);

// Request/host/fetch-metadata/CSRF/session gates must reject before returning data.
const gate=factory();
await deny(gate.readOnlyStatus(request({method:'POST'})),403);
await deny(gate.readOnlyStatus(request({origin:'https://attacker.invalid'})),403);
await deny(gate.readOnlyStatus(request({fetchSite:'cross-site'})),403);
await deny(gate.readOnlyStatus(request({csrf:'bad'})),403);
await deny(gate.readOnlyStatus(request({cookieToken:'unknown',subject:owner,role:'admin'})),401);
await deny(factory({authenticate:async()=>({...session,expiresAt:1000})})
  .readOnlyStatus(request()),401);
await deny(factory({authenticate:async()=>({...session,subject:'not-line-id'})})
  .readOnlyStatus(request()),401);

// Two reads and two authorization passes guard identity/role and state races.
let statusReads=0,authorizations=0,authentications=0;
const good=factory({
  readStatus:async()=>{statusReads++;return {...state0,memberId:'hidden',amountYen:999};},
  authorize:async ctx=>{authorizations++;return access(ctx);},
  authenticate:async()=>{authentications++;return session;}
});
const initial=await good.readOnlyStatus(request({role:'admin',subject:stranger}));
assert.deepEqual(initial,state0);
assert.equal(Object.isFrozen(initial),true);
assert.equal(statusReads,2);
assert.equal(authorizations,2);
assert.equal(authentications,2);
assert(!JSON.stringify(initial).includes(owner));
assert(!JSON.stringify(initial).includes('memberId'));
assert(!JSON.stringify(initial).includes('amountYen'));
assert(!JSON.stringify(initial).includes('cookieToken'));

// Only server-supplied current bootstrap or admin grants may see the state.
assert.deepEqual(await factory({readStatus:async()=>state1}).readOnlyStatus(request()),state1);
assert.deepEqual(await factory({readStatus:async()=>state2}).readOnlyStatus(request()),state2);
await deny(factory({authorize:async()=>({allowed:true,role:'admin',
  epoch:'ROLE_EPOCH_12345678'})}).readOnlyStatus(request()),403); // no admin-as-bootstrap
await deny(factory({readStatus:async()=>state1,
  authorize:async()=>({allowed:true,role:'bootstrap',
    epoch:'ROLE_EPOCH_12345678'})}).readOnlyStatus(request()),403);
await deny(factory({readStatus:async()=>state1,
  authorize:async()=>({allowed:false,role:'admin',
    epoch:'ROLE_EPOCH_12345678'})}).readOnlyStatus(request()),403);
await deny(factory({readStatus:async()=>state1,
  authenticate:async()=>({...session,subject:stranger}),
  authorize:async()=>({allowed:false})}).readOnlyStatus(request()),403);

// Never return an obsolete snapshot after state advances during the await.
let counter=0;
await deny(factory({readStatus:async()=>++counter===1?state0:state1})
  .readOnlyStatus(request()),409);
await deny(factory({readStatus:async()=>({state:'unknown',generation:9})})
  .readOnlyStatus(request()),503);
await deny(factory({readStatus:async()=>({state:'ready',generation:1})})
  .readOnlyStatus(request()),503);
await deny(factory({readStatus:async()=>{throw Error('fictional db failure');}})
  .readOnlyStatus(request()),503);

// Role epoch downgrade between first and second check must fail closed.
let roleChecks=0;
await deny(factory({authorize:async ctx=>({
  ...access(ctx),epoch:++roleChecks===1?'ROLE_EPOCH_12345678':'ROLE_EPOCH_CHANGED_1234'
})}).readOnlyStatus(request()),403);
let grantChecks=0;
await deny(factory({authorize:async ctx=>({
  ...access(ctx),allowed:++grantChecks===1
})}).readOnlyStatus(request()),403);
let sessionChecks=0;
await deny(factory({authenticate:async()=>++sessionChecks===1?session:
  {...session,sessionId:'OTHER_SESSION_1234567'}})
  .readOnlyStatus(request()),401);
await deny(factory({authenticate:async()=>({...session,expiresAt:1000})})
  .readOnlyStatus(request()),401);

// Fixture-only integration: Phase101/102 UI uses the server-verified minimal
// state. An acknowledged admin POST followed by stale state must stay read-only.
let serverState=state0,postCount=0,opCount=0;
const status=factory({readStatus:async()=>serverState});
const ui=createPhase101OfflineFirstRunScreen({
  offlineOnly:true,fixtureOrigin:'https://setup.fixture.invalid',
  newOperationId:()=>{opCount++;return 'SYN_P103_OP_'+String(opCount).padStart(10,'0');},
  adapter:{
    readOnlyStatus:()=>status.readOnlyStatus(request()),
    simulateWrite:async intent=>{
      postCount++;
      return {httpStatus:201,body:intent.operation==='setup.admin'?
        {operationId:intent.operationId,state:'admin_ready',generation:1,
          memberId:'M-11111111-1111-4111-8111-111111111111'}:
        {operationId:intent.operationId,state:'ready',generation:2,
          openingRowId:'OPENING-22222222-2222-4222-8222-222222222222',
          openingDate:intent.openingDate,amountYen:intent.amountYen}};
    },
    readOnlyLookup:async()=>{throw Error('not used');}
  }
});
await ui.refresh();
assert.equal(ui.view().phase,'edit_admin');
ui.setField('displayName','架空管理者');
ui.setField('nameKana','カクウ');
ui.prepare();await ui.confirm();
assert.equal(postCount,1);
await ui.refresh(); // intentionally still uninitialized despite successful POST
assert.equal(ui.view().phase,'post_write_recheck');
ui.prepare();await ui.confirm();
assert.equal(postCount,1);
assert.equal(opCount,1);
serverState=state1;
await ui.refresh();
assert.equal(ui.view().phase,'edit_opening');
ui.setField('openingDate','2028-02-29');
ui.setField('amountYen','0');
ui.prepare();await ui.confirm();
assert.equal(postCount,2);
serverState=state2;
await ui.refresh();
assert.equal(ui.view().phase,'done');
assert.equal(opCount,2);

const src=fs.readFileSync(new URL('../d1-staging/phase103/setup-status-readonly-offline.mjs',import.meta.url),'utf8');
assert(!/\bfetch\s*\(|\blocalStorage\b|\bsessionStorage\b|\bdocument\.cookie\b/.test(src));
assert(!src.includes('cloudflare-worker/worker.js'));
console.log('PHASE103_AUTHENTICATED_SETUP_STATUS_READ_ONLY_OFFLINE_PASS');
