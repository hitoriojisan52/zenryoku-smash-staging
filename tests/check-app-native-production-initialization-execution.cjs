'use strict';
const assert=require('node:assert/strict');
const {targetCommitment,parsePermit,validateDispatch,verifyRun,createExecutionGuard,workflow,environment,job}=require('../scripts/app-native-production-initialization-execution.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,revision='a'.repeat(40),id=123456789,runId=234567890,workflowId=345678901,runNumber=12,now=Date.parse('2026-12-03T01:00:00Z');
const target={accountId:'b'.repeat(32),workerId:'c'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'};
const operation='closed-upload',approval='production-initialization-deploy';
const permit={kind:'zs-production-initialization-permit-v1',revision,workflowId,runNumber,operation,approval,targetHash:targetCommitment(target),validUntil:new Date(now+3600000).toISOString()};
const comment={id,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{login:repo.split('/')[0],type:'User'},created_at:new Date(now-1000).toISOString(),updated_at:new Date(now-1000).toISOString(),body:JSON.stringify(permit)};
const env={GITHUB_TOKEN:'t'.repeat(48),GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:job,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,ZS_APP_PROD_EXPECTED_SHA:revision,ZS_APP_PROD_EXECUTION_ENVIRONMENT:environment,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_INITIALIZATION_APPROVAL:approval,ZS_APP_PROD_ACCOUNT_ID:target.accountId};
const event={repository:{id:repoId,full_name:repo},ref:'main',inputs:{approval_record:String(id),expected_sha:revision,operation,approval}};
const run={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,event:'workflow_dispatch',head_branch:'main',head_sha:revision,path:workflow+'@main',status:'in_progress',conclusion:null,repository:{id:repoId,full_name:repo},head_repository:{id:repoId,full_name:repo}};
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},throws=(f,re)=>{assert.throws(f,re);n++},reject=async(f,re)=>{await assert.rejects(f,re);n++};
 const parsed=parsePermit(comment,id,now);
 const versionOperation='closed-version-create';
 const versionComment={...comment,body:JSON.stringify({...permit,operation:versionOperation})};
 const versionEvent={...event,inputs:{...event.inputs,operation:versionOperation}};
 const versionPermit=parsePermit(versionComment,id,now);
 const activationOperation='closed-version-deploy',activationEvent={...event,inputs:{...event.inputs,operation:activationOperation}};
 const activationPermit=parsePermit({...comment,body:JSON.stringify({...permit,operation:activationOperation})},id,now);
 eq(validateDispatch(env,activationEvent,activationPermit,now),runId);
 throws(()=>validateDispatch(env,activationEvent,versionPermit,now),/EVENT/);
 throws(()=>validateDispatch(env,versionEvent,activationPermit,now),/EVENT/);
 eq(validateDispatch(env,versionEvent,versionPermit,now),runId);
 throws(()=>validateDispatch(env,event,versionPermit,now),/EVENT/);
 throws(()=>validateDispatch(env,versionEvent,parsed,now),/EVENT/);
 throws(()=>parsePermit({...versionComment,body:JSON.stringify({...permit,operation:versionOperation,approval:'production-initialization-publish'})},id,now),/PERMIT/);
 eq(parsed.recordId,id);eq(validateDispatch(env,event,parsed,now),runId);eq(verifyRun(run,runId,parsed),true);
 eq(targetCommitment(target).length,64);eq(targetCommitment({...target,workerId:'d'.repeat(32)})!==permit.targetHash,true);
 throws(()=>targetCommitment({...target,accountId:'5817f07a73dbb56011012074ce1b11c5'}),/TARGET/);
 for(const c of [{id:id+1},{issue_url:'https://api.github.com/repos/other/repo/issues/517'},{author_association:'CONTRIBUTOR'},{user:{login:'other',type:'User'}},{updated_at:new Date(now).toISOString()},{minimized:true},{body:'not JSON'}])throws(()=>parsePermit({...comment,...c},id,now),/APPROVAL_RECORD/);
 for(const v of [{kind:'other'},{runNumber:0},{operation:'other'},{approval:'other'},{targetHash:'wrong'},{extra:true}])throws(()=>parsePermit({...comment,body:JSON.stringify({...permit,...v})},id,now),/PERMIT/);
 throws(()=>parsePermit(comment,id,now+3600000),/PERMIT_EXPIRED/);
 for(const e of [{GITHUB_RUN_NUMBER:String(runNumber+1)},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/other'},{GITHUB_WORKFLOW_SHA:'b'.repeat(40)},{GITHUB_JOB:'other'},{GITHUB_REPOSITORY_ID:'1'},{ZS_APP_PROD_EXECUTION_ENVIRONMENT:'stage'},{ZS_APP_PROD_FREE_CONFIRMED:'false'}])throws(()=>validateDispatch({...env,...e},event,parsed,now),/EXECUTION/);
 for(const i of [{expected_sha:'b'.repeat(40)},{approval_record:String(id+1)},{operation:'close-route'},{approval:'production-initialization-close'}])throws(()=>validateDispatch(env,{...event,inputs:{...event.inputs,...i}},parsed,now),/EVENT/);
 for(const r of [{id:runId+1},{run_number:runNumber+1},{run_attempt:2},{workflow_id:workflowId+1},{head_sha:'b'.repeat(40)},{path:'.github/workflows/other.yml'},{status:'completed',conclusion:'success'},{head_repository:{id:1,full_name:'other/repo'}}])throws(()=>verifyRun({...run,...r},runId,parsed),/RUN_PROOF/);
 const fixture=(options={})=>{
  let calls=[],reads=0,proofs=0,clock=now;
  const fetcher=async(url,o)=>{
   assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+env.GITHUB_TOKEN);calls.push(url);
   const prefix='https://api.github.com/repos/'+repo;
   if(url===prefix+'/issues/comments/'+id){reads++;if(options.deleted&&reads>1)return {ok:false,redirected:false};return {ok:true,redirected:false,json:async()=>options.edited&&reads>1?{...(options.comment??comment),updated_at:new Date(now).toISOString()}:options.comment??comment}}
   if(url===prefix+'/actions/runs/'+runId){if(options.lost)throw Error('private upstream failure');if(options.expire)clock=now+3600000;return {ok:true,redirected:false,json:async()=>options.run??run}}
   throw Error('unexpected network');
  };
  const deps={env,event:options.event??event,fetcher,clock:()=>clock,proveMain:async()=>!options.stale||++proofs<2};
  return {deps,calls};
 };
 let f=fixture(),g=await createExecutionGuard(f.deps);
 await reject(()=>g.verify({target,operation:versionOperation}),/TARGET_SCOPE/);
 await reject(()=>g.verifyPreparation({operation:versionOperation,targetHash:permit.targetHash}),/TARGET_SCOPE/);
 f=fixture({comment:versionComment,event:versionEvent});g=await createExecutionGuard(f.deps);
 await reject(()=>g.verifyPreparation({operation:versionOperation,targetHash:'d'.repeat(64)}),/TARGET_SCOPE/);
 eq(await g.verifyPreparation({operation:versionOperation,targetHash:permit.targetHash}),true);
 eq(await g.verify({target,operation:versionOperation}),true);
 eq(await g.consume({target,operation:versionOperation}),true);
 await reject(()=>g.verifyPreparation({operation:versionOperation,targetHash:permit.targetHash}),/PERMIT_CONSUMED/);
 f=fixture();g=await createExecutionGuard(f.deps);
 eq(await g.verify({target,operation}),true);eq(await g.consume({target,operation}),true);
 await reject(()=>g.consume({target,operation}),/PERMIT_CONSUMED/);await reject(()=>g.verify({target,operation}),/PERMIT_CONSUMED/);eq(f.calls.length,4);
 f=fixture();g=await createExecutionGuard(f.deps);
 await reject(()=>g.consume({target:{...target,workerId:'d'.repeat(32)},operation}),/TARGET_SCOPE/);
 await reject(()=>g.consume({target,operation}),/PERMIT_CONSUMED/);eq(f.calls.length,1);
 for(const [options,reason] of [[{lost:true},/GITHUB_UNAVAILABLE/],[{edited:true},/APPROVAL_RECORD/],[{deleted:true},/GITHUB_UNAVAILABLE/],[{stale:true},/MAIN_CHANGED/],[{expire:true},/EXECUTION/],[{run:{...run,run_number:runNumber+1}},/RUN_PROOF/]]){
  f=fixture(options);g=await createExecutionGuard(f.deps);
  await reject(()=>g.consume({target,operation}),reason);await reject(()=>g.consume({target,operation}),/PERMIT_CONSUMED/);
 }
 f=fixture();await reject(()=>createExecutionGuard({...f.deps,env:{...env,GITHUB_RUN_NUMBER:String(runNumber+1)}}),/EXECUTION/);
 f=fixture();g=await createExecutionGuard(f.deps);const pair=await Promise.allSettled([g.consume({target,operation}),g.consume({target,operation})]);eq(pair.map(x=>x.status),['fulfilled','rejected']);eq(f.calls.length,3);
 console.log('Production initialization execution permit: '+n+' checks PASS (mock GitHub only)');
})().catch(e=>{console.error(e);process.exitCode=1});
