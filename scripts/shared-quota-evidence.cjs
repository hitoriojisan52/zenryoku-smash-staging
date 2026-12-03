'use strict';
// Advisory proof adapter. Only trusted GitHub API responses from the fixed repository
// may be supplied by the caller. No network, secrets, D1 SQL or deployment.
const repoId=1459765623, repo='hitoriojisan52/zenryoku-smash-staging';
const workflow='.github/workflows/app-native-business-stage.yml';
const {parseOrdinaryQuotaLog,planQuota}=require('./shared-quota-continuity.cjs');
function verifyStageRun({run,jobs,jobId,log,metric}={}){
 const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v),id=v=>Number.isSafeInteger(v)&&v>0;
 if(!run||run.repository?.id!==repoId||run.repository?.full_name!==repo||run.head_repository?.id!==repoId||run.head_branch!=="main"||run.path!==workflow||!sha(run.head_sha)||!id(run.id)||!["push","workflow_dispatch"].includes(run.event)||run.run_attempt!==1||run.status!=="completed"||!["success","failure"].includes(run.conclusion)||!id(jobId))return null;
 if(!jobs||!Array.isArray(jobs.jobs)||jobs.total_count!==jobs.jobs.length||jobs.jobs.length>100||new Set(jobs.jobs.map(j=>j.id)).size!==jobs.jobs.length)return null;
 const matches=jobs.jobs.filter(j=>j.name==="manual-new-business-stage-only");
 if(matches.length!==1)return null;
 const j=matches[0];
 if(j.id!==jobId||j.run_id!==run.id||j.head_sha!==run.head_sha||j.status!=="completed"||!["success","failure"].includes(j.conclusion)||!Array.isArray(j.steps))return null;
 const step=name=>{const a=j.steps.filter(s=>s.name===name);return a.length===1?a[0]:null;};
 const gate=step("Verify current D1 daily reserve before ordinary stage update"),main=step("Verify current main before any remote action"),action=step("Dedicated approved stage action");
 if(main?.conclusion!=="success"||!gate||!action||!(main.number<gate.number&&gate.number<action.number)||!["success","failure"].includes(gate.conclusion))return null;
 const e=parseOrdinaryQuotaLog(log,{scope:"stage",runId:String(run.id),head:run.head_sha},metric);
 const begin=Date.parse(gate.started_at),end=Date.parse(gate.completed_at);
 if(!e||!Number.isFinite(begin)||!Number.isFinite(end)||e.observedAt<begin||e.observedAt>end+999)return null;
 if(gate.conclusion==="success"&&e.state!=="MEASURED")return null;
 if(gate.conclusion==="failure"&&action.conclusion!=="skipped")return null;
 return {...e,jobId:String(j.id),gateConclusion:gate.conclusion,source:"ordinary-stage-github-run",accountMapping:"configured-stage-account-only",remoteAuthorized:false};
}
function selectAdvisory({observations=[],metric,now}={}){
 // A newer attempted check with missing data must supersede an older successful reading.
 if(!Array.isArray(observations)||!Number.isSafeInteger(now)||now<0||now>8640000000000000)return {state:"UNKNOWN_INVENTORY",remoteAuthorized:false};
 const valid=observations.filter(x=>x?.metric===metric&&x.scope==="stage"&&x.source==="ordinary-stage-github-run"&&x.remoteAuthorized===false&&Number.isSafeInteger(x.observedAt)&&x.observedAt<=now);
 if(valid.length!==observations.length)return {state:"UNKNOWN_INVENTORY",remoteAuthorized:false};
 valid.sort((a,b)=>b.observedAt-a.observedAt);
 if(valid.length>1&&valid[0].observedAt===valid[1].observedAt)return {state:"AMBIGUOUS_EVIDENCE",remoteAuthorized:false};
 const latest=valid[0];
 if(!latest)return {state:"NOT_CHECKED",remoteAuthorized:false};
 if(latest.day!==new Date(now).toISOString().slice(0,10)||now-latest.observedAt>300000)return {state:"STALE_EVIDENCE",lastObservation:latest,remoteAuthorized:false};
 return {state:latest.state,evidence:latest,remoteAuthorized:false};
}
function selfTest(){
 const assert=require('node:assert/strict');
 const head='a'.repeat(40),run={id:123,repository:{id:repoId,full_name:repo},head_repository:{id:repoId},head_branch:'main',path:workflow,head_sha:head,event:'push',run_attempt:1,status:'completed',conclusion:'success'};
 const gate={name:'Verify current D1 daily reserve before ordinary stage update',number:9,conclusion:'success',started_at:'2026-12-03T05:23:21Z',completed_at:'2026-12-03T05:23:21Z'};
 const job={id:456,run_id:123,head_sha:head,status:'completed',conclusion:'success',name:'manual-new-business-stage-only',steps:[{name:'Verify current main before any remote action',number:4,conclusion:'success'},gate,{name:'Dedicated approved stage action',number:10,conclusion:'success'}]};
 const log='2026-12-03T05:23:21.9224115Z ZS_APP_STAGE_ORDINARY_QUOTA: {"day":"2026-12-03","observedAt":"2026-12-03T05:23:21.357Z","rowsRead":1525970,"rowsWritten":577,"withinReserve":true,"policy":"ordinary-code-90"}';
 const arg={run,jobs:{total_count:1,jobs:[job]},jobId:456,log,metric:'d1RowsRead'};
 let count=0;const ck=(v)=>{assert.ok(v);count++};
 const e=verifyStageRun(arg);ck(e?.used===1525970);ck(e?.remoteAuthorized===false);
 ck(verifyStageRun({...arg,metric:'d1RowsWritten'})?.used===577);
 for(const bad of [{run:{...run,head_branch:'dev'}},{run:{...run,event:'pull_request'}},{run:{...run,run_attempt:2}},{run:{...run,repository:{id:1}}},{run:{...run,path:'other.yml'}},{run:{...run,status:'in_progress'}},{jobId:999},{jobs:{total_count:2,jobs:[job]}},{jobs:{total_count:1,jobs:[{...job,run_id:124}]}},{jobs:{total_count:1,jobs:[{...job,steps:[gate]}]}},{jobs:{total_count:1,jobs:[{...job,steps:job.steps.map(s=>s===gate?{...s,started_at:'2026-12-03T05:24:00Z'}:s)}]}},{log:'unrelated'},{log:log+'\n'+log}])ck(verifyStageRun({...arg,...bad})===null);
 const missing='2026-12-03T05:23:21.9224115Z ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA';
 const failJob={...job,conclusion:'failure',steps:job.steps.map(s=>s===gate?{...s,conclusion:'failure'}:s.name==='Dedicated approved stage action'?{...s,conclusion:'skipped'}:s)};
 const absent=verifyStageRun({...arg,run:{...run,conclusion:'failure'},jobs:{total_count:1,jobs:[failJob]},log:missing});
 ck(absent?.state==='NO_DATA');ck(verifyStageRun({...arg,log:missing})===null);ck(verifyStageRun({...arg,jobs:{total_count:1,jobs:[{...failJob,steps:job.steps.map(s=>s===gate?{...s,conclusion:'failure'}:s)}]},log:missing})===null);
 const now=Date.parse('2026-12-03T05:25:00Z'),metric='d1RowsRead';
 ck(selectAdvisory({observations:[e],metric,now}).state==='MEASURED');
 ck(selectAdvisory({observations:[e,absent],metric,now}).state==='NO_DATA');
 ck(selectAdvisory({observations:[e],metric,now:now+600000}).state==='STALE_EVIDENCE');
 ck(selectAdvisory({observations:[e,e],metric,now}).state==='AMBIGUOUS_EVIDENCE');
 ck(selectAdvisory({observations:[],metric,now}).state==='NOT_CHECKED');
 ck(selectAdvisory({observations:[e],metric:'workerRequests',now}).state==='UNKNOWN_INVENTORY');
 ck(planQuota({operation:'remote',scope:'stage',metric,now,evidence:e,reservation:null,operationEstimate:110000,policy:'ordinary-stage'}).state==='FORECAST_UNKNOWN');
 console.log('PASS shared quota verified evidence: '+count+' cases');
}
module.exports={verifyStageRun,selectAdvisory};
if(require.main===module)selfTest();
