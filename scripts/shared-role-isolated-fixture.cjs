'use strict';
// Isolated validation only. Build from reviewed source in fresh memory;
// never read an existing remote or local database, inherit a binding, or deploy.
const {DatabaseSync}=require('node:sqlite'),path=require('node:path'),crypto=require('node:crypto');
const {stageReference,migrationPlan,inventorySql,inventoryDigest}=require('./shared-role-stage-package.cjs');
const NAME='zenryoku-smash-shared-role-isolated',DBNAME=NAME+'-d1',MARK='ZS_SHARED_ROLE_ISOLATED_20261206',TABLE='zs_shared_role_isolated_guard';
const stop=x=>{throw Error('SHARED_ISOLATED_NO_GO_'+x)};
const ident=x=>{if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(x))stop('IDENTIFIER');return '"'+x+'"'};
const q=(sql,...params)=>({sql,params});
const guard=(condition,...p)=>q("SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('SHARED_ISOLATED_GUARD','$.x') END AS authorized",...p);
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const defaults=Object.freeze({zs_app_business_stage_guard:1,app_notification_settings:1,app_smash_ticket_program:1,app_smash_publication:1,app_smash_draw_control:1,app_smash_program_epoch:1,app_smash_admin_control:1,app_smash_sample_catalog:24,app_entry_menu_sync:1});
const fixture=Object.freeze({members:2,app_setup_state:1,operation_audit:2,ledger_rows:1,[TABLE]:1});
const rows=(db,n)=>db.prepare('SELECT * FROM '+ident(n)+' ORDER BY rowid').all().map(x=>({...x}));
const snapshot=db=>db.prepare(inventorySql).all().map(x=>({...x}));
function localBatch(db,batch){
 db.exec('BEGIN IMMEDIATE');
 try{for(const x of batch)db.prepare(x.sql).all(...x.params);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
}
function counts(db,expected){
 const tables=snapshot(db).filter(o=>o.type==='table').map(o=>o.name);
 if(Object.keys(expected).some(x=>!tables.includes(x)))stop('SEED_TABLE');
 for(const n of tables)if(rows(db,n).length!==(expected[n]??0))stop('SEED_COUNT_'+n);
}
function seed(db){
 const at='2026-12-06T00:00:00.000Z';
 const insert=db.prepare('INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,?,?,?)');
 insert.run('M-iso-owner','架空管理者','U'+'a'.repeat(32),1,1,'カクウカンリシャ');
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','M-iso-owner',1,'ISO-ADMIN',?)").run(at);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('ISO-ADMIN','setup.admin','M-iso-owner',?,'app','{}')").run(at);
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('ISO-OPEN','2026-12-06','架空初期残高',0,0,0,'opening','confirmed',1,'M-iso-owner')").run();
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='ISO-OPEN',generation=2,operation_id='ISO-OPEN-OP',updated_at=? WHERE singleton_key='app'").run(at);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('ISO-OPEN-OP','setup.opening','M-iso-owner',?,'ISO-OPEN','{}')").run(at);
 insert.run('M-iso-member','架空会員','U'+'b'.repeat(32),1,0,'カクウカイイン');
}
function verifyLocal(db,expectedRows,expectedDigest){
 const objects=snapshot(db);
 if(inventoryDigest(objects)!==expectedDigest||objects.some(o=>o.name==='zs_app_business_stage_guard'||o.name==='zs_app_production_guard'))stop('SCHEMA');
 for(const [n,v] of Object.entries(expectedRows))if(JSON.stringify(rows(db,n))!==JSON.stringify(v))stop('REPLAY_'+n);
 if(db.prepare('PRAGMA foreign_key_check').all().length||db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')stop('INTEGRITY');
}
async function buildIsolatedFixture(root,{revision}={}){
 if(path.resolve(root)!==path.resolve(__dirname,'..')||!/^[a-f0-9]{40}$/.test(revision||''))stop('SCOPE');
 const db=await stageReference(root,{entry:true}),replay=new DatabaseSync(':memory:');
 try{
  counts(db,defaults);seed(db);
  const p=migrationPlan(db,root);localBatch(db,p.batch);
  // The old marker MUST NOT survive: ordinary stage/production routers cannot
  // treat the new DB as their own. The future private runner checks this marker.
  db.exec('DROP TABLE zs_app_business_stage_guard');
  db.exec("CREATE TABLE "+TABLE+" (marker TEXT PRIMARY KEY CHECK(marker='"+MARK+"'), revision TEXT NOT NULL CHECK(length(revision)=40))");
  db.prepare('INSERT INTO '+TABLE+' VALUES(?,?)').run(MARK,revision);
  const expectedCounts={...defaults,...fixture};delete expectedCounts.zs_app_business_stage_guard;counts(db,expectedCounts);
  const objects=db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY rowid").all().map(x=>({...x}));
  const expectedRows=Object.fromEntries(objects.filter(x=>x.type==='table').map(x=>[x.name,rows(db,x.name)]));
  const inventory=inventoryDigest(snapshot(db));
  verifyLocal(db,expectedRows,inventory);
  const batch=[guard("NOT EXISTS(SELECT 1 FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV')")];
  for(const x of objects.filter(x=>x.type==='table'))batch.push(q(x.sql));
  // Install only the reviewed static defaults before triggers, as in the
  // source schema. Business fixture rows must pass all final triggers in the
  // same initialization order; do not bulk-load ready state around guards.
  const business=['members','ledger_rows','app_setup_state','operation_audit'];
  for(const n of Object.keys(expectedRows).filter(x=>!business.includes(x)))for(const row of expectedRows[n]){
   const keys=Object.keys(row);
   if(Object.values(row).some(v=>v!==null&&typeof v!=='string'&&!(typeof v==='number'&&Number.isSafeInteger(v))))stop('SEED_TYPE');
   batch.push(q('INSERT INTO '+ident(n)+' ('+keys.map(ident).join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')',...keys.map(k=>row[k])));
  }
  for(const x of objects.filter(x=>x.type!=='table'))batch.push(q(x.sql));
  // Generate the identical ordered fixture operations for empty-db replay.
  // This recorder implements only the prepare/run calls in seed().
  seed({prepare(sql){return {run(...params){batch.push(q(sql,...params))}}}});
  batch.push(guard('EXISTS(SELECT 1 FROM '+TABLE+' WHERE marker=? AND revision=?)',MARK,revision));
  if(batch.length>1000||Buffer.byteLength(JSON.stringify(batch))>900000)stop('BATCH_LIMIT');
  replay.exec('PRAGMA foreign_keys=ON');
  localBatch(replay,batch);verifyLocal(replay,expectedRows,inventory);
  return {workerName:NAME,databaseName:DBNAME,marker:MARK,revision,inventoryDigest:inventory,bodyDigest:digest(batch),batch,fixtureOnly:true,deploymentAllowed:false};
 }finally{db.close();replay.close()}
}
module.exports={buildIsolatedFixture,localBatch,NAME,DBNAME,MARK,TABLE};
