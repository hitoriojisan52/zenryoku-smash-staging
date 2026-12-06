'use strict';
const {reconcileUnusedTarget}=require('../scripts/shared-role-isolated-reconcile-readonly.cjs');
const {observeWorkflow}=require('../scripts/shared-role-isolated-workflow-readiness.cjs');
const {safeInitError}=require('../scripts/shared-role-isolated-safe-error.cjs');
const account='5817f07a73dbb56011012074ce1b11c5',now=Date.parse('2026-12-06T17:40:45Z'),day='2026-12-06',observedAt=new Date(now).toISOString();
const eq=(a,b,k)=>{if(a!==b)throw Error(k+': '+a+' != '+b)};
const base=()=>({day,observedAt,readOnly:true,targetPrivateUndeployed:true,d1:{day,observedAt,withinReserve:true,rowsRead:2399,rowsWritten:5},worker:{state:'MEASURED_ESTIMATE',requests:11,periodStart:day+'T00:00:00.000Z',periodEnd:observedAt},doInvocations:{state:'NO_DATA'},doPeriodic:{state:'NO_DATA'},doStorage:{state:'NO_DATA'}});
const observation=()=>({day,observedAt,readOnly:true,deploymentAllowed:false,workflows:{state:'COMPLETE',count:0,fixedNameAbsent:true,isolatedWorkerAbsent:true},namespaces:{state:'COMPLETE',count:0},steps:{state:'GRAPHQL_ERROR',causes:['SERVICE_UNAVAILABLE']},serviceUnavailableMatches:false});
const response=(body,status=200)=>({status,ok:status>=200&&status<300,redirected:false,json:async()=>body});
async function tests(){
 let n=0;
 for(const code of ['ISOLATED_WORKFLOW_FIRST_USE_METRIC_STATE','ISOLATED_WORKFLOW_FIRST_USE_DO','ISOLATED_RUNTIME_AUDIT_TARGET','ISOLATED_WORKFLOW_READINESS_STALE','ISOLATED_INIT_DISPATCH_HISTORY','ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA']){
  eq(safeInitError(Error(code)),code,code);n++;
 }
 for(const code of ['ISOLATED_WORKFLOW_FIRST_USE_SECRET_KEY','ISOLATED_RUNTIME_AUDIT_PRIVATE_ACCOUNT','provider body private','ISOLATED_WORKFLOW_READINESS_STALE extra']){
  eq(safeInitError(Error(code)),'ISOLATED_INIT_UNKNOWN_RECONCILE',code);n++;
 }
 for(const [label,adjust,want,calls] of [
 ['unused',()=>{},'UNUSED_TARGET_OBSERVED',2],['schema exists',()=>{},'SCHEMA_EXISTS',2],['version exists',()=>{},'VERSION_EXISTS',1],['incomplete',()=>{},'VERSION_INCOMPLETE',1],['auth',()=>{},'VERSION_ACCESS_DENIED',1],['rate',()=>{},'VERSION_RATE_LIMIT',1],['schema error',()=>{},'SCHEMA_ACCESS_DENIED',2],['schema write',()=>{},'SCHEMA_UNKNOWN',2],['schema metadata',()=>{},'SCHEMA_UNKNOWN',2],
 ['budget',a=>a.baseline.d1.rowsRead=3450000,'QUOTA',0],['worker budget',a=>a.baseline.worker.requests=69900,'QUOTA',0],['worker missing',a=>a.baseline.worker.state='NO_DATA','QUOTA',0],['stale',a=>a.baseline.observedAt=new Date(now-300001).toISOString(),'SCOPE_OR_STALE',0],['deployed',a=>a.baseline.targetPrivateUndeployed=false,'SCOPE_OR_STALE',0],['other account',a=>a.account='wrong','SCOPE',0],['DO unknown',a=>a.baseline.doStorage.state='UNKNOWN','DO_NOT_EMPTY_OR_UNKNOWN',0],['workflow exists',a=>a.workflow.workflows.count=1,'INVENTORY_NOT_EMPTY_OR_UNKNOWN',0],['mixed auth',a=>a.workflow.steps.causes.push('AUTH_OR_PERMISSION'),'PROTECTED_DIAGNOSTIC_ERROR',0],['partial',a=>a.workflow.steps.state='PARTIAL_RESPONSE','PROTECTED_DIAGNOSTIC_ERROR',0]
 ]){
  const seen=[];const a={account,token:'a'.repeat(40),baseline:base(),workflow:observation(),clock:()=>now,fetcher:async(url,o)=>{
   seen.push(url);
   if(url.includes('/versions?')){eq(o.method,'GET',label);const rows=label==='version exists'?[{id:'fixture'}]:[];return response({success:true,errors:null,result:rows,result_info:{page:1,per_page:100,count:rows.length,total_count:label==='incomplete'?1:rows.length}},label==='auth'?403:label==='rate'?429:200)}
   eq(o.method,'POST',label);const q=JSON.parse(o.body);eq(q.sql.startsWith('SELECT COUNT(*) AS n FROM sqlite_master'),true,label);eq(q.params.length,0,label);
   return response({success:true,errors:[],result:[{success:true,results:[{n:label==='schema exists'?4:0}],meta:{rows_read:label==='schema metadata'?null:5,rows_written:label==='schema write'?1:0}}]},label==='schema error'?403:200)
  }};
  adjust(a);const z=await reconcileUnusedTarget(a);eq(z.state,want,label);eq(seen.length,calls,label);eq(z.deploymentAllowed,false,label);eq(z.retryAllowed,false,label);n++;
 }
 for(const [label,body,match] of [['service',{data:null,errors:[{message:'Service unavailable'}]},true],['generic',{data:null,errors:[{message:'Internal server error'}]},false],['partial',{data:{},errors:[{message:'Service unavailable'}]},false],['auth',{data:null,errors:[{message:'Unauthorized'}]},false],['empty',{data:{viewer:{accounts:[{workflowsAdaptiveGroups:[]}]}}},false]]){
  let calls=0;const x=await observeWorkflow({account,token:'a'.repeat(40),clock:()=>now,reconcileOnly:true,fetcher:async(url,o)=>{
   calls++;if(url.includes('/workflows?page=')||url.includes('/namespaces?'))return response({success:true,errors:[],result:[],result_info:{page:1,per_page:100,count:0,total_count:0}});
   if(url.endsWith('/graphql'))return response(body);throw Error('unexpected provider request')
  }});eq(calls,3,label);eq(x.serviceUnavailableMatches,match,label);eq(x.billing,undefined,label);eq(x.deploymentAllowed,false,label);eq(x.steps.approvedCauseVerified===true,false,label);n++;
 }
 // GEN222: identify which unchanged predicate rejected the measurement, never
 // output raw upstream fields, and never produce a live permit in reconcile mode.
 const service={message:'Service unavailable'};
 for(const [label,body,status,reason] of [
  ['eligible',{data:null,errors:[service]},200,'ELIGIBLE'],
  ['partial',{data:{viewer:{}},errors:[service]},200,'PARTIAL_DATA'],
  ['multiple',{data:null,errors:[service,service]},200,'ERROR_COUNT'],
  ['empty',{data:{viewer:{accounts:[{workflowsAdaptiveGroups:[]}]}}},200,'PARTIAL_DATA'],
  ['malformed envelope',null,200,'HTTP_OR_ENVELOPE'],
  ['message shape',{errors:[{message:'timeout '+'x'.repeat(501)}]},200,'MESSAGE_SHAPE'],
  ['category',{errors:[{message:'permission denied'}]},200,'ERROR_CATEGORY'],
  ['extension shape',{errors:[{...service,extensions:[]}]},200,'EXTENSIONS_SHAPE'],
  ['unknown string code',{errors:[{...service,code:'PRIVATE_TEST_CODE'}]},200,'CODE'],
  ['conflicting code',{errors:[{...service,code:500,extensions:{code:503}}]},200,'CODE'],
  ['wrong path',{errors:[{...service,path:['PRIVATE_TEST_PATH']}]},200,'PATH'],
  ['competing',{errors:[{message:'service unavailable: invalid schema'}]},200,'COMPETING_SIGNAL'],
  ['wording',{errors:[{message:'PRIVATE_TEST_MESSAGE, try again later'}]},200,'WORDING'],
  ['transport',{},403,'TRANSPORT']
 ]){
  let calls=0;const x=await observeWorkflow({account,token:'a'.repeat(40),clock:()=>now,reconcileOnly:true,fetcher:async(url,o)=>{
   calls++;if(url.includes('/workflows?page=')||url.includes('/namespaces?'))return response({success:true,errors:[],result:[],result_info:{page:1,per_page:100,count:0,total_count:0}});
   if(url.endsWith('/graphql'))return response(body,status);throw Error('unexpected provider request')
  }});
  eq(calls,3,label);eq(x.recoveryMeasurementDiagnostic,reason,label);eq(x.billing,undefined,label);
  eq(x.deploymentAllowed,false,label);eq(x.steps.measurementMissingAccepted===true,false,label);
  eq(JSON.stringify(x).includes('PRIVATE_TEST_'),false,label);n++;
 }
 return n;
}
module.exports={tests};
if(require.main===module)tests().then(n=>console.log('GEN216 readonly reconciliation '+n+'/'+n+' PASS')).catch(e=>{console.error(e);process.exitCode=1});