'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const {verifyStageParkingForSetup}=require('../scripts/app-native-business-stage.cjs');
const {rehearsalSql,verifyRehearsalSnapshot}=require('../scripts/stage-parking-history-witness.cjs');
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE practices(practice_id TEXT,parking_enabled INT,parking_open INT,parking_confirmed INT,parking_revision INT,version INT,practice_date TEXT,place TEXT,start_time TEXT,end_time TEXT,hours INT,remark TEXT);CREATE TABLE practice_parking_requests(id INT);CREATE TABLE members(member_id TEXT,line_user_id TEXT);CREATE TABLE operation_audit(operation_id TEXT,operation TEXT,actor_member_id TEXT,target_id TEXT,timestamp_raw TEXT,result_json TEXT)');
const key='8'.repeat(64),id='PR-TEST-PRACTICE1',actor='TEST-ADMIN',subject='U'+'7'.repeat(32),at='2026-12-20T08:00:00.000Z';
// Match the real staging runner's SQL gate as well as SQLite grammar.
const read=s=>{assert.ok(s.startsWith('SELECT ')&&!s.includes(';'),'D1 staging read gate');return db.prepare(s).all();},tables=['practices','practice_parking_requests'],overlay={present:true,tables:['practice_parking_requests']};
const check=k=>verifyStageParkingForSetup(read,tables,overlay,k);
const reject=reason=>assert.throws(()=>check(key),error=>error.message===`ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_${reason}`);
const hash=parts=>crypto.createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex');
const schedule=['2027-01-28','Synthetic court','09:00','13:00',4,''];
db.prepare('INSERT INTO practices VALUES(?,0,0,0,0,1,?,?,?,?,?,?)').run(id,...schedule);
db.prepare('INSERT INTO members VALUES(?,?)').run(actor,subject);
assert.deepEqual(check(key),{tables:['practices'],configureThrough:0});
function log(op,opId,fields,parts){
 db.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(opId,op,actor,id,at,JSON.stringify({requestHash:hash(parts),response:{practiceId:id,...fields}}));
}
const addId='TEST-PARKING-ADD-01';
log('schedule.add',addId,{action:'add',version:1},['schedule.add',subject,id,...schedule,{parkingEnabled:true}]);
db.exec('UPDATE practices SET parking_enabled=1,parking_open=1');
assert.throws(()=>check(null),/PARKING_SETUP_NOT_INACTIVE/);
assert.deepEqual(check(key),{tables:['practices'],configureThrough:0});
const c1='TEST-PARKING-CONFIG-01';
log('parking.configure',c1,{action:'configure',enabled:false,operationId:c1},['parking.configure',actor,id,1,false]);
db.exec('UPDATE practices SET parking_enabled=0,parking_open=0,parking_revision=1,version=2');
assert.deepEqual(check(key),{tables:['practices'],configureThrough:2});
const c2='TEST-PARKING-CONFIG-02';
log('parking.configure',c2,{action:'configure',enabled:true,operationId:c2},['parking.configure',actor,id,2,true]);
db.exec('UPDATE practices SET parking_enabled=1,parking_open=1,parking_revision=2,version=3');
assert.deepEqual(check(key),{tables:['practices'],configureThrough:3});
for(const [mutation,reason] of [
 ['UPDATE practices SET parking_confirmed=1','PARKING_STATUS'],
 ['UPDATE practices SET parking_open=0','PARKING_STATUS'],
 ["UPDATE practices SET practice_id='SYNTHETIC_VALUE_NOT_FOR_LOGS'",'PRACTICE_ID_FORMAT'],
 ["UPDATE practices SET version='SYNTHETIC_VALUE_NOT_FOR_LOGS'",'PRACTICE_REVISION_FORMAT'],
 ['UPDATE practices SET version=2','PRACTICE_REVISION_RANGE'],
 ['UPDATE practices SET parking_revision=1','STATE_MISMATCH'],
 ['UPDATE practices SET version=4','RECEIPT'],
 ["DELETE FROM operation_audit WHERE operation='schedule.add'",'CREATION_RECORD'],
 ["INSERT INTO operation_audit SELECT 'TEST-ADDED-DUPLICATE-01',operation,actor_member_id,target_id,timestamp_raw,result_json FROM operation_audit WHERE operation='schedule.add'",'RECEIPT'],
 ["UPDATE operation_audit SET result_json='{}' WHERE rowid=3",'RECEIPT'],
 ["UPDATE operation_audit SET actor_member_id='UNAUTHENTICATED' WHERE rowid=3",'RECEIPT'],
 ["UPDATE operation_audit SET target_id='PR-OTHER-TEST01' WHERE rowid=3",'RECEIPT'],
 ["UPDATE operation_audit SET operation='parking.set-open' WHERE rowid=3",'RECEIPT'],
 ["INSERT INTO operation_audit SELECT 'TEST-UNRELATED-CFG-01',operation,actor_member_id,'PR-OTHER-TEST01',timestamp_raw,result_json FROM operation_audit WHERE rowid=3",'AUDIT_COVERAGE'],
 ["INSERT INTO operation_audit SELECT operation_id,operation,actor_member_id,target_id,timestamp_raw,result_json FROM operation_audit WHERE rowid=3",'HISTORY_BOUND_OR_DUPLICATE'],
 ['INSERT INTO practice_parking_requests VALUES(1)','REQUESTS_OR_SNAPSHOT'],
]){
 db.exec('SAVEPOINT check_invalid');
 try{db.exec(mutation);reject(reason);}finally{db.exec('ROLLBACK TO check_invalid; RELEASE check_invalid');}
}
assert.throws(()=>verifyRehearsalSnapshot(read(rehearsalSql),'9'.repeat(64)),/PARKING_HISTORY_UNVERIFIED/);
assert.match('ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_RECEIPT',/^ZS_(?:APP_STAGE|MATCH_FIXTURE)_NO_GO_[A-Z0-9_]+$/);
console.log('Staging parking audit: unused and verified add/ON/OFF; refusals for state drift, altered receipts, unsupported requests and missing proof');
