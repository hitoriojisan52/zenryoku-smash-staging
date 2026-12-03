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
 const {receiptRecoveryFromSurface,recoveryActivationRequest,requireRecoveryReady,recoveryActivationPlan,receiptCloseFromSurface,closeActivationRequest,requireCloseReady,closeActivationPlan}=require('../scripts/receipt-management-deployment.cjs');
 const recovery=require('../d1-staging/receipt-recovery-offline/migration.cjs'),{receiptRecoverySchemaMatches}=await import('../d1-staging/app-native/receipt-recovery-policy.mjs');
 const c=make();c.exec(read('d1-staging/app-native/receipt-trash-guards-candidate.sql'));
 const initial=inv(c),probe={ready:true,protocol:2};
 const p=recoveryActivationPlan(initial,probe);
 assert.throws(()=>recoveryActivationPlan(initial,{ready:true,protocol:1}));
 const expected={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_EVENT_NAME:'push',GITHUB_WORKFLOW_REF:'hitoriojisan52/zenryoku-smash-staging/.github/workflows/app-native-business-stage.yml@refs/heads/main',GITHUB_RUN_ID:'123',GITHUB_SHA:'a'.repeat(40),ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_APP_STAGE_RECEIPT_RECOVERY_V2:'20261203-receipt-recovery-v2-approved'};
 assert.throws(()=>recoveryActivationRequest(expected,'update-schedule'),/ACTIVATION_SCOPE/);
 expected.ZS_APP_STAGE_RECEIPT_RESUME_PROOF=expected.GITHUB_SHA+':'+expected.GITHUB_RUN_ID;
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
 // Exact 13->16 retains the legacy claim and existing recovery path.
 const closeProbe={ready:true,protocol:1,permanentFence:true},closeBinding={name:'APP_NATIVE_RECEIPT_LEGACY_CLOSE_ENABLED',type:'plain_text',text:'true'};
 const closeEnv={...expected};delete closeEnv.ZS_APP_STAGE_RECEIPT_RECOVERY_V2;delete closeEnv.ZS_APP_STAGE_RECEIPT_RESUME_PROOF;
 closeEnv.ZS_APP_STAGE_RECEIPT_LEGACY_CLOSE='20261203-receipt-legacy-close-approved';
 assert.equal(closeActivationRequest({},'update-schedule'),false);assert.throws(()=>closeActivationRequest(closeEnv,'update-schedule'),/ACTIVATION_SCOPE/);
 closeEnv.ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_PROOF=closeEnv.GITHUB_SHA+':'+closeEnv.GITHUB_RUN_ID;
 assert.equal(closeActivationRequest(closeEnv,'update-schedule'),true);assert.throws(()=>closeActivationRequest({...closeEnv,ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_PROOF:'wrong'},'update-schedule'),/ACTIVATION_SCOPE/);
 for(const v of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/other'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{ZS_APP_STAGE_RECEIPT_MANAGEMENT:'other'},{ZS_APP_STAGE_RECEIPT_RECOVERY_V2:'other'},{ZS_RECEIPT_RECOVERY_DIAGNOSE:'other'}])assert.throws(()=>closeActivationRequest({...closeEnv,...v},'update-schedule'));
 assert.equal(receiptCloseFromSurface({settings:{bindings:[binding,recoveryBinding]}}),false);
 assert.equal(receiptCloseFromSurface({settings:{bindings:[binding,recoveryBinding,closeBinding]}}),true);
 for(const bindings of [[closeBinding],[binding,closeBinding],[binding,recoveryBinding,closeBinding,closeBinding],[binding,recoveryBinding,{...closeBinding,text:'false'}]])assert.throws(()=>receiptCloseFromSurface({settings:{bindings}}));
 assert.throws(()=>requireCloseReady({enabled:true,state,probe:closeProbe}));assert.throws(()=>closeActivationPlan(initial,closeProbe));assert.throws(()=>closeActivationPlan(next,{...closeProbe,extra:true}));
 const closePlan=closeActivationPlan(next,closeProbe),badClose=closePlan.slice();badClose.splice(badClose.length-1,0,{sql:"SELECT json_extract('bad','$.x')",params:[]});
 assert.throws(()=>run(c,badClose));assert.deepEqual(inv(c),next);assert.deepEqual(c.prepare("SELECT * FROM operation_audit").all(),before);
 run(c,closePlan);const installedClose=receiptSchemaState(inv(c));assert.equal(inv(c).length,16);assert.equal(installedClose.closeInstalled,true);assert.equal(installedClose.recoveryInstalled,true);assert.equal(installedClose.extraNames.length,10);
 assert.deepEqual(c.prepare("SELECT * FROM operation_audit").all(),before);assert.throws(()=>closeActivationPlan(inv(c),closeProbe),/NOT_PRISTINE_NO_RETRY/);
 requireCloseReady({enabled:true,state:installedClose,probe:closeProbe});assert.throws(()=>requireCloseReady({enabled:true,state:installedClose,probe:{...closeProbe,permanentFence:false}}));
 assert.ok(!d.setupWitnessSql(tables,true,true,true,true,true,true,true,true,true,true,true).includes("'receipt.close'"));
 assert.ok(d.setupWitnessSql(tables,true,true,true,true,true,true,true,true,true,true,true,true).includes("'receipt.close'"));
 assert.throws(()=>d.setupWitnessSql(tables,true,true,true,true,true,true,true,true,true,true,false,true),/CLOSE_WITNESS_SCOPE/);
 console.log('Receipt legacy closure activation: scoped marker, exact 13->16, rollback, no replay, existing data unchanged and setup witness PASS');
 console.log('Receipt recovery activation: scoped one-time request, exact 10->13, legacy data unchanged, rollback, binding and witness PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});

// Prior failure evidence is distinct from live D1/Worker permission.
(async()=>{
 const {verifiedStop,verifyResume,hasResumeProof}=require('../scripts/receipt-recovery-resume.cjs');
 const repo='hitoriojisan52/zenryoku-smash-staging',path='.github/workflows/app-native-business-stage.yml';
 const run={id:47009166072,head_sha:'1aec7dad4aef2584cf31b232dec6009e0a2bfdeb',workflow_id:428600337,path,repository:{full_name:repo},head_branch:'main',event:'push',run_attempt:1,status:'completed',conclusion:'failure'};
 const names={'offline-safety':'success','quota-preflight':'skipped','receipt-discovery-key':'skipped','receipt-discovery':'skipped','manual-new-business-stage-only':'failure'};
 const jobs={total_count:5,jobs:Object.entries(names).map(([name,conclusion],i)=>({id:name==='manual-new-business-stage-only'?143922905300:i+1,name,conclusion,run_id:run.id,status:'completed',steps:[{name:'Verify current D1 daily reserve before ordinary stage update',number:9,status:'completed',conclusion:'success'},{name:'Dedicated approved stage action',number:10,status:'completed',conclusion:'failure'}]}))};
 const q='2026-12-03T01:14:44.9765545Z ZS_APP_STAGE_RECEIPT_RECOVERY_QUOTA: {"rowsRead":352793,"rowsWritten":231,"withinReserve":true}';
 const stop='2026-12-03T01:14:45.3332368Z ZS_APP_STAGE_NO_GO_RECEIPT_RECOVERY_MAIN_CHANGED';
 const log=q+'\n'+stop+'\n##[error]Process completed with exit code 1.';
 assert.equal(verifiedStop(run,jobs,log),true);
 for(const bad of [q,q+'\n'+stop+'\n'+stop,log+'\nZS_APP_STAGE_RECEIPT_RECOVERY_PREFLIGHT: dispatched',log+'\nZS_APP_STAGE_RECEIPT_RECOVERY_SCHEMA_READY: 13',log.replace('MAIN_CHANGED','DDL_RESULT_UNKNOWN'),log.replace('withinReserve":true','withinReserve":false'),stop+'\n'+q])assert.throws(()=>verifiedStop(run,jobs,bad),/NOT_PROVEN/);
 for(const altered of [{...run,run_attempt:2},{...run,head_sha:'b'.repeat(40)},{...run,conclusion:'success'}])assert.throws(()=>verifiedStop(altered,jobs,log),/NOT_PROVEN/);
 assert.throws(()=>verifiedStop(run,{...jobs,total_count:6},log),/NOT_PROVEN/);
 const env={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:repo+'/'+path+'@refs/heads/main',GITHUB_SHA:'a'.repeat(40),GITHUB_RUN_ID:'123',ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_RECEIPT_RECOVERY_V2:'20261203-receipt-recovery-v2-approved'};
 const pr={number:845,merged:true,state:'closed',merge_commit_sha:env.GITHUB_SHA,base:{ref:'main',repo:{full_name:repo}},head:{ref:'fix/receipt-v2-activation-resume-20261203',repo:{full_name:repo}}};
 const fresh={id:123,path,event:'push',workflow_id:run.workflow_id,run_attempt:1,head_sha:env.GITHUB_SHA,repository:{full_name:repo},head_branch:'main',status:'in_progress'};
 const list={total_count:1,workflow_runs:[fresh]};
 let count=0;const fetcher=async(url,opts)=>{assert.equal(opts.method,'GET');count++;const value=url.includes('/pulls/')?pr:url.includes('head_sha=')?list:url.includes('/jobs?')?jobs:run;return {ok:true,redirected:false,url:'https://api.github.com/',headers:{get:()=>null},json:async()=>value,text:async()=>log};};
 const proof=await verifyResume(env,{fetcher,token:'fictional-token-for-test-only'});assert.equal(count,5);assert.ok(hasResumeProof({...env,ZS_APP_STAGE_RECEIPT_RESUME_PROOF:proof}));assert.equal(hasResumeProof({...env,GITHUB_RUN_ID:'124',ZS_APP_STAGE_RECEIPT_RESUME_PROOF:proof}),false);
 for(const altered of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_SHA:run.head_sha},{...env,GITHUB_EVENT_NAME:'workflow_dispatch'},{...env,GITHUB_REF:'refs/heads/other'}])await assert.rejects(()=>verifyResume(altered,{fetcher,token:'fictional-token-for-test-only'}),/NOT_PROVEN/);
 assert.equal(count,5);
 list.workflow_runs.push({...fresh,id:124,status:'completed'});list.total_count=2;await assert.rejects(()=>verifyResume(env,{fetcher,token:'fictional-token-for-test-only'}),/NOT_PROVEN/);list.workflow_runs.pop();list.total_count=1;pr.merge_commit_sha='c'.repeat(40);await assert.rejects(()=>verifyResume(env,{fetcher,token:'fictional-token-for-test-only'}),/NOT_PROVEN/);
 console.log('Receipt activation resume: exact prior run/log, pre-DDL stop, new run proof, fail closed PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});

(async()=>{
 const {verifyCloseRollout,hasCloseRolloutProof}=require('../scripts/receipt-legacy-close-rollout.cjs');
 const repo='hitoriojisan52/zenryoku-smash-staging',path='.github/workflows/app-native-business-stage.yml',branch='fix/receipt-legacy-close-activation-20261203';
 const env={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:repo+'/'+path+'@refs/heads/main',GITHUB_SHA:'a'.repeat(40),GITHUB_RUN_ID:'123',ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_RECEIPT_LEGACY_CLOSE:'20261203-receipt-legacy-close-approved'};
 const common={repository:{full_name:repo},head_branch:'main',event:'push',run_attempt:1,status:'completed',conclusion:'success',created_at:'2026-12-03T04:53:00Z'};
 const gas={...common,id:47037902148,head_sha:'626e227f68ae1a1cdc2f8a7702f57670230c9e7a',workflow_id:429095272,path:'.github/workflows/native-receipt-helper.yml'};
 const worker={...common,id:47041979657,head_sha:'fddfbfbecba519544498da022c77b60d458e2d9e',workflow_id:428600337,path};
 const current={...common,id:123,head_sha:env.GITHUB_SHA,workflow_id:worker.workflow_id,path,status:'in_progress',conclusion:null};
 const makeJobs=(r,names,action,steps)=>({total_count:Object.keys(names).length,jobs:Object.entries(names).map(([name,conclusion])=>({name,conclusion,run_id:r.id,status:'completed',steps:name===action?steps.map((name,i)=>({name,status:'completed',conclusion:'success',number:i+1})):[]}))});
 const gj=makeJobs(gas,{check:'success',commitment:'success','provision-or-update':'success'},'provision-or-update',['Create only the approved standalone receipt helper']);
 const wj=makeJobs(worker,{'offline-safety':'success','quota-preflight':'skipped','receipt-discovery-key':'skipped','receipt-discovery':'skipped','manual-new-business-stage-only':'success'},'manual-new-business-stage-only',['Verify current main before any remote action','Verify current D1 daily reserve before ordinary stage update','Dedicated approved stage action']);
 const prs=[{state:'closed',merged_at:'2026-12-03T05:00:00Z',merge_commit_sha:env.GITHUB_SHA,base:{ref:'main',repo:{full_name:repo}},head:{ref:branch,repo:{full_name:repo}}}];
 const diff={status:'ahead',base_commit:{sha:worker.head_sha},merge_base_commit:{sha:worker.head_sha},behind_by:0,ahead_by:1,total_commits:1,commits:[{sha:env.GITHUB_SHA}]};
 const interval={total_count:2,workflow_runs:[current,worker]};
 const fetcher=async(url,opts)=>{assert.equal(opts.method,'GET');let value;if(url.includes('/pulls?'))value=prs;else if(url.includes('/compare/'))value=diff;else if(url.includes('/actions/workflows/'))value=interval;else if(url.includes('/'+gas.id+'/jobs?'))value=gj;else if(url.includes('/'+worker.id+'/jobs?'))value=wj;else if(url.endsWith('/'+gas.id))value=gas;else if(url.endsWith('/'+worker.id))value=worker;else throw Error('unexpected request');return {ok:true,redirected:false,headers:{get:()=>null},json:async()=>value};};
 const options={fetcher,token:'fictional-token-for-test-only'};
 const proof=await verifyCloseRollout(env,options);assert.equal(proof,env.GITHUB_SHA+':123');assert.ok(hasCloseRolloutProof({...env,ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_PROOF:proof}));assert.equal(hasCloseRolloutProof({...env,GITHUB_RUN_ID:'124',ZS_APP_STAGE_RECEIPT_CLOSE_ROLLOUT_PROOF:proof}),false);
 for(const bad of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_REF:'refs/heads/other'}])await assert.rejects(()=>verifyCloseRollout({...env,...bad},options),/NOT_PROVEN/);
 async function rejectsChange(obj,key,value){const old=obj[key];obj[key]=value;try{await assert.rejects(()=>verifyCloseRollout(env,options),/NOT_PROVEN/);}finally{obj[key]=old;}}
 await rejectsChange(prs[0],'merge_commit_sha','b'.repeat(40));
 await rejectsChange(gas,'conclusion','failure');await rejectsChange(worker,'run_attempt',2);
 await rejectsChange(wj.jobs.find(x=>x.name==='manual-new-business-stage-only'),'conclusion','skipped');
 await rejectsChange(wj.jobs.find(x=>x.name==='manual-new-business-stage-only').steps.at(-1),'conclusion','skipped');
 await rejectsChange(gj.jobs.find(x=>x.name==='provision-or-update'),'conclusion','skipped');
 await rejectsChange(diff,'status','diverged');await rejectsChange(interval,'total_count',3);
 await rejectsChange(current,'run_attempt',2);await rejectsChange(current,'head_sha','b'.repeat(40));
 console.log('Legacy close rollout proof: exact GAS/Worker deploy, unique approved merge and run, scope and intervening attempts fail closed PASS');
 const finDeploy=require('../scripts/finance-recovery-deployment.cjs'),{verifyFinanceRollout,hasFinanceRolloutProof}=require('../scripts/finance-recovery-rollout.cjs');
 const fbranch='fix/finance-recovery-activation-20261203',fenv={...env,ZS_APP_STAGE_FINANCE_RECOVERY:'20261203-finance-recovery-approved',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved'};delete fenv.ZS_APP_STAGE_RECEIPT_LEGACY_CLOSE;
 const fw={...worker,id:47057218094,head_sha:'57105a6f8cf3838ea16642ef2e54d4f9302d97ac'},fc={...current},fprs=[{...prs[0],head:{...prs[0].head,ref:fbranch}}],fdiff={...diff,base_commit:{sha:fw.head_sha},merge_base_commit:{sha:fw.head_sha}},finterval={...interval,workflow_runs:[fc,fw]};
 const fj=makeJobs(fw,{'offline-safety':'success','quota-preflight':'skipped','receipt-discovery-key':'skipped','receipt-discovery':'skipped','manual-new-business-stage-only':'success'},'manual-new-business-stage-only',['Verify current main before any remote action','Verify current D1 daily reserve before ordinary stage update','Dedicated approved stage action']);
 const ffetch=async(url,opts)=>{assert.equal(opts.method,'GET');let value;if(url.includes('/pulls?'))value=fprs;else if(url.includes('/compare/'))value=fdiff;else if(url.includes('/actions/workflows/'))value=finterval;else if(url.includes('/'+fw.id+'/jobs?'))value=fj;else if(url.endsWith('/'+fw.id))value=fw;else throw Error('unexpected request');return {ok:true,redirected:false,headers:{get:()=>null},json:async()=>value};};
 const foptions={fetcher:ffetch,token:'fictional-token-for-test-only'};
 const fproof=await verifyFinanceRollout(fenv,foptions);assert.equal(fproof,fenv.GITHUB_SHA+':123');
 const fapproved={...fenv,ZS_APP_STAGE_FINANCE_ROLLOUT_PROOF:fproof};
 assert.equal(hasFinanceRolloutProof(fapproved),true);assert.equal(finDeploy.financeActivationRequest(fapproved,'update-schedule'),true);
 assert.equal(finDeploy.financeActivationRequest({},'update-schedule'),false);
 assert.throws(()=>finDeploy.financeActivationRequest(fenv,'update-schedule'));
 for(const bad of [{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{ZS_APP_STAGE_RECEIPT_LEGACY_CLOSE:'other'},{ZS_APP_STAGE_FINANCE_ROLLOUT_PROOF:'wrong'}])assert.throws(()=>finDeploy.financeActivationRequest({...fapproved,...bad},'update-schedule'));
 async function financeReject(obj,key,value){const old=obj[key];obj[key]=value;try{await assert.rejects(()=>verifyFinanceRollout(fenv,foptions),/NOT_PROVEN/);}finally{obj[key]=old;}}
 await financeReject(fw,'id',47055372957);await financeReject(fw,'head_sha','68c989020866865ee26051406f5a242343aa4366');await financeReject(fj.jobs.find(x=>x.name==='manual-new-business-stage-only').steps[1],'conclusion','skipped');await financeReject(fw,'conclusion','failure');await financeReject(fw,'run_attempt',2);await financeReject(finterval,'total_count',3);await financeReject(fc,'head_sha','b'.repeat(40));await financeReject(fj.jobs.find(x=>x.name==='manual-new-business-stage-only'),'conclusion','skipped');
 await financeReject(fprs[0],'merge_commit_sha','b'.repeat(40));
 assert.equal(await finDeploy.inspectFinanceRecoveryGate({origin:'https://fixture.invalid'},async()=>({redirected:false,status:404}),false),true);
 assert.equal(await finDeploy.inspectFinanceRecoveryGate({origin:'https://fixture.invalid'},async()=>({redirected:false,status:401}),true),true);
 assert.equal(await finDeploy.inspectFinanceRecoveryGate({origin:'https://fixture.invalid'},async()=>({redirected:false,status:200}),true),false);
 console.log('Finance activation proof: dedicated first merge/run, prior actual Worker job success, intervening run refused, anonymous gate and scope PASS');
})().catch(e=>{console.error(e);process.exitCode=1;});
