'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{DatabaseSync}=require('node:sqlite');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const {migrationPlan,stageReference,stageMigrationPlan,inventoryDigest,inventorySql,materializeStageBundle,sharedStageBuildConfig,addedTables,removedTriggers}=require('../scripts/shared-role-stage-package.cjs');
const root=path.resolve(__dirname,'..');
function fixture(legacy){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');
 for(const b of buildPlan().batch)db.prepare(b.sql).all(...b.params);
 db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES('M-a','架空',?,1,1,'カクウ')").run('U'+'a'.repeat(32));
 const at='2026-12-06T00:00:00.000Z';
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','M-a',1,'ADMIN-TEST',?)").run(at);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('ADMIN-TEST','setup.admin','M-a',?,'app','{}')").run(at);
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-TEST','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-a')").run();
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-TEST',generation=2,operation_id='OPEN-OP',updated_at=? WHERE singleton_key='app'").run(at);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OPEN-OP','setup.opening','M-a',?,'OPEN-TEST','{}')").run(at);
 if(legacy)db.prepare("INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES('M-a',?,1,3)").run('a'.repeat(64));
 return db;
}
const apply=(db,batch)=>{db.exec('BEGIN');try{for(const b of batch)db.prepare(b.sql).all(...b.params);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}};
const schema=db=>JSON.stringify(db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY type,name").all());
const protectedRows=db=>JSON.stringify(['members','ledger_rows','app_setup_state','operation_audit','app_developer_accounts'].map(n=>db.prepare('SELECT * FROM '+n+' ORDER BY rowid').all()));
for(const legacy of [false,true]){
 const db=fixture(legacy);
 try{
  const before=schema(db),rows=protectedRows(db),p=migrationPlan(db,root);
  assert.equal(p.deploymentAllowed,false);assert.equal(schema(db),before);assert.equal(protectedRows(db),rows);assert.deepEqual(p.addedTables,[...addedTables]);assert.deepEqual(p.removedTriggers,[...removedTriggers]);
  assert.throws(()=>apply(db,[...p.batch,{sql:"SELECT json_extract('FAIL','$.x')",params:[]}]));
  assert.equal(schema(db),before);assert.equal(protectedRows(db),rows);
  db.exec('CREATE TABLE unexpected_table(x)');assert.throws(()=>apply(db,p.batch));db.exec('DROP TABLE unexpected_table');
  apply(db,p.batch);
  assert.equal(protectedRows(db),rows);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_shared_role_legacy_retirement').get().n,legacy?1:0);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM app_shared_role_state').get().n,legacy?1:0);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);const after=schema(db);assert.throws(()=>apply(db,p.batch));assert.equal(schema(db),after);
 }finally{db.close()}
}
(async()=>{
 for(const entry of [false,true]){
  const db=await stageReference(root,{entry});
  try{
   const observed=db.prepare(inventorySql).all().map(x=>({...x})),before=schema(db);
   const plan=await stageMigrationPlan(root,observed.slice().reverse());
   assert.equal(plan.stageOnly,true);assert.equal(plan.entry,entry);assert.equal(plan.beforeDigest,inventoryDigest(observed));assert.equal(schema(db),before);
   if(entry){const views=observed.filter(x=>x.type==='view');assert.ok(views.length>=2);await assert.rejects(()=>stageMigrationPlan(root,observed.map(x=>x===views[0]?{...x,sql:x.sql+' '}:x)),/STAGE_PREIMAGE/);}
   const tampered=observed.map(x=>x.name==='members'?{...x,sql:x.sql+' '}:x);
   await assert.rejects(()=>stageMigrationPlan(root,tampered),/STAGE_PREIMAGE/);
   await assert.rejects(()=>stageMigrationPlan(root,[...observed,observed[0]]),/INVENTORY_SHAPE/);
   const prod=fixture(false);try{await assert.rejects(()=>stageMigrationPlan(root,prod.prepare(inventorySql).all()),/STAGE_PREIMAGE/);}finally{prod.close()}
   // Use the same genuine stage guards and data shape, with fictional rows.
   const at='2026-12-06T00:00:00.000Z';
   db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES('M-s','架空',?,1,1,'カクウ')").run('U'+'a'.repeat(32));
   db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','M-s',1,'ADMIN-STAGE',?)").run(at);
   db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('ADMIN-STAGE','setup.admin','M-s',?,'app','{}')").run(at);
   db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-STAGE','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-s')").run();
   db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-STAGE',generation=2,operation_id='OPEN-OP',updated_at=? WHERE singleton_key='app'").run(at);
   db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OPEN-OP','setup.opening','M-s',?,'OPEN-STAGE','{}')").run(at);
   db.prepare("INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES('M-s',?,1,3)").run('a'.repeat(64));
   const rows=protectedRows(db);apply(db,plan.batch);assert.equal(protectedRows(db),rows);assert.equal(inventoryDigest(db.prepare(inventorySql).all()),plan.afterDigest);
   assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
   assert.throws(()=>apply(db,plan.batch));
  }finally{db.close()}
 }
 console.log('GEN162 exact upgraded validation schema reference, entry present/absent, production/tamper rejection, protected rows and replay PASS');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-shared-stage-package-'));
try{
 const revision='a'.repeat(40),p=materializeStageBundle({root,dir,runtimeDir:process.env.ZS_OFFLINE_RUNTIME_DIR,revision});
 assert.equal(p.operation,'initial-registration');
 const initial=sharedStageBuildConfig(path.join(dir,'entry.mjs'),'initial-registration'),ordinary=sharedStageBuildConfig(path.join(dir,'entry.mjs'),'ordinary-code-update');
 const {migrations,...withoutMigration}=initial;
 assert.deepEqual(ordinary,withoutMigration);
 assert.equal(Object.hasOwn(ordinary,'migrations'),false);
 for(const invalid of [null,'','retry-initialization','production','unknown'])assert.throws(()=>sharedStageBuildConfig(path.join(dir,'entry.mjs'),invalid),/BUILD_OPERATION/);
 assert.throws(()=>sharedStageBuildConfig('relative.mjs','ordinary-code-update'),/BUILD_OPERATION/);
 assert.equal(p.deploymentAllowed,false);assert.equal(p.releaseAllowed,false);assert.equal(p.config.workers_dev,false);assert.equal(p.config.preview_urls,false);
 assert.deepEqual(p.config.migrations,[{tag:'shared-role-sqlite-v1',new_sqlite_classes:['SharedCredentialObjectCandidate']}]);
 assert.deepEqual(p.config.durable_objects.bindings,[{name:'SHARED_CREDENTIAL_OBJECT',class_name:'SharedCredentialObjectCandidate'}]);
 assert.ok(p.source.includes('権限切替'));assert.ok(p.source.includes('SHARED_CREDENTIAL_PEPPER'));assert.ok(p.source.includes('ZS_APP_STAGE_SHARED_ROLE_REVISION'));
 const ordinaryDir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-shared-stage-ordinary-'));
 try{
  const next=materializeStageBundle({root,dir:ordinaryDir,runtimeDir:process.env.ZS_OFFLINE_RUNTIME_DIR,revision:'b'.repeat(40),operation:'ordinary-code-update'});
  assert.equal(next.operation,'ordinary-code-update');assert.equal(next.deploymentAllowed,false);assert.equal(next.releaseAllowed,false);
  assert.equal(Object.hasOwn(next.config,'migrations'),false);assert.deepEqual(next.config.durable_objects,p.config.durable_objects);
  assert.equal(next.config.workers_dev,false);assert.equal(next.config.preview_urls,false);
  assert.ok(next.source.includes('SharedCredentialObjectCandidate'));assert.ok(next.source.includes('ZS_APP_STAGE_SHARED_ROLE_REVISION'));assert.ok(next.source.includes('権限切替'));
 }finally{fs.rmSync(ordinaryDir,{recursive:true,force:true})}
 console.log('GEN6/7 atomic offline migration and ordinary build separation, existing shared assets, SQLite DO export, no repeated migration, deploymentAllowed=false PASS bytes='+p.bytes+' gzip='+p.gzipBytes);
}finally{fs.rmSync(dir,{recursive:true,force:true})}

})().catch(e=>{console.error(e);process.exitCode=1});
