'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),Module=require('node:module'),proof=require('../scripts/q29-production-read-index-proof.cjs'),real=require('../scripts/app-native-production-normal-execution.cjs'),crypto=require('node:crypto');
const ep=require.resolve('../scripts/app-native-production-normal-execution.cjs'),compiled=new Module(ep,module);compiled.filename=ep;compiled.paths=module.paths;
compiled._compile(fs.readFileSync(ep,'utf8')+'\nmodule.exports.testGrants=t01Authorizations;',ep);const m=compiled.exports;
const repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],id=357278270,rid=1459765623,workflow='.github/workflows/app-native-production-normal-closed.yml',revision='e'.repeat(40),runId=900001,runNumber=99,permitId=900002,approvalId=900003,deviceId=900004,evidenceId=900005,name='app-native-business-production',user={id,login:owner,type:'User'},dot='Sentinel_'+'a'.repeat(32);
const now=Date.parse('2027-01-02T06:00:00Z'),time=n=>new Date(now-n).toISOString();
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(rid),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'deploy_closed',GITHUB_ACTOR_ID:String(id),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_EXPECTED_SHA:revision,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'fixture-token-not-a-real-secret'};
const record=(number,body,ago)=>({id:number,issue_url:'https://api.github.com/repos/'+repo+'/issues/745',author_association:'OWNER',user,created_at:time(ago),updated_at:time(ago),body});
const jobNames=['offline','deploy_closed','deploy_production_candidate','prepare_line_menu','migrate_apac','reserve_initial_developer','publish_initial_surface'];
function setup(mode,fault,successor=false){
 const retain=mode==='t01_index_retain',index=retain?(successor?proof.installed:{indexInstallRunId:900008,indexInstallJobId:900009,indexInstallRevision:'c'.repeat(40),indexInstallNumber:98}):{},scope=proof.indexScope({mode,revision,applicationRevision:successor?proof.nextV37.applicationRevision:proof.next.applicationRevision,runNumber,stageDeviceRecord:deviceId,stageEvidenceRecord:evidenceId,dotApprovalMessageId:dot,...index}),prefix=retain?'zs-prod-t01-index-retain':'zs-prod-t01-index-install';
 const event={repository:{id:rid},sender:user,ref:'main',inputs:{v14_match_operation:mode,expected_sha:revision,permit_record:String(permitId)}};
 const routes=new Map([
  ['/issues/comments/'+permitId,record(permitId,JSON.stringify({kind:prefix+'-permit-v1',...scope,approvalRecord:approvalId,validUntil:time(-60000)}),20000)],
  ['/issues/comments/'+approvalId,record(approvalId,JSON.stringify({kind:prefix+'-approval-v1',...scope}),30000)],
  ['/actions/runs/'+runId,{id:runId,workflow_id:scope.workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:user,triggering_actor:user,repository:{id:rid,full_name:repo},head_repository:{id:rid},created_at:time(10000)}],
  ['/branches/production',{commit:{sha:scope.previousProductionRevision},protected:true}],
  ['/environments/'+name,{name,id:9,can_admins_bypass:false,deployment_branch_policy:{protected_branches:false,custom_branch_policies:true},protection_rules:[{type:'branch_policy'},{type:'required_reviewers',prevent_self_review:false,reviewers:[{type:'User',reviewer:user}]}]}],
  ['/environments/'+name+'/deployment-branch-policies',{total_count:2,branch_policies:['main','production'].map(name=>({type:'branch',name}))}],
  ['/actions/runs/'+runId+'/approvals',[{state:'approved',user,environments:[{id:9,name}]}]],
  ['/actions/runs/'+runId+'/jobs?per_page=100',{total_count:jobNames.length,jobs:jobNames.map(name=>({name,run_id:runId,run_attempt:1,head_sha:revision,status:name==='deploy_closed'?'in_progress':'completed',conclusion:name==='deploy_closed'?null:name==='offline'?'success':'skipped'}))}],
  ['/compare/'+scope.applicationRevision+'...'+revision,{status:'ahead',behind_by:0,ahead_by:1,base_commit:{sha:scope.applicationRevision},merge_base_commit:{sha:scope.applicationRevision},files:[{filename:'scripts/app-native-production-normal-execution.cjs',status:'modified'},{filename:'docs/ACTIVE_TASK.md',status:'modified'}]}],
  ['/issues/comments/'+evidenceId,record(evidenceId,JSON.stringify({kind:'zs-q29-a03-index-stage-evidence-v1',applicationRevision:scope.applicationRevision,stageRunId:scope.stageRunId,stageJobId:scope.stageJobId,result:'WITNESS_COMPLETE',recordedBy:'Dot'}),45000)],
  ['/issues/comments/'+deviceId,record(deviceId,JSON.stringify({kind:'zs-q29-a03-index-stage-device-v1',applicationRevision:scope.applicationRevision,result:'accepted',dotMessageId:dot,recordedBy:'Dot'}),40000)]
 ]);
 const logs=new Map();
 function source(run,job,sha,event,name,log,number){
  routes.set('/actions/runs/'+run,{id:run,head_sha:sha,head_branch:'main',event,status:'completed',conclusion:'success',run_attempt:1,repository:{id:rid},head_repository:{id:rid},actor:user,workflow_id:scope.workflowId,run_number:number,updated_at:time(60000)});
  routes.set('/actions/jobs/'+job,{id:job,run_id:run,head_sha:sha,name,status:'completed',conclusion:'success'});
  logs.set(job,log);
 }
 const v=successor?proof.v36:proof.v35,target=successor?proof.nextV37:proof.next,i=proof.stageIndex;
 source(scope.stageRunId,scope.stageJobId,scope.applicationRevision,'push','manual-new-business-stage-only','ZS_ENTRY_TRANSFER_DO_STAGE_READY: '+JSON.stringify({revision:target.applicationRevision,deployment:target.stageDeployment,version:target.stageVersion,health:'active'})+'\nZS_APP_STAGE_WORKER_WITNESS_COMPLETE');
 source(v.runId,v.jobId,v.executionRevision,'workflow_dispatch','deploy_closed',(successor?'PRODUCTION_T01_INDEX_RETAIN_RESULT ':'PRODUCTION_T01_RETAIN_RESULT ')+JSON.stringify({state:'t01-retain-code-only-verified',revision:v.applicationRevision,executionRevision:v.executionRevision,activeVersion:v.activeVersion,versionHash:v.versionHash,deploymentHash:v.deploymentHash,packageDigest:v.packageDigest,assetDigest:v.assetDigest,namespaceHash:v.namespaceHash,versionCount:v.versionCount,deploymentCount:v.deploymentCount,surfaceConfigurationVerified:true,schemaPreserved:true,healthVerified:true,unauthenticatedRefused:true,configurationWrites:0,versionBindingAdditions:0,rowsWritten:0,versionUploads:1,deploymentPosts:1,nrRefreshEnabled:true,t01Mode:'retain',practiceRewardsTransition:'retain',miniappLinkTransition:'retain-a48',retryAllowed:false}),v.runNumber);
 source(i.runId,i.jobId,i.applicationRevision,'issue_comment','apply','Q29_STAGE_READ_INDEX_INSTALL_COMPLETE '+JSON.stringify({classification:'READ_INDEX_INSTALLED_RETAIN',beforeDigest:i.beforeDigest,afterDigest:i.afterDigest,rowsRead:i.rowsRead,rowsWritten:i.rowsWritten,retryAllowed:false})+'\nQ29_STAGE_READ_INDEX_RESTORE_POINT '+JSON.stringify({at:'2027-01-02T03:33:06.907Z',digest:i.restoreDigest}));
 if(retain)source(index.indexInstallRunId,index.indexInstallJobId,index.indexInstallRevision,'workflow_dispatch','deploy_closed','PRODUCTION_T01_INDEX_INSTALL_RESULT '+JSON.stringify({state:'installed-retain-v35',revision:proof.v35.applicationRevision,executionRevision:index.indexInstallRevision,versionHash:proof.v35.versionHash,deploymentHash:proof.v35.deploymentHash,activeVersion:35,beforeDigest:scope.beforeDigest,afterDigest:scope.afterDigest,writeCalls:1,configurationWrites:0,versionUploads:0,deploymentPosts:0,healthVerified:true,schemaPreserved:true,retryAllowed:false,rowsRead:1024,rowsWritten:100}),index.indexInstallNumber);
 if(fault==='native')routes.set('/actions/runs/'+runId+'/approvals',[]);
 if(fault==='wrong-stage')routes.get('/actions/runs/'+scope.stageRunId).head_sha='f'.repeat(40);
 if(fault==='stage-log')logs.set(scope.stageJobId,'wrong');
 if(fault==='source-log')logs.set(v.jobId,'wrong');
 if(fault==='prior-no-ddl')logs.set(v.jobId,logs.get(v.jobId).replace('"rowsWritten":0','"rowsWritten":1'));
 if(fault==='wrong-install-pin'){const p=routes.get('/issues/comments/'+permitId);p.body=JSON.stringify({...JSON.parse(p.body),indexInstallJobId:12345});}
 if(fault==='stage-index-log')logs.set(i.jobId,'wrong');
 if(fault==='install-log')logs.set(index.indexInstallJobId,'wrong');
 if(fault==='owner')routes.get('/issues/comments/'+permitId).user={...user,id:123};
 if(fault==='device')routes.get('/issues/comments/'+deviceId).body='{}';
 if(fault==='old-kind'){const p=routes.get('/issues/comments/'+permitId);p.body=JSON.stringify({...JSON.parse(p.body),kind:'zs-prod-t01-retain-permit-v1'});}
 if(fault==='expired'){const p=routes.get('/issues/comments/'+permitId);p.body=JSON.stringify({...JSON.parse(p.body),validUntil:time(1)});}
 if(fault==='old-approval'){const p=routes.get('/issues/comments/'+approvalId);p.created_at=p.updated_at=time(3600001);}
 if(fault==='drift')routes.get('/compare/'+scope.applicationRevision+'...'+revision).files.push({filename:'d1-staging/app-native/worker.mjs',status:'modified'});
 const fetcher=async(url,o)=>{
  a.equal(o.method,'GET');a.equal(o.redirect,'manual');
  const match=url.match(/^https:\/\/fixture.actions.githubusercontent.com\/(\d+)$/);
  if(match)return {ok:true,redirected:false,headers:new Headers(),body:[Buffer.from(logs.get(Number(match[1])))]};
  const p=url.slice(('https://api.github.com/repos/'+repo).length),l=p.match(/^\/actions\/jobs\/(\d+)\/logs$/);
  if(l&&logs.has(Number(l[1])))return {status:302,redirected:false,headers:new Headers({location:'https://fixture.actions.githubusercontent.com/'+l[1]})};
  if(!routes.has(p))throw Error('unexpected GET '+p);return {ok:true,redirected:false,status:200,headers:new Headers(),json:async()=>routes.get(p)};
 };
 return {opts:{env,event,proveMain:async()=>true,fetcher,clock:()=>now},scope,routes};
}
(async()=>{
 for(const [mode,successor] of [['t01_index_install',false],['t01_index_retain',false],['t01_index_retain',true]]){
  const z=setup(mode,undefined,successor),auth=await m.t01IndexedAuthorization(z.opts);a.equal(await auth(),true);
  const g=m.testGrants.get(auth),pin=g.scopeFor('retain');a.equal(pin.indexInstallOnly,mode==='t01_index_install');a.equal(pin.activeNumber,successor?36:35);
  a.throws(()=>g.scopeFor('retain'),/CLAIM/);a.throws(()=>g.mayInstall(),/NO_ARCHIVE_DDL/);
  const p=require('../scripts/production-t01-install.cjs').readIndexPlan({liffRows:5,adminRows:10,liveRows:2,managedRows:3}),target='a'.repeat(64);
  const intent={mode:'q29-a03-read-index-v1',purpose:'install-two-fixed-indexes',applicationRevision:pin.priorRevision,sourceVersionHash:pin.priorVersionHash,sourceDeploymentHash:pin.priorDeploymentHash,runtimeTargetHash:target,beforeDigest:pin.beforeDigest,afterDigest:pin.afterDigest,planDigest:p.digest};
  if(pin.indexInstallOnly){await a.rejects(()=>g.mutation('UPLOAD',{}),/MUTATION_AUTH/);a.equal(await g.claimWrite(intent),true);a.throws(()=>g.consumeWrite(p.plan,'b'.repeat(64)),/WRITE_AUTH/);a.equal(g.consumeWrite(p.plan,target),true);a.throws(()=>g.consumeWrite(p.plan,target),/WRITE_AUTH/);a.equal(g.complete(),true);}
  else{await a.rejects(()=>g.claimWrite(intent),/WRITE_AUTH/);a.equal(pin.indexCatalogProfile,'q29-a03-read-index-v1');a.throws(()=>g.complete(),/COMPLETE/);}
  for(const fault of ['native','wrong-stage','stage-log','source-log','stage-index-log','owner','device','old-kind','expired','old-approval','drift',...(mode==='t01_index_retain'?['install-log']:[]),...(successor?['prior-no-ddl','wrong-install-pin']:[])]){
   const b=setup(mode,fault,successor),x=await m.t01IndexedAuthorization(b.opts);await a.rejects(x,fault);await a.rejects(x,/TERMINAL/);
  }
  const ed=setup(mode,undefined,successor),x=await m.t01IndexedAuthorization(ed.opts);a.equal(await x(),true);ed.routes.get('/issues/comments/'+permitId).updated_at=time(1);await a.rejects(x);
  await a.rejects(()=>m.t01IndexedAuthorization({...z.opts,env:{...env,GITHUB_RUN_ATTEMPT:'2'}}),/AUTH/);
 }
 await a.rejects(()=>real.runAuthorizedT01RetainCandidate({authorize:async()=>true}),/RUNNER_AUTH/);
 console.log('Q29 indexed authorization: exact retained grants; owner/native/source/stage/expiry/mode/one-write/ref drift rejection PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
