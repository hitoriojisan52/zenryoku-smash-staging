import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {addAppNativeSchedule,appNativeHashRequest} from '../d1-staging/app-native/schedule-add.mjs';
import {editAppNativeSchedule,lookupAppNativeScheduleEdit} from '../d1-staging/app-native/schedule-edit.mjs';
import verifier from '../scripts/stage-parking-history-witness.cjs';
const {rehearsalSql,verifyRehearsalSnapshot}=verifier;
const id='PR-DRAFT-PRACTICE',sub='U'+'a'.repeat(32),actor='TEST-ADMIN',key='4'.repeat(64),now=new Date('2026-12-22T00:00:00Z');
const sqlite=new DatabaseSync(':memory:');
sqlite.exec("CREATE TABLE practices(practice_id TEXT PRIMARY KEY,practice_date,place,start_time,end_time,hours,enabled,remark,version,confirm_operation_id,parking_enabled INTEGER DEFAULT 0,parking_open INTEGER DEFAULT 0,parking_revision INTEGER DEFAULT 0,parking_confirmed INTEGER DEFAULT 0,participation_locked INTEGER DEFAULT 0); CREATE TABLE members(member_id,line_user_id,active,is_admin); CREATE TABLE app_setup_state(singleton_key,state,generation); CREATE TABLE operation_audit(operation_id TEXT PRIMARY KEY,operation,actor_member_id,target_id,timestamp_raw,result_json); CREATE TABLE practice_parking_requests(id);");
for(const t of ['attendances','payments','ledger_rows','match_sessions','match_revision_chunks','match_operation_audit','guest_links','cash_audits','practice_delete_archive_chunks','participant_action_archive','match_delete_archive_chunks','visitor_requests','visitor_decision_archive'])
 sqlite.exec('CREATE TABLE '+t+'(practice_id,row_id)');
sqlite.prepare('INSERT INTO members VALUES(?,?,1,1)').run(actor,sub);
sqlite.exec("INSERT INTO app_setup_state VALUES('app','ready',2)");
let race,breakAudit=false;
const db={
 prepare(sql){
  const stmt=sqlite.prepare(sql);
  const bind=(...a)=>({first:()=>stmt.get(...a),run:()=>{
   if(breakAudit&&sql.startsWith('INSERT INTO operation_audit'))throw Error('synthetic audit persistence failure');
   if(sql.startsWith('SELECT'))return {success:true,results:stmt.all(...a)};
   return {success:true,meta:stmt.run(...a)};
  }});
  return {bind,first:()=>bind().first(),run:()=>bind().run()};
 },
 batch(steps){if(race){const cb=race;race=null;cb();}sqlite.exec('BEGIN');
  try{const r=steps.map(s=>s.run());sqlite.exec('COMMIT');return r;}
  catch(e){sqlite.exec('ROLLBACK');throw e;}
 }
};
const props=body=>({db,verifiedLineSubject:sub,body,auditHmacKey:key,now});
const add={operationId:'draft-test-add01',practiceId:id,date:'2026-12-28',place:'Original',startTime:'09:00',endTime:'12:00',hours:3,remark:'Original note',parkingEnabled:true};
const audit=id=>JSON.parse(sqlite.prepare('SELECT result_json FROM operation_audit WHERE operation_id=?').get(id).result_json);
const read=()=>verifyRehearsalSnapshot(sqlite.prepare(rehearsalSql).all(),key);
assert.equal((await addAppNativeSchedule(props(add))).data.version,1);
assert.deepEqual(read(),{verified:1,configureThrough:0});
const edit={...add,expectedVersion:1,operationId:'draft-test-edit1',date:'2026-12-29',place:'Changed',startTime:'10:00',endTime:'12:00',hours:2,remark:'Changed note',parkingEnabled:false};
race=()=>sqlite.exec("UPDATE practices SET remark='Concurrent out-of-band change'");
await assert.rejects(editAppNativeSchedule(props(edit)),e=>e.code==='result_unknown');
assert.equal(sqlite.prepare('SELECT count(*) AS n FROM operation_audit').get().n,1);
sqlite.exec("UPDATE practices SET remark='Original note'");
breakAudit=true;
await assert.rejects(editAppNativeSchedule(props(edit)),e=>e.code==='result_unknown');
assert.equal(sqlite.prepare('SELECT version FROM practices').get().version,1);
breakAudit=false;
assert.equal((await editAppNativeSchedule(props(edit))).data.version,2);
const w=audit(edit.operationId).editWitness;
assert.equal(w.kind,'draft.v1');assert.equal(w.before.place,'Original');assert.equal(w.after.date,edit.date);
assert.equal((await editAppNativeSchedule(props(edit))).replayed,true);
assert.equal((await lookupAppNativeScheduleEdit(props({practiceId:id,operationId:edit.operationId,expectedVersion:1}))).data.status,'committed');
assert.deepEqual(read(),{verified:1,configureThrough:0});
const edit2={...edit,expectedVersion:2,operationId:'draft-test-edit2',remark:'Second edit',parkingEnabled:true};
assert.equal((await editAppNativeSchedule(props(edit2))).data.version,3);
const lockOp='draft-test-lock1',confirmOp='draft-test-conf1';
const put=(operationId,op,value)=>sqlite.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(operationId,op,actor,id,now.toISOString(),JSON.stringify(value));
put(lockOp,'schedule.participation-lock',{expectedVersion:3,requestHash:await appNativeHashRequest(key,['schedule.participation-lock',sub,id,3,true]),response:{practiceId:id,action:'participation-lock',participationLocked:true,version:4}});
put(confirmOp,'schedule.confirm',{expectedVersion:4,requestHash:await appNativeHashRequest(key,['schedule.confirm',sub,id,4]),response:{practiceId:id,action:'confirm',ledgerCreated:true,version:5}});
sqlite.prepare('UPDATE practices SET participation_locked=1,enabled=1,confirm_operation_id=?,version=5').run(confirmOp);
const receive='draft-test-recep1';
put(receive,'parking.set-open',{requestHash:await appNativeHashRequest(key,['parking.set-open',actor,id,2,false]),response:{practiceId:id,action:'set-open',operationId:receive}});
sqlite.exec('UPDATE practices SET parking_open=0,parking_revision=3');
assert.deepEqual(read(),{verified:1,configureThrough:6});
for(const s of [
 "UPDATE practices SET place='Drift'",
 "UPDATE practices SET version=version+1",
 "UPDATE practices SET participation_locked=0",
 "UPDATE operation_audit SET result_json=json_remove(result_json,'$.editWitness') WHERE operation_id='draft-test-edit1'",
 "UPDATE operation_audit SET result_json=json_set(result_json,'$.editWitness.before.place','Drift') WHERE operation_id='draft-test-edit1'",
 "UPDATE operation_audit SET operation_id='draft-test-other-edit' WHERE operation_id='draft-test-edit1'",
 "UPDATE operation_audit SET timestamp_raw='2026-12-23T00:00:00.000Z' WHERE operation_id='draft-test-edit1'",
 "DELETE FROM operation_audit WHERE operation='schedule.add'",
 "DELETE FROM operation_audit WHERE operation='schedule.edit'",
 "DELETE FROM operation_audit WHERE operation='schedule.participation-lock'",
 "DELETE FROM operation_audit WHERE operation='schedule.confirm'",
 "DELETE FROM operation_audit WHERE operation='parking.set-open'",
 "INSERT INTO practice_parking_requests VALUES(1)"
]){
 sqlite.exec('SAVEPOINT failure_case');
 try{sqlite.exec(s);assert.throws(read,/ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_/);}
 finally{sqlite.exec('ROLLBACK TO failure_case; RELEASE failure_case');}
}
console.log('draft schedule history: signed 2 edits, exact creation and version replay around lock/publish/parking, idempotency, guarded snapshots, atomic rollback, 13 negative cases');
// Escaping two valid full-length snapshots can exceed the old single-record limit.
const expandedId='PR-'+'W'.repeat(96),expandedOp='draft-wide-add01',expandedEditOp='draft-wide-edit1';
const field=(x,limit)=>'A'+String.fromCharCode(x).repeat(limit-2)+'Z';
const expanded={...add,practiceId:expandedId,operationId:expandedOp,date:'2026-12-30',place:field(1,100),remark:field(2,200)};
await addAppNativeSchedule(props(expanded));
const expandedEdit={...expanded,operationId:expandedEditOp,expectedVersion:1,place:field(3,100),remark:field(4,200)};
assert.equal((await editAppNativeSchedule(props(expandedEdit))).data.version,2);
const longReceipt=sqlite.prepare('SELECT result_json FROM operation_audit WHERE operation_id=?').get(expandedEditOp).result_json;
assert(longReceipt.length>4096&&longReceipt.length<=4608);
assert.equal(read().verified,2);
sqlite.exec('SAVEPOINT boundary_checks');
try{
 sqlite.prepare("UPDATE operation_audit SET result_json=json_set(result_json,'$.extra',?) WHERE operation_id=?").run('unexpected',expandedEditOp);
 assert.throws(read,/EXACT_SCHEDULE_HISTORY/);
 sqlite.prepare('UPDATE operation_audit SET result_json=? WHERE operation_id=?').run(longReceipt,expandedEditOp);
 sqlite.prepare('UPDATE practices SET remark=? WHERE practice_id=?').run('L'.repeat(5000),expandedId);
 await assert.rejects(editAppNativeSchedule(props({...expandedEdit,expectedVersion:2,operationId:'draft-wide-edit2'})),e=>e.code==='unavailable');
 assert.equal(sqlite.prepare('SELECT version FROM practices WHERE practice_id=?').get(expandedId).version,2);
 assert.equal(sqlite.prepare("SELECT COUNT(*) AS n FROM operation_audit WHERE operation_id='draft-wide-edit2'").get().n,0);
}finally{sqlite.exec('ROLLBACK TO boundary_checks; RELEASE boundary_checks');}
console.log('draft receipt escaping boundary: authentic long receipt accepted, unknown fields and invalid oversized original rejected');
// Legacy schema compatibility and fail-closed handling of corrupt modern parking fields.
const legacyId='PR-LEGACY-TEST-001',legacy={practiceId:legacyId,operationId:'draft-legacy-add',date:'2026-12-31',place:'Legacy',startTime:'13:00',endTime:'15:00',hours:2,remark:''};
await addAppNativeSchedule(props(legacy));
const lEdit={...legacy,operationId:'draft-legacy-edit',expectedVersion:1,remark:'Legacy changed'};
sqlite.prepare('UPDATE practices SET parking_enabled=NULL WHERE practice_id=?').run(legacyId);
await assert.rejects(editAppNativeSchedule(props(lEdit)),e=>e.code==='unavailable');
assert.equal(sqlite.prepare('SELECT version FROM practices WHERE practice_id=?').get(legacyId).version,1);
sqlite.exec('ALTER TABLE practices DROP COLUMN parking_enabled');
await assert.rejects(editAppNativeSchedule(props({...lEdit,parkingEnabled:true})),e=>e.code==='unavailable');
assert.equal(sqlite.prepare('SELECT version FROM practices WHERE practice_id=?').get(legacyId).version,1);
assert.equal((await editAppNativeSchedule(props(lEdit))).data.version,2);
const legacyWitness=audit(lEdit.operationId).editWitness;
assert.equal(legacyWitness.before.parkingEnabled,false);
assert.equal(legacyWitness.after.parkingEnabled,false);
assert.equal(legacyWitness.before.remark,'');
assert.equal(legacyWitness.after.remark,'Legacy changed');
console.log('legacy no-column draft edit remains signed; missing-column explicit input and corrupt modern values are rejected');
