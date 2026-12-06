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
module.exports={prepareMigration,acknowledge,reconciliationQuery,reconcile,postSql,closureArtifact,verifyClosureVersion,inventorySql};
