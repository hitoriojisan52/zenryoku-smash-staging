import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import worker,{jstDay,monthEnd,runTrustedScheduled} from '../d1-staging/phase93/new-disposable-cron-worker.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const stamp=s=>Date.parse(s);
assert.equal(jstDay(stamp('2026-11-24T14:59:59Z')),'2026-11-24');
assert.equal(jstDay(stamp('2026-11-24T15:00:00Z')),'2026-11-25');
assert.equal(monthEnd('2026-11-24'),'2026-11-30');
assert.equal(monthEnd('2026-11-25'),'2026-12-31');
assert.equal(monthEnd('2026-12-25'),'2027-01-31');
assert.equal(monthEnd('2028-01-25'),'2028-02-29');
assert.throws(()=>monthEnd('2026-02-30'));
assert.throws(()=>jstDay(NaN));
const response=await worker.fetch();
assert.equal(response.status,503);
assert.equal(await response.text(),'fixture_disabled');
assert.equal(response.headers.get('x-p93-disposable'),'P93_NEW_DISPOSABLE_ONLY_20261123'.replace('_20261123',''));
// The handler is fully disconnected: this verifies calls to fake database,
// NOT real Cloudflare D1 or cron delivery. No HTTP endpoint can trigger it.
const called=[],completed=[];
function fakeDb(rows) {
 return {
  prepare(sql){
   called.push({sql});
   return {
    bind(...params){
     called.at(-1).params=params;
     return {
       run:async()=>({success:true}),
       all:async()=>({results:rows}),
     };
    }
   };
  },
  async batch(statements){
   completed.push(statements.length);
   assert.equal(statements.length,5);
   assert.match(called.at(-5).sql,/UPDATE p93_practices/);
   return statements.map(()=>({success:true}));
  }
 };
}
const record=[
 {practice_id:'SYN-P93-DEC01',version:1},
 {practice_id:'SYN-P93-DEC02',version:1}
];
const db=fakeDb(record);
const env={P93_NEW_DISPOSABLE_ONLY:'P93_NEW_DISPOSABLE_ONLY',
 P93_EPHEMERAL_DB:db};
const instant=stamp('2026-11-24T15:00:00Z');
const out=await runTrustedScheduled({scheduledTime:instant},env);
assert.deepEqual(out,{syntheticOnly:true,considered:2,succeeded:2,blocked:0});
assert.deepEqual(completed,[5,5]);
assert(called[0].sql.includes('INSERT OR IGNORE INTO p93_audit'));
assert.deepEqual(called[0].params.slice(1),
 ['SYN-P93-SCHEDULED-EVENT','auto','SYN-P93-SCHEDULER']);
assert(called.some(x=>x.sql.includes('SELECT practice_id,version')));
assert.equal(called.filter(x=>x.sql.includes('INSERT INTO p93_ledger')).length,2);
assert.equal(called.filter(x=>x.sql.includes('p93_guard(operation_id,changed)')).length,2);
assert.equal(called.filter(x=>x.sql.includes('INSERT INTO p93_audit(operation_id')).length,2);
const scheduledCtx={waitUntil(p){completed.push('waitUntil');return p;}};
await worker.scheduled({scheduledTime:instant},{...env,P93_EPHEMERAL_DB:fakeDb([])},scheduledCtx);
assert(completed.includes('waitUntil'));
await assert.rejects(runTrustedScheduled({},env),/P93_TRUSTED_CRON_TIME_REQUIRED/);
await assert.rejects(runTrustedScheduled({scheduledTime:instant},{P93_NEW_DISPOSABLE_ONLY:'wrong',P93_EPHEMERAL_DB:db}),/P93_EPHEMERAL_BINDING_REQUIRED/);
const poisoned=fakeDb([{practice_id:'REAL-ID',version:1}]);
const reject=await runTrustedScheduled({scheduledTime:instant},{...env,P93_EPHEMERAL_DB:poisoned});
assert.equal(reject.succeeded,0);
assert.equal(reject.blocked,1);
const source=fs.readFileSync(path.join(root,'d1-staging/phase93/new-disposable-cron-worker.mjs'),'utf8');
for(const forbidden of ['GAS_WEB_APP_URL','LINE_LOGIN_CHANNEL_ID','DriveApp','PHASE39_BOOTSTRAP_KEY','P45_FRESH_DB','zenryoku-smash-staging-api'])
 assert(!source.includes(forbidden),'no existing business connections: '+forbidden);
assert(source.includes('ctx.waitUntil(runTrustedScheduled(event,env))'));
assert(source.includes("status:503"));
assert(!source.includes('async fetch(request'),'no external request admin gate');
console.log('PHASE93_UNDEPLOYED_NEW_CRON_SCHEDULED_HANDLER_OFFLINE_PASS');
console.log('PHASE93_JST_25TH_AND_NATIVE_D1_BATCH_CALL_SHAPE_PASS');
console.log('PHASE93_FETCH_DISABLED_NO_LIVE_API_OR_SECRETS_PASS');
