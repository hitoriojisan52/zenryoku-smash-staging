'use strict';
// Read-only inventory and offline activation plan. This first rollout does not
// invoke the plan or enable the feature. A later dedicated activation must
// prove the exact successful flag-off rollout and existing quota/target gates.
const {financeRecoveryDefinitions,financeRecoverySchemaMatches}=require('../d1-staging/app-native/finance-recovery.mjs');
const {receiptCloseFromSurface}=require('./receipt-management-deployment.cjs');
const fail=()=>{throw Error('FINANCE_RECOVERY_SCHEMA_OR_SCOPE_UNKNOWN');};
const flag='APP_NATIVE_FINANCE_RECOVERY_ENABLED';
function financeActivationRequest(env,mode){
 const value=env.ZS_APP_STAGE_FINANCE_RECOVERY;if(!value)return false;
 const scope={...env};delete scope.ZS_APP_STAGE_FINANCE_RECOVERY;delete scope.ZS_APP_STAGE_FINANCE_ROLLOUT_PROOF;
 if(value!=='20261203-finance-recovery-approved'||!require('./finance-recovery-rollout.cjs').hasFinanceRolloutProof(env)||env.GITHUB_EVENT_NAME!=='push'||!require('./ordinary-stage-recovery.cjs').ordinaryUpdateScopeAllowed(scope,mode)||env.ZS_RECEIPT_RECOVERY_DIAGNOSE)fail();
 return true;
}
const namespaceSql="SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_finance_close_%'";
function financeSchemaState(rows){
 if(!Array.isArray(rows))fail();
 if(rows.length===0)return {installed:false,extraNames:[]};
 if(!financeRecoverySchemaMatches(rows))fail();
 return {installed:true,extraNames:financeRecoveryDefinitions.map(x=>x.name)};
}
function financeRecoveryFromSurface(surface){
 const b=surface?.settings?.bindings;if(!Array.isArray(b))fail();
 const f=b.filter(x=>x.name===flag);if(!f.length)return false;
 if(f.length!==1||f[0].type!=='plain_text'||f[0].text!=='true'||!receiptCloseFromSurface(surface))fail();
 return true;
}
function financeActivationPlan(actual){
 if(financeSchemaState(actual).installed)fail();
 const q=(sql,...params)=>({sql,params}),guard=(sql,...params)=>q("SELECT CASE WHEN ("+sql+") THEN 1 ELSE json_extract('FINANCE_CLOSE_MIGRATION_GUARD','$.x') END AS authorized",...params);
 const inv="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_finance_close_%')",pristine="NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation='finance.close')";
 return [guard(inv+'=0 AND '+pristine),...financeRecoveryDefinitions.map(x=>q(x.sql)),guard(inv+'=3 AND '+pristine),...financeRecoveryDefinitions.map(x=>guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name=? AND sql=?)",x.name,x.sql))];
}
async function inspectFinanceRecoveryGate(c,fetcher=fetch,enabled=false){
 try{
  for(const path of ['finance/recovery-inspect','finance/recovery-close']){
   const r=await fetcher(c.origin+'/d1-app/v1/'+path,{method:'POST',redirect:'manual',cache:'no-store',headers:{origin:c.origin,'sec-fetch-site':'same-origin','x-zs-request':'1','content-type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)});
   if(r.redirected||r.status!==(enabled?401:404))return false;
  }
  return true;
 }catch{return false;}
}
module.exports={financeActivationRequest,financeSchemaState,financeRecoveryFromSurface,financeActivationPlan,inspectFinanceRecoveryGate,namespaceSql,flag};
