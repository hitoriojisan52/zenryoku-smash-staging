'use strict';
const assert=require('node:assert/strict');
const {validateEvent,verifyRequests,verifyRuns,observe,command,title,commentsPath,runsPath,classifyQueue}=require('../scripts/shared-quota-request.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,workflow='.github/workflows/ai-approved-actions.yml',head='a'.repeat(40),at=Date.parse('2026-12-03T05:23:00Z'),created=new Date(at).toISOString(),now=at+1000;
const user={id:ownerId,login:owner},repository={id:repoId,full_name:repo};
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_ACTOR:owner,GITHUB_ACTOR_ID:String(ownerId),GITHUB_EVENT_NAME:'issue_comment',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'quota',GITHUB_SHA:head,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:head,GITHUB_RUN_ID:'456',GITHUB_TOKEN:'t'.repeat(48),ZS_APP_STAGE_ACCOUNT_ID:'b'.repeat(32),ZS_APP_STAGE_ANALYTICS_TOKEN:'s'.repeat(48)};
const comment={id:123,user,author_association:'OWNER',body:command(head,at),created_at:created,updated_at:created,issue_url:'https://api.github.com/repos/'+repo+'/issues/745'};
const event={action:'created',repository,sender:user,issue:{number:745,state:'open'},comment};
const run={id:456,display_title:title(comment.id,comment.body),head_sha:head,event:'issue_comment',head_branch:'main',run_attempt:1,status:'in_progress',conclusion:null,actor:user,repository,head_repository:repository,path:workflow,created_at:created};
const req=validateEvent(env,event,now);
const queue={group_name:'app-native-business-stage',group_url:'https://api.github.com/repos/'+repo+'/actions/concurrency_groups/app-native-business-stage',total_count:2,group_members:[{run_id:456,job_id:789,job_name:'quota',status:'in_progress'},{run_id:457,status:'pending'}]};
let n=0;
function ck(v){assert.ok(v);n++}
function bad(fn,code){assert.throws(fn,new RegExp(code));n++}
async function reject(p,code){await assert.rejects(p,new RegExp(code));n++}
function mock(opts={}){
 let githubCalls=0,analyticsCalls=0,proofCalls=0,queues=[];
 const clock=()=>opts.now??now;
 const args={env:{...env,...opts.env},event:opts.event??event,clock,emitQueue:q=>queues.push(q),proveMain:async()=>{proofCalls++;return opts.main!==false},fetcher:async(url,o)=>{
  githubCalls++;assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const path=url.slice(('https://api.github.com/repos/'+repo).length);
  if(opts.readFailure?.path===path)return opts.readFailure.response();
  if(opts.runPages){const p=opts.runPages.find(x=>x.path===path);if(p)return Response.json(p.data,p.link?{headers:{link:p.link}}:undefined);}
  if(path===commentsPath(req))return Response.json(opts.comments??[comment],opts.link?{headers:{link:'next'}}:undefined);
  if(path===runsPath(req))return Response.json(opts.runs??{total_count:1,workflow_runs:[run]});
  if(path==='/actions/concurrency_groups/app-native-business-stage'){assert.equal(o.headers['x-github-api-version'],'2026-03-10');return opts.queueUnavailable?new Response('',{status:403}):Response.json(opts.queue??queue);}
  throw Error('wrong endpoint');
 },analyticsFetcher:async(url,o)=>{
  analyticsCalls++;assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');
  if(opts.worker){const b=JSON.parse(o.body);assert.equal(b.variables.start,'2026-12-03T00:00:00.000Z');assert.equal(b.variables.end,new Date(now).toISOString());assert.ok(!b.query.includes('scriptName'));return Response.json({data:{viewer:{accounts:[{workersInvocationsAdaptive:opts.noData?[]:[{sum:{requests:7654}}]}]}}});}
  assert.equal(JSON.parse(o.body).variables.day,'2026-12-03');
  return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:opts.noData?[]:[{dimensions:{date:'2026-12-03'},sum:{rowsRead:1525970,rowsWritten:577}}]}]}}});
 }};
 return {args,queues,counts:()=>[githubCalls,analyticsCalls,proofCalls]};
}
(async()=>{
 ck(req.slot==='2026-12-03T05:00Z');
 ck(classifyQueue(queue,req,now).pendingCount===1);
 ck(classifyQueue(queue,req,now).forecast==='UNKNOWN');
 for(const b of [{...queue,total_count:3},{...queue,group_name:'wrong'},{...queue,group_members:[{run_id:1,status:'in_progress'},queue.group_members[1]]},{...queue,group_members:[queue.group_members[0],{run_id:457,status:'in_progress'}]}])ck(classifyQueue(b,req,now).state==='UNKNOWN_INVENTORY');
 for(const change of [{GITHUB_JOB:'offline'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/dev'},{GITHUB_WORKFLOW_SHA:'c'.repeat(40)},{GITHUB_REPOSITORY_ID:'1'},{GITHUB_ACTOR_ID:'2'},{GITHUB_EVENT_NAME:'push'}])bad(()=>validateEvent({...env,...change},event,now),'EXECUTION');
 for(const change of [{action:'edited'},{sender:{id:2}},{issue:{number:789,state:'open'}},{issue:{number:745,state:'closed'}},{comment:{...comment,body:comment.body+' x'}},{comment:{...comment,updated_at:new Date(now).toISOString()}}])bad(()=>validateEvent(env,{...event,...change},now),'EVENT');
 bad(()=>validateEvent(env,event,at+600001),'EVENT');bad(()=>validateEvent(env,event,at-1),'EVENT');
 ck(verifyRequests([comment],req));bad(()=>verifyRequests([],req),'REQUEST_CHANGED');bad(()=>verifyRequests([comment,comment],req),'REQUEST_INVENTORY');
 bad(()=>verifyRequests([{...comment,id:122},comment],req),'REQUEST_REPEAT');
 bad(()=>verifyRequests([{...comment,id:122,body:command('c'.repeat(40),at-1000),created_at:new Date(at-1000).toISOString()},comment],req),'REQUEST_REPEAT');
 ck(verifyRuns({total_count:1,workflow_runs:[run]},req));bad(()=>verifyRuns({total_count:2,workflow_runs:[run]},req),'RUN_INVENTORY');
 for(const change of [{run_attempt:2},{status:'completed'},{head_sha:'c'.repeat(40)},{display_title:'not current'},{head_repository:{id:2}},{path:'other.yml'}])bad(()=>verifyRuns({total_count:1,workflow_runs:[{...run,...change}]},req),'RUN_PROOF');
 bad(()=>verifyRuns({total_count:2,workflow_runs:[{...run,id:455,display_title:title(122,comment.body),status:'completed'},run]},req),'RUN_REPEAT');
 let f=mock(),q=await observe(f.args);ck(q.state==='MEASURED'&&q.rowsRead===1525970&&q.rowsWritten===577&&q.remoteAuthorized===false);assert.deepEqual(f.counts(),[3,1,3]);n++;
 ck(f.queues[0]?.pendingCount===1&&f.queues[0]?.forecast==='UNKNOWN');
 f=mock({queueUnavailable:true});q=await observe(f.args);ck(q.state==='MEASURED'&&f.queues[0]?.state==='UNAVAILABLE'&&f.queues[0]?.forecast==='UNKNOWN');
 ck(!JSON.stringify(q).includes(env.ZS_APP_STAGE_ACCOUNT_ID)&&!JSON.stringify(q).includes(env.ZS_APP_STAGE_ANALYTICS_TOKEN)&&!JSON.stringify(q).includes(env.GITHUB_TOKEN));
 f=mock({noData:true});q=await observe(f.args);ck(q.state==='NO_DATA'&&!('rowsRead'in q)&&q.remoteAuthorized===false);assert.deepEqual(f.counts(),[3,1,3]);n++;
 for(const opt of [{main:false},{link:true},{comments:[]},{runs:{total_count:0,workflow_runs:[]}},{env:{ZS_APP_STAGE_ANALYTICS_TOKEN:''}}]){f=mock(opt);await reject(observe(f.args),'ZS_STAGE_QUOTA_REQUEST_');ck(f.counts()[1]===0);}
 // Real pagination shape: preserve the current request and all earlier quota runs.
 const filler=Array.from({length:99},(_,i)=>({id:1000+i,display_title:'ZS ignored event'}));
 const nextLink='<https://api.github.com/repositories/'+repoId+'/actions/workflows/438972933/runs?page=2>; rel="next"';
 const prevLink='<https://api.github.com/repositories/'+repoId+'/actions/workflows/438972933/runs?page=1>; rel="prev"';
 const oldRun={id:111,display_title:'ZS ignored event'};
 const page1={path:runsPath(req),data:{total_count:101,workflow_runs:[run,...filler]},link:nextLink};
 const page2={path:runsPath(req,2),data:{total_count:101,workflow_runs:[oldRun]},link:prevLink};
 f=mock({runPages:[page1,page2]});q=await observe(f.args);ck(q.state==='MEASURED'&&q.remoteAuthorized===false);assert.deepEqual(f.counts(),[4,1,3]);n++;
 // Current request may also be on the second page.
 f=mock({runPages:[{...page1,data:{total_count:101,workflow_runs:[oldRun,...filler]}},{...page2,data:{total_count:101,workflow_runs:[run]}}]});
 q=await observe(f.args);ck(q.state==='MEASURED');
 for(const [a,b,reason] of [
  [page1,{...page2,data:{total_count:102,workflow_runs:[oldRun]}},'RUN_INVENTORY'],
  [page1,{...page2,data:{total_count:101,workflow_runs:[run]}},'RUN_INVENTORY'],
  [page1,{...page2,data:{total_count:101,workflow_runs:[]}},'RUN_INVENTORY'],
  [{...page1,link:null},page2,'PAGINATION'],
  [page1,{...page2,link:nextLink},'PAGINATION'],
  [{...page1,link:'<https://evil.invalid/next>; rel="next"'},page2,'PAGINATION'],
  [{...page1,data:{...page1.data,total_count:301}},page2,'RUN_INVENTORY'],
  [page1,{...page2,data:{total_count:101,workflow_runs:[{...run,id:111,status:'completed',display_title:title(111,comment.body)}]}},'RUN_REPEAT']
 ]){
  f=mock({runPages:[a,b]});await reject(observe(f.args),reason);ck(f.counts()[1]===0);
 }
 // A 200+ inventory uses a third fixed page, never an arbitrary link.
 const middle=Array.from({length:100},(_,i)=>({id:2000+i,display_title:'ignored event'}));
 const next3='<https://api.github.com/repositories/'+repoId+'/actions/workflows/438972933/runs?page=3>; rel="next"';
 const final3={path:runsPath(req,3),data:{total_count:201,workflow_runs:[oldRun]},link:prevLink};
 f=mock({runPages:[{...page1,data:{...page1.data,total_count:201}},{...page2,link:prevLink+', '+next3,data:{total_count:201,workflow_runs:middle}},final3]});
 q=await observe(f.args);ck(q.state==='MEASURED');assert.deepEqual(f.counts(),[5,1,3]);n++;
 f=mock({runPages:[page1,page2],readFailure:{path:runsPath(req,2),response:()=>new Response('',{status:503})}});
 await reject(observe(f.args),'READ_UNAVAILABLE_RUNS_SERVER_ERROR');ck(f.counts()[1]===0);
 // Exactly one fresh observation may follow the known pre-Analytics failure.
 const retryAt=Date.parse('2026-12-03T09:12:00Z'),retryHead='d'.repeat(40),retryId=7373070971,retryRunId=47071978894;
 const failedHead='01079caee764b9283c03bdd2fefa765b287e5365',failedAt='2026-12-03T09:01:40Z';
 const failedComment={...comment,id:7373070970,body:command(failedHead,Date.parse(failedAt)),created_at:failedAt,updated_at:failedAt};
 const failedRun={...run,id:47071978893,head_sha:failedHead,display_title:title(failedComment.id,failedComment.body),status:'completed',conclusion:'failure',created_at:'2026-12-03T09:01:43Z'};
 const newComment={...comment,id:retryId,body:command(retryHead,retryAt),created_at:new Date(retryAt).toISOString(),updated_at:new Date(retryAt).toISOString()};
 const newRun={...run,id:retryRunId,head_sha:retryHead,display_title:title(retryId,newComment.body),created_at:newComment.created_at};
 const retryReq=validateEvent({...env,GITHUB_SHA:retryHead,GITHUB_WORKFLOW_SHA:retryHead,GITHUB_RUN_ID:String(retryRunId)},{...event,comment:newComment},retryAt+1000);
 ck(verifyRequests([failedComment,newComment],retryReq));ck(verifyRuns({total_count:2,workflow_runs:[newRun,failedRun]},retryReq));
 for(const changed of [{...failedComment,updated_at:newComment.created_at},{...failedComment,id:7373070969},{...failedComment,body:command(head,Date.parse(failedAt))}])bad(()=>verifyRequests([changed,newComment],retryReq),'REQUEST_INVENTORY');
 bad(()=>verifyRequests([newComment],retryReq),'REQUEST_INVENTORY');
 for(const changed of [{...failedRun,conclusion:'success'},{...failedRun,status:'in_progress'},{...failedRun,head_sha:head},{...failedRun,run_attempt:2}])bad(()=>verifyRuns({total_count:2,workflow_runs:[newRun,changed]},retryReq),'RUN_INVENTORY');
 bad(()=>verifyRuns({total_count:1,workflow_runs:[newRun]},retryReq),'RUN_INVENTORY');
 const anotherComment={...failedComment,id:7373070969,body:command(head,Date.parse(failedAt))};
 bad(()=>verifyRequests([anotherComment,failedComment,newComment],retryReq),'REQUEST_REPEAT');
 const anotherRun={...failedRun,id:47071978892,display_title:title(anotherComment.id,anotherComment.body)};
 bad(()=>verifyRuns({total_count:3,workflow_runs:[newRun,failedRun,anotherRun]},retryReq),'RUN_REPEAT');
 bad(()=>verifyRequests([failedComment,newComment],{...retryReq,kind:'worker'}),'REQUEST_REPEAT');
 bad(()=>verifyRequests([failedComment,newComment],{...retryReq,revision:failedHead}),'REQUEST_REPEAT');
 bad(()=>verifyRequests([failedComment,newComment],{...retryReq,at:Date.parse('2026-12-03T09:01:54Z')}),'REQUEST_REPEAT');
 // Classification must never admit Analytics, retry a request, or expose response bodies.
 for(const [path,scope] of [[commentsPath(req),'COMMENTS'],[runsPath(req),'RUNS']]){
  const cases=[
   ['RATE_LIMIT',()=>new Response('sensitive test body',{status:429})],
   ['RATE_LIMIT',()=>new Response('',{status:403,headers:{'x-ratelimit-remaining':'0'}})],
   ['RATE_LIMIT',()=>new Response('',{status:403,headers:{'retry-after':'30'}})],
   ['UNAUTHORIZED',()=>new Response('',{status:401})],
   ['FORBIDDEN',()=>new Response('',{status:403})],
   ['NOT_FOUND',()=>new Response('',{status:404})],
   ['SERVER_ERROR',()=>new Response('',{status:503})],
   ['HTTP_ERROR',()=>new Response('',{status:422})],
   ['REDIRECT',()=>new Response('',{status:302,headers:{location:'https://example.invalid'}})],
   ['PAGINATION',()=>Response.json([],{headers:{link:'<https://example.invalid>; rel="next"'}})],
   ['INVALID_JSON',()=>new Response('sensitive invalid JSON')],
   ['INVALID_RESPONSE',()=>null],
   ['TIMEOUT',()=>{throw new DOMException('sensitive timeout','TimeoutError')}],
   ['TRANSPORT',()=>{throw new Error('sensitive transport detail')}]
  ];
  for(const [reason,response] of cases){
   f=mock({readFailure:{path,response}});
   await assert.rejects(observe(f.args),e=>e.message==='ZS_STAGE_QUOTA_REQUEST_READ_UNAVAILABLE_'+scope+'_'+reason);n++;
   assert.deepEqual(f.counts(),[scope==='COMMENTS'?1:2,0,1]);n++;
  }
 }
 const workerComment={...comment,body:command(head,at,'worker')},workerEvent={...event,comment:workerComment},workerRun={...run,display_title:title(comment.id,workerComment.body)};
 ck(validateEvent(env,workerEvent,now).kind==='worker');
 bad(()=>validateEvent(env,{...event,comment:{...workerComment,body:workerComment.body+' arbitrary'}},now),'EVENT');
 const workerReq=validateEvent(env,workerEvent,now);
 bad(()=>verifyRequests([{...comment,id:122},workerComment],workerReq),'REQUEST_REPEAT');
 bad(()=>verifyRuns({total_count:2,workflow_runs:[{...run,id:455,status:'completed'},workerRun]},workerReq),'RUN_REPEAT');
 f=mock({worker:true,event:workerEvent,comments:[workerComment],runs:{total_count:1,workflow_runs:[workerRun]}});
 q=await observe(f.args);ck(q.state==='MEASURED_ESTIMATE'&&q.requests===7654&&q.billingExact===false&&q.remoteAuthorized===false&&!('rowsRead'in q));assert.deepEqual(f.counts(),[3,1,3]);n++;
 f=mock({worker:true,noData:true,event:workerEvent,comments:[workerComment],runs:{total_count:1,workflow_runs:[workerRun]}});
 q=await observe(f.args);ck(q.state==='NO_DATA'&&!('requests'in q)&&q.billingExact===false);assert.deepEqual(f.counts(),[3,1,3]);n++;
 console.log('PASS shared quota fixed read-only request: '+n+' cases');
})().catch(e=>{console.error(e);process.exitCode=1});
