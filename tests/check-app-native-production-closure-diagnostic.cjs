'use strict';
const assert=require('node:assert/strict');
const {inspectOnly,authorization,summarizeBindings,inventoryState,closedContent}=require('../scripts/app-native-production-closure-diagnostic.cjs');
const {versionHash,createClient}=require('../scripts/app-native-production-version-reset.cjs');
const {closedPackage,deploymentCommitment}=require('../scripts/app-native-production-initialization-package.cjs');
(async()=>{
 await assert.rejects(()=>inspectOnly({authorize:async()=>false,fetcher:async()=>{throw Error('unreachable')}}),/AUTHORIZATION/);
 const noWrites=createClient({account:'1'.repeat(32),token:'x'.repeat(32),zoneToken:'y'.repeat(32),closureReadOnly:true,fetcher:async()=>{throw Error('unreachable')}});
 await assert.rejects(()=>noWrites({method:'DELETE',path:'workers/workers/'+'1'.repeat(32)+'/versions/11111111-1111-4111-8111-111111111111'}),/REST_READ_SCOPE/);
 assert.equal(summarizeBindings(undefined).state,'missing');
 assert.equal(summarizeBindings(null).state,'invalid');
 assert.equal(summarizeBindings([]).state,'empty');
 const b=summarizeBindings([{name:'APP_NATIVE_BFF_DB',type:'d1',id:'SECRET_VALUE'},{name:'PRIVATE_UNKNOWN_NAME',type:'PRIVATE_UNKNOWN_TYPE',text:'SECRET_VALUE'}]);
 assert.deepEqual(b,{state:'nonempty',count:2,known:[{name:'APP_NATIVE_BFF_DB',type:'d1'}],unknownCount:1});
 assert.doesNotMatch(JSON.stringify(b),/SECRET_VALUE|PRIVATE_UNKNOWN/);
 assert.equal(summarizeBindings([{name:'a',type:'d1'},{name:'a',type:'d1'}]).state,'invalid');
 const old='11111111-1111-4111-8111-111111111111',initial='22222222-2222-4222-8222-222222222222',fresh='33333333-3333-4333-8333-333333333333',pId='44444444-4444-4444-8444-444444444444',fId='55555555-5555-4555-8555-555555555555';
 const inv=ids=>({success:true,result:ids.map((id,i)=>({id,number:i+2,urls:[]})),result_info:{page:1,count:ids.length,total_count:ids.length,total_pages:1}});
 const deploy=(id,version_id,created_on)=>({id,created_on,strategy:'percentage',versions:[{version_id,percentage:100}]});
 const p=deploy(pId,initial,'2026-12-05T10:57:59Z'),f=deploy(fId,fresh,'2026-12-05T11:34:33Z');
 const obs=(i,ds)=>inventoryState(i,{success:true,result:{deployments:ds}},()=>Date.parse('2026-12-05T12:00:00Z'),versionHash(old),versionHash(initial),deploymentCommitment(pId));
 assert.equal(obs(inv([old,initial]),[p]).activeVersion,3);
 assert.equal(obs(inv([old,initial,fresh]),[p]).activeVersion,3);
 assert.equal(obs(inv([old,initial,fresh]),[f,p]).activeVersion,4);
 const listed=inv([old,initial,fresh]);
 const omitted={...listed,result:listed.result.map(({urls,...v})=>v),result_info:{total_count:3}};
 assert.equal(obs(omitted,[f,p]).activeVersion,4);
 assert.throws(()=>obs({...omitted,result_info:{total_count:4}},[f,p]));
 assert.throws(()=>obs({...listed,result:[{...listed.result[0],urls:null},...listed.result.slice(1)]},[f,p]));
 assert.throws(()=>obs(inv([old,initial]),[f,p]));
 assert.throws(()=>obs(inv([old,initial,fresh]),[p,f]));
 assert.throws(()=>obs(inv([old,fresh]),[p]));
 const pack=closedPackage(),cv={id:fresh,number:4,urls:[],created_on:'2026-12-05T11:34:33Z',main_module:pack.main,compatibility_date:pack.metadata.compatibility_date,modules:[{name:pack.main,content_type:'application/javascript+module',content_base64:Buffer.from(pack.modules[pack.main]).toString('base64')}]};
 const nowFn=()=>Date.parse('2026-12-05T12:00:00Z');
 assert.equal(closedContent(cv,fresh,nowFn),true);
 assert.equal(closedContent({...cv,modules:[{...cv.modules[0],content_base64:'YQ=='}]},fresh,nowFn),false);
 assert.equal(closedContent({...cv,created_on:'2026-12-05T10:00:00Z'},fresh,nowFn),false);
 {
 // Exact run15 provenance and current run bound permit; old permit/run cannot replay.
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,revision='a'.repeat(40),priorRun=47515119335,runId=90000001,runNumber=6,permitId=90000002,workflowId=441800248,workflow='.github/workflows/app-native-production-closure-diagnostic.yml';
 const now=Date.parse('2026-12-05T12:30:00Z'),created='2026-12-05T12:20:00Z';
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'diagnose',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'x'.repeat(32)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId)},ref:'main'};
 const p={id:priorRun,workflow_id:439260421,run_number:15,run_attempt:1,head_sha:'f8a26550266a5c8940195c0d7f9e39f73f7eb872',head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'failure',actor:{id:ownerId},repository:{id:repositoryId},updated_at:'2026-12-05T11:34:37Z'};
 const r={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},repository:{id:repositoryId},head_repository:{id:repositoryId}};
 const permit={kind:'zs-prod-closure-diagnostic-permit-v1',approvalRecord:7437364241,priorRun,revision,workflowId,runNumber,targetHash:require('../scripts/app-native-production-version-reset.cjs').targetHash,validUntil:'2026-12-05T13:30:00.000Z'};
 const c={id:permitId,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:created,updated_at:created,body:JSON.stringify(permit)};
 let prior=p,current=r,record=c;
 const fetcher=async(u,o)=>{
  assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const v=u.endsWith('/issues/comments/'+permitId)?record:u.endsWith('/actions/runs/'+runId)?current:u.endsWith('/actions/runs/'+priorRun)?prior:u.endsWith('/actions/workflows/app-native-production-closure-diagnostic.yml')?{id:workflowId,path:workflow,state:'active'}:null;
  assert.ok(v);return new Response(JSON.stringify(v),{status:200});
 };
 const make=()=>authorization({env,event,proveMain:async()=>true,fetcher,clock:()=>now});
 assert.equal(await (await make())(),true);
 prior={...p,run_number:10};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 current={...r,workflow_id:441800249};await assert.rejects(async()=> (await make())(),/NO_GO_RUN/);current=r;
 for(const change of [{approvalRecord:7434499974},{priorRun:47496201417},{runNumber:runNumber-1},{revision:'b'.repeat(40)},{validUntil:'2026-12-05T12:29:00.000Z'}]){
  record={...c,body:JSON.stringify({...permit,...change})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 }
 record=c;const authorize=await make();assert.equal(await authorize(),true);
 record={...c,body:JSON.stringify({...permit,validUntil:'2026-12-05T13:31:00.000Z'})};await assert.rejects(()=>authorize(),/PERMIT_CHANGED/);

  record={...c,body:JSON.stringify({...permit,kind:'zs-prod-upload-diagnostic-permit-v1'})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 }
 console.log('GEN126 isolated run15 read-only diagnosis regressions PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
