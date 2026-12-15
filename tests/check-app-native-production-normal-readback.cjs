'use strict';
const assert=require('node:assert/strict');
const {safeFailureCode,versionChecks,supplementalChecks,allMatch,checkBindings,authorization,run,packageDigest,packageBytes,expectedTag}=require('../scripts/app-native-production-normal-readback.cjs');
for(const code of ['PRODUCTION_1121_READBACK_NO_GO_VERSION','PRODUCTION_1121_READBACK_NO_GO_HTTP_SCOPE','PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_ENTRY_1121_READBACK','PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_ENTRY_1121_BINDINGS','PRODUCTION_VERSION_RESET_NO_GO_REST_READ_FAILED','ZS_APP_STAGE_QUOTA_PREFLIGHT_UNKNOWN'])assert.equal(safeFailureCode(new Error(code)),code);
for(const msg of ['PRODUCTION_1121_READBACK_NO_GO_UNLISTED','PRODUCTION_1121_READBACK_NO_GO_VERSION https://example.invalid/token','PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_ENTRY_1121_READBACK private','token=secret','PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_ENTRY_1121_UNLISTED'])assert.equal(safeFailureCode(new Error(msg)),'PRODUCTION_NORMAL_READBACK_NO_GO_UNKNOWN');
const {bindingPlan,moduleName,pdfConfig,expectedRetained}=require('../scripts/app-native-production-normal-package.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',v={id,number:5,urls:[],created_on:'2026-12-05T18:44:06Z',main_module:moduleName,compatibility_date:'2026-11-24',cache_options:{enabled:false},annotations:{'workers/tag':expectedTag},modules:[{name:moduleName,content_type:'application/javascript+module',content_base64:Buffer.from('fixture').toString('base64')}],assets:{config:pdfConfig}};
const ok=versionChecks(v,id);
assert.equal(ok.codeDigest,'mismatch');assert.equal(allMatch(ok),false);
assert.ok(Object.entries(ok).every(([k,s])=>k==='codeDigest'||s==='match'));
assert.equal(versionChecks({...v,assets:undefined},id).assetConfig,'missing');
assert.equal(versionChecks({...v,assets:{config:{...pdfConfig,run_worker_first:false}}},id).workerFirst,'mismatch');
assert.equal(versionChecks({...v,assets:{config:{...pdfConfig,run_worker_first:['/*']}}},id).workerFirst,'match');
assert.equal(versionChecks({...v,annotations:{}},id).annotation,'mismatch');
assert.equal(versionChecks({...v,created_on:'2026-12-05T18:44:13Z'},id).created,'mismatch');
assert.equal(versionChecks({...v,modules:[]},id).moduleCount,'mismatch');
assert.equal(versionChecks({...v,urls:['hidden']},id).urls,'mismatch');
assert.equal(supplementalChecks({id,number:5,resources:{bindings:[]}},id).bindings,'present');
const expected=bindingPlan({...input,revision:'ca139eefffd46684d16ec16eea7ea3161577e142'},{seed:'s'.repeat(64),lineSecret:'l'.repeat(32),lastAccessSchemaVerified:true}).bindings.map(b=>b.type==='secret_text'?{name:b.name,type:b.type}:b).concat(expectedRetained.map(name=>({name,type:'secret_text'})));
const settings={bindings:expected,compatibility_date:'2026-11-24'},secrets=expected.filter(b=>b.type==='secret_text');
assert.equal(allMatch(checkBindings(input,expected,settings,secrets)),true);
assert.equal(checkBindings(input,expected,{...settings,bindings:expected.map(b=>b.name==='ZS_APP_PRODUCTION_RELEASE_ENABLED'?{...b,text:'true'}:b)},secrets).settingsBindings,'mismatch');
assert.equal(checkBindings(input,expected,settings,secrets.slice(1)).versionBindings,'mismatch');
assert.equal(checkBindings(input,undefined,settings,secrets).versionBindings,'missing');
assert.doesNotMatch(JSON.stringify(ok),/fixture|content_base64/);
(async()=>{
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,revision='a'.repeat(40),priorRun=47555261014,runId=90000001,runNumber=3,permitId=90000002,workflowId=441800248,workflow='.github/workflows/app-native-production-normal-readback.yml';
 const now=Date.parse('2026-12-05T18:55:00Z'),created='2026-12-05T18:54:00Z';
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'diagnose',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'x'.repeat(32)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId)},ref:'main'};
 const p={id:priorRun,workflow_id:442113753,run_number:4,run_attempt:1,head_sha:'ca139eefffd46684d16ec16eea7ea3161577e142',head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'failure',actor:{id:ownerId},repository:{id:repositoryId},updated_at:'2026-12-05T18:44:12Z'};
 const r={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},repository:{id:repositoryId},head_repository:{id:repositoryId}};
 const permit={kind:'zs-prod-normal-readback-permit-v1',approvalRecord:7439382763,priorRun,failureRecord:7443395665,packageDigest,revision,workflowId,runNumber,targetHash:require('../scripts/app-native-production-version-reset.cjs').targetHash,validUntil:'2026-12-05T19:30:00.000Z'};
 const c={id:permitId,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:created,updated_at:created,body:JSON.stringify(permit)};
 const a={...c,id:7439382763,created_at:'2026-12-05T14:15:00Z',updated_at:'2026-12-05T14:15:00Z',body:'GEN129の通常稼働版の開発・検証・品質改善・成果保存、および安全条件成立後の本番非公開配備を承認します。'};
 const e={...c,id:7443395665,created_at:'2026-12-05T18:45:00Z',updated_at:'2026-12-05T18:45:00Z',body:'CLOSED_UPLOAD_ACK_NOT_FINAL HTTP200 PRODUCTION_NORMAL_DEPLOYMENT_NO_GO_VERSION_READBACK'};
 let prior=p,current=r,record=c,approval=a;
 const fetcher=async(u,o)=>{
  assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const v=u.endsWith('/issues/comments/'+permitId)?record:u.endsWith('/issues/comments/7439382763')?approval:u.endsWith('/issues/comments/7443395665')?e:u.endsWith('/actions/runs/'+runId)?current:u.endsWith('/actions/runs/'+priorRun)?prior:u.endsWith('/actions/workflows/app-native-production-normal-readback.yml')?{id:workflowId,path:workflow,state:'active'}:null;
  assert.ok(v);return new Response(JSON.stringify(v),{status:200});
 };
 const make=()=>authorization({env,event,proveMain:async()=>true,fetcher,clock:()=>now});
 assert.equal(await (await make())(),true);
 approval={...a,updated_at:'2026-12-05T14:48:00Z'};await assert.rejects(async()=> (await make())(),/APPROVAL/);approval=a;
 prior={...p,conclusion:'success'};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 record={...c,body:JSON.stringify({...permit,kind:'zs-prod-registration-evidence-permit-v1',approvalRecord:7437364241,priorRun:47525230071})};await assert.rejects(async()=> (await make())(),/PERMIT/);record=c;
 prior={...p,run_number:10};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 current={...r,workflow_id:441800249};await assert.rejects(async()=> (await make())(),/NO_GO_RUN/);current=r;
 for(const change of [{approvalRecord:7434499974},{priorRun:47496201417},{runNumber:runNumber-1},{revision:'b'.repeat(40)},{validUntil:'2026-12-05T13:49:00.000Z'}]){
  record={...c,body:JSON.stringify({...permit,...change})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 }
 record=c;const authorize=await make();assert.equal(await authorize(),true);
 record={...c,body:JSON.stringify({...permit,validUntil:'2026-12-05T19:31:00.000Z'})};await assert.rejects(()=>authorize(),/PERMIT/);

  record={...c,body:JSON.stringify({...permit,kind:'zs-prod-upload-diagnostic-permit-v1'})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 record=c;const a2=await make();assert.throws(()=>a2.assertLocal(),/LOCAL_PROOF/);await a2();assert.equal(a2.assertLocal(),true);
 

 await assert.rejects(()=>run({env:{},authorize:async()=>true,fetcher:async()=>{throw Error('unreachable')}}),/CONFIG/);
 console.log('GEN133 exact readback field diagnostics, binding drift, owner-only read permit PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
