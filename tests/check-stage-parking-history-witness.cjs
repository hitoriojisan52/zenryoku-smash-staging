'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const {verifyStageParkingForSetup}=require('../scripts/app-native-business-stage.cjs');
const {rehearsalSql,verifyRehearsalSnapshot}=require('../scripts/stage-parking-history-witness.cjs');
const fixture=require('../scripts/app-native-match-fixture.cjs');
const db=new DatabaseSync(':memory:');
db.exec('CREATE TABLE practices(practice_id TEXT,parking_enabled INT,parking_open INT,parking_confirmed INT,parking_revision INT,version INT,practice_date TEXT,place TEXT,start_time TEXT,end_time TEXT,hours INT,remark TEXT,enabled INT DEFAULT 0,confirm_operation_id TEXT,participation_locked INT NOT NULL DEFAULT 0);CREATE TABLE practice_parking_requests(id INT);CREATE TABLE members(member_id TEXT,line_user_id TEXT);CREATE TABLE operation_audit(operation_id TEXT,operation TEXT,actor_member_id TEXT,target_id TEXT,timestamp_raw TEXT,result_json TEXT)');
const key='8'.repeat(64),id='PR-TEST-PRACTICE1',actor='TEST-ADMIN',subject='U'+'7'.repeat(32),at='2026-12-20T08:00:00.000Z';
// Match the real staging runner's SQL gate as well as SQLite grammar.
const read=s=>{assert.ok(s.startsWith('SELECT ')&&!s.includes(';'),'D1 staging read gate');return db.prepare(s).all();},tables=['practices','practice_parking_requests'],overlay={present:true,tables:['practice_parking_requests']};
const check=k=>verifyStageParkingForSetup(read,tables,overlay,k);
const reject=reason=>assert.throws(()=>check(key),error=>error.message===`ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_${reason}`);
const hash=parts=>crypto.createHmac('sha256',key).update(JSON.stringify(parts)).digest('hex');
const schedule=['2027-01-28','Synthetic court','09:00','13:00',4,''];
db.prepare('INSERT INTO practices(practice_id,parking_enabled,parking_open,parking_confirmed,parking_revision,version,practice_date,place,start_time,end_time,hours,remark) VALUES(?,0,0,0,0,1,?,?,?,?,?,?)').run(id,...schedule);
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
 ["UPDATE operation_audit SET operation='parking.unknown' WHERE rowid=3",'RECEIPT'],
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

db.exec('DELETE FROM operation_audit; DELETE FROM practices;');
const seed='s'.repeat(43),date='2026-12-31';
const pub='AUTO-'+crypto.createHash('sha256').update('schedule.auto|'+fixture.ID+'|1').digest('hex');
db.prepare("INSERT INTO practices VALUES(?,1,1,0,1,3,?,?,'13:00','16:00',3,?,1,?,0)").run(fixture.ID,date,fixture.PLACE,fixture.MEMO,pub);
const write=db.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)');
write.run(fixture.OP,fixture.TYPE,null,fixture.ID,at,JSON.stringify(fixture.record(seed,date)));
write.run(pub,'schedule.auto',null,fixture.ID,at,JSON.stringify({requestHash:hash(['schedule.auto',fixture.ID,1]),expectedVersion:1,response:{practiceId:fixture.ID,action:'auto_confirm',version:2,ledgerCreated:true}}));
write.run(c1,'parking.configure',actor,fixture.ID,at,JSON.stringify({requestHash:hash(['parking.configure',actor,fixture.ID,2,true]),response:{practiceId:fixture.ID,action:'configure',operationId:c1,enabled:true}}));
const fixed=()=>verifyStageParkingForSetup(read,tables,overlay,key,seed);
assert.deepEqual(fixed(),{tables:['practices'],configureThrough:3});
assert.throws(()=>check(key),/FIXTURE_ORIGIN/);
for(const [mutation,reason] of [
 ["UPDATE operation_audit SET result_json='{}' WHERE rowid=1",'FIXTURE_ORIGIN'],
 ["UPDATE operation_audit SET result_json='{}' WHERE rowid=2",'FIXTURE_PUBLICATION'],
 ["UPDATE practices SET confirm_operation_id=NULL",'FIXTURE_PUBLICATION'],
 ["UPDATE practices SET enabled=0",'FIXTURE_CHAIN'],
 ["UPDATE practices SET place='Changed venue'",'FIXTURE_ATTRIBUTES'],
 ["UPDATE practices SET version=4",'FIXTURE_CHAIN'],
 ["UPDATE operation_audit SET actor_member_id='TEST-ADMIN' WHERE rowid=2",'FIXTURE_PUBLICATION'],
 ["UPDATE operation_audit SET operation='schedule.confirm' WHERE rowid=2",'FIXTURE_PUBLICATION'],
 ["UPDATE operation_audit SET operation='schedule.edit' WHERE rowid=2",'FIXTURE_CHAIN'],
 ["UPDATE operation_audit SET result_json='{}' WHERE rowid=3",'RECEIPT'],
 ["DELETE FROM operation_audit WHERE rowid=1",'CREATION_RECORD'],
 ["INSERT INTO practice_parking_requests VALUES(1)",'REQUESTS_OR_SNAPSHOT'],
]){
 db.exec('SAVEPOINT invalid_fixture');
 try{db.exec(mutation);assert.throws(fixed,new RegExp('_'+reason+'$'),mutation);}finally{db.exec('ROLLBACK TO invalid_fixture; RELEASE invalid_fixture');}
}
db.exec('DELETE FROM operation_audit');
const edited=['2026-12-30','Edited synthetic venue','09:00','12:00',3,'edited'];
const editId='TEST-PARKING-EDIT-01',confirmId='TEST-PARKING-PUBLISH-01';
db.prepare('UPDATE practices SET practice_date=?,place=?,start_time=?,end_time=?,hours=?,remark=?,confirm_operation_id=?,version=4,parking_enabled=0,parking_open=0,parking_revision=2').run(...edited,confirmId);
write.run(fixture.OP,fixture.TYPE,null,fixture.ID,at,JSON.stringify(fixture.record(seed,date)));
write.run(editId,'schedule.edit',actor,fixture.ID,at,JSON.stringify({expectedVersion:1,requestHash:hash(['schedule.edit',subject,fixture.ID,1,...edited,{parkingEnabled:true}]),response:{practiceId:fixture.ID,action:'edit',version:2}}));
write.run(confirmId,'schedule.confirm',actor,fixture.ID,at,JSON.stringify({expectedVersion:2,requestHash:hash(['schedule.confirm',subject,fixture.ID,2]),response:{practiceId:fixture.ID,action:'confirm',version:3,ledgerCreated:true}}));
write.run(c1,'parking.configure',actor,fixture.ID,at,JSON.stringify({requestHash:hash(['parking.configure',actor,fixture.ID,3,false]),response:{practiceId:fixture.ID,action:'configure',operationId:c1,enabled:false}}));
assert.deepEqual(fixed(),{tables:['practices'],configureThrough:4});
for(const [mutation,reason] of [
 ["UPDATE practices SET place='Other venue'",'FIXTURE_EDIT'],
 ["UPDATE operation_audit SET result_json='{}' WHERE operation='schedule.edit'",'FIXTURE_EDIT'],
 ["UPDATE operation_audit SET result_json='{}' WHERE operation='schedule.confirm'",'FIXTURE_PUBLICATION'],
 ["UPDATE operation_audit SET actor_member_id='UNKNOWN' WHERE operation='schedule.confirm'",'FIXTURE_PUBLICATION'],
 ["UPDATE practices SET parking_revision=1",'STATE_MISMATCH'],
 ["INSERT INTO operation_audit SELECT 'EXTRA-TEST-EDIT-01',operation,actor_member_id,target_id,timestamp_raw,result_json FROM operation_audit WHERE operation='schedule.edit'",'FIXTURE_CHAIN'],
]){
 db.exec('SAVEPOINT edited_invalid');
 try{db.exec(mutation);assert.throws(fixed,new RegExp('_'+reason+'$'),mutation);}finally{db.exec('ROLLBACK TO edited_invalid; RELEASE edited_invalid');}
}
console.log('Verified fixed fixture with one signed edit, manual publication, and a signed parking change; refused insufficient evidence');

const lock1='TEST-LOCK-FIXTURE-01',lock2='TEST-LOCK-FIXTURE-02';
const lockReceipt=(n,state)=>JSON.stringify({expectedVersion:n,requestHash:hash(['schedule.participation-lock',subject,fixture.ID,n,state]),response:{practiceId:fixture.ID,action:'participation-lock',version:n+1,participationLocked:state}});
write.run(lock1,'schedule.participation-lock',actor,fixture.ID,at,lockReceipt(4,true));
db.exec('UPDATE practices SET version=5,participation_locked=1');
assert.deepEqual(fixed(),{tables:['practices'],configureThrough:5});
for(const mutation of [
 "UPDATE practices SET participation_locked=0",
 "UPDATE operation_audit SET actor_member_id='UNKNOWN' WHERE operation='schedule.participation-lock'",
 "UPDATE operation_audit SET timestamp_raw='2026-12-19T08:00:00.000Z' WHERE operation='schedule.participation-lock'",
 "UPDATE operation_audit SET result_json=json_set(result_json,'$.expectedVersion',3) WHERE operation='schedule.participation-lock'",
 "UPDATE operation_audit SET result_json=json_set(result_json,'$.response.participationLocked',json('false')) WHERE operation='schedule.participation-lock'",
 "UPDATE operation_audit SET result_json=json_set(result_json,'$.requestHash',replace(hex(zeroblob(32)),'A','a')) WHERE operation='schedule.participation-lock'"
]){
 db.exec('SAVEPOINT altered_lock');
 try{db.exec(mutation);assert.throws(fixed,/_FIXTURE_LOCK$/);}finally{db.exec('ROLLBACK TO altered_lock; RELEASE altered_lock');}
}
write.run(lock2,'schedule.participation-lock',actor,fixture.ID,at,lockReceipt(5,false));
db.exec('UPDATE practices SET version=6,participation_locked=0');
assert.deepEqual(fixed(),{tables:['practices'],configureThrough:6});
// Place a lock before publication and shift later signed versions accordingly.
const lastLock=db.prepare("SELECT * FROM operation_audit WHERE operation_id=?").get(lock2);
db.exec("DELETE FROM operation_audit WHERE operation NOT IN ('stage.fixture.match.v1','schedule.edit')");
write.run(lastLock.operation_id,'schedule.participation-lock',actor,fixture.ID,at,lockReceipt(2,true));
write.run(confirmId,'schedule.confirm',actor,fixture.ID,at,JSON.stringify({expectedVersion:3,requestHash:hash(['schedule.confirm',subject,fixture.ID,3]),response:{practiceId:fixture.ID,action:'confirm',version:4,ledgerCreated:true}}));
write.run(c1,'parking.configure',actor,fixture.ID,at,JSON.stringify({requestHash:hash(['parking.configure',actor,fixture.ID,4,false]),response:{practiceId:fixture.ID,action:'configure',operationId:c1,enabled:false}}));
db.exec('UPDATE practices SET version=5,participation_locked=1');
assert.deepEqual(fixed(),{tables:['practices'],configureThrough:5});
console.log('Verified signed participant-lock records with continuous fixture versions and unchanged strict rejection');

 // Only authenticated reception toggles with zero parking requests/confirmed state may pass.
const staged=()=>verifyRehearsalSnapshot(read(rehearsalSql),key,seed);
const scopeFixture=(op,opId,fields,parts)=>write.run(opId,op,actor,fixture.ID,at,JSON.stringify({requestHash:hash(parts),response:{practiceId:fixture.ID,...fields}}));
const onId='TEST-PARKING-FIXTURE-ON01',closeId='TEST-PARKING-RECEPTION-CLOSE',openId='TEST-PARKING-RECEPTION-OPEN';
scopeFixture('parking.configure',onId,{action:'configure',enabled:true,operationId:onId},['parking.configure',actor,fixture.ID,5,true]);
scopeFixture('parking.set-open',closeId,{action:'set-open',operationId:closeId},['parking.set-open',actor,fixture.ID,3,false]);
db.exec('UPDATE practices SET version=6,parking_enabled=1,parking_open=0,parking_revision=4');
assert.equal(staged().verified,1);
scopeFixture('parking.set-open',openId,{action:'set-open',operationId:openId},['parking.set-open',actor,fixture.ID,4,true]);
db.exec('UPDATE practices SET parking_open=1,parking_revision=5');
assert.equal(staged().verified,1);
for(const [sql,expected] of [
 [`UPDATE operation_audit SET result_json=json_set(result_json,'$.requestHash','bad') WHERE operation_id='${closeId}'`,/_RECEPTION_PROOF$/],
 [`UPDATE operation_audit SET operation='parking.unknown' WHERE operation_id='${closeId}'`,/_FIXTURE_CHAIN$/],
 ['UPDATE practices SET parking_revision=4',/_STATE_MISMATCH$/],
 ['UPDATE practices SET parking_open=0',/_STATE_MISMATCH$/],
 ['UPDATE practices SET parking_confirmed=1',/_PARKING_STATUS$/],
 ['INSERT INTO practice_parking_requests VALUES(1)',/_REQUESTS_OR_SNAPSHOT$/],
 [`UPDATE operation_audit SET operation='parking.confirm' WHERE operation_id='${closeId}'`,/_FIXTURE_CHAIN$/],
 [`UPDATE operation_audit SET timestamp_raw='2026-12-19T08:00:00.000Z' WHERE operation_id='${openId}'`,/_RECEPTION_SCOPE$/],
 [`UPDATE operation_audit SET result_json=json_set(result_json,'$.response.operationId','wrong') WHERE operation_id='${openId}'`,/_RECEPTION_RECEIPT$/],
]){
 db.exec('SAVEPOINT reception_proof');
 try{db.exec(sql);assert.throws(staged,expected);}finally{db.exec('ROLLBACK TO reception_proof; RELEASE reception_proof');}
}
console.log('Authenticated reception history replay: closure, reopening and strict rejection controls');
