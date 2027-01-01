'use strict';
const a=require('node:assert/strict'),m=require('../scripts/app-native-production-normal-execution.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],id=357278270,rid=1459765623,workflow='.github/workflows/app-native-production-normal-closed.yml',revision='e'.repeat(40),runId=900001,runNumber=99,permitId=900002,approvalId=900003,deviceId=900004,name='app-native-business-production',user={id,login:owner,type:'User'},f=m.t01RetainFixed,dot='Sentinel_'+'a'.repeat(32);
const now=Date.parse('2027-01-02T00:00:00Z'),time=n=>new Date(now-n).toISOString();
const scope=m.retainApprovalScope(revision,runNumber,deviceId,dot);
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(rid),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(id),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_EXPECTED_SHA:revision,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'fixture-token-not-a-real-secret'};
const event={repository:{id:rid},sender:user,ref:'main',inputs:{v14_match_operation:'t01_retain',expected_sha:revision,permit_record:String(permitId)}};
const record=(number,body,ago)=>({id:number,issue_url:'https://api.github.com/repos/'+repo+'/issues/745',author_association:'OWNER',user,created_at:time(ago),updated_at:time(ago),body});
const jobs=['offline','deploy_closed','deploy_production_candidate','prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface'];
function setup(fault){
 const routes=new Map([
 ['/issues/comments/'+permitId,record(permitId,JSON.stringify({kind:'zs-prod-t01-retain-permit-v1',...scope,approvalRecord:approvalId,validUntil:time(-60000)}),20000)],
 ['/issues/comments/'+approvalId,record(approvalId,JSON.stringify({kind:'zs-prod-t01-retain-approval-v1',...scope}),30000)],
 ['/actions/runs/'+runId,{id:runId,workflow_id:scope.workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:user,triggering_actor:user,repository:{id:rid,full_name:repo},head_repository:{id:rid},created_at:time(10000)}],
 ['/branches/production',{commit:{sha:f.previousProductionRevision},protected:true}],
 ['/environments/'+name,{name,id:9,can_admins_bypass:false,deployment_branch_policy:{protected_branches:false,custom_branch_policies:true},protection_rules:[{type:'branch_policy'},{type:'required_reviewers',prevent_self_review:false,reviewers:[{type:'User',reviewer:user}]}]}],
 ['/environments/'+name+'/deployment-branch-policies',{total_count:2,branch_policies:['main','production'].map(name=>({type:'branch',name}))}],
 ['/actions/runs/'+runId+'/approvals',[{state:'approved',user,environments:[{id:9,name}]}]],
 ['/actions/runs/'+runId+'/jobs?per_page=100',{total_count:jobs.length,jobs:jobs.map(name=>({name,run_id:runId,run_attempt:1,head_sha:revision,status:name==='deploy_closed'?'in_progress':'completed',conclusion:name==='deploy_closed'?null:name==='offline'?'success':'skipped'}))}],
 ['/compare/'+f.applicationRevision+'...'+revision,{status:'ahead',behind_by:0,ahead_by:2,base_commit:{sha:f.applicationRevision},merge_base_commit:{sha:f.applicationRevision},files:[{filename:'scripts/app-native-production-normal-execution.cjs',status:'modified'},{filename:'docs/ACTIVE_TASK.md',status:'modified'}]}],
 ['/actions/runs/'+f.stageRunId,{id:f.stageRunId,head_sha:f.applicationRevision,head_branch:'main',event:'push',status:'completed',conclusion:'success',run_attempt:1,repository:{id:rid},updated_at:time(50000)}],
 ['/actions/jobs/'+f.stageJobId,{id:f.stageJobId,run_id:f.stageRunId,head_sha:f.applicationRevision,name:'manual-new-business-stage-only',status:'completed',conclusion:'success'}],
 ['/issues/comments/'+f.stageEvidenceRecord,record(f.stageEvidenceRecord,'53114806459 WITNESS_COMPLETE',45000)],
 ['/issues/comments/'+deviceId,record(deviceId,JSON.stringify({kind:'zs-q29-a03-stage-device-v1',applicationRevision:f.applicationRevision,result:'accepted',dotMessageId:'Sentinel_'+'b'.repeat(32),recordedBy:'Dot'}),40000)],
 ['/actions/runs/'+f.priorRunId,{id:f.priorRunId,workflow_id:scope.workflowId,run_number:93,run_attempt:1,head_sha:f.priorExecutionRevision,head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'success',actor:user,repository:{id:rid},updated_at:time(60000)}],
 ['/actions/jobs/'+f.priorJobId,{id:f.priorJobId,run_id:f.priorRunId,head_sha:f.priorExecutionRevision,name:'deploy_closed',status:'completed',conclusion:'success'}]
 ]);
 if(fault==='device')routes.get('/issues/comments/'+deviceId).body='{}';
 if(fault==='native')routes.set('/actions/runs/'+runId+'/approvals',[]);
 if(fault==='drift')routes.get('/compare/'+f.applicationRevision+'...'+revision).files.push({filename:'d1-staging/app-native/my-smash-store.mjs',status:'modified'});
 if(fault==='owner')routes.get('/issues/comments/'+permitId).user={...user,id:123};
 if(fault==='stage-time')routes.get('/actions/runs/'+f.stageRunId).updated_at='invalid';
 if(fault==='device-time')routes.get('/issues/comments/'+deviceId).created_at=routes.get('/issues/comments/'+deviceId).updated_at='invalid';
 if(fault==='stage')routes.get('/actions/runs/'+f.stageRunId).conclusion='failure';
 if(fault==='prior')routes.get('/actions/jobs/'+f.priorJobId).conclusion='failure';
 if(fault==='prod')routes.get('/branches/production').commit.sha='f'.repeat(40);
 if(fault==='window'){const c=routes.get('/issues/comments/'+permitId);c.body=JSON.stringify({...JSON.parse(c.body),validUntil:time(1)});}
 const fetcher=async(url,o)=>{
  a.equal(o.method,'GET');a.equal(o.redirect,'manual');
  if(url==='https://fixture.actions.githubusercontent.com/stage')return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from(fault==='stage-log'?'NO_WITNESS':'WITNESS_COMPLETE')]};
  if(url==='https://fixture.actions.githubusercontent.com/prior')return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from('PRODUCTION_T01_RESULT '+(fault==='prior-log'?'{}':JSON.stringify({state:'t01-production-installed-verified',activeVersion:34,versionHash:f.priorVersionHash,deploymentHash:f.priorDeploymentHash,packageDigest:f.priorPackageDigest,namespaceHash:f.t01NamespaceHash,revision:f.priorRevision,assetDigest:f.assetDigest,versionCount:f.versionCount,deploymentCount:f.deploymentCount,executionRevision:f.priorExecutionRevision,t01Mode:'activate',schemaPreserved:true,healthVerified:true,configurationWrites:0,rowsWritten:75,retryAllowed:false,migrated:{state:'installed'},registration:{versionHash:'fixture-registration'}})))]};
  const p=url.slice(('https://api.github.com/repos/'+repo).length);
  if(p==='/actions/jobs/'+f.stageJobId+'/logs')return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/stage'})};
  if(p==='/actions/jobs/'+f.priorJobId+'/logs')return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/prior'})};
  if(!routes.has(p))throw Error('unexpected GET '+p);return {ok:true,redirected:false,status:200,headers:new Headers(),json:async()=>routes.get(p)};
 };
 return {routes,fetcher};
}
(async()=>{
 const priorHeader={state:'t01-production-installed-verified',activeVersion:34,versionHash:f.priorVersionHash,deploymentHash:f.priorDeploymentHash,versionCount:f.versionCount,deploymentCount:f.deploymentCount,namespaceHash:f.t01NamespaceHash,revision:f.priorRevision,executionRevision:f.priorExecutionRevision,packageDigest:f.priorPackageDigest,assetDigest:f.assetDigest,t01Mode:'activate',schemaPreserved:true,healthVerified:true,configurationWrites:0,rowsWritten:75,retryAllowed:false,migrated:{state:'installed'},registration:{versionHash:'fixture-registration'}};
 const log='PRODUCTION_T01_RESULT '+JSON.stringify(priorHeader),masked=log.replace(/\{+/g,'***').replace(/\}+/g,'***');
 a.equal(m.verifyT01RetainPriorLog(log,f),true);a.equal(m.verifyT01RetainPriorLog('2027-01-01T04:27:40.4607567Z '+masked,f),true);
 for(const bad of [log.replace('"activeVersion":34','"activeVersion":"34"'),log.replace('"activeVersion":34','"activeVersion":32,"activeVersion":34'),log.replace('"namespaceHash":','"notNamespaceHash":'),log.replace('"state":"t01-production-installed-verified"','"other":"t01-production-installed-verified"'),log.replace('"rowsWritten":75','"rowsWritten":0'),log+'\n'+log])a.equal(m.verifyT01RetainPriorLog(bad,f),false);
 a.equal(m.t01Mode(event),true);
 a.throws(()=>m.t01Mode({...event,inputs:{...event.inputs,entry_public_update:'true'}}),/T01_MODE/);
 await a.rejects(()=>m.t01Authorization({env,event,proveMain:async()=>true}),/T01_AUTH/);
 const valid=setup(),opts={env,event,proveMain:async()=>true,fetcher:valid.fetcher,clock:()=>now};
 const auth=await m.t01RetainAuthorization(opts);a.equal(await auth(),true);a.equal(auth.assertLocal(),true);
 // A retain grant cannot be used by the historical registration runner.
 await a.rejects(()=>m.runAuthorizedT01Candidate({env,authorize:auth,proveMain:async()=>true,fetcher:async()=>{throw Error('unexpected provider')}}),/CLAIM/);
 for(const fault of ['device','native','drift','owner','stage','stage-time','device-time','stage-log','prior','prior-log','prod','window']){
  const ar=await m.t01RetainAuthorization({...opts,fetcher:setup(fault).fetcher});await a.rejects(ar);await a.rejects(ar,/TERMINAL/);
 }
 const edited=await m.t01RetainAuthorization(opts);a.equal(await edited(),true);valid.routes.get('/issues/comments/'+permitId).updated_at=time(1);await a.rejects(edited);
 await a.rejects(()=>m.t01RetainAuthorization({...opts,env:{...env,GITHUB_RUN_ATTEMPT:'2'}}),/AUTH/);
 await a.rejects(()=>m.runAuthorizedT01RetainCandidate({authorize:async()=>true}),/RUNNER_AUTH/);
 console.log('T01 code-only retain exact protected owner/PO/stage/prior records, source drift, expiry, native review and cross-mode rejection PASS (offline)');
})().catch(e=>{console.error(e);process.exitCode=1});
