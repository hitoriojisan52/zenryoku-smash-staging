import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {editAppNativeSchedule,lookupAppNativeScheduleEdit} from '../d1-staging/app-native/schedule-edit.mjs';
import {appNativeHashRequest} from '../d1-staging/app-native/schedule-add.mjs';
const db0=new DatabaseSync(':memory:'), id='PR-AABBCCDD', sub='U'+'a'.repeat(32), key='x'.repeat(32);
const before=new Date('2026-12-21T03:30:00Z');
db0.exec(`
 CREATE TABLE practices(practice_id TEXT PRIMARY KEY,practice_date,place,start_time,end_time,hours INTEGER,enabled INTEGER,remark,version INTEGER,confirm_operation_id,parking_revision INTEGER,parking_enabled INTEGER,parking_open INTEGER,parking_confirmed INTEGER);
 CREATE TABLE ledger_rows(row_id TEXT PRIMARY KEY,practice_id,kind,ledger_date,publish_operation_id,label,status,version INTEGER,income_yen INTEGER,balance_yen INTEGER);
 CREATE TABLE payments(practice_id,completed INTEGER);
 CREATE TABLE cash_audits(practice_id);
 CREATE TABLE operation_audit(operation_id TEXT PRIMARY KEY,operation,actor_member_id,timestamp_raw,target_id,result_json);
 CREATE TABLE members(member_id,line_user_id,active INTEGER,is_admin INTEGER);
 CREATE TABLE app_setup_state(singleton_key,state,generation INTEGER);
 CREATE TABLE parking_requests(practice_id,member_id,decision);
 CREATE TRIGGER cancel_parking AFTER UPDATE OF parking_enabled ON practices WHEN OLD.parking_enabled=1 AND NEW.parking_enabled=0 BEGIN DELETE FROM parking_requests WHERE practice_id=NEW.practice_id; END;
 INSERT INTO practices VALUES('${id}','2026-12-21','旧会場','13:00','15:00',2,1,'旧備考',4,'confirmed-op-1',8,1,0,1);
 INSERT INTO ledger_rows VALUES('P-${id}','${id}','practice','2026-12-21','confirmed-op-1','旧会場','open',7,600,3600);
 INSERT INTO parking_requests VALUES('${id}','member1','allowed');
 INSERT INTO payments VALUES('${id}',1);
 INSERT INTO members VALUES('admin','${sub}',1,1);
 INSERT INTO app_setup_state VALUES('app','ready',2);
`);
let race=null;
const db={
 prepare(sql){return {bind(...args){const stmt=db0.prepare(sql);return{
  first:()=>stmt.get(...args),
  apply(){if(/^SELECT/.test(sql))return {success:true,results:stmt.all(...args)};return {success:true,meta:stmt.run(...args)};}
 };}};},
 batch(list){if(race){const callback=race;race=null;callback();}db0.exec('BEGIN');try{
 const out=list.map(s=>(s.apply?s:s.bind()).apply());db0.exec('COMMIT');return out;
 }catch(e){db0.exec('ROLLBACK');throw e;}}
};
const base={practiceId:id,expectedVersion:4,operationId:'schedule-edit-01',date:'2026-12-21',place:'新会場',startTime:'13:30',endTime:'15:30',hours:2,remark:'更新'};
const run=(body=base,now=before)=>editAppNativeSchedule({db,verifiedLineSubject:sub,body,auditHmacKey:key,now});
const row=()=>({...db0.prepare('SELECT * FROM ledger_rows').get()});
const practice=()=>({...db0.prepare('SELECT * FROM practices').get()});
const fail=(body,detail,now)=>assert.rejects(run(body,now),e=>e.detail===detail);
await fail({...base,date:'2026-12-22'},'SCHEDULE_EDIT_DATE_FIXED');
await fail(base,'SCHEDULE_EDIT_ALREADY_STARTED',new Date('2026-12-21T04:00:00Z'));
await fail({...base,startTime:'12:30'},'SCHEDULE_EDIT_ALREADY_STARTED');
await fail({...base,hours:3},'SCHEDULE_EDIT_ACCOUNTING_OR_VERSION');
race=()=>db0.exec("UPDATE ledger_rows SET status='confirmed'");
await assert.rejects(run(),e=>e.code==='result_unknown');
assert.equal(practice().place,'旧会場');
assert.equal(db0.prepare('SELECT count(*) AS n FROM operation_audit').get().n,0);
await fail(base,'SCHEDULE_EDIT_ACCOUNTING_OR_VERSION');
db0.exec("UPDATE ledger_rows SET status='open'");
const result=await run();
assert.equal(result.data.version,5);
assert.equal(practice().confirm_operation_id,'confirmed-op-1');
assert.equal(practice().parking_revision,8);
assert.equal(db0.prepare('SELECT decision FROM parking_requests').get().decision,'allowed');
assert.deepEqual(row(),{row_id:'P-'+id,practice_id:id,kind:'practice',ledger_date:'2026-12-21',publish_operation_id:'confirmed-op-1',label:'新会場',status:'open',version:8,income_yen:600,balance_yen:3600});
const {editWitness:w}=JSON.parse(db0.prepare('SELECT result_json FROM operation_audit').get().result_json);
assert.equal(w.before.place,'旧会場');assert.equal(w.after.place,'新会場');
assert.equal(w.hash,await appNativeHashRequest(key,['schedule.edit.confirmed.v1',sub,id,4,'confirmed-op-1',...[w.before,w.after].flatMap(x=>[x.date,x.place,x.startTime,x.endTime,x.hours,x.remark,x.parkingEnabled])]));
assert.equal((await run()).replayed,true);
assert.equal((await lookupAppNativeScheduleEdit({db,verifiedLineSubject:sub,body:{practiceId:id,operationId:base.operationId,expectedVersion:4}})).data.status,'committed');
const newBody={...base,expectedVersion:5,operationId:'schedule-edit-02',parkingEnabled:false};
await run(newBody);
assert.equal(practice().parking_revision,9);
assert.equal(db0.prepare('SELECT count(*) AS n FROM parking_requests').get().n,0);
assert.equal(row().version,8);
console.log('#1172 confirmed practice edit: original start, date lock, accounting, atomic race rollback, parking and signed witness passed');
