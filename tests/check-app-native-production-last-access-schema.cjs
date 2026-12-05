'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const {makePlan,verifyBatch}=require('../scripts/app-native-production-last-access-schema.cjs');
const subject='U'+'a'.repeat(32),plan=makePlan(subject);
function fixture(){
 const db=new DatabaseSync(':memory:');
 for(const q of plan.original.batch)db.prepare(q.sql).all(...q.params);
 db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)").run('M-TEST','架空',subject,'カクウ');
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)").run('M-TEST','ADMIN-OP','2026-12-05T10:00:00Z');
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('ADMIN-OP','setup.admin','M-TEST','2026-12-05T10:00:00Z','app','{}');
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-TEST')").run();
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at='2026-12-05T10:01:00Z' WHERE singleton_key='app'").run();
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run('OPEN-OP','setup.opening','M-TEST','2026-12-05T10:01:00Z','OPEN-TEST','{}');
 return db;
}
function batch(db,queries){
 db.exec('BEGIN IMMEDIATE');
 try{const result=queries.map(q=>({success:true,results:db.prepare(q.sql).all(...q.params).map(r=>({...r})),meta:{rows_read:0,rows_written:0}}));db.exec('COMMIT');return {success:true,result}}
 catch(e){db.exec('ROLLBACK');throw e}
}
const db=fixture();
try{
 const snapshot=()=>Object.fromEntries(plan.original.expected.tables.map(n=>[n,db.prepare('SELECT * FROM "'+n+'" ORDER BY rowid').all()]));
 const before=snapshot();
 assert.equal(plan.batches[1].length,3);
 verifyBatch(plan,0,batch(db,plan.batches[0]));
 verifyBatch(plan,1,batch(db,plan.batches[1]));
 verifyBatch(plan,2,batch(db,plan.batches[2]));
 assert.deepEqual(snapshot(),before);
 assert.throws(()=>batch(db,plan.batches[1]));
 assert.deepEqual(snapshot(),before);
 const bad=batch(db,plan.batches[2]);bad.result[1].meta.rows_written=1;assert.throws(()=>verifyBatch(plan,2,bad),/SQL_METRICS/);
 db.prepare("INSERT INTO app_member_last_access VALUES('M-TEST',123)").run();
 assert.throws(()=>verifyBatch(plan,2,batch(db,plan.batches[2])),/NOT_EMPTY/);
}finally{db.close()}
for(const change of [d=>d.exec('CREATE TABLE unrelated(x)'),d=>d.exec("CREATE INDEX unrelated_index ON members(display_name)"),d=>d.exec('CREATE TABLE app_member_last_access(x)')]){
 const d=fixture();try{change(d);assert.throws(()=>batch(d,plan.batches[1]));assert.equal(d.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='app_member_last_access' AND sql LIKE '%last_access_at%'").get().n,0)}finally{d.close()}
}
const rollback=fixture();try{assert.throws(()=>batch(rollback,[...plan.batches[1],{sql:"SELECT json_extract('FAIL','$.x')",params:[]}]));assert.equal(rollback.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE name='app_member_last_access'").get().n,0)}finally{rollback.close()}
console.log('GEN129 last access: exact 59→60 catalog, atomic single DDL, registration/rows preserved, replay and drift denied PASS');
