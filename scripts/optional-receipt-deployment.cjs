'use strict';
// Offline candidate only. No network, no execution or workflow activation.
const fail=()=>{throw Error('ZS_APP_STAGE_NO_GO_OPTIONAL_RECEIPT_SCHEMA');};
const {receiptCloseSchemaMatches,receiptRecoveryTerminalSql}=require('../d1-staging/app-native/receipt-recovery-policy.mjs');
const {optionalReceiptDefinitions}=require('../d1-staging/app-native/receipt.mjs');
const {receiptCloseFromSurface}=require('./receipt-management-deployment.cjs');
const flag='APP_NATIVE_RECEIPT_OPTIONAL_ENABLED';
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
async function optionalActivationPlan({receipt,optional,probeV2,probeClose,flagOn}={}){
 // New Worker first rejects legacy upload. Until DDL succeeds optional attachment skips.
 // Never release an in-flight legacy claim and never retry uncertain DDL.
 if(flagOn!==true||(await optionalSchemaState(receipt,optional)).installed||probeV2?.ready!==true||probeV2.protocol!==2||Object.keys(probeV2).length!==2||probeClose?.ready!==true||probeClose.protocol!==1||probeClose.permanentFence!==true||Object.keys(probeClose).length!==3)fail();
 const q=(sql,...params)=>({sql,params}),guard=(s,...params)=>q("SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('OPTIONAL_RECEIPT_SCHEMA_GUARD','$.ok') END AS authorized",...params);
 const n="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_optional_receipt_%')",old="(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%')=16";
 const pristine="NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation IN ('receipt.optional.stage','receipt.optional.ready')) AND "+legacyPendingFreeSql+" AND "+trashPendingFreeSql;
 const exact=t=>guard("EXISTS(SELECT 1 FROM sqlite_master WHERE type='trigger' AND name=? AND sql=?)",t.name,t.sql);
 return [guard(old+' AND '+n+'=0 AND '+pristine),...receipt.map(exact),...optionalReceiptDefinitions.map(t=>q(t.sql)),guard(old+' AND '+n+'=3 AND '+pristine),...receipt.map(exact),...optionalReceiptDefinitions.map(exact)];
}
module.exports={flag,optionalFromSurface,optionalOverlayState,requireOptionalReady,legacyPendingFreeSql,trashPendingFreeSql,optionalInventorySql,receiptInventorySql,optionalSchemaState,optionalActivationPlan};
