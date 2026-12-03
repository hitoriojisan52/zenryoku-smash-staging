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
function verifyQuotaRequestRun({run,jobs,jobId,log,metric}={}){
 const sha=v=>typeof v==="string"&&/^[a-f0-9]{40}$/.test(v),id=v=>Number.isSafeInteger(v)&&v>0;
 if(!run||run.repository?.id!==repoId||run.repository?.full_name!==repo||run.head_repository?.id!==repoId||run.head_branch!=="main"||run.path!==".github/workflows/ai-approved-actions.yml"||!sha(run.head_sha)||!id(run.id)||run.actor?.id!==357278270||run.event!=="issue_comment"||run.run_attempt!==1||run.status!=="completed"||!["success","failure"].includes(run.conclusion)||!id(jobId)||!["d1RowsRead","d1RowsWritten"].includes(metric))return null;
 const request=/^ZS stage quota request ([1-9][0-9]*) ZS_STAGE_D1_QUOTA_V1 ([a-f0-9]{40}) (\d{4}-\d\d-\d\dT\d\d:(?:00|30)Z)$/.exec(run.display_title||"");
 if(!request||request[2]!==run.head_sha||!id(Number(request[1])))return null;
 if(!jobs||!Array.isArray(jobs.jobs)||jobs.total_count!==jobs.jobs.length||jobs.jobs.length>100||new Set(jobs.jobs.map(j=>j.id)).size!==jobs.jobs.length)return null;
 const matching=jobs.jobs.filter(j=>j.name==="quota");
 if(matching.length!==1)return null;
 const j=matching[0];
 if(j.id!==jobId||j.run_id!==run.id||j.head_sha!==run.head_sha||j.status!=="completed"||!["success","failure"].includes(j.conclusion)||!Array.isArray(j.steps))return null;
 const gates=j.steps.filter(s=>s.name==="Verify exact request and observe only account D1 Analytics");
 if(gates.length!==1||!["success","failure"].includes(gates[0].conclusion))return null;
 if(typeof log!=="string"||log.length>20000000)return null;
 const entries=log.split(/\r?\n/).map(l=>/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z) ZS_STAGE_D1_QUOTA_OBSERVATION (.+)$/.exec(l)).filter(Boolean);
 if(entries.length!==1)return null;
 let q;try{q=JSON.parse(entries[0][2])}catch{return null}
 const logged=Date.parse(entries[0][1]),at=Date.parse(q?.observedAt),start=Date.parse(gates[0].started_at),end=Date.parse(gates[0].completed_at),created=Date.parse(run.created_at);
 const codes=["MEASURED","CONFIG","UNAVAILABLE","ACCESS_DENIED","RATE_LIMIT","HTTP_ERROR","INVALID_RESPONSE","GRAPHQL_ERROR","NO_DATA","UNKNOWN"];
 if(![logged,at,start,end,created].every(Number.isFinite)||at<start||at>end+999||logged<at||logged-at>15000+1000||at<created-1000||at-created>600000+1000||!q||q.scope!=="stage"||q.revision!==run.head_sha||q.runId!==run.id||q.requestId!==Number(request[1])||typeof q.accountKey!=="string"||!/^[a-f0-9]{64}$/.test(q.accountKey)||q.day!==new Date(at).toISOString().slice(0,10)||q.day!==request[3].slice(0,10)||q.remoteAuthorized!==false||!codes.includes(q.state))return null;
 const measured=q.state==="MEASURED";
 if(measured!== (gates[0].conclusion==="success")||measured!==(j.conclusion==="success"))return null;
 const allowed=["scope","accountKey","day","observedAt","revision","requestId","runId","remoteAuthorized","state",...(measured?["rowsRead","rowsWritten"]:[])];
 if(Object.keys(q).length!==allowed.length||Object.keys(q).some(k=>!allowed.includes(k)))return null;
 if(measured&&![q.rowsRead,q.rowsWritten].every(v=>Number.isSafeInteger(v)&&v>=0))return null;
 return {scope:"stage",metric,day:q.day,observedAt:at,runId:String(run.id),head:run.head_sha,state:q.state,...(measured?{used:metric==="d1RowsRead"?q.rowsRead:q.rowsWritten}:{}),jobId:String(j.id),gateConclusion:gates[0].conclusion,source:"quota-request-github-run",accountKey:q.accountKey,accountMapping:"configured-stage-account-fingerprint",remoteAuthorized:false};
}
function readExactObservationLine(log,marker){
 if(typeof log!=="string"||log.length>20000000)return null;
 const lines=log.split(/\r?\n/).filter(l=>/^\S+ /.test(l)&&l.slice(l.indexOf(" ")+1).startsWith(marker+" "));
 if(lines.length!==1)return null;
 const line=lines[0],i=line.indexOf(" "),t=line.slice(0,i);
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/.test(t))return null;
 const loggedAt=Date.parse(t);if(!Number.isFinite(loggedAt))return null;
 let data;try{data=JSON.parse(line.slice(i+1+marker.length+1))}catch{return null}
 return data&&typeof data==="object"&&!Array.isArray(data)?{data,loggedAt}:null;
}
function verifyWorkerRequestRun({run,jobs,jobId,log}={}){
 const id=v=>Number.isSafeInteger(v)&&v>0;
 if(!run||run.repository?.id!==repoId||run.repository?.full_name!==repo||run.head_repository?.id!==repoId||run.head_branch!=="main"||run.path!==".github/workflows/ai-approved-actions.yml"||!(/^[a-f0-9]{40}$/.test(run.head_sha||""))||!id(run.id)||run.actor?.id!==357278270||run.event!=="issue_comment"||run.run_attempt!==1||run.status!=="completed"||!["success","failure"].includes(run.conclusion)||!id(jobId))return null;
 const match=/^ZS stage quota request ([1-9][0-9]*) ZS_STAGE_WORKER_USAGE_V1 ([a-f0-9]{40}) (\d{4}-\d\d-\d\dT\d\d:(?:00|30)Z)$/.exec(run.display_title||"");
 if(!match||match[2]!==run.head_sha||!id(Number(match[1])))return null;
 if(!jobs||!Array.isArray(jobs.jobs)||jobs.total_count!==jobs.jobs.length||jobs.jobs.length>100||new Set(jobs.jobs.map(j=>j.id)).size!==jobs.jobs.length)return null;
 const found=jobs.jobs.filter(j=>j.name==="quota");if(found.length!==1)return null;
 const j=found[0];if(j.id!==jobId||j.run_id!==run.id||j.head_sha!==run.head_sha||j.status!=="completed"||!["success","failure"].includes(j.conclusion)||!Array.isArray(j.steps))return null;
 const gate=j.steps.filter(s=>s.name==="Verify exact request and observe only account Worker Analytics"),other=j.steps.filter(s=>s.name==="Verify exact request and observe only account D1 Analytics");
 if(gate.length!==1||other.length!==1||other[0].conclusion!=="skipped"||!["success","failure"].includes(gate[0].conclusion))return null;
 const o=readExactObservationLine(log,"ZS_STAGE_WORKER_USAGE_OBSERVATION");
 if(!o)return null;
 const q=o.data,at=Date.parse(q.observedAt),start=Date.parse(gate[0].started_at),end=Date.parse(gate[0].completed_at),created=Date.parse(run.created_at);
 if(![at,start,end,created].every(Number.isFinite)||at<start||at>end+999||o.loggedAt<at||o.loggedAt-at>16000||at<created-1000||at-created>601000||q.scope!=="stage"||q.revision!==run.head_sha||q.runId!==run.id||q.requestId!==Number(match[1])||typeof q.accountKey!=="string"||!/^[a-f0-9]{64}$/.test(q.accountKey)||q.day!==new Date(at).toISOString().slice(0,10)||q.day!==match[3].slice(0,10)||q.remoteAuthorized!==false||q.billingExact!==false||q.source!=="workersInvocationsAdaptive")return null;
 const measured=q.state==="MEASURED_ESTIMATE";
 if(!measured&&!["CONFIG","UNAVAILABLE","ACCESS_DENIED","RATE_LIMIT","HTTP_ERROR","INVALID_RESPONSE","GRAPHQL_ERROR","NO_DATA","UNKNOWN"].includes(q.state))return null;
 if(measured!==(gate[0].conclusion==="success")||measured!==(j.conclusion==="success")||measured!==(run.conclusion==="success"))return null;
 const keys=["scope","accountKey","day","observedAt","revision","requestId","runId","remoteAuthorized","state","source","billingExact",...(measured?["requests","periodStart","periodEnd"]:[])];
 if(Object.keys(q).length!==keys.length||Object.keys(q).some(k=>!keys.includes(k)))return null;
 if(measured&&(!Number.isSafeInteger(q.requests)||q.requests<0||q.periodStart!==q.day+"T00:00:00.000Z"||q.periodEnd!==new Date(at).toISOString()))return null;
 return {scope:"stage",metric:"workerRequests",day:q.day,observedAt:at,runId:String(run.id),head:run.head_sha,jobId:String(jobId),accountKey:q.accountKey,state:q.state,...(measured?{used:q.requests}:{}),source:"worker-adaptive-github-run",billingExact:false,remoteAuthorized:false};
}
function verifyObservationBundle(args={}){
 const worker=/ ZS_STAGE_WORKER_USAGE_V1 /.test(args.run?.display_title||"");
 const read=worker?verifyWorkerRequestRun(args):verifyQuotaRequestRun({...args,metric:"d1RowsRead"});
 const write=worker?null:verifyQuotaRequestRun({...args,metric:"d1RowsWritten"});
 if(!read||(!worker&&(!write||write.accountKey!==read.accountKey||write.observedAt!==read.observedAt||write.state!==read.state)))return null;
 const result={state:read.state,observation:read,...(write?{write}:{}),queue:null,forecast:"UNKNOWN",remoteAuthorized:false};
 const prefix=worker?"ZS_STAGE_WORKER_USAGE":"ZS_STAGE_D1_QUOTA";
 const q=readExactObservationLine(args.log,prefix+"_QUEUE");if(!q)return result;
 const j=args.jobs.jobs.find(x=>x.id===args.jobId);
 const gate=j.steps.find(s=>s.name==="Verify exact request and observe only account "+(worker?"Worker":"D1")+" Analytics");
 const at=Date.parse(q.data.observedAt),start=Date.parse(gate.started_at);
 const b=q.data;
 if(!Number.isFinite(at)||!Number.isFinite(start)||at<start||at>read.observedAt||q.loggedAt<at||q.loggedAt>read.observedAt||q.loggedAt-at>16000||b.scope!=="stage"||b.group!=="app-native-business-stage"||String(b.runId)!==read.runId||b.remoteAuthorized!==false||b.forecast!=="UNKNOWN")return result;
 const baseKeys=["scope","group","runId","observedAt","remoteAuthorized","state","forecast"];
 const known=b.state==="OBSERVED";
 const keys=[...baseKeys,...(known?["activeRunId","pendingCount","pending"]:[])];
 if(Object.keys(b).length!==keys.length||Object.keys(b).some(k=>!keys.includes(k)))return result;
 if(!known){if(["UNAVAILABLE","UNKNOWN_INVENTORY"].includes(b.state))result.queue=b;return result}
 if(b.activeRunId!==b.runId||!Array.isArray(b.pending)||b.pendingCount!==b.pending.length||b.pending.length>100)return result;
 const validId=x=>Number.isSafeInteger(x)&&x>0;
 if(b.pending.some(x=>!x||!validId(x.runId)||x.runId===b.runId||(x.jobId!=null&&!validId(x.jobId))||Object.keys(x).some(k=>!["runId","jobId"].includes(k)))||new Set(b.pending.map(x=>x.runId+":"+(x.jobId??"run"))).size!==b.pending.length)return result;
 result.queue=b;return result;
}
function selectAdvisory({observations=[],metric,now,accountKey}={}){
 if(!Array.isArray(observations)||!Number.isSafeInteger(now)||now<0||now>8640000000000000||(accountKey!=null&&(typeof accountKey!=="string"||!/^[a-f0-9]{64}$/.test(accountKey))))return {state:"UNKNOWN_INVENTORY",remoteAuthorized:false};
 const valid=observations.filter(x=>x?.metric===metric&&x.scope==="stage"&&["ordinary-stage-github-run","quota-request-github-run"].includes(x.source)&&x.remoteAuthorized===false&&Number.isSafeInteger(x.observedAt)&&x.observedAt<=now&&(x.source!=="quota-request-github-run"||(typeof x.accountKey==="string"&&/^[a-f0-9]{64}$/.test(x.accountKey))));
 if(valid.length!==observations.length)return {state:"UNKNOWN_INVENTORY",remoteAuthorized:false};
 const keys=new Set(valid.filter(x=>x.accountKey!=null).map(x=>x.accountKey));
 if(keys.size>1||(accountKey!=null&&keys.size===1&&!keys.has(accountKey)))return {state:"SCOPE_MISMATCH",remoteAuthorized:false};
 valid.sort((a,b)=>b.observedAt-a.observedAt);
 if(valid.length>1&&valid[0].observedAt===valid[1].observedAt)return {state:"AMBIGUOUS_EVIDENCE",remoteAuthorized:false};
 const latest=valid[0];
 if(!latest)return {state:"NOT_CHECKED",remoteAuthorized:false};
 if(latest.day!==new Date(now).toISOString().slice(0,10)||now-latest.observedAt>300000)return {state:"STALE_EVIDENCE",lastObservation:latest,remoteAuthorized:false};
 if(accountKey!=null&&latest.accountKey!==accountKey)return {state:"UNVERIFIED_ACCOUNT",lastObservation:latest,remoteAuthorized:false};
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

 const accountKey='b'.repeat(64),rHead='c'.repeat(40),rId=987,requestId=789,observedAt='2026-12-03T05:23:21.357Z';
 const rRun={...run,id:rId,head_sha:rHead,path:'.github/workflows/ai-approved-actions.yml',event:'issue_comment',actor:{id:357278270},display_title:'ZS stage quota request '+requestId+' ZS_STAGE_D1_QUOTA_V1 '+rHead+' 2026-12-03T05:00Z',created_at:'2026-12-03T05:23:00Z'};
 const qGate={...gate,name:'Verify exact request and observe only account D1 Analytics'};
 const qJob={...job,id:654,run_id:rId,head_sha:rHead,name:'quota',steps:[qGate]};
 const qObs={scope:'stage',accountKey,day:'2026-12-03',observedAt,revision:rHead,requestId,runId:rId,remoteAuthorized:false,state:'MEASURED',rowsRead:1525970,rowsWritten:577};
 const qLog='2026-12-03T05:23:21.9224115Z ZS_STAGE_D1_QUOTA_OBSERVATION '+JSON.stringify(qObs);
 const qArgs={run:rRun,jobs:{total_count:1,jobs:[qJob]},jobId:654,log:qLog,metric};
 const qe=verifyQuotaRequestRun(qArgs);ck(qe?.used===1525970&&qe?.accountKey===accountKey);
 ck(verifyQuotaRequestRun({...qArgs,metric:'d1RowsWritten'})?.used===577);
 for(const bad of [{run:{...rRun,head_sha:head}},{run:{...rRun,actor:{id:1}}},{run:{...rRun,run_attempt:2}},{run:{...rRun,display_title:'ignored'}},{jobs:{total_count:1,jobs:[{...qJob,run_id:123}]}},{log:qLog+'\n'+qLog},{log:qLog.replace('"remoteAuthorized":false','"remoteAuthorized":true')},{log:qLog.replace('"rowsRead":1525970','"rowsRead":-1')},{log:qLog.replace('"requestId":789','"requestId":788')},{log:qLog.replace('"scope":"stage"','"scope":"production"')}])ck(verifyQuotaRequestRun({...qArgs,...bad})===null);
 const {rowsRead,rowsWritten,...rest}=qObs;
 const noDataLog='2026-12-03T05:23:21.9224115Z ZS_STAGE_D1_QUOTA_OBSERVATION '+JSON.stringify({...rest,state:'NO_DATA'});
 const noDataJob={...qJob,conclusion:'failure',steps:[{...qGate,conclusion:'failure'}]};
 ck(verifyQuotaRequestRun({...qArgs,run:{...rRun,conclusion:'failure'},jobs:{total_count:1,jobs:[noDataJob]},log:noDataLog})?.state==='NO_DATA');
 ck(verifyQuotaRequestRun({...qArgs,log:noDataLog})===null);
 ck(selectAdvisory({observations:[qe],metric,now,accountKey}).state==='MEASURED');
 ck(selectAdvisory({observations:[e],metric,now,accountKey}).state==='UNVERIFIED_ACCOUNT');
 ck(selectAdvisory({observations:[qe],metric,now,accountKey:'a'.repeat(64)}).state==='SCOPE_MISMATCH');
 ck(selectAdvisory({observations:[qe,{...qe,observedAt:qe.observedAt+1,accountKey:'c'.repeat(64)}],metric,now}).state==='SCOPE_MISMATCH');

 console.log('PASS shared quota verified evidence: '+count+' cases');
}
module.exports={verifyStageRun,verifyQuotaRequestRun,verifyWorkerRequestRun,verifyObservationBundle,selectAdvisory};
if(require.main===module)selfTest();
