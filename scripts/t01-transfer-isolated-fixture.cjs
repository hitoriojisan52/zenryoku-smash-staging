'use strict';
// Offline creation plan only. No DB client, network or deploy command.
// Must be applied only to a separately approved empty, pinned isolated D1.
const fs=require('node:fs'),path=require('node:path'),{migrationSql,capacityMigrationFile,uploadMigrationFile}=require('./tournament-entry-deployment-witness.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
function fixtureSql(id,revision){
 if(!/^t01-fiction-[a-z0-9]{12}$/.test(id??'')||!/^[a-f0-9]{40}$/.test(revision??''))throw Error('T01_FIXTURE_SCOPE');
 const schema=['d1-staging/migrations/0002_business_skeleton.sql','d1-staging/phase38/app-native-candidate.sql','d1-staging/phase39/initialization-guards-candidate.sql','d1-staging/app-native/schedule-confirm-guards-candidate.sql','d1-staging/app-native/auth-schema-candidate.sql','d1-staging/app-native/liff-auth-schema-candidate.sql','d1-staging/app-native/member-guards-candidate.sql','d1-staging/app-native/long-session-candidate.sql','d1-staging/app-native/tournament-entry-schema-candidate.sql'].map(read);
 return [...schema,migrationSql(),fs.readFileSync(capacityMigrationFile,'utf8'),fs.readFileSync(uploadMigrationFile,'utf8'),
 `INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('T01-ADMIN','架空管理者','U${'a'.repeat(32)}',1,1);
 INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','T01-ADMIN',1,'T01-setup-admin','2026-11-24T00:00:00Z');
 INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('T01-setup-admin','setup.admin','T01-ADMIN','2026-11-24T00:00:00Z','app','{}');
 INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('T01-OPENING','2026-11-24','架空初期残高',0,0,1000,'opening','confirmed',1,'T01-ADMIN');
 UPDATE app_setup_state SET state='ready',opening_row_id='T01-OPENING',generation=2,operation_id='T01-setup-opening' WHERE singleton_key='app';
 INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('T01-setup-opening','setup.opening','T01-ADMIN','2026-11-24T00:00:00Z','T01-OPENING','{}');
 INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES('T01-MEMBER','架空会員','U${'b'.repeat(32)}',1,0);
 CREATE TABLE t01_isolated_fixture(singleton INTEGER PRIMARY KEY CHECK(singleton=1),fixture_id TEXT NOT NULL,revision TEXT NOT NULL);
 INSERT INTO t01_isolated_fixture VALUES(1,'${id}','${revision}');`].join('\n');
}
const TARGET='zenryoku-smash-t01-transfer-isolated',ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
function privateProxyConfig(){return {name:'zs-t01-local-proxy',account_id:ACCOUNT,compatibility_date:'2026-11-24',workers_dev:false,preview_urls:false,services:[{binding:'T01_TARGET',service:TARGET,remote:true}]};}
function workerConfig(dbId){if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(dbId??''))throw Error('T01_DB_ID');
 return {name:TARGET,account_id:ACCOUNT,main:'scripts/t01-transfer-isolated-worker.mjs',compatibility_date:'2026-11-24',workers_dev:false,preview_urls:false,observability:{enabled:false},d1_databases:[{binding:'T01_DB',database_name:TARGET+'-d1',database_id:dbId}],triggers:{crons:[]}};}
module.exports={fixtureSql,privateProxyConfig,workerConfig,TARGET,ACCOUNT};

