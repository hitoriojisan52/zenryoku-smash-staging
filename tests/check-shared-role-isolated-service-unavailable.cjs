'use strict';
const {observeWorkflow}=require('../scripts/shared-role-isolated-workflow-readiness.cjs');
const {createPermit}=require('../scripts/shared-role-isolated-workflow-first-use.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const now=Date.parse('2026-12-06T15:50:40Z'),day='2026-12-06',at=new Date(now).toISOString();
const baseline=()=>({day,observedAt:at,readOnly:true,targetPrivateUndeployed:true,d1:{day,observedAt:at,rowsRead:2399,rowsWritten:5,withinReserve:true},worker:{state:'MEASURED_ESTIMATE',requests:11,periodStart:day+'T00:00:00.000Z',periodEnd:at},doInvocations:{state:'NO_DATA'},doPeriodic:{state:'NO_DATA'},doStorage:{state:'NO_DATA'}});
const service={message:'unable to execute query, please try again later'};
const eq=(a,b,label)=>{if(a!==b)throw Error(label+': '+JSON.stringify(a)+' != '+JSON.stringify(b))};
async function tests(){
 let n=0;
 async function check({label='case',body={data:null,errors:[service]},http=200,bill=403,mode=true,recovery=false,inventory='empty',adjust,expected=false,billingCalls=0,clock=()=>now}={}){
  const calls=[];
  const response=(status,b)=>({status,ok:status>=200&&status<300,redirected:false,json:async()=>b});
  const fetcher=async(url,o)=>{
   calls.push({url,method:o.method});
   if(url.includes('/workflows?page=')){const rows=inventory==='existing'?[{id:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',name:'other',script_name:'other'}]:[];return response(200,{success:true,errors:[],result:rows,result_info:{page:1,per_page:100,count:rows.length,total_count:inventory==='incomplete'?1:rows.length}})}
   if(url.includes('/durable_objects/namespaces?'))return response(200,{success:true,errors:[],result:[],result_info:{page:1,per_page:100,count:0,total_count:0}});
   if(url.endsWith('/graphql')){if(!JSON.parse(o.body).query.includes('STEP_START'))throw Error('unexpected metadata request');return response(http,body)}
   if(url.includes('/billable/usage?'))return response(bill,{success:true,errors:[],result:[]});
   throw Error('unexpected URL');
  };
  let x;
  try{x=await observeWorkflow({account:ACCOUNT,token:'a'.repeat(40),fetcher,clock,firstUseServiceUnavailable:mode,recoveryFirstUse:recovery})}catch(e){if(label==='rollover'){eq(e.message,'ISOLATED_WORKFLOW_READINESS_STALE',label);n++;return}throw e}
  eq(x.deploymentAllowed,false,label+' observer no deployment');
  eq(calls.filter(c=>c.url.includes('/billable/usage?')).length,billingCalls,label+' billing count');
  eq(calls.every(c=>c.method==='GET'||c.url.endsWith('/graphql')),true,label+' read only');
  const arg={account:ACCOUNT,freeConfirmed:true,baseline:baseline(),workflow:x};if(adjust)adjust(arg);
  let permit,accepted=false;try{permit=createPermit({clock:()=>now,recoveryFirstUse:recovery})(arg);accepted=true}catch(e){if(!String(e.message).startsWith('ISOLATED_WORKFLOW_FIRST_USE_'))throw e}
  eq(accepted,expected,label);
  if(permit){eq(permit.usageZeroProven,false,label);eq(permit.storageHeadroomProven,false,label);eq(permit.additionalUseAllowed,false,label);eq(permit.maxSteps,100,label);eq(permit.maxCalls,40,label)}
  n++;
 }
 for(const message of ['unable to execute query, please try again later','Service unavailable','Temporarily unavailable.','Service temporarily unavailable'])await check({label:message,body:{data:null,errors:[{message}]},expected:true,billingCalls:1});
 await check({label:'explicit 503',body:{data:null,errors:[{...service,extensions:{code:503},path:['viewer','accounts','0','workflowsAdaptiveGroups']}]},expected:true,billingCalls:1});
 await check({label:'two service errors',body:{data:null,errors:[service,service]},expected:true,billingCalls:1});
 await check({label:'ordinary diagnosis',mode:false});
 for(const [label,errors] of [
 ['generic internal',[{message:'Internal server error'}]],['generic internal code 500',[{message:'Internal server error',extensions:{code:500}}]],['generic internal code 503',[{message:'Internal server error',extensions:{code:503}}]],['explicit service conflicting internal code',[{...service,extensions:{code:500}}]],['explicit service conflicting internal string',[{...service,extensions:{code:'INTERNAL_SERVER_ERROR'}}]],['mixed generic internal',[service,{message:'Internal server error'}]],['unknown',[{message:'hidden'}]],['auth',[{message:'Unauthorized'}]],['rate',[{message:'rate limiter budget depleted, try again after 5 minutes'}]],['concurrency',[{message:'too many queries in progress, please try again later'}]],['resource',[{message:'query consumed excessive resources'}]],['mixed auth',[service,{message:'Unauthorized'}]],['mixed unknown',[service,{message:'hidden'}]],['mixed schema',[service,{message:'unknown field X'}]],['code 403',[{...service,code:403}]],['code budget',[{...service,extensions:{code:'budget'}}]],['conflicting code',[{...service,code:503,extensions:{code:401}}]],['unknown code',[{...service,extensions:{code:'OTHER'}}]],['wrong path',[{...service,path:['viewer','accounts','1','workflowsAdaptiveGroups']}]],['malformed extensions',[{...service,extensions:[]}]],['timeout ambiguity',[{message:'timeout'}]],['ambiguous message',[{message:'Internal server error: permission denied'}]],['empty errors',[]],['malformed errors',[null]]
 ])await check({label,body:{data:null,errors},billingCalls:0});
 await check({label:'partial',body:{data:{viewer:{}},errors:[service]}});
 for(const [label,body] of [
 ['unknown result',{data:null,errors:[]}],
 ['no measurement',{data:{viewer:{accounts:[{workflowsAdaptiveGroups:[]}]}}}],
 ['measured result',{data:{viewer:{accounts:[{workflowsAdaptiveGroups:[{count:12}]}]}}}]
 ]){await check({label,body});await check({label:'ordinary '+label,body,mode:false,billingCalls:1});}
 for(const http of [401,403,429,500,503])await check({label:'HTTP '+http,http});
 for(const bill of [200,401,429,500,503])await check({label:'Billing '+bill,bill,billingCalls:1});
 for(const inventory of ['existing','incomplete'])await check({label:inventory,inventory});
 for(const [label,adjust] of [
 ['Free not confirmed',a=>a.freeConfirmed=false],['D1 reserve',a=>a.baseline.d1.rowsRead=3450000],['Worker reserve',a=>a.baseline.worker.requests=69900],['DO not NO_DATA',a=>a.baseline.doStorage.state='ACCESS_DENIED'],['target deployed',a=>a.baseline.targetPrivateUndeployed=false],['stale',a=>a.workflow.observedAt=new Date(now-300001).toISOString()],['marker missing',a=>delete a.workflow.steps.firstUseApproval],['cause mismatch',a=>a.workflow.steps.causes=['UNKNOWN']],['not HTTP200',a=>a.workflow.steps.httpStatus=503],['billing missing',a=>delete a.workflow.billing],['fake zero',a=>a.workflow.steps.approvedCauseVerified=false]
 ])await check({label,adjust,billingCalls:1});
 for(const message of ['Internal server error','Internal server error, please try again later','Service unavailable','Query timed out','timeout','unable to execute query, please try again later'])await check({label:'recovery '+message,recovery:true,body:{data:null,errors:[{message}]},expected:true,billingCalls:1});
 await check({label:'recovery known 500',recovery:true,body:{data:null,errors:[{message:'Internal server error',extensions:{code:500}}]},expected:true,billingCalls:1});
 for(const [label,errors] of [['multiple',[service,service]],['auth',[{message:'Internal server error: invalid token'}]],['unknown code',[{...service,code:'UNKNOWN'}]],['conflict',[{...service,code:503,extensions:{code:500}}]],['path',[{...service,path:['other']}]],['rate',[{message:'too many queries, please try again later'}]],['unknown text',[{message:'internal server error: unexpected problem'}]]])await check({label:'recovery '+label,recovery:true,body:{data:null,errors}});
 await check({label:'recovery partial',recovery:true,body:{data:{viewer:{}},errors:[service]}});
 await check({label:'recovery Billing 401',recovery:true,bill:401,billingCalls:1});
 await check({label:'recovery approval missing',recovery:true,adjust:a=>delete a.workflow.steps.recoveryApproval,billingCalls:1});
 await check({label:'recovery inventory',recovery:true,inventory:'existing'});
 let reads=0;await check({label:'rollover',clock:()=>reads++===0?now:now+86400000});
 return n;
}
module.exports={tests};
if(require.main===module)tests().then(n=>console.log('GEN218 observer -> permit '+n+'/'+n+' PASS (mock provider only)')).catch(e=>{console.error(e);process.exitCode=1});