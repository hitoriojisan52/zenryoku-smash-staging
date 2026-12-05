'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{DatabaseSync}=require('node:sqlite');
const {createClosedUploadExecutor,createClosedVersionExecutor,createStandardClosedExecutor,createStandardReadExecutor,createConfirmedClosedVersionExecutor,createClosedActivationExecutor,createConfirmedClosedActivationExecutor,createPublicationExecutor,createReplacementExecutor,createRouteCloseExecutor,verifyPrivateInputs,buildPrivateManifest,prepareConfirmedPrivateManifest,verifyReceiptSource,verifyRecordedEvidence,readRecordedEvidence}=require('../scripts/app-native-production-initialization-runner.cjs');
const {targetCommitment,workflow,environment,job}=require('../scripts/app-native-production-initialization-execution.cjs');
const {buildPlan}=require('../scripts/app-native-production-schema.cjs');
const {spec}=require('../scripts/app-native-production-target.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,revision='a'.repeat(40),account='b'.repeat(32),workerId='c'.repeat(32),databaseId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',token='t'.repeat(48),now=Date.parse('2026-12-03T01:00:00Z'),id=12345,runId=23456,workflowId=34567,runNumber=8;
const target={accountId:account,workerId,databaseId},operation='closed-upload',approval='production-initialization-deploy';
const privateTarget={revision,accountId:account,databaseId,origin:spec.origin,loginChannelId:'2012934945',messagingChannelId:'2012596717',fullLiffId:'2012934945-MPGHJQwN',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',legacyLine:{messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'},protected:{accountIds:['d'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const line={loginChannelId:privateTarget.loginChannelId,messagingChannelId:privateTarget.messagingChannelId,loginProviderId:'2005805063',messagingProviderId:'2005805063',loginAppType:'web',callback:spec.origin+'/d1-app/v1/auth/callback',ownerIdSource:'production-login-channel-basic-settings',protectedProviderIds:['2005805063']};
const env={GITHUB_TOKEN:token,GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_ACTOR:owner,GITHUB_ACTOR_ID:String(ownerId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:job,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,ZS_APP_PROD_EXPECTED_SHA:revision,ZS_APP_PROD_EXECUTION_ENVIRONMENT:environment,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_INITIALIZATION_APPROVAL:approval,ZS_APP_PROD_ACCOUNT_ID:account,ZS_APP_PROD_BOOTSTRAP_TOKEN:token,ZS_APP_PROD_ANALYTICS_TOKEN:token,ZS_APP_PROD_ZONE_READ_TOKEN:token,ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true'};
const user={id:ownerId,login:owner,type:'User'},repository={id:repoId,full_name:repo};
const event={repository,sender:user,ref:'main',inputs:{approval_record:String(id),expected_sha:revision,operation,approval}};
const permit={kind:'zs-production-initialization-permit-v1',revision,workflowId,runNumber,operation,approval,targetHash:targetCommitment(target),validUntil:new Date(now+3600000).toISOString()};
const comment={id,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user,created_at:new Date(now-1000).toISOString(),updated_at:new Date(now-1000).toISOString(),body:JSON.stringify(permit)};
const run={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,event:'workflow_dispatch',head_branch:'main',head_sha:revision,path:workflow+'@main',status:'in_progress',conclusion:null,repository,head_repository:repository};
const plan=buildPlan(),inputs={env,privateTarget,expectedTarget:target,ownerLineUserId:'U'+'1'.repeat(32),lineSecret:'l'.repeat(32),seed:'s'.repeat(64)};
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},reject=async(f,r)=>{await assert.rejects(f,r);n++},throws=(f,r)=>{assert.throws(f,r);n++};
 const {choose,safePhase,safeStandardResult}=require('../scripts/app-native-production-initialization-workflow.cjs');
 for(const op of ['closed-version-create','closed-version-deploy','publish-initialization','close-route','replace-closed']){
  const a=op==='publish-initialization'?'production-initialization-publish':(['close-route','replace-closed'].includes(op)?'production-initialization-close':approval);
  const e={...event,inputs:{...event.inputs,operation:op,approval:a,witness_record:'9',closure_record:'10',owner_ready:'true'}},en={...env,ZS_APP_PROD_INITIALIZATION_APPROVAL:a};
  eq(typeof choose(en,e),'function');
  for(const bad of [{...en,GITHUB_RUN_ATTEMPT:'2'},{...en,GITHUB_ACTOR_ID:'1'},{...en,GITHUB_SHA:'bad'},{...en,GITHUB_EVENT_NAME:'issue_comment'}])throws(()=>choose(bad,e),/WORKFLOW_NO_GO_SCOPE/);
  throws(()=>choose(en,{...e,inputs:{...e.inputs,expected_sha:'bad'}}),/WORKFLOW_NO_GO_SCOPE/);
  throws(()=>choose({...en,ZS_APP_PROD_INITIALIZATION_APPROVAL:'wrong'},{...e,inputs:{...e.inputs,approval:'wrong'}}),/WORKFLOW_NO_GO_SCOPE/);
  if(op==='publish-initialization')throws(()=>choose(en,{...e,inputs:{...e.inputs,owner_ready:'false'}}),/WORKFLOW_NO_GO_SCOPE/);
 }
 eq(safePhase('PREFLIGHT_VERIFIED',{d1Reads:234,d1Writes:0,workerRequests:8,secret:'private'}),'PRODUCTION_INIT_PHASE PREFLIGHT_VERIFIED {"d1Reads":234,"d1Writes":0,"workerRequests":8}');
 eq(safePhase('READ_METRICS',{reads:3,writes:-1,cumulative:{reads:9,writes:0},token:'private'}),'PRODUCTION_INIT_PHASE READ_METRICS {"reads":3,"cumulative_reads":9,"cumulative_writes":0}');
 eq(safePhase('PREFLIGHT_VERIFIED',{d1Reads:478,d1Writes:0,workerState:'NO_DATA',workerRequests:0,token:'private'}),'PRODUCTION_INIT_PHASE PREFLIGHT_VERIFIED {"d1Reads":478,"d1Writes":0,"workerState":"NO_DATA"}');
 eq(safePhase('PREFLIGHT_VERIFIED',{workerState:'unknown-private',workerRequests:8}),'PRODUCTION_INIT_PHASE PREFLIGHT_VERIFIED {"workerRequests":8}');
 eq(safePhase('UNKNOWN',{secret:'private'}),null);
 eq(safePhase('STANDARD_UPLOAD_PRECHECK_STOP',{reason:'rate_refresh',secret:'private'}),'PRODUCTION_INIT_PHASE STANDARD_UPLOAD_PRECHECK_STOP {"reason":"rate_refresh"}');
 eq(safePhase('STANDARD_UPLOAD_PRECHECK_STOP',{reason:'private'}),'PRODUCTION_INIT_PHASE STANDARD_UPLOAD_PRECHECK_STOP');
 eq(safePhase('STANDARD_UPLOAD_HTTP_RESULT',{status:403,body:'private'}),'PRODUCTION_INIT_PHASE STANDARD_UPLOAD_HTTP_RESULT {"status":403}');
 eq(safePhase('STANDARD_UPLOAD_HTTP_DISPATCH',{secret:'private'}),'PRODUCTION_INIT_PHASE STANDARD_UPLOAD_HTTP_DISPATCH');
 eq(safePhase('STANDARD_UPLOAD_API_ENVELOPE',{success:'false',errorCodes:[10000,'secret',-1,10021],message:'private'}),'PRODUCTION_INIT_PHASE STANDARD_UPLOAD_API_ENVELOPE {"success":"false","errorCodes":[10000,10021]}');
 eq(safePhase('STANDARD_INITIAL_SQL_DISPATCH',{batch:1,token:'private'}),'PRODUCTION_INIT_PHASE STANDARD_INITIAL_SQL_DISPATCH {"batch":1}');
 eq(safePhase('STANDARD_INITIAL_SQL_HTTP_RESULT',{batch:2,status:403,body:'private'}),'PRODUCTION_INIT_PHASE STANDARD_INITIAL_SQL_HTTP_RESULT {"batch":2,"status":403}');
 eq(safePhase('STANDARD_INITIAL_SQL_HTTP_RESULT',{batch:3,status:'private',body:'private'}),'PRODUCTION_INIT_PHASE STANDARD_INITIAL_SQL_HTTP_RESULT');
 eq(safePhase('STANDARD_INITIAL_SQL_PRECHECK_STOP',{batch:2,reason:'reset_elapsed',secret:'private'}),'PRODUCTION_INIT_PHASE STANDARD_INITIAL_SQL_PRECHECK_STOP {"batch":2,"reason":"reset_elapsed"}');
 eq(safePhase('STANDARD_INITIAL_SQL_PRECHECK_STOP',{batch:1,reason:'private'}),'PRODUCTION_INIT_PHASE STANDARD_INITIAL_SQL_PRECHECK_STOP {"batch":1}');
 eq(safePhase('STANDARD_INITIAL_SQL_BATCH_VERIFIED',{batch:1,rowsRead:396,rowsWritten:0,body:'private'}),'PRODUCTION_INIT_PHASE STANDARD_INITIAL_SQL_BATCH_VERIFIED {"batch":1,"rowsRead":396,"rowsWritten":0}');
 const standardDispatch={...event,inputs:{...event.inputs,operation:'standard-closed-upload',owner_ready:'true',publication_record:String(id+1),closure_record:String(id+2)}};
 eq(choose(env,standardDispatch),require('../scripts/app-native-production-initialization-runner.cjs').createConfirmedStandardClosedExecutor);
 for(const change of [{owner_ready:'false'},{owner_ready:'TRUE'},{publication_record:''},{publication_record:'01'},{publication_record:'9007199254740992'},{closure_record:String(id)},{closure_record:String(id+1)},{publication_record:String(id)},{witness_record:'123'},{approval:'production-initialization-publish'}])throws(()=>choose(env,{...standardDispatch,inputs:{...standardDispatch.inputs,...change}}),/WORKFLOW_NO_GO_SCOPE/);
 for(const op of ['closed-version-create','closed-version-deploy','publish-initialization','close-route','replace-closed']){
  const a=op==='publish-initialization'?'production-initialization-publish':(['close-route','replace-closed'].includes(op)?'production-initialization-close':approval);
  throws(()=>choose({...env,ZS_APP_PROD_INITIALIZATION_APPROVAL:a},{...standardDispatch,inputs:{...standardDispatch.inputs,operation:op,approval:a,witness_record:'9'}}),/WORKFLOW_NO_GO_SCOPE/);
 }
 const stdWindow={from:Math.floor(now/1000),until:Math.floor(now/1000)+1800},stdHashes={targetHash:'1'.repeat(64),versionHash:'2'.repeat(64),retainedVersionHash:'3'.repeat(64),deploymentHash:'4'.repeat(64),packageDigest:'5'.repeat(64)};
 const stdWitness={kind:'zs-prod-standard-closed-deployment-witness-v1',revision,runId,publicationRecordId:id+1,closureRecordId:id+2,...stdHashes,window:stdWindow,commitment:'6'.repeat(64)};
 const stdResult={state:'standard-closed-deployment-verified',revision,...stdHashes,window:stdWindow,standardWitness:stdWitness,deploymentAllowed:false,publicationAllowed:false,registrationVerified:false};
 eq(safeStandardResult({...stdResult,secret:'private'},env,standardDispatch),{state:stdResult.state,targetHash:stdHashes.targetHash,window:stdWindow,standardWitness:stdWitness,deploymentAllowed:false,publicationAllowed:false,generalReleaseAllowed:false,registrationVerified:false});
 for(const change of [{state:'unknown'},{deploymentAllowed:true},{publicationAllowed:true},{registrationVerified:true},{versionHash:'7'.repeat(64)},{window:{...stdWindow,until:stdWindow.until+1}}])throws(()=>safeStandardResult({...stdResult,...change},env,standardDispatch),/WORKFLOW_NO_GO_SCOPE/);
 for(const change of [{commitment:'private'},{runId:runId+1},{publicationRecordId:id+3},{closureRecordId:id+1},{revision:'e'.repeat(40)},{secret:'private'},{window:{...stdWindow,secret:'private'}}])throws(()=>safeStandardResult({...stdResult,standardWitness:{...stdWitness,...change}},env,standardDispatch),/WORKFLOW_NO_GO_SCOPE/);
 for(const srOp of ['standard-read-evidence','standard-initial-read-evidence']){
 const srApproval='production-initialization-read-evidence',srDispatch={...event,inputs:{...event.inputs,operation:srOp,approval:srApproval}},srEnv={...env,ZS_APP_PROD_INITIALIZATION_APPROVAL:srApproval};
 eq(typeof choose(srEnv,srDispatch),'function');
 for(const change of [{owner_ready:'true'},{publication_record:'2'},{closure_record:'3'},{witness_record:'4'}])throws(()=>choose(srEnv,{...srDispatch,inputs:{...srDispatch.inputs,...change}}),/WORKFLOW_NO_GO_SCOPE/);
 }
 const candidateWorkflow=read('.github/workflows/app-native-production-initialization.yml');
 eq(candidateWorkflow.includes('  workflow_dispatch:'),true);
 eq(/^  (push|issue_comment|workflow_run|schedule):/m.test(candidateWorkflow),false);
 eq(candidateWorkflow.includes('group: app-native-business-production'),true);
 eq(candidateWorkflow.includes('cancel-in-progress: false'),true);
 eq(candidateWorkflow.includes('          - standard-closed-upload\n'),true);
 eq(candidateWorkflow.includes('      publication_record:\n        type: string\n        required: false'),true);
 eq(candidateWorkflow.includes("inputs.operation == 'standard-closed-upload' && inputs.approval == 'production-initialization-deploy' && inputs.owner_ready && inputs.publication_record && inputs.closure_record && !inputs.witness_record"),true);
 eq(verifyPrivateInputs(inputs),permit.targetHash);
 const confirmedEvent={...event,inputs:{...event.inputs,operation:'closed-version-create'}};
 throws(()=>createConfirmedClosedVersionExecutor({env,event:confirmedEvent,read,proveMain:()=>true}),/CONFIRMED_CONFIG/);
 throws(()=>createConfirmedClosedVersionExecutor({env,event,read,proveMain:()=>true}),/APPROVAL/);
 throws(()=>createConfirmedClosedActivationExecutor({env,event:{...event,inputs:{...event.inputs,operation:'closed-version-deploy'}},read,proveMain:()=>true}),/CONFIRMED_CONFIG/);

 // Fictional IDs only; the real entry point never accepts these test pins.
 const {createHash}=require('node:crypto');
 const manifestInputs={revision,target,receipt:{deploymentId:privateTarget.receiptDeploymentId,folderId:privateTarget.receiptFolderId},protectedInventory:privateTarget.protected,line,ownerLineUserId:inputs.ownerLineUserId};
 const pins={targetHash:permit.targetHash,receiptFolderHash:createHash('sha256').update(manifestInputs.receipt.folderId,'utf8').digest('hex')};
 const assembled=buildPrivateManifest(manifestInputs,pins);
 eq(assembled,privateTarget);
 eq(verifyPrivateInputs({...inputs,privateTarget:assembled}),permit.targetHash);
 eq(Object.hasOwn(assembled,'ownerLineUserId'),false);
 eq(Object.hasOwn(assembled,'lineSecret'),false);
 eq(assembled.protected===privateTarget.protected,false);
 throws(()=>prepareConfirmedPrivateManifest(manifestInputs),/MANIFEST_INFRASTRUCTURE/);
 throws(()=>buildPrivateManifest({...manifestInputs,target:{...target,workerId:'e'.repeat(32)}},pins),/MANIFEST_INFRASTRUCTURE/);
 throws(()=>buildPrivateManifest({...manifestInputs,receipt:{...manifestInputs.receipt,folderId:'wrong-folder'}},pins),/MANIFEST_RECEIPT/);
 throws(()=>buildPrivateManifest({...manifestInputs,receipt:{...manifestInputs.receipt,deploymentId:privateTarget.protected.receiptDeploymentIds[0]}},pins),/REUSED_receiptDeploymentId/);
 throws(()=>buildPrivateManifest({...manifestInputs,protectedInventory:{...privateTarget.protected,accountIds:[account]}},pins),/REUSED_accountId/);
 throws(()=>buildPrivateManifest({...manifestInputs,line:{...line,loginProviderId:'9000000000'}},pins),/LINE_TARGET/);
 throws(()=>buildPrivateManifest({...manifestInputs,ownerLineUserId:'invalid'},pins),/PRIVATE_IDENTITY/);
 throws(()=>buildPrivateManifest({...manifestInputs,revision:'wrong'},pins),/FORMAT_revision/);

 for(const x of [{privateTarget:{...privateTarget,loginChannelId:'9000000001',fullLiffId:'9000000001-abcdef'}},{expectedTarget:{...target,databaseId:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'}},{ownerLineUserId:'invalid'},{seed:'short'}])throws(()=>verifyPrivateInputs({...inputs,...x}),/PRIVATE_/);

 const historicalSha='d34bbe51a4d2bb2c48bbdf0fae3ccfbdb49738d1',historicalRun={id:46925184659,workflow_id:438450477,head_sha:historicalSha,path:'.github/workflows/app-native-production-receipt.yml',head_branch:'main',event:'workflow_dispatch',run_attempt:1,status:'completed',conclusion:'success',repository:{id:repoId},head_repository:{id:repoId}};
 const historicalJobs={total_count:2,jobs:[{id:143617815313,name:'commitment',run_id:historicalRun.id,head_sha:historicalSha,status:'completed',conclusion:'success'},{id:143617978604,name:'connect-existing',run_id:historicalRun.id,head_sha:historicalSha,status:'completed',conclusion:'success',steps:[{name:'Verify existing organization deployment and signed capability',status:'completed',conclusion:'success'}]}]};
 const historyComments=[{id:7321067414,at:'2026-12-01T18:30:52Z',body:'Messaging API channel=2012596717、provider「全力☆スマッシュ」=2005805063、bot basic ID=@983lkprz。実画面報告でありAPI読戻しではない。'},{id:7346180242,at:'2026-12-02T12:59:12Z',body:'本番Full LIFF 2012934945-MPGHJQwN、endpoint https://zenryoku-smash-app-prd.zensuma.workers.dev/d1-app/liff/。Web app ON、callback一致、旧公式@983lkprz連携'}].map(x=>({id:x.id,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user,created_at:x.at,updated_at:x.at,body:x.body}));
 const history={run:historicalRun,jobs:historicalJobs,comments:historyComments,read};
 eq(verifyReceiptSource(read),true);
 const proof=verifyRecordedEvidence(history);
 eq(proof,{receiptHistoryVerified:true,receiptCurrentDeploymentVerified:false,lineConsoleEvidenceVerified:true,lineAuthenticationVerified:false,deploymentAllowed:false});
 throws(()=>verifyRecordedEvidence({...history,run:{...historicalRun,run_attempt:2}}),/RECEIPT_HISTORY/);
 throws(()=>verifyRecordedEvidence({...history,run:{...historicalRun,head_sha:revision}}),/RECEIPT_HISTORY/);
 throws(()=>verifyRecordedEvidence({...history,jobs:{...historicalJobs,total_count:3}}),/RECEIPT_HISTORY/);
 throws(()=>verifyRecordedEvidence({...history,jobs:{...historicalJobs,jobs:historicalJobs.jobs.map(j=>({...j,steps:[]}))}}),/RECEIPT_HISTORY/);
 throws(()=>verifyRecordedEvidence({...history,comments:historyComments.map(c=>({...c,updated_at:'2026-12-03T00:00:00Z'}))}),/LINE_HISTORY/);
 throws(()=>verifyRecordedEvidence({...history,comments:historyComments.map(c=>({...c,body:'unknown'}))}),/LINE_HISTORY/);
 throws(()=>verifyReceiptSource(p=>p.endsWith('Code.gs')?read(p)+'\n// drift\n':read(p)),/RECEIPT_SOURCE_DRIFT/);
 let historicalReads=[];const historicalFetcher=async(url,o)=>{
  eq(o.method,'GET');eq(o.redirect,'manual');eq(o.headers.authorization,'Bearer '+token);historicalReads.push(url);
  if(url.endsWith('/actions/runs/46925184659'))return new Response(JSON.stringify(historicalRun));
  if(url.endsWith('/actions/runs/46925184659/jobs?per_page=100'))return new Response(JSON.stringify(historicalJobs));
  const c=historyComments.find(c=>url.endsWith('/issues/comments/'+c.id));if(!c)throw Error('unexpected');return new Response(JSON.stringify(c));
 };
 eq(await readRecordedEvidence({token,read,fetcher:historicalFetcher}),proof);eq(historicalReads.length,4);
 await reject(()=>readRecordedEvidence({token,read,fetcher:async()=>new Response('',{status:403})}),/EVIDENCE_READ/);

 // Recompile only the three modules with the private target pin replaced by
 // the fictional target commitment. Keep all authorization, quota, SQL and
 // transport code unchanged. The private metadata supply is a test double.
 // No real IDs, network, secret or production permit is used.
 async function withInitialFixture(fn){
  const Module=require('node:module'),files=['app-native-production-initialization-evidence.cjs','app-native-production-initialization-runner.cjs','app-native-production-metadata.cjs'].map(p=>require.resolve('../scripts/'+p)),saved=files.map(p=>require.cache[p]);
  const pin=require(files[0]).targetHash;
  try{
   for(const p of files){
    const source=fs.readFileSync(p,'utf8');
    assert.equal(source.split(pin).length,2);
    const m=new Module(p,module);m.filename=p;m.paths=Module._nodeModulePaths(path.dirname(p));require.cache[p]=m;
    m._compile(source.replace(pin,permit.targetHash),p);
   }
   require(files[2]).supplyVersionInputs=async({verifyPreparation,env})=>{
    assert.equal(await verifyPreparation(),true);
    return {privateTarget:{...privateTarget,revision:env.GITHUB_SHA},expectedTarget:target,line,receiptMetadataVerified:true,receiptHistoryVerified:true,receiptLiveProbePerformed:false,lineConsoleEvidenceVerified:true,lineAuthenticationVerified:false};
   };
   await fn(require(files[1]));
  }finally{
   for(let i=0;i<files.length;i++){if(saved[i])require.cache[files[i]]=saved[i];else delete require.cache[files[i]]}
  }
 }
 const exercise=async (variant,versionOnly=false,confirmedRunner=null)=>{
  const standard=variant.startsWith('standard-'),standardInitialRead=variant.startsWith('standard-initial-read-'),standardRead=standardInitialRead||variant.startsWith('standard-read-'),initial=!!confirmedRunner,missing=initial&&!standard&&variant!=='initial-observed'||variant==='worker-missing'||variant==='standard-no-data'||variant==='standard-read-worker-no-data'||['standard-initial-read-both','standard-initial-read-worker','standard-initial-read-schema','standard-initial-read-rest-missing','standard-initial-read-row','standard-initial-read-post-drift','standard-initial-upload-no-data','standard-initial-upload-lost','standard-initial-upload-publication-high','standard-initial-upload-publication-expired','standard-initial-upload-rest-missing'].includes(variant);
  let clockNow=now;
  const liveEnv={...env,ZS_APP_PROD_KEY_SEED:inputs.seed,ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET:inputs.lineSecret,ZS_APP_PROD_OWNER_LINE_USER_ID:inputs.ownerLineUserId,ZS_APP_PROD_GAS_CLASPRC_JSON:'{"fixture":true}'};
  const priorRuns=new Map(),priorComments=new Map(),ackFixture=new Map();
  let currentPermitId=id;
  const readPhases=[];
  const shortRate=['standard-initial-read-short-rate','standard-initial-read-short-rate-expired','standard-initial-upload-short-rate'].includes(variant);
  const db=new DatabaseSync(':memory:');let current=null,puts=0,versionPosts=0,versionReads=0,sql=0,analytics=0,permitReads=0,receipts=0,lines=0;
  let activation=false,activationPosts=0,activeDeployment=null,activePack=null,phase=0,routeOn=false,publicationPosts=0,closurePosts=0,replacementPosts=0,closeRecord=null,closedDeployment=null;
  const activationRunId=runId+1,activationRunNumber=runNumber+1;
  const firstVersionId='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',secondVersionId='dddddddd-dddd-dddd-dddd-dddddddddddd',closedVersionId='eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee',versionOperation='closed-version-create';let versionId=firstVersionId,previous=null;
  const selectedOperation=standardInitialRead?'standard-initial-read-evidence':standardRead?'standard-read-evidence':standard?'standard-closed-upload':versionOnly?versionOperation:operation;
  const selectedApproval=standardRead?'production-initialization-read-evidence':approval;
  const selectedEvent={...event,inputs:{...event.inputs,operation:selectedOperation,approval:selectedApproval,...(standard&&!standardRead?{owner_ready:variant==='standard-not-ready'?'false':'true',publication_record:String(id+11),closure_record:String(id+12)}:{})}};
  let selectedComment=standard?{...comment,body:JSON.stringify({...permit,operation:selectedOperation,approval:selectedApproval})}:versionOnly&&variant!=='wrong-permit'?{...comment,body:JSON.stringify({...permit,operation:versionOperation})}:comment;
  let oldPack=null,retainedPin=null;
  if(standard){
   const from=now/1000-3600,until=from+1800;
   oldPack=require('../scripts/app-native-production-initialization-package.cjs').prepareInitializationPackage({input:privateTarget,line,ownerLineUserId:inputs.ownerLineUserId,lineSecret:inputs.lineSecret,seed:inputs.seed,mode:'active',from,until,now:from*1000,read});
   retainedPin={number:2,from,until,revision,digest:oldPack.digest,hash:require('../scripts/app-native-production-initialization-transport.cjs').versionHash(firstVersionId)};
   versionId=secondVersionId;
  }
  try{
   db.exec('PRAGMA foreign_keys=ON');for(const q of plan.batch)db.prepare(q.sql).all(...q.params);
   if(['schema','standard-read-schema','standard-initial-read-schema'].includes(variant))db.exec('CREATE TABLE runner_unexpected(x)');
   const reply=(result,result_info,noRate=false)=>new Response(JSON.stringify({success:true,result,...(result_info?{result_info}:{})}),standard&&!noRate&&!['standard-rest-missing','standard-initial-read-rest-missing'].includes(variant)?{headers:{'ratelimit':'"default";r=1100;t=299'}}:undefined);
   const githubFetcher=async(url,o)=>{
    assert.equal(o.method,'GET');
    if(shortRate&&(analytics===2||analytics===4))clockNow+=1100; // remote proof takes > one second
    if(url.endsWith('/issues/comments/'+currentPermitId)){permitReads++;return new Response(JSON.stringify(variant==='revoked'&&permitReads>1?{...selectedComment,body:'revoked'}:selectedComment))}
    if(standard&&(url.endsWith('/issues/comments/'+(id+11))||url.endsWith('/issues/comments/'+(id+12)))){
     const pub=url.endsWith('/'+(id+11)),rec={...comment,id:id+(pub?11:12),body:JSON.stringify({...permit,operation:pub?'publish-initialization':'close-route',approval:pub?'production-initialization-publish':'production-initialization-close',runNumber:runNumber+(pub?1:2),validUntil:new Date(now+(variant==='standard-expired-ready'?1000:3600000)).toISOString()})};
     return Response.json(rec);
    }
    if(closeRecord&&url.endsWith('/issues/comments/'+(id+1)))return new Response(JSON.stringify(closeRecord));
    for(const [path,value] of ackFixture)if(url.endsWith(path))return Response.json(value);
    if(initial){
     for(const [i,c] of priorComments)if(url.endsWith('/issues/comments/'+i))return Response.json(c);
     for(const [i,r] of priorRuns){
      if(url.endsWith('/actions/runs/'+i))return Response.json(r);
      if(url.endsWith('/actions/runs/'+i+'/jobs?per_page=100'))return Response.json({total_count:1,jobs:[{id:i+100000,name:'execute',run_id:i,head_sha:revision,status:'completed',conclusion:'success',steps:[{name:'Execute exact approved production operation',status:'completed',conclusion:'success'}]}]});
     }
    }
    assert.ok(url.endsWith('/actions/runs/'+(runId+phase)));return new Response(JSON.stringify({...run,id:runId+phase,run_number:runNumber+phase}));
   };
   const fetcher=async(url,o)=>{
    const method=o.method;assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+token);
    const root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account;
    if(url===root+'graphql'){
     analytics++;const q=JSON.parse(o.body);
     if(q.query.includes('d1AnalyticsAdaptiveGroups')){
      if(variant==='standard-initial-read-denied')return new Response('',{status:403});
      return new Response(JSON.stringify({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:['no-data','standard-read-d1-no-data','standard-initial-read-both','standard-initial-read-d1','standard-initial-read-schema','standard-initial-read-rest-missing','standard-initial-read-row','standard-initial-read-post-drift','standard-initial-upload-no-data','standard-initial-upload-lost','standard-initial-upload-publication-high','standard-initial-upload-publication-expired','standard-initial-upload-rest-missing'].includes(variant)&&!(variant==='standard-initial-upload-publication-high'&&phase===1)?[]:[{dimensions:{date:'2026-12-03'},sum:{rowsRead:variant==='standard-initial-read-high'||variant==='standard-initial-upload-publication-high'&&phase===1?3499999:10,rowsWritten:0}}]}]}}}));
     }
     return new Response(JSON.stringify({data:{viewer:{accounts:[{workersInvocationsAdaptive:missing?[]:[{sum:{requests:10}}]}]}}}));
    }
    if(url.startsWith(root+'zones?'))return reply([],{page:1,count:0,total_count:0,total_pages:0});
    const p=url.slice(prefix.length),wid=variant==='target'?'e'.repeat(32):workerId;
    const w={name:spec.worker,id:wid,deployed_on:activeDeployment?activeDeployment.created_on:current&&!versionOnly?'deployed':null,subdomain:{enabled:variant==='public'||routeOn||variant==='standard-initial-read-post-drift'&&sql===2,previews_enabled:false},observability:{enabled:variant==='observability'},logpush:false},d={name:spec.database,uuid:databaseId,num_tables:59},page={page:1,count:1,total_count:1};
    if(method==='POST'&&p==='/workers/workers/'+wid+'/versions?deploy=false'){
     assert.equal(versionOnly,true);versionPosts++;assert.equal(permitReads,2);
     const body=JSON.parse(o.body);assert.equal(body.cache_options.enabled,false);assert.equal(body.bindings.find(b=>b.name==='APP_NATIVE_BUSINESS_ENABLED').text,'false');
     if(phase>0){assert.equal(previous,null);previous=current;versionId=secondVersionId;}
     current=body;if(variant==='lost'||variant==='recover-lost'&&phase>0)throw Error('unknown');return reply({id:variant==='bad-ack'?'invalid':versionId});
    }
    if(method==='PATCH'){
     assert.equal(p,'/workers/workers/'+wid);assert.equal(permitReads,standard&&initial&&phase===1?7:2);
     const pubPhase=standard?1:variant.startsWith('recover-')?3:2;
     const body=JSON.parse(o.body);assert.deepEqual(body,{subdomain:{enabled:phase===pubPhase,previews_enabled:false}});
     assert.ok(phase===pubPhase||phase===pubPhase+1);if(phase===pubPhase)publicationPosts++;else closurePosts++;
     routeOn=body.subdomain.enabled;
     // Advance only after mutation, leaving all pre-PATCH checks unchanged.
     if(routeOn&&variant==='initial-publication-ack-900')clockNow=now+900000;
     if(routeOn&&variant==='initial-publication-ack-899')clockNow=now+901000;
     if(routeOn&&variant==='initial-publication-ack-expired')clockNow=now+1800000;
     return reply({...w,subdomain:{enabled:routeOn,previews_enabled:false}});
    }
    if(method==='PUT'&&(phase===4||standard&&phase===3)){
     replacementPosts++;assert.equal(p,'/workers/scripts/'+spec.worker);assert.equal(permitReads,2);assert.equal(routeOn,false);
     const metadata=JSON.parse(await o.body.get('metadata').text());
     assert.deepEqual(metadata.bindings,[]);
     activePack={metadata,modules:{[metadata.main_module]:await o.body.get(metadata.main_module).text()}};
     if(standard)closedDeployment={id:'ffffffff-ffff-ffff-ffff-ffffffffffff',strategy:'percentage',versions:[{version_id:closedVersionId,percentage:100}],created_on:new Date(clockNow).toISOString()};
     return reply({id:spec.worker});
    }
    if(method==='PUT'){
     assert.equal(versionOnly,false);
     puts++;assert.equal(p,'/workers/scripts/'+spec.worker);assert.equal(permitReads,standard&&initial?7:2);
     const metadata=JSON.parse(await o.body.get('metadata').text()),modules={};
     for(const [k,v] of o.body.entries())if(k!=='metadata')modules[k]=await v.text();
     assert.equal(metadata.bindings.find(x=>x.name==='APP_NATIVE_BUSINESS_ENABLED').text,'false');
     current={metadata,modules};
     if(standard){
      if(variant==='standard-initial-upload-http-403'||variant==='standard-initial-upload-error-envelope'){current=null;return new Response(JSON.stringify({success:false,errors:[{code:10000,message:'private diagnostic'}]}),{status:variant.endsWith('403')?403:200});}
      activeDeployment={id:'cccccccc-cccc-cccc-cccc-cccccccccccc',strategy:'percentage',versions:[{version_id:versionId,percentage:100}],created_on:new Date(clockNow).toISOString()};if(['standard-lost','standard-initial-upload-lost'].includes(variant))throw Error('unknown')}
     if(variant==='lost')throw Error('unknown');return reply({id:spec.worker});
    }
    if(method==='POST'&&p==='/workers/scripts/'+spec.worker+'/deployments'){
     assert.equal(activation,true);activationPosts++;assert.equal(permitReads,2);
     assert.deepEqual(JSON.parse(o.body),{strategy:'percentage',versions:[{version_id:versionId,percentage:100}]});
     activeDeployment={id:'cccccccc-cccc-cccc-cccc-cccccccccccc',strategy:'percentage',versions:[{version_id:versionId,percentage:100}],created_on:new Date(clockNow).toISOString()};
     activePack={metadata:{main_module:current.main_module,compatibility_date:current.compatibility_date,bindings:current.bindings},modules:Object.fromEntries(current.modules.map(m=>[m.name,Buffer.from(m.content_base64,'base64').toString('utf8')]))};
     if(variant==='activation-lost')throw Error('unknown');return reply(activeDeployment);
    }
    if(method==='POST'){
     sql++;assert.equal(p,'/d1/database/'+databaseId+'/query');const {batch}=JSON.parse(o.body);
     assert.ok(batch.every(x=>x.sql.startsWith('SELECT ')&&!x.sql.includes('quota_probe')));
     if(variant==='standard-initial-read-http-403')return new Response('{}',{status:403});
     if(variant==='standard-initial-read-unknown')throw Error('private network diagnostic');
     if(variant==='standard-initial-read-second-unknown'&&sql===2)throw Error('private network diagnostic');
     return reply(batch.map((x,i)=>({success:true,results:variant==='standard-initial-read-row'&&sql===2&&x.sql.startsWith('SELECT 1 AS occupied')&&i===batch.findIndex(v=>v.sql.startsWith('SELECT 1 AS occupied'))?[{occupied:1}]:db.prepare(x.sql).all(...x.params),meta:{rows_read:1,rows_written:0}})),undefined,variant==='standard-initial-read-headerless');
    }
    assert.equal(method,'GET');
    if(p==='/workers/workers?page=1&per_page=100'){
     if(shortRate&&(analytics===2||analytics===4)&&!routeOn){
      clockNow+=variant==='standard-initial-read-short-rate-expired'&&sql===1?1100:50;
      return new Response(JSON.stringify({success:true,result:[w],result_info:page}),{headers:{ratelimit:'"default";r=1100;t=1','ratelimit-policy':'"default";q=1200;w=300'}});
     }
      return reply([w],page,((variant==='standard-initial-read-refresh-missing'||variant==='standard-initial-upload-rest-missing')&&analytics===2&&sql<2)||(variant==='standard-initial-upload-final-rate-missing'&&readPhases.some(x=>x.name==='STANDARD_UPLOAD_INTENT')));
    }
    if(p==='/workers/workers/'+wid)return reply(w);
    if(p==='/pages/projects?page=1&per_page=10')return reply(variant==='initial-pages-present'?[{name:'fixture'}]:[],{page:1,count:0,total_count:0,total_pages:1,per_page:10});
    if(p==='/workers/subdomain')return reply({subdomain:spec.subdomain});
    if(p==='/d1/database?page=1&per_page=100')return reply([d],page);
    if(p==='/d1/database/'+databaseId)return reply(d);
    if(p==='/workers/domains?service='+spec.worker)return reply([]);
    if(p==='/workers/scripts')return reply(versionOnly&&!activeDeployment&&!(current&&variant.includes('legacy-list'))?[]:[{id:spec.worker,routes:[]}]);
    if(p==='/workers/workers/'+wid+'/versions?page=1&per_page=100'){
     if(standard){const entries=[{id:firstVersionId,number:2},...(current?[{id:versionId,number:3}]:[]),...(closedDeployment?[{id:closedVersionId,number:4}]:[])];return reply(entries,{page:1,count:entries.length,total_count:entries.length,total_pages:1})}
     assert.equal(versionOnly,true);
     const entries=current?(previous?[{id:firstVersionId,number:1,urls:[]},{id:versionId,number:2,urls:[]}]:[{id:variant==='wrong-inventory'?'dddddddd-dddd-dddd-dddd-dddddddddddd':versionId,number:1,urls:[]}]):[];
     return reply(entries,{page:1,count:entries.length,total_count:entries.length,total_pages:entries.length?1:0});
    }
    if(standard&&p.startsWith('/workers/workers/'+wid+'/versions/')&&p.endsWith('?include=modules')){
     const old=p.includes('/'+firstVersionId+'?'),pack=old?oldPack:{...current,main:current.metadata.main_module};
     const meta=pack.metadata,bindings=meta.bindings.map(({text,...b})=>b.type==='secret_text'?b:{...b,...(text!==undefined?{text}:{})});
     if(old&&variant==='standard-retained-drift')bindings.find(b=>b.name==='APP_NATIVE_BUSINESS_ENABLED').text='true';
     return reply({id:old?firstVersionId:versionId,number:old?2:3,urls:[],created_on:old?new Date(retainedPin.from*1000).toISOString():activeDeployment.created_on,main_module:meta.main_module,compatibility_date:meta.compatibility_date,cache_options:{enabled:false},bindings,modules:Object.entries(pack.modules).map(([name,source])=>({name,content_type:'application/javascript+module',content_base64:Buffer.from(source).toString('base64')}))});
    }
    if(p==='/workers/workers/'+wid+'/versions/'+versionId+'?include=modules'||previous&&p==='/workers/workers/'+wid+'/versions/'+firstVersionId+'?include=modules'){
     assert.equal(versionOnly,true);versionReads++;const old=previous&&p.endsWith('/'+firstVersionId+'?include=modules'),body=old?previous:current;
     const bindings=body.bindings.map(({text,...b})=>b.type==='secret_text'?b:{...b,...(text!==undefined?{text}:{})});
     return reply({...body,bindings,id:old?firstVersionId:versionId,number:old||!previous?1:2,created_on:new Date(old||!previous?now:clockNow).toISOString(),urls:variant==='version-url'?['https://unexpected.invalid']:[]});
    }
    const tail=p.split('/workers/scripts/'+spec.worker)[1];
    if(tail==='/schedules')return reply({schedules:[]});
    if(tail==='/deployments')return reply({deployments:closedDeployment?[closedDeployment,activeDeployment]:activeDeployment?[activeDeployment]:[]});
    if(tail==='/deployments?page=1&per_page=100'){const list=standard&&activeDeployment?[activeDeployment]:variant==='initial-legacy-list-deployed'?[{id:'unexpected'}]:[];return reply({deployments:list},{page:1,count:standard?list.length:0,total_count:standard?list.length:0,total_pages:standard&&list.length?1:0},variant==='standard-initial-read-headerless')}
    if(tail==='/settings')return reply({bindings:((activePack??current)?.metadata?.bindings??[]).map(({text,...b})=>b.type==='secret_text'?b:{...b,...(text!==undefined?{text}:{})}),compatibility_date:(activePack??current)?.metadata?.compatibility_date});
    if(tail==='/secrets')return reply(((activePack??current)?.metadata?.bindings??[]).filter(b=>b.type==='secret_text').map(b=>({name:b.name,type:b.type})));
    if(tail==='/subdomain')return reply(w.subdomain);
    if(tail==='/content/v2'){const f=new FormData();for(const [k,v] of Object.entries((activePack??current).modules))f.append(k,new Blob([v]),k.split('/').at(-1));return new Response(f)}
    throw Error('unexpected path');
   };
   const confirmedArgs=(e,en)=>({env:en,event:e,read,clock:()=>clockNow,proveMain:async()=>true,githubFetcher,fetcher,report:(name,data)=>readPhases.push({name,data})});
   if(standard){
    const args={...inputs,retainedPin,event:selectedEvent,read,clock:()=>clockNow,proveMain:async()=>true,githubFetcher,fetcher,verifyLine:async()=>{lines++;return line},verifyReceipt:async()=>{receipts++;return true}};
    if(variant==='standard-not-ready'){throws(()=>createStandardClosedExecutor(args),/STANDARD_READINESS/);eq(sql,0);eq(puts,0);return}
    if(standardRead){
     const pinModule=require('../scripts/app-native-production-version-reset.cjs'),savedPins=pinModule.pins;
     // Test-local fictional retained pin; production adapter still obtains
     // its pin internally and uses the real bounded two-batch schema path.
     if(initial)pinModule.pins=Object.freeze([savedPins[0],Object.freeze(retainedPin)]);
     try{
      const readEnv={...(initial?liveEnv:env),ZS_APP_PROD_INITIALIZATION_APPROVAL:selectedApproval};
      const exec=standardInitialRead?confirmedRunner.createConfirmedStandardInitialReadExecutor(confirmedArgs(selectedEvent,readEnv)):initial?confirmedRunner.createConfirmedStandardReadExecutor(confirmedArgs(selectedEvent,readEnv)):createStandardReadExecutor({...args,env:readEnv});
      if(standardInitialRead){
       const stops={'standard-initial-read-schema':[/SCHEMA_CHANGED/,1],'standard-initial-read-rest-missing':[/STANDARD_MANAGEMENT_RESERVE|INITIAL_SQL_UNKNOWN_NO_RETRY/,0],'standard-initial-read-denied':[/ACCESS_DENIED/,0],'standard-initial-read-high':[/QUOTA/,0],'standard-initial-read-row':[/ROW_CHANGED/,2],'standard-initial-read-post-drift':[/STANDARD_SURFACE/,2],'standard-initial-read-refresh-missing':[/STANDARD_MANAGEMENT_RESERVE/,0],'standard-initial-read-http-403':[/INITIAL_SQL_UNKNOWN_NO_RETRY/,1],'standard-initial-read-unknown':[/INITIAL_SQL_UNKNOWN_NO_RETRY/,1],'standard-initial-read-second-unknown':[/INITIAL_SQL_UNKNOWN_NO_RETRY/,2],'standard-initial-read-short-rate-expired':[/STANDARD_MANAGEMENT_RESERVE/,1]};
       if(stops[variant]){await reject(exec,stops[variant][0]);eq(sql,stops[variant][1]);}
       else{
        const result=await exec(),observed=['standard-initial-read-ok','standard-initial-read-headerless','standard-initial-read-short-rate'].includes(variant);
        eq(result.state,'standard-initial-read-evidence-verified');eq(result.accountQuotaVerified,observed);eq(result.currentSchemaVerified,true);eq(result.currentBusinessRowsVerified,true);eq(result.rowsWritten,0);eq(result.rowsRead,60);eq(result.windowStarted,false);eq(Object.hasOwn(result,'window'),false);eq(result.deploymentAllowed,false);eq(result.publicationAllowed,false);eq(result.d1State,['standard-initial-read-both','standard-initial-read-d1'].includes(variant)?'NO_DATA':'observed');eq(result.workerState,['standard-initial-read-both','standard-initial-read-worker'].includes(variant)?'NO_DATA':'observed');eq(sql,2);eq(analytics,2);
       }
       eq(readPhases.filter(x=>x.name==='STANDARD_INITIAL_SQL_DISPATCH').length,sql);
       if(['standard-initial-read-rest-missing','standard-initial-read-refresh-missing'].includes(variant))eq(readPhases.some(x=>x.name==='STANDARD_INITIAL_SQL_PRECHECK_STOP'),true);
       if(variant==='standard-initial-read-http-403')eq(readPhases.filter(x=>x.name==='STANDARD_INITIAL_SQL_HTTP_RESULT').map(x=>x.data),[{batch:1,status:403}]);
       if(variant==='standard-initial-read-unknown')eq(readPhases.filter(x=>x.name==='STANDARD_INITIAL_SQL_HTTP_RESULT').length,0);
       if(variant==='standard-initial-read-second-unknown')eq(readPhases.filter(x=>x.name==='STANDARD_INITIAL_SQL_HTTP_RESULT').map(x=>x.data),[{batch:1,status:200}]);
       if(variant==='standard-initial-read-short-rate-expired'){eq(readPhases.filter(x=>x.name==='STANDARD_INITIAL_SQL_PRECHECK_STOP').map(x=>x.data),[{batch:2,reason:'reset_elapsed'}]);eq(readPhases.filter(x=>x.name==='STANDARD_INITIAL_SQL_BATCH_VERIFIED').map(x=>x.data),[{batch:1,rowsRead:1,rowsWritten:0}]);}
       if(variant==='standard-initial-read-short-rate')eq(readPhases.filter(x=>x.name==='STANDARD_INITIAL_SQL_BATCH_VERIFIED').map(x=>x.data),[{batch:1,rowsRead:1,rowsWritten:0},{batch:2,rowsRead:59,rowsWritten:0}]);
      }else if(variant==='standard-read-schema')await reject(exec,/SCHEMA_CHANGED|SCHEMA_MISMATCH/);
      else{
       const r=await exec(),observed=variant==='standard-read-ok';
       eq(r.state,observed?'standard-read-evidence-verified':'standard-read-evidence-blocked');eq(r.windowStarted,false);eq(Object.hasOwn(r,'window'),false);eq(r.deploymentAllowed,false);eq(r.publicationAllowed,false);eq(r.currentSchemaVerified,observed);eq(r.accountQuotaVerified,observed);eq(r.rowsWritten,0);eq(sql,observed?(initial?2:3):0);eq(analytics,2);
       if(!observed)eq(r.d1State==='NO_DATA'||r.workerState==='NO_DATA',true);
      }
      eq(puts,0);eq(versionPosts,0);eq(activationPosts,0);eq(publicationPosts,0);eq(closurePosts,0);await reject(exec,/REPEAT_NO_RETRY/);
     }finally{if(initial)pinModule.pins=savedPins}
     return;
    }
    if(initial){
     const pinModule=require('../scripts/app-native-production-version-reset.cjs'),savedPins=pinModule.pins;
     pinModule.pins=Object.freeze([savedPins[0],Object.freeze(retainedPin)]);
     try{
      const exec=confirmedRunner.createConfirmedStandardClosedExecutor(confirmedArgs(selectedEvent,liveEnv));
      if(variant==='standard-initial-upload-rest-missing'){await reject(exec,/STANDARD_MANAGEMENT_RESERVE/);eq(sql,0);eq(puts,0);eq(publicationPosts,0);await reject(exec,/REPEAT_NO_RETRY/);return;}
      if(variant==='standard-initial-upload-final-rate-missing'){
       await reject(exec,/RESULT_UNKNOWN_NO_RETRY/);eq(sql,2);eq(puts,0);eq(publicationPosts,0);
       eq(readPhases.filter(x=>x.name==='STANDARD_UPLOAD_PRECHECK_STOP').map(x=>x.data),[{reason:'rate_refresh'}]);
       eq(readPhases.filter(x=>x.name==='STANDARD_UPLOAD_HTTP_DISPATCH').length,0);await reject(exec,/REPEAT_NO_RETRY/);return;
      }
      if(['standard-initial-upload-http-403','standard-initial-upload-error-envelope','standard-initial-upload-lost'].includes(variant)){
       await reject(exec,/RESULT_UNKNOWN_NO_RETRY/);eq(puts,1);eq(publicationPosts,0);
       eq(readPhases.filter(x=>x.name==='STANDARD_UPLOAD_HTTP_DISPATCH').length,1);
       if(variant.endsWith('lost')){eq(readPhases.filter(x=>x.name==='STANDARD_UPLOAD_TRANSPORT_FAILURE').length,1);eq(readPhases.filter(x=>x.name==='STANDARD_UPLOAD_HTTP_RESULT').length,0);}
       else{
        eq(readPhases.filter(x=>x.name==='STANDARD_UPLOAD_HTTP_RESULT').map(x=>x.data),[{status:variant.endsWith('403')?403:200}]);
        eq(readPhases.filter(x=>x.name==='STANDARD_UPLOAD_API_ENVELOPE').map(x=>x.data),[{success:'false',errorCodes:[10000]}]);
       }
       eq(readPhases.filter(x=>x.name==='STANDARD_UPLOAD_ACK').length,0);
       await reject(exec,/REPEAT_NO_RETRY/);eq(puts,1);return;
      }
      const r=await exec();eq(r.state,'standard-closed-deployment-verified');eq(r.publicationAllowed,false);eq(r.standardWitness.retainedVersionHash,retainedPin.hash);eq(puts,1);eq(sql,2);eq(analytics,2);eq(routeOn,false);
      await reject(exec,/REPEAT_NO_RETRY/);
      const witnessRecord=id+20;
      priorRuns.set(runId,{...run,actor:user,status:'completed',conclusion:'success',display_title:'ZS production standard-closed-upload',updated_at:new Date(clockNow).toISOString()});
      priorComments.set(witnessRecord,{...comment,id:witnessRecord,created_at:new Date(clockNow+1000).toISOString(),updated_at:new Date(clockNow+1000).toISOString(),body:JSON.stringify(r.standardWitness)});
      const argsFor=(p,op,a,recordId,extra={})=>{
       phase=p;currentPermitId=recordId;permitReads=0;
       selectedComment={...comment,id:recordId,body:JSON.stringify({...permit,operation:op,approval:a,runNumber:runNumber+p})};
       return confirmedArgs({...event,inputs:{...event.inputs,operation:op,approval:a,approval_record:String(recordId),...extra}},{...liveEnv,GITHUB_RUN_ID:String(runId+p),GITHUB_RUN_NUMBER:String(runNumber+p),ZS_APP_PROD_INITIALIZATION_APPROVAL:a});
      };
      clockNow=r.window.from*1000+(variant==='standard-initial-upload-publication-expired'?901000:60000);
      const pub=confirmedRunner.createConfirmedPublicationExecutor(argsFor(1,'publish-initialization','production-initialization-publish',id+11,{owner_ready:'true',closure_record:String(id+12),witness_record:String(witnessRecord)}));
      if(['standard-initial-upload-publication-high','standard-initial-upload-publication-expired'].includes(variant)){
       await reject(pub,variant.endsWith('high')?/QUOTA/:/WINDOW_TOO_SHORT/);eq(publicationPosts,0);eq(routeOn,false);eq(sql,2);await reject(pub,/REPEAT_NO_RETRY/);return;
      }
      eq((await pub()).state,'initialization-route-verified');eq(publicationPosts,1);eq(routeOn,true);eq(sql,4);eq(analytics,4);await reject(pub,/REPEAT_NO_RETRY/);
      clockNow=r.window.until*1000+1000;
      const close=confirmedRunner.createConfirmedRouteCloseExecutor(argsFor(2,'close-route','production-initialization-close',id+12));
      eq((await close()).state,'workers-dev-closed');eq(closurePosts,1);eq(routeOn,false);eq(sql,4);
      const replace=confirmedRunner.createConfirmedReplacementExecutor(argsFor(3,'replace-closed','production-initialization-close',id+13,{witness_record:String(witnessRecord)}));
      eq((await replace()).state,'closed-artifact-verified');eq(replacementPosts,1);eq(puts,1);eq(sql,4);eq(analytics,4);
     }finally{pinModule.pins=savedPins}
     return;
    }
    const exec=createStandardClosedExecutor(args);
    if(variant==='standard-ok'){
     const result=await exec();eq(result.state,'standard-closed-deployment-verified');eq(result.publicationAllowed,false);eq(result.standardWitness.kind,'zs-prod-standard-closed-deployment-witness-v1');eq(result.standardWitness.runId,runId);eq(result.standardWitness.retainedVersionHash,retainedPin.hash);eq(puts,1);eq(versionPosts,0);eq(activationPosts,0);eq(publicationPosts,0);eq(sql,3);eq(analytics,2);
     const pack=require('../scripts/app-native-production-initialization-package.cjs').prepareInitializationPackage({input:privateTarget,line,ownerLineUserId:inputs.ownerLineUserId,lineSecret:inputs.lineSecret,seed:inputs.seed,mode:'active',from:result.window.from,until:result.window.until,now:result.window.from*1000,read});
     const proof={pack,seed:inputs.seed,revision,targetHash:permit.targetHash,versionHash:result.versionHash,retainedVersionHash:retainedPin.hash,deploymentHash:result.deploymentHash,runId,publicationRecordId:id+11,closureRecordId:id+12};
     eq(require('../scripts/app-native-production-initialization-package.cjs').verifyStandardDeploymentWitness(result.standardWitness,proof),true);
     throws(()=>require('../scripts/app-native-production-initialization-package.cjs').verifyStandardDeploymentWitness({...result.standardWitness,deploymentHash:'e'.repeat(64)},proof),/STANDARD_WITNESS_MISMATCH/);
     const opArgs=(op,approvalValue,recordId,step)=>{
      phase=step;permitReads=0;currentPermitId=recordId;
      selectedComment={...comment,id:recordId,body:JSON.stringify({...permit,operation:op,approval:approvalValue,runNumber:runNumber+step})};
      return {...inputs,env:{...env,GITHUB_RUN_ID:String(runId+step),GITHUB_RUN_NUMBER:String(runNumber+step),ZS_APP_PROD_INITIALIZATION_APPROVAL:approvalValue},event:{...event,inputs:{...event.inputs,operation:op,approval:approvalValue,approval_record:String(recordId),owner_ready:'true',closure_record:String(id+12),witness_record:String(id+20)}},read,clock:()=>clockNow,proveMain:async()=>true,githubFetcher,fetcher,line,witness:result.standardWitness,activationWitness:result.standardWitness};
     };
     const pubArgs=opArgs('publish-initialization','production-initialization-publish',id+11,1);
     clockNow=now+899000;const pub=await createPublicationExecutor(pubArgs)();
     eq(pub.state,'initialization-route-verified');eq(routeOn,true);eq(publicationPosts,1);eq(pub.registrationVerified,false);eq(pub.generalReleaseAllowed,false);eq(puts,1);
     // Closure remains possible after the runtime authorization has expired.
     clockNow=now+1800000;const closeArgs=opArgs('close-route','production-initialization-close',id+12,2);
     const closed=await createRouteCloseExecutor({env:closeArgs.env,event:closeArgs.event,proveMain:closeArgs.proveMain,clock:closeArgs.clock,githubFetcher,fetcher,expectedTarget:target})();
     eq(closed.state,'workers-dev-closed');eq(routeOn,false);eq(closurePosts,1);
     const replaceArgs=opArgs('replace-closed','production-initialization-close',id+13,3);
     const replaced=await createReplacementExecutor(replaceArgs)();eq(replaced.state,'closed-artifact-verified');eq(routeOn,false);eq(replacementPosts,1);eq(puts,1);
    }else{
     const code={'standard-no-data':/WORKER_NO_DATA/,'standard-expired-ready':/STANDARD_READINESS/,'standard-retained-drift':/BINDINGS|VERSION/,'standard-lost':/RESULT_UNKNOWN_NO_RETRY/,'standard-rest-missing':/RESULT_UNKNOWN_NO_RETRY|STANDARD_MANAGEMENT_RESERVE/}[variant];
     await reject(exec,code);eq(puts,variant==='standard-lost'?1:0);eq(publicationPosts,0);
    }
    const old=puts;await reject(exec,/REPEAT_NO_RETRY/);eq(puts,old);return;
   }
   const execute=initial?confirmedRunner.createConfirmedClosedVersionExecutor(confirmedArgs(selectedEvent,liveEnv)):(versionOnly?createClosedVersionExecutor:createClosedUploadExecutor)({...inputs,event:selectedEvent,read,clock:()=>now,proveMain:async()=>true,githubFetcher,fetcher,verifyLine:async()=>{lines++;return variant==='line'?{...line,loginProviderId:'9000000000'}:line},verifyReceipt:async()=>{receipts++;return variant!=='receipt'}});
   if(initial&&variant==='initial-legacy-list-deployed'){await reject(execute,/VERSION_DEPLOYMENT_PRESENT/);eq(versionPosts,1);await reject(execute,/REPEAT_NO_RETRY/);return}
   if(initial&&variant==='initial-pages-present'){await reject(execute,/PAGES_PRESENT/);eq(sql,0);eq(versionPosts,0);await reject(execute,/REPEAT_NO_RETRY/);return}
   const record=(p,w,title)=>{
    const at=(w.window?.from??w.versionWitness?.window?.from??now/1000)*1000;
    const i=runId+p,r={...run,id:i,run_number:runNumber+p,path:workflow,actor:user,status:'completed',conclusion:'success',display_title:'ZS production '+title,updated_at:new Date(at).toISOString()};
    priorRuns.set(i,r);
    const c=id+100+p;priorComments.set(c,{...comment,id:c,created_at:new Date(at).toISOString(),updated_at:new Date(at).toISOString(),body:JSON.stringify(w)});return String(c);
   };
   if(['ok','activation-lost','activation-wrong-witness'].includes(variant)||initial){
    const r=await execute();eq(r.state,versionOnly?'closed-version-verified':'closed-upload-verified');eq(r.targetHash,permit.targetHash);eq(r.publicationAllowed,false);eq(r.deploymentAllowed,false);eq(puts,versionOnly?0:1);eq(versionPosts,versionOnly?1:0);eq(versionReads,versionOnly?1:0);eq(sql,initial?2:3);eq(analytics,2);eq(lines,initial?0:1);eq(receipts,initial?0:1);
    if(versionOnly){eq(r.versionWitness.runId,runId);eq(r.versionWitness.targetHash,permit.targetHash);eq(r.versionWitness.commitment.length,64);eq(JSON.stringify(r.versionWitness).includes(versionId),false);


     // Incident GEN50/51 recovery: simulate a failed first run with a
     // confirmed non-deployed version, a separate successful GET-only run,
     // and a new revision. Recompile only the fixed incident pins in a
     // test-local module (no real services/credentials); actual proof minting,
     // guard, SQLite/HTTP transport and new witness remain unchanged.
     if(initial&&variant==='ack-legacy-list'){
      const Module=require('node:module'),p=require.resolve('../scripts/app-native-production-ack-reconcile.cjs'),saved=require.cache[p];
      const original=require(p),old=original.prior,e=original.ackResult,newRevision='f'.repeat(40),newRun=e.reconciliationRun+100,recApproval='production-initialization-recover';
      const at=(ms)=>new Date(ms).toISOString(),readFinished=at(now+100000),recordAt=at(now+110000);
      let source=fs.readFileSync(p,'utf8');
      const replace=(x,y)=>{assert.ok(source.includes(x));source=source.replaceAll(x,y)};
      replace(String(old.id),String(runId));replace(String(old.workflow),String(workflowId));replace(String(old.job),String(runId+100000));replace(old.revision,revision);replace(old.targetHash,permit.targetHash);
      replace(e.versionHash,r.versionWitness.versionHash);replace(e.packageDigest,r.versionWitness.packageDigest);
      replace(String(e.window.from),String(r.versionWitness.window.from));replace(String(e.window.until),String(r.versionWitness.window.until));
      replace('2026-12-04T11:59:55Z',at(now-1000));replace('2026-12-04T12:00:52Z',at(now+1000));
      replace('2026-12-04T12:08:28Z',readFinished);replace('2026-12-04T12:11:01Z',recordAt);
      replace('r.run_number!==4','r.run_number!=='+runNumber);replace("env.GITHUB_RUN_NUMBER!=='5'","env.GITHUB_RUN_NUMBER!=='"+(runNumber+1)+"'");
      const mod=new Module(p,module);mod.filename=p;mod.paths=Module._nodeModulePaths(path.dirname(p));require.cache[p]=mod;
      try{
       mod._compile(source,p);
       const x=mod.exports,readRun={id:e.reconciliationRun,workflow_id:438950509,run_number:321,run_attempt:1,head_sha:'3786157e10dbeb8ab94629f637685bb8b1319cdd',head_branch:'main',event:'issue_comment',display_title:'ZS preflight reconcile request 7411018613',status:'completed',conclusion:'success',actor:user,repository,head_repository:repository,path:'.github/workflows/app-native-production-initialization-preflight.yml',updated_at:readFinished};
       const oldRun={...run,actor:user,display_title:'ZS production closed-version-create',status:'completed',conclusion:'failure',created_at:at(now-1000),updated_at:at(now+1000)};
       ackFixture.set('/actions/runs/'+runId,oldRun);
       ackFixture.set('/actions/runs/'+runId+'/jobs?per_page=100',{total_count:1,jobs:[{id:runId+100000,run_id:runId,head_sha:revision,conclusion:'failure',steps:[{name:'Execute exact approved production operation',conclusion:'failure'}]}]});
       ackFixture.set('/issues/comments/'+x.ackRecordId,{...comment,id:x.ackRecordId,created_at:recordAt,updated_at:recordAt,body:JSON.stringify(x.ackResult)});
       ackFixture.set('/actions/runs/'+readRun.id,readRun);
       ackFixture.set('/actions/runs/'+readRun.id+'/jobs?per_page=100',{total_count:4,jobs:[{id:145035792562,run_id:readRun.id,head_sha:readRun.head_sha,status:'completed',name:'ack_reconciliation',conclusion:'success',steps:[{name:'Reconcile acknowledged version (GET only)',conclusion:'success'}]},...[1,2,3].map(id=>({id,run_id:readRun.id,status:'completed',conclusion:'skipped'}))]});
       const recoverEnv={...liveEnv,GITHUB_SHA:newRevision,GITHUB_WORKFLOW_SHA:newRevision,ZS_APP_PROD_EXPECTED_SHA:newRevision,GITHUB_RUN_ID:String(newRun),GITHUB_RUN_NUMBER:String(runNumber+1),ZS_APP_PROD_INITIALIZATION_APPROVAL:recApproval};
       const recoverEvent={...event,inputs:{...event.inputs,expected_sha:newRevision,operation:'recover-closed-version',approval:recApproval,witness_record:String(x.ackRecordId)}};
       ackFixture.set('/actions/runs/'+newRun,{...run,id:newRun,run_number:runNumber+1,head_sha:newRevision});
       phase=1;clockNow=now+1801000;permitReads=0;
       selectedComment={...comment,created_at:at(clockNow-1000),updated_at:at(clockNow-1000),body:JSON.stringify({...permit,revision:newRevision,operation:'recover-closed-version',approval:recApproval,runNumber:runNumber+1,validUntil:at(clockNow+3600000)})};
       const executor=confirmedRunner.createConfirmedRecoveryVersionExecutor(confirmedArgs(recoverEvent,recoverEnv));
       const recovered=await executor();
       eq(recovered.state,'closed-version-verified');eq(recovered.versionWitness.kind,'zs-prod-recovered-version-witness-v2');eq(recovered.versionWitness.revision,newRevision);eq(recovered.versionWitness.predecessorVersionHash,r.versionWitness.versionHash);eq(recovered.versionWitness.packageDigest===r.versionWitness.packageDigest,false);eq(versionPosts,2);eq(versionReads,3);eq(activationPosts,0);eq(routeOn,false);eq(sql,4);
       await reject(executor,/REPEAT_NO_RETRY/);eq(versionPosts,2);return;
      }finally{if(saved)require.cache[p]=saved;else delete require.cache[p]}
     }

     if(initial&&variant.startsWith('recover-')){
      const recApproval='production-initialization-recover',pubApproval='production-initialization-publish',closeApproval='production-initialization-close';
      const oldRecord=record(0,r.versionWitness,'closed-version-create');
      const select=(p,operation,a)=>{
       phase=p;permitReads=0;
       selectedComment={...comment,created_at:new Date(clockNow-1000).toISOString(),updated_at:new Date(clockNow-1000).toISOString(),body:JSON.stringify({...permit,runNumber:runNumber+p,operation,approval:a,validUntil:new Date(clockNow+3600000).toISOString()})};
      };
      const en=(p,a)=>({...liveEnv,GITHUB_RUN_ID:String(runId+p),GITHUB_RUN_NUMBER:String(runNumber+p),ZS_APP_PROD_INITIALIZATION_APPROVAL:a});
      const ev=(operation,a,extra={})=>({...event,inputs:{...event.inputs,operation,approval:a,...extra}});
      clockNow=now+(variant==='recover-early'?1799000:1801000);
      const n=variant==='recover-intervening'?2:1;
      if(variant==='recover-late-record'){
       const c=priorComments.get(Number(oldRecord));priorComments.set(Number(oldRecord),{...c,created_at:new Date(clockNow).toISOString(),updated_at:new Date(clockNow).toISOString()});
      }
      if(variant==='recover-workflow-changed')priorRuns.set(runId,{...priorRuns.get(runId),workflow_id:workflowId+1});
      select(n,'recover-closed-version',recApproval);
      const recover=confirmedRunner.createConfirmedRecoveryVersionExecutor(confirmedArgs(ev('recover-closed-version',recApproval,{witness_record:oldRecord}),en(n,recApproval)));
      if(['recover-early','recover-intervening','recover-workflow-changed'].includes(variant)){
       await reject(recover,variant==='recover-early'?/VERSION_RECORD|RECOVERY_WINDOW/:/RECOVERY_HISTORY/);eq(versionPosts,1);eq(sql,2);await reject(recover,/REPEAT_NO_RETRY/);return;
      }
      if(variant==='recover-lost'){await reject(recover,/RESULT_UNKNOWN_NO_RETRY/);eq(versionPosts,2);eq(sql,4);await reject(recover,/REPEAT_NO_RETRY/);eq(versionPosts,2);return}
      const result=await recover();eq(result.state,'closed-version-verified');eq(result.versionWitness.kind,'zs-prod-recovered-version-witness-v2');eq(result.versionWitness.predecessorVersionHash,r.versionWitness.versionHash);eq(result.versionWitness.window.from,Math.floor(clockNow/1000));eq(result.versionWitness.window.until-result.versionWitness.window.from,1800);eq(versionPosts,2);eq(versionReads,3);eq(sql,4);eq(routeOn,false);eq(activationPosts,0);eq(puts,0);
      await reject(recover,/REPEAT_NO_RETRY/);
      const recRecord=record(1,result.versionWitness,'recover-closed-version');
      if(variant==='recover-twice'){
       clockNow+=1801000;select(2,'recover-closed-version',recApproval);
       const again=confirmedRunner.createConfirmedRecoveryVersionExecutor(confirmedArgs(ev('recover-closed-version',recApproval,{witness_record:recRecord}),en(2,recApproval)));
       await reject(again,/RECOVERY_HISTORY|RECOVERY_WINDOW|VERSION_RECORD/);eq(versionPosts,2);eq(sql,4);return;
      }
      activation=true;select(2,'closed-version-deploy',approval);
      const act=confirmedRunner.createConfirmedClosedActivationExecutor(confirmedArgs(ev('closed-version-deploy',approval,{witness_record:recRecord}),en(2,approval)));
      const active=await act();eq(active.state,'closed-deployment-verified');eq(active.activationWitness.versionWitness,result.versionWitness);eq(activationPosts,1);eq(sql,6);eq(routeOn,false);
      const activeRecord=record(2,active.activationWitness,'closed-version-deploy');
      closeRecord={...comment,id:id+1,created_at:new Date(clockNow-1000).toISOString(),updated_at:new Date(clockNow-1000).toISOString(),body:JSON.stringify({...permit,runNumber:runNumber+4,operation:'close-route',approval:closeApproval,validUntil:new Date(clockNow+3600000).toISOString()})};
      select(3,'publish-initialization',pubApproval);
      const pub=confirmedRunner.createConfirmedPublicationExecutor(confirmedArgs(ev('publish-initialization',pubApproval,{witness_record:activeRecord,owner_ready:'true',closure_record:String(id+1)}),en(3,pubApproval)));
      eq((await pub()).state,'initialization-route-verified');eq(publicationPosts,1);eq(routeOn,true);eq(sql,8);
      select(4,'close-route',closeApproval);
      const close=confirmedRunner.createConfirmedRouteCloseExecutor(confirmedArgs(ev('close-route',closeApproval),en(4,closeApproval)));
      eq((await close()).state,'workers-dev-closed');eq(routeOn,false);eq(closurePosts,1);eq(versionPosts,2);eq(puts,0);eq(sql,8);eq(analytics,8);return;
     }
     activation=true;phase=1;permitReads=0;selectedComment={...comment,body:JSON.stringify({...permit,runNumber:activationRunNumber,operation:'closed-version-deploy'})};
     const actEvent={...event,inputs:{...event.inputs,operation:'closed-version-deploy',...(initial?{witness_record:record(0,r.versionWitness,'closed-version-create')}:{})}};
     const act=initial?confirmedRunner.createConfirmedClosedActivationExecutor(confirmedArgs(actEvent,{...liveEnv,GITHUB_RUN_ID:String(activationRunId),GITHUB_RUN_NUMBER:String(activationRunNumber)})):createClosedActivationExecutor({...inputs,env:{...env,GITHUB_RUN_ID:String(activationRunId),GITHUB_RUN_NUMBER:String(activationRunNumber)},event:actEvent,line,witness:variant==='activation-wrong-witness'?{...r.versionWitness,commitment:'a'.repeat(64)}:r.versionWitness,read,clock:()=>now,proveMain:()=>true,githubFetcher,fetcher});
     if(initial&&variant==='initial-expired'){clockNow=now+601000;await reject(act,/WINDOW_TOO_SHORT/);eq(activationPosts,0);eq(sql,2);await reject(act,/REPEAT_NO_RETRY/);return}
     if(variant==='activation-lost'){await reject(act,/RESULT_UNKNOWN_NO_RETRY/);eq(activationPosts,1)}
     else if(variant==='activation-wrong-witness'){await reject(act,/VERSION_WITNESS/);eq(activationPosts,0)}
     else{const result=await act();eq(result.state,'closed-deployment-verified');eq(result.publicationAllowed,false);eq(result.activationWitness.runId,activationRunId);eq(result.activationWitness.versionWitness,r.versionWitness);eq(activationPosts,1);eq(sql,initial?4:6);eq(analytics,4);
      if(variant==='ok'||initial){
       const runEnv=(p,a)=>({...(initial?liveEnv:env),GITHUB_RUN_ID:String(runId+p),GITHUB_RUN_NUMBER:String(runNumber+p),ZS_APP_PROD_INITIALIZATION_APPROVAL:a});
       const runEvent=(operation,approval,extra={})=>({...event,inputs:{...event.inputs,operation,approval,...extra}});
       const select=(p,operation,approval)=>{phase=p;permitReads=0;selectedComment={...comment,body:JSON.stringify({...permit,runNumber:runNumber+p,operation,approval})}};
       const closeApproval='production-initialization-close',pubApproval='production-initialization-publish';
       closeRecord={...comment,id:id+1,body:JSON.stringify({...permit,runNumber:runNumber+3,operation:'close-route',approval:closeApproval})};
       select(2,'publish-initialization',pubApproval);
       const pubEvent=runEvent('publish-initialization',pubApproval,{owner_ready:'true',closure_record:String(id+1),...(initial?{witness_record:record(1,result.activationWitness,'closed-version-deploy')}:{})});
       const pub=initial?confirmedRunner.createConfirmedPublicationExecutor(confirmedArgs(pubEvent,runEnv(2,pubApproval))):createPublicationExecutor({...inputs,env:runEnv(2,pubApproval),event:pubEvent,line,witness:r.versionWitness,activationWitness:result.activationWitness,read,clock:()=>now,proveMain:()=>true,githubFetcher,fetcher});
       if(initial&&variant==='initial-publication-expired'){
        clockNow=now+901000;await reject(pub,/WINDOW_TOO_SHORT/);eq(publicationPosts,0);eq(routeOn,false);eq(sql,4);await reject(pub,/REPEAT_NO_RETRY/);
        select(4,'replace-closed',closeApproval);clockNow=now+1801000;
        const recoverEvent=runEvent('replace-closed',closeApproval,{witness_record:record(1,result.activationWitness,'closed-version-deploy')});
        const recover=confirmedRunner.createConfirmedReplacementExecutor(confirmedArgs(recoverEvent,runEnv(4,closeApproval)));
        eq((await recover()).state,'closed-artifact-verified');eq(replacementPosts,1);eq(routeOn,false);eq(activePack.metadata.bindings,[]);eq(sql,4);eq(analytics,4);await reject(recover,/REPEAT_NO_RETRY/);return;
       }
       const published=await pub(),closeRequired=['initial-publication-ack-899','initial-publication-ack-expired'].includes(variant);
       eq(published.state,closeRequired?'initialization-route-verified-close-required':'initialization-route-verified');eq(published.generalReleaseAllowed,false);eq(published.registrationVerified,false);eq(publicationPosts,1);eq(routeOn,true);eq(sql,initial?6:9);eq(analytics,6);
       await reject(pub,/REPEAT_NO_RETRY/);eq(publicationPosts,1);
       select(3,'close-route',closeApproval);
       if(initial)clockNow=now+1801000; // expired public window must still allow protective closure
       const closeArgs={env:runEnv(3,closeApproval),event:runEvent('close-route',closeApproval),clock:()=>clockNow,proveMain:()=>true,githubFetcher,fetcher};
       const close=initial?confirmedRunner.createConfirmedRouteCloseExecutor(closeArgs):createRouteCloseExecutor({...closeArgs,expectedTarget:target});
       eq((await close()).state,'workers-dev-closed');eq(routeOn,false);eq(closurePosts,1);eq(sql,initial?6:9);eq(analytics,6);
       await reject(close,/REPEAT_NO_RETRY/);
       select(4,'replace-closed',closeApproval);
       const replaceEvent=runEvent('replace-closed',closeApproval,initial?{witness_record:record(1,result.activationWitness,'closed-version-deploy')}:{});
       const replace=initial?confirmedRunner.createConfirmedReplacementExecutor(confirmedArgs(replaceEvent,runEnv(4,closeApproval))):createReplacementExecutor({...inputs,env:runEnv(4,closeApproval),event:replaceEvent,line,witness:r.versionWitness,activationWitness:result.activationWitness,read,clock:()=>now,proveMain:()=>true,githubFetcher,fetcher});
       eq((await replace()).state,'closed-artifact-verified');eq(replacementPosts,1);eq(activePack.metadata.bindings,[]);eq(sql,initial?6:9);eq(analytics,6);
       await reject(replace,/REPEAT_NO_RETRY/);
      }
     }
     const count=activationPosts;await reject(act,/REPEAT_NO_RETRY/);eq(activationPosts,count);
    }
   }else{
    const code={target:/TARGET_CHANGED/,public:/TARGET|SUBDOMAIN/,line:/LINE_TARGET/,receipt:/DEPENDENCY_PROOF/,noData:/NO_DATA/,worker:/WORKER_NO_DATA/,schema:/SCHEMA_MISMATCH/,revoked:/APPROVAL_RECORD/,lost:/RESULT_UNKNOWN_NO_RETRY/,observability:/VERSION_CLOSURE/,'bad-ack':/RESULT_UNKNOWN_NO_RETRY/,'wrong-inventory':/VERSION_INVENTORY_AFTER/,'version-url':/VERSION_CLOSURE/,'wrong-permit':/EVENT/};
    const key=variant==='no-data'?'noData':variant==='worker-missing'?'worker':variant;
    await reject(execute,versionOnly&&variant==='public'?/VERSION_CLOSURE/:code[key]);eq(puts,!versionOnly&&variant==='lost'?1:0);eq(versionPosts,versionOnly&&['lost','bad-ack','wrong-inventory','version-url'].includes(variant)?1:0);
    if(['target','public','line','receipt','no-data','worker-missing'].includes(variant))eq(sql,0);
   }
   const old=puts,oldVersions=versionPosts;await reject(execute,/REPEAT_NO_RETRY/);eq(puts,old);eq(versionPosts,oldVersions);
  }finally{db.close()}
 };
 for(const v of ['ok','target','public','line','receipt','no-data','worker-missing','schema','revoked','lost'])await exercise(v);
 for(const v of ['ok','target','public','line','receipt','no-data','worker-missing','schema','revoked','lost','observability','bad-ack','wrong-inventory','version-url','wrong-permit','activation-lost','activation-wrong-witness'])await exercise(v,true);
 await withInitialFixture(async runner=>{for(const v of ['initial-ok','initial-observed','initial-legacy-list','initial-legacy-list-deployed','initial-pages-present','initial-expired','initial-publication-expired','initial-publication-ack-900','initial-publication-ack-899','initial-publication-ack-expired','recover-ok','recover-legacy-list','ack-legacy-list','recover-early','recover-intervening','recover-lost','recover-twice','recover-late-record','recover-workflow-changed'])await exercise(v,true,runner)});
 for(const v of ['standard-ok','standard-not-ready','standard-expired-ready','standard-no-data','standard-retained-drift','standard-lost','standard-rest-missing','standard-read-ok','standard-read-worker-no-data','standard-read-d1-no-data','standard-read-schema'])await exercise(v);
 await withInitialFixture(async runner=>{for(const v of ['standard-read-ok','standard-read-worker-no-data','standard-read-d1-no-data','standard-read-schema','standard-initial-read-ok','standard-initial-read-both','standard-initial-read-d1','standard-initial-read-worker','standard-initial-read-schema','standard-initial-read-rest-missing','standard-initial-read-denied','standard-initial-read-high','standard-initial-read-row','standard-initial-read-post-drift','standard-initial-read-headerless','standard-initial-read-refresh-missing','standard-initial-read-http-403','standard-initial-read-unknown','standard-initial-read-second-unknown','standard-initial-upload-no-data','standard-initial-upload-observed','standard-initial-upload-lost','standard-initial-upload-publication-high','standard-initial-upload-publication-expired','standard-initial-upload-rest-missing','standard-initial-upload-final-rate-missing','standard-initial-upload-http-403','standard-initial-upload-error-envelope','standard-initial-upload-short-rate','standard-initial-read-short-rate','standard-initial-read-short-rate-expired'])await exercise(v,false,runner)});
 console.log('Production closed upload and version executors: '+n+' checks PASS (real adapters + SQLite, simulated HTTP; no live operation)');
})().catch(e=>{console.error(e);process.exitCode=1});
