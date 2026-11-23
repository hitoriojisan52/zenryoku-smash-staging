import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import p99 from '../scripts/d1-phase99-postdelete-proof-and-d1-cleanup.cjs';
p99.selfTest();
const src=fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)),
 '../scripts/d1-phase99-postdelete-proof-and-d1-cleanup.cjs'),'utf8');
for(const phrase of [
 'P99_WORKER_DELETE_NOT_INDEPENDENTLY_PROVEN',
 'P99_NATIVE_RESULTS_NOT_PROVEN',
 'PHASE99_INDEPENDENT_WORKER_ABSENCE_READONLY_EVIDENCE',
 'publicAbsent',
 "publicWorkerMarker",
 'PHASE99_NEW_SYN_D1_RETAINED_UNTIL_WORKER_ABSENCE_PROVEN',
 'PHASE99_NEW_SYN_D1_RETAINED_UNTIL_BACKUP_VERIFIED',
 'PHASE99_EXACT_TWO_SYN_D1_DELETED_ORIGINAL_TWO_ONLY_UNCHANGED_PASS',
 'PHASE99_ORIGINAL_TWO_D1_READONLY_AND_ONE_WORKER_READONLY_ONLY_PASS',
 '45088542595-native',
 '45088542595-restore',
 'PHASE99_PRIOR_SCOPED_WORKER_DELETE_INDEPENDENTLY_CORROBORATED_PASS',
 'PHASE99_PREVIOUS_REAL_CRON_AND_NATIVE_PROOF_STILL_INTACT_PASS'
])assert(src.includes(phrase),'missing verifier '+phrase);
assert(src.includes('530&&pub1022'), 'Cloudflare no-worker 1022 proof must be required');
assert(src.includes('pubStatus===404&&!publicMarker'),
 'Two independent Cloudflare HTTP404 probes without Worker marker must count as absence');
assert(!src.includes('pubStatus===404&&pub1022'),
 'Do not demand 1022 error body from actual HTTP404');
assert(src.includes('publicAbsent&&'), 'Forbidden: scoped 403 alone must never authorize deleting D1');
assert(!src.includes("await worker('DELETE',"));
assert(!src.includes("await worker('PUT',"));
assert(!src.includes("wrangler(['deploy'"));
assert(!src.includes("D1_PHASE93_NEW_WORKER_ADMIN_TOKEN"));
assert(src.includes('No Worker')||src.includes('no Worker'));
const synthetic={
 p93_practices:['BLOCK','FAULT','OUTSIDE','RACE','WIN'].map(x=>({
  practice_id:'SYN-P93-P96-'+x,enabled:['WIN','RACE'].includes(x)?1:0,
  version:['WIN','RACE'].includes(x)?2:1
 })),
 p93_ledger:[
  {row_id:'SYN-P96-LATER-CONFIRMED',balance_yen:1000,practice_id:null},
  {row_id:'P-SYN-P93-P96-WIN',balance_yen:1000,practice_id:'SYN-P93-P96-WIN'},
  {row_id:'P-SYN-P93-P96-RACE',balance_yen:1000,practice_id:'SYN-P93-P96-RACE'}
 ],
 p93_audit:[
  {operation_id:'SYN-P93-CRON-HEARTBEAT-9999',practice_id:'SYN-P93-SCHEDULED-EVENT',actor:'SYN-P96-SCHEDULER'},
  {operation_id:'SYN-P93-CRON-SYN-P93-P96-WIN',practice_id:'SYN-P93-P96-WIN',actor:'SYN-P96-SCHEDULER'},
  {operation_id:'SYN-P93-CRON-SYN-P93-P96-RACE',practice_id:'SYN-P93-P96-RACE',actor:'SYN-P96-SCHEDULER'}
 ],
 p93_guard:[],p96_race_probe:[{probe_id:'SYN-P96-RACE',winners:1,attempts:8}]
};
assert.equal(p99.ownedSyntheticOnly(synthetic),true);
assert.equal(p99.nativeProof(synthetic).pass,true);
assert.throws(()=>p99.ownedSyntheticOnly({...synthetic,p93_audit:[
 ...synthetic.p93_audit,{operation_id:'REAL-USER',actor:'real'}
]}));
console.log('PHASE99_OFFLINE_INDEPENDENT_1022_DELETION_PROOF_GUARD_PASS');
console.log('PHASE99_ONLY_EXACT_RUN_ID_NEW_D1_BACKUP_RESTORE_DELETE_OFFLINE_PASS');
