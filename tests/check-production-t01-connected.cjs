'use strict';
const a=require('node:assert/strict'),real=require('../scripts/app-native-production-normal-execution.cjs'),{targetHash}=require('../scripts/app-native-production-version-reset.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],id=357278270,rid=1459765623,workflow='.github/workflows/app-native-production-normal-closed.yml',revision='e'.repeat(40),prod='d'.repeat(40),runId=900001,runNumber=99,permitId=900002,approvalId=900003,name='app-native-business-production',user={id,login:owner,type:'User'};
const fs=require('node:fs'),Module=require('node:module'),ep=require.resolve('../scripts/app-native-production-normal-execution.cjs'),compiled=new Module(ep,module);compiled.filename=ep;compiled.paths=module.paths;compiled._compile(fs.readFileSync(ep,'utf8').replace(/const t01DirectAbsenceFixed=Object.freeze\(.*?\);/,'const t01DirectAbsenceFixed=Object.freeze('+JSON.stringify({sourceExecutionRevision:revision,absenceRunId:900020,absenceJobId:900021,absenceExecutionRevision:revision,absenceRunNumber:98,directRunNumber:99})+');'),ep);const m=compiled.exports;
const now=Date.parse('2027-01-01T10:00:00Z'),time=n=>new Date(now-n).toISOString();
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(rid),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(id),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_EXPECTED_SHA:revision,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'fixture-token-not-a-real-secret'};
const event={repository:{id:rid},sender:user,ref:'main',inputs:{v14_match_operation:'t01_upgrade',expected_sha:revision,permit_record:String(permitId)}};
const scope={...m.t01Fixed,revision,workflowId:442113753,runNumber,targetHash,priorPackageDigest:'a'.repeat(64),assetDigest:'b'.repeat(64),previousProductionRevision:prod,participationLockSchemaDigest:require('../scripts/app-native-production-participation-lock-schema.cjs').participationLockPlan().afterDigest,parkingSchemaDigest:require('../scripts/app-native-production-parking-schema.cjs').parkingSchemaPlan().afterDigest};
const record=(number,issue,body,ago)=>({id:number,issue_url:'https://api.github.com/repos/'+repo+'/issues/'+issue,author_association:'OWNER',user,created_at:time(ago),updated_at:time(ago),body});
const jobs=['offline','deploy_closed','deploy_production_candidate','prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface'];
function setup(fault,inspection=null){
 const direct={operation:'register-direct-activate-install',registrationDirect:true,sourceRunId:53078321422,sourceJobId:164362861286,sourceExecutionRevision:revision,absenceRunId:900020,absenceJobId:900021,absenceExecutionRevision:revision};
 const actualScope=inspection?{...scope,operation:'readback-only',sourceRunId:900010,sourceJobId:900011,sourceExecutionRevision:revision}:fault==='legacy'?scope:{...scope,...direct},kind=inspection?'zs-prod-t01-inspect':'zs-prod-t01-upgrade';
 const routes=new Map([
 ['/issues/comments/'+permitId,record(permitId,517,JSON.stringify({kind:kind+'-permit-v1',...actualScope,approvalRecord:approvalId,validUntil:time(-60000)}),20000)],
 ['/issues/comments/'+approvalId,record(approvalId,517,JSON.stringify({kind:kind+'-approval-v1',...actualScope}),30000)],
 ['/actions/runs/'+runId,{id:runId,workflow_id:442113753,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:user,triggering_actor:user,repository:{id:rid,full_name:repo},head_repository:{id:rid},created_at:time(10000)}],
 ['/branches/production',{commit:{sha:prod},protected:true}],
 ['/environments/'+name,{name,id:9,can_admins_bypass:false,deployment_branch_policy:{protected_branches:false,custom_branch_policies:true},protection_rules:[{type:'branch_policy'},{type:'required_reviewers',prevent_self_review:false,reviewers:[{type:'User',reviewer:user}]}]}],
 ['/environments/'+name+'/deployment-branch-policies',{total_count:2,branch_policies:['main','production'].map(name=>({type:'branch',name}))}],
 ['/actions/runs/'+runId+'/approvals',[{state:'approved',user,environments:[{id:9,name}]}]],
 ['/actions/runs/'+runId+'/jobs?per_page=100',{total_count:jobs.length,jobs:jobs.map(name=>({name,run_id:runId,run_attempt:1,head_sha:revision,status:name==='deploy_closed'?'in_progress':'completed',conclusion:name==='deploy_closed'?null:name==='offline'?'success':'skipped'}))}],
 ['/compare/'+scope.applicationRevision+'...'+revision,{status:'ahead',behind_by:0,ahead_by:2,base_commit:{sha:scope.applicationRevision},merge_base_commit:{sha:scope.applicationRevision},files:[{"filename":".github/workflows/app-native-production-normal-closed.yml","status":"modified"},{"filename":".github/workflows/app-native-production-normal-offline.yml","status":"modified"},{"filename":"d1-staging/app-native/production-entry-transfer-compute.mjs","status":"added"},{"filename":"docs/ACTIVE_TASK.md","status":"modified"},{"filename":"scripts/app-native-production-normal-deployment.cjs","status":"modified"},{"filename":"scripts/app-native-production-normal-execution.cjs","status":"modified"},{"filename":"scripts/app-native-production-normal-package.cjs","status":"modified"},{"filename":"scripts/app-native-production-version-reset.cjs","status":"modified"},{"filename":"scripts/production-t01-catalog.cjs","status":"added"},{"filename":"scripts/production-t01-do-transition.cjs","status":"added"},{"filename":"scripts/production-t01-install.cjs","status":"added"},{"filename":"scripts/production-t01-recovery.cjs","status":"added"},{"filename":"scripts/production-t01-render-transfer.cjs","status":"added"},{"filename":"scripts/q29-production-entry-capacity.cjs","status":"added"},{"filename":"scripts/q29-stage-entry-capacity.cjs","status":"modified"},{"filename":"tests/check-production-entry-transfer-compute.mjs","status":"added"},{"filename":"tests/check-production-t01-capacity.cjs","status":"added"},{"filename":"tests/check-production-t01-connected.cjs","status":"added"},{"filename":"tests/check-production-t01-do-transition.cjs","status":"added"},{"filename":"tests/check-production-t01-gate.cjs","status":"added"},{"filename":"tests/check-production-t01-install.cjs","status":"added"},{"filename":"tests/check-production-t01-live-mock.cjs","status":"added"},{"filename":"tests/check-production-t01-recovery.cjs","status":"added"},{"filename":"tests/check-production-t01-workerd.cjs","status":"added"},{"filename":"tests/check-production-v14-match-workflow.cjs","status":"modified"}]}],
 ['/actions/runs/'+scope.stageRunId,{id:scope.stageRunId,head_sha:scope.applicationRevision,status:'completed',conclusion:'success',run_attempt:1,repository:{id:rid},updated_at:time(40000)}],
 ['/actions/jobs/'+scope.stageJobId,{id:scope.stageJobId,run_id:scope.stageRunId,head_sha:scope.applicationRevision,status:'completed',conclusion:'success'}],
 ...[scope.acceptanceRecord,scope.stageEvidenceRecord,scope.stageDeviceRecord].map(n=>['/issues/comments/'+n,record(n,731,'fixture accepted stage record',40000)])
 ]);
 const absence={sourceRunId:direct.sourceRunId,sourceJobId:direct.sourceJobId,sourceExecutionRevision:revision,activeVersion:32,versionHash:scope.priorVersionHash,deploymentHash:scope.priorDeploymentHash,packageDigest:scope.priorPackageDigest,artifactCount:1,namespaceAbsent:true,schemaState:'not-installed',ledgerCertified:true,rowsWritten:0,retryAllowed:false};
 if(!inspection){
  for(const [rid2,jid,n,outcome] of [[direct.sourceRunId,direct.sourceJobId,95,'failure'],[direct.absenceRunId,direct.absenceJobId,98,'success']]){
   routes.set('/actions/runs/'+rid2,{id:rid2,workflow_id:442113753,run_attempt:1,run_number:n,head_sha:revision,head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:outcome,actor:user,repository:{id:rid},created_at:time(n===95?70000:50000),updated_at:time(n===95?60000:40000)});
   routes.set('/actions/jobs/'+jid,{id:jid,run_id:rid2,head_sha:revision,name:'deploy_closed',status:'completed',conclusion:outcome});
  }
  if(fault==='absence-other') {const c=routes.get('/issues/comments/'+permitId),a=routes.get('/issues/comments/'+approvalId);for(const v of [c,a]){const x=JSON.parse(v.body);x.absenceRunId=900030;x.absenceJobId=900031;v.body=JSON.stringify(x);}}
  if(fault==='absence-reuse')routes.get('/actions/runs/'+direct.absenceRunId).run_number=97;
  if(fault==='absence-run')routes.get('/actions/runs/'+direct.absenceRunId).conclusion='failure';
  if(fault==='absence-job')routes.get('/actions/jobs/'+direct.absenceJobId).run_id=1;
  if(fault==='absence-proof')absence.namespaceAbsent=false;
  if(fault==='absence-hash')absence.packageDigest='f'.repeat(64);
 }
 if(inspection){routes.set('/actions/runs/900010',{id:900010,workflow_id:442113753,run_attempt:1,run_number:98,head_sha:revision,head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'failure',actor:user,repository:{id:rid},updated_at:time(40000)});routes.set('/actions/jobs/900011',{id:900011,run_id:900010,head_sha:revision,name:'deploy_closed',status:'completed',conclusion:'failure'});}
 if(fault==='drift')routes.get('/compare/'+scope.applicationRevision+'...'+revision).files.push({filename:'d1-staging/app-native/member-route.mjs',status:'modified'});
 if(fault==='native')routes.set('/actions/runs/'+runId+'/approvals',[]);
 if(fault==='stage')routes.get('/actions/runs/'+scope.stageRunId).conclusion='failure';
 if(fault==='owner')routes.get('/issues/comments/'+permitId).user={...user,id:123};
 if(fault==='prod')routes.get('/branches/production').commit.sha='f'.repeat(40);
 let calls=0;
 const fetcher=async(url,o)=>{calls++;a.equal(o.method,'GET');a.equal(o.redirect,'manual');const prefix='https://api.github.com/repos/'+repo;
  if(!inspection&&url==='https://fixture.actions.githubusercontent.com/absence')return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from('PRODUCTION_NORMAL_EXECUTION_PHASE T01_REGISTRATION_ABSENCE_PROOF '+JSON.stringify(absence).replace(/^\{/,'***').replace(/\}$/,'***'))]};
  if(inspection&&url==='https://fixture.actions.githubusercontent.com/recovery')return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from(inspection)]};
  if(url==='https://fixture.actions.githubusercontent.com/log')return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from('WITNESS_COMPLETE')]};
  const path=url.slice(prefix.length);
  if(!inspection&&path==='/actions/jobs/'+direct.absenceJobId+'/logs')return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/absence'})};
  if(inspection&&path==='/actions/jobs/900011/logs')return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/recovery'})};
  if(path==='/actions/jobs/'+scope.stageJobId+'/logs')return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/log'})};
  if(!routes.has(path))throw Error('unapproved request '+path);
  return {ok:true,redirected:false,status:200,headers:new Headers(),json:async()=>routes.get(path)};
 };
 return {routes,fetcher,get calls(){return calls;}};
}
(async()=>{
 a.equal(m.t01Mode(event),true);a.equal(m.t01Mode({inputs:{v14_match_operation:'none'}}),false);
 a.throws(()=>m.t01Mode({...event,inputs:{...event.inputs,ordinary_public_update:'true'}}),/T01_MODE/);
 // Literal source #89 / successful #92 flat proof envelope, safe commitments only.
 const readbackScope={sourceRunId:53078321422,sourceJobId:164362861286,sourceExecutionRevision:'6af9d59f613f745e6d09c7cbd5e5960b76d618de',priorVersionHash:'ec1a7ab848b7ba5355dc4af6fb9e07f863f6c1d43e84174a853ccc7fac89dc11',priorDeploymentHash:'0b33e52b18f38e7081bbd4e3ba1fc403c45d59926a9f8d5b7d8c7dfe6159990d',priorPackageDigest:'cd893702117b1ecfb30b2d9b93aa3ac1093c53e8e25a0fd82351292945fd07bc'};
 const absence={sourceRunId:readbackScope.sourceRunId,sourceJobId:readbackScope.sourceJobId,sourceExecutionRevision:readbackScope.sourceExecutionRevision,activeVersion:32,versionHash:readbackScope.priorVersionHash,deploymentHash:readbackScope.priorDeploymentHash,packageDigest:readbackScope.priorPackageDigest,artifactCount:1,namespaceAbsent:true,schemaState:'not-installed',ledgerCertified:true,rowsWritten:0,retryAllowed:false},proofLog='PRODUCTION_NORMAL_EXECUTION_PHASE T01_REGISTRATION_ABSENCE_PROOF '+JSON.stringify(absence).replace(/^\{/,'***').replace(/\}$/,'***'),parse=require('../scripts/production-t01-recovery.cjs').parseAbsenceProof;
 a.deepEqual(parse(proofLog,readbackScope),absence);a.throws(()=>parse(proofLog,{...readbackScope,sourceJobId:164379550042}));a.throws(()=>parse(proofLog+'\n'+proofLog,readbackScope));a.throws(()=>parse(proofLog.replace(readbackScope.priorPackageDigest,'***'),readbackScope));
 const disabled=await real.t01Authorization({env,event,proveMain:async()=>true,fetcher:setup().fetcher,clock:()=>now});await a.rejects(disabled,/T01_PERMIT/);
 const z=setup(),auth=await m.t01Authorization({env,event,proveMain:async()=>true,fetcher:z.fetcher,clock:()=>now});
 a.equal(await auth(),true);a.equal(auth.assertLocal(),true);
 const initialCalls=z.calls;await auth();a.ok(z.calls-initialCalls<initialCalls,'reuse stage evidence');
 z.routes.get('/issues/comments/'+permitId).body+=' ';await a.rejects(auth,/T01_PERMIT_WINDOW/);a.throws(auth.assertLocal,/LOCAL_PROOF/);
 for(const failure of ['native','stage','owner','prod','drift','legacy','absence-run','absence-other','absence-reuse','absence-job','absence-proof','absence-hash']){const x=await m.t01Authorization({env,event,proveMain:async()=>true,fetcher:setup(failure).fetcher,clock:()=>now});await a.rejects(x);await a.rejects(x,/AUTH_TERMINAL/);}
 await a.rejects(()=>m.t01Authorization({env:{...env,GITHUB_RUN_ATTEMPT:'2'},event,proveMain:async()=>true}));
 await a.rejects(()=>m.runAuthorizedT01Candidate({authorize:async()=>true}),/RUNNER_AUTH/);
 const recScope={...scope,sourceExecutionRevision:revision};
 const readbackActive={revision:m.t01Fixed.applicationRevision,activeVersion:34,versionHash:'a'.repeat(64),deploymentHash:'b'.repeat(64),packageDigest:'c'.repeat(64),assetDigest:scope.assetDigest,namespaceHash:'d'.repeat(64)},regVersion='7'.repeat(64),regDeploy='8'.repeat(64);
 const base={digest:'e'.repeat(64),count:5,raw:3200000},int={digest:'f'.repeat(64),statements:150};
 const log=(name,v)=>'PRODUCTION_NORMAL_EXECUTION_PHASE '+name+' '+JSON.stringify(v);
 const marker=log('T01_UPGRADE_SCOPE',{executionRevision:revision,applicationRevision:scope.applicationRevision,sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,assetDigest:scope.assetDigest});
 const pkgLog=log('PUBLIC_PACKAGE_VERIFIED',{revision:scope.applicationRevision,packageDigest:readbackActive.packageDigest,assetDigest:scope.assetDigest,bytes:1000000});
 const first={sourceVersionHash:scope.priorVersionHash,sourceDeploymentHash:scope.priorDeploymentHash,packageDigest:'9'.repeat(64),assetDigest:scope.assetDigest,intentAt:now-60000,activationAt:scope.activationAt,practiceRewardsTransition:scope.practiceRewardsTransition,practiceRewardsFrom:scope.practiceRewardsFrom};
 const second={...first,sourceVersionHash:regVersion,sourceDeploymentHash:regDeploy,packageDigest:readbackActive.packageDigest,intentAt:now-50000};
 const lines=[marker,pkgLog,log('PUBLIC_UPLOAD_INTENT',first),log('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:regVersion}),log('PUBLIC_DEPLOY_INTENT',first),log('PUBLIC_DEPLOY_ACK_NOT_FINAL',{digest:regDeploy}),pkgLog,log('PUBLIC_UPLOAD_INTENT',second),log('PUBLIC_UPLOAD_ACK_NOT_FINAL',{digest:readbackActive.versionHash}),log('PUBLIC_DEPLOY_INTENT',second),log('PUBLIC_DEPLOY_ACK_NOT_FINAL',{digest:readbackActive.deploymentHash}),log('T01_PRODUCTION_ACTIVE_CODE_VERIFIED',readbackActive),log('T01_PRODUCTION_ARCHIVE_BASELINE',base),log('T01_PRODUCTION_INSTALL_INTENT',int)];
 a.deepEqual(m.parseT01RecoveryLog(lines.join('\n'),recScope).prior,base);
 // Any failed intermediate upload/deploy may be classified, but not replayed.
 for(let n=3;n<lines.length;n++)a.ok(m.parseT01RecoveryLog(lines.slice(0,n).join('\n'),recScope).received);
 for(const invalid of [[lines[13],lines[12],lines[11]],lines.slice(1),[...lines,lines[13]],[...lines,'PRODUCTION_T01_RESULT {}']])a.throws(()=>m.parseT01RecoveryLog(invalid.join('\n'),recScope));
 a.throws(()=>m.parseT01RecoveryLog(lines.join('\n'),{...recScope,assetDigest:'1'.repeat(64)}));
 const absentGrant={...recScope,sourceRunId:53078321422,sourceJobId:164362861286},absentW=m.parseT01RecoveryLog(lines.slice(0,3).join('\n'),recScope),absentRuntime={activeNumber:32,versionHash:scope.priorVersionHash,deploymentHash:scope.priorDeploymentHash,namespaceHash:null,artifacts:[{number:32,versionHash:scope.priorVersionHash,packageDigest:scope.priorPackageDigest}]},absentState={state:'not-installed',ledgerCertified:true},absentNext={nextCandidate:'registration-result-unresolved-no-replay',retryAllowed:false};
 const proof=m.t01RegistrationAbsenceProof(absentGrant,absentW,absentRuntime,absentState,absentNext,0);
 a.deepEqual(Object.keys(proof),['sourceRunId','sourceJobId','sourceExecutionRevision','activeVersion','versionHash','deploymentHash','packageDigest','artifactCount','namespaceAbsent','schemaState','ledgerCertified','rowsWritten','retryAllowed']);
 a.equal(proof.namespaceAbsent,true);a.equal(proof.retryAllowed,false);
 for(const changed of [[{...absentGrant,sourceRunId:1},absentW,absentRuntime,absentState,absentNext,0],[absentGrant,{...absentW,received:2},absentRuntime,absentState,absentNext,0],[absentGrant,absentW,{...absentRuntime,namespaceHash:'e'.repeat(64)},absentState,absentNext,0],[absentGrant,absentW,{...absentRuntime,artifacts:[...absentRuntime.artifacts,{}]},absentState,absentNext,0],[absentGrant,absentW,absentRuntime,{...absentState,state:'installed'},absentNext,0],[absentGrant,absentW,absentRuntime,absentState,absentNext,1]])a.equal(m.t01RegistrationAbsenceProof(...changed),null);
 const inspectEvent={...event,inputs:{...event.inputs,v14_match_operation:'t01_inspect'}};
 a.equal(m.t01Mode(inspectEvent),true);
 const inspected=await m.t01Authorization({env,event:inspectEvent,proveMain:async()=>true,fetcher:setup(null,lines.join('\n')).fetcher,clock:()=>now});a.equal(await inspected(),true);
 // Readback grant may never enter the register/activate mutating route.
 await a.rejects(()=>m.runAuthorizedT01Candidate({env,authorize:inspected,proveMain:async()=>true,fetcher:async()=>{throw Error('unexpected provider request')}}),/T01_CLAIM/);
 const broken=await m.t01Authorization({env,event:inspectEvent,proveMain:async()=>true,fetcher:setup(null,lines.slice(1).join('\n')).fetcher,clock:()=>now});await a.rejects(broken,/T01_RECOVERY_SOURCE_SCOPE/);

 const {createBoundedReadRate,createT01BoundedReadRate}=require('../scripts/app-native-production-version-reset.cjs');
 const ordinary=createBoundedReadRate(),archive=createT01BoundedReadRate();for(let n=0;n<120;n++)ordinary.before();a.throws(ordinary.before,/REST_SCOPE/);for(let n=0;n<1100;n++)archive.before();a.throws(archive.before,/REST_SCOPE/);
 const q=createT01BoundedReadRate(),headers=new Headers({ratelimit:'"default";r=70;t=20','ratelimit-policy':'"default";q=1200;w=300'});q.before();q.after({headers,credential:'bootstrap',status:200});a.throws(q.before,/REST_LIMIT/);
 const pin=m.makeT01PackagePin(scope.assetDigest),pack={digest:'c'.repeat(64),assetDigest:scope.assetDigest};a.equal(pin.matches(pack.digest),false);a.equal(pin.observe(pack),true);a.equal(pin.matches(pack.digest),true);a.equal(pin.observe({...pack}),true);a.throws(()=>pin.observe({...pack,digest:'d'.repeat(64)}),/PACKAGE_PIN/);a.throws(()=>pin.observe({...pack,assetDigest:'e'.repeat(64)}),/PACKAGE_PIN/);
 console.log('T01 exact protected permit, stage and environment proof, mode isolation, repeat/edit refusal and candidate/asset rebuild mismatch PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
