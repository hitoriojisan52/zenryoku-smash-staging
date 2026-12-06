'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {stageReference,stageMigrationPlan,inventorySql}=require('../scripts/shared-role-stage-package.cjs');
const {prepareMigration,acknowledge,reconciliationQuery,reconcile,closureArtifact,verifyClosureVersion}=require('../scripts/shared-role-stage-transition.cjs');
const root=path.resolve(__dirname,'..');
const snapshot=db=>db.prepare(inventorySql).all();
const apply=(db,batch)=>{db.exec('BEGIN');try{const result=batch.map(b=>({success:true,results:db.prepare(b.sql).all(...b.params),meta:{rows_read:1,rows_written:0}}));db.exec('COMMIT');return {success:true,result}}catch(e){db.exec('ROLLBACK');throw e}};
function seed(db,n){
 const at='2026-12-06T00:00:00.000Z';
 db.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES('M-s','架空',?,1,1,'カクウ')").run('U'+'a'.repeat(32));
 db.prepare("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','M-s',1,'ADMIN-STAGE',?)").run(at);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('ADMIN-STAGE','setup.admin','M-s',?,'app','{}')").run(at);
 db.prepare("INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPEN-STAGE','2026-12-05','初期残高',0,0,0,'opening','confirmed',1,'M-s')").run();
 db.prepare("UPDATE app_setup_state SET state='ready',opening_row_id='OPEN-STAGE',generation=2,operation_id='OPEN-OP',updated_at=? WHERE singleton_key='app'").run(at);
 db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OPEN-OP','setup.opening','M-s',?,'OPEN-STAGE','{}')").run(at);
 if(n)db.prepare("INSERT INTO app_developer_accounts(member_id,phrase_hash,elevated,role_version) VALUES('M-s',?,1,3)").run('a'.repeat(64));
}
(async()=>{
 for(const n of [0,1]){
  const db=await stageReference(root,{entry:true});try{
   seed(db,n);const inv=snapshot(db),p=await stageMigrationPlan(root,inv);
   const o={legacyAccounts:n,legacyPending:false,legacyLocked:false,schemaDigest:p.beforeDigest,plannedSchemaDigest:p.afterDigest,planDigest:p.digest,entry:p.entry};
   await assert.rejects(()=>prepareMigration(root,inv,{...o,legacyLocked:true}),/OBSERVATION/);
   const req=await prepareMigration(root,inv,o),batch=JSON.parse(req.body).batch,e=req.expected;
   assert.equal(req.deploymentAllowed,false);assert.ok(batch.every(b=>b.params.every(v=>typeof v==='string')));
   const state=()=>{const rows=snapshot(db),q=reconciliationQuery(rows,e);return reconcile(rows,q.sql?db.prepare(q.sql).all():[],e)};
   assert.deepEqual(state(),{state:'preimage_present',retryAllowed:false,oldWorkerRestoreAllowed:false,activationAllowed:false});
   const wrong=await prepareMigration(root,inv,{...o,legacyAccounts:1-n});assert.throws(()=>apply(db,JSON.parse(wrong.body).batch));assert.equal(state().state,'preimage_present');
   assert.throws(()=>apply(db,[...batch,{sql:"SELECT json_extract('FAIL','$.x')",params:[]}]));
   assert.equal(state().state,'preimage_present');
   const ack=apply(db,batch);assert.equal(acknowledge(ack,e).state,'acknowledged');assert.equal(acknowledge(null,e).state,'unknown');assert.equal(acknowledge({...ack,result:ack.result.slice(1)},e).state,'unknown');
   assert.equal(acknowledge({...ack,result:ack.result.map((r,i)=>i? r:{...r,meta:{}})},e).state,'ack_metadata_unknown');
   assert.deepEqual(state(),{state:'migration_present',retryAllowed:false,oldWorkerRestoreAllowed:false,activationAllowed:false});
   assert.throws(()=>apply(db,batch));assert.equal(state().state,'migration_present');
   if(n){db.exec("UPDATE app_shared_role_state SET role_version=role_version+1");assert.equal(state().state,'unknown')}
   db.exec('CREATE TABLE unexpected_transition(x)');assert.equal(state().state,'unknown');
  }finally{db.close()}
 }
 const art=closureArtifact(),worker=(await import('data:text/javascript;base64,'+Buffer.from(art.source).toString('base64'))).default;
 const trap=new Proxy({}, {get(){throw Error('NO_BINDING_ACCESS')}});
 for(const method of ['GET','POST','DELETE'])for(const route of ['/','/d1-app/v1/line/webhook','/d1-app/liff/shared-role.html','/d1-app/v1/auth/session','/d1-app/receipt-pdf/build/pdf.mjs']){
  const r=worker.fetch(new Request('https://fictional.invalid'+route,{method}),trap,trap);assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(await r.text(),'');
 }
 assert.equal(worker.scheduled({},trap,trap),undefined);assert.equal(art.deploymentAllowed,false);assert.equal(art.drainProven,false);
 const v='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',detail={id:v,main_module:art.main,modules:[{name:art.main,content_type:'application/javascript+module',content_base64:Buffer.from(art.source).toString('base64')}],bindings:[],exports:{}};
 const readback=verifyClosureVersion(v,detail);assert.deepEqual(readback,{version:v,sourceDigest:art.digest,artifactMatched:true,drainProven:false,deploymentAllowed:false});
 for(const bad of [{...detail,id:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'},{...detail,modules:[]},{...detail,modules:[...detail.modules,...detail.modules]},{...detail,modules:[{...detail.modules[0],content_base64:Buffer.from(art.source+' ').toString('base64')}]},{...detail,bindings:undefined},{...detail,bindings:[{name:'DB',type:'d1'}]},{...detail,assets:{config:{run_worker_first:false}}},{...detail,exports:{Another:{type:'worker'}}},{...detail,migration_tag:'old'},{...detail,migrations:{new_tag:'unexpected'}}])assert.throws(()=>verifyClosureVersion(v,bad),/CLOSURE_/);
 console.log('GEN164 REST string binds, atomic legacy count/lock fence, postimage projection, lost ACK/no replay, closure artifact with no bindings PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
