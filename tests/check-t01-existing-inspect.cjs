'use strict';
const a=require('node:assert/strict'),r=require('../scripts/t01-existing-inspect.cjs'),p=require('../scripts/t01-provider-execution.cjs');
const row={marker_match:1,...Object.fromEntries(Array.from({length:19},(_,i)=>['n'+i,0]))};
const ack=x=>[{success:true,meta:{rows_read:20,rows_written:0},results:[x]}];
a.equal(r.aggregateResult(ack(row)),20);
for(const x of [{...row,n0:1},{...row,marker_match:0},{...row,n18:1},{marker_match:1},{...row,extra:0}])a.throws(()=>r.aggregateResult(ack(x)),/NOT_PRISTINE/);
a.throws(()=>r.aggregateResult([{...ack(row)[0],meta:{rows_written:1,rows_read:20}}]),/SQL_ACK/);
const m=[
 {phase:'CREATE_WORKER',attempt:1},{phase:'WORKER_ACK',workerId:r.W},{phase:'CREATE_D1',attempt:1},{phase:'D1_ACK',databaseId:r.DB},{phase:'ROLLBACK_PROBE',attempt:1},{phase:'INITIALIZE',attempt:1,statements:230,batchDigest:'a735f3f32492523cdd628c25b1071ac2ff0a061d449bf481bc706778c02a3333'},{phase:'INIT_VERIFIED',databaseId:r.DB,rowsWritten:479},{phase:'VERSION_UPLOAD',attempt:1,bundleDigest:r.BUNDLE,workerId:r.W,databaseId:r.DB},{phase:'VERSION_ACK',version:r.V},{phase:'READY_PRIVATE',workerId:r.W,databaseId:r.DB,version:r.V,deployment:r.DEP},{phase:'SINGLE_RUN',attempt:1,fixtureId:p.fixtureId},{phase:'STOP_NO_RETRY',stage:'QUOTA',code:'T01_CONTINUATION_STOP_NO_RETRY',retryAllowed:false}
];
const log=x=>x.map(y=>'2026-12-30T16:20:40.5181711Z T01_CONTINUATION '+JSON.stringify(y)).join('\n');
r.oldProof(log(m));
for(const x of [m.slice(1),[...m,{phase:'PASS'}],[...m.slice(0,-1),{...m.at(-1),retryAllowed:true}],[...m.slice(0,-1),{phase:'TRACE'},m.at(-1)]])a.throws(()=>r.oldProof(log(x)),/OLD_LOG/);
a.equal(r.plan.length,1);a.match(r.plan[0].sql,/^SELECT /);a.deepEqual(r.plan[0].params,[p.fixtureId,p.CANDIDATE]);
const now=Date.parse('2026-12-30T16:40:00Z'),main='a'.repeat(40),token='f'.repeat(32);
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:p.REPO,GITHUB_REPOSITORY_ID:String(p.REPO_ID),GITHUB_ACTOR_ID:String(p.OWNER),GITHUB_EVENT_NAME:'issue_comment',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'execute',GITHUB_REF:'refs/heads/main',GITHUB_WORKFLOW_REF:p.REPO+'/'+r.WORKFLOW+'@refs/heads/main',GITHUB_WORKFLOW_SHA:main,GITHUB_SHA:main,GITHUB_RUN_ID:String(r.OLD+1),ZS_ISOLATED_ACCOUNT_ID:p.ACCOUNT,GH_TOKEN:token,ZS_ISOLATED_PROVISION_TOKEN:token,ZS_ISOLATED_ANALYTICS_TOKEN:'b'.repeat(32)};
const event={action:'created',repository:{id:p.REPO_ID,full_name:p.REPO},sender:{id:p.OWNER},issue:{number:p.ISSUE,state:'open'},comment:{id:8227999999,user:{id:p.OWNER},author_association:'OWNER',body:r.command(main),created_at:new Date(now).toISOString(),updated_at:new Date(now).toISOString()}};
a.equal(r.auth(env,event,now).main,main);
for(const e of [{...event,sender:{id:1}},{...event,comment:{...event.comment,body:'wrong'}},{...event,issue:{...event.issue,state:'closed'}}])a.throws(()=>r.auth(env,e,now),/EVENT/);
for(const e of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,ZS_ISOLATED_ACCOUNT_ID:'wrong'},{...env,ZS_ISOLATED_ANALYTICS_TOKEN:token}])a.throws(()=>r.auth(e,event,now),/ENV/);
a.throws(()=>r.auth(env,event,now+1800001),/EVENT/);
console.log('T01 existing inspect contract tests PASS');
(async()=>{
 const c=r.auth(env,event,now),gh='https://api.github.com/repos/'+p.REPO+'/',cf='https://api.cloudflare.com/client/v4/accounts/'+p.ACCOUNT,workflowId=9999;
 c.loadOldLog=async()=>log(m);
 const run=(id,revision,path,wid)=>({id,head_sha:revision,repository:{id:p.REPO_ID},head_repository:{id:p.REPO_ID},head_branch:'main',event:'issue_comment',run_attempt:1,actor:{id:p.OWNER},triggering_actor:{id:p.OWNER},path,workflow_id:wid});
 const active={...run(c.run,main,r.WORKFLOW,workflowId),status:'in_progress',conclusion:null,display_title:r.title(c.permit)};
 const old={...run(r.OLD,'492807717c7b05f0b2fa04b215c393b153f4c5bf','.github/workflows/t01-provider-continuation.yml',474581432),status:'completed',conclusion:'failure',display_title:'T01 first-use continuation 8227106426'};
 const oldJobs={total_count:2,jobs:[{id:r.OLD_JOB,run_id:r.OLD,name:'execute',status:'completed',conclusion:'failure'},{id:33,run_id:r.OLD,name:'offline',status:'completed',conclusion:'success'}]};
 const worker={...p.workerBody,id:r.W,deployed_on:'2026-12-30T16:20:14Z',references:Object.fromEntries(['dispatch_namespace_outbounds','domains','durable_objects','queues','workers'].map(x=>[x,[]]))};
 let sql=0,tele=0,dataCalls=0,scenario='pass';
 const reply=v=>new Response(JSON.stringify(v)),ok=result=>reply({success:true,result});
 const fetcher=async(u,o)=>{
  a.equal(o.redirect,'manual');
  if(u.startsWith(gh)){a.equal(o.method,'GET');a.equal(o.headers.authorization,'Bearer '+c.gh);const x=u.slice(gh.length);
   if(x==='git/ref/heads/main')return reply({object:{sha:main}});
   if(x==='actions/runs/'+c.run)return reply(active);
   if(x==='actions/runs/'+r.OLD)return reply(old);
   if(x==='issues/comments/'+c.permit)return reply({...event.comment,issue_url:gh+'issues/'+p.ISSUE});
   if(x==='actions/workflows/t01-existing-inspect.yml/runs?event=issue_comment&per_page=100')return reply({total_count:1,workflow_runs:[active]});
   if(x==='actions/workflows/t01-existing-inspect.yml')return reply({id:workflowId,path:r.WORKFLOW,state:'active'});
   if(x==='actions/runs/'+r.OLD+'/jobs?filter=latest&per_page=100')return reply(oldJobs);
   throw Error('unexpected GH');
  }
  dataCalls++;
  if(u===cf+'/observability/usage/limit'){a.equal(o.headers.authorization,'Bearer '+c.ro);return ok({plan:scenario==='quota'?'paid':'free',status:'normal',sample_rate:1,limit:{unit:'bytes',daily:500000000}});}
  if(u.startsWith(cf+'/workers/observability/usage?'))return ok({events:0,breakdown:[]});
  if(u===cf+'/workers/workers/'+r.W)return ok(worker);
  if(u===cf+'/d1/database/'+r.DB)return ok({uuid:r.DB,name:p.DBNAME});
  if(u===cf+'/workers/workers/'+r.W+'/versions/'+r.V+'?include=modules')return ok({id:r.V});
  if(u===cf+'/workers/scripts/'+p.NAME+'/deployments')return ok({deployments:[{id:r.DEP,versions:[{version_id:r.V,percentage:100}]}]});
  if(u===cf+'/workers/scripts/'+p.NAME+'/subdomain')return ok({enabled:false,previews_enabled:false});
  if(u===cf+'/workers/scripts/'+p.NAME+'/schedules')return ok({schedules:[]});
  if(u===cf+'/workers/domains?service='+p.NAME)return ok([]);
  if(u.startsWith('https://api.cloudflare.com/client/v4/zones?'))return reply({success:true,result:[],result_info:{page:1,per_page:50,count:0,total_count:0}});
  if(u===cf+'/workers/observability/telemetry/query'){tele++;a.equal(o.method,'POST');a.equal(o.headers.authorization,'Bearer '+c.ro);a.equal(JSON.parse(o.body).dry,true);return ok({run:{accountId:p.ACCOUNT,dry:true,status:'COMPLETED'},events:{count:0,events:[]}});}
  if(u===cf+'/d1/database/'+r.DB+'/query'){sql++;a.equal(o.method,'POST');a.equal(o.headers.authorization,'Bearer '+c.cf);a.deepEqual(JSON.parse(o.body),{batch:r.plan});return ok(ack(scenario==='dirty'?{...row,n0:1}:row));}
  throw Error('unexpected provider endpoint');
 };
 const records=[],args={c,fetcher,now:()=>now,quota:async()=>({withinReserve:true,day:'2026-12-30',rowsRead:100,rowsWritten:0}),workerQuota:async()=>({state:'MEASURED_ESTIMATE',requests:100}),emit:x=>records.push(x),versionCheck:(v)=>v.id===r.V};
 await r.inspect(args);a.equal(sql,1);a.equal(tele,1);a.equal(records.at(-1).newGenerationEligible,true);
 scenario='quota';await a.rejects(()=>r.inspect(args),/LOG_QUOTA/);a.equal(sql,1);a.equal(tele,1);
 scenario='dirty';await a.rejects(()=>r.inspect(args),/NOT_PRISTINE/);a.equal(sql,2);a.equal(tele,2);
 scenario='pass';await a.rejects(()=>r.inspect({...args,versionCheck:()=>false}),/VERSION_CHECK/);a.equal(sql,2);a.equal(tele,2);
 c.loadOldLog=async()=>log(m.slice(1));const calls=dataCalls;await a.rejects(()=>r.inspect(args),/OLD_LOG/);a.equal(dataCalls,calls);
 console.log('T01 existing inspect end-to-end mocked read-only scope PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
