'use strict';
// Offline migration request/verification contract. No live transport here.
// A closed deployment alone is NOT proof of old in-flight requests drained.
// Do not enable the existing stage runner until that gate is satisfied.
const crypto=require('node:crypto');
const {stageMigrationPlan,inventoryDigest,inventorySql}=require('./shared-role-stage-package.cjs');
const {readySql}=require('./shared-role-stage-inspect.cjs');
const stop=code=>{throw Error('SHARED_TRANSITION_NO_GO_'+code)};
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const count=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000;
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
const guard=(condition,...params)=>({sql:"SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('SHARED_TRANSITION_GUARD','$.x') END AS authorized",params:params.map(String)});
// Only aggregate evidence, no member identifiers or credentials returned.
const postSql="SELECT EXISTS(SELECT 1 FROM zs_app_business_stage_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124' AND auth_only=1) AS stage, EXISTS(SELECT 1 FROM app_setup_state z JOIN members m ON m.member_id=z.bootstrap_admin_member_id WHERE z.singleton_key='app' AND z.state='ready' AND z.generation=2 AND m.active=1 AND m.is_admin=1) AS ready, (SELECT COUNT(*) FROM app_developer_accounts) AS legacy, (SELECT COUNT(*) FROM app_shared_role_state) AS projected, (SELECT COUNT(*) FROM app_shared_role_legacy_retirement) AS markers, COALESCE((SELECT account_count FROM app_shared_role_legacy_retirement WHERE singleton_key='legacy-retirement'),0) AS marker_count, (SELECT COUNT(*) FROM app_shared_role_config) AS configured, (SELECT COUNT(*) FROM app_shared_role_demotion_witness)+(SELECT COUNT(*) FROM app_shared_role_legacy_witness) AS witnesses, (SELECT COUNT(*) FROM app_developer_accounts d LEFT JOIN app_shared_role_state r USING(member_id) LEFT JOIN app_developer_pin_state p USING(member_id) LEFT JOIN app_smash_formal_developer_admin f USING(member_id) WHERE r.member_id IS NULL OR r.role_version<>d.role_version+1 OR r.elevated<>d.elevated OR r.duty_override IS NOT CASE WHEN d.elevated=1 THEN NULL ELSE p.duty_override END OR r.formal_admin<>CASE WHEN f.member_id IS NOT NULL THEN 1 ELSE 0 END) AS mismatches";
const preKeys='legacy,locked,pending,ready,stage';
const postKeys='configured,legacy,marker_count,markers,mismatches,projected,ready,stage,witnesses';
const exact=(o,keys)=>plain(o)&&Object.keys(o).sort().join(',')===keys;
function preValid(v,n){return exact(v,preKeys)&&v.stage===1&&v.ready===1&&v.legacy===n&&v.pending===0&&v.locked===0}
function postValid(v,n){return exact(v,postKeys)&&v.stage===1&&v.ready===1&&v.legacy===n&&v.projected===n&&v.markers===(n?1:0)&&v.marker_count===n&&v.configured===0&&v.witnesses===0&&v.mismatches===0}
async function prepareMigration(root,inventory,observation){
 const p=await stageMigrationPlan(root,inventory);
 if(!count(observation?.legacyAccounts)||observation.legacyPending!==false||observation.legacyLocked!==false||observation.schemaDigest!==p.beforeDigest||observation.plannedSchemaDigest!==p.afterDigest||observation.planDigest!==p.digest||observation.entry!==p.entry)stop('OBSERVATION');
 const n=observation.legacyAccounts;
 // Recheck current count and locks in the SAME transaction as DDL. Explicit
 // CAST is required with REST's documented string-parameter representation.
 const pre=guard('EXISTS(SELECT 1 FROM ('+readySql+') WHERE stage=1 AND ready=1 AND legacy=CAST(? AS INTEGER) AND pending=0 AND locked=0)',n);
 const post=guard('EXISTS(SELECT 1 FROM ('+postSql+') WHERE stage=1 AND ready=1 AND legacy=CAST(? AS INTEGER) AND projected=CAST(? AS INTEGER) AND markers=CAST(? AS INTEGER) AND marker_count=CAST(? AS INTEGER) AND configured=0 AND witnesses=0 AND mismatches=0)',n,n,n?1:0,n);
 const batch=[pre,...p.batch.map(x=>({sql:x.sql,params:x.params.map(String)})),post];
 const body=JSON.stringify({batch});
 if(batch.length>1000||Buffer.byteLength(body)>900000)stop('BATCH_LIMIT');
 const expected=Object.freeze({beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,planDigest:p.digest,bodyDigest:sha(body),legacyAccounts:n,statements:batch.length});
 return {body,expected,deploymentAllowed:false};
}
// The original body digest and expected state must be retained BEFORE any
// future actual execution. A timeout or partial ACK is never a retry permit.
function acknowledge(response,expected){
 if(!plain(expected)||!hex(expected.bodyDigest)||!Number.isSafeInteger(expected.statements)||expected.statements<1)return {state:'unknown',retryAllowed:false};
 const results=response?.result;
 if(response?.success!==true||!Array.isArray(results)||results.length!==expected.statements||results.some(x=>x?.success!==true||!Array.isArray(x.results)))return {state:'unknown',retryAllowed:false};
 const last=results.at(-1).results;
 if(last.length!==1||last[0]?.authorized!==1)return {state:'unknown',retryAllowed:false};
 let rowsRead=0,rowsWritten=0;
 for(const x of results){const r=x.meta?.rows_read,w=x.meta?.rows_written;if(!Number.isSafeInteger(r)||r<0||!Number.isSafeInteger(w)||w<0||!Number.isSafeInteger(rowsRead+r)||!Number.isSafeInteger(rowsWritten+w))return {state:'ack_metadata_unknown',retryAllowed:false};rowsRead+=r;rowsWritten+=w}
 return {state:'acknowledged',rowsRead,rowsWritten,retryAllowed:false};
}
// A read-only reconciliation has TWO fixed shapes depending on inventory.
// Schema alone or preimage after a lost ACK is insufficient to authorize
// another mutation. No retries, no rollback to an old Worker, no activation.
function reconciliationQuery(inventory,expected){
 if(!plain(expected)||!hex(expected.beforeDigest)||!hex(expected.afterDigest)||!count(expected.legacyAccounts))stop('EXPECTED');
 const digest=inventoryDigest(inventory);
 if(digest===expected.beforeDigest)return {kind:'preimage',sql:readySql};
 if(digest===expected.afterDigest)return {kind:'postimage',sql:postSql};
 return {kind:'unknown',sql:null};
}
function reconcile(inventory,summary,expected){
 const q=reconciliationQuery(inventory,expected),v=Array.isArray(summary)&&summary.length===1?summary[0]:null,n=expected.legacyAccounts;
 const state=q.kind==='postimage'&&postValid(v,n)?'migration_present':q.kind==='preimage'&&preValid(v,n)?'preimage_present':'unknown';
 return {state,retryAllowed:false,oldWorkerRestoreAllowed:false,activationAllowed:false};
}
// The maintenance artifact has NO imports, bindings, assets, routes or
// writes. A version readback can prove its bytes, but not traffic drainage.
const closedSource="export default {fetch(){return new Response(null,{status:503,headers:{'cache-control':'no-store','retry-after':'120','x-content-type-options':'nosniff'}})},scheduled(){}};\n";
const closureArtifact=()=>({source:closedSource,digest:sha(closedSource),main:'worker.mjs',deploymentAllowed:false,drainProven:false});
// Verify an immutable version from the exact-version GET response with
// include=modules. This is byte/config verification, never a drain permit.
// Missing fields or unexpected resources stop rather than imply emptiness.
function verifyClosureVersion(version,detail){
 if(typeof version!=='string'||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(version)||detail?.id!==version)stop('CLOSURE_VERSION');
 const art=closureArtifact(),m=detail.modules;
 if(detail.main_module!==art.main||!Array.isArray(m)||m.length!==1||m[0]?.name!==art.main||m[0]?.content_type!=='application/javascript+module'||m[0]?.content_base64!==Buffer.from(art.source).toString('base64'))stop('CLOSURE_BYTES');
 if(!Array.isArray(detail.bindings)||detail.bindings.length!==0||detail.assets!=null||detail.migrations!=null||detail.migration_tag!=null||!plain(detail.exports)||Object.keys(detail.exports).length!==0)stop('CLOSURE_RESOURCES');
 return Object.freeze({version,sourceDigest:art.digest,artifactMatched:true,drainProven:false,deploymentAllowed:false});
}
// #517 7481464564: validation-only planned maintenance. Reuse existing
// receipt terminal semantics; pending/unknown sends must not be treated as done.
// This is a partial D1 witness, NOT evidence of external effects being drained.
const {legacyPendingFreeSql,trashPendingFreeSql}=require('./optional-receipt-deployment.cjs');
const {activeVersion}=require('./tournament-entry-stage-upgrade.cjs');
// The business sender records skipped claims directly; a processing claim
// requires the corresponding terminal result for the same operation and kind.
const businessFreeSql="NOT EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='notification.business.claim' AND (c.operation_id IS NOT 'NCLAIM-'||c.target_id OR c.target_id IS NULL OR c.actor_member_id IS NOT NULL OR COALESCE(json_extract(c.result_json,'$.entry.kind'),'') NOT IN ('application','visitor','decision') OR NOT ((json_extract(c.result_json,'$.entry.status') IS 'skipped' AND NOT EXISTS(SELECT 1 FROM operation_audit r WHERE r.operation_id='NRESULT-'||c.target_id)) OR (json_extract(c.result_json,'$.entry.status') IS 'processing' AND EXISTS(SELECT 1 FROM operation_audit r WHERE r.operation_id='NRESULT-'||c.target_id AND r.operation='notification.business.result' AND r.target_id=c.target_id AND r.actor_member_id IS NULL AND json_extract(r.result_json,'$.entry.kind')=json_extract(c.result_json,'$.entry.kind') AND json_extract(r.result_json,'$.entry.status') IN ('accepted','failed')))))) AND NOT EXISTS(SELECT 1 FROM operation_audit r WHERE r.operation='notification.business.result' AND NOT EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation_id='NCLAIM-'||r.target_id AND c.operation='notification.business.claim' AND c.target_id=r.target_id AND r.operation_id='NRESULT-'||c.target_id))";
const maintenanceSql=entry=>{
 if(typeof entry!=='boolean')stop('MAINTENANCE_SCHEMA');
 return "SELECT ("+legacyPendingFreeSql+") AS receipt_free, ("+trashPendingFreeSql+") AS trash_free, "+
 "NOT EXISTS(SELECT 1 FROM app_notification_runs r WHERE r.state<>'done' OR EXISTS(SELECT 1 FROM json_each(r.entries_json) e WHERE COALESCE(json_extract(e.value,'$.status'),'') NOT IN ('accepted','failed','skipped'))) AND "+businessFreeSql+" AS notification_free, "+
 (entry?"NOT EXISTS(SELECT 1 FROM app_entry_notice_delivery WHERE status IN ('processing','unknown')) AND NOT EXISTS(SELECT 1 FROM app_entry_schedule_notice_delivery WHERE status IN ('processing','unknown')) AND NOT EXISTS(SELECT 1 FROM app_entry_menu_sync WHERE lease_until_ms>CAST(strftime('%s','now') AS INTEGER)*1000)":"1")+" AS entry_free, "+
 "(SELECT COUNT(*) FROM operation_audit) AS audit_count, (SELECT COUNT(*) FROM ledger_rows) AS ledger_count, (SELECT COUNT(*) FROM members) AS member_count, "+
 "(SELECT COUNT(*) FROM members WHERE active=1 AND is_admin=1) AS admin_count";
};
const maintenanceKeys='admin_count,audit_count,entry_free,ledger_count,member_count,notification_free,receipt_free,trash_free';
function validMaintenanceRows(rows){
 if(!Array.isArray(rows)||rows.length!==1||!exact(rows[0],maintenanceKeys))stop('MAINTENANCE_STATE');
 const v=rows[0];
 if(['receipt_free','trash_free','notification_free','entry_free'].some(k=>v[k]!==1)||['audit_count','ledger_count','member_count','admin_count'].some(k=>!Number.isSafeInteger(v[k])||v[k]<0)||v.admin_count<1||v.admin_count>v.member_count)stop('MAINTENANCE_STATE');
 return v;
}
const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
// Caller must obtain these values from the exact target, not a user-supplied
// form, a fixture, or a timer. The contract has no network or permission grant.
// A fresh observation must cover the FULL 30-minute window after the last
// verified closure, including the old version. New or unknown activity stops.
function assessMaintenance(e,now=Date.now()){
 if(!plain(e)||e.approval!==7481464564||e.environment!=='validation'||!uuid(e.originalVersion)||!uuid(e.closedVersion)||e.originalVersion===e.closedVersion||!iso(e.stoppedAt)||!iso(e.observedAt)||!Number.isSafeInteger(now))stop('MAINTENANCE_SCOPE');
 const start=Date.parse(e.stoppedAt),end=Date.parse(e.observedAt);
 if(end-start<1800000||end>now||now-end>300000)stop('MAINTENANCE_WINDOW');
 const closure=verifyClosureVersion(e.closedVersion,e.versionDetail);
 const active=activeVersion(e.deployments);
 if(active.version!==closure.version)stop('MAINTENANCE_ACTIVE');
 if(!exact(e.ingress,'cron,other,preview,webhook,workersDev')||Object.values(e.ingress).some(v=>v!==false))stop('MAINTENANCE_INGRESS');
 const a=e.activity;
 if(!plain(a)||a.state!=='MEASURED_COMPLETE'||a.version!==e.originalVersion||a.start!==e.stoppedAt||a.end!==e.observedAt||a.requests!==0||a.scheduled!==0||a.pending!==0)stop('MAINTENANCE_ACTIVITY');
 // D1 aggregates cannot prove that already-issued LINE/GAS requests finished.
 // All these existing operation/provider observations remain mandatory.
 if(!exact(e.unresolved,'external,line,other,receipt,reservation')||Object.values(e.unresolved).some(v=>v!==0)||e.recoveryVerified!==true||e.dataScopeVerified!==true||e.exclusionVerified!==true)stop('MAINTENANCE_UNRESOLVED');
 const before=validMaintenanceRows(e.before),after=validMaintenanceRows(e.after);
 if(!Object.keys(before).every(k=>before[k]===after[k]))stop('MAINTENANCE_CHANGED');
 return {state:'conditional_candidate',approval:e.approval,closedVersion:e.closedVersion,observedAt:e.observedAt,counts:{...after},absoluteDrainProven:false,deploymentAllowed:false};
}
// The database witness is rechecked in the SAME batch as the existing legacy
// freeze and migration. Even a valid offline rehearsal never grants execution.
async function prepareMaintenanceMigration(root,inventory,observation,evidence,now=Date.now()){
 const assessed=assessMaintenance(evidence,now);
 const plan=await prepareMigration(root,inventory,observation);
 const v=assessed.counts,keys=Object.keys(v).sort();
 const sameState=guard('EXISTS(SELECT 1 FROM ('+maintenanceSql(observation.entry)+') WHERE '+keys.map(k=>k+'=CAST(? AS INTEGER)').join(' AND ')+')',...keys.map(k=>v[k]));
 const batch=[sameState,...JSON.parse(plan.body).batch,sameState];
 const body=JSON.stringify({batch});
 if(batch.length>1000||Buffer.byteLength(body)>900000)stop('BATCH_LIMIT');
 return {body,expected:Object.freeze({...plan.expected,statements:batch.length,bodyDigest:sha(body)}),maintenance:assessed,deploymentAllowed:false};
}
module.exports={maintenanceSql,assessMaintenance,prepareMaintenanceMigration,prepareMigration,acknowledge,reconciliationQuery,reconcile,postSql,closureArtifact,verifyClosureVersion,inventorySql};
