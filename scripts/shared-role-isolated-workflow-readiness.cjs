'use strict';
// Read-only evidence collection. No workflow/instance creation or permission
// expansion. No provider response bodies or unrelated account data in logs.
const {audit}=require('./shared-role-isolated-runtime-audit.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5',REPO='hitoriojisan52/zenryoku-smash-staging';
const WORKER='zenryoku-smash-shared-role-isolated',NAME='zs-shared-role-isolated-first-use',BASE='https://api.cloudflare.com/client/v4';
const stop=x=>{throw Error('ISOLATED_WORKFLOW_READINESS_'+x)};
const uint=x=>Number.isSafeInteger(x)&&x>=0;
const emptyErrors=x=>x===undefined||Array.isArray(x)&&x.length===0;
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const STEP_QUERY='query WorkflowReadiness($accountTag:string!,$start:Time!,$end:Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { workflowsAdaptiveGroups(limit:1,filter:{datetimeHour_geq:$start,datetimeHour_leq:$end,eventType:"STEP_START"}) { count } } } }';
// Read-only provider metadata. Never print provider messages or treat
// a disabled dataset as zero usage; the existing live gate stays closed.
const SETTINGS_QUERY='query WorkflowDatasetAvailability($accountTag:string!) { viewer { accounts(filter:{accountTag:$accountTag}) { settings { workflowsAdaptiveGroups { enabled } } } } }';
// GEN248: discover the actual dataset entitlement and query limits first.
// This is diagnostic evidence only; it never supplies a first-use permit.
const LIMITS_QUERY='query WorkflowDatasetLimits($accountTag:string!) { viewer { accounts(filter:{accountTag:$accountTag}) { settings { workflowsAdaptiveGroups { enabled availableFields maxDuration maxNumberOfFields maxPageSize notOlderThan } } } } }';
function datasetLimits(b,seconds){
 if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))return {state:'GRAPHQL_ERROR'};
 const a=b?.data?.viewer?.accounts,x=a?.[0]?.settings?.workflowsAdaptiveGroups;
 if(!Array.isArray(a)||a.length!==1||typeof x?.enabled!=='boolean')return {state:'UNKNOWN'};
 if(!x.enabled)return {state:'DISABLED'};
 const keys=['maxDuration','maxNumberOfFields','maxPageSize','notOlderThan'];
 if(keys.some(k=>!uint(x[k]))||!Array.isArray(x.availableFields)||x.availableFields.length>2048||x.availableFields.some(k=>typeof k!=='string'||k.length>256))return {state:'UNKNOWN'};
 const countAvailable=x.availableFields.includes('count');
 const withinDuration=seconds<=x.maxDuration,withinRetention=seconds<=x.notOlderThan;
 const selectionAllowed=x.maxNumberOfFields>=1&&x.maxPageSize>=1&&countAvailable;
 return {state:'ENABLED',countAvailable,withinDuration,withinRetention,selectionAllowed,requestedSeconds:seconds,maxDuration:x.maxDuration,maxNumberOfFields:x.maxNumberOfFields,maxPageSize:x.maxPageSize,notOlderThan:x.notOlderThan,queryEligible:withinDuration&&withinRetention&&selectionAllowed};
}
// Fixed enums only, no provider text/code values, account IDs or credentials.
function diagnosticCodeShape(b){
 if(!Array.isArray(b?.errors)||b.errors.length!==1||!b.errors[0]||typeof b.errors[0]!=='object')return {state:'NOT_SINGLE_ERROR'};
 const e=b.errors[0],top=e.code,ext=e.extensions?.code;
 const shape=x=>x==null?'ABSENT':typeof x==='number'?'NUMBER':typeof x==='string'?'STRING':'OTHER';
 const known=new Set([500,503,'500','503','INTERNAL_SERVER_ERROR','SERVICE_UNAVAILABLE']);
 return {state:'SINGLE_ERROR',topShape:shape(top),extensionShape:shape(ext),topKnown:top!=null&&known.has(top),extensionKnown:ext!=null&&known.has(ext),agreement:top==null||ext==null?'NOT_APPLICABLE':(typeof top==='number'||typeof top==='string')&&(typeof ext==='number'||typeof ext==='string')?String(top)===String(ext)?'SAME':'DIFFERENT':'UNKNOWN'};
}
function errorCause(e){
 const m=e.message.trim().toLowerCase(),p=e.path,code=e.extensions?.code??e.code;
 const target=Array.isArray(p)&&p.length===4&&p[0]==='viewer'&&p[1]==='accounts'&&(p[2]===0||p[2]==='0')&&p[3]==='workflowsAdaptiveGroups';
 if(code===401||['UNAUTHENTICATED','UNAUTHORIZED','FORBIDDEN','PERMISSION_DENIED','ACCESS_DENIED'].includes(code)||/unauthori[sz]ed|not authorized|not authorised|authentication|invalid token|expired token|permission denied/.test(m))return 'AUTH_OR_PERMISSION';
 if(code===429||code==='budget'||/rate limit|rate limiter|too many queries|too many nodes|excessive resources/.test(m))return 'RATE_OR_RESOURCE_LIMIT';
 if(/internal server error|try again later|temporarily unavailable|service unavailable|timeout|timed out/.test(m))return 'SERVICE_UNAVAILABLE';
 if(/unknown field|error parsing args|query contains error|cannot query field|syntax error|must have selections|must have no selections/.test(m))return 'QUERY_SCHEMA';
 if(/cannot request data older|query time range is too large|number of fields|limit must be positive/.test(m))return 'QUERY_LIMIT';
 if(target&&/^does not have access to the path\b/.test(m))return 'DATASET_ACCESS_PATH';
 if(code===403)return 'AUTH_OR_PERMISSION';
 return 'UNKNOWN';
}
// GEN213: exact, conservative classifier for the newly approved first-use case.
// Never infer this from the broad diagnostic cause alone or a previous run.
function approvedServiceUnavailable(b,httpStatus){
 if(httpStatus!==200||!b||typeof b!=='object'||Array.isArray(b)||b.data!=null||!Array.isArray(b.errors)||b.errors.length<1||b.errors.length>10)return false;
 // Generic internal errors and code 500 are not a proven service outage.
 const messages=new Set(['unable to execute query, please try again later','service unavailable','temporarily unavailable','service temporarily unavailable']);
 const codes=new Set([503,'503','SERVICE_UNAVAILABLE']);
 return b.errors.every(e=>{
  if(!e||typeof e!=='object'||Array.isArray(e)||typeof e.message!=='string'||!messages.has(e.message.trim().toLowerCase().replace(/\.$/,'')))return false;
  if(e.extensions!=null&&(typeof e.extensions!=='object'||Array.isArray(e.extensions)))return false;
  if([e.code,e.extensions?.code].some(c=>c!=null&&!codes.has(c)))return false;
  if(e.path!=null&&!(Array.isArray(e.path)&&e.path.length===4&&e.path[0]==='viewer'&&e.path[1]==='accounts'&&(e.path[2]===0||e.path[2]==='0')&&e.path[3]==='workflowsAdaptiveGroups'))return false;
  return true;
 });
}
// GEN218: the additional approval is measurement-missing risk, not an outage proof.
// Single full error only, no unknown code/path, no competing error categories.
function recoveryMeasurementReason(b,httpStatus){
 if(httpStatus!==200||!b||typeof b!=='object'||Array.isArray(b))return 'HTTP_OR_ENVELOPE';
 if(b.data!=null)return 'PARTIAL_DATA';
 if(!Array.isArray(b.errors)||b.errors.length!==1)return 'ERROR_COUNT';
 const e=b.errors[0];
 if(!e||typeof e!=='object'||Array.isArray(e)||typeof e.message!=='string'||e.message.length>500)return 'MESSAGE_SHAPE';
 if(errorCause(e)!=='SERVICE_UNAVAILABLE')return 'ERROR_CATEGORY';
 if(e.extensions!=null&&(typeof e.extensions!=='object'||Array.isArray(e.extensions)))return 'EXTENSIONS_SHAPE';
 const codes=[e.code,e.extensions?.code].filter(c=>c!=null);
 const known=new Set([500,503,'500','503','INTERNAL_SERVER_ERROR','SERVICE_UNAVAILABLE']);
 if(codes.some(c=>!known.has(c))||codes.length===2&&String(codes[0])!==String(codes[1]))return 'CODE';
 if(e.path!=null&&!(Array.isArray(e.path)&&e.path.length===4&&e.path[0]==='viewer'&&e.path[1]==='accounts'&&(e.path[2]===0||e.path[2]==='0')&&e.path[3]==='workflowsAdaptiveGroups'))return 'PATH';
 const m=e.message.trim().toLowerCase();
 // Reject explicit competing signals even when a service phrase is present.
 if(/auth|permission|forbidden|denied|token|credential|api[ -]?key|rate|limit|budget|quota|too many|excessive|schema|syntax|unknown|invalid|malformed|not found|unsupported|access|cannot query|query contains error|error parsing|must have|cannot request/.test(m))return 'COMPETING_SIGNAL';
 // Recognize bounded service wording rather than the exact old four strings.
 // Arbitrary additional text is not accepted as proof or as a missing-metric case.
 return /^(?:(?:internal (?:server )?error|(?:service )?(?:temporarily )?unavailable|(?:request |query |upstream |service )?(?:timeout|timed out)|unable to execute query)(?:[.,:; -]+(?:please )?try again later)?|(?:please )?try again later)[.!]?$/.test(m)?'ELIGIBLE':'WORDING';
}
function recoveryMeasurementMissing(b,httpStatus){return recoveryMeasurementReason(b,httpStatus)==='ELIGIBLE'}
function parseSettings(b){
 if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))return {state:'GRAPHQL_ERROR'};
 const a=b?.data?.viewer?.accounts;
 if(!Array.isArray(a)||a.length!==1||typeof a[0]?.settings?.workflowsAdaptiveGroups?.enabled!=='boolean')return {state:'UNKNOWN'};
 return {state:a[0].settings.workflowsAdaptiveGroups.enabled?'ENABLED':'DISABLED'};
}
function parseSteps(b){
 const errors=b?.errors;
 if(!emptyErrors(errors)&&errors!==null){
  if(!Array.isArray(errors)||errors.length>10||errors.some(x=>!x||typeof x.message!=='string'||!x.message.trim()))return {state:'INVALID_RESPONSE'};
  // Report bounded metadata only. The original GEN199 record has no
  // provider error details from which to establish an approved cause.
  const providerCodes=[...new Set(errors.map(x=>x.extensions?.code??x.code).filter(x=>uint(x)&&x<=999999))];
  return {state:b.data==null?'GRAPHQL_ERROR':'PARTIAL_RESPONSE',errorCount:errors.length,providerCodes,causes:[...new Set(errors.map(errorCause))],approvedCauseVerified:false};
 }
 const a=b?.data?.viewer?.accounts,r=a?.[0]?.workflowsAdaptiveGroups;
 if(!Array.isArray(a)||a.length!==1||!Array.isArray(r)||r.length>1)return {state:'UNKNOWN'};
 if(!r.length)return {state:'NO_DATA'};
 if(!uint(r[0]?.count))return {state:'UNKNOWN'};
 return {state:'MEASURED_ESTIMATE',stepStarts:r[0].count,withinReserve:r[0].count+100<2100,billingExact:false};
}
function parseBilling(b,day){
 if(b?.success!==true||!emptyErrors(b.errors)||!Array.isArray(b.result)||b.result.length>2000)return {state:'UNKNOWN'};
 const rows=b.result;
 if(rows.some(x=>x?.BillingAccountId!==ACCOUNT||x.ChargeCategory!=='Usage'))return {state:'UNKNOWN'};
 // Metric names/IDs/units are public catalog metadata. Never log account
 // names, other usage, descriptions, subscription IDs, or upstream messages.
 const relevant=rows.filter(x=>/workflow/i.test(String(x.x_BillableMetricId||'')+' '+String(x.x_BillableMetricName||'')));
 if(!relevant.length)return {state:'NO_DATA',currentStorageProven:false};
 const metrics=[];
 for(const x of relevant){
  const id=x.x_BillableMetricId,name=x.x_BillableMetricName,unit=x.ConsumedUnit,n=x.ConsumedQuantity;
  if(typeof id!=='string'||!/^[a-zA-Z0-9_.-]{1,100}$/.test(id)||typeof name!=='string'||!/^[a-zA-Z0-9 _().-]{1,100}$/.test(name)||typeof unit!=='string'||!/^[a-zA-Z0-9 _./()-]{1,40}$/.test(unit)||typeof n!=='number'||!Number.isFinite(n)||n<0||!String(x.ChargePeriodStart||'').startsWith(day+'T'))return {state:'UNKNOWN',currentStorageProven:false};
  metrics.push({id,name,unit,quantity:n});
 }
 return {state:'METERED_RECORDS',metrics,currentStorageProven:false};
}
async function observeWorkflow({account,token,fetcher=fetch,clock=Date.now,firstUseServiceUnavailable=false,reconcileOnly=false,recoveryFirstUse=false,settingsDiagnosticOnly=false}={}){
 if(account!==ACCOUNT||typeof token!=='string'||!/^\S{20,500}$/.test(token)||reconcileOnly===true&&firstUseServiceUnavailable===true||recoveryFirstUse===true&&firstUseServiceUnavailable!==true||settingsDiagnosticOnly===true&&(firstUseServiceUnavailable||recoveryFirstUse||reconcileOnly))stop('CONFIG');
 const now=clock();if(!uint(now)||now>8640000000000000)stop('CLOCK');
 const end=new Date(now).toISOString(),day=end.slice(0,10),start=day+'T00:00:00.000Z';
 const request=async(path,query)=>{
  let r,b;try{r=await fetcher(BASE+path,{method:query?'POST':'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json',...(query?{'content-type':'application/json'}:{})},...(query?{body:JSON.stringify(query)}:{}),signal:AbortSignal.timeout(15000)});}catch{return {state:'UNAVAILABLE'}}
  if(r?.redirected!==false)return {state:'INVALID_RESPONSE'};
  if(r.status===401)return {state:'AUTHENTICATION_FAILED',httpStatus:401};
  if(r.status===403)return {state:'ACCESS_DENIED',httpStatus:403};
  if(r?.status===429)return {state:'RATE_LIMIT'};
  if(r?.redirected!==false||r?.ok!==true)return {state:'HTTP_ERROR',status:Number.isInteger(r?.status)?r.status:null};
  try{b=await r.json()}catch{return {state:'INVALID_RESPONSE'}}
  return {state:'OK',body:b,httpStatus:r.status};
 };
 if(settingsDiagnosticOnly===true){
  const seconds=Math.ceil((now-Date.parse(start))/1000);
  const r=await request('/graphql',{query:LIMITS_QUERY,variables:{accountTag:account}});
  const limits=r.state==='OK'?datasetLimits(r.body,seconds):{state:r.state};
  const result={day,observedAt:end,diagnostic:'DATASET_LIMITS_FIRST',limits,graphQLCalls:1,readOnly:true,usageZeroProven:false,accountUpperBoundProven:false,deploymentAllowed:false,retryAllowed:false};
  const fresh=()=>{const t=clock();return uint(t)&&t>=now&&t-now<=120000&&new Date(t).toISOString().slice(0,10)===day};
  if(!fresh())return {...result,state:'STALE'};
  if(limits.queryEligible!==true)return {...result,state:'SETTINGS_STOP'};
  const a=await request('/graphql',{query:STEP_QUERY,variables:{accountTag:account,start,end}});
  if(!fresh())return {...result,graphQLCalls:2,state:'STALE'};
  const steps=a.state==='OK'?{...parseSteps(a.body),httpStatus:a.httpStatus}:a;
  return {...result,graphQLCalls:2,state:'OBSERVED',steps,...(a.state==='OK'&&steps.state==='GRAPHQL_ERROR'?{recoveryMeasurementDiagnostic:recoveryMeasurementReason(a.body,a.httpStatus),codeShape:diagnosticCodeShape(a.body)}:{})};
 }
 async function list(path,kind){
  const r=await request('/accounts/'+account+path+'?page=1&per_page=100');
  if(r.state!=='OK')return {state:r.state};
  const b=r.body,rows=b?.result,i=b?.result_info;
  if(b?.success!==true||!emptyErrors(b.errors)&&!(kind==='DO'&&b.errors===null)||!Array.isArray(rows)||rows.length>100||!i||i.page!==1||i.per_page!==100||i.count!==rows.length||i.total_count!==rows.length)return {state:'INCOMPLETE',observedCount:Array.isArray(rows)?Math.min(rows.length,101):null};
  if(kind==='WORKFLOW'&&(rows.some(x=>!uuid(x?.id)||typeof x?.name!=='string'||!x.name||typeof x?.script_name!=='string')||new Set(rows.map(x=>x.id)).size!==rows.length||new Set(rows.map(x=>x.name)).size!==rows.length))return {state:'UNKNOWN'};
  if(kind==='DO'&&(rows.some(x=>typeof x?.id!=='string'||!(/^[a-f0-9]{32}$/.test(x.id)||uuid(x.id)))||new Set(rows.map(x=>x.id)).size!==rows.length))return {state:'UNKNOWN'};
  return {state:'COMPLETE',count:rows.length,...(kind==='WORKFLOW'?{fixedNameAbsent:!rows.some(x=>x.name===NAME),isolatedWorkerAbsent:!rows.some(x=>x.script_name===WORKER)}:{})};
 }
 const blocked=x=>['AUTHENTICATION_FAILED','ACCESS_DENIED','RATE_LIMIT','UNAVAILABLE','HTTP_ERROR','INVALID_RESPONSE'].includes(x.state);
 const workflows=await list('/workflows','WORKFLOW');
 if(blocked(workflows))return {day,observedAt:end,workflows,readOnly:true,deploymentAllowed:false};
 const namespaces=await list('/workers/durable_objects/namespaces','DO');
 if(blocked(namespaces))return {day,observedAt:end,workflows,namespaces,readOnly:true,deploymentAllowed:false};
 const a=await request('/graphql',{query:STEP_QUERY,variables:{accountTag:account,start,end}});
 const steps=a.state==='OK'?{...parseSteps(a.body),httpStatus:a.httpStatus}:a;
 if(reconcileOnly===true){
  // Diagnostic evidence only, not a permit. No additional Billing request.
  const serviceUnavailableMatches=steps.state==='GRAPHQL_ERROR'&&steps.causes?.length===1&&steps.causes[0]==='SERVICE_UNAVAILABLE'&&approvedServiceUnavailable(a.body,a.httpStatus);
  // Diagnostic enum only. No raw provider message, path, code or new permission.
  const recoveryMeasurementDiagnostic=a.state==='OK'?recoveryMeasurementReason(a.body,a.httpStatus):'TRANSPORT';
  return {day,observedAt:end,workflows,namespaces,steps,serviceUnavailableMatches,recoveryMeasurementDiagnostic,readOnly:true,deploymentAllowed:false};
 }
 if(blocked(steps)||steps.state==='PARTIAL_RESPONSE')return {day,observedAt:end,workflows,namespaces,steps,readOnly:true,deploymentAllowed:false};
 const emptyInventory=workflows.state==='COMPLETE'&&workflows.count===0&&workflows.fixedNameAbsent===true&&workflows.isolatedWorkerAbsent===true&&namespaces.state==='COMPLETE'&&namespaces.count===0;
 const strict=emptyInventory&&steps.state==='GRAPHQL_ERROR'&&steps.causes?.length===1&&steps.causes[0]==='SERVICE_UNAVAILABLE'&&approvedServiceUnavailable(a.body,a.httpStatus);
 const recovery=emptyInventory&&recoveryFirstUse===true&&steps.state==='GRAPHQL_ERROR'&&recoveryMeasurementMissing(a.body,a.httpStatus);
 const firstUseApproved=firstUseServiceUnavailable===true&&(recoveryFirstUse===true?recovery:strict);
 if(firstUseApproved){if(recoveryFirstUse===true){steps.measurementMissingAccepted=true;steps.recoveryApproval='7462365924'}else{steps.approvedCauseVerified=true;steps.firstUseApproval='7461350109'}}
 if(steps.state==='GRAPHQL_ERROR'&&!firstUseApproved&&steps.causes.some(c=>['AUTH_OR_PERMISSION','RATE_OR_RESOURCE_LIMIT','SERVICE_UNAVAILABLE'].includes(c)))return {day,observedAt:end,workflows,namespaces,steps,readOnly:true,deploymentAllowed:false};
 // A rejected first-use observation cannot trigger further diagnostic queries.
 if(firstUseServiceUnavailable===true&&!firstUseApproved)return {day,observedAt:end,workflows,namespaces,steps,readOnly:true,deploymentAllowed:false};
 let datasetAvailability;
 if(steps.state==='GRAPHQL_ERROR'&&!firstUseApproved){
  const settings=await request('/graphql',{query:SETTINGS_QUERY,variables:{accountTag:account}});
  datasetAvailability=settings.state==='OK'?parseSettings(settings.body):{state:settings.state};
  if(blocked(datasetAvailability))return {day,observedAt:end,workflows,namespaces,steps,datasetAvailability,readOnly:true,deploymentAllowed:false};
 }
 // Documented restricted read endpoint. It may not be available under the
 // existing token; absence/denial is NOT zero, and no new scope is requested.
 const b=await request('/accounts/'+account+'/billable/usage?from='+day+'&to='+day);
 const billing=b.state==='OK'?parseBilling(b.body,day):{...b,currentStorageProven:false};
 const after=clock();
 if(!uint(after)||after<now||after-now>120000||new Date(after).toISOString().slice(0,10)!==day)stop('STALE');
 return {day,observedAt:end,workflows,namespaces,steps,...(datasetAvailability?{datasetAvailability}:{}),billing,readOnly:true,freePlanProven:false,storageHeadroomProven:false,deploymentAllowed:false};
}
function assertExecution(e){
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!=='1459765623'||e.GITHUB_ACTOR_ID!=='357278270'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='audit'||e.GITHUB_WORKFLOW_REF!==REPO+'/.github/workflows/shared-role-isolated-workflow-readiness.yml@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==e.GITHUB_SHA||e.ZS_ISOLATED_ACCOUNT_ID!==ACCOUNT)stop('EXECUTION');
}
module.exports={observeWorkflow,parseSteps,parseBilling,assertExecution};
if(require.main===module){
 if(process.argv.length===3&&process.argv[2]==='--offline-test'){
  (async()=>{
   const assert=require('node:assert/strict'),now=Date.parse('2026-12-06T12:00:00Z'),day='2026-12-06',token='a'.repeat(40);
   assert.throws(()=>assertExecution({}),/EXECUTION/);
   assert.deepEqual(parseSteps({errors:{message:'unexpected'}}),{state:'INVALID_RESPONSE'});
   assert.equal(parseSteps({data:{},errors:[{message:'partial'}]}).state,'PARTIAL_RESPONSE');
   const graphFailure=parseSteps({errors:[{message:'private provider message',extensions:{code:123}},{message:'another error',code:'UNAUTHENTICATED'}]});
   assert.deepEqual(graphFailure,{state:'GRAPHQL_ERROR',errorCount:2,providerCodes:[123],causes:['UNKNOWN','AUTH_OR_PERMISSION'],approvedCauseVerified:false});
   assert.equal(errorCause({message:'does not have access to the path sample',path:['viewer','accounts','0','workflowsAdaptiveGroups']}),'DATASET_ACCESS_PATH');
   assert.equal(errorCause({message:'does not have access to the path sample',path:['viewer','accounts','0','other']}),'UNKNOWN');
   assert.equal(errorCause({message:'unknown field workflowsAdaptiveGroups'}),'QUERY_SCHEMA');
   assert.equal(errorCause({message:'not authorized for that account'}),'AUTH_OR_PERMISSION');
   assert.equal(parseSettings({data:{viewer:{accounts:[{settings:{workflowsAdaptiveGroups:{enabled:false}}}]}}}).state,'DISABLED');
   assert.equal(parseSettings({data:{viewer:{accounts:[{settings:{workflowsAdaptiveGroups:{enabled:false}}}]}},errors:[{message:'partial'}]}).state,'GRAPHQL_ERROR');
   assert.equal(parseSettings({data:{viewer:{accounts:[]}}}).state,'UNKNOWN');
   const body=x=>Response.json(x),graph=rows=>body({data:{viewer:{accounts:[{workflowsAdaptiveGroups:rows}]}}});
   for(const mode of ['measured','empty','billingDenied','billingUnauthenticated','workflowDenied','incomplete','existing','graphError','graphAuth','datasetDenied','overReserve']){
    const calls=[];
    const fetcher=async(url,o)=>{
     calls.push([url,o.method]);assert.equal(o.headers.authorization,'Bearer '+token);
     if(url.includes('/workflows?page=')){
      if(mode==='workflowDenied')return new Response(null,{status:403});
      const rows=mode==='existing'?[{id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',name:NAME,script_name:WORKER}]:[];
      return body({success:true,errors:[],result:rows,result_info:{page:1,per_page:100,count:rows.length,total_count:mode==='incomplete'?rows.length+1:rows.length}});
     }
     if(url.includes('/workers/durable_objects/namespaces?'))return body({success:true,errors:[],result:[],result_info:{page:1,per_page:100,count:0,total_count:0}});
     if(url===BASE+'/graphql'){
      assert.equal(o.method,'POST');
      const query=JSON.parse(o.body).query;
      if(query===SETTINGS_QUERY){
       assert.ok(['graphError','datasetDenied'].includes(mode));
       if(mode==='datasetDenied')return new Response(null,{status:403});
       return body({data:{viewer:{accounts:[{settings:{workflowsAdaptiveGroups:{enabled:false}}}]}}});
      }
      assert.equal(query,STEP_QUERY);
      if(mode==='graphAuth')return body({data:null,errors:[{message:'not authorized for that account'}]});
      if(['graphError','datasetDenied'].includes(mode))return body({data:null,errors:[{message:'does not have access to the path private value',path:['viewer','accounts','0','workflowsAdaptiveGroups']}]});
      return graph(mode==='empty'?[]:[{count:mode==='overReserve'?2000:10}]);
     }
     assert.equal(o.method,'GET');assert.ok(url.includes('/billable/usage?'));
     if(mode==='billingDenied')return new Response(null,{status:403});
     if(mode==='billingUnauthenticated')return new Response(null,{status:401});
     return body({success:true,result:mode==='empty'?[]:[{BillingAccountId:ACCOUNT,BillingAccountName:'must not be logged',ChargeCategory:'Usage',ChargePeriodStart:day+'T00:00:00Z',x_BillableMetricId:'workflow_storage_example',x_BillableMetricName:'Workflow Storage Example',ConsumedUnit:'GB-month',ConsumedQuantity:0.001}]});
    };
    const x=await observeWorkflow({account:ACCOUNT,token,clock:()=>now,fetcher});
    assert.equal(x.deploymentAllowed,false);
    if(mode==='workflowDenied'){assert.equal(calls.length,1);continue;}
    if(mode==='graphAuth'){assert.equal(calls.length,3);assert.equal(x.steps.causes[0],'AUTH_OR_PERMISSION');assert.equal(x.billing,undefined);continue;}
    if(mode==='datasetDenied'){assert.equal(calls.length,4);assert.equal(x.datasetAvailability.state,'ACCESS_DENIED');assert.equal(x.billing,undefined);continue;}
    assert.equal(calls.length,mode==='graphError'?5:4);assert.equal(x.storageHeadroomProven,false);assert.ok(!JSON.stringify(x).includes('must not be logged'));
    if(mode==='empty'){assert.equal(x.steps.state,'NO_DATA');assert.equal(x.billing.state,'NO_DATA')}
    if(mode==='billingDenied')assert.deepEqual(x.billing,{state:'ACCESS_DENIED',httpStatus:403,currentStorageProven:false});
    if(mode==='billingUnauthenticated')assert.deepEqual(x.billing,{state:'AUTHENTICATION_FAILED',httpStatus:401,currentStorageProven:false});
    if(mode==='incomplete')assert.equal(x.workflows.state,'INCOMPLETE');
    if(mode==='existing')assert.equal(x.workflows.fixedNameAbsent,false);
    if(mode==='graphError'){assert.deepEqual(x.steps,{state:'GRAPHQL_ERROR',errorCount:1,providerCodes:[],causes:['DATASET_ACCESS_PATH'],approvedCauseVerified:false,httpStatus:200});assert.equal(x.datasetAvailability.state,'DISABLED');assert.ok(!JSON.stringify(x).includes('private value'));}
    if(mode==='overReserve')assert.equal(x.steps.withinReserve,false);
   }
   // GEN248: only the fixed settings query, then at most one unchanged
   // whole-day STEP_START query, never inventory, Billing or D1.
   const limits={enabled:true,availableFields:['count','private-field-not-logged'],maxDuration:86400,maxNumberOfFields:1,maxPageSize:1,notOlderThan:2678400};
   const settings=x=>body({data:{viewer:{accounts:[{settings:{workflowsAdaptiveGroups:x}}]}}});
   for(const mode of ['measured','disabled','duration','retention','no-count','page','fields','malformed','settings-error','denied','rate','network','stale','step-no-data','step-code','step-conflict','step-partial','step-denied','step-rate','step-stale']){
    const calls=[];let ticks=0;
    const clock=()=>mode==='stale'&&ticks++>0||mode==='step-stale'&&ticks++>1?now+86400000:now;
    const fetcher=async(url,o)=>{
     assert.equal(url,BASE+'/graphql');assert.equal(o.method,'POST');const q=JSON.parse(o.body);calls.push(q.query);
     if(q.query===LIMITS_QUERY){
      if(mode==='denied')return new Response(null,{status:403});
      if(mode==='rate')return new Response(null,{status:429});
      if(mode==='network')throw Error('private secret');
      if(mode==='settings-error')return body({errors:[{message:'private message'}]});
      const x={...limits};
      if(mode==='disabled')x.enabled=false;
      if(mode==='duration')x.maxDuration=1;
      if(mode==='retention')x.notOlderThan=1;
      if(mode==='no-count')x.availableFields=['private-field-not-logged'];
      if(mode==='page')x.maxPageSize=0;
      if(mode==='fields')x.maxNumberOfFields=0;
      if(mode==='malformed')x.maxDuration='86400';
      return settings(x);
     }
     assert.equal(q.query,STEP_QUERY);assert.equal(q.variables.start,day+'T00:00:00.000Z');assert.equal(q.variables.end,new Date(now).toISOString());
     if(mode==='step-denied')return new Response(null,{status:403});
     if(mode==='step-rate')return new Response(null,{status:429});
     if(mode==='step-code')return body({data:null,errors:[{message:'service unavailable',extensions:{code:'private-code-not-logged'}}]});
     if(mode==='step-conflict')return body({data:null,errors:[{message:'service unavailable',code:503,extensions:{code:500}}]});
     if(mode==='step-partial')return body({data:{viewer:{}},errors:[{message:'private message'}]});
     return graph(mode==='step-no-data'?[]:[{count:12}]);
    };
    const x=await observeWorkflow({account:ACCOUNT,token,clock,fetcher,settingsDiagnosticOnly:true});
    const twice=['measured','step-no-data','step-code','step-conflict','step-partial','step-denied','step-rate','step-stale'].includes(mode);
    assert.equal(calls.length,twice?2:1);assert.equal(x.graphQLCalls,calls.length);assert.equal(x.deploymentAllowed,false);assert.equal(x.retryAllowed,false);assert.equal(x.usageZeroProven,false);assert.equal(x.accountUpperBoundProven,false);
    assert.ok(!/private|firstUseApproval|measurementMissingAccepted/.test(JSON.stringify(x)));
    if(mode==='step-code'){assert.equal(x.recoveryMeasurementDiagnostic,'CODE');assert.equal(x.codeShape.extensionShape,'STRING');assert.equal(x.codeShape.extensionKnown,false)}
    if(mode==='step-conflict')assert.equal(x.codeShape.agreement,'DIFFERENT');
    if(mode==='disabled')assert.equal(x.limits.state,'DISABLED');
    if(mode==='duration')assert.equal(x.limits.withinDuration,false);
    if(mode==='retention')assert.equal(x.limits.withinRetention,false);
    if(mode==='measured')assert.equal(x.steps.stepStarts,12);
    if(mode==='stale'||mode==='step-stale')assert.equal(x.state,'STALE');
   }
   await assert.rejects(observeWorkflow({account:ACCOUNT,token,clock:()=>now,settingsDiagnosticOnly:true,reconcileOnly:true,fetcher:()=>{throw Error('unexpected')} }),/CONFIG/);
   await assert.rejects(observeWorkflow({account:ACCOUNT,token,clock:()=>now,settingsDiagnosticOnly:true,firstUseServiceUnavailable:true,fetcher:()=>{throw Error('unexpected')} }),/CONFIG/);
   console.log('GEN248 dataset limits first: 22/22 read-only diagnostics, no authorization PASS');
   console.log('GEN203 Workflow readiness read-only mock PASS');
  })().catch(()=>{console.error('GEN198_WORKFLOW_READINESS_TEST_FAILED');process.exitCode=1});
 }else{
  (async()=>{
   const e=process.env;assertExecution(e);
   const options={account:e.ZS_ISOLATED_ACCOUNT_ID,token:e.ZS_ISOLATED_PROVISION_TOKEN};
   const reconcile=e.ZS_ISOLATED_RECONCILE==='true';
   const settingsDiagnosticOnly=e.ZS_ISOLATED_SETTINGS_DIAGNOSTIC==='true';
   if(settingsDiagnosticOnly){
    if(reconcile)stop('CONFIG');
    const x=await observeWorkflow({...options,settingsDiagnosticOnly:true});
    console.log('ISOLATED_DATASET_LIMITS_RESULT '+JSON.stringify(x));return;
   }
   const baseline=await audit(options);console.log('ISOLATED_RUNTIME_AUDIT_RESULT '+JSON.stringify(baseline));
   const x=await observeWorkflow({...options,reconcileOnly:reconcile});console.log('ISOLATED_WORKFLOW_READINESS_RESULT '+JSON.stringify(x));
   if(reconcile){
    const {reconcileUnusedTarget}=require('./shared-role-isolated-reconcile-readonly.cjs');
    const y=await reconcileUnusedTarget({...options,baseline,workflow:x});
    console.log('ISOLATED_RECONCILE_RESULT '+JSON.stringify(y));
   }
  })().catch(e=>{const s=String(e?.message||'');console.error(/^ISOLATED_(?:WORKFLOW_READINESS|RUNTIME_AUDIT)_[A-Z0-9_]+$/.test(s)?s:'ISOLATED_WORKFLOW_READINESS_UNKNOWN');process.exitCode=1});
 }
}
