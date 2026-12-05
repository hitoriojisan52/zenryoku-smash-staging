'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');
const {contentProof,betaObservation,reconcileCode,authorization,run,expectedVersionHash,expectedDeploymentHash}=require('../scripts/app-native-production-normal-code-proof.cjs');
const {packageDigest}=require('../scripts/app-native-production-normal-readback.cjs');
const {moduleName}=require('../scripts/app-native-production-normal-package.cjs');
(async()=>{
 const code=Buffer.from('export default {fetch:()=>new Response("closed")}');
 const expected={name:moduleName,bytes:code.length,digest:crypto.createHash('sha256').update(code).digest('hex')};
 const raw=()=>new Response(code,{headers:{'content-type':'application/javascript+module'}});
 assert.deepEqual(await contentProof(raw(),expected),{format:'raw',parts:1,exactModule:true,byteCount:code.length,digestMatches:true});
 const f=new FormData();f.append(moduleName,new Blob([code],{type:'application/javascript+module'}),moduleName);
 assert.equal((await contentProof(new Response(f),expected)).digestMatches,true);
 f.append('unknown.mjs',new Blob(['x'],{type:'application/javascript+module'}),'unknown.mjs');
 assert.equal((await contentProof(new Response(f),expected)).digestMatches,false);
 assert.equal((await contentProof(new Response('wrong',{headers:{'content-type':'application/javascript'}}),expected)).digestMatches,false);
 assert.equal((await contentProof(new Response('{}',{headers:{'content-type':'application/json'}}),expected)).digestMatches,false);
 await assert.rejects(()=>contentProof(new Response(code,{status:429}),expected),/CONTENT_HTTP/);
 await assert.rejects(()=>contentProof(new Response(code,{headers:{'content-length':'999999999'}}),expected),/CONTENT_SIZE/);
 const good=await contentProof(raw(),expected);
 assert.equal(reconcileCode(betaObservation({}),good),true);
 assert.equal(reconcileCode(betaObservation({modules:[]}),good),true);
 assert.equal(reconcileCode(betaObservation({modules:[{name:moduleName,content_type:'application/javascript+module',content_base64:'eA=='}]}),good),false);
 assert.equal(reconcileCode(betaObservation({modules:[{name:'unknown.mjs'}]}),good),false);
 assert.equal(reconcileCode(betaObservation({modules:[{name:moduleName},{name:moduleName}]}),good),false);
 assert.doesNotMatch(JSON.stringify(await contentProof(raw(),expected)),/export default|closed/);
 const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repositoryId=1459765623,revision='a'.repeat(40),priorRun=47556745215,runId=90000001,runNumber=3,permitId=90000002,workflowId=441800248,workflow='.github/workflows/app-native-production-normal-code-proof.yml';
 const now=Date.parse('2026-12-05T19:10:00Z'),created='2026-12-05T19:09:00Z';
 const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repositoryId),GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'diagnose',GITHUB_ACTOR_ID:String(ownerId),GITHUB_ACTOR:owner,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_SHA:revision,GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_RUN_NUMBER:String(runNumber),ZS_APP_PROD_FREE_CONFIRMED:'true',ZS_APP_PROD_SCOPE_CONFIRMED:'true',ZS_APP_PROD_ZONE_SCOPE_CONFIRMED:'true',GITHUB_TOKEN:'x'.repeat(32)};
 const event={repository:{id:repositoryId},sender:{id:ownerId,login:owner},inputs:{expected_sha:revision,permit_record:String(permitId)},ref:'main'};
 const p={id:priorRun,workflow_id:442284342,run_number:4,run_attempt:1,head_sha:'4578005be6d8fb3c5b35100eb70fe31028103a1b',head_branch:'main',event:'workflow_dispatch',status:'completed',conclusion:'success',actor:{id:ownerId},repository:{id:repositoryId},updated_at:'2026-12-05T18:58:21Z'};
 const r={id:runId,workflow_id:workflowId,run_number:runNumber,run_attempt:1,head_sha:revision,head_branch:'main',event:'workflow_dispatch',path:workflow,status:'in_progress',conclusion:null,actor:{id:ownerId},repository:{id:repositoryId},head_repository:{id:repositoryId}};
 const permit={kind:'zs-prod-normal-code-proof-permit-v1',approvalRecord:7439382763,priorRun,failureRecord:7443601662,packageDigest,expectedVersionHash,expectedDeploymentHash,revision,workflowId,runNumber,targetHash:require('../scripts/app-native-production-version-reset.cjs').targetHash,validUntil:'2026-12-05T19:30:00.000Z'};
 const c={id:permitId,issue_url:'https://api.github.com/repos/'+repo+'/issues/517',author_association:'OWNER',user:{id:ownerId,login:owner,type:'User'},created_at:created,updated_at:created,body:JSON.stringify(permit)};
 const a={...c,id:7439382763,created_at:'2026-12-05T14:15:00Z',updated_at:'2026-12-05T14:15:00Z',body:'GEN129の通常稼働版の開発・検証・品質改善・成果保存、および安全条件成立後の本番非公開配備を承認します。'};
 const e={...c,id:7443601662,created_at:'2026-12-05T19:00:00Z',updated_at:'2026-12-05T19:00:00Z',body:'activeVersion5, retainedVersions3 normal-readback-needs-review'};
 let prior=p,current=r,record=c,approval=a;
 const fetcher=async(u,o)=>{
  assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const v=u.endsWith('/issues/comments/'+permitId)?record:u.endsWith('/issues/comments/7439382763')?approval:u.endsWith('/issues/comments/7443601662')?e:u.endsWith('/actions/runs/'+runId)?current:u.endsWith('/actions/runs/'+priorRun)?prior:u.endsWith('/actions/workflows/app-native-production-normal-code-proof.yml')?{id:workflowId,path:workflow,state:'active'}:null;
  assert.ok(v);return new Response(JSON.stringify(v),{status:200});
 };
 const make=()=>authorization({env,event,proveMain:async()=>true,fetcher,clock:()=>now});
 assert.equal(await (await make())(),true);
 approval={...a,updated_at:'2026-12-05T14:48:00Z'};await assert.rejects(async()=> (await make())(),/APPROVAL/);approval=a;
 prior={...p,conclusion:'failure'};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 record={...c,body:JSON.stringify({...permit,kind:'zs-prod-registration-evidence-permit-v1',approvalRecord:7437364241,priorRun:47525230071})};await assert.rejects(async()=> (await make())(),/PERMIT/);record=c;
 prior={...p,run_number:10};await assert.rejects(async()=> (await make())(),/PRIOR_RUN/);prior=p;
 current={...r,workflow_id:441800249};await assert.rejects(async()=> (await make())(),/NO_GO_RUN/);current=r;
 for(const change of [{approvalRecord:7434499974},{priorRun:47496201417},{runNumber:runNumber-1},{revision:'b'.repeat(40)},{validUntil:'2026-12-05T13:49:00.000Z'}]){
  record={...c,body:JSON.stringify({...permit,...change})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 }
 record=c;const authorize=await make();assert.equal(await authorize(),true);
 record={...c,body:JSON.stringify({...permit,validUntil:'2026-12-05T19:31:00.000Z'})};await assert.rejects(()=>authorize(),/PERMIT/);

  record={...c,body:JSON.stringify({...permit,kind:'zs-prod-upload-diagnostic-permit-v1'})};await assert.rejects(async()=> (await make())(),/PERMIT/);
 record=c;const a2=await make();assert.throws(()=>a2.assertLocal(),/LOCAL_PROOF/);await a2();assert.equal(a2.assertLocal(),true);
 


 await assert.rejects(()=>run({env:{},authorize:async()=>true,fetcher:async()=>{throw Error('unreachable')}}),/CONFIG/);
 console.log('GEN134 exact code bytes, strict multipart cardinality, beta conflict and single-use read permit PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
