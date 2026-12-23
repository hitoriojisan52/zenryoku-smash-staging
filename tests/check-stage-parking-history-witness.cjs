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

// #1222: a standard deletion may leave immutable parking operation receipts.
// Only the exact scoped deleted rehearsal, with a proved original request
// signature and valid archive, is accepted; no live requests are legalized.
{
 const stage=require('../scripts/app-native-business-stage.cjs');
 const w=require('../scripts/stage-parking-history-witness.cjs');
 const d=new DatabaseSync(':memory:');
 d.exec(`CREATE TABLE practices(practice_id TEXT);CREATE TABLE ledger_rows(practice_id TEXT,row_id TEXT);
 CREATE TABLE practice_parking_requests(practice_id TEXT);
 CREATE TABLE operation_audit(operation_id TEXT,operation TEXT,actor_member_id TEXT,target_id TEXT,timestamp_raw TEXT,result_json TEXT);
 CREATE TABLE practice_delete_archive_chunks(operation_id TEXT,practice_id TEXT,archived_by_member_id TEXT,archived_at_raw TEXT,chunk_index INT,chunk_count INT,snapshot_chunk TEXT,status TEXT)`);
 const id='PR-ARCHIVED-PARK01',actor='TEST-ADMIN',person='TEST-MEMBER',op='TEST-PARK-CONFIRM-1',del='TEST-SCHEDULE-DELETE1';
 const at='2026-12-22T01:00:00.000Z',deleted='2026-12-22T02:00:00.000Z',v=3;
 const token=hash(['parking.eligible-set.v1',actor,id,2,[person]]);
 const receipt=JSON.stringify({requestHash:hash(['parking.confirm',actor,id,2,[],token]),response:{operationId:op,practiceId:id,action:'confirm'}});
 const archive={schema:1,practiceId:id,version:v,practice:{practice_id:id,practice_date:'2026-12-26',version:v,enabled:1},ledgerRemoved:[{status:'open',income_yen:0,expense_yen:0}],related:{attendances:[{participant_id:person,attending:1,category:'member'}],payments:[]}};
 const raw=JSON.stringify(archive),delAudit=JSON.stringify({archiveSha256:crypto.createHash('sha256').update(raw).digest('hex'),expectedVersion:v,response:{practiceId:id,action:'delete',version:v+1,archived:true,removed:{'全体収支管理表':1}}});
 d.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(op,'parking.confirm',actor,id,at,receipt);
 d.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(del,'schedule.delete',actor,id,deleted,delAudit);
 d.prepare('INSERT INTO practice_delete_archive_chunks VALUES(?,?,?,?,?,?,?,?)').run(del,id,actor,deleted,1,1,raw,'completed');
 // Exercise the same lexical read-only boundary as production query(),
 // before SQLite execution. SQL accepted by SQLite alone is insufficient.
 const read=()=>{assert.ok(w.archivedParkingSql.startsWith('SELECT ')&&!w.archivedParkingSql.includes(';'),'D1 staging read gate (archived parking)');return d.prepare(w.archivedParkingSql).all();};
 const proof=()=>w.verifyArchivedParking(read(),key,stage.verifyScheduleArchiveRows);
 const p=proof();assert.equal(p.length,1);assert.equal(p[0].id,op);
 // The real verification run reported two deleted parking receipts.
 // Compose the archive fence with both kinds, not only a single confirm.
 {
  d.exec('SAVEPOINT both_receipts');
  try{
   const config='TEST-PARK-CONFIG-02',configAt='2026-12-22T01:01:00.000Z';
   const rec=JSON.stringify({requestHash:hash(['parking.configure',actor,id,2,true]),response:{operationId:config,practiceId:id,action:'configure',enabled:true}});
   d.exec("DELETE FROM operation_audit WHERE operation='schedule.delete'");
   d.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(config,'parking.configure',actor,id,configAt,rec);
   d.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(del,'schedule.delete',actor,id,deleted,delAudit);
   const combined=proof();assert.equal(combined.length,2);
   assert.equal(d.prepare('SELECT COUNT(*) n FROM operation_audit WHERE '+stage.parkingArchiveAuditCondition(combined)).get().n,2);
   d.prepare("UPDATE operation_audit SET result_json=json_set(result_json,'$.requestHash',?) WHERE operation_id=?").run('0'.repeat(64),config);
   assert.throws(proof,/ZS_APP_STAGE_NO_GO_PARKING_HISTORY_UNVERIFIED_DELETED_ARCHIVE/);
  }finally{d.exec('ROLLBACK TO both_receipts; RELEASE both_receipts');}
 }

 // Two independently proved deleted practice archives, retaining the prior scope.
 d.exec('SAVEPOINT feedback_test');
 try{
  const p2='PR-ARCHIVED-PARK02',o2='TEST-PARK-CONFIRM-2',d2='TEST-SCHEDULE-DELETE2';
  const ar2={...archive,practiceId:p2,practice:{...archive.practice,practice_id:p2,practice_date:'2027-01-10'}};
  const raw2=JSON.stringify(ar2),audit2={...JSON.parse(delAudit),archiveSha256:crypto.createHash('sha256').update(raw2).digest('hex'),response:{...JSON.parse(delAudit).response,practiceId:p2}};
  const token2=hash(['parking.eligible-set.v1',actor,p2,2,[person]]);
  d.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(o2,'parking.confirm',actor,p2,at,JSON.stringify({requestHash:hash(['parking.confirm',actor,p2,2,[],token2]),response:{operationId:o2,practiceId:p2,action:'confirm'}}));
  const second='TEST-PARK-CONFIRM-3',token3=hash(['parking.eligible-set.v1',actor,p2,4,[person]]);
  d.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(second,'parking.confirm',actor,p2,at,JSON.stringify({requestHash:hash(['parking.confirm',actor,p2,4,[],token3]),response:{operationId:second,practiceId:p2,action:'confirm'}}));
  d.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run(d2,'schedule.delete',actor,p2,deleted,JSON.stringify(audit2));
  d.prepare('INSERT INTO practice_delete_archive_chunks VALUES(?,?,?,?,?,?,?,?)').run(d2,p2,actor,deleted,1,1,raw2,'completed');
  const pBoth=proof();assert.equal(pBoth.length,3);
  assert.equal(d.prepare('SELECT COUNT(*) n FROM operation_audit WHERE '+stage.parkingArchiveAuditCondition(pBoth)).get().n,3);
  for(const q of [
   "UPDATE operation_audit SET result_json='{}' WHERE operation_id='"+o2+"'",
   "DELETE FROM practice_delete_archive_chunks WHERE practice_id='"+p2+"'",
   "INSERT INTO practice_parking_requests VALUES('"+p2+"')",
   "INSERT INTO ledger_rows VALUES('"+p2+"','P-"+p2+"')",
   "UPDATE practice_delete_archive_chunks SET snapshot_chunk=json_set(snapshot_chunk,'$.practice.practice_date','2026-12-26') WHERE practice_id='"+p2+"'",
   "UPDATE practice_delete_archive_chunks SET snapshot_chunk=json_set(snapshot_chunk,'$.practice.practice_date','2027-01-11') WHERE practice_id='"+p2+"'"
  ]){
    d.exec('SAVEPOINT badFeedback');try{d.exec(q);assert.throws(proof,/ZS_APP_STAGE_NO_GO_/);}finally{d.exec('ROLLBACK TO badFeedback; RELEASE badFeedback')}
  }
 }finally{d.exec('ROLLBACK TO feedback_test; RELEASE feedback_test')}
 console.log('Design test: two scoped archives; tampered/unknown/duplicate date and incomplete deletion rejected.');
 const condition=stage.parkingArchiveAuditCondition(p);
 assert.equal(d.prepare('SELECT COUNT(*) n FROM operation_audit WHERE '+condition).get().n,1);
 const tableNames=stage.expectedSchema(true,true,true).tables.filter(n=>n!=='zs_app_business_stage_guard'&&!n.startsWith('app_auth_')&&!n.startsWith('app_liff_'));
 assert.throws(()=>stage.setupWitnessSql(tableNames,false,false,false,false,false,false,false,false,false,false,false,false,false,false,false,0,p),/PARKING_ARCHIVE_PROOF_SCOPE/);
 assert.ok(stage.setupWitnessSql(tableNames,true,true,true,true,false,false,false,false,false,false,false,false,false,false,false,0,p).includes(condition));
 for(const sql of [
  "UPDATE operation_audit SET result_json=json_set(result_json,'$.requestHash','"+"0".repeat(64)+"') WHERE operation='parking.confirm'",
  "UPDATE operation_audit SET timestamp_raw='2026-12-22T03:00:00.000Z' WHERE operation='parking.confirm'",
  "UPDATE operation_audit SET actor_member_id='TEST-OTHER' WHERE operation='parking.confirm'",
  "UPDATE operation_audit SET target_id='PR-OTHER-ARCHIVE' WHERE operation='parking.confirm'",
  "DELETE FROM practice_delete_archive_chunks",
  "UPDATE practice_delete_archive_chunks SET snapshot_chunk=json_set(snapshot_chunk,'$.practice.practice_date','2026-12-27')",
  "UPDATE practice_delete_archive_chunks SET status='in_progress'",
  "INSERT INTO ledger_rows VALUES('"+id+"','P-"+id+"')",
  "INSERT INTO practice_parking_requests VALUES('"+id+"')",
  "INSERT INTO operation_audit SELECT 'TEST-UNKNOWN-PARK-1','parking.unknown',actor_member_id,target_id,timestamp_raw,result_json FROM operation_audit WHERE operation='parking.confirm'"
 ]){
  d.exec('SAVEPOINT invalid');
  try{d.exec(sql);assert.throws(proof,/ZS_APP_STAGE_NO_GO_/);}
  finally{d.exec('ROLLBACK TO invalid; RELEASE invalid');}
 }
 d.exec("UPDATE operation_audit SET result_json='{}' WHERE operation='parking.confirm'");
 assert.equal(d.prepare('SELECT COUNT(*) n FROM operation_audit WHERE '+condition).get().n,0);
 d.exec("INSERT INTO practices VALUES('"+id+"')");
 assert.deepEqual(proof(),[]); // live row is never covered by the archive path
 assert.equal(d.prepare('SELECT COUNT(*) n FROM operation_audit WHERE '+condition).get().n,0);
 console.log('Scoped deleted parking rehearsal: signed original confirm, immutable archive, exact row fence, no live-state exception; tampering refused');
}

// #1235 exact aggregate and strict two-confirm chain proof.
{
const assert=require('node:assert/strict'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const w=require('../scripts/stage-parking-history-witness.cjs'),stage=require('../scripts/app-native-business-stage.cjs');
const key='a'.repeat(64),actor='TEST-ADMIN',person='TEST-PERSON',other='TEST-OTHER';
const sign=x=>crypto.createHmac('sha256',key).update(JSON.stringify(x)).digest('hex');
const d=new DatabaseSync(':memory:');
d.exec('CREATE TABLE practices(practice_id);CREATE TABLE ledger_rows(practice_id,row_id);CREATE TABLE practice_parking_requests(practice_id);CREATE TABLE operation_audit(operation_id,operation,actor_member_id,target_id,timestamp_raw,result_json);CREATE TABLE practice_delete_archive_chunks(operation_id,practice_id,archived_by_member_id,archived_at_raw,chunk_index,chunk_count,snapshot_chunk,status)');
const a='PR-ARCHIVED-PARK01',b='PR-ARCHIVED-PARK02',at='2026-12-22T01:00:00.000Z',deleted='2026-12-22T02:00:00.000Z';
const ins=d.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)');
function confirm(id,op,rev,eligible,selected,t=at){const token=sign(['parking.eligible-set.v1',actor,id,rev,eligible]);return JSON.stringify({requestHash:sign(['parking.confirm',actor,id,rev,selected,token]),response:{operationId:op,practiceId:id,action:'confirm'}})}
function archive(id,date,op){
 const raw=JSON.stringify({schema:1,practiceId:id,version:3,practice:{practice_id:id,practice_date:date,version:3,enabled:1},ledgerRemoved:[{status:'open',income_yen:0,expense_yen:0}],related:{attendances:[{participant_id:person,attending:1,category:'member'},{participant_id:other,attending:1,category:'member'}],payments:[]}});
 const audit=JSON.stringify({archiveSha256:crypto.createHash('sha256').update(raw).digest('hex'),expectedVersion:3,response:{practiceId:id,action:'delete',version:4,archived:true,removed:{'全体収支管理表':1}}});
 ins.run(op,'schedule.delete',actor,id,deleted,audit);d.prepare('INSERT INTO practice_delete_archive_chunks VALUES(?,?,?,?,?,?,?,?)').run(op,id,actor,deleted,1,1,raw,'completed');
}
const prev='TEST-PREV-CONFIRM1',reopen='TEST-PREV-SETOPEN1';
ins.run(prev,'parking.confirm',actor,a,at,confirm(a,prev,2,[person],[]));
ins.run(reopen,'parking.set-open',actor,a,at,JSON.stringify({requestHash:sign(['parking.set-open',actor,a,3,true]),response:{operationId:reopen,practiceId:a,action:'set-open'}}));archive(a,'2026-12-26','TEST-PREV-DELETE01');
const first='TEST-NEXT-CONFIRM1',last='TEST-NEXT-CONFIRM2';
ins.run(first,'parking.confirm',actor,b,at,confirm(b,first,2,[person],[person]));
ins.run(last,'parking.confirm',actor,b,at,confirm(b,last,4,[person],[]));archive(b,'2027-01-10','TEST-NEXT-DELETE01');
const read=()=>d.prepare(w.archivedParkingSql).all(),proof=()=>w.verifyArchivedParking(read(),key,stage.verifyScheduleArchiveRows);
assert.equal(proof().length,4);
assert.equal(d.prepare('SELECT COUNT(*) n FROM operation_audit WHERE '+stage.parkingArchiveAuditCondition(proof())).get().n,4);
const update=(op,r)=>d.prepare('UPDATE operation_audit SET result_json=? WHERE operation_id=?').run(r,op);
for(const [eligible,selection] of [[[],[]],[[person],[]],[[person],[person]]]){
 d.exec('SAVEPOINT valid');try{update(first,confirm(b,first,2,eligible,selection));assert.equal(proof().length,4);}finally{d.exec('ROLLBACK TO valid; RELEASE valid')}
}
for(const f of [
 ()=>update(first,confirm(b,first,4,[person],[])), // non-increasing revision
 ()=>update(last,confirm(b,last,4,[person],[person])), // contradicts final denial
 ()=>update(last,confirm(b,last,4,[other],[])), // different earlier singleton
 ()=>update(last,confirm(b,last,4,[person,other],[])), // broader set unproved
 ()=>update(last,confirm(b,last,65,[person],[])), // bound
 ()=>update(first,'{}'),
 ()=>d.prepare('DELETE FROM operation_audit WHERE operation_id=?').run(first),
 ()=>d.prepare('UPDATE operation_audit SET operation=? WHERE operation_id=?').run('parking.set-open',first),
 ()=>d.prepare('UPDATE operation_audit SET timestamp_raw=? WHERE operation_id=?').run('2026-12-22T03:00:00.000Z',last),
 ()=>d.prepare('UPDATE practice_delete_archive_chunks SET status=? WHERE practice_id=?').run('in_progress',b),
 ()=>d.prepare('INSERT INTO practice_parking_requests VALUES(?)').run(b),
 ()=>d.prepare('INSERT INTO ledger_rows VALUES(?,?)').run(b,'P-'+b),
 ()=>d.prepare('INSERT INTO operation_audit VALUES(?,?,?,?,?,?)').run('TEST-EXTRA-CONFIRM','parking.confirm',actor,b,at,confirm(b,'TEST-EXTRA-CONFIRM',5,[person],[])),
]){d.exec('SAVEPOINT invalid');try{f();assert.throws(proof,/ZS_APP_STAGE_NO_GO_/);}finally{d.exec('ROLLBACK TO invalid; RELEASE invalid')}}
console.log('PASS exact Dec26 confirm+reopen and Jan10 double-confirm; 3 valid alternatives and 13 strict refusals; 4-row deployment fence');
}
