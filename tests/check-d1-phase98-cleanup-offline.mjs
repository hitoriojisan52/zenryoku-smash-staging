import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import phase98 from '../scripts/d1-phase98-observe-and-cleanup.cjs';
phase98.selfTest();
const uu='11111111-2222-4333-8444-555555555555';
const src=fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../scripts/d1-phase98-observe-and-cleanup.cjs'),'utf8');
for(const x of [
 'PHASE98_FIXED_DISPOSABLE_WORKER_DELETED_GET404_PASS',
 'PHASE98_NEW_D1_BACKUP_RESTORE_EXACT_SYN_ROWS_PASS',
 'PHASE98_ONLY_ORIGINAL_TWO_D1_LEFT_UNCHANGED_PASS',
 'PHASE98_REAL_CLOUD_CRON_AND_NATIVE_BATCH_ALL_ASSERTIONS_PASS',
 'PHASE98_KEEP_NEW_D1_WHILE_WORKER_DELETION_UNPROVEN',
 'P98_ONLY_TWO_KNOWN_BINDINGS',
 'P98_D1_BINDING_UUID',
 'P98_FIXTURE_VAR_VALUE',
 'P98_WORKER_VERSION_CHANGED_BEFORE_DELETE',
 'P98_ORIGINAL_D1_READONLY',
 'P98_NEW_UUID_ONLY',
 'P98_NO_DIRECT_D1_WRITES'
])assert(src.includes(x),'missing guard '+x);
assert(src.includes('45088542595-native'));
assert(src.includes("await worker('PUT',WD+'/schedules',c,[],[200])"),
 'Cloudflare Cron ScheduleUpdate uses top-level array [] only');
assert(!src.includes("c,{schedules:[]},[200]"),
 'Never use object wrapper for schedule update (HTTP400)');

assert(!src.includes("D1_PHASE93_NEW_WORKER_ADMIN_TOKEN"));
const p=x=>'SYN-P93-P96-'+x;
const valid={
 p93_practices:['BLOCK','FAULT','OUTSIDE','RACE','WIN'].map(x=>({
  practice_id:p(x),enabled:['WIN','RACE'].includes(x)?1:0,
  version:['WIN','RACE'].includes(x)?2:1
 })),
 p93_ledger:[
  {row_id:'SYN-P96-LATER-CONFIRMED',balance_yen:1000,practice_id:null},
  {row_id:'P-'+p('WIN'),balance_yen:1000,practice_id:p('WIN')},
  {row_id:'P-'+p('RACE'),balance_yen:1000,practice_id:p('RACE')}
 ],
 p93_audit:[
  {operation_id:'SYN-P93-CRON-HEARTBEAT-1234',practice_id:'SYN-P93-SCHEDULED-EVENT',actor:'SYN-P96-SCHEDULER'},
  {operation_id:'SYN-P93-CRON-'+p('WIN'),practice_id:p('WIN'),actor:'SYN-P96-SCHEDULER'},
  {operation_id:'SYN-P93-CRON-'+p('RACE'),practice_id:p('RACE'),actor:'SYN-P96-SCHEDULER'}
 ],
 p93_guard:[],
 p96_race_probe:[{probe_id:'SYN-P96-RACE',winners:1,attempts:8}]
};
assert.equal(phase98.ownedSyntheticOnly(valid),true);
assert.equal(phase98.nativeProof(valid).pass,true);
const invalid=[
 {p93_practices:[...valid.p93_practices,{practice_id:'ACTUAL-USER',enabled:1,version:1}]},
 {p93_audit:[...valid.p93_audit,{operation_id:'REAL-USER',actor:'bad'}]},
 {p93_ledger:[...valid.p93_ledger,{row_id:'P-REAL',balance_yen:999}]},
 {p93_guard:[{operation_id:'unknown',changed:1}]},
 {p96_race_probe:[{probe_id:'FAKE',winners:2,attempts:8}]}
];
for(const patch of invalid)assert.throws(()=>phase98.ownedSyntheticOnly({...valid,...patch}));
const proofFailures=[
 {p93_audit:valid.p93_audit.filter(x=>x.practice_id!=='SYN-P93-SCHEDULED-EVENT')},
 {p96_race_probe:[]},
 {p93_practices:valid.p93_practices.map(x=>x.practice_id===p('WIN')?{...x,enabled:0}:x)},
 {p93_ledger:valid.p93_ledger.filter(x=>x.practice_id!==p('RACE'))}
];
for(const patch of proofFailures)assert.equal(phase98.nativeProof({...valid,...patch}).pass,false);
phase98.workerGuard('GET','/workers/scripts/zenryoku-smash-p94-native-cron-fixture-stage');
phase98.workerGuard('PUT','/workers/scripts/zenryoku-smash-p94-native-cron-fixture-stage/schedules');
assert.throws(()=>phase98.workerGuard('PUT','/workers/scripts/zenryoku-smash-staging-api/schedules'));
assert.throws(()=>phase98.workerGuard('DELETE','/workers/scripts/zenryoku-smash-p45-native-fixture-stage'));
assert.throws(()=>phase98.dbGuard('DELETE','/d1/database/'+uu,undefined,{
 native:'22222222-3333-4444-8555-666666666666',restore:null,base:uu}));
console.log('PHASE98_SYN_DATA_OWNERSHIP_FAIL_CLOSED_AND_NATIVE_OBSERVATION_MOCK_PASS');
console.log('PHASE98_FIXED_ONE_WORKER_AND_2_OWNED_D1_CLEANUP_ALLOWLIST_PASS');
