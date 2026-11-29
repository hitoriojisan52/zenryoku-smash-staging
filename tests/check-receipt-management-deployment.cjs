'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {receiptSchemaState,requireReceiptManagementReady}=require('../scripts/receipt-management-deployment.cjs');
const d=require('../scripts/app-native-business-stage.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const db=new DatabaseSync(':memory:');
// Use actual SQLite trigger definitions; never apply remotely.
db.exec('CREATE TABLE operation_audit(operation_id,operation,target_id,actor_member_id,result_json);CREATE TABLE ledger_rows(row_id,receipt_file_id)');
const inventory=()=>db.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%' ORDER BY name").all();
db.exec(read('d1-staging/app-native/receipt-guards-candidate.sql'));
const before=inventory();assert.deepEqual(receiptSchemaState(before),{installed:false,extraNames:[]});
const probe={ready:true,storage:'approved-receipt-folder',revision:'receipt-parallel-v2'},newProbe={...probe,revision:'receipt-management-v3',trashSupported:true};
assert.equal(requireReceiptManagementReady({enabled:false,installed:false,probe}),true);
assert.throws(()=>requireReceiptManagementReady({enabled:true,installed:false,probe:newProbe}),/NOT_READY/);
assert.throws(()=>requireReceiptManagementReady({enabled:true,installed:true,probe}),/NOT_READY/);
assert.throws(()=>requireReceiptManagementReady({enabled:true,installed:true,probe:{...newProbe,trashSupported:false}}),/NOT_READY/);
assert.throws(()=>requireReceiptManagementReady({enabled:true,installed:true,probe:{...newProbe,storage:'other'}}),/PROBE_FAILED/);
db.exec(read('d1-staging/app-native/receipt-trash-guards-candidate.sql'));const after=inventory(),state=receiptSchemaState(after);
assert.equal(state.installed,true);assert.equal(state.extraNames.length,4);assert.equal(requireReceiptManagementReady({enabled:true,installed:true,probe:newProbe}),true);
for(const i of after){assert.throws(()=>receiptSchemaState(after.filter(x=>x.name!==i.name)),/DEFINITION_MISMATCH/);assert.throws(()=>receiptSchemaState(after.map(x=>x.name===i.name?{...x,sql:x.sql.replace('RAISE(ABORT','RAISE(FAIL')}:x)),/DEFINITION_MISMATCH/);}
assert.throws(()=>receiptSchemaState([...after,after[0]]),/DEFINITION_MISMATCH/);
assert.throws(()=>receiptSchemaState([...after,{name:'tr_native_receipt_other',sql:'CREATE TRIGGER tr_native_receipt_other BEFORE DELETE ON ledger_rows BEGIN SELECT 1; END'}]),/DEFINITION_MISMATCH/);
const tables=d.expectedSchema(true,true,true).tables.filter(n=>n!=='zs_app_business_stage_guard'&&!n.startsWith('app_auth_')&&!n.startsWith('app_liff_'));
const old=d.setupWitnessSql(tables,true,true,true,true,true,true,true,true,true),next=d.setupWitnessSql(tables,true,true,true,true,true,true,true,true,true,true);
assert.ok(!old.includes("'receipt.trash.claim'"));assert.ok(next.includes("'receipt.trash.claim','receipt.trash.done'"));assert.ok(Buffer.byteLength(next)<32768);
assert.throws(()=>d.setupWitnessSql(tables,true,true,true,true,false,false,false,false,false,true),/RECEIPT_TRASH_WITNESS_SCOPE/);
console.log('Receipt management deployment: exact 6/10 triggers, drift rejected, revision and flag prerequisites, scoped audit allowlist PASS');
