'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const {registrationBatch,verifyRegistrationBatch}=require('../scripts/app-native-production-developer-registration.cjs');
const db=new DatabaseSync(':memory:'),subject='U'+'a'.repeat(32),id='M-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',time='2026-12-05T10:00:00Z';
try{
 for(const x of buildPlan().batch)db.prepare(x.sql).all(...x.params);
 db.exec('CREATE TABLE app_member_last_access (\n member_id TEXT PRIMARY KEY NOT NULL,\n last_access_at INTEGER NOT NULL CHECK(typeof(last_access_at)=\'integer\' AND last_access_at>0)\n);');
 db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,1,1,?)").run(id,'架空',subject,'カクウ');
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready',?,1,?,?)").run(id,'ADMIN-TEST',time);
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,?)").run(id);
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at=? WHERE singleton_key='app'").run(time);
 const audit=(op,kind,target,result)=>db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)").run(op,kind,id,time,target,JSON.stringify(result));
 audit('ADMIN-TEST','setup.admin','app',{});audit('OPEN-OP','setup.opening','OPEN-TEST',{});
 const p=registrationBatch(subject),read=()=>({success:true,result:p.batch.map(x=>({success:true,results:db.prepare(x.sql).all(...x.params),meta:{rows_read:20,rows_written:0}}))}),check=()=>verifyRegistrationBatch(p,read());
 assert.equal(check().state,'ready');
 db.prepare("INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES(?,NULL,0,0)").run(id);
 assert.throws(check,/DEVELOPER_STATE/);
 audit('DEV-INITIAL-RESERVE-V1','developer.enroll',id,{response:{reserved:true,enrolled:false,version:0}});
 assert.equal(check().state,'pending');
 db.prepare("UPDATE app_developer_accounts SET phrase_hash=?,elevated=1,role_version=1 WHERE member_id=?").run('f'.repeat(64),id);
 assert.throws(check,/DEVELOPER_STATE/);
 audit('DEV-ENROLL-TEST','developer.enroll',id,{response:{enrolled:true,version:1}});
 assert.equal(check().state,'enrolled');
 assert.doesNotMatch(JSON.stringify(read().result[1].results),/aaaaaaaa|ffffffff/);
 const bad=read();bad.result[1].meta.rows_written=1;assert.throws(()=>verifyRegistrationBatch(p,bad),/SQL_RESULT/);
 assert.throws(()=>verifyRegistrationBatch(p,{...read(),result:read().result.slice(0,2)}),/SQL_RESULT/);
 console.log('GEN139 aggregate read: exact schema, initial owner/opening, ready/pending/enrolled and audit, no personal values or writes PASS');
}finally{db.close()}
