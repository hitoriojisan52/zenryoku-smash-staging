'use strict';
// Pure read-only preflight. No credentials, DDL or external mutation here.
const fs=require('node:fs'),path=require('node:path');
const dir=path.resolve(__dirname,'../d1-staging/app-native');
const fail=code=>{throw Error('ZS_APP_STAGE_NO_GO_'+code);};
const norm=s=>s.trim().replace(/\s+/g,' ').replace(/;$/,'');
function definitions(name,n){
 const sql=fs.readFileSync(path.join(dir,name),'utf8'),defs=sql.match(/CREATE TRIGGER[\s\S]*?END;/g)||[];
 if(defs.length!==n)fail('RECEIPT_TRIGGER_SOURCE');
 return defs.map(sql=>({name:sql.match(/^CREATE TRIGGER (\w+)/)[1],sql}));
}
function receiptSchemaState(actual){
 const old=definitions('receipt-guards-candidate.sql',6),added=definitions('receipt-trash-guards-candidate.sql',4);
 if(!Array.isArray(actual)||actual.some(x=>!x||typeof x.name!=='string'||typeof x.sql!=='string')||new Set(actual.map(x=>x.name)).size!==actual.length)fail('RECEIPT_TRIGGER_DEFINITION_MISMATCH');
 const matches=expected=>actual.length===expected.length&&expected.every(e=>actual.some(a=>a.name===e.name&&norm(a.sql)===norm(e.sql)));
 if(matches(old))return {installed:false,extraNames:[]};
 if(matches(old.concat(added)))return {installed:true,extraNames:added.map(x=>x.name)};
 fail('RECEIPT_TRIGGER_DEFINITION_MISMATCH');
}
function requireReceiptManagementReady({enabled,installed,probe}){
 if(probe?.ready!==true||probe.storage!=='approved-receipt-folder')fail('RECEIPT_PROBE_FAILED');
 if(enabled&&(!installed||probe.revision!=='receipt-management-v3'||probe.trashSupported!==true))fail('RECEIPT_MANAGEMENT_NOT_READY');
 return true;
}
module.exports={receiptSchemaState,requireReceiptManagementReady};
