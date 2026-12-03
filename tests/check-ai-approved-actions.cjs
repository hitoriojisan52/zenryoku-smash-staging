'use strict';
const assert=require('node:assert/strict');
const {validateEvent,createMainProof,verifyRequests,verifyRuns,authorize,command,title}=require('../scripts/ai-approved-actions.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,owner='hitoriojisan52',ownerId=357278270,revision='a'.repeat(40),id=12345,runId=23456,created='2026-12-03T00:00:00Z',workflow='.github/workflows/ai-approved-actions.yml';
const user={id:ownerId,login:owner},repository={id:repoId,full_name:repo},comment={id,user,author_association:'OWNER',body:command(revision),created_at:created,updated_at:created,issue_url:'https://api.github.com/repos/'+repo+'/issues/789'};
const env={GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repoId),GITHUB_ACTOR:owner,GITHUB_ACTOR_ID:String(ownerId),GITHUB_EVENT_NAME:'issue_comment',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'offline',GITHUB_SHA:revision,GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:revision,GITHUB_RUN_ID:String(runId),GITHUB_TOKEN:'t'.repeat(48)};
const event={action:'created',repository,sender:user,issue:{number:789,state:'open'},comment};
const r={id:runId,display_title:title(id),head_sha:revision,event:'issue_comment',head_branch:'main',run_attempt:1,status:'in_progress',conclusion:null,actor:user,repository,head_repository:repository,path:workflow};
const runs={total_count:1,workflow_runs:[r]};
(async()=>{
 let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},throws=(f,re)=>{assert.throws(f,re);n++},reject=async(f,re)=>{await assert.rejects(f,re);n++};
 const req=validateEvent(env,event);eq(req,{revision,requestId:id,runId,created});
 for(const e of [{GITHUB_ACTOR:'stranger'},{GITHUB_ACTOR_ID:'1'},{GITHUB_REPOSITORY_ID:'1'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_REF:'refs/heads/other'},{GITHUB_WORKFLOW_SHA:'b'.repeat(40)},{GITHUB_JOB:'other'},{RUNNER_ENVIRONMENT:'self-hosted'},{GITHUB_RUN_ID:'0'}])throws(()=>validateEvent({...env,...e},event),/EXECUTION/);
 for(const e of [{action:'edited'},{sender:{id:1,login:owner}},{issue:{number:790,state:'open'}},{issue:{number:789,state:'closed'}},{issue:{number:789,state:'open',pull_request:{}}},{repository:{id:1,full_name:repo}},{comment:{...comment,body:command('b'.repeat(40))}},{comment:{...comment,body:command(revision)+'; ls'}},{comment:{...comment,body:command(revision).toLowerCase()}},{comment:{...comment,author_association:'CONTRIBUTOR'}},{comment:{...comment,user:{id:1,login:owner}}},{comment:{...comment,updated_at:'2026-12-03T00:01:00Z'}}])throws(()=>validateEvent(env,{...event,...e}),/EVENT/);
 const git=(cmd,args)=>{assert.equal(cmd,'git');return args[0]==='remote'?'https://github.com/'+repo+'.git':args[0]==='rev-parse'?revision:revision+'\trefs/heads/main'};
 eq(createMainProof(git)(revision),true);eq(createMainProof(()=> 'wrong')(revision),false);
 eq(verifyRequests([comment],req),true);
 throws(()=>verifyRequests([{...comment,id:id-1},comment],req),/REQUEST_REPEAT/);
 throws(()=>verifyRequests([{...comment,body:'changed'}],req),/REQUEST_CHANGED/);
 throws(()=>verifyRequests([],req),/REQUEST_CHANGED/);
 throws(()=>verifyRequests([comment,comment],req),/REQUEST_INVENTORY/);
 eq(verifyRuns(runs,req),true);
 for(const bad of [{head_sha:'b'.repeat(40)},{run_attempt:2},{display_title:'different'},{status:'completed'},{actor:{id:1}},{path:'.github/workflows/retired.yml'},{head_repository:{id:1}}])throws(()=>verifyRuns({total_count:1,workflow_runs:[{...r,...bad}]},req),/RUN_PROOF/);
 throws(()=>verifyRuns({total_count:2,workflow_runs:[r]},req),/RUN_INVENTORY/);
 throws(()=>verifyRuns({total_count:2,workflow_runs:[{...r,id:runId-1},r]},req),/RUN_REPEAT/);
 throws(()=>verifyRuns({total_count:2,workflow_runs:[{...r,id:runId-1,display_title:title(id-1)},r]},req),/RUN_REPEAT/);
 eq(verifyRuns({total_count:2,workflow_runs:[{...r,id:runId-1,display_title:'ZS ignored event'},r]},req),true);
 const fixture=(opts={})=>{
  const calls=[];let proofs=0;
  return {calls,args:{env,event,proveMain:async()=>{proofs++;return !opts.stale||proofs===1},fetcher:async(url,o)=>{
   assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert.equal(o.headers.authorization,'Bearer '+env.GITHUB_TOKEN);calls.push(url);
   const path=url.slice(('https://api.github.com/repos/'+repo).length);
   if(!path.startsWith('/issues/789/comments?')&&!path.startsWith('/actions/workflows/ai-approved-actions.yml/runs?'))throw Error('unexpected path');
   if(opts.lost)throw Error('upstream secret');
   return {ok:!opts.denied,redirected:false,headers:{get:()=>opts.paginated?'next':null},json:async()=>path.startsWith('/issues')?opts.comments??[comment]:opts.runs??runs};
  }}};
 };
 let f=fixture();eq(await authorize(f.args),req);eq(f.calls.length,2);
 for(const opt of [{lost:true},{denied:true},{paginated:true}]){f=fixture(opt);await reject(()=>authorize(f.args),/READ_UNAVAILABLE/);eq(f.calls.length,1)}
 f=fixture({stale:true});await reject(()=>authorize(f.args),/MAIN_CHANGED/);eq(f.calls.length,2);
 f=fixture({comments:[{...comment,id:id-1},comment]});await reject(()=>authorize(f.args),/REQUEST_REPEAT/);eq(f.calls.length,1);
 f=fixture({runs:{total_count:2,workflow_runs:[{...r,id:runId-1},r]}});await reject(()=>authorize(f.args),/RUN_REPEAT/);
 f=fixture();await reject(()=>authorize({...f.args,event:{...event,action:'deleted'}}),/EVENT/);eq(f.calls.length,0);
 console.log('AI approved Actions gateway: '+n+' checks PASS (mock GitHub; no external mutations)');
})().catch(e=>{console.error(e);process.exitCode=1});
