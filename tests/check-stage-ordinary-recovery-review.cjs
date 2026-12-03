'use strict';
const assert=require('node:assert/strict');
const {command,validateEvent,preActionStop,review,prepareDispatch,fixedDispatchSpec}=require('../scripts/stage-ordinary-recovery-review.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repository={id:1459765623,full_name:repo},owner={id:357278270,login:'hitoriojisan52'},rev='a'.repeat(40),created='2026-12-03T08:00:00Z',now=Date.parse(created)+1000;
const workflow='.github/workflows/ai-stage-recovery-review.yml',stage='.github/workflows/app-native-business-stage.yml';
const env={GITHUB_SHA:rev,GITHUB_RUN_ID:'300',GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY:repo,GITHUB_REPOSITORY_ID:String(repository.id),GITHUB_ACTOR:owner.login,GITHUB_ACTOR_ID:String(owner.id),GITHUB_EVENT_NAME:'issue_comment',GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_JOB:'review',GITHUB_WORKFLOW_REF:repo+'/'+workflow+'@refs/heads/main',GITHUB_WORKFLOW_SHA:rev,GITHUB_TOKEN:'x'.repeat(40)};
const comment={id:999,user:owner,author_association:'OWNER',body:command(rev,100,now),created_at:created,updated_at:created,issue_url:'https://api.github.com/repos/'+repo+'/issues/745'};
const event={action:'created',repository,sender:owner,issue:{number:745,state:'open'},comment};
const common={repository,head_repository:repository,head_branch:'main',head_sha:rev,run_attempt:1};
const reviewRun={...common,id:300,path:workflow,display_title:'ZS stage recovery review 999',event:'issue_comment',actor:owner,status:'in_progress',conclusion:null,created_at:created};
const src={...common,id:100,workflow_id:77,run_number:10,path:stage,event:'push',status:'completed',conclusion:'failure',created_at:'2026-12-03T07:30:00Z',head_commit:{message:'Merge PR #123: ordinary'}};
const step=(name,number,conclusion)=>({name,number,conclusion,status:'completed'});
const names=['offline-safety','quota-preflight','receipt-discovery-key','receipt-discovery','manual-new-business-stage-only'];
const jobs={total_count:5,jobs:names.map((name,i)=>({name,id:400+i,run_id:src.id,head_sha:rev,status:'completed',conclusion:i===0?'success':i===4?'failure':'skipped',...(i===4?{steps:[step('Verify current main before any remote action',4,'success'),step('Verify prior stopped ordinary deployments',5,'skipped'),step('Verify current D1 daily reserve before ordinary stage update',9,'failure'),step('Dedicated approved stage action',10,'skipped')]}:{})}))};
const inv=workflow_runs=>({total_count:workflow_runs.length,workflow_runs});
let n=0;const ck=x=>{assert.ok(x);n++};
function mock({s=src,latest=[s],prior=[s],j=jobs,comments=[comment],runs=[reviewRun],e=event,en=env,main=true}={}){
 const calls=[];
 return {calls,args:{env:en,event:e,clock:()=>now,proveMain:async()=>main,fetcher:async(u,o)=>{
  calls.push(u);assert.equal(o.method,'GET');assert.ok(u.startsWith('https://api.github.com/repos/'+repo+'/'));assert.equal(o.redirect,'manual');
  let b;if(u.includes('/issues/745/comments?'))b=comments;else if(u.includes('ai-stage-recovery-review.yml/runs?'))b=inv(runs);else if(u.endsWith('/actions/runs/100'))b=s;else if(u.includes('/actions/workflows/77/runs?'))b=inv(latest);else if(u.includes('/actions/runs?branch=main&head_sha='))b=inv(prior);else if(u.endsWith('/actions/runs/100/attempts/1/jobs?per_page=100'))b=j;else throw Error('unexpected');
  return Response.json(b);
 }}};
}
(async()=>{
 ck(validateEvent(env,event,now).sourceId===100);
 for(const e of [{...event,action:'edited'},{...event,sender:{id:5}},{...event,issue:{number:789,state:'open'}},{...event,comment:{...comment,body:comment.body+' extra'}},{...event,comment:{...comment,updated_at:'2026-12-03T08:00:01Z'}}]){assert.throws(()=>validateEvent(env,e,now));n++}
 for(const en of [{...env,GITHUB_RUN_ATTEMPT:'2'},{...env,GITHUB_REF:'refs/heads/dev'},{...env,GITHUB_JOB:'other'}]){assert.throws(()=>validateEvent(en,event,now));n++}
 ck(preActionStop(src,jobs));
 const changed=structuredClone(jobs);changed.jobs[4].steps[3].conclusion='success';ck(!preActionStop(src,changed));
 ck(!preActionStop({...src,head_commit:{message:'approved-special: one-time'}},jobs));
 let m=mock();let r=await review(m.args);ck(r.state==='PRE_ACTION_STOP_PROVEN'&&!r.dispatchAllowed&&m.calls.length===6);
 m=mock({s:{...src,head_sha:'b'.repeat(40),conclusion:'success'}});r=await review(m.args);ck(r.state==='NO_RECOVERY_REQUIRED'&&m.calls.length===4);
 m=mock({s:{...src,head_sha:'b'.repeat(40)}});ck((await review(m.args)).state==='ANCESTOR_PROOF_REQUIRED');
 m=mock({latest:[src,{...src,id:101}]});ck((await review(m.args)).state==='SUPERSEDED_OR_INVENTORY_UNKNOWN');
 m=mock({prior:[src,{...src,id:101}]});ck((await review(m.args)).state==='PRIOR_ATTEMPT_OR_INVENTORY_UNKNOWN');
 m=mock({j:changed});ck((await review(m.args)).state==='PRE_ACTION_STOP_NOT_PROVEN');
 m=mock({main:false});await assert.rejects(review(m.args));ck(m.calls.length===0);
 m=mock({comments:[{...comment,id:998},comment]});await assert.rejects(review(m.args));ck(m.calls.length===2);
 m=mock({runs:[{...reviewRun,id:299,display_title:'ZS stage recovery review 998'},reviewRun]});await assert.rejects(review(m.args));ck(m.calls.length===2);
 ck(prepareDispatch({currentMain:rev,now}).state==='NOT_PROVEN_ORDINARY_STOP');
 ck(fixedDispatchSpec({state:'FORECAST_UNKNOWN'})===null);
 const spec=fixedDispatchSpec({state:'DISPATCH_CANDIDATE',remoteAuthorized:false,dispatchAllowed:false,sourceRunId:'100',revision:rev});
 ck(spec?.url.endsWith('/actions/workflows/app-native-business-stage.yml/dispatches')&&spec.body.ref==='main'&&spec.body.inputs.mode==='update-schedule'&&spec.body.inputs.recovery_run_id==='100'&&!spec.remoteAuthorized);
 ck(fixedDispatchSpec({state:'DISPATCH_CANDIDATE',remoteAuthorized:false,dispatchAllowed:false,sourceRunId:'100/evil',revision:rev})===null);
 console.log('PASS stage ordinary recovery review and fixed dispatch spec: '+n+' cases');
})().catch(e=>{console.error(e);process.exitCode=1});
