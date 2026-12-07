'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const {stageReference,stageMigrationPlan,inventorySql}=require('../scripts/shared-role-stage-package.cjs');
const {prepareMigration,acknowledge,reconciliationQuery,reconcile,closureArtifact,verifyClosureVersion,maintenanceSql,assessMaintenance,prepareMaintenanceMigration}=require('../scripts/shared-role-stage-transition.cjs');
const root=path.resolve(__dirname,'..');
const snapshot=db=>db.prepare(inventorySql).all();
const apply=(db,batch)=>{db.exec('SAVEPOINT migration_test');try{const result=batch.map(b=>({success:true,results:db.prepare(b.sql).all(...b.params),meta:{rows_read:1,rows_written:0}}));db.exec('RELEASE migration_test');return {success:true,result}}catch(e){db.exec('ROLLBACK TO migration_test; RELEASE migration_test');throw e}};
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
// Negative proof: a DB migration or even complete loss of the old request's
// DB access cannot recall an already-admitted outbound notification. The
// unchanged legacy send block is exercised with a controlled fake provider.
async function legacyInFlight(db){
 const {sendVisitorNotification}=await import('../d1-staging/app-native/line-messaging.mjs');
 const {developerAuthorized}=await import('../d1-staging/app-native/developer-authority.mjs');
 let blocked=false,reads=0,sends=0,entered,release;
 const tokenStarted=new Promise(r=>{entered=r}),tokenReply=new Promise(r=>{release=r});
 const adapter={prepare(sql){if(blocked)throw Error('FIXTURE_DB_REVOKED');reads++;return {bind:(...args)=>({first:async()=>db.prepare(sql).get(...args)??null})}}};
 const subject='U'+'a'.repeat(32);
 assert.equal(await developerAuthorized(adapter,subject,'M-s'),true);
 const env={APP_NATIVE_BFF_DB:adapter,ZS_APP_STAGE_MESSAGING_ENABLED:'true',APP_NATIVE_MESSAGING_BOT_ID:'U'+'b'.repeat(32),APP_NATIVE_MESSAGING_SECRET:'c'.repeat(32),APP_NATIVE_LINE_CHANNEL_SECRET:'d'.repeat(32),APP_NATIVE_MESSAGING_CHANNEL_ID:'1234567890',LINE_LOGIN_CHANNEL_ID:'1234567891'};
 const fetchImpl=async(url,options)=>{
  assert.equal(options.redirect,'manual');
  if(url==='https://api.line.me/oauth2/v3/token'){assert.equal(blocked,false);entered();return tokenReply}
  assert.equal(url,'https://api.line.me/v2/bot/message/push');assert.equal(blocked,true);
  assert.equal(JSON.parse(options.body).to,subject);sends++;return new Response(null,{status:200});
 };
 const pending=sendVisitorNotification(env,{kind:'decision',status:'approved',ownerMemberId:'M-s',date:'2026-12-07',name:'架空',kana:'カクウ',memo:'',place:'架空会場',contactNote:''},{fetchImpl});
 await Promise.race([tokenStarted,pending.then(()=>{throw Error('FIXTURE_NEVER_REACHED_PROVIDER')})]);
 return {async finish(){
  // Old credentials/authority rows intentionally survive the migration.
  assert.equal(await developerAuthorized(adapter,subject,'M-s'),true);
  assert.equal(await developerAuthorized({...adapter,sharedAuthorityEnabled:true},subject,'M-s'),false);
  blocked=true;const before=reads;
  assert.throws(()=>adapter.prepare('SELECT 1'),/FIXTURE_DB_REVOKED/);
  release(Response.json({access_token:'f'.repeat(64),token_type:'Bearer',expires_in:600}));
  assert.equal(await pending,'accepted');assert.equal(sends,1);assert.equal(reads,before);
 }};
}
(async()=>{
 // Use the actual earlier schema and notification tables, before installing
 // the receipt overlay. This is only a local historical-predicate rehearsal,
 // not an admissible migration preimage for the current validation target.
 const {DatabaseSync}=require('node:sqlite'),stage=require('../scripts/app-native-business-stage.cjs');
 const {productionAdditionalSchemas}=require('../scripts/app-native-production-target.cjs');
 const historical=new DatabaseSync(':memory:');
 try{
  historical.exec('PRAGMA foreign_keys=ON');historical.exec(stage.schemaText());
  for(const f of productionAdditionalSchemas)historical.exec(fs.readFileSync(path.join(root,f),'utf8'));
  seed(historical,0);
  assert.equal(historical.prepare(maintenanceSql(false)).get().receipt_free,1);
  const payload={terminalId:'RA-HIST',requestHash:'a'.repeat(64)};
  historical.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('HIST-CLAIM','receipt.claim','M-s','2026-12-06T00:01:00.000Z','OPEN-STAGE',?)").run(JSON.stringify(payload));
  assert.equal(historical.prepare(maintenanceSql(false)).get().receipt_free,0);
 }finally{historical.close()}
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
   // Reuse the real stage schema and existing migration in a fictional rehearsal.
   const closed=closureArtifact(),cv='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',ov='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',at='2026-12-07T12:00:00.000Z',end='2026-12-07T12:30:00.000Z',now=Date.parse(end);
   const rows=db.prepare(maintenanceSql(true)).all();
   const evidence={approval:7481464564,environment:'validation',originalVersion:ov,closedVersion:cv,stoppedAt:at,observedAt:end,versionDetail:{id:cv,main_module:closed.main,modules:[{name:closed.main,content_type:'application/javascript+module',content_base64:Buffer.from(closed.source).toString('base64')}],bindings:[],exports:{}},deployments:{deployments:[{id:'cccccccc-cccc-cccc-cccc-cccccccccccc',versions:[{version_id:cv,percentage:100}]}]},ingress:{cron:false,other:false,preview:false,webhook:false,workersDev:false},activity:{state:'MEASURED_COMPLETE',version:ov,start:at,end,requests:0,scheduled:0,pending:0},unresolved:{external:0,line:0,other:0,receipt:0,reservation:0},recoveryVerified:true,dataScopeVerified:true,exclusionVerified:true,before:rows,after:rows};
   const m=await prepareMaintenanceMigration(root,inv,o,evidence,now);
   assert.equal(m.maintenance.absoluteDrainProven,false);assert.equal(m.deploymentAllowed,false);
   assert.equal(m.expected.statements,batch.length+2);
   for(const [change,reason] of [
    [x=>x.environment='production','SCOPE'],[x=>x.approval=7480181749,'SCOPE'],
    [x=>x.stoppedAt='2026-12-07T12:01:00.000Z','WINDOW'],[x=>x.ingress.preview=true,'INGRESS'],
    [x=>x.activity.state='NO_DATA','ACTIVITY'],[x=>x.activity.requests=1,'ACTIVITY'],
    [x=>x.unresolved.line=1,'UNRESOLVED'],[x=>delete x.unresolved.external,'UNRESOLVED'],
    [x=>x.after[0].receipt_free=0,'STATE'],[x=>{x.after=[{...x.after[0],audit_count:x.after[0].audit_count+1}]},'CHANGED']
   ]){const x=structuredClone(evidence);change(x);assert.throws(()=>assessMaintenance(x,now),new RegExp('MAINTENANCE_'+reason))}
   assert.throws(()=>assessMaintenance(evidence,now+300001),/MAINTENANCE_WINDOW/);
   const mb=JSON.parse(m.body).batch;
   // Simulate an intervening audit after the final observation; no DDL may run.
   db.exec('SAVEPOINT test_late');
   db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('LATE','test.late','M-s',?,'app','{}')").run(end);
   assert.throws(()=>apply(db,mb),/malformed JSON/i);assert.equal(state().state,'preimage_present');
   db.exec('ROLLBACK TO test_late; RELEASE test_late');
   // A new legacy claim is intentionally impossible after the optional receipt
   // overlay. Keep that real protection covered, and verify historical claims
   // in a separate pre-overlay reference below; do not drop any trigger.
   assert.throws(()=>db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('PENDING','receipt.claim','M-s',?,'OPEN-STAGE','{}')").run(end),/OPTIONAL_RECEIPT_IMMUTABLE/);
   assert.equal(db.prepare(maintenanceSql(true)).get().receipt_free,1);
   // The business claim/result and schedule notice are independent send paths.
   for(const outcome of [null,'unknown','accepted','failed','skipped']){
    db.exec('SAVEPOINT business_notice_fixture');
    const payload=status=>JSON.stringify({entry:{kind:'application',status}});
    const put=db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,NULL,?,'BIZ-TEST',?)");
    put.run('NCLAIM-BIZ-TEST','notification.business.claim',end,payload(outcome==='skipped'?'skipped':'processing'));
    if(outcome&&outcome!=='skipped')put.run('NRESULT-BIZ-TEST','notification.business.result',end,payload(outcome));
    assert.equal(db.prepare(maintenanceSql(true)).get().notification_free,[null,'unknown'].includes(outcome)?0:1);
    db.exec('ROLLBACK TO business_notice_fixture; RELEASE business_notice_fixture');
   }
   // Defer the foreign key solely in this rolled-back fixture to isolate the
   // existing delivery status check, without creating a tournament or sending.
   db.exec('SAVEPOINT schedule_notice_fixture; PRAGMA defer_foreign_keys=ON');
   db.prepare("INSERT INTO app_entry_schedule_notice_delivery(operation_id,claim_id,kind,status,reason,at_raw,finished_at_raw) VALUES('ENTRY-TEST','CLAIM-TEST','schedule','unknown','fixture',?,?)").run(end,end);
   assert.equal(db.prepare(maintenanceSql(true)).get().entry_free,0);
   assert.throws(()=>apply(db,mb),/malformed JSON/i);
   db.exec('ROLLBACK TO schedule_notice_fixture; RELEASE schedule_notice_fixture; PRAGMA defer_foreign_keys=OFF');
   const inFlight=n?await legacyInFlight(db):null;
   const ack=apply(db,mb);if(inFlight)await inFlight.finish();assert.equal(acknowledge(ack,m.expected).state,'acknowledged');assert.equal(acknowledge(null,e).state,'unknown');assert.equal(acknowledge({...ack,result:ack.result.slice(1)},m.expected).state,'unknown');
   assert.equal(acknowledge({...ack,result:ack.result.map((r,i)=>i? r:{...r,meta:{}})},m.expected).state,'ack_metadata_unknown');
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
 console.log('GEN170 legacy authority and already-admitted fake LINE send survive migration/DB denial: NOT a drain proof');
 console.log('GEN164 REST string binds, atomic legacy count/lock fence, postimage projection, lost ACK/no replay, closure artifact with no bindings PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
