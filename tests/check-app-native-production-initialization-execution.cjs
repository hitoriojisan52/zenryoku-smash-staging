'use strict';
const assert=require('node:assert/strict');
const {safeFailure}=require('../scripts/app-native-production-initialization-workflow.cjs');
const {targetCommitment,parsePermit,validateDispatch,verifyRun,createExecutionGuard,parseVersionWitnessRecord,verifyVersionRunEvidence,readVersionWitnessRecord,readActivationWitnessRecord,parseStandardWitnessRecord,publicationSchemaTarget,workflow,environment,job}=require('../scripts/app-native-production-initialization-execution.cjs');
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
 // GEN24: the live mutation entrypoint must preserve only fixed quota codes.
 for(const suffix of ['CONFIG','UNAVAILABLE','ACCESS_DENIED','RATE_LIMIT','HTTP_ERROR','INVALID_RESPONSE','GRAPHQL_ERROR','NO_DATA','UNKNOWN','RESERVE']){
  const code='ZS_APP_STAGE_QUOTA_PREFLIGHT_'+suffix;
  eq(safeFailure(new Error(code)),code);
 }
 eq(safeFailure(new Error('PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_NO_DATA')),'PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_NO_DATA');
 for(const value of [null,{}, {message:42},new Error('private upstream body'),new Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA\nprivate'),new Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_PRIVATE_TOKEN'),new Error('ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA extra')])eq(safeFailure(value),'PRODUCTION_INIT_WORKFLOW_NO_GO_UNKNOWN');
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
   if(url===prefix+'/issues/comments/'+(id+2)&&options.closeRecord)return {ok:true,redirected:false,json:async()=>options.closeRecord};
   if(url===prefix+'/actions/runs/'+runId){if(options.lost)throw Error('private upstream failure');if(options.expire)clock=now+3600000;return {ok:true,redirected:false,json:async()=>options.run??run}}
   throw Error('unexpected network');
  };
  const deps={env:options.env??env,event:options.event??event,fetcher,clock:()=>clock,proveMain:async()=>!options.stale||++proofs<2};
  return {deps,calls};
 };
 {
  const readOp='initial-read-evidence',readApproval='production-initialization-read-evidence';
  const readPermit={...permit,operation:readOp,approval:readApproval};
  const readComment={...comment,user:{...comment.user,id:357278270},body:JSON.stringify(readPermit)};
  const readEnv={...env,ZS_APP_PROD_INITIALIZATION_APPROVAL:readApproval};
  const readEvent={...event,inputs:{...event.inputs,operation:readOp,approval:readApproval}};
  const args={env:readEnv,event:readEvent,comment:readComment};
  throws(()=>parsePermit({...readComment,user:comment.user},id,now),/APPROVAL_RECORD/);
  throws(()=>parsePermit({...readComment,body:JSON.stringify({...readPermit,approval})},id,now),/PERMIT/);
  const gRead=await createExecutionGuard(fixture(args).deps),scope={operation:readOp,target};
  eq(await gRead.verifyPreparation({operation:readOp,targetHash:permit.targetHash}),true);
  eq(await gRead.verifyInitialRead(scope),true);
  await reject(()=>gRead.consume(scope),/READ_ONLY/);
  await reject(()=>gRead.verify({operation:versionOperation,target}),/TARGET_SCOPE/);
  await reject(()=>gRead.verifyPublicationSchema({target}),/TARGET_SCOPE/);
  await reject(()=>gRead.verifyInitialRead({operation:readOp,target:{...target,workerId:'d'.repeat(32)}}),/TARGET_SCOPE/);
  const edited=await createExecutionGuard(fixture({...args,edited:true}).deps);
  await reject(()=>edited.verifyInitialRead(scope),/APPROVAL_RECORD/);
  const regular=await createExecutionGuard(fixture().deps);
  await reject(()=>regular.verifyInitialRead(scope),/READ_ONLY/);
  const {choose}=require('../scripts/app-native-production-initialization-workflow.cjs');
  const actorEnv={...readEnv,GITHUB_ACTOR_ID:'357278270',GITHUB_ACTOR:'hitoriojisan52'},actorEvent={...readEvent,sender:{id:357278270,login:'hitoriojisan52'}};
  eq(choose(actorEnv,actorEvent),require('../scripts/app-native-production-initialization-evidence.cjs').createConfirmedInitialReadEvidenceExecutor);
  for(const inputs of [{owner_ready:'true'},{witness_record:'1'},{closure_record:'2'}])throws(()=>choose(actorEnv,{...actorEvent,inputs:{...actorEvent.inputs,...inputs}}),/WORKFLOW_NO_GO_SCOPE/);
 }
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
 const versionWitness={kind:'zs-prod-closed-version-witness-v1',revision,targetHash:permit.targetHash,runId:runId-1,versionHash:'b'.repeat(64),packageDigest:'c'.repeat(64),window:{from:now/1000-60,until:now/1000+1740},commitment:'d'.repeat(64)};
 const witnessComment={...comment,id:id+1,user:{...comment.user,id:357278270},body:JSON.stringify(versionWitness)};
 const versionRun={...run,id:runId-1,status:'completed',conclusion:'success',display_title:'ZS production closed-version-create',updated_at:new Date(now-2000).toISOString(),actor:{id:357278270,login:repo.split('/')[0]}};
 const versionJobs={total_count:1,jobs:[{id:987,run_id:versionWitness.runId,name:'execute',head_sha:revision,status:'completed',conclusion:'success',steps:[{name:'Execute exact approved production operation',status:'completed',conclusion:'success'}]}]};
 eq(parseVersionWitnessRecord(witnessComment,id+1,revision,permit.targetHash,now),versionWitness);
 eq(verifyVersionRunEvidence(versionWitness,versionRun,versionJobs,runId,now),true);
 for(const patch of [{user:{...witnessComment.user,id:1}},{updated_at:new Date(now).toISOString()},{body:JSON.stringify({...versionWitness,extra:true})},{body:JSON.stringify({...versionWitness,targetHash:'a'.repeat(64)})}])throws(()=>parseVersionWitnessRecord({...witnessComment,...patch},id+1,revision,permit.targetHash,now),/VERSION_RECORD/);
 for(const patch of [{run_attempt:2},{head_sha:'b'.repeat(40)},{conclusion:'failure'},{display_title:'ZS production closed-version-deploy'},{actor:{id:1}}])throws(()=>verifyVersionRunEvidence(versionWitness,{...versionRun,...patch},versionJobs,runId,now),/VERSION_RUN/);
 throws(()=>verifyVersionRunEvidence(versionWitness,versionRun,{total_count:1,jobs:[{...versionJobs.jobs[0],steps:[]}]},runId,now),/VERSION_JOB/);
 let evidenceReads=[];
 const evidenceFetch=async(url,o)=>{assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');evidenceReads.push(url);return new Response(JSON.stringify(url.includes('/issues/comments/')?witnessComment:url.includes('/jobs?')?versionJobs:versionRun))};
 const evidenceArgs={env,event:{...activationEvent,inputs:{...activationEvent.inputs,witness_record:String(id+1)}},targetHash:permit.targetHash,clock:()=>now,fetcher:evidenceFetch};
 eq(await readVersionWitnessRecord(evidenceArgs),versionWitness);eq(evidenceReads.length,3);
 await reject(()=>readVersionWitnessRecord({...evidenceArgs,env:{...env,GITHUB_RUN_ID:String(runId-1)}}),/VERSION_RUN/);
 // A late record is accepted only for a truly expired first-version
 // recovery, with the original success inside its own window.
 const recoverOp='recover-closed-version',recoverApproval='production-initialization-recover',afterExpiry=now+1800000;
 const recoverPermit={...permit,operation:recoverOp,approval:recoverApproval};
 throws(()=>parsePermit({...comment,body:JSON.stringify(recoverPermit)},id,now),/APPROVAL_RECORD/);
 eq(parsePermit({...comment,user:{...comment.user,id:357278270},body:JSON.stringify(recoverPermit)},id,now).operation,recoverOp);
 const lateComment={...witnessComment,created_at:new Date(afterExpiry).toISOString(),updated_at:new Date(afterExpiry).toISOString()};
 throws(()=>parseVersionWitnessRecord(lateComment,id+1,revision,permit.targetHash,afterExpiry),/VERSION_RECORD/);
 eq(parseVersionWitnessRecord(lateComment,id+1,revision,permit.targetHash,afterExpiry,{expiredRecovery:true}),versionWitness);
 throws(()=>parseVersionWitnessRecord(witnessComment,id+1,revision,permit.targetHash,now,{expiredRecovery:true}),/VERSION_RECORD/);
 const lateRun={...versionRun,run_number:runNumber-1};
 const lateArgs={...evidenceArgs,env:{...env,ZS_APP_PROD_INITIALIZATION_APPROVAL:recoverApproval},event:{...evidenceArgs.event,inputs:{...evidenceArgs.event.inputs,operation:recoverOp,approval:recoverApproval}},clock:()=>afterExpiry,requireImmediateSuccessor:true,verifyRecoveryPredecessor:async x=>x.workflow_id===workflowId,fetcher:async url=>Response.json(url.includes('/issues/comments/')?lateComment:url.includes('/jobs?')?versionJobs:lateRun)};
 eq(await readVersionWitnessRecord(lateArgs),versionWitness);
 await reject(()=>readVersionWitnessRecord({...lateArgs,verifyRecoveryPredecessor:undefined}),/RECOVERY_HISTORY/);
 await reject(()=>readVersionWitnessRecord({...lateArgs,verifyRecoveryPredecessor:async()=>false}),/RECOVERY_HISTORY/);
 await reject(()=>readVersionWitnessRecord({...lateArgs,fetcher:async url=>Response.json(url.includes('/issues/comments/')?lateComment:url.includes('/jobs?')?versionJobs:{...lateRun,updated_at:new Date(afterExpiry).toISOString()})}),/VERSION_RUN/);
 const pubApproval='production-initialization-publish',pubOperation='publish-initialization';
 const pubEnv={...env,ZS_APP_PROD_INITIALIZATION_APPROVAL:pubApproval},pubEvent={...event,inputs:{...event.inputs,operation:pubOperation,approval:pubApproval}};
 const pubComment={...comment,body:JSON.stringify({...permit,operation:pubOperation,approval:pubApproval})};
 const closeRecord={...comment,id:id+2,body:JSON.stringify({...permit,runNumber:runNumber+1,operation:'close-route',approval:'production-initialization-close',validUntil:new Date(now+3600000).toISOString()})};
 f=fixture({comment:pubComment,event:pubEvent,env:pubEnv,closeRecord});g=await createExecutionGuard(f.deps);
 const schemaProof=await g.verifyPublicationSchema({target});
 eq(publicationSchemaTarget(pubEnv,schemaProof,target.databaseId),target.workerId);
 eq(publicationSchemaTarget(pubEnv,{},target.databaseId),null);
 eq(publicationSchemaTarget({...pubEnv},schemaProof,target.databaseId),null);
 eq(publicationSchemaTarget(pubEnv,schemaProof,'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),null);
 eq(await g.verifyClosureReadiness({recordId:id+2,target,until:now/1000+1800}),true);
 await reject(()=>g.verifyClosureReadiness({recordId:id+2,target,until:now/1000+3600}),/CLOSURE_READINESS/);
 f=fixture();g=await createExecutionGuard(f.deps);await reject(()=>g.verifyPublicationSchema({target}),/TARGET_SCOPE/);
 const activationEvidence={kind:'zs-prod-closed-activation-witness-v1',versionWitness:{...versionWitness,runId:runId-2},deploymentHash:'e'.repeat(64),runId:runId-1,commitment:'f'.repeat(64)};
 const actComment={...witnessComment,body:JSON.stringify(activationEvidence)};
 const vRun={...versionRun,id:runId-2,updated_at:new Date(now-3000).toISOString()},aRun={...versionRun,display_title:'ZS production closed-version-deploy'};
 const jobFor=rid=>({total_count:1,jobs:[{...versionJobs.jobs[0],run_id:rid}]});
 let actReads=0;const actFetcher=async(url,o)=>{actReads++;assert.equal(o.method,'GET');if(url.includes('/issues/comments/'))return new Response(JSON.stringify(actComment));const prior=url.includes('/'+(runId-2));return new Response(JSON.stringify(url.includes('/jobs?')?jobFor(prior?runId-2:runId-1):prior?vRun:aRun))};
 eq(await readActivationWitnessRecord({...evidenceArgs,fetcher:actFetcher}),activationEvidence);eq(actReads,5);
 // GEN98 standard operation: owner ready and distinct publication/closure permits.
 const standardOp='standard-closed-upload',pubId=id+10,closeId=id+11;
 const stdOwner={...comment.user,id:357278270};
 const standardEnv={...env,GITHUB_ACTOR_ID:'357278270',GITHUB_ACTOR:'hitoriojisan52'};
 const standardEvent={...event,sender:stdOwner,inputs:{...event.inputs,operation:standardOp,owner_ready:'true',publication_record:String(pubId),closure_record:String(closeId)}};
 const standardComment={...comment,user:stdOwner,body:JSON.stringify({...permit,operation:standardOp})};
 const makeFuture=(rid,op,a,offset,expires)=>({...comment,id:rid,user:stdOwner,body:JSON.stringify({...permit,operation:op,approval:a,runNumber:runNumber+offset,validUntil:new Date(expires).toISOString()})});
 const pubRecord=makeFuture(pubId,'publish-initialization','production-initialization-publish',1,now+1800000),stdCloseRecord=makeFuture(closeId,'close-route','production-initialization-close',2,now+2100000);
 const standardFixture=async({e=standardEvent,p=pubRecord,c=stdCloseRecord,commentValue=standardComment}={})=>createExecutionGuard({env:standardEnv,event:e,clock:()=>now,proveMain:async()=>true,fetcher:async url=>{
  const hit=url.endsWith('/issues/comments/'+id)?commentValue:url.endsWith('/issues/comments/'+pubId)?p:url.endsWith('/issues/comments/'+closeId)?c:run;
  return Response.json(hit);
 }});
 let sg=await standardFixture();eq(await sg.verifyStandardReadiness({target}),true);eq(await sg.consume({operation:standardOp,target}),true);await reject(()=>sg.verifyStandardReadiness({target}),/STANDARD_READINESS/);
 for(const change of [{owner_ready:'false'},{publication_record:String(id)},{closure_record:''},{witness_record:'7'}])await reject(()=>standardFixture({e:{...standardEvent,inputs:{...standardEvent.inputs,...change}}}),/STANDARD_READINESS/);
 for(const records of [{p:makeFuture(pubId,'publish-initialization','production-initialization-publish',1,now+1799999)},{c:makeFuture(closeId,'close-route','production-initialization-close',2,now+2099999)},{p:makeFuture(pubId,'publish-initialization','production-initialization-publish',2,now+3600000)}]){
  sg=await standardFixture(records);await reject(()=>sg.verifyStandardReadiness({target}),/STANDARD_READINESS/);
 }
 await reject(()=>standardFixture({commentValue:{...standardComment,user:{...stdOwner,id:1}}}),/APPROVAL_RECORD/);

 // Single-run standard evidence; legacy dual-run evidence remains unchanged.
 const wStd={kind:'zs-prod-standard-closed-deployment-witness-v1',revision,targetHash:targetCommitment(target),runId:runId-1,publicationRecordId:pubId,closureRecordId:closeId,versionHash:'a'.repeat(64),retainedVersionHash:'b'.repeat(64),deploymentHash:'c'.repeat(64),packageDigest:'d'.repeat(64),window:{from:now/1000-60,until:now/1000+1740},commitment:'e'.repeat(64)};
 const recordStd={...comment,id:id+20,user:stdOwner,created_at:new Date(now-1000).toISOString(),updated_at:new Date(now-1000).toISOString(),body:JSON.stringify(wStd)};
 const runStd={...run,id:runId-1,run_number:runNumber-1,actor:stdOwner,status:'completed',conclusion:'success',display_title:'ZS production standard-closed-upload',updated_at:new Date(now-2000).toISOString()};
 const argsStd={env:standardEnv,event:{...standardEvent,inputs:{...standardEvent.inputs,operation:'publish-initialization',approval_record:String(pubId),witness_record:String(recordStd.id),closure_record:String(closeId)}},targetHash:wStd.targetHash,clock:()=>now,fetcher:async url=>Response.json(url.includes('/issues/comments/')?recordStd:url.includes('/jobs?')?jobFor(runId-1):runStd)};
 eq(parseStandardWitnessRecord(recordStd,recordStd.id,revision,wStd.targetHash,now),wStd);
 eq(await readActivationWitnessRecord(argsStd),wStd);
 // The original successful run must have finished inside its original window,
 // but a later witness record may support protective replacement only.
 const lateAt=(wStd.window.until+1)*1000,lateRecord={...recordStd,created_at:new Date(lateAt).toISOString(),updated_at:new Date(lateAt).toISOString()};
 throws(()=>parseStandardWitnessRecord(lateRecord,recordStd.id,revision,wStd.targetHash,lateAt),/STANDARD_WITNESS_RECORD/);
 const standardLateArgs={...argsStd,clock:()=>lateAt,event:{...argsStd.event,inputs:{...argsStd.event.inputs,operation:'replace-closed'}},fetcher:async url=>Response.json(url.includes('/issues/comments/')?lateRecord:url.includes('/jobs?')?jobFor(runId-1):runStd)};
 eq(await readActivationWitnessRecord(standardLateArgs),wStd);
 await reject(()=>readActivationWitnessRecord({...standardLateArgs,event:argsStd.event}),/STANDARD_WITNESS_RECORD/);
 await reject(()=>readActivationWitnessRecord({...argsStd,event:{...argsStd.event,inputs:{...argsStd.event.inputs,approval_record:String(id)}}}),/STANDARD_WITNESS_RECORD/);
 await reject(()=>readActivationWitnessRecord({...argsStd,event:{...argsStd.event,inputs:{...argsStd.event.inputs,closure_record:String(id)}}}),/STANDARD_WITNESS_RECORD/);
 throws(()=>parseStandardWitnessRecord({...recordStd,body:JSON.stringify({...wStd,retainedVersionHash:wStd.versionHash})},recordStd.id,revision,wStd.targetHash,now),/STANDARD_WITNESS_RECORD/);

 // Readiness evidence can never consume a mutation permit or start the window.
 for(const stdReadOp of ['standard-read-evidence','standard-initial-read-evidence']){
 const stdReadApproval='production-initialization-read-evidence';
 const stdReadEvent={...standardEvent,inputs:{...event.inputs,operation:stdReadOp,approval:stdReadApproval}};
 const stdReadEnv={...standardEnv,ZS_APP_PROD_INITIALIZATION_APPROVAL:stdReadApproval};
 const stdReadComment={...standardComment,body:JSON.stringify({...permit,operation:stdReadOp,approval:stdReadApproval})};
 const stdReadGuard=async(e=stdReadEvent)=>createExecutionGuard({env:stdReadEnv,event:e,clock:()=>now,proveMain:async()=>true,fetcher:async url=>Response.json(url.includes('/issues/comments/')?stdReadComment:run)});
 const rg=await stdReadGuard();
 throws(()=>rg.assertInitialReadLocal({operation:stdReadOp,target}),/INITIAL_READ_LOCAL_PROOF/);
 eq(await rg.verifyInitialRead({operation:stdReadOp,target}),true);
 if(stdReadOp==='standard-initial-read-evidence'){
  eq(rg.assertInitialReadLocal({operation:stdReadOp,target}),true);
  throws(()=>rg.assertInitialReadLocal({operation:stdReadOp,target:{...target,workerId:'d'.repeat(32)}}),/INITIAL_READ_LOCAL_PROOF/);
  let t=now;
  const local=await createExecutionGuard({env:stdReadEnv,event:stdReadEvent,clock:()=>t,proveMain:async()=>true,fetcher:async url=>Response.json(url.includes('/issues/comments/')?stdReadComment:run)});
  eq(await local.verifyInitialRead({operation:stdReadOp,target}),true);t+=15001;
  throws(()=>local.assertInitialReadLocal({operation:stdReadOp,target}),/INITIAL_READ_LOCAL_PROOF/);
 }else throws(()=>rg.assertInitialReadLocal({operation:stdReadOp,target}),/INITIAL_READ_LOCAL_PROOF/);
 await reject(()=>rg.consume({operation:stdReadOp,target}),/READ_ONLY/);
 await reject(()=>rg.verifyStandardReadiness({target}),/STANDARD_READINESS/);
 for(const change of [{owner_ready:'true'},{publication_record:String(pubId)},{closure_record:String(closeId)},{witness_record:'1'}])await reject(()=>stdReadGuard({...stdReadEvent,inputs:{...stdReadEvent.inputs,...change}}),/STANDARD_READ_SCOPE/);
 }
 console.log('Production initialization execution permit: '+n+' checks PASS (mock GitHub only)');
})().catch(e=>{console.error(e);process.exitCode=1});
