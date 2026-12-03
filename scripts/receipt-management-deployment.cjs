'use strict';
// Exact preflight and one-time, explicitly approved additive activation. No receipt file operations.
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../d1-staging/app-native');
const fail=code=>{throw Error('ZS_APP_STAGE_NO_GO_'+code);};
const norm=s=>s.trim().replace(/\s+/g,' ').replace(/;$/,'');
function definitions(name,n){
 const sql=fs.readFileSync(path.join(dir,name),'utf8'),defs=sql.match(/^CREATE TRIGGER[\s\S]*?END;(?=\r?\nCREATE TRIGGER|\s*$)/gm)||[];
 if(defs.length!==n)fail('RECEIPT_TRIGGER_SOURCE');
 return defs.map(sql=>({name:sql.match(/^CREATE TRIGGER (\w+)/)[1],sql}));
}
function receiptSchemaState(actual){
 const old=definitions('receipt-guards-candidate.sql',6),added=definitions('receipt-trash-guards-candidate.sql',4);
 if(!Array.isArray(actual)||actual.some(x=>!x||typeof x.name!=='string'||typeof x.sql!=='string')||new Set(actual.map(x=>x.name)).size!==actual.length)fail('RECEIPT_TRIGGER_DEFINITION_MISMATCH');
 const matches=expected=>actual.length===expected.length&&expected.every(e=>actual.some(a=>a.name===e.name&&norm(a.sql)===norm(e.sql)));
 if(matches(old))return {installed:false,extraNames:[]};
 if(matches(old.concat(added)))return {installed:true,extraNames:added.map(x=>x.name)};
 const recovery=recoveryDefinitions(old.concat(added));
 if(matches(recovery))return {installed:true,recoveryInstalled:true,extraNames:recovery.filter(x=>!old.some(y=>y.name===x.name)).map(x=>x.name)};
 const closure=closeDefinitions(recovery);if(matches(closure))return {installed:true,recoveryInstalled:true,closeInstalled:true,extraNames:closure.filter(x=>!old.some(y=>y.name===x.name)).map(x=>x.name)};
 fail('RECEIPT_TRIGGER_DEFINITION_MISMATCH');
}
function requireReceiptManagementReady({enabled,installed,probe}){
 if(probe?.ready!==true||probe.storage!=='approved-receipt-folder')fail('RECEIPT_PROBE_FAILED');
 if(enabled&&(!installed||probe.revision!=='receipt-management-v3'||probe.trashSupported!==true))fail('RECEIPT_MANAGEMENT_NOT_READY');
 return true;
}
const flag='APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED';
function receiptManagementFromSurface(surface){
 const b=surface?.settings?.bindings;
 if(!Array.isArray(b))fail('RECEIPT_MANAGEMENT_SURFACE_UNKNOWN');
 const matches=b.filter(x=>x.name===flag);
 if(!matches.length)return false;
 if(matches.length!==1||matches[0].type!=='plain_text'||matches[0].text!=='true')fail('RECEIPT_MANAGEMENT_BINDING_INVALID');
 return true;
}
function activationRequest(env,mode){
 if(!env.ZS_APP_STAGE_RECEIPT_MANAGEMENT)return false;
 if(env.ZS_APP_STAGE_RECEIPT_MANAGEMENT!=='20261130-receipt-management-approved'||mode!=='update-schedule'||env.GITHUB_EVENT_NAME!=='push'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging')fail('RECEIPT_MANAGEMENT_ACTIVATION_SCOPE');
 return true;
}
function activationPlan(actual,probe){
 if(receiptSchemaState(actual).installed)fail('RECEIPT_MANAGEMENT_ALREADY_INSTALLED_NO_RETRY');
 // Validate the signed adapter capability before allowing any DDL.
 requireReceiptManagementReady({enabled:false,installed:false,probe});
 if(probe.revision!=='receipt-management-v3'||probe.trashSupported!==true)fail('RECEIPT_MANAGEMENT_NOT_READY');
 const extra=definitions('receipt-trash-guards-candidate.sql',4);
 const q=(sql,...params)=>({sql,params});
 const guard=(condition,...params)=>q("SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('RECEIPT_MANAGEMENT_MIGRATION_GUARD','$.ok') END AS authorized",...params);
 const inventory="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%')";
 const pristine="NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation IN ('receipt.trash.claim','receipt.trash.done'))";
 const exact=t=>guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name=? AND sql=?)",t.name,t.sql);
 return [guard(inventory+'=6 AND '+pristine),...actual.map(exact),...extra.map(t=>q(t.sql)),guard(inventory+'=10 AND '+pristine),...actual.map(exact),...extra.map(t=>exact({...t,sql:t.sql.replace(/;$/,'')}))];
}
async function executeActivation(c,batch,fetcher=fetch){
 if(!/^[a-f0-9]{32}$/i.test(c?.account||'')||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(c?.id||'')||!c.d1Token)fail('RECEIPT_MANAGEMENT_TARGET_UNKNOWN');
 let response,body;
 try{response=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/d1/database/'+c.id+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.d1Token,'content-type':'application/json'},body:JSON.stringify({batch}),signal:AbortSignal.timeout(30000)});body=await response.json();}catch{fail('RECEIPT_MANAGEMENT_DDL_RESULT_UNKNOWN');}
 if(!response.ok||response.redirected||body?.success!==true||!Array.isArray(body.result)||body.result.length!==batch.length||body.result.some((x,i)=>x?.success!==true||batch[i].sql.startsWith('SELECT ')&&(x.results?.length!==1||x.results[0]?.authorized!==1)))fail('RECEIPT_MANAGEMENT_DDL_RESULT_UNKNOWN');
}
// Recovery overlay is compatible with every existing V1 claim and file.
// The original definitions remain the only source for initial/prod schema.
function recoveryDefinitions(original){
 const {plan}=require('../d1-staging/receipt-recovery-offline/migration.cjs');
 const pending=['tr_native_receipt_pending_update','tr_native_receipt_pending_delete'];
 const sql=plan(original);
 return original.filter(t=>!pending.includes(t.name)).concat(sql.slice(2).map(sql=>({name:sql.match(/^CREATE TRIGGER (\w+)/)[1],sql})));
}
const recoveryFlag='APP_NATIVE_RECEIPT_RECOVERY_V2';
function receiptRecoveryFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))fail('RECEIPT_RECOVERY_SURFACE_UNKNOWN');
 const v=b.filter(x=>x.name===recoveryFlag);
 if(!v.length)return false;
 if(v.length!==1||v[0].type!=='plain_text'||v[0].text!=='true'||!receiptManagementFromSurface(surface))fail('RECEIPT_RECOVERY_BINDING_INVALID');
 return true;
}
function recoveryActivationRequest(env,mode){
 const flag=env.ZS_APP_STAGE_RECEIPT_RECOVERY_V2;if(!flag)return false;
 const scope={...env};delete scope.ZS_APP_STAGE_RECEIPT_RECOVERY_V2;delete scope.ZS_APP_STAGE_RECEIPT_RESUME_PROOF;
 if(flag!=='20261203-receipt-recovery-v2-approved'||!require('./receipt-recovery-resume.cjs').hasResumeProof(env)||env.GITHUB_EVENT_NAME!=='push'||!require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(scope,mode)||env.ZS_RECEIPT_RECOVERY_DIAGNOSE)fail('RECEIPT_RECOVERY_ACTIVATION_SCOPE');
 return true;
}
function requireRecoveryReady({enabled,state,probe}){
 if(enabled&&(!state?.recoveryInstalled||probe?.ready!==true||probe.protocol!==2))fail('RECEIPT_RECOVERY_NOT_READY');
}
function recoveryActivationPlan(actual,probe){
 const state=receiptSchemaState(actual);
 if(!state.installed||state.recoveryInstalled)fail('RECEIPT_RECOVERY_SCHEMA_NOT_PRISTINE_NO_RETRY');
 if(probe?.ready!==true||probe.protocol!==2)fail('RECEIPT_RECOVERY_NOT_READY');
 const {plan}=require('../d1-staging/receipt-recovery-offline/migration.cjs');
 const q=(sql,...params)=>({sql,params}),guard=(sql,...params)=>q("SELECT CASE WHEN ("+sql+") THEN 1 ELSE json_extract('RECEIPT_RECOVERY_MIGRATION_GUARD','$.ok') END AS authorized",...params);
 const inventory="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%')";
 const pristine="NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation='receipt.abort' OR (operation='receipt.claim' AND json_type(result_json,'$.protocol') IS NOT NULL))";
 const exact=t=>guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name=? AND sql=?)",t.name,t.sql.replace(/;$/,''));
 const after=recoveryDefinitions(actual);
 return [guard(inventory+'=10 AND '+pristine),...actual.map(exact),...plan(actual).map(sql=>q(sql)),guard(inventory+'=13 AND '+pristine),...after.map(exact)];
}
const closeFlag='APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED';
function receiptCloseFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))fail('RECEIPT_CLOSE_SURFACE_UNKNOWN');
 const v=b.filter(x=>x.name===closeFlag);
 if(!v.length)return false;
 if(v.length!==1||v[0].type!=='plain_text'||v[0].text!=='true'||!receiptRecoveryFromSurface(surface))fail('RECEIPT_CLOSE_BINDING_INVALID');
 return true;
}
function closeActivationRequest(env,mode){
 const flag=env.ZS_APP_STAGE_RECEIPT_LEGACY_CLOSE;if(!flag)return false;
 const scope={...env};delete scope.ZS_APP_STAGE_RECEIPT_LEGACY_CLOSE;delete scope.ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_PROOF;
 if(flag!=='20261203-receipt-legacy-close-approved'||!require('./receipt-legacy-close-rollout.cjs').hasCloseRolloutProof(env)||env.GITHUB_EVENT_NAME!=='push'||!require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(scope,mode)||env.ZS_RECEIPT_RECOVERY_DIAGNOSE)fail('RECEIPT_CLOSE_ACTIVATION_SCOPE');
 return true;
}
function requireCloseReady({enabled,state,probe}){
 if(enabled&&(!state?.recoveryInstalled||!state.closeInstalled||probe?.ready!==true||probe.protocol!==1||probe.permanentFence!==true||Object.keys(probe).length!==3))fail('RECEIPT_CLOSE_NOT_READY');
}
function closeDefinitions(recovery){
 const extra=definitions('receipt-close-guards-candidate.sql',5),names=new Set(extra.map(x=>x.name));
 return recovery.filter(x=>!names.has(x.name)).concat(extra);
}
function closeActivationPlan(actual,probe){
 const state=receiptSchemaState(actual);
 if(!state.recoveryInstalled||state.closeInstalled)fail('RECEIPT_CLOSE_SCHEMA_NOT_PRISTINE_NO_RETRY');
 if(probe?.ready!==true||probe.protocol!==1||probe.permanentFence!==true||Object.keys(probe).length!==3)fail('RECEIPT_CLOSE_PROBE_FAILED');
 const q=(sql,...params)=>({sql,params}),guard=(sql,...params)=>q("SELECT CASE WHEN ("+sql+") THEN 1 ELSE json_extract('RECEIPT_CLOSE_MIGRATION_GUARD','$.ok') END AS authorized",...params);
 const inv="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%')",pristine="NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation='receipt.close')";
 const exact=t=>guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name=? AND sql=?)",t.name,t.sql.replace(/;$/,''));
 const extra=definitions('receipt-close-guards-candidate.sql',5),next=closeDefinitions(actual);
 return [guard(inv+'=13 AND '+pristine),...actual.map(exact),q('DROP TRIGGER tr_native_receipt_pending_update'),q('DROP TRIGGER tr_native_receipt_pending_delete'),...extra.map(t=>q(t.sql)),guard(inv+'=16 AND '+pristine),...next.map(exact)];
}
module.exports={receiptCloseFromSurface,closeActivationRequest,requireCloseReady,closeActivationPlan,receiptSchemaState,requireReceiptManagementReady,receiptManagementFromSurface,activationRequest,activationPlan,executeActivation,receiptRecoveryFromSurface,recoveryActivationRequest,requireRecoveryReady,recoveryActivationPlan};
