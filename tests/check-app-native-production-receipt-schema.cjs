'use strict';
const assert=require('node:assert/strict'),{DatabaseSync}=require('node:sqlite');
const {buildPlan,schemaSql}=require('../scripts/app-native-production-schema.cjs');
const {productionReceiptSchemaPlan,verifyProductionReceiptSchema,verifyProductionReceiptSchemaBatch}=require('../scripts/app-native-production-receipt-schema.cjs');
const {verifyInitialFriendshipSchema}=require('../scripts/app-native-production-last-access-schema.cjs');
const {receiptCloseSchemaMatches}=require('../d1-staging/app-native/receipt-recovery-policy.mjs');
const {financeRecoverySchemaMatches,inspectFinanceRecovery}=require('../d1-staging/app-native/finance-recovery.mjs');
const {stageOptionalReceipt,attachOptionalReceipt,readReceipt}=require('../d1-staging/app-native/receipt.mjs');
const {optionalOverlayState}=require('../scripts/optional-receipt-deployment.cjs');
const plan=productionReceiptSchemaPlan(),sub='U'+'a'.repeat(32),other='U'+'b'.repeat(32),key='c'.repeat(64);
const catalog=s=>s.prepare(schemaSql).all().map(x=>({...x}));
const envelope=objects=>({success:true,result:[{success:true,results:objects,meta:{rows_read:400,rows_written:0}}]});
const execute=(s,items)=>{s.exec('BEGIN IMMEDIATE');try{for(const x of items){const result=s.prepare(x.sql).all(...x.params);if(x.sql.startsWith('SELECT CASE'))assert.equal(result[0]?.authorized,1)}s.exec('COMMIT')}catch(e){s.exec('ROLLBACK');throw e}};
const ident=s=>'"'+s.replace(/"/g,'""')+'"';
async function fixture(){
 const s=new DatabaseSync(':memory:');s.exec('PRAGMA foreign_keys=ON');
 const original=buildPlan();execute(s,original.batch);
 for(const o of plan.before.filter(x=>!original.expected.objects.some(y=>y.name===x.name)))s.exec(o.sql);
 s.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES('M-SYN','架空',?,1,1,'カクウ')").run(sub);
 s.exec("INSERT INTO app_setup_state(singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at) VALUES('app','admin_ready','M-SYN',1,'OP-SYN-admin','2026-12-12T00:00:00Z'); INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OP-SYN-admin','setup.admin','M-SYN','2026-12-12T00:00:00Z','app','{}'); INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('OPENING-SYN','2026-12-12','架空初期残高',0,0,1000,'opening','confirmed',1,'M-SYN'); UPDATE app_setup_state SET state='ready',opening_row_id='OPENING-SYN',generation=2,operation_id='OP-SYN-opening' WHERE singleton_key='app'; INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OP-SYN-opening','setup.opening','M-SYN','2026-12-12T00:00:00Z','OPENING-SYN','{}'); INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id) VALUES('R-SYN-00000002','2026-12-12','架空支出',0,100,900,'reimbursement','open',1,'M-SYN');");
 s.prepare("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES('M-ORD','一般',?,1,0,'イッパン')").run(other);
 const {addAppNativeSchedule}=require('../d1-staging/app-native/schedule-add.mjs');
 const {confirmAppNativeSchedule}=require('../d1-staging/app-native/schedule-confirm.mjs');
 const args={db:adapter(s),verifiedLineSubject:sub,auditHmacKey:key,now:new Date('2026-12-12T00:00:00Z')};
 assert.equal((await addAppNativeSchedule({...args,body:{operationId:'OP-FIXTURE-SCHEDULE-ADD',practiceId:'PR-FIXTURE-0001',date:'2026-12-19',place:'架空',startTime:'09:00',endTime:'13:00',hours:4,remark:''}})).ok,true);
 assert.equal((await confirmAppNativeSchedule({...args,body:{operationId:'OP-FIXTURE-SCHEDULE-CONFIRM',practiceId:'PR-FIXTURE-0001',expectedVersion:1}})).ok,true);
 return s;
}
const data=s=>JSON.stringify(plan.before.filter(o=>o.type==='table').map(o=>[o.name,s.prepare('SELECT * FROM '+ident(o.name)+' ORDER BY rowid').all()]));
const row=(s,id='P-PR-FIXTURE-0001')=>({...s.prepare('SELECT * FROM ledger_rows WHERE row_id=?').get(id)});
const adapter=s=>({prepare(sql){const bind=(...v)=>({first:async()=>s.prepare(sql).get(...v)||null,all:async()=>({success:true,results:s.prepare(sql).all(...v)}),exec:()=>/^SELECT /i.test(sql)?{success:true,results:s.prepare(sql).all(...v)}:{success:true,meta:{changes:Number(s.prepare(sql).run(...v).changes)}}});return {...bind(),bind};},async batch(stmts){s.exec('BEGIN IMMEDIATE');try{const result=stmts.map(x=>x.exec());s.exec('COMMIT');return result}catch(e){s.exec('ROLLBACK');throw e}}});
(async()=>{
 assert.equal(plan.remoteAuthorized,false);assert.equal(plan.deploymentAllowed,false);
 assert.equal(plan.before.length,166);assert.equal(plan.objects.length,178);assert.equal(plan.batch.length,18);
 assert.equal(verifyInitialFriendshipSchema(envelope(plan.before)).remoteAuthorized,false);
 assert.throws(()=>verifyProductionReceiptSchema(envelope(plan.before)));
 assert.throws(()=>verifyInitialFriendshipSchema(envelope(plan.objects)));
 assert.equal(verifyProductionReceiptSchema(envelope(plan.objects)).catalogDigest,plan.afterDigest);
 // Fixed atomic REST acknowledgement is distinct from independent readback.
 const goodAck=()=>({success:true,errors:[],result:plan.batch.map((_,i)=>({success:true,results:i===0||i===17?[{authorized:1}]:[],meta:{rows_read:1,rows_written:i===0||i===17?0:2}}))});
 const limits={rowsReadLimit:18,rowsWrittenLimit:32};
 assert.deepEqual(verifyProductionReceiptSchemaBatch(goodAck(),limits),{rowsRead:18,rowsWritten:32,ddlAcknowledged:true,final:false,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false});
 for(const mutate of [x=>x.result.pop(),x=>x.result[0].results[0].authorized=0,x=>x.result[17].results[0].extra=1,x=>x.result[0].meta.rows_written=1,x=>x.result[1].success=false,x=>x.result[1].results.push({bad:1}),x=>x.result[1].meta.rows_read=NaN,x=>x.result[1].meta.rows_written=-1,x=>x.result[1].meta.rows_written=33,x=>x.errors.push({code:1}),x=>x.result[1].meta.rows_read=18]){
  const b=goodAck();mutate(b);assert.throws(()=>verifyProductionReceiptSchemaBatch(b,limits),/PRODUCTION_RECEIPT_SCHEMA_NO_GO_DDL_/);
 }
 assert.throws(()=>verifyProductionReceiptSchemaBatch(goodAck()),/DDL_BUDGET/);
 assert.throws(()=>verifyProductionReceiptSchemaBatch(goodAck(),{rowsReadLimit:50000,rowsWrittenLimit:2000}),/DDL_BUDGET/);
 const s=await fixture();try{
  assert.deepEqual(catalog(s),plan.before);const original=data(s);
  let probes=0,creates=0;const files=new Map(),db=adapter(s);
  const store={async probeV2(){probes++;return {ready:true,protocol:2}},async createV2(f){const fileId='FAKE-RECEIPT-'+String(++creates).padStart(12,'0');const verifiedFile={...f,fileId,folderVerified:true};files.set(fileId,verifiedFile);return {fileId,verifiedFile}},async read({marker,fileId}){const f=files.get(fileId);assert.equal(f.marker,marker);return f}};
  const args={db,verifiedLineSubject:sub,auditHmacKey:key,store,receiptOptionalEnabled:true,clock:Date.now};
  const body={rowId:'P-PR-FIXTURE-0001',expectedVersion:1,operationId:'OP-PROD-RECEIPT-0001',fileName:'fixture.pdf',mimeType:'application/pdf',base64:Buffer.from('%PDF-1.4\nfictional').toString('base64')};
  // Reproduce the user's future-practice/zero-expense failure against the
  // exact old production catalog: even a healthy GAS is never called.
  await assert.rejects(()=>stageOptionalReceipt({...args,body}),e=>e.code==='unavailable');assert.equal(probes,0);assert.equal(creates,0);assert.equal(data(s),original);
  const broken=plan.batch.slice();broken.splice(4,0,{sql:"SELECT json_extract('broken','$.x')",params:[]});
  assert.throws(()=>execute(s,broken));assert.deepEqual(catalog(s),plan.before);assert.equal(data(s),original);
  // Pending legacy claim blocks migration before any trigger changes.
  s.exec('SAVEPOINT pending');
  s.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES('OP-LEGACY-PENDING-01','receipt.claim','M-SYN','2026-12-12T00:00:00Z','P-PR-FIXTURE-0001',?)").run(JSON.stringify({terminalId:'RA-pending',requestHash:'pending'}));
  assert.throws(()=>s.prepare(plan.batch[0].sql).get(...plan.batch[0].params));
  s.exec('ROLLBACK TO pending; RELEASE pending');assert.equal(data(s),original);
  s.exec('CREATE TABLE unexpected_fixture(x TEXT)');assert.throws(()=>execute(s,plan.batch));s.exec('DROP TABLE unexpected_fixture');assert.deepEqual(catalog(s),plan.before);
  execute(s,plan.batch);assert.deepEqual(catalog(s),plan.objects);assert.equal(data(s),original);
  assert.throws(()=>execute(s,plan.batch));assert.deepEqual(catalog(s),plan.objects);assert.equal(data(s),original);
  const inv=prefix=>s.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE ?").all(prefix);
  assert.equal(receiptCloseSchemaMatches(inv('tr_native_receipt_%')),true);
  assert.equal(financeRecoverySchemaMatches(inv('tr_native_finance_close_%')),true);
  assert.equal(optionalOverlayState(true,inv('tr_native_optional_receipt_%')).installed,true);
  await assert.rejects(()=>stageOptionalReceipt({...args,body,verifiedLineSubject:other}));assert.equal(creates,0);
  const old=row(s),ready=(await stageOptionalReceipt({...args,body})).data;
  assert.equal(ready.status,'ready');assert.equal(creates,1);assert.deepEqual(row(s),old);
  const attach={operationId:body.operationId,rowId:body.rowId,ticket:ready.ticket};
  await assert.rejects(()=>attachOptionalReceipt({...args,body:attach,verifiedLineSubject:other}));
  const done=(await attachOptionalReceipt({...args,body:attach})).data;
  assert.equal(done.status,'attached');assert.equal(creates,1);
  const after=row(s);assert.equal(after.version,old.version+1);assert.ok(after.receipt_file_id);
  assert.deepEqual({...after,version:old.version,receipt_file_id:old.receipt_file_id},old);
  const viewed=await readReceipt({...args,body:{rowId:body.rowId}});assert.equal(viewed.data.base64,body.base64);assert.equal(viewed.data.mimeType,body.mimeType);
  await assert.rejects(()=>readReceipt({...args,body:{rowId:body.rowId},verifiedLineSubject:other}));
  await assert.rejects(()=>attachOptionalReceipt({...args,body:attach}));assert.equal(creates,1);
  const journal={path:'ledger/change',operationId:'OP-FINANCE-VERIFY-01',rowId:'R-SYN-00000002',action:'edit'};
  const recovery=await inspectFinanceRecovery({db,verifiedLineSubject:sub,body:{journal},auditHmacKey:key,now:new Date(),financeRecoveryEnabled:true});
  assert.equal(recovery.data.status,'no_matching_record');
  assert.throws(()=>s.exec("DELETE FROM operation_audit WHERE operation='receipt.optional.stage'"),/OPTIONAL_RECEIPT_IMMUTABLE/);
  assert.deepEqual(s.prepare('PRAGMA foreign_key_check').all(),[]);assert.equal(s.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  // #731 additive tournament schema must preserve the fully restored receipt
  // state, including the real optional-receipt/finance/audit fixture above.
  const {productionEntrySchemaPlan,verifyProductionEntrySchema,verifyProductionEntrySchemaBatch}=require('../scripts/app-native-production-entry-schema.cjs');
  const {inspectEntryDeployment}=require('../scripts/tournament-entry-deployment-witness.cjs');
  const entry=productionEntrySchemaPlan();
  assert.equal(entry.remoteAuthorized,false);assert.equal(entry.deploymentAllowed,false);assert.equal(entry.retryAllowed,false);
  assert.deepEqual(entry.before,plan.objects);
  assert.equal(entry.added.length,75);assert.equal(entry.objects.length,253);assert.equal(entry.batch.length,78);
  {
   const ack=()=>({success:true,errors:[],result:entry.batch.map((_,i)=>({success:true,results:i===0||i===77?[{authorized:1}]:[],meta:{rows_read:1,rows_written:i===0||i===77?0:1}}))}),limits={rowsReadLimit:78,rowsWrittenLimit:76};
   assert.deepEqual(verifyProductionEntrySchemaBatch(ack(),limits),{rowsRead:78,rowsWritten:76,ddlAcknowledged:true,final:false,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false});
   for(const mutate of [b=>b.success=false,b=>b.errors=[{code:1}],b=>b.result.pop(),b=>b.result[0].results=[{authorized:0}],b=>b.result[77].results=[],b=>b.result[1].results=[{}],b=>b.result[2].success=false,b=>delete b.result[3].meta.rows_read,b=>b.result[4].meta.rows_written=-1,b=>b.result[0].meta.rows_written=1,b=>b.result[5].meta.rows_read=100,b=>b.result[5].meta.rows_written=100]){
    const b=ack();mutate(b);assert.throws(()=>verifyProductionEntrySchemaBatch(b,limits),/PRODUCTION_ENTRY_SCHEMA_NO_GO_DDL_/);
   }
   assert.throws(()=>verifyProductionEntrySchemaBatch(ack()),/DDL_BUDGET/);
   assert.throws(()=>verifyProductionEntrySchemaBatch(ack(),{rowsReadLimit:50000,rowsWrittenLimit:2000}),/DDL_BUDGET/);
  }

  assert.equal(entry.objects.filter(o=>o.type==='table').length,87);
  assert.ok(entry.batch.every(x=>!/^\s*(DROP|ALTER)\b/i.test(x.sql)));
  assert.equal(entry.batch.filter(x=>/^INSERT INTO/i.test(x.sql)).length,1);
  s.prepare("INSERT INTO app_entry_friendship(member_id,subject_hash,observed_ms,following,source) VALUES('M-SYN',?,1,1,'follow')").run(key);
  const oldData=()=>JSON.stringify(entry.before.filter(o=>o.type==='table').map(o=>[o.name,s.prepare('SELECT * FROM '+ident(o.name)+' ORDER BY rowid').all()]));
  const beforeEntry=oldData();
  const actual=()=>s.prepare(entry.query.sql).all();
  assert.throws(()=>verifyProductionEntrySchema(envelope(actual())));
  // Roll back deliberately interrupted additive DDL and reject drift or
  // partially installed entry schema before any new schema is committed.
  const interrupted=[...entry.batch.slice(0,12),{sql:"SELECT json_extract('broken','$.x')",params:[]}];
  assert.throws(()=>execute(s,interrupted));
  assert.deepEqual(catalog(s),entry.before);assert.equal(oldData(),beforeEntry);
  s.exec('CREATE TABLE app_entry_partial_fixture(x TEXT)');
  assert.throws(()=>execute(s,entry.batch));
  s.exec('DROP TABLE app_entry_partial_fixture');
  assert.deepEqual(catalog(s),entry.before);assert.equal(oldData(),beforeEntry);
  execute(s,entry.batch);
  assert.deepEqual(catalog(s),entry.objects);assert.equal(oldData(),beforeEntry);
  assert.equal(verifyProductionEntrySchema(envelope(actual())).catalogDigest,entry.afterDigest);
  assert.equal(inspectEntryDeployment(sql=>s.prepare(sql).all(),{expect:'ready',version:'current'}),'ready');
  assert.equal(s.prepare('SELECT COUNT(*) AS n FROM app_entry_friendship').get().n,1);
  assert.deepEqual({...s.prepare('SELECT * FROM app_entry_menu_sync').get()},{singleton_key:'entry',generation:1,desired:0,lease_id:null,lease_until_ms:0,blocked_until_ms:0});
  assert.throws(()=>execute(s,entry.batch));
  assert.deepEqual(catalog(s),entry.objects);assert.equal(oldData(),beforeEntry);
  assert.deepEqual(s.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.equal(s.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
  console.log('PRODUCTION_ENTRY_SCHEMA_OFFLINE_EVIDENCE '+JSON.stringify({planDigest:entry.digest,beforeDigest:entry.beforeDigest,afterDigest:entry.afterDigest,tablesBefore:61,tablesAfter:87,objectsBefore:178,objectsAfter:253,statements:78,remoteAuthorized:false,deploymentAllowed:false}));
  // Publish the immutable plan fingerprints only after the actual regression
  // succeeds. These are required to prepare a fixed, separately approved
  // single-use scope; they are neither authorization nor remote evidence.
  const {createHash}=require('node:crypto');
  const fingerprint=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
  const canonical=xs=>xs.map(x=>[x.type,x.name,x.tbl_name,x.sql]);
  assert.equal(plan.digest,fingerprint(plan.batch));
  assert.equal(plan.beforeDigest,fingerprint(canonical(plan.before)));
  assert.equal(plan.afterDigest,fingerprint(canonical(plan.objects)));
  assert.notEqual(plan.beforeDigest,plan.afterDigest);
  assert.equal(plan.remoteAuthorized,false);assert.equal(plan.deploymentAllowed,false);
  assert.equal(plan.before.filter(x=>x.type==='table').length,61);
  assert.equal(plan.objects.filter(x=>x.type==='table').length,61);
  assert.equal(plan.batch.length,18);
  console.log('PRODUCTION_RECEIPT_SCHEMA_OFFLINE_EVIDENCE '+JSON.stringify({planDigest:plan.digest,beforeDigest:plan.beforeDigest,afterDigest:plan.afterDigest,tablesBefore:61,tablesAfter:61,objectsBefore:plan.before.length,objectsAfter:plan.objects.length,statements:plan.batch.length,remoteAuthorized:false,deploymentAllowed:false}));
  console.log('Production receipt schema #1094: exact 166->178, atomic 16 DDL, all-table data preserved, rollback/replay/pending/drift, actual optional stage/attach + finance recovery PASS');
 }finally{s.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
