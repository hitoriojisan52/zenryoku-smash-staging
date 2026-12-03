'use strict';
const assert=require('node:assert/strict');
const {checkWorkerAnalytics}=require('../scripts/shared-worker-analytics.cjs');
const {directReadMetrics,historicalDirectEstimate,recoveryReview,compareDeploymentReads,planningReview}=require('../scripts/shared-quota-report.cjs');
const {verifyObservationBundle}=require('../scripts/shared-quota-evidence.cjs');
const now=Date.parse('2026-12-03T06:27:35Z'),head='a'.repeat(40),repo='hitoriojisan52/zenryoku-smash-staging',repository={id:1459765623,full_name:repo};
let n=0;const ck=x=>{assert.ok(x);n++};
async function worker(){
 let calls=0;const account='b'.repeat(32),token='s'.repeat(48);
 const run=async(response,options={})=>{calls=0;return checkWorkerAnalytics({account,token,now,...options,fetcher:async(u,o)=>{calls++;assert.equal(u,'https://api.cloudflare.com/client/v4/graphql');assert.equal(o.method,'POST');assert.equal(o.redirect,'manual');const b=JSON.parse(o.body);assert.equal(b.variables.accountTag,account);assert.equal(b.variables.start,'2026-12-03T00:00:00.000Z');assert.ok(!b.query.includes('scriptName'));if(response instanceof Error)throw response;return response;}})};
 const data=rows=>({data:{viewer:{accounts:[{workersInvocationsAdaptive:rows}]}}});
 let r=await run(Response.json(data([{sum:{requests:1234}}])));ck(r.requests===1234&&r.state==='MEASURED_ESTIMATE'&&!r.billingExact&&!r.remoteAuthorized&&calls===1);
 r=await run(Response.json(data([{sum:{requests:0}}])));ck(r.requests===0&&r.state==='MEASURED_ESTIMATE');
 for(const [response,state] of [[Response.json(data([])),'NO_DATA'],[Response.json(data([{sum:{requests:null}}])),'UNKNOWN'],[Response.json(data([{sum:{requests:1}},{sum:{requests:2}}])),'UNKNOWN'],[Response.json({errors:[{message:'secret'}]}),'GRAPHQL_ERROR'],[new Response('',{status:429}),'RATE_LIMIT'],[new Response('',{status:403}),'ACCESS_DENIED'],[new Response('invalid'),'INVALID_RESPONSE'],[new Error('secret'),'UNAVAILABLE']]){
  r=await run(response);ck(r.state===state&&!('requests'in r)&&!JSON.stringify(r).includes('secret')&&calls===1);
 }
 r=await run(null,{token:''});ck(r.state==='CONFIG'&&calls===0);
}
const run={id:123,head_sha:head,path:'.github/workflows/app-native-business-stage.yml',repository,head_repository:repository,head_branch:'main',event:'push',run_attempt:1,status:'completed',conclusion:'success',head_commit:{message:'Merge PR #123: ordinary'}};
const step=(name,number,conclusion='success',started_at='2026-12-03T06:20:00Z',completed_at='2026-12-03T06:20:05Z')=>({name,number,conclusion,status:'completed',started_at,completed_at});
const steps=[step('Verify current main before any remote action',4),step('Verify prior stopped ordinary deployments',5,'skipped'),step('Verify current D1 daily reserve before ordinary stage update',9),step('Dedicated approved stage action',10,'success','2026-12-03T06:20:05Z','2026-12-03T06:21:00Z')];
const job={id:456,name:'manual-new-business-stage-only',run_id:123,head_sha:head,status:'completed',conclusion:'success',steps};
const gate='2026-12-03T06:20:04.500Z ZS_APP_STAGE_ORDINARY_QUOTA: {"day":"2026-12-03","observedAt":"2026-12-03T06:20:04.000Z","rowsRead":2135241,"rowsWritten":704,"withinReserve":true,"policy":"ordinary-code-90"}';
const metrics='2026-12-03T06:20:10Z ZS_APP_STAGE_D1_READ_METRICS: {"commandBytes":32474,"returned":1,"rowsRead":23717,"rowsWritten":0}';
const args={run,jobs:{total_count:1,jobs:[job]},jobId:456,log:gate+'\n'+metrics};
function report(){
 const r=directReadMetrics(args);ck(r?.rowsRead===23717&&r.records===1&&r.coverage==='LOWER_BOUND');
 ck(directReadMetrics({...args,log:gate+'\n'+metrics.replace('06:20:10','06:19:59')})===null);
 const missing=directReadMetrics({...args,log:args.log+'\n'+metrics.replace('23717','null')});ck(missing?.missing===1&&missing.rowsRead===23717);
 ck(directReadMetrics({...args,run:{...run,conclusion:'failure'}})===null);
 ck(historicalDirectEstimate([r]).state==='FORECAST_UNKNOWN');
 ck(historicalDirectEstimate([r,r]).state==='FORECAST_UNKNOWN');
 ck(historicalDirectEstimate([r,{...missing,runId:'124'}]).state==='FORECAST_UNKNOWN');
 const e=historicalDirectEstimate([r,{...r,runId:'124',rowsRead:119866}]);ck(e.estimatedDirectRead===240000&&e.coverage==='PARTIAL_NOT_RESERVATION'&&!e.remoteAuthorized);
 const failedRun={...run,conclusion:'failure'};
 const failedJob={...job,conclusion:'failure',steps:steps.map(x=>x.number===9?{...x,conclusion:'failure'}:x.number===10?{...x,conclusion:'skipped'}:x)};
 const jobs=[failedJob,...['offline-safety','quota-preflight','receipt-discovery-key','receipt-discovery'].map((name,i)=>({id:500+i,name,status:'completed',conclusion:i===0?'success':'skipped'}))];
 const failed={run:failedRun,jobId:456,jobs:{total_count:5,jobs},log:'2026-12-03T06:20:04.500Z ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA'};
 const input={failed,latestStageRun:failedRun,now,currentMain:head};
 const advisory=recoveryReview(input);ck(advisory.state==='RECHECK_DUE'&&advisory.next==='USE_EXISTING_RECOVERY_GATE_OR_OBSERVE_IF_NEEDED'&&!('notBefore'in advisory)&&!advisory.remoteAuthorized);
 ck(recoveryReview({...input,now:Date.parse('2026-12-03T07:00:00Z')}).state==='RECHECK_DUE');
 ck(recoveryReview({...input,currentMain:'b'.repeat(40)}).state==='ANCESTOR_PROOF_REQUIRED');
 ck(recoveryReview({...input,latestStageRun:{...failedRun,id:999}}).state==='SUPERSEDED_OR_INVENTORY_UNKNOWN');
 ck(recoveryReview({...input,failed:{...failed,run:{...failedRun,head_commit:{message:'approved-special: action'}}}}).state==='NOT_PROVEN_ORDINARY_STOP');
 ck(recoveryReview({...input,failed:{...failed,log:failed.log.replace('NO_DATA','ACCESS_DENIED')}}).state==='DIAGNOSE_CAUSE');
}

function bundle(){
 const t='2026-12-03T06:20:04.000Z',qtime='2026-12-03T06:20:03.000Z',fingerprint='b'.repeat(64);
 const qr={...run,id:789,path:'.github/workflows/ai-approved-actions.yml',event:'issue_comment',actor:{id:357278270},created_at:'2026-12-03T06:20:00Z',display_title:'ZS stage quota request 112 ZS_STAGE_WORKER_USAGE_V1 '+head+' 2026-12-03T06:00Z'};
 const j={...job,id:901,run_id:789,name:'quota',steps:[step('Verify exact request and observe only account D1 Analytics',4,'skipped'),step('Verify exact request and observe only account Worker Analytics',5)]};
 const identity={scope:'stage',accountKey:fingerprint,day:'2026-12-03',observedAt:t,revision:head,requestId:112,runId:789,remoteAuthorized:false};
 const observation={...identity,state:'MEASURED_ESTIMATE',source:'workersInvocationsAdaptive',billingExact:false,requests:4475,periodStart:'2026-12-03T00:00:00.000Z',periodEnd:t};
 const queue={scope:'stage',group:'app-native-business-stage',runId:789,observedAt:qtime,remoteAuthorized:false,state:'OBSERVED',activeRunId:789,pendingCount:0,pending:[],forecast:'UNKNOWN'};
 const row=(q,marker,at)=>at+' '+marker+' '+JSON.stringify(q);
 const log=(q=observation,b=queue,prefix='ZS_STAGE_WORKER_USAGE')=>row(b,prefix+'_QUEUE',qtime)+'\n'+row(q,prefix+'_OBSERVATION',t);
 const input={run:qr,jobs:{total_count:1,jobs:[j]},jobId:901,log:log()};
 let x=verifyObservationBundle(input);ck(x?.observation.used===4475&&x.observation.billingExact===false&&x.queue.pendingCount===0&&x.forecast==='UNKNOWN'&&!x.remoteAuthorized);
 for(const q of [{...observation,billingExact:true},{...observation,requests:-1},{...observation,periodStart:'2026-12-02T00:00:00.000Z'},{...observation,requestId:123},{...observation,remoteAuthorized:true}])ck(verifyObservationBundle({...input,log:log(q)})===null);
 for(const b of [{...queue,forecast:'COMPLETE'},{...queue,runId:123},{...queue,pendingCount:1},{...queue,pendingCount:1,pending:[{runId:789}]},{...queue,observedAt:'2026-12-03T06:20:05Z'}]){x=verifyObservationBundle({...input,log:log(observation,b)});ck(x?.queue===null&&x.forecast==='UNKNOWN');}
 const unavailable={scope:queue.scope,group:queue.group,runId:queue.runId,observedAt:qtime,remoteAuthorized:false,state:'UNAVAILABLE',forecast:'UNKNOWN'};
 ck(verifyObservationBundle({...input,log:log(observation,unavailable)})?.queue.state==='UNAVAILABLE');
 ck(verifyObservationBundle({...input,log:input.log+'\n'+input.log})===null);
 const d1run={...qr,display_title:qr.display_title.replace('WORKER_USAGE','D1_QUOTA')};
 const d1job={...j,steps:j.steps.map(s=>({...s,conclusion:s.number===4?'success':'skipped'}))};
 const d1={...identity,state:'MEASURED',rowsRead:2400945,rowsWritten:760};
 x=verifyObservationBundle({...input,run:d1run,jobs:{total_count:1,jobs:[d1job]},log:log(d1,queue,'ZS_STAGE_D1_QUOTA')});ck(x?.observation.used===2400945&&x.write.used===760&&x.queue.pendingCount===0&&x.forecast==='UNKNOWN');
 const before={...args,run:{...run,created_at:'2026-12-03T06:19:00Z'}};
 const h='c'.repeat(40),after={...args,run:{...run,id:124,head_sha:h,created_at:'2026-12-03T06:20:00Z'},jobs:{total_count:1,jobs:[{...job,run_id:124,head_sha:h,id:457}]},jobId:457,log:args.log.replace('23717','19404')};
 const diff=compareDeploymentReads(before,after);ck(diff.state==='OBSERVED_COMPARISON'&&diff.savedReads===4313&&diff.coverage==='DIRECT_SQL_ONLY_NOT_CAUSAL_PROOF'&&!diff.remoteAuthorized);
 ck(compareDeploymentReads(before,before).state==='NOT_COMPARABLE');
 ck(compareDeploymentReads(before,{...after,log:after.log+'\n'+metrics}).state==='NOT_COMPARABLE');
 const dargs={...input,run:d1run,jobs:{total_count:1,jobs:[d1job]},log:log(d1,queue,'ZS_STAGE_D1_QUOTA')};
 const olderAt='2026-12-03T06:20:02.000Z',olderQueueAt='2026-12-03T06:20:01.000Z';
 const olderRun={...d1run,id:788,display_title:d1run.display_title.replace('112 ','111 ')};
 const olderJob={...d1job,run_id:788,id:900};
 const older={...dargs,run:olderRun,jobs:{total_count:1,jobs:[olderJob]},jobId:900,log:row({...queue,runId:788,activeRunId:788,observedAt:olderQueueAt},'ZS_STAGE_D1_QUOTA_QUEUE',olderQueueAt)+'\n'+row({...d1,runId:788,requestId:111,observedAt:olderAt,rowsRead:2135241,rowsWritten:704},'ZS_STAGE_D1_QUOTA_OBSERVATION',olderAt)};
 const p={observations:[dargs,older],deployments:[before,after],now:Date.parse(t)+1000,currentMain:head};
 const v=planningReview(p);ck(v.state==='ADVISORY_REVIEW'&&v.d1.used===2400945&&v.d1.queue.pendingCount===0&&v.growth.rowsRead===265704&&v.growth.rowsWritten===56&&v.forecast==='UNKNOWN'&&v.unresolved.length===4&&!v.remoteAuthorized);
 ck(v.history.state==='DIRECT_SQL_PLANNING_ESTIMATE'&&v.history.coverage==='PARTIAL_NOT_RESERVATION');
 const stale=planningReview({...p,now:Date.parse(t)+300001});ck(stale.d1.state==='STALE_EVIDENCE'&&stale.next==='USE_EXISTING_EXECUTION_GATE_OR_OBSERVE_IF_NEEDED'&&!stale.remoteAuthorized);
 ck(v.next==='USE_EXISTING_EXECUTION_GATE');
 ck(planningReview({...p,observations:[]}).d1.state==='NOT_CHECKED');
 ck(planningReview({...p,observations:[dargs,dargs]}).state==='UNVERIFIED_INVENTORY');
 ck(planningReview({...p,observations:[dargs,{...older,log:older.log.replace(fingerprint,'c'.repeat(64))}]}).state==='ACCOUNT_MISMATCH');
 ck(planningReview({...p,currentMain:'d'.repeat(40)}).next==='VERIFY_CURRENT_REVISION');
 const otherRun={...qr,id:790,display_title:qr.display_title.replace('112 ','113 ')},otherJob={...j,run_id:790,id:902};
 const workerArgs={...input,run:otherRun,jobs:{total_count:1,jobs:[otherJob]},jobId:902,log:log({...observation,requestId:113,runId:790},{...queue,runId:790,activeRunId:790})};
 const combined=planningReview({...p,observations:[dargs,older,workerArgs]});ck(combined.worker.used===4475&&combined.worker.billingExact===false&&combined.forecast==='UNKNOWN');
 const failedD1={...d1, state:'NO_DATA'};delete failedD1.rowsRead;delete failedD1.rowsWritten;
 const failedArgs={...dargs,run:{...d1run,conclusion:'failure'},jobs:{total_count:1,jobs:[{...d1job,conclusion:'failure',steps:d1job.steps.map(s=>s.number===4?{...s,conclusion:'failure'}:s)}]},log:log(failedD1,queue,'ZS_STAGE_D1_QUOTA')};
 const stopped=planningReview({...p,observations:[older,failedArgs]});ck(stopped.d1.state==='NO_DATA'&&!('used'in stopped.d1)&&stopped.growth===null&&stopped.next==='DIAGNOSE_EXISTING_OBSERVATION');

}

(async()=>{await worker();report();bundle();console.log('PASS shared quota historical report and Worker observation: '+n+' cases')})().catch(e=>{console.error(e);process.exitCode=1});
