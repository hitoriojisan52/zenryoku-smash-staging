'use strict';
const assert=require('node:assert/strict');
const {verifyVersion,validatePrior,inspect,prior,ackRecordId,ackResult,verifyReconciliationRecord,assertAcknowledgedRecoveryEvidence}=require('../scripts/app-native-production-ack-reconcile.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const id='12345678-1234-1234-1234-123456789012',db='87654321-1234-1234-1234-123456789012',from=Math.floor(prior.start/1000);
const plain={APP_NATIVE_BFF_ENABLED:'true',APP_NATIVE_BUSINESS_ENABLED:'false',APP_NATIVE_SETUP_ENABLED:'true',APP_NATIVE_BFF_ORIGIN:spec.origin,LINE_LOGIN_CHANNEL_ID:'1234567890',ZS_APP_PRODUCTION_REVISION:prior.revision,ZS_APP_PRODUCTION_SETUP_MODE:'active',ZS_APP_PRODUCTION_INITIALIZATION_ENABLED:'true',ZS_APP_PROD_INIT_FROM:String(from),ZS_APP_PROD_INIT_UNTIL:String(from+1800)};
const bindings=[{name:'APP_NATIVE_BFF_DB',type:'d1',id:db},...Object.entries(plain).map(([name,text])=>({name,type:'plain_text',text})),...['APP_NATIVE_LINE_CHANNEL_SECRET','APP_NATIVE_AUTH_KEY_HEX','APP_NATIVE_AUDIT_HMAC_KEY','PHASE39_BOOTSTRAP_KEY','PHASE39_BOOTSTRAP_SUB_SHA256'].map(name=>({name,type:'secret_text'})),{name:'ZS_APP_PROD_INIT_RATE',type:'ratelimit',namespace_id:'51701',simple:{limit:20,period:60}}];
const modules=[...['production-initialization-worker','production-initialization-auth','production-initialization-screen','production-rich-menu-tabs','production-rich-menu','production-line-messaging'].map(n=>'d1-staging/app-native/'+n+'.generated.mjs'),'d1-staging/app-native/example.mjs'].map(name=>({name,content_type:'application/javascript+module',content_base64:Buffer.from('example').toString('base64')}));
const v={id,number:1,urls:[],created_on:new Date(prior.start+1000).toISOString(),main_module:modules[0].name,compatibility_date:'2026-11-24',cache_options:{enabled:false},bindings,modules};
const result=verifyVersion(v,id,db,()=> 'example');assert.equal(result.originalModulesMatched,1);assert.equal(result.generatedModulesVerified,false);assert.equal(result.secretValuesVerified,false);assert.ok(!JSON.stringify(result).includes(id));assert.ok(!JSON.stringify(result).includes('1234567890'));
for(const change of [x=>x.urls.push('x'),x=>x.number=2,x=>x.created_on='2020-01-01',x=>x.bindings.find(b=>b.name==='APP_NATIVE_BUSINESS_ENABLED').text='true',x=>x.bindings.find(b=>b.name==='APP_NATIVE_BFF_DB').id=id,x=>x.modules.pop(),x=>x.modules[0].name='../../x.mjs',x=>x.modules.at(-1).content_base64=Buffer.from('changed').toString('base64')]){
 const x=structuredClone(v);change(x);assert.throws(()=>verifyVersion(x,id,db,()=> 'example'));
}
assert.throws(()=>validatePrior({},{}),/PRIOR_RUN/);
const c={id:ackRecordId,issue_url:'https://api.github.com/repos/hitoriojisan52/zenryoku-smash-staging/issues/517',author_association:'OWNER',user:{id:357278270,login:'hitoriojisan52',type:'User'},created_at:'2026-12-04T12:11:01Z',updated_at:'2026-12-04T12:11:01Z',body:JSON.stringify(ackResult)};
const r={id:ackResult.reconciliationRun,workflow_id:438950509,run_number:321,run_attempt:1,head_sha:'3786157e10dbeb8ab94629f637685bb8b1319cdd',head_branch:'main',event:'issue_comment',display_title:'ZS preflight reconcile request 7411018613',status:'completed',conclusion:'success',actor:{id:357278270},repository:{id:1459765623},head_repository:{id:1459765623},path:'.github/workflows/app-native-production-initialization-preflight.yml',updated_at:'2026-12-04T12:08:28Z'};
const jobs={total_count:4,jobs:[{id:145035792562,name:'ack_reconciliation',run_id:r.id,head_sha:r.head_sha,status:'completed',conclusion:'success',steps:[{name:'Reconcile acknowledged version (GET only)',conclusion:'success'}]},...[1,2,3].map(id=>({id,run_id:r.id,status:'completed',conclusion:'skipped'}))]};
assert.equal(verifyReconciliationRecord(c,r,jobs),true);
assert.throws(()=>verifyReconciliationRecord({...c,body:'changed'},r,jobs),/RECOVERY_RECORD/);
assert.throws(()=>verifyReconciliationRecord(c,{...r,conclusion:'failure'},jobs),/RECOVERY_READ_RUN/);
assert.throws(()=>verifyReconciliationRecord(c,r,{...jobs,total_count:1}),/RECOVERY_READ_JOB/);
assert.throws(()=>assertAcknowledgedRecoveryEvidence(ackResult,{},Date.now()),/RECOVERY_PROOF/);
(async()=>{let calls=0;await assert.rejects(inspect({env:{},req:{},proveMain:async()=>true,fetcher:async()=>{calls++}}),/CONFIG/);assert.equal(calls,0);console.log('Production ACK reconciliation: fixed binding, source, window, redaction and refusal checks PASS (offline only)')})().catch(e=>{console.error(e);process.exitCode=1});
