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
function parseSteps(b){
 const errors=b?.errors;
 if(!emptyErrors(errors)&&errors!==null){
  if(!Array.isArray(errors)||errors.length>10||errors.some(x=>!x||typeof x.message!=='string'||!x.message.trim()))return {state:'INVALID_RESPONSE'};
  // Report bounded metadata only. The original GEN199 record has no
  // provider error details from which to establish an approved cause.
  const providerCodes=[...new Set(errors.map(x=>x.extensions?.code??x.code).filter(x=>uint(x)&&x<=999999))];
  return {state:b.data==null?'GRAPHQL_ERROR':'PARTIAL_RESPONSE',errorCount:errors.length,providerCodes,approvedCauseVerified:false};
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
async function observeWorkflow({account,token,fetcher=fetch,clock=Date.now}={}){
 if(account!==ACCOUNT||typeof token!=='string'||!/^\S{20,500}$/.test(token))stop('CONFIG');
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
  return {state:'OK',body:b};
 };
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
 const steps=a.state==='OK'?parseSteps(a.body):a;
 if(blocked(steps)||steps.state==='PARTIAL_RESPONSE')return {day,observedAt:end,workflows,namespaces,steps,readOnly:true,deploymentAllowed:false};
 // Documented restricted read endpoint. It may not be available under the
 // existing token; absence/denial is NOT zero, and no new scope is requested.
 const b=await request('/accounts/'+account+'/billable/usage?from='+day+'&to='+day);
 const billing=b.state==='OK'?parseBilling(b.body,day):{...b,currentStorageProven:false};
 const after=clock();
 if(!uint(after)||after<now||after-now>120000||new Date(after).toISOString().slice(0,10)!==day)stop('STALE');
 return {day,observedAt:end,workflows,namespaces,steps,billing,readOnly:true,freePlanProven:false,storageHeadroomProven:false,deploymentAllowed:false};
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
   assert.deepEqual(graphFailure,{state:'GRAPHQL_ERROR',errorCount:2,providerCodes:[123],approvedCauseVerified:false});
   const body=x=>Response.json(x),graph=rows=>body({data:{viewer:{accounts:[{workflowsAdaptiveGroups:rows}]}}});
   for(const mode of ['measured','empty','billingDenied','billingUnauthenticated','workflowDenied','incomplete','existing','graphError','overReserve']){
    const calls=[];
    const fetcher=async(url,o)=>{
     calls.push([url,o.method]);assert.equal(o.headers.authorization,'Bearer '+token);
     if(url.includes('/workflows?page=')){
      if(mode==='workflowDenied')return new Response(null,{status:403});
      const rows=mode==='existing'?[{id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',name:NAME,script_name:WORKER}]:[];
      return body({success:true,errors:[],result:rows,result_info:{page:1,per_page:100,count:rows.length,total_count:mode==='incomplete'?rows.length+1:rows.length}});
     }
     if(url.includes('/workers/durable_objects/namespaces?'))return body({success:true,errors:[],result:[],result_info:{page:1,per_page:100,count:0,total_count:0}});
     if(url===BASE+'/graphql'){assert.equal(o.method,'POST');assert.equal(JSON.parse(o.body).query,STEP_QUERY);if(mode==='graphError')return body({errors:[{message:'not logged'}]});return graph(mode==='empty'?[]:[{count:mode==='overReserve'?2000:10}])}
     assert.equal(o.method,'GET');assert.ok(url.includes('/billable/usage?'));
     if(mode==='billingDenied')return new Response(null,{status:403});
     if(mode==='billingUnauthenticated')return new Response(null,{status:401});
     return body({success:true,result:mode==='empty'?[]:[{BillingAccountId:ACCOUNT,BillingAccountName:'must not be logged',ChargeCategory:'Usage',ChargePeriodStart:day+'T00:00:00Z',x_BillableMetricId:'workflow_storage_example',x_BillableMetricName:'Workflow Storage Example',ConsumedUnit:'GB-month',ConsumedQuantity:0.001}]});
    };
    const x=await observeWorkflow({account:ACCOUNT,token,clock:()=>now,fetcher});
    assert.equal(x.deploymentAllowed,false);
    if(mode==='workflowDenied'){assert.equal(calls.length,1);continue;}
    assert.equal(calls.length,4);assert.equal(x.storageHeadroomProven,false);assert.ok(!JSON.stringify(x).includes('must not be logged'));
    if(mode==='empty'){assert.equal(x.steps.state,'NO_DATA');assert.equal(x.billing.state,'NO_DATA')}
    if(mode==='billingDenied')assert.deepEqual(x.billing,{state:'ACCESS_DENIED',httpStatus:403,currentStorageProven:false});
    if(mode==='billingUnauthenticated')assert.deepEqual(x.billing,{state:'AUTHENTICATION_FAILED',httpStatus:401,currentStorageProven:false});
    if(mode==='incomplete')assert.equal(x.workflows.state,'INCOMPLETE');
    if(mode==='existing')assert.equal(x.workflows.fixedNameAbsent,false);
    if(mode==='graphError')assert.deepEqual(x.steps,{state:'GRAPHQL_ERROR',errorCount:1,providerCodes:[],approvedCauseVerified:false});
    if(mode==='overReserve')assert.equal(x.steps.withinReserve,false);
   }
   console.log('GEN198 Workflow readiness read-only mock PASS');
  })().catch(()=>{console.error('GEN198_WORKFLOW_READINESS_TEST_FAILED');process.exitCode=1});
 }else{
  (async()=>{
   const e=process.env;assertExecution(e);
   const options={account:e.ZS_ISOLATED_ACCOUNT_ID,token:e.ZS_ISOLATED_PROVISION_TOKEN};
   const baseline=await audit(options);console.log('ISOLATED_RUNTIME_AUDIT_RESULT '+JSON.stringify(baseline));
   const x=await observeWorkflow(options);console.log('ISOLATED_WORKFLOW_READINESS_RESULT '+JSON.stringify(x));
  })().catch(e=>{const s=String(e?.message||'');console.error(/^ISOLATED_(?:WORKFLOW_READINESS|RUNTIME_AUDIT)_[A-Z0-9_]+$/.test(s)?s:'ISOLATED_WORKFLOW_READINESS_UNKNOWN');process.exitCode=1});
 }
}
