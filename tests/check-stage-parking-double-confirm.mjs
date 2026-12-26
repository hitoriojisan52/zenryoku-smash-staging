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
const admin={db,now,verifiedLineSubject,auditHmacKey:'a'.repeat(64)};
const list=async()=> (await readScheduleParking({...admin,body:{practiceId:p}})).data;
const write=body=>changeScheduleParking({...admin,body:{practiceId:p,...body}});
// Fixture starts with parking enabled by schedule creation, like the
// verified rehearsal scope: no parking.configure or set-open receipts.
s.exec("UPDATE practices SET parking_enabled=1,parking_open=1,parking_confirmed=0,parking_revision=1; INSERT INTO practice_parking_requests VALUES('PR-PARKING01','M1-1','pending')");
const initial=await list();
await write({action:'confirm',operationId:'test-confirm-first',expectedRevision:initial.practices[0].revision,eligibleToken:initial.eligibleToken,selectedIds:['M1-1']});
const subsequent=await list();assert.deepEqual(subsequent.requests.map(x=>x.decision),['allowed']);
await write({action:'confirm',operationId:'test-confirm-final',expectedRevision:subsequent.practices[0].revision,eligibleToken:subsequent.eligibleToken,selectedIds:[]});
assert.deepEqual((await list()).requests.map(x=>x.decision),['denied']);
const rec=s.prepare("SELECT rowid,operation_id AS id,operation AS op,actor_member_id AS actor,target_id AS target,timestamp_raw AS at,result_json AS receipt FROM operation_audit WHERE operation='parking.confirm' ORDER BY rowid").all();
assert.equal(rec.length,2);
for(const row of rec){
 const w=JSON.parse(row.receipt).parkingWitness;
 assert.equal(w.kind,'confirm.v1');
 assert.equal(w.entries.length,1);
 assert.match(w.entries[0][0],/^[a-f0-9]{64}$/);
 assert.ok(!row.receipt.includes('M1-1')&&!row.receipt.includes(initial.eligibleToken));
 assert.equal(w.after[0],w.before[0]+2);
}
const firstProof=JSON.parse(rec[0].receipt).parkingWitness;
assert.deepEqual(firstProof.entries[0].slice(1),['pending','allowed']);
assert.deepEqual(JSON.parse(rec[1].receipt).parkingWitness.entries[0].slice(1),['allowed','denied']);
import crypto from 'node:crypto';
import w from '../scripts/stage-parking-history-witness.cjs';
import stage from '../scripts/app-native-business-stage.cjs';
const raw=JSON.stringify({schema:1,practiceId:p,version:1,practice:{practice_id:p,practice_date:'2027-01-10',version:1,enabled:1},ledgerRemoved:[{status:'open',income_yen:0,expense_yen:0}],related:{attendances:[{participant_id:'M1-1',attending:1,category:'student'}],payments:[]}});
const receipt=JSON.stringify({archiveSha256:crypto.createHash('sha256').update(raw).digest('hex'),expectedVersion:1,response:{practiceId:p,action:'delete',version:2,archived:true,removed:{'全体収支管理表':1}}});
const stamp='2026-12-23T00:00:00.000Z',del='test-schedule-delete01';
const chunk={operation_id:del,practice_id:p,archived_by_member_id:'ADMIN',archived_at_raw:stamp,chunk_index:1,chunk_count:1,snapshot_chunk:raw,status:'completed',actor_member_id:'ADMIN',target_id:p,result_json:receipt,deleted_rowid:rec[1].rowid+1,deleted_at:stamp,remains:0};
assert.equal(w.verifyArchivedParking([{n:2,ops:JSON.stringify(rec),archives:JSON.stringify([chunk])}],'a'.repeat(64),stage.verifyScheduleArchiveRows).length,2);
for(const mutate of [
 w=>{w.entries[0][2]='denied';},
 w=>{w.before[0]++;},
 w=>{w.after[0]++;},
 w=>{w.entries[0][0]='0'.repeat(64);},
 w=>{w.mac='0'.repeat(64);}
]){
 const copied=rec.map(x=>({...x}));
 const invalid=JSON.parse(copied[0].receipt);mutate(invalid.parkingWitness);copied[0].receipt=JSON.stringify(invalid);
 assert.throws(()=>w.verifyArchivedParking([{n:2,ops:JSON.stringify(copied),archives:JSON.stringify([chunk])}],'a'.repeat(64),stage.verifyScheduleArchiveRows),/UNVERIFIED/);
}
console.log('PASS real parking API allow→deny twice without reopen, two exact signed receipts checked against synthetic deletion archive');
