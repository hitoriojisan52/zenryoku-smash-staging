'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),path=require('node:path');
const {createHash}=require('node:crypto');
const live=require('../scripts/app-native-production-normal-execution.cjs');
const {versionHash,targetHash}=require('../scripts/app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('../scripts/app-native-production-initialization-package.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,workflowId=442113753;
const workflow='.github/workflows/app-native-production-normal-closed.yml';
const v14={
 applicationRevision:'b6ea18d1559bbc2f4342a0fa9e686947072fbb7c',previousProductionRevision:'ff560791bba6e1bfb81ba0072b078c9dd2845b39',
 priorRevision:'7147b37f4ad6320e75c633fa38dbf4849846ea18',
 priorVersionHash:'918663fb291fe7ee502bb6d0963f5b14022c03bd065e818c8702dbdc7ac24e8f',
 priorDeploymentHash:'43c0771a728e71eccc3b5d1fa7cb2d4cecfdb3f0d015ed2aa89427eb6d867cc9',
 priorPackageDigest:'bdecf8dd9d05d62e072b0e0a8e7bc3630a5bb48c17b0cb0bafc25741a0575e7b',
 assetDigest:'4294323b33e76357087687305fc112113b5ab0e709368236bb3511caf81d2a99',
 activeNumber:14,versionCount:13,deploymentCount:12,priorTagPrefix:'zs-entry-offline-'
};
function controls(scope,operation,clock,fault,source={},connected=false){
 const {applicationRevision,previousProductionRevision}=scope,revision=scope.revision??applicationRevision,extended=scope.miniappLinkTransition!==undefined,
  runId=extended?51070000001:90000101,runNumber=extended?(operation==='v16_ordinary_rollback'?74:73):61,
  permitId=extended?7953000002:90000102,approvalId=extended?7953000003:90000103;
 const previousRun=runNumber-1;
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',
  GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,
  GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),
  GITHUB_SHA:revision,ZS_APP_PROD_EXPECTED_SHA:revision,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'fixture-github-token-only'};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId),...(connected?{v14_match_operation:operation}:{ordinary_public_update:'true'})},ref:'main'};
 const scopeFields={...scope,...source,revision,workflowId,runNumber:fault==='replayed-run'?runNumber-1:runNumber,targetHash:scope.targetHash??targetHash};
 const kind=operation==='v16_ordinary_resume'?'zs-prod-v16-ordinary-resume':operation==='v16_ordinary'?'zs-prod-v16-ordinary-retain':operation==='v16_ordinary_rollback'?'zs-prod-v16-ordinary-retain-rollback':operation.startsWith('v16_')?'zs-prod-1121-v16-'+operation.slice(4):(connected?'zs-prod-1091-v14-':'zs-prod-1091-offline-v14-')+operation,at=clock(),iso=ms=>new Date(at+ms).toISOString();
 const person={id:ownerId,login:owner,type:'User'};
 const comment=(id,body,created_at)=>({id,body:JSON.stringify(body),created_at,updated_at:created_at,author_association:'OWNER',user:fault==='other-owner'?{...person,id:123}:person,issue_url:'https://api.github.com/repos/'+repo+'/issues/517'});
 const run={id:runId,run_number:runNumber,run_attempt:1,workflow_id:workflowId,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:person,triggering_actor:fault==='other-executor'?{...person,id:123}:person,repository:{id:repositoryId,full_name:repo},head_repository:{id:repositoryId},created_at:iso(-100)};
 const records={
  ['/issues/comments/'+permitId]:comment(permitId,{...scopeFields,kind:kind+'-permit-v1',approvalRecord:approvalId,validUntil:iso(fault==='expired'?-1:600000)},iso(-200)),
  ['/issues/comments/'+approvalId]:comment(approvalId,{...scopeFields,kind:kind+'-approval-v1'},iso(-300)),
  ['/actions/runs/'+runId]:run,
  '/branches/production':{protected:fault!=='unprotected',commit:{sha:fault==='ref-drift'?'e'.repeat(40):previousProductionRevision}}
 };
 if(['rollback','v16_rollback','v16_ordinary_rollback'].includes(operation)){
  records['/actions/runs/'+source.sourceRunId]={...run,id:source.sourceRunId,run_number:previousRun,head_sha:source.sourceExecutionRevision??revision,created_at:iso(-900),updated_at:iso(-380),path:fault==='other-source-workflow'?workflow+'.other':workflow,status:'completed',conclusion:source.sourceConclusion};
  records['/actions/jobs/'+source.sourceJobId]={id:source.sourceJobId,run_id:source.sourceRunId,run_attempt:1,name:'deploy_closed',status:'completed',
   conclusion:fault==='failed-source'?'failure':source.sourceConclusion,head_sha:source.sourceExecutionRevision??revision,started_at:iso(-800),completed_at:iso(-400)};
 }
 // The real authorization code verifies the four independently pinned
 // historical receipts, including the first successful V20 and V23.
 const historyLogs={};
 if(extended){
  const schemaPath='.github/workflows/app-native-production-last-access-schema.yml',lp=require('../scripts/app-native-production-participation-lock-schema.cjs').participationLockPlan(),pp=require('../scripts/app-native-production-parking-schema.cjs').parkingSchemaPlan(),re=require('../scripts/app-native-production-receipt-schema-execution.cjs');
  const lock={revision:'91f4c9b56c940450ea66158085865af4da8cb3c5',runId:50292051683,jobId:155124657389,runNumber:77},parking=require('../scripts/app-native-production-parking-release-catalog.cjs').addition,
    lold=re.lock.scopeFor(lock.revision,lock.runNumber),pold=re.parking.scopeFor(parking.revision,parking.runNumber);
  const v20={revision:'69c2e9a4440ca7ffc4bf0bf184baf47517d657b8',runId:50300805785,jobId:155155267708,runNumber:68,versionHash:'9092a9671d479e3d0cbaaaa629b46d08989f3ff5d1ed7cbb2815904f2bfce284',deploymentHash:'7ef304406e84540e314a1a3cc7c70c776f91949c30a7baedc1a40db7af866dc1',packageDigest:'c714698dc61e8403440ad3744d196e4dc56338c0ff477a74bbf5b05b12dfb152',assetDigest:v14.assetDigest},
   v23={revision:'ad998faa210267ba633f6c2b0c9ac0c9c4462c99',runId:50832573683,jobId:156885240645,runNumber:71,versionHash:'68111ca748e4467177ab5bbf7a948f2c7aa0f343bbef136fe53f2399878737fe',deploymentHash:'29a3d853a9ca1c74c5fa0ee0060dd24a02e78f900031f979c5c01777fc84e754',packageDigest:'224a2e57e8ec9be5b369ff419695a4c23fe37ae0dae06f6a4dbd2f098e57a806',assetDigest:v14.assetDigest};
  function receipt(v,name,isSchema,lines){
   const started=iso(-1000000),ended=iso(-990000);
   records['/actions/runs/'+v.runId]={...run,id:v.runId,run_number:v.runNumber,workflow_id:isSchema?442091881:workflowId,head_sha:v.revision,path:isSchema?schemaPath:workflow,status:'completed',conclusion:'success',created_at:iso(-1001000),updated_at:iso(-989000)};
   records['/actions/jobs/'+v.jobId]={id:v.jobId,run_id:v.runId,run_attempt:1,head_sha:v.revision,name,status:'completed',conclusion:'success',started_at:started,completed_at:ended};
   historyLogs[v.jobId]=lines.join('\n');
  }
  const repairFiles=['scripts/app-native-production-normal-execution.cjs','tests/check-app-native-production-participation-lock-schema.cjs','docs/ACTIVE_TASK.md'];
  records['/compare/'+lock.revision+'...'+v20.revision]={status:'ahead',behind_by:0,ahead_by:1,total_commits:1,base_commit:{sha:lock.revision},merge_base_commit:{sha:lock.revision},commits:[{sha:v20.revision}],files:repairFiles.map(filename=>({filename,status:'modified'}))};
  const lpfx='PRODUCTION_PARTICIPATION_LOCK_SCHEMA_PHASE ';
  receipt(lock,'prepare_participation_lock_schema',true,[lpfx+'RECOVERY_POINT_VERIFIED '+JSON.stringify({activeVersion:lold.activeVersion,activeRevision:lold.activeRevision,activeVersionHash:lold.activeVersionHash,activeDeploymentHash:lold.activeDeploymentHash,catalogDigest:lold.beforeDigest,planDigest:lold.planDigest,bookmarkDigest:'a'.repeat(64)}),lpfx+'DDL_INTENT {}','PRODUCTION_PARTICIPATION_LOCK_SCHEMA_RESULT '+JSON.stringify({state:'participation-lock-schema-verified',activeVersion:19,applicationRevision:'8d7ae6622c831c98bdd322ccdbbd55a1a1672c51',planDigest:lp.digest,beforeDigest:lp.beforeDigest,afterDigest:lp.afterDigest,rowsRead:200,rowsWritten:0,ddlBatches:1,defaultOff:true,existingPracticesAndAttendancesPreserved:true,bookmarkVerified:true,workerInvocations:0,deploymentPosts:0,retryAllowed:false,apiCalls:30})]);
  const pkfx='PRODUCTION_PARKING_SCHEMA_PHASE ';
  receipt(parking,'prepare_parking_schema',true,[pkfx+'RECOVERY_POINT_VERIFIED {}',pkfx+'DDL_INTENT {}',pkfx+'DDL_ACK_NOT_FINAL {}','PRODUCTION_PARKING_SCHEMA_RESULT '+JSON.stringify({state:'parking-schema-verified',activeVersion:parking.activeVersion,activeRevision:parking.activeRevision,planDigest:pp.digest,beforeDigest:pp.beforeDigest,afterDigest:pp.afterDigest,ddlBatches:1,defaultOff:true,parkingRequests:0,existingPracticesAndAttendancesPreserved:true,bookmarkVerified:true,workerInvocations:0,deploymentPosts:0,retryAllowed:false})]);
  for(const [v,old,version] of [[v20,lold,20],[v23,pold,23]]){
   const pf='PRODUCTION_NORMAL_EXECUTION_PHASE ',base={sourceVersionHash:old.activeVersionHash,sourceDeploymentHash:old.activeDeploymentHash,packageDigest:v.packageDigest,assetDigest:v.assetDigest,activationAt:scope.activationAt};
   receipt(v,'deploy_closed',false,[pf+'PUBLIC_UPLOAD_INTENT '+JSON.stringify({...base,intentAt:at-999000}),pf+'PUBLIC_UPLOAD_ACK_NOT_FINAL '+JSON.stringify({digest:v.versionHash}),pf+'V16_ORDINARY_DEPLOY_AUTHORIZED '+JSON.stringify({...base,runId:v.runId,executionRevision:v.revision,applicationRevision:v.revision,createdVersionHash:v.versionHash,intentAt:at-995000}),pf+'PUBLIC_DEPLOY_ACK_NOT_FINAL '+JSON.stringify({digest:v.deploymentHash}),'PRODUCTION_1121_V16_RESULT '+JSON.stringify({state:'entry-1121-retain-update-verified',activeVersion:version,revision:v.revision,executionRevision:v.revision,sourceRevision:old.activeRevision,versionHash:v.versionHash,deploymentHash:v.deploymentHash,packageDigest:v.packageDigest,assetDigest:v.assetDigest,activationAt:scope.activationAt,versionCount:version-1,deploymentCount:version-2,surfaceConfigurationVerified:true,schemaPreserved:true,healthVerified:true,nrRefreshEnabled:true,unauthenticatedRefused:true,cronConfigured:true,cronCount:3,versionUploads:1,deploymentPosts:1,configurationWrites:0,rowsWritten:0,retryAllowed:false})]);
  }
  if(fault==='oversized')records['/issues/comments/'+permitId].body+=' '.repeat(3073);
  if(fault==='extra-field'){const o=JSON.parse(records['/issues/comments/'+permitId].body);o.extra='not authorized';records['/issues/comments/'+permitId].body=JSON.stringify(o);}
 }
 const resuming=operation==='v16_ordinary_resume'||operation==='v16_ordinary_rollback'&&source.resumeApprovalId!==undefined;
 let uploadLog=null,resumeLog=null;
 if(resuming){
  const f=Object.fromEntries(['uploadRunId','uploadJobId','uploadApprovalId','uploadPermitId','createdVersionHash','sourcePackageDigest','sourcePackageBytes'].map(k=>[k,source[k]]));
  const uploadNumber=operation==='v16_ordinary_resume'&&fault!=='intervening-run'?previousRun:previousRun-1;
  const old={...scope,revision:applicationRevision,workflowId,runNumber:uploadNumber,targetHash:scope.targetHash??targetHash};
  records['/actions/runs/'+f.uploadRunId]={...run,id:f.uploadRunId,run_number:uploadNumber,head_sha:applicationRevision,created_at:iso(-720000),updated_at:iso(-700000),status:'completed',conclusion:fault==='upload-run-success'?'success':'failure'};
  records['/actions/jobs/'+f.uploadJobId]={id:f.uploadJobId,run_id:f.uploadRunId,run_attempt:fault==='upload-retry'?2:1,head_sha:applicationRevision,name:'deploy_closed',status:'completed',conclusion:'failure',started_at:iso(-710000),completed_at:iso(-700100)};
  records['/issues/comments/'+f.uploadApprovalId]=comment(f.uploadApprovalId,{...old,kind:'zs-prod-v16-ordinary-retain-approval-v1'},iso(-730000));
  records['/issues/comments/'+f.uploadPermitId]=comment(f.uploadPermitId,{...old,kind:'zs-prod-v16-ordinary-retain-permit-v1',approvalRecord:f.uploadApprovalId,validUntil:iso(-600000)},iso(-725000));
  if(fault==='upload-edited')records['/issues/comments/'+f.uploadPermitId].updated_at=iso(-724999);
  if(fault==='upload-wrong-approval')records['/issues/comments/'+f.uploadApprovalId].body=JSON.stringify({...old,kind:'zs-prod-v16-ordinary-retain-approval-v1',priorRevision:'0'.repeat(40)});
  const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE ',base={sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:f.sourcePackageDigest,assetDigest:scope.assetDigest};
  const line=(n,v)=>prefix+n+' '+JSON.stringify(v),intentAt=at-705000;
  uploadLog=[line('PUBLIC_PACKAGE_VERIFIED',{revision:applicationRevision,packageDigest:f.sourcePackageDigest,assetDigest:scope.assetDigest,bytes:f.sourcePackageBytes}),
   line('PUBLIC_UPLOAD_INTENT',{...base,intentAt,activationAt:scope.activationAt}),line('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:fault==='upload-wrong-ack'?'0'.repeat(64):f.createdVersionHash}),
   line('MUTATION_RATE_SHAPE',{state:'service-only',policies:1,globalPresent:false,withinReserve:false,reason:'policy-validation-failed',checks:[{scope:'service',remaining:179999,resetSeconds:0,quota:180000,windowSeconds:300,requiredReserve:2,reasons:fault==='upload-quota-reason'?['remaining-below-reserve']:['reset-not-positive']}]}),
   line('PUBLIC_STOP_NO_RETRY',{phase:'UPLOAD',mutationAttempts:1,retryAllowed:false}),'PRODUCTION_NORMAL_EXECUTION_NO_GO_REST_POLICY_RESERVE'];
  // #64: stderr NO_GO was captured ahead of stdout STOP, after the rate observation.
  if(fault==='masked-log-error-first')uploadLog.splice(4,0,uploadLog.pop());
  if(fault==='upload-error-before-rate')uploadLog.splice(3,0,uploadLog.pop());
  if(fault==='upload-duplicate-error')uploadLog.push(uploadLog.at(-1));
  uploadLog=uploadLog.join('\n');
  if(['masked-log','masked-log-error-first','masked-log-bad'].includes(fault))uploadLog=uploadLog.replace(/[{}]/g,'***');
  if(fault==='masked-log-bad')uploadLog=uploadLog.replace('"remaining":179999','"remaining":***');
  if(fault==='upload-deploy-intent')uploadLog+='\n'+line('PUBLIC_DEPLOY_INTENT',{...base,intentAt:at-704000,activationAt:scope.activationAt});
  if(operation==='v16_ordinary_rollback'){
   const resumed={...scope,revision:source.sourceExecutionRevision,workflowId,runNumber:previousRun,targetHash:scope.targetHash??targetHash,...f};
   records['/issues/comments/'+source.resumeApprovalId]=comment(source.resumeApprovalId,{...resumed,kind:'zs-prod-v16-ordinary-resume-approval-v1'},iso(-1200));
   records['/issues/comments/'+source.resumePermitId]=comment(source.resumePermitId,{...resumed,kind:'zs-prod-v16-ordinary-resume-permit-v1',approvalRecord:source.resumeApprovalId,validUntil:iso(500000)},iso(-1100));
   resumeLog=[line('PUBLIC_EXISTING_VERSION_VERIFIED',{versionHash:f.createdVersionHash,packageDigest:f.sourcePackageDigest,assetDigest:scope.assetDigest}),line('PUBLIC_DEPLOY_INTENT',{...base,intentAt:at-750,activationAt:scope.activationAt}),line('V16_ORDINARY_DEPLOY_AUTHORIZED',{runId:source.sourceRunId,executionRevision:source.sourceExecutionRevision,applicationRevision,...base,createdVersionHash:f.createdVersionHash,activationAt:scope.activationAt,intentAt:at-700}),line('PUBLIC_DEPLOY_ACK_NOT_FINAL',{digest:fault==='resume-wrong-ack'?'0'.repeat(64):source.sourceDeploymentHash})].join('\n');
   if(fault==='resume-upload-intent')resumeLog+='\n'+line('PUBLIC_UPLOAD_INTENT',{...base,intentAt:at-760,activationAt:scope.activationAt});
  }
 }
 if(connected){
  const names=['offline','deploy_closed','deploy_production_candidate','prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface'];
  const name='app-native-business-production',environmentId=9199,reviewer={type:'User',reviewer:person};
  records['/environments/'+name]={id:environmentId,name,can_admins_bypass:fault==='environment-bypass',deployment_branch_policy:{protected_branches:false,custom_branch_policies:true},
   protection_rules:[{type:'branch_policy'},{type:'required_reviewers',prevent_self_review:false,reviewers:[reviewer]}]};
  records['/environments/'+name+'/deployment-branch-policies']={total_count:2,branch_policies:['main','production'].map(name=>({type:'branch',name}))};
  records['/actions/runs/'+runId+'/approvals']=fault==='no-review'?[]:[{user:person,state:'approved',environments:[{id:environmentId,name}]}];
  records['/actions/runs/'+runId+'/jobs?per_page=100']={total_count:names.length,jobs:names.map(name=>({name,run_id:runId,run_attempt:1,head_sha:revision,
   status:name==='deploy_closed'||fault==='parallel'&&name==='prepare_line_menu'?'in_progress':'completed',conclusion:name==='deploy_closed'?null:name==='offline'?'success':'skipped'}))};
 }
 let main=true;
 return {permitBody:records['/issues/comments/'+permitId].body,options:{env,event,clock,proveMain:async sha=>main&&sha===revision,fetcher:async url=>{
   for(const [id,log] of Object.entries(historyLogs)){
    if(url.endsWith('/actions/jobs/'+id+'/logs'))return new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/history-'+id}});
    if(url==='https://fixture.actions.githubusercontent.com/history-'+id)return new Response(log);
   }
   if(resuming){
    if(url==='https://fixture.actions.githubusercontent.com/upload')return new Response(uploadLog);
    if(url.endsWith('/actions/jobs/'+source.uploadJobId+'/logs'))return new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/upload'}});
    if(resumeLog&&url==='https://fixture.actions.githubusercontent.com/source')return new Response(resumeLog);
   }
   if(connected&&['v16_rollback','v16_ordinary_rollback'].includes(operation)){
    if(url==='https://fixture.actions.githubusercontent.com/source'){
     const base={sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:source.sourcePackageDigest,assetDigest:scope.assetDigest};
     const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE ';
     const lines=[prefix+'PUBLIC_UPLOAD_INTENT '+JSON.stringify({...base,intentAt:at-760,activationAt:scope.activationAt}),prefix+'PUBLIC_UPLOAD_ACK_NOT_FINAL '+JSON.stringify({digest:source.sourceVersionHash}),prefix+(operation==='v16_ordinary_rollback'?'V16_ORDINARY_DEPLOY_AUTHORIZED ':'V16_MATCH_DEPLOY_AUTHORIZED ')+JSON.stringify({runId:source.sourceRunId,executionRevision:source.sourceExecutionRevision,applicationRevision,...base,createdVersionHash:source.sourceVersionHash,activationAt:scope.activationAt,intentAt:at-700}),prefix+'PUBLIC_DEPLOY_ACK_NOT_FINAL '+JSON.stringify({digest:fault==='wrong-ack'?'0'.repeat(64):source.sourceDeploymentHash})];
     return new Response(fault==='no-intent'?'wrong source':lines.join('\n'));
    }
    if(url.endsWith('/actions/jobs/'+source.sourceJobId+'/logs'))return new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/source'}});
   }
   if(connected&&operation==='rollback'){
   if(url==='https://fixture.actions.githubusercontent.com/source')return new Response(fault==='no-intent'?'wrong source':
    'PRODUCTION_NORMAL_EXECUTION_PHASE V14_MATCH_DEPLOY_AUTHORIZED '+JSON.stringify({
     runId:source.sourceRunId,executionRevision:source.sourceExecutionRevision,applicationRevision,sourceVersionHash:scope.priorVersionHash,
     sourceDeploymentHash:scope.priorDeploymentHash,createdVersionHash:source.sourceVersionHash,packageDigest:source.sourcePackageDigest,
     assetDigest:scope.assetDigest,intentAt:at-700})+(fault==='wrong-ack'?'\nPRODUCTION_NORMAL_EXECUTION_PHASE PUBLIC_DEPLOY_ACK_NOT_FINAL '+JSON.stringify({digest:'0'.repeat(64)}):''));
   if(url.endsWith('/actions/jobs/'+source.sourceJobId+'/logs'))return new Response(null,{status:302,headers:{location:'https://fixture.actions.githubusercontent.com/source'}});
  }
  const u=new URL(url),key=u.pathname.slice(('/repos/'+repo).length)+u.search;
  assert.ok(Object.hasOwn(records,key),key);return Response.json(records[key]);
 }}, mainChanged:()=>{main=false}};
}
function emulator(pins){
 // The real fixed SHA/hash tests run against the unmodified production pins.
 // Replace only target/pins to give the fixture verifiable hash preimages.
 const filename=require.resolve('../scripts/app-native-production-normal-execution.cjs');
 const code=fs.readFileSync(filename,'utf8'),pattern=/const offlineV14MatchPins=Object\.freeze\(\{[\s\S]*?\n\}\);/;
 assert.match(code,pattern);
 const mod=new Module(filename,module);mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));
 const load=mod.require.bind(mod);
 mod.require=name=>name==='./app-native-production-version-reset.cjs'?{...load(name),targetHash:pins.targetHash}:load(name);
 mod._compile(code.replace(pattern,'const offlineV14MatchPins=Object.freeze('+JSON.stringify(pins)+');'),filename);
 return mod.exports;
}
module.exports=async function testV14MatchPreparation({input,workerId,pack,before,created,after,rolled,pins,vi,di,deps}){
 const fixedClock=()=>Date.parse('2026-12-14T05:00:00Z');
 const approval=controls(v14,'update',fixedClock);
 const proven=await live.offlineV14MatchAuthorization(approval.options,'update');
 assert.equal(await proven(),true);
 assert.equal(proven.assertLocal(),true);
 approval.mainChanged();await assert.rejects(proven,/MAIN_CHANGED/);await assert.rejects(proven,/TERMINAL/);
 for(const fault of [null,'expired','replayed-run','other-owner','other-executor','ref-drift','unprotected','environment-bypass','no-review','parallel']){
  const {options}=controls({...v14,revision:'f'.repeat(40)},'update',fixedClock,fault,{},true);
  const authorize=await live.connectedV14MatchAuthorization(options);
  if(fault)await assert.rejects(authorize);
  else{
   assert.equal(await authorize(),true);
   await assert.rejects(()=>live.publicOrdinaryAuthorization(options),/ORDINARY_MODE/);
  }
 }
 // Exact #1121 V15/accepted app pins and separate structured permit.
 const v16={...v14,applicationRevision:'8ba56194bc7d87e05bd2fb8e836c44bb78d9de25',priorRevision:v14.applicationRevision,
  priorVersionHash:'25e4635b053f15a5b3f9eccf5c67c7b05ac066037530080007fbfbdc8186afc6',
  priorDeploymentHash:'7e0353d1641e57c563295e426563aa7b3c0ebfb8e56dec64f2a4384c099bb4f5',
  priorPackageDigest:'38b8a9e886a86126585a0b75162f5bf52425d716c15bc76c8fb9622ae8a0061a',
  activeNumber:15,versionCount:14,deploymentCount:13,activationAt:'2026-12-14T15:00:00.000Z'};
 for(const fault of [null,'expired','replayed-run','other-owner','other-executor','ref-drift','unprotected','environment-bypass','no-review','parallel']){
  const {options}=controls({...v16,revision:'f'.repeat(40)},'v16_update',fixedClock,fault,{},true);
  const authorize=await live.connectedV14MatchAuthorization(options);
  if(fault)await assert.rejects(authorize);else assert.equal(await authorize(),true);
 }
 for(const patch of [{activationAt:'2026-12-13T15:00:00.000Z'},{applicationRevision:v14.applicationRevision},{priorVersionHash:v14.priorVersionHash}]){
  const {options}=controls({...v16,...patch,revision:'f'.repeat(40)},'v16_update',fixedClock,null,{},true);
  await assert.rejects(await live.connectedV14MatchAuthorization(options));
 }
 const source16={runId:90000100,executionRevision:'d'.repeat(40),applicationRevision:v16.applicationRevision,sourceVersionHash:v16.priorVersionHash,sourceDeploymentHash:v16.priorDeploymentHash,createdVersionHash:'1'.repeat(64),packageDigest:'2'.repeat(64),assetDigest:v16.assetDigest,activationAt:v16.activationAt};
 const start16=fixedClock(),up16=start16+100,dep16=start16+200,end16=start16+300,ack16='3'.repeat(64),prefix16='PRODUCTION_NORMAL_EXECUTION_PHASE ';
 const log16=[prefix16+'PUBLIC_UPLOAD_INTENT '+JSON.stringify({sourceVersionHash:source16.sourceVersionHash,sourceDeploymentHash:source16.sourceDeploymentHash,packageDigest:source16.packageDigest,assetDigest:source16.assetDigest,intentAt:up16,activationAt:source16.activationAt}),prefix16+'PUBLIC_UPLOAD_ACK_NOT_FINAL '+JSON.stringify({digest:source16.createdVersionHash}),prefix16+'V16_MATCH_DEPLOY_AUTHORIZED '+JSON.stringify({...source16,intentAt:dep16}),prefix16+'PUBLIC_DEPLOY_ACK_NOT_FINAL '+JSON.stringify({digest:ack16})];
 const logScope={start:start16,end:end16,deploymentHash:ack16};
 assert.deepEqual(live.verify1121SourceLog(log16.join('\n'),source16,logScope),{uploadIntentAt:up16,deployIntentAt:dep16});
 for(const bad of [log16.slice(1),[...log16,log16[2]],log16.map(x=>x.replace(source16.createdVersionHash,'0'.repeat(64)))])assert.throws(()=>live.verify1121SourceLog(bad.join('\n'),source16,logScope));
 const rollbackSource16={sourceRunId:90000201,sourceJobId:90000202,sourceConclusion:'success',sourceExecutionRevision:'d'.repeat(40),sourceVersionHash:source16.createdVersionHash,sourceDeploymentHash:ack16,sourcePackageDigest:source16.packageDigest};
 for(const fault of [null,'failed-source','other-source-workflow','no-intent','wrong-ack','expired','no-review','parallel']){
  const {options}=controls({...v16,revision:'f'.repeat(40)},'v16_rollback',fixedClock,fault,rollbackSource16,true);
  const authorize=await live.connectedV14MatchAuthorization(options);
  if(fault)await assert.rejects(authorize);else assert.equal(await authorize(),true);
 }
 // A valid old permit cannot be reinterpreted as a V16 operation.
 {
  const {options}=controls({...v14,revision:'f'.repeat(40)},'update',fixedClock,null,{},true);
  options.event.inputs.v14_match_operation='v16_update';
  await assert.rejects(await live.connectedV14MatchAuthorization(options));
 }
 const disabled=await live.publicOrdinaryAuthorization(controls(v14,'update',fixedClock).options);
 await assert.rejects(disabled,/PUBLIC_PERMIT_SCOPE/);
 for(const fault of ['expired','replayed-run','other-owner','other-executor','ref-drift','unprotected']){
  const off=await live.offlineV14MatchAuthorization(controls(v14,'update',fixedClock,fault).options,'update');
  await assert.rejects(off);await assert.rejects(off,/TERMINAL/);
 }
 for(const k of ['previousProductionRevision','priorRevision','priorVersionHash','priorDeploymentHash','priorPackageDigest','assetDigest','activeNumber','versionCount','deploymentCount']){
  const off=await live.offlineV14MatchAuthorization(controls({...v14,[k]:typeof v14[k]==='number'?v14[k]+1:'e'.repeat(v14[k].length)},'update',fixedClock).options,'update');
  await assert.rejects(off,/ENTRY_V14_FIXED_SCOPE|PUBLIC_PERMIT_SCOPE/);
 }
 // Model a complete retained-enabled inventory and reproduce both tags.
 const versionNumbers=Array.from({length:before.version.number-1},(_,i)=>before.version.number-i);
 const history=versionNumbers.slice(0,-1).map((n,i)=>i===0?before.deployments.result.deployments[0]:di(n,before.now-200-i));
 const nr={name:'APP_NATIVE_MY_SMASH_NR_REFRESH_ENABLED',type:'plain_text',text:'true'};
 const hash=v=>createHash('sha256').update(v).digest('hex');
 const versionWithNr=(version,bindings,digest)=>{
  const ordered=[...bindings].sort((a,b)=>a.name.localeCompare(b.name)).map(binding=>
   Object.fromEntries(Object.entries(binding).sort(([a],[b])=>a<b?-1:a>b?1:0)));
  const tag='zs-entry-offline-'+hash(digest+'\n'+pins.assetDigest+'\n'+hash(JSON.stringify(ordered))).slice(0,40);
  return {...version,annotations:{'workers/tag':tag},resources:{bindings}};
 };
 const oldBindings=[...before.bindings,nr],candidateBindings=[...created.createdBindings,nr];
 const old=versionWithNr(before.version,oldBindings,pins.packageDigest);
 const candidate=versionWithNr(created.created,candidateBindings,pack.digest);
 const withRuntime=(observation,version,bindings)=>({...observation,version,activeVersion:version,bindings,settings:{bindings}});
 const newVersions=vi([candidate.number,...versionNumbers]),newHistory=[after.deployments.result.deployments[0],...history];
 before={...withRuntime(before,old,oldBindings),versions:vi(versionNumbers),deployments:deps(history)};
 created={...before,created:candidate,createdBindings:candidateBindings,versions:newVersions,now:created.now};
 after={...created,...withRuntime(after,candidate,candidateBindings),versions:newVersions,deployments:deps(newHistory)};
 rolled={...withRuntime(rolled,old,oldBindings),versions:newVersions,deployments:deps([rolled.deployments.result.deployments[0],...newHistory])};
 const synthetic={targetHash:pins.targetHash,applicationRevision:input.revision,previousProductionRevision:v14.previousProductionRevision,priorRevision:pins.sourceRevision,
  priorVersionHash:pins.activeVersionHash,priorDeploymentHash:pins.activeDeploymentHash,priorPackageDigest:pins.packageDigest,assetDigest:pins.assetDigest,
  activeNumber:pins.activeNumber,versionCount:versionNumbers.length,deploymentCount:history.length,priorTagPrefix:pins.priorTagPrefix};
 const api=emulator(synthetic);
 const source={sourceRunId:90000201,sourceJobId:90000202,sourceConclusion:'success',sourceVersionHash:versionHash(created.created.id),
  sourceDeploymentHash:deploymentCommitment(after.deployments.result.deployments[0].id),sourcePackageDigest:pack.digest};
 const ok=result=>Response.json({success:true,errors:[],result});
 const get=async(url,o)=>{
  assert.equal(o?.method,'GET');
  return url.endsWith('/health')?Response.json({ok:true,service:'production-normal-candidate',setupEnabled:false,d1:true,businessEnabled:true,scheduleEnabled:true,longSessionEnabled:true,developerEnabled:true,developerPinEnabled:true,developerMasterEnabled:true,lastAccessEnabled:true}):
   Response.json({ok:false,error:'unauthorized'},{status:401});
 };
 for(const operation of ['update','rollback'])for(const fault of [null,...(operation==='rollback'?['source-failed-after-activation']:[]),'quota','rest-reserve','exclusive','cron','current-version','current-deployment','unknown-result','readback']){
  let tick=operation==='update'?before.now:after.now+500;
  const clock=()=>tick,writes=[];
  const {options}=controls(synthetic,operation,clock,fault,operation==='rollback'?{...source,...(fault==='source-failed-after-activation'?{sourceConclusion:'failure'}:{})}:{});
  const authorize=await api.offlineV14MatchAuthorization(options,operation);
  const measure=async()=>{const observedAt=new Date(tick).toISOString(),day=observedAt.slice(0,10);
   return {d1:{observedAt,day,rowsRead:fault==='quota'?3499999:200,rowsWritten:10,withinReserve:true},worker:{observedAt,day,requests:10,withinReserve:true}};};
  const observe=x=>({...x,now:tick,...(fault==='cron'?{schedules:x.schedules.slice(0,2)}:
   fault==='current-version'?{version:{...x.version,id:'f'.repeat(8)+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa'}}:
   fault==='current-deployment'?{deployments:{...x.deployments,result:{deployments:[{...x.deployments.result.deployments[0],id:'f'.repeat(8)+'-aaaa-aaaa-aaaa-aaaaaaaaaaab'},...x.deployments.result.deployments.slice(1)]}}}:{})});
  const common={input,workerId,pack,authorize,measure,clock,publicGet:get,fresh:async()=>({name:'fixture',remaining:100,seconds:60,at:tick}),
   reserve:()=>fault!=='rest-reserve',assertExclusive:async()=>fault!=='exclusive'};
  const run=operation==='update'?()=>api.runOfflineV14MatchUpdate({...common,readBefore:async()=>observe(before),readCreated:async()=>created,
   readAfter:async()=>fault==='readback'?created:after,request:async(url,o,kind)=>{
    assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');
    writes.push(kind);
    if(kind==='PUBLIC_UPLOAD'){
     assert.ok(url.endsWith('/versions?bindings_inherit=strict'));tick=created.now;
     return ok({id:created.created.id,number:created.created.number});
    }
    assert.equal(kind,'PUBLIC_DEPLOY');assert.ok(url.endsWith('/deployments'));tick=after.now;
    if(fault==='unknown-result')throw Error('simulated lost response');
    return ok({id:after.deployments.result.deployments[0].id});
   }}):()=>api.runOfflineV14MatchRollback({...common,before,created,readCurrent:async()=>observe(after),
   readAfter:async()=>fault==='readback'?{...after,now:tick}:rolled,request:async request=>{
    assert.match(request.path,/\/deployments$/);assert.equal(request.method,'POST');assert.equal(request.redirect,'manual');
    assert.deepEqual(JSON.parse(request.body),{strategy:'percentage',versions:[{version_id:before.version.id,percentage:100}]});
    writes.push('ROLLBACK');tick=rolled.now;
    if(fault==='unknown-result')throw Error('simulated lost response');
    return ok({id:rolled.deployments.result.deployments[0].id});
   }});
  const sent=operation==='update'?['PUBLIC_UPLOAD','PUBLIC_DEPLOY']:['ROLLBACK'];
  const expectedSuccess=!fault||fault==='source-failed-after-activation';
  if(expectedSuccess){
   const result=await run();
   assert.equal(result.activeVersion,operation==='update'?after.version.number:before.version.number);
   assert.equal(result.configurationWrites,0);assert.equal(result.rowsWritten,0);assert.equal(result.remoteAuthorized,false);
  }else await assert.rejects(run);
  assert.deepEqual(writes,expectedSuccess||['unknown-result','readback'].includes(fault)?sent:[],operation+'/'+fault);
  const count=writes.length;await assert.rejects(run);assert.equal(writes.length,count);
 }
 for(const fault of ['failed-source','other-source-workflow','other-owner','replayed-run']){
  const {options}=controls(synthetic,'rollback',fixedClock,fault,source);
  const authorize=await api.offlineV14MatchAuthorization(options,'rollback');
  await assert.rejects(authorize);
 }
 for(const fault of [null,'failed-source','other-source-workflow','no-intent','wrong-ack']){
  const {options}=controls({...synthetic,revision:'b'.repeat(40)},'rollback',fixedClock,fault,{...source,sourceExecutionRevision:'d'.repeat(40)},true);
  const authorize=await api.connectedV14MatchAuthorization(options);
  if(fault)await assert.rejects(authorize);
  else assert.equal(await authorize(),true);
 }
 console.log('PRODUCTION_1091_V14_PREPARATION_OFFLINE: fixed V14 and protected V13, distinct owner/run, bounded code-only update and V14 restoration, quota/drift/no replay PASS');
};

// Actual owner-gated authorization, no pin emulation and no live calls.
async function retainAuthorizationRegression(){
 const scope={...v14,applicationRevision:'d'.repeat(40),revision:'d'.repeat(40),priorRevision:'8ba56194bc7d87e05bd2fb8e836c44bb78d9de25',activeNumber:16,versionCount:15,deploymentCount:14,activationAt:'2026-12-16T15:00:00.000Z'};
 const clock=()=>Date.parse('2026-12-17T01:00:00.000Z');
 for(const fault of [null,'other-owner','other-executor','replayed-run','expired','unprotected','ref-drift','environment-bypass','no-review','parallel']){
  const f=controls(scope,'v16_ordinary',clock,fault,{},true),auth=await live.connectedV14MatchAuthorization(f.options);
  if(fault)await assert.rejects(auth);
  else{assert.equal(await auth(),true);assert.equal(auth.assertLocal(),true);f.mainChanged();await assert.rejects(auth,/MAIN_CHANGED/);}
 }
 for(const changed of [{activationAt:'2026-12-17T15:00:00.000Z'},{activeNumber:15,versionCount:14,deploymentCount:13},{applicationRevision:'e'.repeat(40)}]){
  const f=controls({...scope,...changed},'v16_ordinary',clock,null,{},true),auth=await live.connectedV14MatchAuthorization(f.options);await assert.rejects(auth);
 }
 const src={sourceRunId:90000201,sourceJobId:90000202,sourceConclusion:'success',sourceExecutionRevision:scope.applicationRevision,sourceVersionHash:'1'.repeat(64),sourceDeploymentHash:'2'.repeat(64),sourcePackageDigest:'3'.repeat(64)};
 for(const fault of [null,'no-intent','wrong-ack','other-source-workflow','failed-source']){
  const f=controls({...scope,revision:'f'.repeat(40)},'v16_ordinary_rollback',clock,fault,src,true),auth=await live.connectedV14MatchAuthorization(f.options);
  if(fault)await assert.rejects(auth);else assert.equal(await auth(),true);
 }
 const uploaded={uploadRunId:90000301,uploadJobId:90000302,uploadApprovalId:90000303,uploadPermitId:90000304,createdVersionHash:'1'.repeat(64),sourcePackageDigest:'3'.repeat(64),sourcePackageBytes:7853436};
 for(const fault of [null,'masked-log','masked-log-error-first','masked-log-bad','upload-error-before-rate','upload-duplicate-error','other-owner','no-review','parallel','upload-run-success','upload-retry','upload-edited','upload-wrong-approval','upload-wrong-ack','upload-quota-reason','upload-deploy-intent','intervening-run']){
  const f=controls({...scope,revision:'e'.repeat(40)},'v16_ordinary_resume',clock,fault,uploaded,true),auth=await live.connectedV14MatchAuthorization(f.options);
  if(fault&&!['masked-log','masked-log-error-first'].includes(fault))await assert.rejects(auth);else{assert.equal(await auth(),true);assert.equal(auth.assertLocal(),true);f.mainChanged();await assert.rejects(auth);}
 }
 const resumed={...src,...uploaded,sourceExecutionRevision:'e'.repeat(40),resumeApprovalId:90000401,resumePermitId:90000402};
 for(const fault of [null,'upload-wrong-ack','resume-wrong-ack','resume-upload-intent','failed-source']){
  const f=controls({...scope,revision:'f'.repeat(40)},'v16_ordinary_rollback',clock,fault,resumed,true),auth=await live.connectedV14MatchAuthorization(f.options);
  if(fault)await assert.rejects(auth);else assert.equal(await auth(),true);
 }
 const schema=require('../scripts/app-native-production-parking-schema.cjs').parkingSchemaPlan();
 const miniScope={...scope,applicationRevision:'212e38a6d3f80dedff2479d344321d8ec5fe0526',revision:'f'.repeat(40),activeNumber:23,versionCount:22,deploymentCount:21,
  priorRevision:'ad998faa210267ba633f6c2b0c9ac0c9c4462c99',priorVersionHash:'68111ca748e4467177ab5bbf7a948f2c7aa0f343bbef136fe53f2399878737fe',
  priorDeploymentHash:'29a3d853a9ca1c74c5fa0ee0060dd24a02e78f900031f979c5c01777fc84e754',priorPackageDigest:'224a2e57e8ec9be5b369ff419695a4c23fe37ae0dae06f6a4dbd2f098e57a806',
  participationLockSchemaRunId:50292051683,participationLockSchemaJobId:155124657389,participationLockSchemaDigest:schema.beforeDigest,
  parkingSchemaRunId:50817344009,parkingSchemaJobId:156831185723,parkingSchemaDigest:schema.afterDigest,miniappLinkTransition:'enable'};
 const miniResumed={...resumed,sourceRunId:51070000002,sourceJobId:157700000002,sourceVersionHash:'1'.repeat(64),sourceDeploymentHash:'2'.repeat(64),sourcePackageDigest:'3'.repeat(64),
  uploadRunId:51060086511,uploadJobId:157655429077,uploadApprovalId:7951105614,uploadPermitId:7951187413,resumeApprovalId:7953000010,resumePermitId:7953000011};
 const miniClock=()=>Date.parse('2026-12-22T14:00:00.000Z');
 const miniUpload=Object.fromEntries(['uploadRunId','uploadJobId','uploadApprovalId','uploadPermitId','createdVersionHash','sourcePackageDigest','sourcePackageBytes'].map(k=>[k,miniResumed[k]]));
 for(const fault of [null,'intervening-run','upload-wrong-approval','upload-wrong-ack','upload-deploy-intent','no-review']){
  const f=controls({...miniScope,revision:'e'.repeat(40)},'v16_ordinary_resume',miniClock,fault,miniUpload,true),auth=await live.connectedV14MatchAuthorization(f.options);
  if(fault)await assert.rejects(auth);else assert.equal(await auth(),true);
 }

 for(const fault of [null,'oversized','extra-field','other-owner','no-review','upload-wrong-ack','resume-wrong-ack','upload-edited']){
  const f=controls(miniScope,'v16_ordinary_rollback',miniClock,fault,miniResumed,true);
  assert.ok(f.permitBody.length>2048,f.permitBody.length);
  const auth=await live.connectedV14MatchAuthorization(f.options);
  if(fault)await assert.rejects(auth);else{assert.ok(f.permitBody.length<=3072);assert.equal(await auth(),true);assert.equal(auth.assertLocal(),true);}
 }
 const long=controls(miniScope,'v16_ordinary_rollback',miniClock,null,miniResumed,true).permitBody;
 assert.equal(live.ordinaryOwnerCommentLength(long,true,'v16_ordinary_rollback',true),true);
 for(const state of [[false,'v16_ordinary_rollback',true],[true,'v16_ordinary_rollback',false],[true,'v16_ordinary_resume',true]])assert.equal(live.ordinaryOwnerCommentLength(long,...state),false);
 assert.equal(live.ordinaryOwnerCommentLength(long+' '.repeat(3073),true,'v16_ordinary_rollback',true),false);
 console.log('#1170 full owner-authorized rollback with realistic >2048 chars, four historical witnesses, exact records, old caps and over-limit rejection PASS');
 console.log('PRODUCTION_V16_ORDINARY_RESUME_AUTH: exact terminal upload source, old owner records, new protected permit, deploy-only source and separate rollback PASS');
 console.log('PRODUCTION_V16_ORDINARY_AUTH: exact owner/permit, current SHA, protected environment, isolated job, immutable reward boundary and rollback source PASS');
}
module.exports.retainAuthorizationRegression=retainAuthorizationRegression;
module.exports.controls=controls;
