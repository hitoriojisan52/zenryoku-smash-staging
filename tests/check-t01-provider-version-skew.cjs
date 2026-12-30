'use strict';
const a=require('node:assert/strict'),path=require('node:path'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite'),p=require('../scripts/t01-provider-execution.cjs'),initial=require('../scripts/t01-existing-inspect.cjs'),i=require('../scripts/t01-third-guard-proof.cjs'),r=require('../scripts/t01-provider-version-skew.cjs'),prev=require('../scripts/t01-provider-post403.cjs'),prior=require('../scripts/t01-post403-proof.cjs'),guard=require('../scripts/t01-version-canary.cjs'),guardPrev=require('../scripts/t01-provider-guard-diagnostic.cjs'),fs=require('node:fs'),os=require('node:os');
const root=path.resolve(process.argv[2]),cfg=require(path.join(root,'scripts/t01-isolated-fixture.cjs')),runner=require(path.join(root,'scripts/t01-isolated-runner.cjs'));
const now=Date.parse('2026-12-30T17:20:00Z'),main='a'.repeat(40),iso=new Date(now).toISOString(),realBundle=i.BUNDLE,realVersion=i.version;
const token='a'.repeat(40),ro='b'.repeat(40),gh='c'.repeat(40),runId=52809999999,permit=8239999999,wid=474999999;
const e={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:p.REPO,GITHUB_REPOSITORY_ID:String(p.REPO_ID),GITHUB_ACTOR_ID:String(p.OWNER),GITHUB_EVENT_NAME:'issue_comment',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'execute',GITHUB_WORKFLOW_REF:p.REPO+'/'+r.WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:main,GITHUB_SHA:main,GITHUB_RUN_ID:String(runId),ZS_ISOLATED_ACCOUNT_ID:p.ACCOUNT,CLOUDFLARE_ACCOUNT_ID:p.ACCOUNT,CLOUDFLARE_API_TOKEN:token,ZS_ISOLATED_PROVISION_TOKEN:token,ZS_ISOLATED_ANALYTICS_TOKEN:ro,GH_TOKEN:gh};
const event={action:'created',repository:{id:p.REPO_ID,full_name:p.REPO},sender:{id:p.OWNER},issue:{number:p.ISSUE,state:'open'},comment:{id:permit,user:{id:p.OWNER},author_association:'OWNER',body:r.command(main),created_at:iso,updated_at:iso}};
const c=r.authorize(e,event,now);
a.throws(()=>r.authorize({...e,GITHUB_RUN_ATTEMPT:'2'},event,now),/ENV/);a.throws(()=>r.authorize(e,{...event,sender:{id:0}},now),/PERMIT/);
const unusedProof=(bundle)=>[{phase:'OLD_STOP_PROVEN'},{phase:'QUOTA_PASS',d1Read:10,d1Write:1,workerRequests:20,freePlan:true},{phase:'EXPIRED_PRIVATE_VERSION_PROVEN',worker:i.W,db:i.DB,version:i.V,deployment:i.DEP,bundle},{phase:'QUOTA_PASS',d1Read:10,d1Write:1,workerRequests:20,freePlan:true},{phase:'OLD_INVOCATION_COUNT',count:0},{phase:'QUOTA_PASS',d1Read:10,d1Write:1,workerRequests:20,freePlan:true},{phase:'PRISTINE_AGGREGATE',marker:1,emptyTables:19,rowsRead:20,rowsWritten:0},{phase:'INSPECTION_COMPLETE',oldInvocations:0,newGenerationEligible:true,readOnly:true,retryAllowed:false}];
const proof=bundle=>[{phase:'POST403_STOP_PROVEN',run:prior.RUN,previousRequestResend:false},{phase:'POST403_NO_TARGET_INVOCATION',count:0,expired:true},{phase:'EXISTING_PRISTINE',workerId:i.W,databaseId:i.DB,rowsRead:482,rowsWritten:0},{phase:'VERSION_UPLOAD',attempt:1,workerId:i.W,databaseId:i.DB,bundleDigest:bundle},{phase:'VERSION_ACK',version:i.V},{phase:'READY_PRIVATE',workerId:i.W,databaseId:i.DB,version:i.V,deployment:i.DEP},{phase:'SINGLE_RUN',attempt:1,fixtureId:p.fixtureId},...['TARGET_BEGIN','TARGET_ACK','PROXY_BEGIN','PROXY_ACK','TARGET_BEGIN','TARGET_ACK'].map(name=>({phase:'RUNNER_STAGE',name})),{phase:'RUNNER_STAGE',name:'SNAPSHOT_BEGIN',number:1,statements:14},{phase:'RUNNER_STAGE',name:'SNAPSHOT_ACK',number:1},{phase:'RUNNER_STAGE',name:'APP_DISPATCH_INTENT',number:1},{phase:'RUNNER_STAGE',name:'APP_RESPONSE',number:1,status:403,tracePresent:false},{phase:'RUNNER_CLEANUP_ACK'},{phase:'RUNNER_STOP',stage:'APP_RESPONSE',code:'T01_ISOLATED_RESPONSE',dispatches:1,snapshots:1,cleanupFailure:false,retryAllowed:false},{phase:'STOP_NO_RETRY',stage:'RUNNER_STOP',code:'T01_ISOLATED_RESPONSE',retryAllowed:false}];
const log=ms=>ms.map(m=>iso+' T01_POST403 '+JSON.stringify(m)).join('\n');
i.verifyStoppedLog(log(proof(realBundle)));
for(const ms of [proof(realBundle).slice(1),proof(realBundle).map(x=>x.name==='APP_RESPONSE'?{...x,status:200}:x),proof(realBundle).map(x=>x.phase==='EXISTING_PRISTINE'?{...x,rowsWritten:1}:x)])a.throws(()=>i.verifyStoppedLog(log(ms)),/T01_GUARD_DIAG_/);
const guardStop=[{phase:'OLD_VERSION_REPROVEN',workerId:i.W,databaseId:i.DB,version:i.V,deployment:i.DEP,bundleDigest:realBundle},{phase:'STOP_NO_RETRY',stage:'QUOTA',code:'T01_GUARD_DIAG_INVOCATION_NOT_PROVEN',retryAllowed:false}].map(x=>iso+' T01_GUARD_DIAG '+JSON.stringify(x)).join('\n');
r.verifyGuardStop(guardStop);
a.throws(()=>r.verifyGuardStop(guardStop+'\n'+iso+' T01_GUARD_DIAG '+JSON.stringify({phase:'VERSION_UPLOAD'})),/GUARD_STOP_LOG/);
const gb='https://api.github.com/repos/'+p.REPO+'/',cb='https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT,wu='/workers/workers/'+i.W,du='/d1/database/'+i.DB;
const run=(id,head_sha,path,workflow_id)=>({id,head_sha,path,workflow_id,repository:{id:p.REPO_ID},head_repository:{id:p.REPO_ID},head_branch:'main',event:'issue_comment',run_attempt:1,actor:{id:p.OWNER},triggering_actor:{id:p.OWNER}});
const cur={...run(runId,main,r.WORKFLOW,wid),status:'in_progress',conclusion:null,display_title:r.title(permit)};
const before={...run(i.RUN,i.MAIN,prev.WORKFLOW,474626627),status:'completed',conclusion:'failure',display_title:prev.title(i.PERMIT)};
const jobs={total_count:2,jobs:[{name:'offline',id:163426070016,run_id:i.RUN,status:'completed',conclusion:'success'},{name:'execute',id:i.JOB,run_id:i.RUN,status:'completed',conclusion:'failure'}]};
const guardRun={...run(r.GUARD_RUN,'732b4b8a116d7ce7b33a9d6d0be12db4f567fe55',guardPrev.WORKFLOW,474649314),status:'completed',conclusion:'failure',display_title:guardPrev.title(8228692483)};
const guardJobs={total_count:2,jobs:[{name:'offline',id:163436487392,run_id:r.GUARD_RUN,status:'completed',conclusion:'success'},{name:'execute',id:r.GUARD_JOB,run_id:r.GUARD_RUN,status:'completed',conclusion:'failure'}]};
const gate={guardRun,guardJobs,main:{object:{sha:main}},current:cur,workflow:{path:r.WORKFLOW,state:'active',id:wid},runs:{total_count:1,workflow_runs:[cur]},comment:{...event.comment,issue_url:gb+'issues/'+p.ISSUE},inspection:before,jobs};
r.verifyGate(c,gate,now);a.throws(()=>r.verifyGate(c,{...gate,runs:{total_count:2,workflow_runs:[cur,{...cur,id:runId+1}]}},now),/SINGLE_USE/);a.throws(()=>r.verifyGate(c,{...gate,inspection:{...before,conclusion:'success'}},now),/RUN_PROOF/);
const source='// fictional identical-bundle mock',bundle=crypto.createHash('sha256').update(source).digest('hex'),artifact={revision:p.CANDIDATE,source,bundleDigest:bundle,fixture:p.compileFixture(cfg)};
const version='11111111-1111-4111-8111-111111111111',deployment='22222222-2222-4222-8222-222222222222';
const response=x=>new Response(JSON.stringify(x)),reply=(result,info)=>response({success:true,result,...(info?{result_info:info}:{})}),list=arr=>reply(arr,{page:1,per_page:100,count:arr.length,total_count:arr.length});
const history={deployments:[{id:deployment,versions:[{version_id:version,percentage:100}]},...i.history.map(h=>({id:h.deployment,versions:[{version_id:h.version,percentage:100}]}))]};
a.equal(p.verifyFixedDeploymentHistory(history,[{version,deployment},...i.history]),deployment);for(const x of [{deployments:[history.deployments[0]]},{deployments:history.deployments.slice().reverse()},{deployments:[...history.deployments,history.deployments[1]]}])a.throws(()=>p.verifyFixedDeploymentHistory(x,[{version,deployment},...i.history]),/T01_PROVIDER_/);
const mockWorker={...p.workerBody,id:i.W,deployed_on:iso,references:Object.fromEntries(['dispatch_namespace_outbounds','domains','durable_objects','queues','workers'].map(x=>[x,[]]))};
(async()=>{
 // Test-only substituted immutable hash/old metadata validator. Actual
 // workflow never changes these exports or accepts a different hash.
 await a.rejects(()=>r.execute({c,artifact,root,runner}),/BUNDLE/);
 i.BUNDLE=bundle;initial.BUNDLE=bundle;i.version=(v,at)=>v.id===i.V&&at===now;
 try{
  for(const scenario of ['pass','dirty','moved','lost','bad-proof','invoked']){
   const db=new DatabaseSync(':memory:');db.exec('PRAGMA foreign_keys=ON');for(const q of artifact.fixture.batch)db.prepare(q.sql).all(...q.params);
   let writes=0,uploads=0,body,runnerCalls=0,probeCalls=0,probeTrace,opened=0,disposed=0,appCalls=0,virtualNow=now,canaryRead=0;
   const fetcher=async(u,opt)=>{
    if(u.startsWith(gb)){const x=u.slice(gb.length);if(x==='git/ref/heads/main')return response(gate.main);if(x==='actions/runs/'+runId)return response(cur);if(x==='actions/workflows/t01-provider-version-skew.yml')return response(gate.workflow);if(x.startsWith('actions/workflows/t01-provider-version-skew.yml/runs?'))return response(gate.runs);if(x==='issues/comments/'+permit)return response(gate.comment);if(x==='actions/runs/'+i.RUN)return response(before);if(x==='actions/runs/'+i.RUN+'/jobs?filter=latest&per_page=100')return response(jobs);if(x==='actions/runs/'+r.GUARD_RUN)return response(guardRun);if(x==='actions/runs/'+r.GUARD_RUN+'/jobs?filter=latest&per_page=100')return response(guardJobs);throw Error('unexpected GH '+x);}
    if(u===cb+'/observability/usage/limit')return reply({plan:'free',status:'normal',sample_rate:1,limit:{unit:'bytes',daily:500000000}});
    if(u.startsWith(cb+'/workers/observability/usage?'))return reply({events:0,breakdown:[]});
    if(u.startsWith('https://api.cloudflare.com/client/v4/zones?'))return response({success:true,result:[],result_info:{page:1,per_page:50,count:0,total_count:0}});
    if(u===cb+'/workers/observability/telemetry/query'){
     const query=JSON.parse(opt.body),old=JSON.stringify(query)===JSON.stringify(i.window);
     const event=(v,url,trace,status,method)=>({dataset:'cloudflare-workers',$metadata:{service:p.NAME,type:'cf-worker-event',requestId:'id'},$workers:{scriptName:p.NAME,scriptVersion:{id:v},eventType:'fetch',outcome:'ok',event:{request:{url,method,headers:{origin:p.ORIGIN,authorization:'REDACTED','content-type':'application/json','x-zs-request':'1','sec-fetch-site':'same-origin','x-zs-t01-trace':trace}},response:{status}}}});
     const evs=old?(scenario==='invoked'?[]:[event(i.history[1].version,p.ORIGIN+'/d1-app/v1/auth/liff/challenge','a'.repeat(16),403,'POST')]):probeCalls>canaryRead?(canaryRead++,[event(probeCalls===1?i.V:version,p.ORIGIN+guard.ROUTE,probeTrace,403,'GET')]):[];
     return reply({run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},events:{count:evs.length,events:evs}});
    }
    if(u===cb+'/workers/workers?page=1&per_page=100')return list([{id:i.W,name:p.NAME}]);
    if(u===cb+'/d1/database?page=1&per_page=100')return list([{uuid:i.DB,name:p.DBNAME}]);
    if(u===cb+wu)return reply(mockWorker);
    if(u===cb+du)return reply({uuid:i.DB,name:p.DBNAME});
    if(u===cb+wu+'/versions/'+i.V+'?include=modules')return reply({id:i.V});
    if(u===cb+wu+'/versions?page=1&per_page=100')return list(i.history.map(x=>({id:x.version})));
    if(u===cb+'/workers/scripts/'+p.NAME+'/deployments')return reply({deployments:body?history.deployments:i.history.map((h,n)=>({id:h.deployment,versions:[{version_id:n===0&&scenario==='moved'?version:h.version,percentage:100}]}))});
    if(u===cb+'/workers/scripts/'+p.NAME+'/schedules')return reply({schedules:[]});
    if(u===cb+'/workers/domains?service='+p.NAME)return reply([]);
    if(u===cb+'/workers/scripts/'+p.NAME+'/subdomain')return reply({enabled:false,previews_enabled:false});
    if(u===cb+du+'/query'){
     const {batch}=JSON.parse(opt.body);a.ok(batch.every(q=>q.sql.startsWith('SELECT ')));const results=batch.map(q=>({success:true,meta:{rows_read:1,rows_written:0},results:db.prepare(q.sql).all(...q.params)}));
     if(scenario==='dirty'&&batch[0].sql===i.plan[0].sql)results[0].results[0].n0=1;
     return reply(results);
    }
    if(u===cb+wu+'/versions?deploy=true'){uploads++;if(scenario==='lost')return new Response('{}',{status:503});body=JSON.parse(opt.body);return reply({id:version});}
    if(u===cb+wu+'/versions/'+version+'?include=modules')return reply({...body,id:version,urls:[]});
    writes++;throw Error('unexpected provider '+u);
   };
   const mock={...runner,runIsolated:async({pins,proveTarget,readFixed,getPlatformProxy})=>{runnerCalls++;a.equal(pins.version,version);await proveTarget(pins);const dir=fs.mkdtempSync(path.join(os.tmpdir(),'t01-test-handoff-')),f=path.join(dir,'wrangler.json');fs.writeFileSync(f,JSON.stringify(cfg.privateProxyConfig()));const proxy=await getPlatformProxy({configPath:f,persist:false,remoteBindings:true});try{const s=await readFixed(runner.snapshotPlan(p.fixtureId),{account:p.ACCOUNT,databaseId:i.DB,revision:p.CANDIDATE,fixtureId:p.fixtureId});a.equal(s.tournaments.length,0);const rr=await proxy.env.T01_TARGET.fetch(p.ORIGIN+'/d1-app/v1/auth/liff/challenge',{method:'POST'});a.equal(rr.status,200);return {cases:21,maxCpuMs:1,realWorkerEvidence:true};}finally{await proxy.dispose();fs.rmSync(dir,{recursive:true,force:true});}}};
   const args={c,artifact,root,runtime:'/tmp/not-used',fetcher,clock:()=>virtualNow,wait:async ms=>{virtualNow+=ms;},proveCurrent:async()=>true,quota:async()=>({withinReserve:true,day:'2026-12-30',rowsRead:10,rowsWritten:1}),workerQuota:async()=>({state:'MEASURED_ESTIMATE',requests:20}),proxyFactory:async opts=>{const n=++opened;a.equal(opts.versionPin,version);return {env:{T01_TARGET:{fetch:async(u,o)=>{if(u===p.ORIGIN+guard.ROUTE){probeCalls++;probeTrace=o.headers['x-zs-t01-trace'];return new Response(null,{status:403});}a.equal(n,2);appCalls++;return new Response('{}',{status:200});}}},dispose:async()=>{disposed++;}};},runner:mock,loadLog:async(c,f,id)=>id===r.GUARD_JOB?guardStop.replace(realBundle,bundle):scenario==='bad-proof'?log(proof(realBundle).slice(1)):log(proof(realBundle))};
   try{if(scenario==='pass'){const result=await r.execute(args);a.equal(result.cases,21);a.equal(uploads,1);a.equal(runnerCalls,1);a.equal(probeCalls,2);a.equal(opened,2);a.equal(disposed,2);a.equal(appCalls,1);}else{await a.rejects(()=>r.execute(args),/T01_(?:PROVIDER|RESUME|POST403|GUARD_DIAG|SKEW)_/);a.equal(uploads,scenario==='lost'?1:0);a.equal(runnerCalls,0);}a.equal(writes,0);}finally{db.close();}
  }
 }finally{i.BUNDLE=realBundle;initial.BUNDLE=realBundle;i.version=realVersion;}
 console.log('T01 version skew: exact stale rejection, pre-mutation guard stop, 2 distinct probes, retained proxy and only 1 app call PASS');
})().catch(e=>{console.error(e);process.exitCode=1});