'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {receiptSchemaState,requireReceiptManagementReady,receiptManagementFromSurface,activationRequest,activationPlan,executeActivation}=require('../scripts/receipt-management-deployment.cjs');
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

// Activation is single-use, uses exact trigger inventory in an atomic batch,
// and never invokes a Drive operation. Exercise actual SQLite with rollback.
const env={ZS_APP_STAGE_RECEIPT_MANAGEMENT:'20261130-receipt-management-approved',GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging'};
assert.equal(activationRequest({},'update-schedule'),false);assert.equal(activationRequest(env,'update-schedule'),true);
for(const [k,v] of Object.entries({GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/other',GITHUB_RUN_ATTEMPT:'2',GITHUB_REPOSITORY:'other/repo',ZS_APP_STAGE_RECEIPT_MANAGEMENT:'wrong'}))assert.throws(()=>activationRequest({...env,[k]:v},'update-schedule'),/ACTIVATION_SCOPE/);
assert.throws(()=>activationRequest(env,'enable-receipt'),/ACTIVATION_SCOPE/);
const binding={name:'APP_NATIVE_RECEIPT_MANAGEMENT_ENABLED',type:'plain_text',text:'true'};
assert.equal(receiptManagementFromSurface({settings:{bindings:[]}}),false);assert.equal(receiptManagementFromSurface({settings:{bindings:[binding]}}),true);
assert.throws(()=>receiptManagementFromSurface({settings:{bindings:[binding,binding]}}),/BINDING_INVALID/);assert.throws(()=>receiptManagementFromSurface({settings:{bindings:[{...binding,text:'false'}]}}),/BINDING_INVALID/);
assert.throws(()=>activationPlan(before,probe),/NOT_READY/);assert.throws(()=>activationPlan(after,newProbe),/ALREADY_INSTALLED/);
const make=()=>{const d=new DatabaseSync(':memory:');d.exec('CREATE TABLE operation_audit(operation_id,operation,target_id,actor_member_id,result_json);CREATE TABLE ledger_rows(row_id,receipt_file_id)');d.exec(read('d1-staging/app-native/receipt-guards-candidate.sql'));return d;};
const inv=d=>d.prepare("SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'tr_native_receipt_%' ORDER BY name").all();
const run=(d,batch)=>{d.exec('BEGIN');try{const results=batch.map(x=>{const st=d.prepare(x.sql);return {success:true,results:x.sql.startsWith('SELECT ')?st.all(...x.params):(st.run(...x.params),[])};});d.exec('COMMIT');return results;}catch(e){d.exec('ROLLBACK');throw e;}};
const good=make(),plan=activationPlan(inv(good),newProbe);const results=run(good,plan);assert.equal(receiptSchemaState(inv(good)).installed,true);assert.equal(inv(good).length,10);
const conflict=make(),stale=activationPlan(inv(conflict),newProbe);conflict.exec("INSERT INTO operation_audit VALUES('x','receipt.trash.claim','r','m','{}')");assert.throws(()=>run(conflict,stale));assert.equal(inv(conflict).length,6);
const rollback=make(),broken=activationPlan(inv(rollback),newProbe);broken.splice(9,0,{sql:'SELECT json_extract(\'broken\',\'$.ok\')',params:[]});assert.throws(()=>run(rollback,broken));assert.equal(inv(rollback).length,6);
(async()=>{const c={account:'a'.repeat(32),id:'12345678-1234-1234-1234-123456789abc',d1Token:'fictional'};let calls=0;const fake=async(url,opts)=>{calls++;assert.ok(url.endsWith('/d1/database/'+c.id+'/query'));assert.equal(opts.method,'POST');assert.deepEqual(JSON.parse(opts.body),{batch:plan});return {ok:true,redirected:false,json:async()=>({success:true,result:results})};};await executeActivation(c,plan,fake);assert.equal(calls,1);calls=0;await assert.rejects(executeActivation(c,plan,async()=>{calls++;throw Error('lost response');}),/DDL_RESULT_UNKNOWN/);assert.equal(calls,1);await assert.rejects(executeActivation(c,plan,async()=>({ok:true,redirected:false,json:async()=>({success:true,result:results.slice(1)})})),/DDL_RESULT_UNKNOWN/);console.log('Receipt activation: scoped marker, exact atomic DDL, rollback, no retry, flag validation PASS');})().catch(e=>{console.error(e);process.exitCode=1;});

// Recovery activation shares the exact 10-trigger witness and existing atomic DDL API.
(async()=>{
 const {receiptRecoveryFromSurface,recoveryActivationRequest,requireRecoveryReady,recoveryActivationPlan}=require('../scripts/receipt-management-deployment.cjs');
 const recovery=require('../d1-staging/receipt-recovery-offline/migration.cjs'),{receiptRecoverySchemaMatches}=await import('../d1-staging/app-native/receipt-recovery-policy.mjs');
 const c=make();c.exec(read('d1-staging/app-native/receipt-trash-guards-candidate.sql'));
 const initial=inv(c),probe={ready:true,protocol:2};
 const p=recoveryActivationPlan(initial,probe);
 assert.throws(()=>recoveryActivationPlan(initial,{ready:true,protocol:1}));
 const expected={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:'hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main',GITHUB_RUN_ID:'123',GITHUB_SHA:'a'.repeat(40),ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_APP_STAGE_RECEIPT_RECOVERY_V2:'20261203-receipt-recovery-v2-approved'};
 assert.equal(recoveryActivationRequest(expected,'update-schedule'),true);for(const v of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/other'},{ZS_APP_STAGE_RECEIPT_MANAGEMENT:'other'}])assert.throws(()=>recoveryActivationRequest({...expected,...v},'update-schedule'));
 assert.equal(receiptRecoveryFromSurface({settings:{bindings:[binding]}}),false);
 const recoveryBinding={name:'APP_NATIVE_RECEIPT_RECOVERY_V2',type:'plain_text',text:'true'};
 assert.throws(()=>receiptRecoveryFromSurface({settings:{bindings:[recoveryBinding]}}));
 assert.equal(receiptRecoveryFromSurface({settings:{bindings:[binding,recoveryBinding]}}),true);
 const rollback=make();rollback.exec(read('d1-staging/app-native/receipt-trash-guards-candidate.sql'));const bad=recoveryActivationPlan(inv(rollback),probe);bad.splice(bad.length-1,0,{sql:"SELECT json_extract('bad','$.x')",params:[]});assert.throws(()=>run(rollback,bad));assert.deepEqual(inv(rollback),initial);
 // Old pending data survives exact DDL; no terminal is manufactured.
 c.exec("INSERT INTO ledger_rows VALUES('legacy','');INSERT INTO operation_audit VALUES('old-claim','receipt.claim','legacy','member','{}')");
 const before=c.prepare("SELECT * FROM operation_audit").all();
 run(c,p);const next=inv(c),state=receiptSchemaState(next);assert.equal(next.length,13);assert.equal(state.recoveryInstalled,true);assert.ok(receiptRecoverySchemaMatches(next));assert.equal(state.extraNames.length,7);assert.deepEqual(c.prepare("SELECT * FROM operation_audit").all(),before);assert.throws(()=>recoveryActivationPlan(next,probe));
 assert.throws(()=>requireRecoveryReady({enabled:true,state,probe:{ready:true,protocol:1}}));requireRecoveryReady({enabled:true,state,probe});
 assert.ok(d.setupWitnessSql(tables,true,true,true,true,true,true,true,true,true,true,true).includes("'receipt.abort'"));
 console.log('Receipt recovery activation: scoped one-time request, exact 10->13, legacy data unchanged, rollback, binding and witness PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
