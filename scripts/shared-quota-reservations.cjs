'use strict';
// Planning only. Estimates must come from verified, exact-account records;
// this reducer never authorizes a deployment or treats an unknown as zero.
function reconcileReservations({observation,queue,estimates,unreflected,normalReserve,now,accountKey,metric}={}){
 const invalid=reason=>({state:'FORECAST_UNKNOWN',reason,complete:false,remoteAuthorized:false});
 const count=x=>Number.isSafeInteger(x)&&x>=0;
 const positive=x=>Number.isSafeInteger(x)&&x>0;
 const time=x=>count(x)&&x<=now&&now-x<=300000&&new Date(x).toISOString().slice(0,10)===day;
 if(!count(now)||now>8640000000000000||typeof accountKey!=='string'||!/^[a-f0-9]{64}$/.test(accountKey)||!['d1RowsRead','d1RowsWritten','workerRequests'].includes(metric))return invalid('SCOPE');
 const day=new Date(now).toISOString().slice(0,10);
 if(!observation||observation.state!=='MEASURED'||observation.scope!=='stage'||observation.metric!==metric||observation.accountKey!==accountKey||observation.day!==day||!time(observation.observedAt)||!count(observation.used)||observation.remoteAuthorized!==false)return invalid('OBSERVATION');
 const queueAt=Date.parse(queue?.observedAt);
 if(!queue||queue.state!=='OBSERVED'||queue.scope!=='stage'||queue.group!=='app-native-business-stage'||queue.remoteAuthorized!==false||!time(queueAt)||queueAt>observation.observedAt||String(queue.runId)!==observation.runId||queue.activeRunId!==queue.runId||!Array.isArray(queue.pending)||queue.pendingCount!==queue.pending.length||queue.pending.length>100)return invalid('QUEUE');
 const key=x=>x.runId+':'+(x.jobId??'run');
 if(queue.pending.some(x=>!positive(x?.runId)||x.runId===queue.runId||(x.jobId!=null&&!positive(x.jobId)))||new Set(queue.pending.map(key)).size!==queue.pending.length)return invalid('QUEUE');
 if(!Array.isArray(estimates)||estimates.length!==queue.pending.length||estimates.some(x=>!x||!positive(x.runId)||(x.jobId!=null&&!positive(x.jobId)))||new Set(estimates.map(key)).size!==estimates.length)return invalid('ESTIMATE_INVENTORY');
 const exact=x=>x&&x.scope==='stage'&&x.metric===metric&&x.accountKey===accountKey&&x.day===day&&time(x.observedAt)&&x.verified===true&&count(x.amount)&&typeof x.evidenceRef==='string'&&x.evidenceRef.length>0&&x.evidenceRef.length<=300;
 // Explicit zero is valid only for a verified bound proving no usage; not a missing estimate.
 if(estimates.some(x=>!exact(x)||!queue.pending.some(y=>key(y)===key(x))))return invalid('ESTIMATE_SCOPE');
 if(!exact(unreflected)||unreflected.observedAt<observation.observedAt||!exact(normalReserve))return invalid('UNREFLECTED_OR_NORMAL');
 const parallel=estimates.reduce((n,x)=>n+x.amount,0);
 if(!count(parallel)||!count(parallel+unreflected.amount+normalReserve.amount))return invalid('OVERFLOW');
 return {state:'RECONCILED_ADVISORY',complete:true,scope:'stage',metric,day,observedAt:now,accountKey,parallel,unreflected:unreflected.amount,normalReserve:normalReserve.amount,remoteAuthorized:false};
}
function selfTest(){
 const assert=require('node:assert/strict'),now=Date.parse('2026-12-03T05:23:30Z'),day='2026-12-03',accountKey='a'.repeat(64),metric='d1RowsRead';
 const common={scope:'stage',metric,day,accountKey,observedAt:now-500,verified:true,evidenceRef:'fixture-bound'};
 const observation={...common,state:'MEASURED',observedAt:now-1000,used:1525970,runId:'123',remoteAuthorized:false};
 const queue={state:'OBSERVED',scope:'stage',group:'app-native-business-stage',observedAt:new Date(now-1100).toISOString(),runId:123,activeRunId:123,pendingCount:2,pending:[{runId:456},{runId:789,jobId:999}],remoteAuthorized:false};
 const estimates=[{...common,runId:456,amount:250000},{...common,runId:789,jobId:999,amount:100000}];
 const unreflected={...common,amount:2000},normalReserve={...common,amount:500000};
 const input={observation,queue,estimates,unreflected,normalReserve,now,accountKey,metric};
 let n=0;const ck=v=>{assert.ok(v);n++};
 const r=reconcileReservations(input);ck(r.complete&&r.parallel===350000&&r.unreflected===2000&&r.normalReserve===500000&&!r.remoteAuthorized);
 for(const change of [{observation:null},{observation:{...observation,accountKey:'b'.repeat(64)}},{observation:{...observation,observedAt:now-300001}},{queue:{...queue,state:'UNAVAILABLE'}},{queue:{...queue,pendingCount:3}},{queue:{...queue,runId:124}},{queue:{...queue,pending:[{runId:456},{runId:456}]}},{estimates:[estimates[0]]},{estimates:[estimates[0],null]},{estimates:[estimates[0],estimates[0]]},{estimates:[estimates[0],{...estimates[1],amount:null}]},{estimates:[estimates[0],{...estimates[1],verified:false}]},{estimates:[estimates[0],{...estimates[1],accountKey:'b'.repeat(64)}]},{estimates:[estimates[0],{...estimates[1],runId:888}]},{unreflected:null},{unreflected:{...unreflected,amount:0,verified:false}},{normalReserve:null},{normalReserve:{...normalReserve,amount:-1}},{estimates:[{...estimates[0],amount:Number.MAX_SAFE_INTEGER},estimates[1]]}]){
  const q=reconcileReservations({...input,...change});ck(!q.complete&&q.state==='FORECAST_UNKNOWN'&&!q.remoteAuthorized);
 }
 ck(reconcileReservations({...input,queue:{...queue,pendingCount:0,pending:[]},estimates:[]}).parallel===0);
 console.log('PASS shared quota reservation reconciliation: '+n+' cases');
}
module.exports={reconcileReservations};
if(require.main===module)selfTest();
