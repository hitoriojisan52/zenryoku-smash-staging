'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),p=require('../scripts/t01-provider-execution.cjs'),d=require('../scripts/t01-provider-diagnose-once.cjs'),r=require('../scripts/t01-provider-continuation.cjs');
const root=path.resolve(process.argv[2]??path.join(__dirname,'..')),cfg=require(path.join(root,'scripts/t01-isolated-fixture.cjs')),now=Date.parse('2026-12-30T16:10:00Z'),iso=new Date(now).toISOString(),main='e'.repeat(40),wid=123456789,owner={id:p.OWNER,login:'hitoriojisan52'},repo={id:p.REPO_ID,full_name:p.REPO},cf='x'.repeat(40),ro='z'.repeat(40),gh='g'.repeat(40),base='https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT,ghBase='https://api.github.com/repos/'+p.REPO+'/';
const shape=(id,workflow,rev,wid,title,done,conclusion)=>({id,workflow_id:wid,path:workflow,head_sha:rev,head_branch:'main',event:'issue_comment',run_attempt:1,repository:repo,head_repository:repo,actor:owner,triggering_actor:owner,display_title:title,status:done?'completed':'in_progress',conclusion:done?conclusion:null,created_at:iso,updated_at:new Date(now-1000).toISOString()});
const prev=shape(r.STOP_RUN,p.WORKFLOW,r.STOP_MAIN,r.STOP_WORKFLOW,'T01 isolated recovery '+r.STOP_PERMIT,true,'failure');prev.updated_at=r.STOP_AT;
const preId=52799999991,prePermit=8229999991,pf=shape(preId,r.WORKFLOW,main,wid,r.title('preflight',prePermit),true,'success');
const oldMarks=[{phase:'ANALYTICS_CREDENTIAL_PRESENT',source:'ISOLATED_ANALYTICS'},...['FIXED_INPUT','FIXTURE','OWNER_PERMIT'].map(name=>({phase:'DIAGNOSTIC_STEP',name})),{phase:'PREVIOUS_STOP_PROVEN',oldRun:52769333064,diagnosisRun:52774402434,credentialCheckRun:r.PROBE_RUN},{phase:'DIAGNOSTIC_STEP',name:'D1_QUOTA'},{phase:'DIAGNOSTIC_STEP',name:'WORKER_QUOTA'},{phase:'WORKER_QUOTA_STATE',state:'MEASURED_ESTIMATE'},{phase:'DIAGNOSTIC_STEP',name:'FREE_LOG_PLAN'},{phase:'STOP_NO_RETRY',stage:'FREE_LOG_PLAN',code:'T01_PROVIDER_ACCESS',retryAllowed:false}];
const oldLog=oldMarks.map(x=>iso+' T01_RECOVERY '+JSON.stringify(x)).join('\n');
r.verifyStopLog(oldLog);for(const bad of [oldLog+'\nT01_RECOVERY {"phase":"CREATE_WORKER"}',oldLog.replace('FREE_LOG_PLAN','CREATE_WORKER'),oldLog.replace('T01_PROVIDER_ACCESS','T01_PROVIDER_UNKNOWN')])a.throws(()=>r.verifyStopLog(bad),/STOP_NOT_PROVEN/);
function inputs(mode){
 const permit=mode==='preflight'?prePermit:8229999992,runId=mode==='preflight'?preId:52799999992,c={mode,main,permit:String(permit),created:iso,runId:String(runId),cf,ro,gh};
 const comment={id:permit,user:owner,author_association:'OWNER',issue_url:ghBase+'issues/'+p.ISSUE,body:r.command(mode,main),created_at:iso,updated_at:iso};
 const event={action:'created',sender:owner,repository:repo,issue:{number:p.ISSUE,state:'open'},comment};
 const e={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:p.REPO,GITHUB_REPOSITORY_ID:String(p.REPO_ID),GITHUB_ACTOR_ID:String(p.OWNER),GITHUB_ACTOR:owner.login,GITHUB_EVENT_NAME:'issue_comment',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'execute',GITHUB_WORKFLOW_REF:p.REPO+'/'+r.WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:main,GITHUB_SHA:main,GITHUB_RUN_ID:String(runId),ZS_ISOLATED_ACCOUNT_ID:p.ACCOUNT,CLOUDFLARE_ACCOUNT_ID:p.ACCOUNT,CLOUDFLARE_API_TOKEN:cf,ZS_ISOLATED_PROVISION_TOKEN:cf,ZS_ISOLATED_ANALYTICS_TOKEN:ro,GH_TOKEN:gh};
 const current=shape(runId,r.WORKFLOW,main,wid,r.title(mode,permit),false,null);
 const arr=mode==='preflight'?[current]:[current,pf];
 const proof={main:{object:{sha:main}},current,workflow:{id:wid,path:r.WORKFLOW,state:'active'},old:prev,oldInventory:{total_count:1,workflow_runs:[prev]},inventory:{total_count:arr.length,workflow_runs:arr},comment};
 return {c,event,e,proof};
}
for(const mode of ['preflight','actual']){
 const {c,event,e,proof}=inputs(mode);a.deepEqual(r.authorize(e,event,now),c);
 for(const bad of [{GITHUB_RUN_ATTEMPT:'2'},{ZS_ISOLATED_ANALYTICS_TOKEN:cf},{GITHUB_WORKFLOW_SHA:'1'.repeat(40)},{GITHUB_ACTOR_ID:'123'}])a.throws(()=>r.authorize({...e,...bad},event,now),/OWNER_SCOPE/);
 a.throws(()=>r.authorize(e,{...event,action:'edited'},now),/PERMIT/);
 a.equal(r.checkEventProof(c,proof,now)?.id,mode==='preflight'?undefined:preId);
 a.throws(()=>r.checkEventProof(c,{...proof,old:{...prev,conclusion:'success'}},now),/RUN_PROOF/);
 a.throws(()=>r.checkEventProof(c,{...proof,inventory:{total_count:proof.inventory.total_count+1,workflow_runs:[...proof.inventory.workflow_runs,{...pf,id:52799999993}]}},now),/ATTEMPT_UNKNOWN/);
 if(mode==='actual')a.throws(()=>r.checkEventProof(c,{...proof,inventory:{total_count:2,workflow_runs:[proof.current,{...pf,updated_at:new Date(now+1000).toISOString()}]}},now),/PREFLIGHT_NOT_PROVEN/);
}
const routeOpt={method:'GET',redirect:'manual',headers:{authorization:'Bearer '+cf}},zone='a'.repeat(32);
(async()=>{
 const {c,proof}=inputs('preflight');let calls=0;
 const cloud=async(url,opt)=>{calls++;a.equal(opt.headers.authorization,'Bearer '+ro);return new Response(JSON.stringify({success:true,result:[{id:zone,account:{id:p.ACCOUNT}}],result_info:{page:1,per_page:50,count:1,total_count:1}}));};
 const ob=r.observationRouter(c,cloud,()=>now);
 await a.rejects(()=>ob.read('https://api.cloudflare.com/client/v4/zones/'+zone+'/workers/routes',routeOpt),/READ_SCOPE/);
 const zurl='https://api.cloudflare.com/client/v4/zones?account.id='+p.ACCOUNT+'&page=1&per_page=50&type=full,partial,secondary,internal';
 await ob.read(zurl,routeOpt);await ob.read('https://api.cloudflare.com/client/v4/zones/'+zone+'/workers/routes',routeOpt);
 await ob.read(base+'/observability/usage/limit',routeOpt);
 await ob.read(base+'/workers/observability/usage?from='+Date.parse('2026-12-30T00:00:00Z')+'&to='+now,routeOpt);
 const to=now,body=JSON.stringify(p.telemetryQuery(to-60000,to)),post={...routeOpt,method:'POST',body};
 await ob.read(base+'/workers/observability/telemetry/query',post);
 for(const [u,o] of [[base+'/workers/observability/usage?from=2026-12-30T00:00:00Z&to='+now,routeOpt],[base+'/workers/observability/telemetry/query',{...post,body:body.replace(p.NAME,'a-different-worker')}],[base+'/workers/observability/telemetry/query',{...post,body:body.replace('"dry":true','"dry":false')}],[base+'/observability/usage/limit',{...routeOpt,method:'POST'}],[base+'/d1/database',routeOpt],[base+'/observability/usage/limit',{...routeOpt,headers:{authorization:'Bearer '+ro}}]])await a.rejects(()=>ob.read(u,o),/READ_SCOPE/);
 a.equal(calls,5);
 const source='// fictional',artifact={revision:p.CANDIDATE,source,bundleDigest:crypto.createHash('sha256').update(source).digest('hex'),fixture:p.compileFixture(cfg)};
 const results=[];let providerCalls=0,mutations=0;
 const reply=result=>new Response(JSON.stringify(result)),cfReply=(result,result_info)=>reply({success:true,result,...(result_info?{result_info}:{})});
 const oldJobs={total_count:3,jobs:[{id:1,name:'offline',run_id:r.STOP_RUN,status:'completed',conclusion:'success'},{id:r.STOP_JOB,name:'execute',run_id:r.STOP_RUN,status:'completed',conclusion:'failure'},{id:3,name:'credential_check',run_id:r.STOP_RUN,status:'completed',conclusion:'skipped'}]};
 const fetcher=async(url,opt)=>{
  if(url.startsWith(ghBase)){
   a.equal(opt.headers.authorization,'Bearer '+gh);const q=url.slice(ghBase.length);
   if(q==='git/ref/heads/main')return reply(proof.main);if(q==='actions/runs/'+c.runId)return reply(proof.current);if(q==='actions/runs/'+r.STOP_RUN)return reply(proof.old);if(q==='actions/workflows/'+path.basename(r.WORKFLOW))return reply(proof.workflow);if(q.startsWith('actions/workflows/'+path.basename(r.WORKFLOW)+'/runs'))return reply(proof.inventory);if(q.startsWith('actions/workflows/'+path.basename(p.WORKFLOW)+'/runs'))return reply(proof.oldInventory);if(q==='issues/comments/'+c.permit)return reply(proof.comment);if(q.startsWith('actions/runs/'+r.STOP_RUN+'/jobs'))return reply(oldJobs);throw Error(q);
  }
  providerCalls++;const u=new URL(url),m=opt.method;
  if(url==='https://api.cloudflare.com/client/v4/graphql'){a.equal(opt.headers.authorization,'Bearer '+ro);return reply({});}
  if(url===base+'/observability/usage/limit'){a.equal(opt.headers.authorization,'Bearer '+ro);return cfReply({plan:'free',status:'normal',sample_rate:1,limit:{unit:'bytes',daily:500000000}});}
  if(u.pathname.endsWith('/workers/observability/usage')){a.equal(opt.headers.authorization,'Bearer '+ro);a.equal(u.searchParams.get('from'),String(Date.parse('2026-12-30T00:00:00Z')));return cfReply({events:100,breakdown:[{bin:'2026-12-30T00:00:00Z',count:100,eventSize:1000000}]});}
  if(u.pathname.endsWith('/workers/workers')||u.pathname.endsWith('/d1/database')){a.equal(opt.headers.authorization,'Bearer '+cf);a.equal(m,'GET');return cfReply([],{page:1,per_page:100,count:0,total_count:0});}
  if(url===base+'/workers/observability/telemetry/query'){a.equal(opt.headers.authorization,'Bearer '+ro);a.equal(JSON.parse(opt.body).dry,true);return cfReply({run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},events:{count:0,events:[]}});}
  if(u.pathname==='/client/v4/zones'){a.equal(opt.headers.authorization,'Bearer '+ro);return cfReply([],{page:1,per_page:50,count:0,total_count:0});}
  mutations++;throw Error('unexpected mutation '+url);
 };
 const q=async({token})=>{a.equal(token,ro);return {withinReserve:true,day:'2026-12-30',rowsRead:100,rowsWritten:100}};
 const worker=async({token})=>{a.equal(token,ro);return {state:'MEASURED_ESTIMATE',requests:100}};
 const out=await r.execute({c,artifact,root,runtime:root,fetcher,clock:()=>now,proveCurrent:async()=>true,quota:q,workerQuota:worker,proxyFactory:()=>{throw Error('unexpected proxy')},runner:{runIsolated(){throw Error('unexpected runner')}},emit:x=>results.push(x),loadLog:async(c,f,id)=>{a.equal(id,r.STOP_JOB);return oldLog}});
 a.deepEqual(out,{readOnly:true,preflightPass:true});a.equal(mutations,0);a.equal(providerCalls,6);a.equal(results.find(x=>x.phase==='QUOTA').logUsageUpper,1000000);
 const proofLog=results.map(x=>iso+' T01_CONTINUATION '+JSON.stringify(x)).join('\n');r.verifyPreflightLog(proofLog,main);for(const x of [proofLog.replace('PREFLIGHT_COMPLETE','CREATE_WORKER'),proofLog.replace('"logPlanOk":true','"logPlanOk":false'),proofLog.replace('PREFLIGHT_READ_ONLY_PASS','CREATE_WORKER'),proofLog.split('\n').filter(x=>!x.includes('"phase":"QUOTA"')).join('\n'),proofLog+'\n'+iso+' T01_CONTINUATION {"phase":"QUOTA_CONTRACT","d1Ok":false,"workerOk":true,"logPlanOk":true}',proofLog.replace('"logUsageUpper":1000000','"logUsageUpper":-1'),proofLog.replace('"logLimit":500000000','"logLimit":1000000'),proofLog.replace('"workerExists":false','"workerExists":true')])a.throws(()=>r.verifyPreflightLog(x,main),/PREFLIGHT_NOT_PROVEN/);
 // First actual request may only follow successful preflight evidence. Mock
 // the planned first create returning 403; no resource is made or retried.
 const act=inputs('actual'),ac=act.c,ap=act.proof;
 let plannedCreates=0;
 const actualFetcher=async(url,opt)=>{
  if(url.startsWith(ghBase)){
   const q=url.slice(ghBase.length);
   if(q==='actions/runs/'+ac.runId)return reply(ap.current);
   if(q.startsWith('actions/workflows/'+path.basename(r.WORKFLOW)+'/runs'))return reply(ap.inventory);
   if(q==='issues/comments/'+ac.permit)return reply(ap.comment);
   if(q.startsWith('actions/runs/'+preId+'/jobs'))return reply({total_count:2,jobs:[{id:45,run_id:preId,name:'offline',status:'completed',conclusion:'success'},{id:46,run_id:preId,name:'execute',status:'completed',conclusion:'success'}]});
  }
  if(url===base+'/workers/workers'&&opt.method==='POST'){plannedCreates++;a.equal(opt.headers.authorization,'Bearer '+cf);a.deepEqual(JSON.parse(opt.body),p.workerBody);return new Response('{}',{status:403});}
  return fetcher(url,opt);
 };
 const actualArgs={c:ac,artifact,root,runtime:root,fetcher:actualFetcher,clock:()=>now,proveCurrent:async()=>true,quota:q,workerQuota:worker,proxyFactory:()=>{throw Error('unexpected proxy')},runner:{runIsolated(){throw Error('unexpected runner')}},emit:()=>{}};
 await a.rejects(()=>r.execute({...actualArgs,loadLog:async(c,f,id)=>id===r.STOP_JOB?oldLog:proofLog.replace('PREFLIGHT_COMPLETE','BAD')}),/PREFLIGHT_NOT_PROVEN/);a.equal(plannedCreates,0);
 await a.rejects(()=>r.execute({...actualArgs,loadLog:async(c,f,id)=>id===r.STOP_JOB?oldLog:proofLog}),/T01_PROVIDER_ACCESS/);a.equal(plannedCreates,1);
 const actualObs=r.observationRouter(ac,cloud,()=>now);
 await actualObs.read(base+'/workers/observability/telemetry/query',{...post,body:JSON.stringify(p.telemetryQuery(now-600000,now))});
 await a.rejects(()=>actualObs.read(base+'/workers/observability/telemetry/query',{...post,body:JSON.stringify(p.telemetryQuery(now-900000,now)).replace(p.NAME,'other-worker')}),/READ_SCOPE/);
 const yaml=fs.readFileSync(path.join(__dirname,'../.github/workflows/t01-provider-continuation.yml'),'utf8');a.match(yaml,/issue_comment:\n    types: \[created\]/);a.doesNotMatch(yaml,/\n  workflow_dispatch:|\n  push:/);a.match(yaml,/app-native-shared-role-isolated/);a.match(yaml,/queue: max/);a.doesNotMatch(yaml,/ZS_APP_STAGE_ANALYTICS_TOKEN/);
 console.log('PASS fixed prior stop, complete read-only preflight, exact credential routing, UTC-ms/total bytes, duplicate/forbidden transport, no provider writes');
})().catch(e=>{console.error(e);process.exitCode=1});
