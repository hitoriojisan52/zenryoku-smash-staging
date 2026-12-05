'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {spec}=require('../scripts/app-native-production-target.cjs');
const {checkWorkerQuota,verifyCombinedQuota,verifyOperationQuota,collectQuota,collectInitialWorkerQuota,createInitialWorkerSchemaInspector,createSchemaInspector,prepareClosedDeployment}=require('../scripts/app-native-production-initialization-preflight.cjs');
const now=Date.parse('2026-12-03T01:02:03Z'),account='b'.repeat(32),token='t'.repeat(48),day='2026-12-03',observedAt=new Date(now).toISOString(),d1={day,observedAt,rowsRead:10,rowsWritten:2,withinReserve:true},worker={day,observedAt,requests:10,withinReserve:true};
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const input={revision:'a'.repeat(40),accountId:'b'.repeat(32),databaseId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',origin:spec.origin,loginChannelId:'9000000001',messagingChannelId:'9000000002',fullLiffId:'9000000001-AbCd1234',receiptDeploymentId:'fixture-production-gas-deployment',receiptFolderId:'fixture-production-folder',protected:{accountIds:['c'.repeat(32)],databaseIds:['bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'],origins:['https://zenryoku-smash-app-native-business-stage.fictional.workers.dev'],channelIds:['2012602642','2012771887','2012782629','2012596717'],liffIds:['2012771887-50YzlwL5'],receiptDeploymentIds:['fixture-protected-gas-deployment'],receiptFolderIds:['fixture-protected-folder']}};
const line={loginChannelId:input.loginChannelId,messagingChannelId:input.messagingChannelId,loginProviderId:'9000000003',messagingProviderId:'9000000003',loginAppType:'web',callback:spec.origin+'/d1-app/v1/auth/callback',ownerIdSource:'production-login-channel-basic-settings',protectedProviderIds:['2005805063']};
const from=now/1000,seed='s'.repeat(64),lineSecret='l'.repeat(32),ownerLineUserId='U'+'1'.repeat(32),args={input,line,ownerLineUserId,seed,lineSecret,mode:'active',from,until:from+1800,now,read};

const answer=groups=>({data:{viewer:{accounts:[{workersInvocationsAdaptive:groups}]}}});
const fetcher=(body,status=200)=>async(url,init)=>{
 assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(init.redirect,'manual');assert.equal(init.headers.authorization,'Bearer '+token);
 const q=JSON.parse(init.body);assert.equal(q.variables.start,day+'T00:00:00.000Z');assert.equal(q.variables.end,observedAt);assert.equal(q.variables.accountTag,account);assert.ok(!q.query.includes('scriptName'));return new Response(JSON.stringify(body),{status});
};
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},reject=async(f,re)=>{await assert.rejects(f,re);n++},throws=f=>{assert.throws(f);n++};
 const query=(body,status)=>checkWorkerQuota({account,token,now,fetcher:fetcher(body,status)});
 eq(await query(answer([{sum:{requests:10}}])),worker);
 eq((await query(answer([{sum:{requests:69000}}]))).withinReserve,false);
 eq((await query(answer([{sum:{requests:0}}]))).requests,0);
 await reject(()=>query(answer([])),/WORKER_NO_DATA/);
 await reject(()=>query(answer([{sum:{requests:1}},{sum:{requests:2}}])),/UNKNOWN/);
 for(const x of [-1,1.5,null,'1'])await reject(()=>query(answer([{sum:{requests:x}}])),/UNKNOWN/);
 await reject(()=>query({errors:[{message:'private upstream error'}]}),/ANALYTICS_ERROR/);
 await reject(()=>query(answer([]),403),/ANALYTICS_HTTP/);
 eq(verifyCombinedQuota({d1,worker},now),true);
 for(const x of [{requests:69000},{requests:undefined},{day:'2026-12-02'},{observedAt:new Date(now-300001).toISOString()},{withinReserve:false}])throws(()=>verifyCombinedQuota({d1,worker:{...worker,...x}},now));
 let calls=[];const args={account,token,clock:()=>now,readD1:async()=>{calls.push('d1');return d1},readWorker:async()=>{calls.push('worker');return worker}};
 eq(await collectQuota(args),{d1,worker});eq(calls,['d1','worker']);
 calls=[];await reject(()=>collectQuota({...args,readD1:async()=>{calls.push('d1');throw Error('NO_DATA')}}),/NO_DATA/);eq(calls,['d1']);
 calls=[];await reject(()=>collectQuota({...args,readWorker:async()=>{calls.push('worker');throw Error('NO_DATA')}}),/NO_DATA/);eq(calls,['d1','worker']);
 const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',ZS_APP_PROD_INITIALIZATION_APPROVAL:'production-initialization-deploy',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_REF:'refs/heads/main',GITHUB_SHA:input.revision,ZS_APP_PROD_EXPECTED_SHA:input.revision,ZS_APP_PROD_ACCOUNT_ID:input.accountId,ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true'};
 let events=[];
 const deps={env,privateTarget:input,ownerLineUserId,lineSecret,seed,read,clock:()=>now,proveMain:async()=>true,verifyExecution:async()=>{events.push('execution');return true},transport:{surface:async()=>{events.push('surface');return {empty:true,publicEnabled:false,previewEnabled:false,routesEmpty:true,cronEmpty:true,databaseId:input.databaseId,workerId:'c'.repeat(32)}},uploadClosed:async({pack,observed,quota})=>{events.push('upload');assert.deepEqual(quota,{d1,worker});assert.equal(pack.metadata.bindings.find(b=>b.name==='APP_NATIVE_BUSINESS_ENABLED').text,'false');assert.equal(observed.databaseId,input.databaseId);return true}},verifyLine:async()=>{events.push('line');return line},verifyReceipt:async()=>{events.push('receipt');return true},readQuota:async()=>{events.push('quota');return {d1,worker}},inspectSchema:async()=>{events.push('schema');return {state:'verified'}}};
 eq((await prepareClosedDeployment(deps)).state,'closed-upload-verified');
 eq(events,['execution','surface','line','receipt','quota','schema','execution','upload']);
 events=[];await reject(()=>prepareClosedDeployment({...deps,verifyExecution:async()=>false}),/ATTESTATION/);eq(events,[]);
 events=[];await reject(()=>prepareClosedDeployment({...deps,env:{...env,ZS_APP_PROD_INITIALIZATION_APPROVAL:'wrong'}}),/APPROVAL/);eq(events,[]);
 events=[];await reject(()=>prepareClosedDeployment({...deps,readQuota:async()=>{throw Error('NO_DATA')}}),/NO_DATA/);eq(events,['execution','surface','line','receipt']);
 events=[];await reject(()=>prepareClosedDeployment({...deps,inspectSchema:async()=>({state:'unknown'})}),/SCHEMA/);eq(events.includes('upload'),false);
 events=[];await reject(()=>prepareClosedDeployment({...deps,transport:{...deps.transport,uploadClosed:async()=>false}}),/UPLOAD_UNCONFIRMED/);
 let schemaInvocations=0;
 const bound={env,fetcher:async()=>{throw Error('unexpected external request')},proveMain:async()=>true,clock:()=>now,runSchema:async(e,mode,opts)=>{
  schemaInvocations++;assert.equal(e,env);assert.equal(mode,'inspect');assert.equal(opts.expectedDatabaseId,input.databaseId);
  assert.deepEqual(await opts.quotaCheck({account:input.accountId,now}),d1);
  return {state:'verified',databaseId:input.databaseId};
 }};
 const schemaArgs={quota:d1,databaseId:input.databaseId},inspector=createSchemaInspector(bound);
 eq(await inspector(schemaArgs),{state:'verified'});eq(schemaInvocations,1);
 await reject(()=>inspector(schemaArgs),/SCHEMA_REPEAT_NO_RETRY/);eq(schemaInvocations,1);
 await reject(()=>createSchemaInspector(bound)({...schemaArgs,databaseId:'wrong'}),/SCHEMA_TARGET/);
 await reject(()=>createSchemaInspector(bound)({...schemaArgs,quota:{...d1,observedAt:new Date(now-300001).toISOString()}}),/QUOTA/);
 for(const variant of ['wrong-db','no-quota','wrong-account','double-quota','unknown']){
  const fn=createSchemaInspector({...bound,runSchema:async(e,mode,o)=>{
   if(variant==='unknown')throw Error('READ_UNKNOWN');
   if(variant!=='no-quota')await o.quotaCheck({account:variant==='wrong-account'?'c'.repeat(32):input.accountId,now});
   if(variant==='double-quota')await o.quotaCheck({account:input.accountId,now});
   return {state:'verified',databaseId:variant==='wrong-db'?'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb':input.databaseId};
  }});
  await reject(()=>fn(schemaArgs),/SCHEMA_|READ_UNKNOWN/);
  await reject(()=>fn(schemaArgs),/SCHEMA_REPEAT_NO_RETRY/);
 }
 const auth={fixture:'opaque'};
 const authInspector=createSchemaInspector({...bound,publicationAuthorization:auth,runSchema:async(e,mode,opts)=>{
  eq(opts.publicationAuthorization,auth);eq(opts.expectedDatabaseId,input.databaseId);await opts.quotaCheck({account:input.accountId,now});return {state:'verified',databaseId:input.databaseId};
 }});
 eq(await authInspector(schemaArgs),{state:'verified'});
 // GEN40: real D1 analytics remains mandatory. Only a confirmed initial
 // Worker NO_DATA can receive an in-process, operation-bound proof.
 {
  const e=require('../scripts/app-native-production-initialization-evidence.cjs'),execution=require('../scripts/app-native-production-initialization-execution.cjs'),old=execution.targetCommitment;
  const target={accountId:account,workerId:'c'.repeat(32),databaseId:input.databaseId};
  const testEnv={...env,GITHUB_ACTOR_ID:'357278270',GITHUB_ACTOR:'hitoriojisan52',ZS_APP_PROD_ANALYTICS_TOKEN:token,ZS_APP_PROD_BOOTSTRAP_TOKEN:token};
  execution.targetCommitment=t=>JSON.stringify(t)===JSON.stringify(target)?e.targetHash:old(t);
  try{
   const invoke=({operation='closed-version-create',dMissing=false,wMissing=true,wStatus=200,badSurface=false,pages=false,denied=false,high=false}={})=>{
    const calls=[];
    const config={env:{...testEnv,ZS_APP_PROD_INITIALIZATION_APPROVAL:operation==='publish-initialization'?'production-initialization-publish':'production-initialization-deploy'},target,operation,clock:()=>now,proveMain:async()=>true,guard:{verify:async()=>!denied},readSurface:async()=>{calls.push('surface');return {...target,publicEnabled:badSurface,previewEnabled:false,routesEmpty:true,cronEmpty:true,empty:operation==='closed-version-create',evidence:operation==='closed-version-create'?'never-deployed-version-inventory':'closed-version-inventory',settings:{},secrets:[]}},fetcher:async(url,o)=>{
     if(url.includes('/pages/projects?')){calls.push('pages');return Response.json({success:true,result:pages?[{}]:[],result_info:{page:1,count:0,total_count:0,total_pages:1,per_page:10}})}
     const q=JSON.parse(o.body).query;
     if(q.includes('d1AnalyticsAdaptiveGroups')){calls.push('d1');return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:dMissing?[]:[{dimensions:{date:day},sum:{rowsRead:10,rowsWritten:2}}]}]}}})}
     calls.push('worker');return new Response(JSON.stringify(answer(wMissing?[]:[{sum:{requests:high?69000:10}}])),{status:wStatus});
    }};
    return {run:()=>collectInitialWorkerQuota(config),calls};
   };
   for(const operation of ['closed-version-create','closed-version-deploy','publish-initialization']){
    const test=invoke({operation}),q=await test.run(),scope={operation,revision:input.revision,targetHash:e.targetHash};
    eq(q.d1.rowsRead,10);eq(q.worker.state,'NO_DATA');eq(Object.hasOwn(q.worker,'requests'),false);eq(test.calls,['d1','worker','surface','pages']);
    eq(verifyOperationQuota(q,now,scope),true);throws(()=>verifyCombinedQuota(q,now));throws(()=>verifyOperationQuota(structuredClone(q),now,scope));throws(()=>verifyOperationQuota(q,now,{...scope,operation:'closed-upload'}));throws(()=>verifyOperationQuota(q,now+300001,scope));
   }
   for(const [opts,re] of [[{dMissing:true},/NO_DATA/],[{wStatus:403},/HTTP/],[{badSurface:true},/INITIAL_WORKER_SURFACE/],[{pages:true},/PAGES_PRESENT/],[{denied:true},/INITIAL_WORKER_SCOPE/],[{wMissing:false,high:true},/WORKER_RESERVE/],[{operation:'closed-upload'},/INITIAL_WORKER_SCOPE/]]){
    const test=invoke(opts);await reject(test.run,re);
   }
   // Use the same fixed two-batch schema reader as the real read-only run.
   const q=await invoke().run(),plan=require('../scripts/app-native-production-schema.cjs').buildPlan(),batches=e.boundedSchemaReadPlan(plan);
   let sqlCalls=0;const schema=createInitialWorkerSchemaInspector({env:testEnv,target,operation:'closed-version-create',plan,clock:()=>now,proveMain:async()=>true,guard:{verify:async()=>true},fetcher:async(url,o)=>{
    eq(url,'https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/d1/database/'+target.databaseId+'/query');eq(o.method,'POST');eq(JSON.parse(o.body).batch,batches[sqlCalls]);sqlCalls++;
    throw Error('test unknown response');
   }});
   const schemaArgs={quota:q.d1,databaseId:target.databaseId,initialQuota:q};
   await reject(()=>schema(schemaArgs),/INITIAL_SQL_UNKNOWN_NO_RETRY/);eq(sqlCalls,1);await reject(()=>schema(schemaArgs),/SCHEMA_REPEAT_NO_RETRY/);eq(sqlCalls,1);
   const forged=createInitialWorkerSchemaInspector({env:testEnv,target,operation:'closed-version-create',plan,clock:()=>now,proveMain:async()=>true,guard:{verify:async()=>true},fetcher:async()=>{throw Error('unexpected')}});
   await reject(()=>forged({...schemaArgs,initialQuota:structuredClone(q)}),/INITIAL_WORKER_SCOPE/);
   const normal=invoke({wMissing:false}),measured=await normal.run();eq(measured,{d1,worker});eq(normal.calls,['d1','worker']);eq(verifyCombinedQuota(measured,now),true);
   let measuredReads=0;const measuredInspector=createInitialWorkerSchemaInspector({env:testEnv,target,operation:'closed-version-create',plan,clock:()=>now,proveMain:async()=>true,guard:{verify:async()=>true},fetcher:async(url,o)=>{eq(JSON.parse(o.body).batch,batches[measuredReads++]);throw Error('test unknown response')}});
   await reject(()=>measuredInspector({quota:measured.d1,databaseId:target.databaseId,initialQuota:measured}),/INITIAL_SQL_UNKNOWN_NO_RETRY/);eq(measuredReads,1);
   const wrongOperation=createInitialWorkerSchemaInspector({env:testEnv,target,operation:'closed-version-deploy',plan,clock:()=>now,proveMain:async()=>true,guard:{verify:async()=>true},fetcher:async()=>{throw Error('unexpected')}});
   await reject(()=>wrongOperation({quota:measured.d1,databaseId:target.databaseId,initialQuota:measured}),/INITIAL_WORKER_SCOPE/);
  }finally{execution.targetCommitment=old}
 }
 // GEN97 standard preflight reuses real package generation and the
 // existing LINE/receipt/schema/quota callbacks. No production dispatch.
 const stdTarget={accountId:input.accountId,workerId:'c'.repeat(32),databaseId:input.databaseId},stdHash='d'.repeat(64);
 const targetHash=require('../scripts/app-native-production-initialization-execution.cjs').targetCommitment(stdTarget);
 let stdTime=now;
 const stdDeps={...deps,operation:'standard-closed-upload',expectedTarget:stdTarget,expectedRetainedVersionHash:stdHash,clock:()=>stdTime,verifyExecution:async a=>{events.push('standard-execution');assert.equal(a.operation,'standard-closed-upload');return true;},
  inspectSchema:async()=>{events.push('schema');stdTime=now+120000;return {state:'verified'}},
  transport:{surface:async()=>{events.push('surface');return {empty:false,evidence:'standard-retained-candidate',worker:{deployed_on:null},publicEnabled:false,previewEnabled:false,routesEmpty:true,cronEmpty:true,databaseId:input.databaseId,workerId:stdTarget.workerId}},
   uploadRetainedClosed:async a=>{events.push('standard-upload');assert.equal(a.observed.codeState,'retained-undeployed');assert.deepEqual(a.expectedTarget,stdTarget);assert.equal(a.expectedRetainedVersionHash,stdHash);assert.deepEqual(a.quota,{d1,worker});const from=Math.floor(stdTime/1000),pack=a.preparePackage({from,until:from+1800,now:stdTime});assert.equal(pack.digest,a.expectedPackageDigest);assert.equal(pack.window.from,(now+120000)/1000);return {state:'standard-closed-deployment-verified',revision:input.revision,targetHash,packageDigest:pack.digest,window:pack.window,retainedVersionHash:stdHash,versionHash:'e'.repeat(64),deploymentHash:'f'.repeat(64),publicationAllowed:false,registrationVerified:false}}}};
 events=[];stdTime=now;eq((await prepareClosedDeployment(stdDeps)).state,'standard-closed-deployment-verified');eq(events,['standard-execution','surface','line','receipt','quota','schema','standard-execution','standard-upload']);
 for(const change of [{expectedRetainedVersionHash:'bad'},{expectedTarget:{...stdTarget,workerId:'d'.repeat(32)}},{readQuota:async()=>({d1,worker:{state:'NO_DATA',day,observedAt}})},{inspectSchema:async()=>({state:'unknown'})},{verifyReceipt:async()=>false}]){
  events=[];stdTime=now;await reject(()=>prepareClosedDeployment({...stdDeps,...change}),/STANDARD_TARGET|TARGET|WORKER_RESERVE|SCHEMA|DEPENDENCY_PROOF/);eq(events.includes('standard-upload'),false);
 }
 events=[];stdTime=now;await reject(()=>prepareClosedDeployment({...stdDeps,transport:{...stdDeps.transport,uploadRetainedClosed:async()=>({state:'standard-closed-deployment-verified',publicationAllowed:true})}}),/STANDARD_UPLOAD_UNCONFIRMED/);

 console.log('Production initialization quota preflight: '+n+' checks PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
