import assert from 'node:assert/strict';
import fs from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {readScheduleParking,changeScheduleParking} from '../d1-staging/app-native/schedule-parking.mjs';
import {ownParkingDisplayStatus} from '../d1-staging/app-native/participation.mjs';
const attending={attending:1,undecided:0}, confirmed={parking_enabled:1,parking_open:0,parking_confirmed:1};
for(const [p,a,wanted,decision,expected] of [
 [confirmed,attending,true,'allowed','allowed'],
 [confirmed,attending,true,'denied',null],
 [confirmed,attending,true,null,null],
 [{...confirmed,parking_open:1},attending,true,'allowed','pending'],
 [{...confirmed,parking_confirmed:0},attending,true,'allowed','pending'],
 [{...confirmed,parking_confirmed:undefined},attending,true,'allowed','pending'],
 [confirmed,attending,false,'allowed',null],
 [confirmed,{attending:1,undecided:1},true,'allowed',null],
 [confirmed,{attending:0,undecided:0},true,'allowed',null],
 [{...confirmed,parking_enabled:0},attending,true,'allowed',null]
])assert.equal(ownParkingDisplayStatus(p,a,wanted,decision),expected);
const s=new DatabaseSync(':memory:');
s.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE members(member_id TEXT PRIMARY KEY,active INTEGER,line_user_id TEXT,is_admin INTEGER,display_name TEXT,name_kana TEXT);
CREATE TABLE practices(practice_id TEXT PRIMARY KEY, enabled INTEGER, practice_date TEXT, start_time TEXT, end_time TEXT, place TEXT, version INTEGER);
CREATE TABLE attendances(practice_id TEXT,participant_id TEXT,category TEXT,attending INTEGER);
CREATE TABLE operation_audit(operation_id TEXT PRIMARY KEY,operation TEXT,actor_member_id TEXT,timestamp_raw TEXT,target_id TEXT,result_json TEXT);
CREATE TABLE app_setup_state(singleton_key TEXT,state TEXT,generation INTEGER);
INSERT INTO app_setup_state VALUES('app','ready',2);
INSERT INTO practices VALUES('PR-PARKING01',1,'2026-12-22','09:00','12:00','会場',1);
INSERT INTO members VALUES('ADMIN',1,'Uaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',1,'管理','カンリ'),('M1-1',1,'Ubbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',0,'甲','コウ'),('M2-2',1,'Ucccccccccccccccccccccccccccccccc',0,'乙','オツ');
INSERT INTO attendances VALUES('PR-PARKING01','M1-1','student',1),('PR-PARKING01','M2-2','member',0);
INSERT INTO operation_audit VALUES('audit1','attendance.submit','M2-2','t','PR-PARKING01|M2-2','{"response":{"practiceId":"PR-PARKING01","participantId":"M2-2","attendanceStatus":"undecided"}}');
`);
s.exec(fs.readFileSync(new URL('../d1-staging/app-native/schedule-parking-migration-candidate.sql',import.meta.url),'utf8'));
let beforeWrite;
const db={
 prepare(sql){return{bind(...args){const stmt=s.prepare(sql);return {
  first:()=>stmt.get(...args),all:()=>({success:true,results:stmt.all(...args)}),
  execute:()=>/^SELECT/i.test(sql)?{success:true,results:stmt.all(...args)}:{success:true,meta:stmt.run(...args)}
 }}};},
 batch(statements){if(beforeWrite&&statements.length>3){const f=beforeWrite;beforeWrite=null;f();}s.exec('BEGIN');try{const out=statements.map(x=>x.execute());s.exec('COMMIT');return out;}catch(e){s.exec('ROLLBACK');throw e;}}
};
const p='PR-PARKING01',now=new Date('2026-12-20T00:00:00Z'),verifiedLineSubject='U'+'a'.repeat(32);
const admin={db,now,verifiedLineSubject,auditHmacKey:'synthetic-key'.repeat(4)};
const list=async()=> (await readScheduleParking({...admin,body:{practiceId:p}})).data;
const write=body=>changeScheduleParking({...admin,body:{practiceId:p,...body}});
const begin={action:'configure',operationId:'test-configure-01',expectedRevision:1,enabled:true};
await assert.rejects(readScheduleParking({...admin,verifiedLineSubject:'U'+'b'.repeat(32),body:{practiceId:''}}),{code:'forbidden'});
assert.equal((await write(begin)).data.enabled,true);
assert.equal((await write(begin)).data.enabled,true);
assert.equal((await list()).practices[0].open,1);
s.exec("INSERT INTO practice_parking_requests VALUES('PR-PARKING01','M1-1','pending'),('PR-PARKING01','M2-2','allowed')");
s.exec(`INSERT INTO operation_audit VALUES('old-answer','attendance.submit','M1-1','2026-12-18T10:01:00.000Z','PR-PARKING01|M1-1','{}'),('new-answer','attendance.submit','M1-1','2026-12-19T11:01:00.000Z','PR-PARKING01|M1-1','{}')`);
assert.deepEqual((await list()).requests.map(a=>[a.attendanceStatus,a.firstReportedAt]),[['attend','2026-12-18T10:01:00.000Z']]);
const displayed=await list(),stale=displayed.practices[0].revision-1;
assert.match(displayed.eligibleToken,/^[a-f0-9]{64}$/);
await assert.rejects(write({action:'confirm',operationId:'test-confirm-01',expectedRevision:stale,eligibleToken:displayed.eligibleToken,selectedIds:['M1-1']}),{code:'conflict'});
const approve={action:'confirm',operationId:'test-confirm-01',expectedRevision:stale+1,eligibleToken:displayed.eligibleToken,selectedIds:['M1-1']};
// Attendance can change while parking_revision stays fixed; do not overwrite an
// already allowed person omitted from the old screen, or accept a same-size swap.
s.exec("UPDATE attendances SET attending=1 WHERE participant_id='M2-2'");
assert.equal((await list()).practices[0].revision,approve.expectedRevision);
await assert.rejects(write(approve),{code:'conflict',detail:'VERSION_CHANGED'});
s.exec("UPDATE attendances SET attending=0 WHERE participant_id='M1-1'");
await assert.rejects(write({...approve,selectedIds:[]}),{code:'conflict',detail:'VERSION_CHANGED'});
assert.equal(s.prepare("SELECT decision FROM practice_parking_requests WHERE participant_id='M2-2'").get().decision,'allowed');
assert.equal(s.prepare("SELECT count(*) AS n FROM operation_audit WHERE operation_id='test-confirm-01'").get().n,0);
assert.equal((await list()).practices[0].open,1);
s.exec("UPDATE attendances SET attending=CASE participant_id WHEN 'M1-1' THEN 1 ELSE 0 END");
beforeWrite=()=>s.exec("UPDATE attendances SET attending=1 WHERE participant_id='M2-2'");
await assert.rejects(write(approve),{code:'result_unknown'});
assert.equal(s.prepare("SELECT decision FROM practice_parking_requests WHERE participant_id='M2-2'").get().decision,'allowed');
assert.equal(s.prepare("SELECT count(*) AS n FROM operation_audit WHERE operation_id='test-confirm-01'").get().n,0);
s.exec("UPDATE attendances SET attending=0 WHERE participant_id='M2-2'");
await write(approve);
await write(approve);
await assert.rejects(write({...approve,eligibleToken:'a'.repeat(64)}),{code:'conflict'});
assert.deepEqual((await list()).requests.map(a=>[a.participantId,a.decision]),[['M1-1','allowed']]);
assert.equal(s.prepare("SELECT decision FROM practice_parking_requests WHERE participant_id='M2-2'").get().decision,'allowed');
assert.equal((await list()).practices[0].open,0);
assert.equal((await list()).practices[0].confirmed,1);
await write({action:'set-open',operationId:'test-reopen-01',expectedRevision:(await list()).practices[0].revision,open:true});
assert.equal((await list()).practices[0].open,1);
assert.equal((await list()).practices[0].confirmed,0);
await write({action:'set-open',operationId:'test-shutdown-01',expectedRevision:(await list()).practices[0].revision,open:false});
assert.equal((await list()).practices[0].open,0);assert.equal((await list()).requests.find(x=>x.participantId==='M1-1').decision,'allowed');
await write({action:'configure',operationId:'test-configure-02',expectedRevision:2,enabled:false});
assert.equal(s.prepare('SELECT count(*) n FROM practice_parking_requests').get().n,0);
assert.equal(s.prepare('SELECT count(*) n FROM attendances').get().n,2);
console.log('Parking synthetic SQLite API: membership fence, stale selections, close independent of decision, delete on OFF, replay PASS');

// Exercise real signed double-confirm receipts against the archive witness.
await import('./check-stage-parking-double-confirm.mjs');
