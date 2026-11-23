import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createPhase101OfflineFirstRunScreen,renderPhase101OfflineSetupHtml,
  mountPhase101OfflineSetupScreen} from '../d1-staging/phase101/first-run-setup-screen-offline.mjs';

const ADMIN_MEMBER='M-11111111-1111-4111-8111-111111111111';
const OPENING_ROW='OPENING-22222222-2222-4222-8222-222222222222';
const make=(options={})=>{
  let phase=options.state||{state:'uninitialized',generation:0};
  let writes=[],lookups=[],reads=0,ops=0,reply=options.reply;
  const broker={
    readOnlyStatus:async()=>{reads++;if(options.failFirstRead&&reads===1)throw Error('synthetic_read_failure');return phase;},
    simulateWrite:async intent=>{
      writes.push(intent);
      if(options.waitForWrite)return options.waitForWrite(intent);
      if(options.throwWrite)throw Error('synthetic_transport_failure');
      return typeof reply==='function'?reply(intent):
        reply??{httpStatus:201,body:intent.operation==='setup.admin'?
          {operationId:intent.operationId,state:'admin_ready',generation:1,memberId:ADMIN_MEMBER}:
          {operationId:intent.operationId,state:'ready',generation:2,openingRowId:OPENING_ROW,
           openingDate:intent.openingDate,amountYen:intent.amountYen}};
    },
    readOnlyLookup:async q=>{
      lookups.push(q);
      if(options.lookup) return options.lookup(q,lookups.length);
      return {httpStatus:202,body:{status:'pending_or_not_found',
        operationId:q.operationId,retryWithSameOperationId:true}};
    }
  };
  const screen=createPhase101OfflineFirstRunScreen({
    offlineOnly:true,fixtureOrigin:'https://setup.fixture.invalid',
    adapter:broker,newOperationId:()=>{ops++;return 'SYN-P101-OP-'+String(ops).padStart(8,'0');}
  });
  return {screen,writes,lookups,reads:()=>reads,ops:()=>ops,
    setState:x=>phase=x};
};

assert.throws(()=>createPhase101OfflineFirstRunScreen(),/offline_fixture_only/);
assert.throws(()=>createPhase101OfflineFirstRunScreen({
  offlineOnly:true,fixtureOrigin:'https://actual.example',adapter:{},newOperationId:()=>''}),
  /offline_fixture_only/);

// No initial setup state, no default yen, no automatic status fetch or POST.
const a=make();
assert.equal(a.reads(),0);
assert.equal(a.screen.view().phase,'needs_refresh');
assert.equal(a.screen.view().fields.amountYen,'');
assert.equal(a.screen.view().canConfirm,false);
await a.screen.refresh();
assert.equal(a.screen.view().phase,'edit_admin');
assert.equal(a.writes.length,0);
a.screen.prepare();
assert.equal(a.screen.view().phase,'edit_admin'); // missing name => refuse
a.screen.setField('displayName','架空管理者');
a.screen.setField('nameKana','abc');
a.screen.prepare();
assert.equal(a.screen.view().phase,'edit_admin'); // no non-katakana
a.screen.setField('nameKana','カクウカンリシャ');
a.screen.prepare();
assert.equal(a.screen.view().phase,'confirm_admin');
assert.equal(a.screen.view().canConfirm,true);
a.screen.cancel();
assert.equal(a.screen.view().phase,'edit_admin');
a.screen.prepare();
await a.screen.confirm();
assert.equal(a.writes.length,1);
assert.equal(a.ops(),1);
assert.equal(a.writes[0].operation,'setup.admin');
assert.equal(a.writes[0].expectedGeneration,0);
assert.equal(a.writes[0].displayName,'架空管理者');
assert.equal(a.screen.view().phase,'saved_requires_refresh');
assert.equal(a.screen.view().canConfirm,false);
await a.screen.confirm();
assert.equal(a.writes.length,1);
a.setState({state:'admin_ready',generation:1});
await a.screen.refresh();
assert.equal(a.screen.view().phase,'edit_opening');
assert.equal(a.screen.view().fields.openingDate,'');
assert.equal(a.screen.view().fields.amountYen,''); // never silently zero
a.screen.prepare();
assert.equal(a.screen.view().phase,'edit_opening');
a.screen.setField('openingDate','2026-02-29');
a.screen.setField('amountYen','0');
a.screen.prepare();
assert.equal(a.screen.view().phase,'edit_opening'); // impossible civil date
a.screen.setField('openingDate','2028-02-29');
a.screen.setField('amountYen','-1');
a.screen.prepare();
assert.equal(a.screen.view().phase,'edit_opening');
a.screen.setField('amountYen','1.2');
a.screen.prepare();
assert.equal(a.screen.view().phase,'edit_opening');
a.screen.setField('amountYen','9007199254740992');
a.screen.prepare();
assert.equal(a.screen.view().phase,'edit_opening');
a.screen.setField('amountYen','0');
a.screen.prepare();
assert.equal(a.screen.view().phase,'confirm_opening');
const preview=renderPhase101OfflineSetupHtml(a.screen.view());
assert.match(preview,/2028-02-29/);
assert.match(preview,/0円/);
await a.screen.confirm();
assert.equal(a.screen.view().phase,'saved_requires_refresh');
assert.equal(a.writes.length,2);
assert.equal(a.writes[1].operation,'setup.opening');
assert.equal(a.writes[1].openingDate,'2028-02-29');
assert.equal(a.writes[1].amountYen,0);
a.setState({state:'ready',generation:2});
await a.screen.refresh();
assert.equal(a.screen.view().phase,'done');
assert.equal(a.screen.view().canPrepare,false);

// The UI never treats a partial write or timeout as permission to retry.
const u=make({throwWrite:true});
await u.screen.refresh();
u.screen.setField('displayName','架空管理者');
u.screen.setField('nameKana','カクウ');
u.screen.prepare();
await u.screen.confirm();
assert.equal(u.screen.view().phase,'result_unknown');
assert.equal(u.screen.view().canRetryWrite,false);
assert.equal(u.screen.view().canRefresh,false);
assert.equal(u.screen.view().message.tone,'warning');
const unknownOp=u.writes[0].operationId;
await u.screen.refresh();
await u.screen.confirm();
assert.equal(u.writes.length,1);
assert.equal(u.ops(),1);
await u.screen.lookup();
assert.equal(u.screen.view().phase,'result_unknown');
assert.equal(u.lookups[0].operationId,unknownOp);
assert.equal(u.lookups[0].operation,'setup.admin');
await u.screen.lookup();
await u.screen.lookup();
await u.screen.lookup();
assert.equal(u.screen.view().phase,'manual_review');
assert.equal(u.screen.view().canLookup,false);
assert.equal(u.writes.length,1);

// A verifiable same-operation audit can unlock only READ-ONLY status refresh.
const q=make({
  reply:{httpStatus:503,body:{error:'unknown'}},
  lookup:req=>({httpStatus:200,body:{
    status:'committed',operationId:req.operationId,
    response:{operationId:req.operationId,state:'admin_ready',
      generation:1,memberId:ADMIN_MEMBER}
  }})
});
await q.screen.refresh();
q.screen.setField('displayName','架空管理者');
q.screen.setField('nameKana','カクウ');
q.screen.prepare();await q.screen.confirm();
await q.screen.lookup();
assert.equal(q.screen.view().phase,'lookup_committed');
assert.equal(q.screen.view().canConfirm,false);
assert.equal(q.screen.view().canRefresh,true);
assert.equal(q.writes.length,1);
q.setState({state:'admin_ready',generation:1});
await q.screen.refresh();
assert.equal(q.screen.view().phase,'edit_opening');
assert.equal(q.writes.length,1); // never automatic opening or admin repost

// A spoofed committed result (different amount) must become manual review.
const mismatch=make({state:{state:'admin_ready',generation:1},
  throwWrite:true,
  lookup:req=>({httpStatus:200,body:{
    status:'committed',operationId:req.operationId,
    response:{operationId:req.operationId,state:'ready',generation:2,
      openingRowId:OPENING_ROW,openingDate:'2028-02-29',amountYen:999}
  }})
});
await mismatch.screen.refresh();
mismatch.screen.setField('openingDate','2028-02-29');
mismatch.screen.setField('amountYen','100');
mismatch.screen.prepare();await mismatch.screen.confirm();
await mismatch.screen.lookup();
assert.equal(mismatch.screen.view().phase,'manual_review');
assert.equal(mismatch.screen.view().canConfirm,false);
assert.equal(mismatch.writes.length,1);

// Double-click in-flight cannot mint another operationId or send twice.
let releaseWrite;
const race=make({waitForWrite:()=>new Promise(resolve=>{releaseWrite=resolve;})});
await race.screen.refresh();
race.screen.setField('displayName','架空管理者');
race.screen.setField('nameKana','カクウ');
race.screen.prepare();
const running=race.screen.confirm();
assert.equal(race.screen.view().busy,true);
assert.equal(race.screen.view().message.spinner,true);
assert.match(renderPhase101OfflineSetupHtml(race.screen.view()),/class="spinner"/);
await race.screen.confirm();
assert.equal(race.writes.length,1);
assert.equal(race.ops(),1);
releaseWrite({httpStatus:201,body:{state:'admin_ready',generation:1,
  operationId:race.writes[0].operationId,memberId:ADMIN_MEMBER}});
await running;
assert.equal(race.screen.view().phase,'saved_requires_refresh');

// HTML escaping and invalid status both fail closed; no actual network primitives.
const x=make({state:{state:'unknown',generation:9}});
await x.screen.refresh();
assert.equal(x.screen.view().phase,'blocked');
assert.equal(x.screen.view().canRefresh,true); // read-only recheck is safe, not a write retry
x.setState({state:'uninitialized',generation:0});
await x.screen.refresh();
assert.equal(x.screen.view().phase,'edit_admin');
assert.equal(x.writes.length,0);
const transient=make({failFirstRead:true});
await transient.screen.refresh();
assert.equal(transient.screen.view().phase,'blocked');
assert.equal(transient.screen.view().canRefresh,true);
assert.equal(transient.screen.view().canConfirm,false);
assert.equal(transient.ops(),0);
await transient.screen.refresh();
assert.equal(transient.screen.view().phase,'edit_admin');
assert.equal(transient.writes.length,0);
const z=make();
await z.screen.refresh();
z.screen.setField('displayName','<img src=x onerror=alert(1)>');
const html=renderPhase101OfflineSetupHtml(z.screen.view());
assert(!html.includes('<img src='));
assert.match(html,/&lt;img src=/);
assert.equal(z.screen.view().canRetryWrite,false);
const root={
  innerHTML:'',handlers:{},
  addEventListener(k,fn){this.handlers[k]=fn;},
  removeEventListener(k){delete this.handlers[k];}
};
const m=mountPhase101OfflineSetupScreen(root,z.screen);
assert.match(root.innerHTML,/初期設定/);
m.unmount();
assert.equal(root.innerHTML,'');
assert.deepEqual(Object.keys(root.handlers),[]);
const src=fs.readFileSync(new URL('../d1-staging/phase101/first-run-setup-screen-offline.mjs',import.meta.url),'utf8');
assert(!/\bfetch\s*\(|\blocalStorage\b|\bsessionStorage\b|\bdocument\.cookie\b/.test(src));
assert(!src.includes('http://api.line.me'));
console.log('PHASE101_FIRST_RUN_UI_EXPLICIT_ADMIN_OPENING_AND_UNKNOWN_RESULT_OFFLINE_PASS');
