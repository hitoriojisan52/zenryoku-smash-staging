'use strict';
// GEN200: offline candidate. The live job remains disabled.
// Approved exception never represents missing measurements as zero.
const {NAME,INSTANCE,REVISION,WINDOW_MS}=require('./shared-role-isolated-workflow-engine.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5',APPROVAL='7458316307',SERVICE_APPROVAL='7461350109',RECOVERY_APPROVAL='7462365924';
const WORKER='zenryoku-smash-shared-role-isolated',CLASS='SharedRoleIsolatedWorkflow';
const BASE='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/workflows',PATH=BASE+'/'+NAME;
const MAX_STEPS=100,MAX_CALLS=40;
const issued=new WeakSet();
const stop=x=>{throw Error('ISOLATED_WORKFLOW_FIRST_USE_'+x)};
const uint=x=>Number.isSafeInteger(x)&&x>=0;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k.split(',').sort().join(',');
function createPermit({clock=Date.now,recoveryFirstUse=false}={}){
 let used=false;
 return ({account,freeConfirmed,baseline:b,workflow:w}={})=>{
  if(used)stop('REUSE');used=true;
  const t=clock(),day=uint(t)&&t<=8640000000000000?new Date(t).toISOString().slice(0,10):null;
  const fresh=(x)=>{const a=Date.parse(x?.observedAt);return day!==null&&x?.day===day&&Number.isFinite(a)&&new Date(a).toISOString().slice(0,10)===day&&a<=t&&t-a<=300000};
  if(account!==ACCOUNT||freeConfirmed!==true||!fresh(b)||!fresh(w)||b.readOnly!==true||w.readOnly!==true||b.targetPrivateUndeployed!==true)stop('SCOPE');
  const delta=Date.parse(w.observedAt)-Date.parse(b.observedAt);
  if(delta<0||delta>120000)stop('ORDER');
  const d=b.d1,k=b.worker;
  if(!fresh(d)||d.withinReserve!==true||!uint(d.rowsRead)||!uint(d.rowsWritten)||d.rowsRead+50000>=3500000||d.rowsWritten+2000>=70000)stop('D1_RESERVE');
  if(k?.state!=='MEASURED_ESTIMATE'||!uint(k.requests)||k.requests+100>=70000||!fresh({day,observedAt:k.periodEnd})||k.periodStart!==day+'T00:00:00.000Z')stop('WORKER_RESERVE');
  if([b.doInvocations,b.doPeriodic,b.doStorage].some(x=>x?.state!=='NO_DATA'))stop('DO');
  if(w.workflows?.state!=='COMPLETE'||w.workflows.count!==0||w.workflows.fixedNameAbsent!==true||w.workflows.isolatedWorkerAbsent!==true||w.namespaces?.state!=='COMPLETE'||w.namespaces.count!==0)stop('INVENTORY');
  const metricAccepted=recoveryFirstUse===true?w.steps?.measurementMissingAccepted===true&&w.steps.recoveryApproval===RECOVERY_APPROVAL&&w.steps.errorCount===1&&w.steps.approvedCauseVerified===false:w.steps?.approvedCauseVerified===true&&w.steps.firstUseApproval===SERVICE_APPROVAL;
  if(w.steps?.state!=='GRAPHQL_ERROR'||!metricAccepted||w.steps.httpStatus!==200||!Array.isArray(w.steps.causes)||w.steps.causes.length!==1||w.steps.causes[0]!=='SERVICE_UNAVAILABLE'||w.billing?.state!=='ACCESS_DENIED'||w.billing.httpStatus!==403||w.billing.currentStorageProven!==false)stop('METRIC_STATE');
  const permit=Object.freeze({approval:APPROVAL,serviceUnavailableApproval:SERVICE_APPROVAL,...(recoveryFirstUse===true?{recoveryApproval:RECOVERY_APPROVAL,measurementMissingRiskAccepted:true}:{}),mode:'WORKFLOW_FIRST_USE_ONLY',day,observedAt:w.observedAt,usageZeroProven:false,storageHeadroomProven:false,maxSteps:MAX_STEPS,maxCalls:MAX_CALLS,additionalUseAllowed:false});issued.add(permit);return permit;
 };
}
function verifyOutput(raw){
 if(typeof raw!=='string'||Buffer.byteLength(raw)>4096)stop('OUTPUT_SHAPE');
 let x;try{x=JSON.parse(raw)}catch{stop('OUTPUT_SHAPE')}
 if(!exact(x,'calls,checks,counters,postimageVerified,oneShotConsumed,additionalUseAllowed')||x.calls!==34||x.checks!==11||x.postimageVerified!==true||x.oneShotConsumed!==true||x.additionalUseAllowed!==false||!exact(x.counters,'200,403,404,409,429')||[23,7,1,2,1].some((v,i)=>x.counters[[200,403,404,409,429][i]]!==v))stop('OUTPUT');
 return x;
}
// request must be the existing strict envelope/pagination transport.
// All callbacks belong to the reviewed fixed-ID runner; no CLI or retries.
function createDriver({request,proveTarget,arm,readPostimage,clock=Date.now,wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 let used=false;
 return async permit=>{
  if(used)stop('REUSE');used=true;
  if(!permit||!issued.delete(permit))stop('PERMIT_OR_REUSE');
  if(![request,proveTarget,arm,readPostimage,clock,wait].every(x=>typeof x==='function')||permit?.approval!==APPROVAL||permit.serviceUnavailableApproval!==SERVICE_APPROVAL||(permit.recoveryApproval!==undefined&&(permit.recoveryApproval!==RECOVERY_APPROVAL||permit.measurementMissingRiskAccepted!==true))||permit.mode!=='WORKFLOW_FIRST_USE_ONLY'||permit.maxSteps!==MAX_STEPS||permit.maxCalls!==MAX_CALLS||permit.usageZeroProven!==false||permit.additionalUseAllowed!==false)stop('PERMIT');
  const start=clock(),observed=Date.parse(permit.observedAt);
  const fresh=()=>{const t=clock();if(!uint(t)||!uint(start)||!Number.isFinite(observed)||observed>start||t<start||t-start>=WINDOW_MS||t-observed>300000||new Date(t).toISOString().slice(0,10)!==permit.day)stop('DEADLINE')};
  const target=async()=>{fresh();if(await proveTarget()!==true)stop('TARGET');fresh()};
  const call=async(m,u,b)=>{fresh();let r;try{r=await request(m,u,b)}catch{stop('RESULT_UNKNOWN')}fresh();if(!r||typeof r!=='object')stop('RESPONSE');return r};
  await target();
  const rows=await call('GET',BASE+'?page=1&per_page=100');
  if(!Array.isArray(rows)||rows.length!==0)stop('WORKFLOW_EXISTS');
  await target();
  const def=await call('PUT',PATH,{class_name:CLASS,script_name:WORKER,concurrency:{limit:1},limits:{steps:MAX_STEPS},schedules:[]});
  if(!uuid(def.id)||!uuid(def.version_id)||def.name!==NAME||def.class_name!==CLASS||def.script_name!==WORKER||def.is_deleted!==0)stop('DEFINITION_ACK');
  const detail=await call('GET',PATH);
  if(detail.id!==def.id||detail.name!==NAME||detail.class_name!==CLASS||detail.script_name!==WORKER)stop('DEFINITION_READBACK');
  if(detail.schedules!==undefined&&(!Array.isArray(detail.schedules)||detail.schedules.length!==0))stop('DEFINITION_READBACK');
  const counts=detail.instances;
  if(counts!==undefined&&(!counts||typeof counts!=='object'||Array.isArray(counts)||Object.values(counts).some(count=>count!==0)))stop('DEFINITION_READBACK');
  // A sparse summary is valid. Prove emptiness with the complete instance
  // list instead of inferring it from missing status keys.
  const instances=await call('GET',PATH+'/instances?page=1&per_page=100');
  if(!Array.isArray(instances)||instances.length!==0)stop('INSTANCE_EXISTS');
  await target();
  const deadline=start+WINDOW_MS;
  if(await arm({instanceId:INSTANCE,revision:REVISION,deadline})!==true)stop('ARM');
  await target();
  const ack=await call('POST',PATH+'/instances',{instance_id:INSTANCE,params:JSON.stringify({revision:REVISION})});
  if(ack.id!==INSTANCE||ack.workflow_id!==def.id||ack.version_id!==def.version_id||ack.trigger_source!=='api'||!['queued','running','complete'].includes(ack.status))stop('INSTANCE_ACK');
  for(let i=0;i<12;i++){
   const s=await call('GET',PATH+'/instances/'+INSTANCE);
   if(s.versionId!==def.version_id||s.trigger?.source!=='api'||s.schedule!=null||!uint(s.step_count)||s.step_count>MAX_STEPS)stop('STATUS_SCOPE');
   if(s.status==='complete'){
    if(s.error!=null||s.rollback!=null||s.step_count!==36||!exact(s.params,'revision')||s.params.revision!==REVISION)stop('TERMINAL');
    const x=verifyOutput(s.output);
    await target();if(await readPostimage({instanceId:INSTANCE,revision:REVISION,deadline})!==true)stop('POSTIMAGE');await target();
    return {...x,steps:36,workflowId:def.id,workflowVersion:def.version_id,instanceId:INSTANCE};
   }
   if(!['queued','running','waiting'].includes(s.status))stop('TERMINAL_FAILURE');
   if(i<11)await wait(5000);
  }
  stop('TERMINAL_UNKNOWN');
 };
}
module.exports={createPermit,createDriver,verifyOutput};
if(require.main===module){(async()=>{
 const a=require('node:assert/strict'),t=Date.parse('2026-12-06T13:31:40Z'),day='2026-12-06',at=new Date(t-2000).toISOString();
 const fixture=()=>({account:ACCOUNT,freeConfirmed:true,baseline:{day,observedAt:at,readOnly:true,targetPrivateUndeployed:true,d1:{day,observedAt:at,rowsRead:62,rowsWritten:5,withinReserve:true},worker:{state:'MEASURED_ESTIMATE',requests:10,periodStart:day+'T00:00:00.000Z',periodEnd:at},doInvocations:{state:'NO_DATA'},doPeriodic:{state:'NO_DATA'},doStorage:{state:'NO_DATA'}},workflow:{day,observedAt:new Date(t-1000).toISOString(),readOnly:true,workflows:{state:'COMPLETE',count:0,fixedNameAbsent:true,isolatedWorkerAbsent:true},namespaces:{state:'COMPLETE',count:0},steps:{state:'GRAPHQL_ERROR',approvedCauseVerified:true,firstUseApproval:'7461350109',httpStatus:200,causes:['SERVICE_UNAVAILABLE']},billing:{state:'ACCESS_DENIED',httpStatus:403,currentStorageProven:false}}});
 const make=()=>createPermit({clock:()=>t});
 for(const change of [
  x=>delete x.workflow.steps.approvedCauseVerified,
  x=>x.workflow.steps.approvedCauseVerified=false,
  x=>x.workflow.billing.httpStatus=401,
  x=>delete x.workflow.billing.httpStatus
 ]){
  const x=fixture();change(x);a.throws(()=>make()(x),/METRIC_STATE/);
 }
 let p=make();const permit=p(fixture());a.equal(permit.usageZeroProven,false);a.equal(permit.additionalUseAllowed,false);a.throws(()=>p(fixture()),/REUSE/);
 const rejects=[x=>x.account='wrong',x=>x.freeConfirmed=false,x=>x.baseline.targetPrivateUndeployed=false,x=>x.baseline.observedAt=new Date(t-300001).toISOString(),x=>x.baseline.d1.rowsRead=3450000,x=>x.baseline.d1.rowsWritten=68000,x=>x.baseline.worker.requests=69900,x=>x.baseline.worker.state='NO_DATA',x=>x.baseline.doStorage.state='ACCESS_DENIED',x=>x.workflow.workflows.state='INCOMPLETE',x=>x.workflow.workflows.count=1,x=>x.workflow.namespaces.count=1,x=>x.workflow.steps.state='ACCESS_DENIED',x=>x.workflow.steps.state='NO_DATA',x=>x.workflow.billing.state='RATE_LIMIT',x=>x.workflow.billing.state='NO_DATA',x=>x.workflow.observedAt=new Date(t+1).toISOString(),x=>x.workflow.observedAt=new Date(t-3000).toISOString(),x=>delete x.workflow.billing,x=>x.baseline.d1.withinReserve=false];
 for(const mutate of rejects){const x=fixture();mutate(x);p=make();a.throws(()=>p(x),/FIRST_USE/);a.throws(()=>p(fixture()),/REUSE/)}
 const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',v='bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',def={id,version_id:v,name:NAME,class_name:CLASS,script_name:WORKER,is_deleted:0},detail={...def,schedules:[],instances:Object.fromEntries(['complete','errored','paused','queued','rollingBack','running','terminated','waiting','waitingForPause'].map(k=>[k,0]))};
 const output={calls:34,checks:11,counters:{200:23,403:7,404:1,409:2,429:1},postimageVerified:true,oneShotConsumed:true,additionalUseAllowed:false};
 for(const mode of ['ok','existing','lostPut','badDef','scheduled','instanceExists','armFail','lostPost','wrongId','wrongVersion','tooMany','badOutput','postimageFail','timeout','failed']){
  let now=t,armed=0,posts=0,polls=0,puts=0;
  const request=async(m,u,b)=>{
   if(m==='GET'&&u===BASE+'?page=1&per_page=100')return mode==='existing'?[def]:[];
   if(m==='PUT'&&u===PATH){puts++;a.deepEqual(b,{class_name:CLASS,script_name:WORKER,concurrency:{limit:1},limits:{steps:100},schedules:[]});if(mode==='lostPut')throw Error('lost');return mode==='badDef'?{...def,script_name:'wrong'}:def}
   if(m==='GET'&&u===PATH)return mode==='scheduled'?{...detail,schedules:[{}]}:{...def,instances:{complete:0}};
   if(m==='GET'&&u===PATH+'/instances?page=1&per_page=100')return mode==='instanceExists'?[{id:INSTANCE}]:[];
   if(m==='POST'&&u===PATH+'/instances'){posts++;a.equal(armed,1);a.deepEqual(b,{instance_id:INSTANCE,params:JSON.stringify({revision:REVISION})});if(mode==='lostPost')throw Error('lost');return {id:mode==='wrongId'?'wrong':INSTANCE,workflow_id:id,version_id:v,trigger_source:'api',status:'queued'}}
   a.equal(m,'GET');a.equal(u,PATH+'/instances/'+INSTANCE);polls++;
   return {versionId:mode==='wrongVersion'?id:v,trigger:{source:'api'},status:mode==='failed'?'errored':mode==='timeout'||polls===1?'running':'complete',step_count:mode==='tooMany'?101:36,params:{revision:REVISION},output:JSON.stringify(mode==='badOutput'?{...output,calls:35}:output)};
  };
  const run=createDriver({request,proveTarget:async()=>true,arm:async x=>{armed++;a.deepEqual(x,{instanceId:INSTANCE,revision:REVISION,deadline:t+120000});return mode!=='armFail'},readPostimage:async()=>mode!=='postimageFail',clock:()=>now,wait:async ms=>{now+=ms}});
  const single=make()(fixture());
  if(mode==='ok'){const r=await run(single);a.equal(r.calls,34);a.equal(r.steps,36);a.equal(r.additionalUseAllowed,false);a.equal(polls,2)}else await a.rejects(run(single),/FIRST_USE/);
  await a.rejects(run(single),/REUSE/);a.ok(puts<=1&&posts<=1&&polls<=12);
  if(['existing','lostPut','badDef','scheduled','instanceExists','armFail'].includes(mode))a.equal(posts,0);
 }
 console.log('GEN200 Workflow first-use permit and REST contract PASS: 24 rejected evidence cases, 14 failed REST scenarios, no remote calls');
})().catch(()=>{console.error('GEN200_WORKFLOW_FIRST_USE_TEST_FAILED');process.exitCode=1})}
