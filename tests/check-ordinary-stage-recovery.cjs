'use strict';
const assert=require('node:assert/strict');
const {ordinaryUpdateScopeAllowed,recoveryScopeAllowed,verifyStoppedRuns,verifyCommentEvent,commentScope}=require('../scripts/ordinary-stage-recovery.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',path='.github/workflows/app-native-business-stage.yml',sha='a'.repeat(40);
const env={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:`${repo}/${path}@refs/heads/main`,GITHUB_RUN_ID:'102',GITHUB_SHA:sha,ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_RECOVERY_RUN_ID:'101',GH_TOKEN:'fictional-readonly-token-12345'};
const prior={id:101,run_number:100,workflow_id:1,path,repository:{full_name:repo},head_branch:'main',head_sha:sha,event:'push',head_commit:{message:'Merge PR #833: ordinary title update'},run_attempt:1,status:'completed',conclusion:'failure'};
const current={...prior,id:102,run_number:101,event:'workflow_dispatch',status:'in_progress',conclusion:null};
const job=(name,conclusion,steps=[])=>({name,conclusion,status:'completed',run_id:101,steps});
const gate={name:'Verify current D1 daily reserve before ordinary stage update',number:8,status:'completed',conclusion:'failure'},action={name:'Dedicated approved stage action',number:9,status:'completed',conclusion:'skipped'};
const mainGate={name:'Verify current main before any remote action',number:4,status:'completed',conclusion:'success'},proofGate={name:'Verify prior stopped ordinary deployments',number:5,status:'completed',conclusion:'skipped'};
const jobs=[job('offline-safety','success'),job('quota-preflight','skipped'),job('receipt-discovery-key','skipped'),job('receipt-discovery','skipped'),job('manual-new-business-stage-only','failure',[mainGate,proofGate,gate,action])];
const fixture=(runs=[current,prior],js=jobs)=>{const calls=[];return {calls,fetcher:async(url,o)=>{calls.push(url);assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');assert(url.startsWith(`https://api.github.com/repos/${repo}/actions/runs`));return Response.json(url.includes('/jobs?')?{total_count:js.length,jobs:js}:{total_count:runs.length,workflow_runs:runs})}}};
(async()=>{
 assert(recoveryScopeAllowed(env,false));assert(!recoveryScopeAllowed(env));assert(recoveryScopeAllowed({...env,ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF:sha}));
 for(const overrides of [{GITHUB_REF:'refs/heads/other'},{GITHUB_REPOSITORY:'other/repo'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'push'},{GITHUB_SHA:'b'},{GITHUB_WORKFLOW_REF:'other'},{ZS_APP_STAGE_ENTRY_HEADROOM:'old'},{ZS_APP_STAGE_RECEIPT_CAPSULE:'old'},{ZS_APP_STAGE_NEW_ACTIVATION:'unknown'},{ZS_APP_STAGE_MODE:'enable-setup'}]){const f=fixture();await assert.rejects(()=>verifyStoppedRuns({...env,...overrides},f),/RECOVERY_NOT_PROVEN/);assert.equal(f.calls.length,0)}
 const push={...env,GITHUB_EVENT_NAME:'push',ZS_APP_STAGE_ANALYTICS_TOKEN:'fictional-analytics-token'};
 assert(ordinaryUpdateScopeAllowed(push));assert(ordinaryUpdateScopeAllowed({...push,ZS_APP_STAGE_ENTRY_CORE:''}));
 assert(!ordinaryUpdateScopeAllowed(env));assert(ordinaryUpdateScopeAllowed({...env,ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF:sha,ZS_APP_STAGE_ANALYTICS_TOKEN:'fictional-analytics-token'}));
 assert(!ordinaryUpdateScopeAllowed(push,'enable-setup'));
 for(const overrides of [{GITHUB_REF:'refs/heads/other'},{GITHUB_REPOSITORY:'other/repo'},{GITHUB_RUN_ATTEMPT:'2'},{GITHUB_EVENT_NAME:'pull_request'},{GITHUB_SHA:'b'},{GITHUB_WORKFLOW_REF:'other'},{ZS_APP_STAGE_SETUP_ACTIVATION:''},{ZS_APP_STAGE_ORDINARY_RECOVERY_PROOF:sha},{ZS_APP_STAGE_ENTRY_HEADROOM:'old'},{ZS_APP_STAGE_ENTRY_UPGRADE:'old'},{ZS_APP_STAGE_ENTRY_CORE:'new'},{ZS_APP_STAGE_RECEIPT_CAPSULE:'old'},{ZS_APP_STAGE_SIGNED_COLLECTION:'new'},{ZS_APP_STAGE_NOTIFICATION_FOLLOW:'new'},{ZS_APP_STAGE_NEW_ACTIVATION:'unknown'},{ZS_APP_STAGE_MODE:'enable-setup'}])assert(!ordinaryUpdateScopeAllowed({...push,...overrides}));
 const good=fixture();assert.equal(await verifyStoppedRuns(env,good),sha);assert.equal(good.calls.length,2);
 for(const runs of [[current,{...prior,head_sha:'b'.repeat(40)}],[current,{...prior,conclusion:'success'}],[current,{...prior,run_attempt:2}],[current,{...prior,status:'in_progress'}],[current,{...prior,head_branch:'other'}],[current],[current,prior,{...prior,id:103,run_number:102,status:'queued'}]])await assert.rejects(()=>verifyStoppedRuns(env,fixture(runs)),/RECOVERY_NOT_PROVEN/);
 for(const js of [jobs.slice(1),jobs.map(j=>j.name==='receipt-discovery'?{...j,conclusion:'success'}:j),jobs.map(j=>j.name==='manual-new-business-stage-only'?{...j,steps:[mainGate,proofGate,gate,{...action,conclusion:'failure'}]}:j),jobs.map(j=>j.name==='manual-new-business-stage-only'?{...j,steps:[mainGate,proofGate,{...gate,conclusion:'success'},action]}:j)])await assert.rejects(()=>verifyStoppedRuns(env,fixture([current,prior],js)),/RECOVERY_NOT_PROVEN/);
 await assert.rejects(()=>verifyStoppedRuns({...env,ZS_RECOVERY_RUN_ID:'99'},fixture()),/RECOVERY_NOT_PROVEN/);
 await assert.rejects(()=>verifyStoppedRuns(env,{fetcher:async()=>Response.json({total_count:3,workflow_runs:[current,prior]})}),/RECOVERY_NOT_PROVEN/);
 // Cross-version fixtures exercise the real query contract without remote I/O.
 const ancestor='b'.repeat(40),oldPrior={...prior,head_sha:ancestor,created_at:'2026-12-03T00:08:20Z'};
 const comparison={status:'ahead',base_commit:{sha:ancestor},merge_base_commit:{sha:ancestor},behind_by:0,ahead_by:1,total_commits:1,commits:[{sha}],files:[{filename:'docs/ACTIVE_TASK.md',status:'modified'},{filename:'scripts/d1-quota-preflight.cjs',status:'modified',sha:'fe357af72531ba3c366ce42ffee1c86aa2d12f2f'}]};
 const cross=(opts={})=>{const calls=[];return {calls,fetcher:async(url,o)=>{calls.push(url);assert.equal(o.method,'GET');assert.equal(o.redirect,'manual');
  const inv=workflow_runs=>({total_count:workflow_runs.length,workflow_runs});
  if(url.endsWith('/runs/101'))return Response.json(opts.source??oldPrior);
  if(url.includes('/workflows/1/runs?')){assert(url.includes('branch=main&created=%3E%3D2026-12-03T00%3A08%3A20Z'));return Response.json(opts.interval??inv([current,oldPrior]));}
  if(url.includes('/compare/'))return Response.json(opts.diff??comparison);
  if(url.includes('/jobs?'))return Response.json({total_count:(opts.jobs??jobs).length,jobs:opts.jobs??jobs});
  if(url.includes('head_sha='+sha))return Response.json(inv(opts.current??[current]));
  if(url.includes('head_sha='+ancestor))return Response.json(inv(opts.prior??[oldPrior]));
  throw Error('unexpected route');
 }}};
 const accepted=cross();assert.equal(await verifyStoppedRuns(env,accepted),sha);assert.equal(accepted.calls.length,6);
 for(const diff of [{...comparison,status:'diverged'},{...comparison,behind_by:1},{...comparison,merge_base_commit:{sha}},{...comparison,commits:[]},{...comparison,commits:[{sha:ancestor}]},{...comparison,ahead_by:51,total_commits:51},{...comparison,files:null},{...comparison,files:Array.from({length:300},(_,i)=>({filename:'docs/'+i+'.md',status:'modified'}))},...['d1-staging/app-native/index.mjs','d1-staging/phase38/app-native-candidate.sql','.github/workflows/app-native-business-stage.yml','scripts/app-native-business-stage.cjs','style.css','docs/../style.css','unknown.js'].map(filename=>({...comparison,files:[{filename,status:'modified'}]})),{...comparison,files:[{filename:'docs/a.md',status:'renamed',previous_filename:'style.css'}]}])await assert.rejects(()=>verifyStoppedRuns(env,cross({diff})),/RECOVERY_NOT_PROVEN/);
 for(const other of [{...oldPrior,id:103,run_number:101,status:'completed',conclusion:'success'},{...oldPrior,id:103,run_number:101,status:'queued'},{...oldPrior,id:103,run_number:101,status:'completed',conclusion:'failure'},{...oldPrior,id:103,run_number:101,event:'schedule'}])await assert.rejects(()=>verifyStoppedRuns(env,cross({interval:{total_count:3,workflow_runs:[current,oldPrior,other]}})),/RECOVERY_NOT_PROVEN/);
 for(const source of [{...oldPrior,run_attempt:2},{...oldPrior,conclusion:'success'},{...oldPrior,workflow_id:2},{...oldPrior,created_at:'invalid'},{...oldPrior,head_branch:'other'},{...oldPrior,id:99}])await assert.rejects(()=>verifyStoppedRuns(env,cross({source})),/RECOVERY_NOT_PROVEN/);
 await assert.rejects(()=>verifyStoppedRuns(env,cross({interval:{total_count:3,workflow_runs:[current,oldPrior]}})),/RECOVERY_NOT_PROVEN/);
 await assert.rejects(()=>verifyStoppedRuns(env,cross({prior:[oldPrior,{...oldPrior,id:100,run_number:99,conclusion:'success'}]})),/RECOVERY_NOT_PROVEN/);
 await assert.rejects(()=>verifyStoppedRuns(env,cross({jobs:jobs.map(j=>j.name==='manual-new-business-stage-only'?{...j,steps:[mainGate,proofGate,gate,{...action,conclusion:'success'}]}:j)})),/RECOVERY_NOT_PROVEN/);
 for(const marker of ['approved-receipt-activation-20261124:','APPROVED-ENTRY-CORE-20261129:','recover-developer-20261126:','inspect-match-fixture-20261125:','receipt-pdf-performance-20261124:','receipt-safe-recovery-20261203:','unknown-future-activation:']){
  await assert.rejects(()=>verifyStoppedRuns(env,fixture([current,{...prior,head_commit:{message:marker}}])),/RECOVERY_NOT_PROVEN/);
 }
 for(const f of [{filename:'scripts/d1-quota-preflight.cjs',status:'modified',sha:'c'.repeat(40)},{filename:'.github/workflows/ai-approved-actions.yml',status:'modified',sha:'c'.repeat(40)}])await assert.rejects(()=>verifyStoppedRuns(env,cross({diff:{...comparison,files:[f]}})),/RECOVERY_NOT_PROVEN/);
 const dispatchPrior={...prior,event:'workflow_dispatch'},dispatchJobs=jobs.map(j=>j.name==='manual-new-business-stage-only'?{...j,steps:[mainGate,{...proofGate,conclusion:'success'},gate,action]}:j);
 assert.equal(await verifyStoppedRuns(env,fixture([current,dispatchPrior],dispatchJobs)),sha);
 await assert.rejects(()=>verifyStoppedRuns(env,fixture([current,dispatchPrior],jobs)),/RECOVERY_NOT_PROVEN/);
 // Real issue_comment execution identity, no forged workflow_dispatch.
 const now=Date.parse('2026-12-04T00:45:00Z'),at=new Date(now-60000).toISOString();
 const commentEnv={...env,GITHUB_EVENT_NAME:'issue_comment',GITHUB_ACTOR_ID:'357278270',GITHUB_ACTOR:'hitoriojisan52',GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',GITHUB_REPOSITORY_ID:'1459765623',GITHUB_JOB:'manual-new-business-stage-only',ZS_RECOVERY_RUN_ID:''};
 const event={action:'created',repository:{id:1459765623,full_name:repo},sender:{id:357278270,login:'hitoriojisan52'},issue:{number:745,state:'open'},comment:{id:345,user:{id:357278270,login:'hitoriojisan52'},author_association:'OWNER',created_at:at,updated_at:at,body:'ZS_STAGE_D1_MISSING_APPROVAL_V1 '+sha+' 101 2026-12-04'}};
 const proved={...commentEnv,...verifyCommentEvent(commentEnv,event,now)};
 assert(commentScope(proved));assert(recoveryScopeAllowed(proved,false));assert(!recoveryScopeAllowed(proved));
 assert(!commentScope({...proved,ZS_QUOTA_COMMENT_PROOF:'invalid'}));
 for(const k of ['GITHUB_ACTIONS','RUNNER_ENVIRONMENT','GITHUB_REPOSITORY_ID','GITHUB_ACTOR','GITHUB_JOB'])assert.throws(()=>verifyCommentEvent({...commentEnv,[k]:'wrong'},event,now));
 for(const e of [{...event,action:'edited'},{...event,sender:{id:9}},{...event,issue:{number:745,state:'closed'}},{...event,comment:{...event.comment,body:event.comment.body+' '}},{...event,comment:{...event.comment,updated_at:new Date(now).toISOString()}}])assert.throws(()=>verifyCommentEvent(commentEnv,e,now));
 assert.throws(()=>verifyCommentEvent(commentEnv,event,now+1800000));
 const commentCurrent={...current,event:'issue_comment',display_title:'ZS stage missing approval 345'};
 const ignored={...prior,id:99,event:'issue_comment',display_title:'ZS stage ignored event',status:'completed',conclusion:'skipped'};
 assert.equal(await verifyStoppedRuns(proved,fixture([commentCurrent,prior,ignored])),sha);
 await assert.rejects(()=>verifyStoppedRuns(proved,fixture([{...commentCurrent,display_title:'ZS stage missing approval 346'},prior])));
 await assert.rejects(()=>verifyStoppedRuns(proved,fixture([commentCurrent,prior,{...ignored,display_title:'ZS stage missing approval 345'}])));
 await assert.rejects(()=>verifyStoppedRuns(env,fixture([current,prior,commentCurrent])));
 console.log('PASS ancestor recovery: bounded ancestor and allowlisted non-runtime diff; reject later runs, runtime changes, missing evidence, unsafe attempts');
 console.log('PASS ordinary recovery: fresh exact-main dispatch, all prior attempts stopped at quota, no other side effects, no stale or unknown retry');
})().catch(e=>{console.error(e);process.exitCode=1});
