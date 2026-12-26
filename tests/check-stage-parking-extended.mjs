import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {parkingParticipantWitness} from '../d1-staging/app-native/parking-audit-witness.mjs';
import {changeScheduleParking,readScheduleParking} from '../d1-staging/app-native/schedule-parking.mjs';
import w from '../scripts/stage-parking-history-witness.cjs';
const s=new DatabaseSync(':memory:');
s.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE practices(practice_id TEXT PRIMARY KEY,practice_date TEXT,place TEXT,start_time TEXT,end_time TEXT,hours INTEGER,remark TEXT,enabled INTEGER,version INTEGER,confirm_operation_id TEXT,participation_locked INTEGER DEFAULT 0);
CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER,display_name TEXT,name_kana TEXT);
CREATE TABLE attendances(practice_id TEXT,participant_id TEXT,category TEXT,attending INTEGER);
CREATE TABLE operation_audit(operation_id TEXT PRIMARY KEY,operation TEXT,actor_member_id TEXT,target_id TEXT,timestamp_raw TEXT,result_json TEXT);
CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER);
INSERT INTO app_setup_state VALUES('app','ready',2);
`);
s.exec(fs.readFileSync(new URL('../d1-staging/app-native/schedule-parking-migration-candidate.sql',import.meta.url),'utf8'));
const key='a'.repeat(64),p='PR-PARKING1261',admin='ADMIN',sub='U'+'b'.repeat(32),person='MEMBER1',date='2027-01-30',at='2026-12-26T00:00:00.000Z';
const sign=x=>crypto.createHmac('sha256',key).update(JSON.stringify(x)).digest('hex');
const log=(id,op,actor,target,requestHash,response,parkingWitness)=>s.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(id,op,actor,target,at,JSON.stringify({requestHash,response,...(parkingWitness?{parkingWitness}:{})}));
s.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run(admin,sub,1,1,'TEST Admin','テスト');
s.prepare('INSERT INTO members VALUES(?,?,?,?,?,?)').run(person,'U'+'c'.repeat(32),1,0,'TEST Person','テスト');
const add='TEST-SCHEDULE-ADD1',publish='TEST-SCHEDULE-PUB1',req='TEST-PARK-REQUEST1',cf='TEST-PARK-CONFIRM1';
s.prepare('INSERT INTO practices VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(p,date,'Court','09:00','12:00',3,'',1,2,publish,0,1,1,0,0);
log(add,'schedule.add',admin,p,sign(['schedule.add',sub,p,date,'Court','09:00','12:00',3,'',{parkingEnabled:true}]),{practiceId:p,action:'add',version:1});
s.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(publish,'schedule.confirm',admin,p,at,JSON.stringify({requestHash:sign(['schedule.confirm',sub,p,1]),expectedVersion:1,response:{practiceId:p,action:'confirm',version:2,ledgerCreated:true}}));
s.prepare('INSERT INTO attendances VALUES(?,?,?,?)').run(p,person,'member',1);
const requestHash=sign(['attendance.submit',person,p,true,'',null,{parkingWanted:true}]);
const witness=await parkingParticipantWitness(key,{practiceId:p,operationId:req,actor:person,at,requestHash,operation:'attendance.submit',participantId:person,revision:0,before:null,after:'pending',qualifiedBefore:false,qualifiedAfter:true});
s.prepare("INSERT INTO practice_parking_requests VALUES(?,?,'pending')").run(p,person);
log(req,'attendance.submit',person,p+'|'+person,requestHash,{practiceId:p,participantId:person,action:'create',attending:true,attendanceStatus:'attend'},witness);
const db={prepare(sql){return {bind(...args){const stmt=s.prepare(sql);return {first:()=>stmt.get(...args),all:()=>({success:true,results:stmt.all(...args)}),execute:()=>/^SELECT/i.test(sql)?{success:true,results:stmt.all(...args)}:{success:true,meta:stmt.run(...args)}};}};},batch(st){s.exec('BEGIN');try{const out=st.map(x=>x.execute());s.exec('COMMIT');return out;}catch(e){s.exec('ROLLBACK');throw e;}}};
const params={db,verifiedLineSubject:sub,auditHmacKey:key,now:new Date(at)};
const list=(await readScheduleParking({...params,body:{practiceId:p}})).data;
await changeScheduleParking({...params,body:{practiceId:p,operationId:cf,action:'confirm',expectedRevision:list.practices[0].revision,eligibleToken:list.eligibleToken,selectedIds:[person]}});
const read=()=>s.prepare(w.extendedRehearsalSql).all();
const check=()=>w.verifyExtendedRehearsalSnapshot(read(),key,'');
assert.equal(check().verified,1);
assert.equal(s.prepare("SELECT parking_revision FROM practices").get().parking_revision,3);
for(const sql of [
 "UPDATE practices SET parking_revision=parking_revision+1",
 "UPDATE practice_parking_requests SET decision='denied'",
 "UPDATE attendances SET attending=0",
 "DELETE FROM operation_audit WHERE operation='attendance.submit'",
 "UPDATE operation_audit SET result_json=json_remove(result_json,'$.parkingWitness') WHERE operation='parking.confirm'",
 "UPDATE operation_audit SET result_json=json_set(result_json,'$.parkingWitness.to[2]',json('false')) WHERE operation='attendance.submit'"
]){
 s.exec('SAVEPOINT tamper');try{s.exec(sql);assert.throws(check,/UNVERIFIED/);}finally{s.exec('ROLLBACK TO tamper;RELEASE tamper');}
}
assert.equal(check().verified,1);
console.log('PASS new signed request→actual SQLite confirm; extended snapshot, final row/revision/qualification equality and tamper rejection');
import stage from '../scripts/app-native-business-stage.cjs';
const tables=['practices','practice_parking_requests'],overlay={present:true,tables:['practice_parking_requests']};
const query=sql=>s.prepare(sql).all();
assert.equal(stage.verifyStageParkingForSetup(query,tables,overlay,key,'').configureThrough,4);
let count=0;
const changed=sql=>{const result=query(sql);if(sql===w.extendedRehearsalSql&&++count===2)result[0].audit_cursor++;return result;};
assert.throws(()=>stage.verifyStageParkingForSetup(changed,tables,overlay,key,''),/CONCURRENT_CHANGE/);
console.log('PASS existing stage witness route, immediate readback mismatch refused');
// Actual inactivity trigger removes a request; the existing signed withdrawal
// request has the member ID and confirmation ID, so no extra name/ID field
// is needed for the practice-scoped replay. This is a synthetic audit fixture.
const withdraw='TEST-PARK-WITHDRAW1',op='member.manage.withdraw';
s.prepare('UPDATE members SET active=0 WHERE member_id=?').run(person);
log(withdraw,op,admin,person,sign([op,admin,person,person,person]),{operationId:withdraw,action:op,targetId:person,memberId:person,state:'completed'});
assert.equal(s.prepare('SELECT COUNT(*) n FROM practice_parking_requests').get().n,0);
assert.equal(s.prepare('SELECT parking_revision FROM practices').get().parking_revision,4);
assert.equal(check().verified,1);
s.exec("DELETE FROM operation_audit WHERE operation='member.manage.withdraw'");
assert.throws(check,/UNVERIFIED/);
console.log('PASS inactivity trigger and signed withdrawal history; loss of evidence rejected');
import {parkingArchiveWitness} from '../d1-staging/app-native/parking-audit-witness.mjs';
log(withdraw,op,admin,person,sign([op,admin,person,person,person]),{operationId:withdraw,action:op,targetId:person,memberId:person,state:'completed'});
s.exec('CREATE TABLE ledger_rows(row_id TEXT,practice_id TEXT);CREATE TABLE practice_delete_archive_chunks(operation_id TEXT,practice_id TEXT,archived_by_member_id TEXT,archived_at_raw TEXT,chunk_index INT,chunk_count INT,snapshot_chunk TEXT,status TEXT);');
const original=JSON.stringify({schema:1,practiceId:p,version:2,practice:{practice_id:p,version:2,practice_date:date,place:'Court',start_time:'09:00',end_time:'12:00',hours:3,remark:'',enabled:1,confirm_operation_id:publish},ledgerRemoved:[{row_id:'P-'+p,practice_id:p,ledger_date:date,publish_operation_id:publish,label:'Court',kind:'practice',status:'open',created_by_member_id:admin}],related:{attendances:[],payments:[]}});
const digest=crypto.createHash('sha256').update(original).digest('hex');
const deleted='TEST-PARK-DELETE01',deleteHash=sign(['schedule.delete',sub,p,2,'preview-fixture']);
const archiveWitness=await parkingArchiveWitness(key,{practiceId:p,operationId:deleted,actor:admin,at,requestHash:deleteHash,archiveSha256:digest,state:[1,0,1,4,0],rows:[]});
const raw=JSON.stringify({requestHash:deleteHash,expectedVersion:2,archiveSha256:digest,response:{practiceId:p,action:'delete',version:3,archived:true,removed:{'全体収支管理表':1}},parkingArchiveWitness:archiveWitness});
s.prepare('INSERT INTO practice_delete_archive_chunks VALUES(?,?,?,?,?,?,?,?)').run(deleted,p,admin,at,1,1,original,'completed');
s.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(deleted,'schedule.delete',admin,p,at,raw);
s.prepare('DELETE FROM practices WHERE practice_id=?').run(p);
const archived=()=>w.verifyExtendedArchivedParking(s.prepare(w.extendedArchivedSql).all(),key,stage.verifyScheduleArchiveRows);
assert.deepEqual(archived().targets,[p]);assert.equal(archived().proofs.length,1);
assert.equal(w.verifyAllArchivedParking(s.prepare(w.archivedParkingSql).all(),key,stage.verifyScheduleArchiveRows,()=>s.prepare(w.extendedArchivedSql).all()).length,1);
s.exec("UPDATE operation_audit SET result_json=json_set(result_json,'$.parkingArchiveWitness.state[3]',99) WHERE operation='schedule.delete'");
assert.throws(archived,/UNVERIFIED/);
console.log('PASS new date-independent archive evidence and tamper rejection; old exceptions not used');
