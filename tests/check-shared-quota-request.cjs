'use strict';
const assert=require('node:assert/strict');
const {validateEvent,verifyRequests,verifyRuns,observe,command,title,commentsPath,runsPath}=require('../scripts/shared-quota-request.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,workflow='.github/workflows/ai-approved-actions.yml',head='a'.repeat(40),at=Date.parse('2026-12-03T05:23:00Z'),created=new Date(at).toISOString(),now=at+1000;
const user={id:ownerId,login:owner},repository={id:repoId,full_name:repo};
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_ACTOR:owner,GITHUB_ACTOR_ID:String(ownerId),GITHUB_EVENT_NAME:'issue_comment',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'quota',GITHUB_SHA:head,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:head,GITHUB_RUN_ID:'456',GITHUB_TOKEN:'t'.repeat(48),ZS_APP_STAGE_ACCOUNT_ID:'b'.repeat(32),ZS_APP_STAGE_ANALYTICS_TOKEN:'s'.repeat(48)};
const comment={id:123,user,author_association:'OWNER',body:command(head,at),created_at:created,updated_at:created,issue_url:'https://api.github.com/repos/'+repo+'/issues/745'};
const event={action:'created',repository,sender:user,issue:{number:745,state:'open'},comment};
const run={id:456,display_title:title(comment.id,comment.body),head_sha:head,event:'issue_comment',head_branch:'main',run_attempt:1,status:'in_progress',conclusion:null,actor:user,repository,head_repository:repository,path:workflow,created_at:created};
const req=validateEvent(env,event,now);
let n=0;
function ck(v){assert.ok(v);n++}
function bad(fn,code){assert.throws(fn,new RegExp(code));n++}
async function reject(p,code){await assert.rejects(p,new RegExp(code));n++}
function mock(opts={}){
 let githubCalls=0,analyticsCalls=0,proofCalls=0;
 const clock=()=>opts.now??now;
 const args={env:{...env,...opts.env},event:opts.event??event,clock,proveMain:async()=>{proofCalls++;return opts.main!==false},fetcher:async(url,o)=>{
  githubCalls++;assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const path=url.slice(('https://api.github.com/repos/'+repo).length);
  if(path===commentsPath(req))return Response.json(opts.comments??[comment],opts.link?{headers:{link:'next'}}:undefined);
  if(path===runsPath(req))return Response.json(opts.runs??{total_count:1,workflow_runs:[run]});
  throw Error('wrong endpoint');
 },analyticsFetcher:async(url,o)=>{
  analyticsCalls++;assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');
  assert.equal(JSON.parse(o.body).variables.day,'2026-12-03');
  return Response.json({data:{viewer:{accounts:[{d1AnalyticsAdaptiveGroups:opts.noData?[]:[{dimensions:{date:'2026-12-03'},sum:{rowsRead:1525970,rowsWritten:577}}]}]}}});
 }};
 return {args,counts:()=>[githubCalls,analyticsCalls,proofCalls]};
}
(async()=>{
 ck(req.slot==='2026-12-03T05:00Z');
 for(const change of [{GITHUB_JOB:'offline'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_REF:'refs/heads/dev'},{GITHUB_WORKFLOW_SHA:'c'.repeat(40)},{GITHUB_REPOSITORY_ID:'1'},{GITHUB_ACTOR_ID:'2'},{GITHUB_EVENT_NAME:'push'}])bad(()=>validateEvent({...env,...change},event,now),'EXECUTION');
 for(const change of [{action:'edited'},{sender:{id:2}},{issue:{number:789,state:'open'}},{issue:{number:745,state:'closed'}},{comment:{...comment,body:comment.body+' x'}},{comment:{...comment,updated_at:new Date(now).toISOString()}}])bad(()=>validateEvent(env,{...event,...change},now),'EVENT');
 bad(()=>validateEvent(env,event,at+600001),'EVENT');bad(()=>validateEvent(env,event,at-1),'EVENT');
 ck(verifyRequests([comment],req));bad(()=>verifyRequests([],req),'REQUEST_CHANGED');bad(()=>verifyRequests([comment,comment],req),'REQUEST_INVENTORY');
 bad(()=>verifyRequests([{...comment,id:122},comment],req),'REQUEST_REPEAT');
 bad(()=>verifyRequests([{...comment,id:122,body:command('c'.repeat(40),at-1000),created_at:new Date(at-1000).toISOString()},comment],req),'REQUEST_REPEAT');
 ck(verifyRuns({total_count:1,workflow_runs:[run]},req));bad(()=>verifyRuns({total_count:2,workflow_runs:[run]},req),'RUN_INVENTORY');
 for(const change of [{run_attempt:2},{status:'completed'},{head_sha:'c'.repeat(40)},{display_title:'not current'},{head_repository:{id:2}},{path:'other.yml'}])bad(()=>verifyRuns({total_count:1,workflow_runs:[{...run,...change}]},req),'RUN_PROOF');
 bad(()=>verifyRuns({total_count:2,workflow_runs:[{...run,id:455,display_title:title(122,comment.body),status:'completed'},run]},req),'RUN_REPEAT');
 let f=mock(),q=await observe(f.args);ck(q.state==='MEASURED'&&q.rowsRead===1525970&&q.rowsWritten===577&&q.remoteAuthorized===false);assert.deepEqual(f.counts(),[2,1,2]);n++;
 ck(!JSON.stringify(q).includes(env.ZS_APP_STAGE_ACCOUNT_ID)&&!JSON.stringify(q).includes(env.ZS_APP_STAGE_ANALYTICS_TOKEN)&&!JSON.stringify(q).includes(env.GITHUB_TOKEN));
 f=mock({noData:true});q=await observe(f.args);ck(q.state==='NO_DATA'&&!('rowsRead'in q)&&q.remoteAuthorized===false);assert.deepEqual(f.counts(),[2,1,2]);n++;
 for(const opt of [{main:false},{link:true},{comments:[]},{runs:{total_count:0,workflow_runs:[]}},{env:{ZS_APP_STAGE_ANALYTICS_TOKEN:''}}]){f=mock(opt);await reject(observe(f.args),'ZS_STAGE_QUOTA_REQUEST_');ck(f.counts()[1]===0);}
 console.log('PASS shared quota fixed read-only request: '+n+' cases');
})().catch(e=>{console.error(e);process.exitCode=1});
