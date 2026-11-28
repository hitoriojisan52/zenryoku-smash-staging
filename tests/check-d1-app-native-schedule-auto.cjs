'use strict';
const assert=require('node:assert/strict');
(async()=>{
 const {scheduleAutoWindow:window,runAppNativeScheduleAuto:run,
   AUTO_LEDGER_SQL,AUTO_PRACTICE_SQL,AUTO_AUDIT_SQL}=
  await import('../d1-staging/app-native/schedule-auto.mjs');
 const cron=(await import('../d1-staging/app-native/schedule-cron-entry.mjs')).default;
 const d=s=>new Date(s);
 assert.deepEqual(window(d('2026-11-24T14:59:59Z')),
   {start:'2026-11-24',end:'2026-11-30'});
 assert.deepEqual(window(d('2026-11-24T15:00:00Z')),
   {start:'2026-11-25',end:'2026-12-31'});
 assert.deepEqual(window(d('2026-12-24T15:00:00Z')),
   {start:'2026-12-25',end:'2027-01-31'});
 assert.deepEqual(window(d('2028-01-24T15:00:00Z')),
   {start:'2028-01-25',end:'2028-02-29'});
 assert.deepEqual(window(d('2028-02-24T14:59:59Z')),
   {start:'2028-02-24',end:'2028-02-29'});
 assert.throws(()=>window(new Date(NaN)),/schedule_auto_invalid_clock/);
 assert.match(AUTO_LEDGER_SQL,/ledger_scan/);
 assert.match(AUTO_LEDGER_SQL,/status='confirmed' AND ledger_date>/);
 assert.match(AUTO_LEDGER_SQL,/p.practice_date<=\?/);
 assert.doesNotMatch(AUTO_LEDGER_SQL,/JOIN members m ON/);
 assert.match(AUTO_PRACTICE_SQL,/publish_operation_id=\?/);
 assert.doesNotMatch(AUTO_PRACTICE_SQL,/SELECT 1 FROM members/);
 assert.match(AUTO_AUDIT_SQL,/schedule.auto',NULL/);
 const key='synthetic-schedule-auto-hmac-key-123456789';
 let touched=0;
 const db={
   prepare(sql){
     return {
       async first(){touched++;return sql.includes('SELECT generation')?
         {generation:2}:null;},
       bind(){
         return {
           async first(){touched++;return null;},
           async all(){
             touched++;
             return {success:true,results:[
               {practice_id:'PR-test000001',practice_date:'2026-11-25',version:1},
               {practice_id:'PR-test000002',practice_date:'2026-12-25',version:1}
             ]};
           }
         };
       }
     };
   },
   async batch(queries){
     touched++;
     assert.equal(queries.length,3);
     throw Error('synthetic independent D1 batch failure');
   }
 };
 const fixtureNow=d('2026-11-24T15:00:00Z');
 const untouched=touched;
 for(const time of ['2026-11-23T15:00:00Z','2026-11-25T15:00:00Z','2026-12-01T00:00:00Z']){
  const skipped=await run({db,auditHmacKey:key,now:d(time)});assert.equal(skipped.monthlySkipped,true);assert.equal(skipped.committed,0);
 }
 assert.equal(touched,untouched,'non-25th must not even read candidates');
 const x=await run({db,auditHmacKey:key,now:fixtureNow});
 assert.equal(x.checked,2);
 assert.equal(x.unknown,2,'one failure cannot stop another schedule');
 assert.equal(x.committed,0);
 assert.ok(touched>2);
 const raw=await cron.fetch(new Request('https://fake.example/cron/force',{
   method:'POST',body:'{"admin":true}'}));
 assert.equal(raw.status,404,'cron must have no HTTP business entrypoint');
 const old=touched;
 await cron.scheduled(null,{APP_NATIVE_DB:db,
   APP_NATIVE_AUDIT_HMAC_KEY:key,APP_NATIVE_CRON_ENABLED:'true'});
 assert.equal(touched,old,'missing isolated Worker opt-in denies cron');
 assert.ok((await run({db:{prepare(){return {async first(){return null;}}},
    batch(){}},auditHmacKey:key,now:fixtureNow})).setupReady===false);
 await assert.rejects(run({db,auditHmacKey:'short',now:fixtureNow}),
   /schedule_auto_unavailable/);
 await assert.rejects(run({db,auditHmacKey:key,now:fixtureNow,limit:300}),
   /schedule_auto_unavailable/);
 const main=require('node:fs').readFileSync(require('node:path').join(
  __dirname,'../cloudflare-worker/worker.js'),'utf8');
 assert.doesNotMatch(main,/schedule-auto|schedule-cron-entry|APP_NATIVE_CRON_ENABLED/);
 console.log('APP_NATIVE auto window+cron isolation+per-practice unknown safety PASS (offline JS)');
})().catch(e=>{console.error(e);process.exitCode=1;});
