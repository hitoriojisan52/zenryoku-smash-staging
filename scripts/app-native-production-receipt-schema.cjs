'use strict';
// #1094 offline-only plan. This module has no external clients, credentials,
// dispatch or CLI. It grants no authority to modify a real database.
// Preserve the historical initial-release catalog and its evidence.
const {DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto');
const {initialFriendshipSchemaPlan,verifyExactCatalog}=require('./app-native-production-last-access-schema.cjs');
const {schemaSql}=require('./app-native-production-schema.cjs');
const {receiptSchemaState,recoveryActivationPlan,closeActivationPlan}=require('./receipt-management-deployment.cjs');
const {financeRecoveryDefinitions,financeRecoverySchemaMatches}=require('../d1-staging/app-native/finance-recovery.mjs');
const {optionalReceiptDefinitions}=require('../d1-staging/app-native/receipt.mjs');
const {receiptCloseSchemaMatches}=require('../d1-staging/app-native/receipt-recovery-policy.mjs');
const {legacyPendingFreeSql,trashPendingFreeSql,optionalOverlayState}=require('./optional-receipt-deployment.cjs');
const fail=c=>{throw Error('PRODUCTION_RECEIPT_SCHEMA_NO_GO_'+c)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const q=(sql,...params)=>({sql,params});
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const snapshot=db=>db.prepare(schemaSql).all().map(x=>({...x}));
const inv=(db,namespace)=>db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE ? ORDER BY name").all(namespace).map(x=>({...x}));
const catalog=objects=>objects.map(x=>[x.type,x.name,x.tbl_name,x.sql]);
const pendingNames=['tr_native_receipt_pending_delete','tr_native_receipt_pending_update'];
let cache;
function productionReceiptSchemaPlan(){
 if(cache)return cache;
 const old=initialFriendshipSchemaPlan(),before=old.objects;
 if(before.length!==166||before.filter(x=>x.type==='table').length!==61)fail('BASELINE');
 const db=new DatabaseSync(':memory:');
 let after;
 try{
  // Local compilation only: derive definitions from the previously tested
  // 10->13->16 stage transitions, not an independent copy of trigger SQL.
  for(const type of ['table','index','trigger'])for(const o of before.filter(x=>x.type===type))db.exec(o.sql);
  if(!same(snapshot(db),before))fail('LOCAL_BASELINE');
  const initial=inv(db,'tr_native_receipt_%'),state=receiptSchemaState(initial);
  if(initial.length!==10||!state.installed||state.recoveryInstalled||state.closeInstalled||inv(db,'tr_native_optional_receipt_%').length||inv(db,'tr_native_finance_close_%').length)fail('BASELINE_GUARDS');
  // These are explicitly fictional capability values for local SQL compilation.
  // A separately authorized runner must prove actual signed probes.
  for(const x of recoveryActivationPlan(initial,{ready:true,protocol:2}))db.prepare(x.sql).all(...x.params);
  const recovered=inv(db,'tr_native_receipt_%');
  if(recovered.length!==13||!receiptSchemaState(recovered).recoveryInstalled)fail('RECOVERY');
  for(const x of closeActivationPlan(recovered,{ready:true,protocol:1,permanentFence:true}))db.prepare(x.sql).all(...x.params);
  const closed=inv(db,'tr_native_receipt_%');
  if(!receiptCloseSchemaMatches(closed))fail('CLOSE');
  for(const t of financeRecoveryDefinitions)db.exec(t.sql);
  for(const t of optionalReceiptDefinitions)db.exec(t.sql);
  if(!financeRecoverySchemaMatches(inv(db,'tr_native_finance_close_%'))||!optionalOverlayState(true,inv(db,'tr_native_optional_receipt_%')).installed)fail('OVERLAYS');
  after=snapshot(db);
 }finally{db.close()}
 const oldBy=new Map(before.map(x=>[x.name,x])),nextBy=new Map(after.map(x=>[x.name,x]));
 const changed=before.filter(x=>!same(x,nextBy.get(x.name)));
 const added=after.filter(x=>!oldBy.has(x.name));
 if(after.length!==178||after.filter(x=>x.type==='table').length!==61||
    !same(changed.map(x=>x.name).sort(),pendingNames)||changed.some(x=>x.type!=='trigger'||nextBy.get(x.name)?.type!=='trigger')||
    added.length!==12||added.some(x=>x.type!=='trigger'))fail('DELTA');
 // Collapse the intermediate trigger replacements to the final exact
 // definitions in a single atomic batch; no unprotected committed state.
 const create=[...changed.map(x=>nextBy.get(x.name)),...added];
 const ddl=[...pendingNames.map(name=>q('DROP TRIGGER '+name)),...create.map(x=>q(x.sql))];
 // Retain the existing raw 512-object scan bound and exact catalog policy.
 // Unknown or partial state and pending legacy/trash operations stop BEFORE DDL.
 const raw=old.query.sql;
 if(raw!=='SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY rowid LIMIT 512')fail('SCAN_SCOPE');
 const visible="SELECT type,name,tbl_name,sql FROM ("+raw+") WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
 const pristine="NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation IN ('receipt.abort','receipt.close','receipt.optional.stage','receipt.optional.ready','finance.close') OR (operation='receipt.claim' AND json_type(result_json,'$.protocol') IS NOT NULL))";
 const guard=objects=>q("SELECT CASE WHEN (SELECT COUNT(*) FROM ("+raw+"))<512 AND (SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM ("+visible+"))=? AND "+pristine+" AND "+legacyPendingFreeSql+" AND "+trashPendingFreeSql+" THEN 1 ELSE json_extract('PRODUCTION_RECEIPT_SCHEMA_GUARD','$.x') END AS authorized",JSON.stringify(catalog(objects)));
 const batch=[guard(before),...ddl,guard(after)];
 if(ddl.length!==16||batch.length!==18||batch.some(x=>Buffer.byteLength(x.sql)>100000||x.params.length>100)||Buffer.byteLength(JSON.stringify({batch}))>500000)fail('BATCH_SCOPE');
 const freezeRows=xs=>Object.freeze(xs.map(x=>Object.freeze({...x,...(x.params?{params:Object.freeze([...x.params])}:{})})));
 cache=Object.freeze({before:freezeRows(before),objects:freezeRows(after),query:Object.freeze({...old.query,params:Object.freeze([])}),batch:freezeRows(batch),digest:digest(batch),beforeDigest:digest(catalog(before)),afterDigest:digest(catalog(after)),remoteAuthorized:false,deploymentAllowed:false});
 return cache;
}
function verifyProductionReceiptSchema(body){return verifyExactCatalog(body,productionReceiptSchemaPlan().objects)}
// Validate the result of the *single* fixed 18-statement batch. This is an
// ACK, not a readback or an authorization to execute or retry the batch.
function verifyProductionReceiptSchemaBatch(body,{rowsReadLimit,rowsWrittenLimit}={}){
 const budget=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<max;
 if(!budget(rowsReadLimit,50000)||!budget(rowsWrittenLimit,2000))fail('DDL_BUDGET');
 const expected=productionReceiptSchemaPlan().batch,rs=body?.result;
 if(expected.length!==18||body?.success!==true||!(body.errors==null||Array.isArray(body.errors)&&body.errors.length===0)||!Array.isArray(rs)||rs.length!==expected.length)fail('DDL_RESULT');
 let rowsRead=0,rowsWritten=0;
 for(const [i,r] of rs.entries()){
  const guard=i===0||i===expected.length-1;
  if(r?.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||!Number.isSafeInteger(r.meta?.rows_written)||r.meta.rows_written<0||guard&&r.meta.rows_written!==0)fail('DDL_METRICS');
  if(guard?!same(r.results,[{authorized:1}]):r.results.length!==0)fail('DDL_ACK');
  rowsRead+=r.meta.rows_read;rowsWritten+=r.meta.rows_written;
  if(rowsRead>rowsReadLimit||rowsWritten>rowsWrittenLimit)fail('DDL_BUDGET');
 }
 return Object.freeze({rowsRead,rowsWritten,ddlAcknowledged:true,final:false,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false});
}
module.exports={productionReceiptSchemaPlan,verifyProductionReceiptSchema,verifyProductionReceiptSchemaBatch};
