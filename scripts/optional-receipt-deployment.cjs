'use strict';
// Offline candidate only. No network, no execution or workflow activation.
const fail=()=>{throw Error('ZS_APP_STAGE_NO_GO_OPTIONAL_RECEIPT_SCHEMA');};
const optionalInventorySql="SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_optional_receipt_%'";
const receiptInventorySql="SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%'";
async function optionalSchemaState(receipt,optional){
 const {receiptCloseSchemaMatches}=await import('../d1-staging/app-native/receipt-recovery-policy.mjs');
 const {optionalReceiptDefinitions}=await import('../d1-staging/app-native/receipt.mjs');
 if(!receiptCloseSchemaMatches(receipt)||!Array.isArray(optional)||optional.some(x=>!x||typeof x.name!=='string'||typeof x.sql!=='string'))fail();
 if(!optional.length)return {installed:false};
 if(optional.length!==optionalReceiptDefinitions.length||!optionalReceiptDefinitions.every(d=>optional.some(x=>x.name===d.name&&x.sql===d.sql)))fail();
 return {installed:true};
}
// Reuse the exact existing terminal predicate, not terminal-ID existence alone.
async function optionalLegacyPendingSql(){
 const {receiptRecoveryTerminalSql}=await import('../d1-staging/app-native/receipt-recovery-policy.mjs');
 return "SELECT EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='receipt.claim' AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE "+receiptRecoveryTerminalSql+")) AS pending";
}
async function optionalActivationPlan({receipt,optional,probeV2,probeClose}={}){
 if((await optionalSchemaState(receipt,optional)).installed||probeV2?.ready!==true||probeV2.protocol!==2||Object.keys(probeV2).length!==2||probeClose?.ready!==true||probeClose.protocol!==1||probeClose.permanentFence!==true||Object.keys(probeClose).length!==3)fail();
 const {optionalReceiptDefinitions}=await import('../d1-staging/app-native/receipt.mjs');
 const q=(sql,...params)=>({sql,params}),guard=(s,...params)=>q("SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('OPTIONAL_RECEIPT_SCHEMA_GUARD','$.ok') END AS authorized",...params);
 const n="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_optional_receipt_%')",old="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%')=16";
 const pristine="NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation IN ('receipt.optional.stage','receipt.optional.ready'))";
 const exact=t=>guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name=? AND sql=?)",t.name,t.sql);
 const noLegacyPending='('+await optionalLegacyPendingSql()+')=0';
 return [guard(old+' AND '+n+'=0 AND '+pristine+' AND '+noLegacyPending),...receipt.map(exact),...optionalReceiptDefinitions.map(t=>q(t.sql)),guard(old+' AND '+n+'=3 AND '+pristine),...receipt.map(exact),...optionalReceiptDefinitions.map(exact)];
}
module.exports={optionalInventorySql,receiptInventorySql,optionalSchemaState,optionalActivationPlan,optionalLegacyPendingSql};
