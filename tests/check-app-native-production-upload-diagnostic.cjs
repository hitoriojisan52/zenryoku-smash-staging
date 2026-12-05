'use strict';
const assert=require('node:assert/strict');
const {createReadFence,inspectOnly,authorization,complete,classifyInventory}=require('../scripts/app-native-production-upload-diagnostic.cjs');
const {versionHash}=require('../scripts/app-native-production-version-reset.cjs');
const account='1'.repeat(32),url='https://api.cloudflare.com/client/v4/accounts/'+account+'/workers/workers?page=1&per_page=100';
(async()=>{
 let calls=0,logs=[];
 const f=createReadFence({account,fetcher:async()=>{calls++;return {status:200}},report:(...args)=>logs.push(args)});
 const o={method:'GET',redirect:'manual'};
 for(const bad of [{...o,method:'PUT'},{...o,method:'POST'},{...o,method:'DELETE'},{...o,redirect:'follow'},{...o,body:'x'}])await assert.rejects(()=>f(url,bad),/READ_SCOPE/);
 for(const bad of ['https://example.com',url+'/query',url.replace(account,'2'.repeat(32))])await assert.rejects(()=>f(bad,o),/READ_SCOPE/);
 assert.equal(calls,0);
 for(let i=0;i<20;i++)await f(url,o);
 await assert.rejects(()=>f(url,o),/READ_SCOPE/);assert.equal(calls,20);
 await assert.rejects(()=>inspectOnly({authorize:async()=>false,fetcher:async()=>{throw Error('unreachable')}}),/AUTHORIZATION/);
 await assert.rejects(()=>authorization({env:{},event:{}}),/AUTHORIZATION/);
 const page={success:true,result:[],result_info:{page:1,count:0,total_count:0,total_pages:0}};
 assert.deepEqual(complete(page,0),[]);
 for(const bad of [{...page,result_info:{page:1,count:0,total_count:1}},{...page,result_info:null},{...page,success:false}])assert.throws(()=>complete(bad,0),/INVENTORY/);
 const old='11111111-1111-4111-8111-111111111111',fresh='22222222-2222-4222-8222-222222222222',hash=versionHash(old);
 const list=ids=>({success:true,result:ids.map((id,i)=>({id,number:i+2,urls:[]})),result_info:{page:1,count:ids.length,total_count:ids.length,total_pages:1}});
 const none={success:true,result:{deployments:[]}},one={success:true,result:{deployments:[{id:'33333333-3333-4333-8333-333333333333',strategy:'percentage',created_on:'2026-12-05T07:53:12Z',versions:[{version_id:fresh,percentage:100}]}]}};
 assert.equal(classifyInventory(list([old]),none,false,hash).state,'retained-version-2-only');
 assert.equal(classifyInventory(list([old,fresh]),none,false,hash).state,'closed-version-3-present-undeployed');
 assert.equal(classifyInventory(list([old,fresh]),one,true,hash).state,'closed-version-3-deployed');
 assert.throws(()=>classifyInventory(list([old]),one,true,hash));
 assert.throws(()=>classifyInventory(list([old,fresh]),one,false,hash));
 assert.throws(()=>classifyInventory(list([old,fresh]),none,true,hash));
 assert.throws(()=>classifyInventory(list([old,fresh]),none,false,'0'.repeat(64)));
 assert.throws(()=>classifyInventory({...list([old,fresh]),result_info:{page:1,count:2,total_count:3}},none,false,hash));
 // Exact run11 provenance and current run bound permit; old permit/run cannot replay.
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,revision='a'.repeat(40),priorRun=47499890319,runId=90000001,runNumber=6,permitId=90000002,workflowId=441800248,workflow='.github/workflows/app-native-production-upload-diagnostic.yml';
 const now=Date.parse('2026-12-05T09:30:00Z'),created='2026-12-05T09:20:00Z';
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'diagnose',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'x'.repeat(32)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId)},ref:'main'};
 const p={id:priorRun,workflow_id:439260421,run_number:11,run_attempt:1,head_sha:'fc2fcf30f975fcdf0f931dd1a6de402f671b79f7',head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'failure',actor:{id:ownerId},repository:{id:repositoryId},updated_at:'2026-12-05T08:36:14Z'};
 const r={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},repository:{id:repositoryId},head_repository:{id:repositoryId}};
 const permit={kind:'zs-prod-upload-diagnostic-permit-v1',approvalRecord:7435542734,priorRun,revision,workflowId,runNumber,targetHash:require('../scripts/app-native-production-version-reset.cjs').targetHash,validUntil:'2026-12-05T12:00:00.000Z'};
 const c={id:permitId,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:created,updated_at:created,body:JSON.stringify(permit)};
 let prior=p,current=r,record=c;
 const fetcher=async(u,o)=>{
  assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const v=u.endsWith('/issues/comments/'+permitId)?record:u.endsWith('/actions/runs/'+runId)?current:u.endsWith('/actions/runs/'+priorRun)?prior:null;
  assert.ok(v);return new Response(JSON.stringify(v),{status:200});
 };
 const make=()=>authorization({env,event,proveMain:async()=>true,fetcher,clock:()=>now});
 assert.equal(await (await make())(),true);
 prior={...p,run_number:10};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 current={...r,workflow_id:441800249};await assert.rejects(async()=> (await make())(),/NO_GO_RUN/);current=r;
 for(const change of [{approvalRecord:7434499974},{priorRun:47496201417},{runNumber:runNumber-1},{revision:'b'.repeat(40)},{validUntil:'2026-12-05T09:29:00.000Z'}]){
  record={...c,body:JSON.stringify({...permit,...change})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 }
 record=c;const authorize=await make();assert.equal(await authorize(),true);
 record={...c,body:JSON.stringify({...permit,validUntil:'2026-12-05T12:01:00.000Z'})};await assert.rejects(()=>authorize(),/PERMIT_CHANGED/);
 console.log('GEN116 upload diagnostic GET-only fences, outcome classification and run11 authorization PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
