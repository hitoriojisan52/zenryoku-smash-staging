import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import native,{jstDay,monthEnd,runTrustedScheduled,P96_MARKER}
 from '../d1-staging/phase96/precreated-native-cron-worker.mjs';
import driver from '../scripts/d1-phase96-one-worker-native-cron.cjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
driver.selfTest();
const boundaryA='------P96FakeDynamicBoundaryRandom000000001';
const boundaryB='------P96FakeDynamicBoundaryRandom000000002';
const mime=(boundary,js)=>'--'+boundary+'\r\nContent-Disposition: form-data; name="index.js"\r\nContent-Type: application/javascript\r\n\r\n'+js+'\r\n--'+boundary+'--\r\n';
const starter='export default {async fetch(){return new Response("Hello World!")}}';
assert.equal(driver.workerFingerprint(mime(boundaryA,starter)),
  driver.workerFingerprint(mime(boundaryB,starter)),
  'Cloudflare HTTP multipart boundaries are transport artifacts');
assert.notEqual(driver.workerFingerprint(mime(boundaryA,starter)),
  driver.workerFingerprint(mime(boundaryB,starter+'// altered')),
  'Actual source changes must still fail ownership');
assert.notEqual(driver.workerFingerprint(starter),driver.workerFingerprint(starter+'//changed'));

assert.equal(jstDay(Date.parse('2026-11-24T14:59:59Z')),'2026-11-24');
assert.equal(jstDay(Date.parse('2026-11-24T15:00:00Z')),'2026-11-25');
assert.equal(monthEnd('2026-11-24'),'2026-11-30');
assert.equal(monthEnd('2026-11-25'),'2026-12-31');
assert.equal(monthEnd('2028-01-25'),'2028-02-29');
assert.throws(()=>monthEnd('2026-02-30'));
const page=await native.fetch();
assert.equal(page.status,503);
assert.equal(await page.text(),'fixture_disabled');
assert.equal(page.headers.get('x-zs-phase96-disposable'),P96_MARKER);
const rows=[
 {practice_id:'SYN-P93-P96-BLOCK',version:1},
 {practice_id:'SYN-P93-P96-FAULT',version:1},
 {practice_id:'SYN-P93-P96-RACE',version:1},
 {practice_id:'SYN-P93-P96-WIN',version:1}
];
const batches=[],calls=[];
let contender=0;
const fakeDb={
 prepare(sql){
  const args={sql,params:[]};calls.push(args);
  const result={bind(...values){args.params=values;return this;},
   async run(){return {success:true};},
   async all(){return {results:rows};}};
  return result;
 },
 async batch(stmts){
  assert.equal(stmts.length,5);
  const op=stmts[0]; // each mock statement is not meaningful for DB proof
  batches.push(stmts);
  // Simulate native one winner, plus subsequent per-date aborts
  const n=batches.length;
  if(n>=3&&n<=10){contender++;if(contender>1)throw Error('SYN_MOCK_CAS_LOST');}
  if(n===1||n===2)throw Error('SYN_MOCK_BLOCK_OR_FAULT');
  return stmts.map(()=>({success:true}));
 }
};
const e={scheduledTime:Date.parse('2026-11-24T15:01:00Z'),cron:'* * * * *'};
const env={P96_DISPOSABLE_ONLY:'SYN-P96-FIXTURE-ONLY',P96_RUN_DB:fakeDb};
const result=await runTrustedScheduled(e,env);
assert.equal(result.syntheticOnly,true);
assert.equal(result.realScheduledTime,e.scheduledTime);
assert.equal(batches.length,11); // blocked + fault + 8 contenders + win
assert.equal(contender,8);
assert(calls.some(c=>c.sql.startsWith('INSERT OR IGNORE INTO p96_race_probe')));
assert(calls.some(c=>c.sql.startsWith('INSERT OR IGNORE INTO p93_audit')));
assert(calls.some(c=>c.sql.includes('SELECT practice_id,version')));
assert(batches.every(a=>a.length===5));
await assert.rejects(runTrustedScheduled({scheduledTime:e.scheduledTime,cron:'wrong'},env));
await assert.rejects(runTrustedScheduled({scheduledTime:e.scheduledTime,cron:e.cron},{...env,P96_DISPOSABLE_ONLY:'wrong'}));
await assert.rejects(runTrustedScheduled({},env));
let invoked=null;
await native.scheduled(e,{...env,P96_RUN_DB:{...fakeDb,prepare(sql){
 return {bind(...values){return {run:async()=>({success:true}),all:async()=>({results:[]})}}}}
}}, {waitUntil(p){invoked=p;}});
assert(invoked&&typeof invoked.then==='function');
await invoked;
const fixture={
 p93_practices:['BLOCK','FAULT','RACE','WIN','OUTSIDE'].map(id=>({
  practice_id:'SYN-P93-P96-'+id,enabled:['RACE','WIN'].includes(id)?1:0,
  version:['RACE','WIN'].includes(id)?2:1
 })),
 p93_ledger:[
  {row_id:'SYN-P96-LATER-CONFIRMED',practice_id:null},
  {row_id:'P-SYN-P93-P96-RACE',practice_id:'SYN-P93-P96-RACE'},
  {row_id:'P-SYN-P93-P96-WIN',practice_id:'SYN-P93-P96-WIN'}
 ],
 p93_audit:[
  {operation_id:'SYN-P93-CRON-HEARTBEAT-1',practice_id:'SYN-P93-SCHEDULED-EVENT'},
  {operation_id:'SYN-P93-CRON-SYN-P93-P96-RACE',practice_id:'SYN-P93-P96-RACE'},
  {operation_id:'SYN-P93-CRON-SYN-P93-P96-WIN',practice_id:'SYN-P93-P96-WIN'}
 ],
 p93_guard:[],
 p96_race_probe:[{probe_id:'SYN-P96-RACE',winners:1,attempts:8}]
};
assert.doesNotThrow(()=>driver.verifyNative(fixture));
for(const diff of [
 {p93_guard:[{changed:1}]},
 {p96_race_probe:[{probe_id:'SYN-P96-RACE',winners:2,attempts:8}]},
 {p93_audit:fixture.p93_audit.filter(x=>!x.operation_id.startsWith('SYN-P93-CRON-HEARTBEAT'))},
 {p93_ledger:fixture.p93_ledger.filter(x=>x.practice_id!=='SYN-P93-P96-RACE')},
 {p93_practices:fixture.p93_practices.map(x=>x.practice_id==='SYN-P93-P96-FAULT'?{...x,enabled:1}:x)}
])assert.throws(()=>driver.verifyNative({...fixture,...diff}));
const src=fs.readFileSync(path.join(root,'scripts/d1-phase96-one-worker-native-cron.cjs'),'utf8');
const worker=fs.readFileSync(path.join(root,'d1-staging/phase96/precreated-native-cron-worker.mjs'),'utf8');
const schema=fs.readFileSync(path.join(root,'d1-staging/phase96/synthetic_native_only.sql'),'utf8');
assert(!worker.includes('GAS_WEB_APP_URL')&&!worker.includes('LINE_LOGIN_CHANNEL_ID'));
assert(!worker.includes('Authorization:')&&!worker.includes('fetch(request'));
assert(worker.includes("ctx.waitUntil(runTrustedScheduled(event,env))"));
assert(schema.includes('SYN-P93-P96-FAULT')&&schema.includes('p96_race_probe'));
for(const marker of [
 'P96_ONLY_ONE_WORKER_NAME','P96_D1_DELETE_ONLY_OWN_UUID',
 'P96_ORIGINAL_D1_READ_ONLY','P96_WORKER_SOURCE_CHANGED_DO_NOT_DELETE',
 'PHASE96_D1_NOT_DELETED_WHILE_WORKER_EXISTENCE_UNVERIFIED',
 'P96_REAL_CLOUD_CRON_NOT_OBSERVED'
])assert(src.includes(marker),'missing fail-closed condition: '+marker);
assert(src.includes('45087959176-native'),'P96_EXACT_ORPHAN_RUN_ID_REQUIRED');
assert(src.includes('P96_RECOVERY_NOT_EXACT_FIVE_SYN_DATES'));
assert(src.includes('PHASE96_PREDEPLOY_WORKER_RETAINED_UNBOUND_FOR_RETRY'));
assert(src.includes('P96_RECOVERY_ORPHAN_RESIDUE'));

console.log('PHASE96_OFFLINE_SYN_8_RACE_1_WIN_FAULT_ROLLBACK_SIMULATION_PASS');
console.log('PHASE96_WORKER_503_NO_HTTP_CONTROL_ROUTE_AND_CLOUD_CRON_EVENT_SHAPE_PASS');
console.log('PHASE96_CLEANUP_FAIL_CLOSED_AND_47_GAS_ONLY_UPSTREAM_GUARD_PASS');
