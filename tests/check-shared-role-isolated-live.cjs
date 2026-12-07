'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const {run,validateArtifact,validateWorkflowBundle,assertExecution,verifySingleDispatch,verifyRecoveryRecord,verifyLimitedDispatch,CANDIDATE,account,workerId,databaseId}=require('../scripts/shared-role-isolated-live.cjs');
const raw=fs.readFileSync(process.argv[2]),artifact=JSON.parse(raw),digest=crypto.createHash('sha256').update(raw).digest('hex');
const workflowRaw=fs.readFileSync(process.argv[3]),workflowDigest=crypto.createHash('sha256').update(workflowRaw).digest('hex');
const {NAME:workflowName,INSTANCE,REVISION,READ}=require('../scripts/shared-role-isolated-workflow-engine.cjs');
const {runtimePostimageSql,expectedRuntimePostimage}=require('../scripts/shared-role-isolated-scenario-core.cjs');
const wfUrl='https://api.cloudflare.com/client/v4/accounts/'+account+'/workflows',wfPath=wfUrl+'/'+workflowName;
const wfId='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',wfVersion='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
const wfDef={id:wfId,version_id:wfVersion,name:workflowName,class_name:'SharedRoleIsolatedWorkflow',script_name:'zenryoku-smash-shared-role-isolated',is_deleted:0};
const token='a'.repeat(40),mainRevision='b'.repeat(40),now=Date.parse('2026-12-06T10:00:00Z'),base='https://api.cloudflare.com/client/v4/accounts/'+account;
const worker={id:workerId,name:'zenryoku-smash-shared-role-isolated',deployed_on:null,logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},subdomain:{enabled:false,previews_enabled:false},tail_consumers:[],tags:['zs-shared-role-isolated-20261206'],references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}};
const database={uuid:databaseId,name:'zenryoku-smash-shared-role-isolated-d1'};
assert.equal(artifact.revision,CANDIDATE);
assert.doesNotThrow(()=>validateArtifact(artifact,digest,raw));
assert.throws(()=>validateArtifact(artifact,'0'.repeat(64),raw),/ARTIFACT/);
assert.doesNotThrow(()=>validateWorkflowBundle(workflowRaw,workflowDigest,artifact.bundle));
assert.throws(()=>validateWorkflowBundle(workflowRaw,'0'.repeat(64),artifact.bundle),/WORKFLOW_ARTIFACT/);
assert.throws(()=>validateWorkflowBundle(workflowRaw,workflowDigest,{digest:'0'.repeat(64)}),/WORKFLOW_ARTIFACT/);
assert.throws(()=>assertExecution({}),/EXECUTION/);
async function simulate(mode,dispatchPermit){
 const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');if(mode==='nonempty')db.exec('CREATE TABLE unrelated(x)');
 const calls=[];let deployed=false,versionBody,proxyOpens=0,workflowStarted=false,routeEnabled=false,httpsCalls=0;
 const limited=mode.startsWith('https'),origin='https://zenryoku-smash-shared-role-isolated.fixture.workers.dev';
 const testArtifact=limited?{...artifact,bundle:{...artifact.bundle,source:artifact.bundle.source+'\n// '+origin+' ISOLATED_HTTPS_WINDOW x-zs-isolated-https'}}:artifact;
 if(limited)testArtifact.bundle.digest=crypto.createHash('sha256').update(testArtifact.bundle.source).digest('hex');
 const testRaw=limited?Buffer.from(JSON.stringify(testArtifact)):raw,testDigest=limited?crypto.createHash('sha256').update(testRaw).digest('hex'):digest;
 const statuses=[404,200,200,200,200,200,200,200,403,200,200,409,200,409,200,200,200,200,403,200,200,403,200,403,200,403,200,403,200,403,200,429,200,200];
 const replies=[null,{challenge:'a'.repeat(32)},null,{authenticated:true,active:true,csrfToken:'c'.repeat(32)},{challenge:'a'.repeat(32)},null,{authenticated:true,active:true,csrfToken:'c'.repeat(32)},{setupAvailable:true,configured:false,role:'admin'},null,{configured:true},{},null,{role:'developer'},null,{role:'developer'},{},{role:'member'},{},null,{role:'admin'},{},null,{},null,{},null,{},null,{},null,{},null,{role:'member'},{role:'admin'}];
 const workflowMode=mode.startsWith('workflow');
 const runtime=mode.startsWith('runtime')?{getPlatformProxy:async()=>{proxyOpens++;throw Error('mock unavailable')},proveBudget:async({phase,maxCalls})=>{assert.equal(maxCalls,40);return mode!=='runtimeBudgetDenied'&&!(mode==='runtimeInvocationBudgetDenied'&&phase==='before-invocation')}}:undefined;
 const fetcher=async(url,o)=>{
  calls.push([url,o.method]);assert.equal(o.headers.authorization,'Bearer '+token);
  const res=(result,errors=[])=>Response.json({success:true,errors,result,...(url.endsWith('?page=1&per_page=100')?{result_info:{page:1,per_page:100,count:result.length,total_count:mode==='incompleteList'?result.length+1:result.length}}:{})});
  if(url===base+'/workers/workers/'+workerId){
   if(mode==='httpsFinalProofRate'&&httpsCalls===34&&o.method==='GET')return new Response(null,{status:429,headers:{'retry-after':'60'}});
   if(o.method==='PATCH'){assert.equal(limited,true);if(mode==='httpsRateLimited')return new Response(null,{status:429,headers:{'retry-after':'60'}});const b=JSON.parse(o.body);assert.deepEqual(Object.keys(b),['subdomain']);routeEnabled=b.subdomain.enabled;if(routeEnabled&&mode==='httpsLostOpen')throw Error('lost open');}
   return res(mode==='public'?{...worker,subdomain:{enabled:true,previews_enabled:false}}:deployed?{...worker,deployed_on:new Date(now).toISOString(),subdomain:{enabled:routeEnabled,previews_enabled:false}}:worker,null);
  }
  if(url===base+'/workers/subdomain'){assert.equal(limited,true);return res({subdomain:mode==='httpsWrongOrigin'?'other':'fixture'},null);}
  const versions=base+'/workers/workers/'+workerId+'/versions',version='cccccccc-cccc-cccc-cccc-cccccccccccc';
  if(url===versions+'?page=1&per_page=100')return res(mode==='versionExists'?[{id:version}]:[],null);
  if(url===versions+'?deploy=true'){
   assert.equal(o.method,'POST');versionBody=JSON.parse(o.body);
   if(workflowMode)assert.equal(crypto.createHash('sha256').update(Buffer.from(versionBody.modules[0].content_base64,'base64')).digest('hex'),JSON.parse(workflowRaw).digest);assert.equal(versionBody.bindings.length,limited?10:9);assert.equal(versionBody.bindings.find(x=>x.name==='ISOLATED_DB').database_id,databaseId);assert.deepEqual(versionBody.migrations,{new_tag:'isolated-shared-role-sqlite-v1',new_sqlite_classes:['SharedCredentialObjectCandidate']});
   const values=versionBody.bindings.filter(x=>x.type==='secret_text').map(x=>x.text);assert.equal(new Set(values).size,5);assert.ok(values.every(x=>/^[a-f0-9]{64}$/.test(x)&&x!==token));
   deployed=true;if(mode==='lostDeploy')throw Error('lost version ACK');return res({id:version},null);
  }
  if(url===versions+'/'+version+'?include=modules'){
   const bindings=versionBody.bindings.map(x=>x.type==='secret_text'?{name:x.name,type:x.type}:x);
   return res({...versionBody,bindings,id:version,number:1,urls:mode==='publicVersion'?['unexpected']:[],migration_tag:'isolated-shared-role-sqlite-v1'},null);
  }
  if(url===base+'/workers/scripts/zenryoku-smash-shared-role-isolated/deployments')return res({deployments:[{versions:[{version_id:version,percentage:mode==='badActive'?50:100}]}]},null);
  if(url===base+'/workers/durable_objects/namespaces?page=1&per_page=100')return res(deployed||mode==='runtimeExistingDO'?[{id:'d'.repeat(32),script:'zenryoku-smash-shared-role-isolated',class:'SharedCredentialObjectCandidate',use_sqlite:mode!=='badDO'}]:[],null);
  if(url===base+'/d1/database/'+databaseId)return res(database);
  if(workflowMode){
   if(url===wfUrl+'?page=1&per_page=100')return res(mode==='workflowExists'?[wfDef]:[]);
   if(url.includes('/billable/usage?'))return new Response(null,{status:mode==='workflowBillingAuth'?401:mode==='workflowBillingRate'?429:403});
   if(url===wfPath&&o.method==='PUT'){if(mode==='workflowLostPut')throw Error('lost PUT');return res(wfDef)}
   if(url===wfPath&&o.method==='GET')return res({...wfDef,schedules:[],instances:Object.fromEntries(['complete','errored','paused','queued','rollingBack','running','terminated','waiting','waitingForPause'].map(k=>[k,0]))});
   if(url===wfPath+'/instances?page=1&per_page=100')return res([]);
   if(url===wfPath+'/instances'){
    assert.equal(o.method,'POST');assert.deepEqual(JSON.parse(o.body),{instance_id:INSTANCE,params:JSON.stringify({revision:REVISION})});
    const row=db.prepare(READ).get();assert.equal(row.state,'armed');assert.equal(row.next_step,0);
    if(mode==='workflowLostStart')throw Error('lost start');
    db.prepare("UPDATE zs_isolated_workflow_fence SET state='completed',next_step=35 WHERE slot=1").run();
    workflowStarted=true;return res({id:INSTANCE,workflow_id:wfId,version_id:wfVersion,trigger_source:'api',status:'queued'});
   }
   if(url===wfPath+'/instances/'+INSTANCE)return res({versionId:wfVersion,trigger:{source:'api'},status:'complete',step_count:36,params:{revision:REVISION},output:JSON.stringify({calls:34,checks:11,counters:{200:23,403:7,404:1,409:2,429:1},postimageVerified:true,oneShotConsumed:true,additionalUseAllowed:false})});
  }
  if(url.endsWith('/graphql')){
   const query=JSON.parse(o.body).query;
   if(query.includes('workflowsAdaptiveGroups'))return mode==='workflowMetricDenied'?new Response(null,{status:403}):Response.json({data:mode==='workflowPartial'?{}:null,errors:mode==='workflowMixed'?[{message:'Internal server error'},{message:'Unauthorized'}]:[{message:mode==='workflowUnknown'?'hidden':mode==='workflowConcurrency'?'too many queries in progress, please try again later':mode==='workflowGenericInternal'?'Internal server error':'unable to execute query, please try again later'}]});
   for(const dataset of ['durableObjectsInvocationsAdaptiveGroups','durableObjectsPeriodicGroups','durableObjectsSqlStorageGroups'])if(query.includes(dataset))return Response.json({data:{viewer:{accounts:[{[dataset]:mode==='runtimePartialDO'&&dataset==='durableObjectsInvocationsAdaptiveGroups'?[{sum:{requests:1}}]:[]}]}}});
   if(query.includes('workersInvocationsAdaptive'))return Response.json({data:{viewer:{accounts:[{workersInvocationsAdaptive:mode==='workerNoData'?[]:[{sum:{requests:10}}]}]}}});
   return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:mode==='noData'?[]:[{dimensions:{date:'2026-12-06'},sum:{rowsRead:62,rowsWritten:5}}]}]}}});
  }
  assert.equal(url,base+'/d1/database/'+databaseId+'/query');assert.equal(o.method,'POST');const body=JSON.parse(o.body),batch=body.batch||[body],result=[];
  if(batch[0]?.sql?.startsWith('CREATE TABLE zs_isolated_rollback_probe ')){
   if(mode==='runtimeProbeLost')throw Error('lost ACK');
   if(mode==='runtimeProbeUnexpected')return Response.json({success:false,errors:[{code:7500,message:'other error'}]},{status:400});
   db.exec('BEGIN');let error;try{for(const x of batch)db.prepare(x.sql).all(...x.params);db.exec('COMMIT')}catch(e){error=e;if(mode==='runtimeProbePartial')db.exec('COMMIT');else db.exec('ROLLBACK')}
   assert.match(error?.message||'',/CHECK constraint failed: zs_isolated_rollback_guard/);
   return Response.json({success:false,errors:[{code:7500,message:'CHECK constraint failed: zs_isolated_rollback_guard: SQLITE_CONSTRAINT'}]},{status:400});
  }
  if(limited&&batch.length===1&&batch[0].sql===runtimePostimageSql){assert.equal(routeEnabled,false);assert.equal(httpsCalls,34);return res([{success:true,results:[mode==='httpsBadPostimage'?{...expectedRuntimePostimage,owner:0}:expectedRuntimePostimage],meta:{rows_read:1,rows_written:0}}]);}
  if(workflowMode&&batch.length===1&&batch[0].sql===runtimePostimageSql){assert.equal(workflowStarted,true);return res([{success:true,results:[mode==='workflowPostimageBad'?{...expectedRuntimePostimage,owner:0}:expectedRuntimePostimage],meta:{rows_read:1,rows_written:0}}])}
  db.exec('BEGIN');try{for(const x of batch)result.push({success:true,results:db.prepare(x.sql).all(...x.params),meta:{rows_read:1,rows_written:0}});db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
  if(batch.length===artifact.fixture.statements&&mode==='lost')throw Error('lost ACK');
  if(batch.length===2&&mode==='badPost')result[1].results[0].opening=0;
  return res(result);
 };
 const limitedHttps=limited?{revision:CANDIDATE,origin,fetcher:async(url,o)=>{
  assert.equal(routeEnabled,true);assert.equal(new URL(url).origin,origin);assert.equal(o.headers.get('authorization').includes(token),false);assert.equal(o.headers.has('cf-access-client-id'),false);const i=httpsCalls++;
  if(mode==='httpsLostRequest'&&i===12)throw Error('lost response');
  const h=new Headers({'x-zs-isolated-https':CANDIDATE});
  if([1,4].includes(i))h.append('set-cookie','__Host-zs_app_browser='+('a'.repeat(32)));
  if([2,5].includes(i))h.append('set-cookie','__Host-zs_app_session='+('b'.repeat(32)));
  return new Response(JSON.stringify(i===2||i===5?{ok:true}:replies[i]===null?{}:{ok:true,data:replies[i]}),{status:statuses[i],headers:h});
 }}:undefined;
 try{return {result:await run({artifact:testArtifact,raw:testRaw,artifactDigest:testDigest,mainRevision,token,accountId:account,freeConfirmed:true,proveCurrent:async()=>true,runtime,dispatchPermit,limitedHttps,...(workflowMode?{workflowRaw,workflowDigest}:{}),fetcher,clock:()=>now}),calls,proxyOpens,httpsCalls,routeEnabled}}catch(error){return {error,calls,proxyOpens,httpsCalls,routeEnabled}}finally{db.close()}
}
(async()=>{
 const workflowPath='.github/workflows/shared-role-isolated-initialize-deploy.yml',repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,actorId=357278270;
 const env={GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_ACTOR_ID:String(actorId),GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'initialize',GITHUB_WORKFLOW_REF:repo+'/'+workflowPath+'@refs/heads/main',GITHUB_WORKFLOW_SHA:mainRevision,GITHUB_SHA:mainRevision,ZS_ISOLATED_ACCOUNT_ID:account,ZS_ISOLATED_FREE_CONFIRMED:'true',GITHUB_RUN_ID:'12345',GITHUB_RUN_NUMBER:'98',GITHUB_TOKEN:token,ZS_ISOLATED_ARTIFACT_DIGEST:digest,ZS_ISOLATED_WORKFLOW_ARTIFACT_DIGEST:workflowDigest};
 const runRecord={id:12345,run_number:98,event:'workflow_dispatch',run_attempt:1,status:'in_progress',head_branch:'main',head_sha:mainRevision,path:workflowPath,repository:{id:repoId,full_name:repo},head_repository:{id:repoId},actor:{id:actorId},triggering_actor:{id:actorId}};
 const failedRecord={...runRecord,id:47680486976,head_sha:'1866ed1a1b3159f938e9d3450c69bb5f6fd63b73',status:'completed',conclusion:'failure'};
 const recordUrl='https://api.github.com/repos/'+repo+'/issues/comments/7463024740';
 const recordBody='ZS_ISOLATED_RECOVERY_V1\napproval=7462365924\nstate=BOUND\nrevision='+mainRevision+'\nrunNumber=98\nrunId=12345';
 const record={id:7463024740,user:{id:actorId},issue_url:'https://api.github.com/repos/'+repo+'/issues/517',body:recordBody};
 const goodHistory={total_count:2,workflow_runs:[runRecord,failedRecord]};
 const fetchFixture=(history=goodHistory,receipt=record)=>async(url,o)=>{
  assert.equal(o.method,'GET');
  if(url===recordUrl){assert.equal(o.headers.authorization,undefined);return Response.json(receipt)}
  assert.equal(url,'https://api.github.com/repos/'+repo+'/actions/workflows/shared-role-isolated-initialize-deploy.yml/runs?event=workflow_dispatch&per_page=100');
  assert.equal(o.headers.authorization,'Bearer '+token);return Response.json(history);
 };
 const fetchHistory=fetchFixture();
 assert.equal((await verifySingleDispatch(env,fetchHistory)).runId,12345);
 for(const body of [{total_count:1,workflow_runs:[runRecord]},{total_count:3,workflow_runs:[runRecord,failedRecord,{...runRecord,id:12344}]},{total_count:2,workflow_runs:[runRecord,{...failedRecord,conclusion:'success'}]},{total_count:2,workflow_runs:[runRecord,{...failedRecord,run_attempt:2}]},{total_count:2,workflow_runs:[runRecord,{...failedRecord,head_sha:'c'.repeat(40)}]},{total_count:2,workflow_runs:[runRecord,{...runRecord,id:12344}]},{total_count:2,workflow_runs:[runRecord]},{total_count:0,workflow_runs:[]},{total_count:1,workflow_runs:[{...runRecord,id:12344}]},{total_count:1,workflow_runs:[{...runRecord,run_attempt:2}]},{total_count:1,workflow_runs:[{...runRecord,head_sha:'c'.repeat(40)}]},{total_count:1,workflow_runs:[{...runRecord,actor:{id:1}}]}])await assert.rejects(verifySingleDispatch(env,fetchFixture(body)),/DISPATCH/);
 await assert.rejects(verifySingleDispatch(env,async()=>new Response(null,{status:403})),/RECOVERY_RECORD_READ/);
 await assert.rejects(verifySingleDispatch({...env,GITHUB_RUN_ATTEMPT:'2'},fetchHistory),/EXECUTION/);
 await assert.rejects(run({artifact,raw,artifactDigest:digest,mainRevision,token,accountId:account,freeConfirmed:true,proveCurrent:async()=>true,workflowRaw,workflowDigest}),/DISPATCH_PROOF/);
 // A vanished first recovery run must not authorize another run even
 // when the surviving Actions history again looks like exactly two entries.
 const later={...env,GITHUB_RUN_ID:'12346',GITHUB_RUN_NUMBER:'99'};
 const laterRecord={...runRecord,id:12346,run_number:99};
 let fenceCount=0;
 const reserved={...record,body:recordBody.replace('BOUND','RESERVED').replace('\nrunId=12345','')};
 for(const receipt of [null,{...record,id:7463024741},{...record,user:{id:1}},{...record,issue_url:'https://api.github.com/repos/'+repo+'/issues/981'},{...record,body:'PENDING'},reserved,{...record,body:recordBody.replace('runId=12345','runId=12346')},{...record,body:recordBody.replace('runNumber=98','runNumber=99')},{...record,body:recordBody.replace(mainRevision,'c'.repeat(40))},{...record,body:recordBody.replace('7462365924','7462365925')},{...record,body:recordBody+'\nextra'}]){
  await assert.rejects(verifySingleDispatch(env,fetchFixture(goodHistory,receipt)),/RECOVERY_RECORD/);fenceCount++;
 }
 await assert.rejects(verifySingleDispatch(later,fetchFixture({total_count:2,workflow_runs:[laterRecord,failedRecord]})),/RECOVERY_RECORD/);fenceCount++;
 await assert.rejects(verifySingleDispatch({...env,GITHUB_RUN_NUMBER:'098'},fetchHistory),/RECOVERY_RECORD_SCOPE/);fenceCount++;
 await assert.rejects(verifySingleDispatch(env,fetchFixture({total_count:2,workflow_runs:[{...runRecord,run_number:99},failedRecord]})),/DISPATCH_IDENTITY/);fenceCount++;
 for(const status of [403,404,429,500]){await assert.rejects(verifySingleDispatch(env,async()=>new Response(null,{status})),/RECOVERY_RECORD_READ/);fenceCount++}
 let waits=0,reads=0;
 assert.equal(await verifyRecoveryRecord({...env,GITHUB_JOB:'artifact'},async()=>Response.json(++reads===1?reserved:record),{wait:async()=>{waits++}}),true);
 assert.equal(waits,1);assert.equal(reads,2);fenceCount++;
 waits=0;reads=0;
 await assert.rejects(verifyRecoveryRecord({...env,GITHUB_JOB:'artifact'},async()=>{reads++;return Response.json(reserved)},{wait:async()=>{waits++}}),/RECOVERY_RECORD_MISMATCH/);
 assert.equal(waits,2);assert.equal(reads,3);fenceCount++;
 await assert.rejects(verifyRecoveryRecord(env,fetchHistory,{wait:async()=>{throw Error('unexpected')}}),/RECOVERY_RECORD_SCOPE/);fenceCount++;
 console.log('GEN219 permanent recovery fence '+fenceCount+'/'+fenceCount+' PASS (mock only)');
 console.log('GEN202 first-dispatch history fence PASS; no provider calls');
 await assert.rejects(run({artifact,raw,artifactDigest:digest,mainRevision,token,accountId:account,freeConfirmed:true,proveCurrent:async()=>true}),/RUNTIME_UNAVAILABLE/);
 for(const [mode,pattern,queries,deploys,opens] of [['runtimeBudgetDenied',/RUNTIME_BUDGET/,0,0,0],['runtimeExistingDO',/NOT_FIRST_USE/,1,0,0],['runtimePartialDO',/NOT_FIRST_USE/,1,0,0],['runtimeProbeLost',/ROLLBACK_PROBE_RECONCILE/,2,0,0],['runtimeProbeUnexpected',/ROLLBACK_PROBE_RECONCILE/,2,0,0],['runtimeProbePartial',/ROLLBACK_POSTIMAGE_RECONCILE/,3,0,0],['runtimeInvocationBudgetDenied',/RUNTIME_BUDGET/,5,1,0],['runtimeProxyFailure',/RUNTIME_RECONCILE/,5,1,1]]){
  const x=await simulate(mode);assert.match(x.error?.message||'',pattern);assert.equal(x.calls.filter(c=>c[0].endsWith('/query')).length,queries);assert.equal(x.calls.filter(c=>c[0].endsWith('?deploy=true')).length,deploys);assert.equal(x.proxyOpens,opens);
 }
 const ok=await simulate('ok');assert.ifError(ok.error);assert.equal(ok.result.initialized,true);assert.equal(ok.result.deploymentAllowed,false);assert.equal(ok.result.deployed,true);assert.equal(ok.result.activeVersionVerified,true);assert.equal(ok.result.sqliteNamespaceVerified,true);assert.equal(ok.result.runtimeInvocationVerified,false);
 for(const [mode,pattern,n] of [['public',/WORKER_TARGET/,0],['noData',/NO_DATA/,0],['nonempty',/NOT_EMPTY/,1],['lost',/RECONCILE/,2],['badPost',/POSTIMAGE/,3],['versionExists',/VERSION_EXISTS/,0],['incompleteList',/PAGINATION/,0],['workerNoData',/WORKER_QUOTA/,0],['lostDeploy',/RECONCILE/,3],['publicVersion',/VERSION_READBACK/,3],['badActive',/ACTIVE_VERSION/,3],['badDO',/DO_NAMESPACE/,3]]){
  const x=await simulate(mode);assert.match(x.error?.message||'',pattern);assert.equal(x.calls.filter(c=>c[0].endsWith('/query')).length,n);assert.equal(x.calls.filter(c=>c[0].endsWith('?deploy=true')).length,['lostDeploy','publicVersion','badActive','badDO'].includes(mode)?1:0);
 }
 // GEN213: exercise the real observer -> permit -> live runner wiring without modifying evidence.
 for(const mode of ['workflowUnknown','workflowPartial','workflowMixed','workflowConcurrency','workflowGenericInternal','workflowBillingAuth','workflowBillingRate']){
  const blocked=await simulate(mode);assert.match(blocked.error?.message||'',/METRIC_STATE/);assert.ok(blocked.calls.every(([url,method])=>method==='GET'||url.endsWith('/graphql')),mode);
 }
 const recovery=await simulate('workflowGenericInternal',await verifySingleDispatch(env,fetchHistory));assert.ifError(recovery.error);assert.equal(recovery.result.runtimeInvocationVerified,true);assert.equal(recovery.result.workflowSteps,36);
 for(const mode of ['workflowUnknown','workflowPartial','workflowMixed','workflowConcurrency','workflowBillingAuth','workflowBillingRate','workflowExists']){
  const rejected=await simulate(mode,await verifySingleDispatch(env,fetchHistory));assert.ok(rejected.error,mode);assert.ok(rejected.calls.every(([url,method])=>method==='GET'||url.endsWith('/graphql')),mode);
 }
 const wf=await simulate('workflowOk');assert.ifError(wf.error);assert.equal(wf.result.runtimeInvocationVerified,true);assert.equal(wf.result.runtimeCalls,34);assert.equal(wf.result.workflowSteps,36);assert.equal(wf.result.additionalUseAllowed,false);
 for(const [mode,puts,starts,deploys] of [['workflowMetricDenied',0,0,0],['workflowExists',0,0,0],['workflowLostPut',1,0,1],['workflowLostStart',1,1,1],['workflowPostimageBad',1,1,1]]){
  const x=await simulate(mode);assert.ok(x.error,mode);assert.equal(x.calls.filter(c=>c[0]===wfPath&&c[1]==='PUT').length,puts,mode);assert.equal(x.calls.filter(c=>c[0]===wfPath+'/instances'&&c[1]==='POST').length,starts,mode);assert.equal(x.calls.filter(c=>c[0].endsWith('?deploy=true')).length,deploys,mode);
 }
 const httpsOk=await simulate('httpsOk');assert.ifError(httpsOk.error);assert.equal(httpsOk.result.runtimeInvocationVerified,true);assert.equal(httpsOk.result.runtimeCalls,34);assert.equal(httpsOk.result.routeClosedVerified,true);assert.equal(httpsOk.routeEnabled,false);assert.equal(httpsOk.httpsCalls,34);
 assert.equal(httpsOk.calls.filter(([u])=>u.includes('/workflows')).length,0);
 assert.equal(httpsOk.calls.filter(([u,m])=>m==='PATCH').length,2);
 for(const [mode,count,patches] of [['httpsWrongOrigin',0,0],['httpsLostOpen',0,2],['httpsLostRequest',13,2],['httpsBadPostimage',34,2],['httpsRateLimited',0,1]]){
  const x=await simulate(mode);assert.ok(x.error,mode);assert.equal(x.routeEnabled,false,mode);assert.equal(x.httpsCalls,count,mode);assert.equal(x.calls.filter(([u,m])=>m==='PATCH').length,patches,mode);assert.equal(x.calls.filter(([u])=>u.includes('/workflows')).length,0,mode);
 }
 const stopped=await simulate('httpsFinalProofRate');assert.match(stopped.error?.message||'',/HTTPS_RATE_LIMIT/);assert.equal(stopped.httpsCalls,34);assert.equal(stopped.routeEnabled,true);assert.equal(stopped.calls.filter(([u,m])=>m==='PATCH').length,1);assert.deepEqual(stopped.calls.at(-1),[base+'/workers/workers/'+workerId,'GET']);
 const limitedPath='.github/workflows/shared-role-isolated-limited-https.yml',candidate='a'.repeat(40),limitedEnv={...env,GITHUB_WORKFLOW_REF:repo+'/'+limitedPath+'@refs/heads/main',GITHUB_RUN_NUMBER:'1',ZS_ISOLATED_LIMITED_RECEIPT_ID:'7478415416'};
 const limitedRecord={id:7478415416,user:{id:actorId},author_association:'OWNER',issue_url:'https://api.github.com/repos/'+repo+'/issues/517',body:'ZS_ISOLATED_LIMITED_HTTPS_V1\napproval=7478415415\nstate=BOUND\nmain='+mainRevision+'\ncandidate='+candidate+'\nrunNumber=1\nrunId=12345'};
 const limitedHistory={total_count:1,workflow_runs:[{...runRecord,path:limitedPath,run_number:1}]};
 const limitedFetch=(record=limitedRecord,history=limitedHistory)=>async(url,o)=>Response.json(url.includes('/issues/comments/')?record:history);
 assert.equal((await verifyLimitedDispatch(limitedEnv,candidate,limitedFetch())).candidate,candidate);
 for(const [e,c,f] of [[{...limitedEnv,GITHUB_RUN_ATTEMPT:'2'},candidate,limitedFetch()],[limitedEnv,candidate,limitedFetch({...limitedRecord,body:limitedRecord.body.replace('7478415415','7462365924')})],[limitedEnv,'d'.repeat(40),limitedFetch()],[limitedEnv,candidate,limitedFetch(limitedRecord,{total_count:2,workflow_runs:limitedHistory.workflow_runs})]])await assert.rejects(()=>verifyLimitedDispatch(e,c,f),/HTTPS_/);
 console.log('GEN9 integrated fixed-ID initialization, private first upload, limited HTTPS open/test/close/postimage and new one-shot receipt PASS (mock provider)');
 console.log('GEN201 fixed Workflow live-runner wiring and artifact verification PASS; simulated provider only');
 console.log('GEN185 pinned candidate artifact + fixed ID initialization and deployment + strict metadata readback + no retry PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
