import assert from 'node:assert/strict';
import {createPhase101OfflineFirstRunScreen,renderPhase101OfflineSetupHtml}
  from '../d1-staging/phase101/first-run-setup-screen-offline.mjs';

// Phase102: synthetic only. No network/LINE/Worker/D1 or saved token/secret.
const memberId='M-11111111-1111-4111-8111-111111111111';
const openingId='OPENING-22222222-2222-4222-8222-222222222222';
const state0={state:'uninitialized',generation:0};
const state1={state:'admin_ready',generation:1};
const state2={state:'ready',generation:2};
function fixture({initial=state0,writeStatus=201}={}){
  let readState=initial,reads=0,operationIds=0;
  const writes=[],lookups=[];
  const screen=createPhase101OfflineFirstRunScreen({
    offlineOnly:true,fixtureOrigin:'https://setup.fixture.invalid',
    newOperationId:()=>{operationIds++;return 'SYN-P102-'+String(operationIds).padStart(12,'0');},
    adapter:{
      readOnlyStatus:async()=>{
        reads++;
        if(readState instanceof Error)throw readState;
        return readState;
      },
      simulateWrite:async intent=>{
        writes.push(intent);
        return {httpStatus:writeStatus,body:writeStatus===503?{error:'unknown'}:
          intent.operation==='setup.admin'?{
            operationId:intent.operationId,state:'admin_ready',generation:1,memberId
          }:{
            operationId:intent.operationId,state:'ready',generation:2,
            openingRowId:openingId,openingDate:intent.openingDate,amountYen:intent.amountYen
          }};
      },
      readOnlyLookup:async request=>{
        lookups.push(request);
        return {httpStatus:200,body:{status:'committed',operationId:request.operationId,
          response:request.operation==='setup.admin'?{
            operationId:request.operationId,state:'admin_ready',generation:1,memberId
          }:{
            operationId:request.operationId,state:'ready',generation:2,openingRowId:openingId,
            openingDate:writes[0].openingDate,amountYen:writes[0].amountYen
          }}};
      }
    }
  });
  const setRead=x=>{readState=x;};
  const admin=async()=>{
    await screen.refresh();
    screen.setField('displayName','架空管理者');
    screen.setField('nameKana','カクウ');
    screen.prepare();
    assert.equal(screen.view().phase,'confirm_admin');
    await screen.confirm();
  };
  const opening=async()=>{
    await screen.refresh();
    screen.setField('openingDate','2028-02-29');
    screen.setField('amountYen','0');
    screen.prepare();
    assert.equal(screen.view().phase,'confirm_opening');
    await screen.confirm();
  };
  const noNewWrite=async()=>{
    assert.equal(screen.view().canRefresh,true);
    assert.equal(screen.view().canPrepare,false);
    assert.equal(screen.view().canConfirm,false);
    assert.equal(screen.view().canRetryWrite,false);
    const before=writes.length,ids=operationIds;
    screen.setField('displayName','偽装');
    screen.setField('amountYen','999');
    screen.prepare();
    await screen.confirm();
    assert.equal(writes.length,before);
    assert.equal(operationIds,ids);
  };
  return {screen,setRead,writes,lookups,reads:()=>reads,
    operationIds:()=>operationIds,admin,opening,noNewWrite};
}

// A 201 admin response cannot be undone by a stale generation-0 read.
const admin=fixture();
await admin.admin();
assert.equal(admin.screen.view().phase,'saved_requires_refresh');
admin.setRead(state0);
await admin.screen.refresh();
assert.equal(admin.screen.view().phase,'post_write_recheck');
assert.match(renderPhase101OfflineSetupHtml(admin.screen.view()),/保存後の状態再確認/);
await admin.noNewWrite();
await admin.screen.refresh(); // repeated stale observation is still read only
await admin.noNewWrite();
assert.equal(admin.writes.length,1);
admin.setRead(state1);
await admin.screen.refresh();
assert.equal(admin.screen.view().phase,'edit_opening');
assert.equal(admin.writes.length,1);

// A 201 opening response cannot return to an editable opening form.
const opening=fixture({initial:state1});
await opening.opening();
assert.equal(opening.writes[0].amountYen,0);
opening.setRead(state1);
await opening.screen.refresh();
assert.equal(opening.screen.view().phase,'post_write_recheck');
await opening.noNewWrite();
opening.setRead(state0);
await opening.screen.refresh();
await opening.noNewWrite();
opening.setRead(state2);
await opening.screen.refresh();
assert.equal(opening.screen.view().phase,'done');
assert.equal(opening.writes.length,1);

// The stronger, same-operation audited result also resists a stale status GET.
const audited=fixture({writeStatus:503});
await audited.admin();
assert.equal(audited.screen.view().phase,'result_unknown');
assert.equal(audited.screen.view().canRefresh,false);
await audited.screen.lookup();
assert.equal(audited.screen.view().phase,'lookup_committed');
assert.equal(audited.lookups.length,1);
audited.setRead(state0);
await audited.screen.refresh();
assert.equal(audited.screen.view().phase,'post_write_recheck');
await audited.noNewWrite();
audited.setRead(state1);
await audited.screen.refresh();
assert.equal(audited.screen.view().phase,'edit_opening');
assert.equal(audited.operationIds(),1);

// Malformed status or transport failure after success must not allow fresh POST.
const damaged=fixture();
await damaged.admin();
damaged.setRead({state:'untrusted',generation:50});
await damaged.screen.refresh();
assert.equal(damaged.screen.view().phase,'post_write_recheck');
await damaged.noNewWrite();
damaged.setRead(new Error('synthetic timeout'));
await damaged.screen.refresh();
assert.equal(damaged.screen.view().phase,'post_write_recheck');
await damaged.noNewWrite();
damaged.setRead(state1);
await damaged.screen.refresh();
assert.equal(damaged.screen.view().phase,'edit_opening');
assert.equal(damaged.writes.length,1);

// If the authoritative status is already ahead, do not forcibly regress it.
const advanced=fixture();
await advanced.admin();
advanced.setRead(state2);
await advanced.screen.refresh();
assert.equal(advanced.screen.view().phase,'done');
assert.equal(advanced.writes.length,1);
assert.equal(advanced.screen.view().fields.amountYen,''); // no auto opening
console.log('PHASE102_POSTCOMMIT_READONLY_MONOTONIC_RECONCILIATION_PASS');
