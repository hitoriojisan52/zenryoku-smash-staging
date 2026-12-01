'use strict';
const assert=require('node:assert/strict');
const {ordinaryUpdateScopeAllowed,recoveryScopeAllowed,verifyStoppedRuns}=require('../scripts/ordinary-stage-recovery.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',path='.github/workflows/app-native-business-stage.yml',sha='a'.repeat(40);
const env={GITHUB_REPOSITORY:repo,GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_RUN_ATTEMPT:'1',GITHUB_WORKFLOW_REF:`${repo}/${path}@refs/heads/main`,GITHUB_RUN_ID:'102',GITHUB_SHA:sha,ZS_APP_STAGE_MODE:'update-schedule',ZS_APP_STAGE_SETUP_ACTIVATION:'20261124-schedule-test-approved',ZS_RECOVERY_RUN_ID:'101',GH_TOKEN:'fictional-readonly-token-12345'};
const prior={id:101,run_number:100,workflow_id:1,path,repository:{full_name:repo},head_branch:'main',head_sha:sha,event:'push',run_attempt:1,status:'completed',conclusion:'failure'};
const current={...prior,id:102,run_number:101,event:'workflow_dispatch',status:'in_progress',conclusion:null};
const job=(name,conclusion,steps=[])=>({name,conclusion,status:'completed',run_id:101,steps});
const gate={name:'Verify current D1 daily reserve before ordinary stage update',number:8,status:'completed',conclusion:'failure'},action={name:'Dedicated approved stage action',number:9,status:'completed',conclusion:'skipped'};
const jobs=[job('offline-safety','success'),job('quota-preflight','skipped'),job('receipt-discovery-key','skipped'),job('receipt-discovery','skipped'),job('manual-new-business-stage-only','failure',[gate,action])];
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
 for(const js of [jobs.slice(1),jobs.map(j=>j.name==='receipt-discovery'?{...j,conclusion:'success'}:j),jobs.map(j=>j.name==='manual-new-business-stage-only'?{...j,steps:[gate,{...action,conclusion:'failure'}]}:j),jobs.map(j=>j.name==='manual-new-business-stage-only'?{...j,steps:[{...gate,conclusion:'success'},action]}:j)])await assert.rejects(()=>verifyStoppedRuns(env,fixture([current,prior],js)),/RECOVERY_NOT_PROVEN/);
 await assert.rejects(()=>verifyStoppedRuns({...env,ZS_RECOVERY_RUN_ID:'99'},fixture()),/RECOVERY_NOT_PROVEN/);
 await assert.rejects(()=>verifyStoppedRuns(env,{fetcher:async()=>Response.json({total_count:3,workflow_runs:[current,prior]})}),/RECOVERY_NOT_PROVEN/);
 console.log('PASS ordinary recovery: fresh exact-main dispatch, all prior attempts stopped at quota, no other side effects, no stale or unknown retry');
})().catch(e=>{console.error(e);process.exitCode=1});
