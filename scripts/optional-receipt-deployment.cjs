'use strict';
// Initial activation candidate. No CLI or workflow dispatch. The existing serialized stage runner must supply verified adapters.
const fail=()=>{throw Error('ZS_APP_STAGE_NO_GO_OPTIONAL_RECEIPT_SCHEMA');};
const {receiptCloseSchemaMatches,receiptRecoveryTerminalSql}=require('../d1-staging/app-native/receipt-recovery-policy.mjs');
const {optionalReceiptDefinitions}=require('../d1-staging/app-native/receipt.mjs');
const {receiptCloseFromSurface}=require('./receipt-management-deployment.cjs');
const flag='APP_NATIVE_RECEIPT_OPTIONAL_ENABLED';
const financeDeployment=require('./finance-recovery-deployment.cjs');
// The activation uses the existing special-stage measured 70% gate. No
// forecast is required; NO_DATA and other Analytics failures still stop.
function optionalActivationRequest(env,mode){
 const value=env.ZS_APP_STAGE_OPTIONAL_RECEIPT;if(!value)return false;
 const scope={...env};delete scope.ZS_APP_STAGE_OPTIONAL_RECEIPT;
 if(value!=='20261203-optional-receipt-approved'||env.GITHUB_EVENT_NAME!=='push'||env.ZS_RECEIPT_RECOVERY_DIAGNOSE||!require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(scope,mode))fail();
 return true;
}
async function requireOptionalQuota({account,token,fetcher=fetch,now=Date.now()},log=console.log){
 const q=await require('./d1-quota-preflight.cjs').checkQuota({account,token,fetcher,now});
 log('ZS_APP_STAGE_OPTIONAL_RECEIPT_QUOTA: '+JSON.stringify(q));
 if(!q.withinReserve)throw Error('ZS_APP_STAGE_OPTIONAL_RECEIPT_QUOTA_RESERVE');
 return true;
}
const {executeActivation}=require('./receipt-management-deployment.cjs');
function optionalFromSurface(surface){const b=surface?.settings?.bindings;if(!Array.isArray(b))fail();const f=b.filter(x=>x.name===flag);if(!f.length)return false;if(f.length!==1||f[0].type!=='plain_text'||f[0].text!=='true'||!receiptCloseFromSurface(surface))fail();return true;}
function optionalOverlayState(closeInstalled,rows){if(!Array.isArray(rows))fail();if(!rows.length)return {installed:false,extraNames:[]};if(closeInstalled!==true||rows.length!==optionalReceiptDefinitions.length||!optionalReceiptDefinitions.every(d=>rows.some(x=>x?.name===d.name&&x.sql===d.sql)))fail();return {installed:true,extraNames:optionalReceiptDefinitions.map(x=>x.name)};}
function requireOptionalReady(enabled,installed){if(typeof enabled!=='boolean'||typeof installed!=='boolean'||enabled!==installed)fail();}
const legacyPendingFreeSql="NOT EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='receipt.claim' AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE "+receiptRecoveryTerminalSql+"))";
const trashPendingFreeSql="NOT EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='receipt.trash.claim' AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE a.operation='receipt.trash.done' AND a.operation_id=json_extract(c.result_json,'$.terminalId') AND a.target_id=c.target_id AND json_extract(a.result_json,'$.claimId')=c.operation_id AND json_extract(a.result_json,'$.requestHash')=json_extract(c.result_json,'$.requestHash')))";

const optionalInventorySql="SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_optional_receipt_%'";
const receiptInventorySql="SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'";
async function optionalSchemaState(receipt,optional){
 if(!receiptCloseSchemaMatches(receipt))fail();
 return {installed:optionalOverlayState(true,optional).installed};
}
async function optionalActivationPlan({receipt,optional,finance,probeV2,probeClose,flagOn}={}){
 // New Worker first rejects legacy upload. Until DDL succeeds optional attachment skips.
 // Never release an in-flight legacy claim and never retry uncertain DDL.
 if(flagOn!==true||!financeDeployment.financeSchemaState(finance).installed||(await optionalSchemaState(receipt,optional)).installed||probeV2?.ready!==true||probeV2.protocol!==2||Object.keys(probeV2).length!==2||probeClose?.ready!==true||probeClose.protocol!==1||probeClose.permanentFence!==true||Object.keys(probeClose).length!==3)fail();
 const q=(sql,...params)=>({sql,params}),guard=(s,...params)=>q("SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('OPTIONAL_RECEIPT_SCHEMA_GUARD','$.ok') END AS authorized",...params);
 const n="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_optional_receipt_%')",old="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%')=16";
 const pristine="NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation IN ('receipt.optional.stage','receipt.optional.ready')) AND "+legacyPendingFreeSql+" AND "+trashPendingFreeSql;
 const exact=t=>guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name=? AND sql=?)",t.name,t.sql);
 const financeCount="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_finance_close_%')=3";
 return [guard(old+' AND '+financeCount+' AND '+n+'=0 AND '+pristine),...receipt.map(exact),...finance.map(exact),...optionalReceiptDefinitions.map(t=>q(t.sql)),guard(old+' AND '+financeCount+' AND '+n+'=3 AND '+pristine),...receipt.map(exact),...finance.map(exact),...optionalReceiptDefinitions.map(exact)];
}
// One activation attempt in the existing main-only, serialized stage runner.
// No generic CLI, no automatic retry/rollback, no runtime business closure.
// Verified rollout/target/quota adapters are supplied by that runner, not
// derived from an issue comment or a hard-coded success value.
async function runOptionalActivation({c,env,verifyRollout,assertMain,verifyQuota,observe,bookmark,enableFlag,verifyGate,probe,record,fetcher=fetch}={}){
 const repo='hitoriojisan52/zenryoku-smash-staging',workflow=repo+'/.github/workflows/app-native-business-stage.yml@refs/heads/main';
 if(env?.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_WORKFLOW_REF!==workflow||!/^\d{1,15}$/.test(env.GITHUB_RUN_ID||'')||! /^[0-9a-f]{40}$/.test(env.GITHUB_SHA||'')||env.ZS_APP_STAGE_MODE!=='update-schedule'||env.ZS_APP_STAGE_OPTIONAL_RECEIPT!=='20261203-optional-receipt-approved'||env.ZS_RECEIPT_RECOVERY_DIAGNOSE||c?.channel!=='2012771887'||c?.messaging?.channel!=='2012782629'||!/^https:\/\/zenryoku-smash-app-native-business-stage\.[a-z0-9-]+\.workers\.dev$/.test(c?.origin||'')||!/^[a-f0-9]{32}$/.test(c?.account||''))fail();
 const scope={...env};delete scope.ZS_APP_STAGE_OPTIONAL_RECEIPT;
 if(!require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(scope,'update-schedule'))fail();
 if([verifyRollout,assertMain,verifyQuota,observe,bookmark,enableFlag,verifyGate,probe,record,fetcher].some(x=>typeof x!=='function'))fail();
 const stop=phase=>{throw Error('ZS_APP_STAGE_OPTIONAL_RECEIPT_'+phase);};
 const sameInventory=(a,b)=>JSON.stringify(a.map(x=>[x.name,x.sql]).sort())===JSON.stringify(b.map(x=>[x.name,x.sql]).sort());
 const checked=async(expected,installed)=>{
  const v=await observe();
  if(!v||v.schema!=='ready'||v.targetVerified!==true||v.bindingsVerified!==true||!financeDeployment.financeRecoveryFromSurface(v.surface)||optionalFromSurface(v.surface)!==expected||!financeDeployment.financeSchemaState(v.finance).installed||!receiptCloseSchemaMatches(v.receipt)||optionalOverlayState(true,v.optional).installed!==installed||!Number.isSafeInteger(v.custody?.pending)||v.custody.pending!==0||v.custody.trashPending!==0||typeof v.snapshot!=='string'||!/^[a-f0-9]{64}$/.test(v.snapshot)||typeof v.version!=='string'||!/^[0-9a-f-]{36}$/.test(v.version))stop('PREFLIGHT_OR_STATE_CHANGED');
  return v;
 };
 const quota=async()=>{if(await verifyQuota()!==true)stop('QUOTA_OR_EXCLUSION_NOT_PROVEN');};
 if(await verifyRollout()!==env.GITHUB_SHA+':'+env.GITHUB_RUN_ID)stop('ROLLOUT_NOT_PROVEN');
 await assertMain();await quota();
 const before=await checked(false,false);
 const recovery=await bookmark();if(typeof recovery?.bookmark!=='string'||recovery.bookmark.length<10)stop('RECOVERY_POINT_UNKNOWN');
 const p=await probe();const plan=await optionalActivationPlan({receipt:before.receipt,finance:before.finance,optional:before.optional,flagOn:true,probeV2:p?.v2,probeClose:p?.close});
 const stable=await checked(false,false);
 if(stable.snapshot!==before.snapshot||stable.version!==before.version||!sameInventory(stable.receipt,before.receipt)||!sameInventory(stable.finance,before.finance))stop('BUSINESS_CHANGED_BEFORE');
 await assertMain();await quota();
 record('FLAG_DISPATCH');
 // Any rejection/transport loss stops here. Do not send the PUT again.
 await enableFlag();
 const enabled=await checked(true,false);
 if(enabled.version===before.version||enabled.snapshot!==before.snapshot||!sameInventory(enabled.receipt,before.receipt)||!sameInventory(enabled.finance,before.finance)||await verifyGate(true)!==true)stop('FLAG_OR_BUSINESS_UNKNOWN');
 await assertMain();await quota();
 record('DDL_DISPATCH');
 // Existing exact response validator; one POST, no retry.
 await executeActivation(c,plan,fetcher);
 const after=await checked(true,true);
 if(after.version!==enabled.version||after.snapshot!==before.snapshot||!sameInventory(after.receipt,before.receipt)||!sameInventory(after.finance,before.finance)||await verifyGate(true)!==true)stop('DDL_OR_BUSINESS_UNKNOWN');
 record('READY');
 return {ready:true,version:after.version};
}
module.exports={optionalActivationRequest,requireOptionalQuota,flag,optionalFromSurface,optionalOverlayState,requireOptionalReady,legacyPendingFreeSql,trashPendingFreeSql,optionalInventorySql,receiptInventorySql,optionalSchemaState,optionalActivationPlan,runOptionalActivation};
