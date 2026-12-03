'use strict';
// Evidence-bound, offline usage/recovery report. Inputs are fixed GitHub API
// responses already fetched by the caller, not free-form claims or user data.
// This module has no network or mutation permission.
const {verifyStageRun,verifyQuotaRequestRun,verifyObservationBundle}=require('./shared-quota-evidence.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623;
const count=x=>Number.isSafeInteger(x)&&x>=0;
const id=x=>Number.isSafeInteger(x)&&x>0;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
function directReadMetrics(args={}){
 const e=verifyStageRun({...args,metric:'d1RowsRead'});
 if(!e||e.state!=='MEASURED'||e.gateConclusion!=='success'||args.run.conclusion!=='success')return null;
 const j=args.jobs.jobs.find(x=>x.id===args.jobId),g=j.steps.filter(x=>x.name==='Dedicated approved stage action');
 if(j.conclusion!=='success'||g.length!==1||g[0].conclusion!=='success')return null;
 const start=Date.parse(g[0].started_at),end=Date.parse(g[0].completed_at);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>end)return null;
 let records=0,missing=0,rowsRead=0,rowsWritten=0,maxRead=0,maxCommandBytes=0;
 for(const l of args.log.split(/\r?\n/)){
  const m=/^(\S+) ZS_APP_STAGE_D1_READ_METRICS: (.+)$/.exec(l);
  if(!m)continue;
  const at=Date.parse(m[1]);let q;try{q=JSON.parse(m[2])}catch{missing++;continue}
  if(!Number.isFinite(at)||at<start||at>end+999||!q||![q.rowsRead,q.rowsWritten,q.commandBytes,q.returned].every(count)||!count(rowsRead+q.rowsRead)||!count(rowsWritten+q.rowsWritten)){missing++;continue}
  records++;rowsRead+=q.rowsRead;rowsWritten+=q.rowsWritten;maxRead=Math.max(maxRead,q.rowsRead);maxCommandBytes=Math.max(maxCommandBytes,q.commandBytes);
 }
 if(!records)return null;
 return {runId:e.runId,jobId:e.jobId,head:e.head,day:e.day,records,missing,rowsRead,rowsWritten,maxRead,maxCommandBytes,scope:'direct-sql-metadata-only',coverage:'LOWER_BOUND',remoteAuthorized:false};
}
function historicalDirectEstimate(reports=[]){
 const unknown={state:'FORECAST_UNKNOWN',reason:'INSUFFICIENT_VERIFIED_HISTORY',remoteAuthorized:false};
 if(!Array.isArray(reports)||reports.length<2||reports.length>10||reports.some(r=>!r||r.scope!=='direct-sql-metadata-only'||r.coverage!=='LOWER_BOUND'||r.remoteAuthorized!==false||r.missing!==0||!count(r.records)||r.records===0||!count(r.rowsRead)||!count(r.rowsWritten)||!sha(r.head)||typeof r.runId!=='string'||!/^[1-9]\d*$/.test(r.runId))||new Set(reports.map(r=>r.runId)).size!==reports.length)return unknown;
 const max=Math.max(...reports.map(r=>r.rowsRead));
 // Planning allowance: twice largest observed direct SQL read, rounded up.
 // NOT a guaranteed bound, total operation prediction, reservation or permit.
 const estimate=Math.ceil(max*2/10000)*10000;
 if(!count(estimate))return unknown;
 return {state:'DIRECT_SQL_PLANNING_ESTIMATE',samples:reports.length,largestObserved:max,estimatedDirectRead:estimate,coverage:'PARTIAL_NOT_RESERVATION',remoteAuthorized:false};
}
function recoveryReview({failed,latestStageRun,observation,now,currentMain}={}){
 const result=(state,next,extra={})=>({state,next,remoteAuthorized:false,...extra});
 if(!sha(currentMain)||!count(now)||now>8640000000000000)return result('UNKNOWN','CONTINUE_INDEPENDENT');
 const f=verifyStageRun({...failed,metric:'d1RowsRead'});
 const run=failed?.run;
 if(!f||!run||run.status!=='completed'||run.conclusion!=='failure'||run.event!=='push'||!/^Merge (?:PR|pull request) #[1-9]\d*(?:[: \n]|$)/.test(run.head_commit?.message||'')||f.gateConclusion!=='failure')return result('NOT_PROVEN_ORDINARY_STOP','CONTINUE_INDEPENDENT');
 const job=failed.jobs.jobs.find(j=>j.id===failed.jobId);
 const names=['offline-safety','quota-preflight','receipt-discovery-key','receipt-discovery','manual-new-business-stage-only'];
 if(failed.jobs.jobs.length!==names.length||new Set(failed.jobs.jobs.map(j=>j.name)).size!==names.length||failed.jobs.jobs.some(j=>!names.includes(j.name)||j.status!=='completed'||(j!==job&&j.conclusion!==(j.name==='offline-safety'?'success':'skipped')))||job.conclusion!=='failure')return result('NOT_PROVEN_ORDINARY_STOP','CONTINUE_INDEPENDENT');
 const step=job.steps.filter(s=>s.name==='Verify prior stopped ordinary deployments');
 if(step.length!==1||step[0].conclusion!=='skipped')return result('NOT_PROVEN_ORDINARY_STOP','CONTINUE_INDEPENDENT');
 if(!latestStageRun||latestStageRun.repository?.id!==repoId||latestStageRun.repository?.full_name!==repo||latestStageRun.path!==run.path||latestStageRun.id!==run.id||latestStageRun.status!=='completed')return result('SUPERSEDED_OR_INVENTORY_UNKNOWN','CHECK_CURRENT_RUN');
 if(run.head_sha!==currentMain)return result('ANCESTOR_PROOF_REQUIRED','USE_EXISTING_RECOVERY_GATE');
 if(!['NO_DATA','UNAVAILABLE','RATE_LIMIT'].includes(f.state))return result('DIAGNOSE_CAUSE','CONTINUE_INDEPENDENT',{reason:f.state});
 const read=verifyQuotaRequestRun({...observation,metric:'d1RowsRead'}),write=verifyQuotaRequestRun({...observation,metric:'d1RowsWritten'});
 const day=new Date(now).toISOString().slice(0,10),fresh=read&&write&&read.state==='MEASURED'&&write.state==='MEASURED'&&read.accountKey===write.accountKey&&read.head===currentMain&&read.observedAt===write.observedAt&&read.day===day&&read.observedAt>f.observedAt&&read.observedAt<=now&&now-read.observedAt<=300000;
 if(!fresh){const nextAt=Math.max(f.observedAt+900000,Math.floor(f.observedAt/1800000)*1800000+1800000);return result(now<nextAt?'COOLDOWN':'RECHECK_DUE',now<nextAt?'CONTINUE_INDEPENDENT':'CHECK_EXISTING_READ_ONLY_OBSERVATION',{notBefore:new Date(nextAt).toISOString()});}
 if(read.used>=4500000||write.used>=90000)return result('RESERVE_STOP','CONTINUE_INDEPENDENT');
 // Latest verified reading is not a complete forecast or recovery approval.
 return result('OBSERVATION_RECOVERED','RECONCILE_FORECAST_THEN_EXISTING_RECOVERY_GATE',{sourceRunId:f.runId,observationRunId:read.runId});
}
function compareDeploymentReads(before,after){
 const a=directReadMetrics(before),b=directReadMetrics(after);
 if(!a||!b||a.missing||b.missing||a.runId===b.runId||a.head===b.head||a.records!==b.records||Date.parse(before.run.created_at)>=Date.parse(after.run.created_at)||!Number.isFinite(Date.parse(before.run.created_at))||!Number.isFinite(Date.parse(after.run.created_at)))return {state:"NOT_COMPARABLE",remoteAuthorized:false};
 return {state:"OBSERVED_COMPARISON",coverage:"DIRECT_SQL_ONLY_NOT_CAUSAL_PROOF",before:a,after:b,savedReads:a.rowsRead-b.rowsRead,savedPercent:a.rowsRead>0?(a.rowsRead-b.rowsRead)*100/a.rowsRead:null,remoteAuthorized:false};
}
function planningReview({observations=[],deployments=[],now,currentMain}={}){
 const result=(state,extra={})=>({state,remoteAuthorized:false,forecast:"UNKNOWN",...extra});
 if(!sha(currentMain)||!count(now)||now>8640000000000000||!Array.isArray(observations)||observations.length>10||!Array.isArray(deployments)||deployments.length>10)return result("INVALID_INPUT");
 const day=new Date(now).toISOString().slice(0,10);
 const bundles=observations.map(verifyObservationBundle);
 if(bundles.some(x=>!x)||new Set(bundles.map(x=>x.observation.runId)).size!==bundles.length||bundles.some(x=>x.observation.observedAt>now))return result("UNVERIFIED_INVENTORY");
 if(new Set(bundles.map(x=>x.observation.accountKey)).size>1)return result("ACCOUNT_MISMATCH");
 const latest=(metric)=>bundles.filter(x=>x.observation.metric===metric).sort((a,b)=>b.observation.observedAt-a.observation.observedAt);
 const d1=latest("d1RowsRead"),workers=latest("workerRequests");
 if([d1,workers].some(x=>x.length>1&&x[0].observation.observedAt===x[1].observation.observedAt))return result("AMBIGUOUS_EVIDENCE");
 const describe=b=>{
  if(!b)return {state:"NOT_CHECKED"};
  const e=b.observation,age=now-e.observedAt;
  const fresh=e.day===day&&age<=300000;
  return {state:fresh?e.state:"STALE_EVIDENCE",observedAt:e.observedAt,runId:e.runId,head:e.head,currentRevision:e.head===currentMain,ageMs:age,...(count(e.used)?{used:e.used}:{}),...(b.write&&count(b.write.used)?{written:b.write.used}:{}),...(e.metric==="workerRequests"?{billingExact:false}:{}),queue:b.queue?.state==="OBSERVED"?{state:"OBSERVED",pendingCount:b.queue.pendingCount,observedAt:b.queue.observedAt}: {state:b.queue?.state||"UNKNOWN_INVENTORY"}};
 };
 const d=describe(d1[0]),w=describe(workers[0]);
 // A later missing/failed observation is not replaced by older success.
 // Delta across two same-day measurements describes past account movement only.
 let growth=null;
 if(d1.length>=2){
  const [b,a]=d1, x=a.observation,y=b.observation;
  if(x.day===y.day&&x.state==="MEASURED"&&y.state==="MEASURED"&&a.write?.state==="MEASURED"&&b.write?.state==="MEASURED"&&y.observedAt>x.observedAt&&y.used>=x.used&&b.write.used>=a.write.used)growth={coverage:"OBSERVED_ACCOUNT_DELTA_NOT_LAG_BOUND",fromRun:x.runId,toRun:y.runId,from:x.observedAt,to:y.observedAt,rowsRead:y.used-x.used,rowsWritten:b.write.used-a.write.used};
 }
 const reports=deployments.map(directReadMetrics);
 const history=reports.some(x=>!x)?{state:"FORECAST_UNKNOWN",reason:"UNVERIFIED_HISTORY",remoteAuthorized:false}:historicalDirectEstimate(reports);
 const unresolved=["UNREFLECTED_ACCOUNT_USAGE","NORMAL_USAGE_RESERVE","COMPLETE_ACCOUNT_PARALLEL_FORECAST","FULL_OPERATION_ESTIMATE"];
 // Even an empty shared workflow queue does not prove the absence of external account activity.
 const next=d.state==="NOT_CHECKED"||d.state==="STALE_EVIDENCE"?"CHECK_APPROVED_READ_ONLY_IF_DUE":d.state!=="MEASURED"?"DIAGNOSE_EXISTING_OBSERVATION":!d.currentRevision?"VERIFY_CURRENT_REVISION":"RECONCILE_FORECAST";
 return result("ADVISORY_REVIEW",{d1:d,worker:w,growth,history,unresolved,next});
}
module.exports={directReadMetrics,historicalDirectEstimate,recoveryReview,compareDeploymentReads,planningReview};
