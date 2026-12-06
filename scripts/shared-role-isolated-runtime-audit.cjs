'use strict';
// GEN189: diagnostic only; no remote invocation, resource mutation, or permit.
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {checkWorkerAnalytics}=require('./shared-worker-analytics.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5',REPO='hitoriojisan52/zenryoku-smash-staging';
const WORKER='5d5a776ed15e45bdbff8d7c4ad6d5ca7',DB='d8155e91-46bc-4399-9a40-4a4b01065df8';
const NAME='zenryoku-smash-shared-role-isolated',BASE='https://api.cloudflare.com/client/v4';
const LIMITS=Object.freeze({requests:100000,duration:13000,rowsRead:5000000,rowsWritten:100000});
const MARGIN=Object.freeze({requests:100,duration:100,rowsRead:10000,rowsWritten:1000});
const QUERIES=Object.freeze({
 invocations:'query IsolatedDOInvocations($accountTag:string!,$start:Time!,$end:Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { durableObjectsInvocationsAdaptiveGroups(limit:1,filter:{datetime_geq:$start,datetime_lt:$end}) { sum { requests } } } } }',
 periodic:'query IsolatedDOPeriodic($accountTag:string!,$start:Time!,$end:Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { durableObjectsPeriodicGroups(limit:1,filter:{datetime_geq:$start,datetime_lt:$end}) { sum { duration rowsRead rowsWritten inboundWebsocketMsgCount } } } } }',
 storage:'query IsolatedDOStorage($accountTag:string!,$start:Time!,$end:Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { durableObjectsSqlStorageGroups(limit:1000,filter:{datetime_geq:$start,datetime_lt:$end}) { dimensions { namespaceId } max { storedBytes } } } } }'
});
const fail=x=>{throw Error('ISOLATED_RUNTIME_AUDIT_'+x)};
const uint=x=>Number.isSafeInteger(x)&&x>=0;
const number=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=Number.MAX_SAFE_INTEGER;
const state=x=>({state:x});
const safeError=e=>{const code=String(e?.message||'');return /^ZS_APP_STAGE_QUOTA_PREFLIGHT_[A-Z0-9_]+$/.test(code)?code:'UNKNOWN';};
function parseMetric(b,key,fields){
 if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))return state('GRAPHQL_ERROR');
 const a=b?.data?.viewer?.accounts,r=a?.[0]?.[key];
 if(!Array.isArray(a)||a.length!==1||!Array.isArray(r))return state('UNKNOWN');
 if(r.length===0)return state('NO_DATA');
 if(r.length!==1)return state('UNKNOWN');
 const s=r[0]?.sum;
 if(!s||fields.some(k=>!(k==='duration'?number(s[k]):uint(s[k]))))return state('UNKNOWN');
 return {state:'MEASURED_ESTIMATE',...Object.fromEntries(fields.map(k=>[k,s[k]]))};
}
function parseStorage(b){
 if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))return state('GRAPHQL_ERROR');
 const a=b?.data?.viewer?.accounts,r=a?.[0]?.durableObjectsSqlStorageGroups;
 if(!Array.isArray(a)||a.length!==1||!Array.isArray(r)||r.length>=1000)return state('UNKNOWN');
 if(!r.length)return state('NO_DATA');
 const ids=r.map(x=>x?.dimensions?.namespaceId),sizes=r.map(x=>x?.max?.storedBytes);
 if(ids.some(x=>typeof x!=='string'||!/^[a-f0-9-]{32,36}$/.test(x))||new Set(ids).size!==ids.length||sizes.some(x=>!uint(x)))return state('UNKNOWN');
 const bytes=sizes.reduce((a,b)=>a+b,0);
 return uint(bytes)?{state:'OBSERVED_NAMESPACE_MAXIMA',namespaceCount:r.length,bytes,accountTotalProven:false}:state('UNKNOWN');
}
function assess(inv,periodic){
 if(inv?.state!=='MEASURED_ESTIMATE'||periodic?.state!=='MEASURED_ESTIMATE')return {state:'NO_COMPLETE_ESTIMATE',withinReserve:false};
 // Unadjusted websocket counts deliberately overcount their billing ratio.
 const usage={requests:inv.requests+periodic.inboundWebsocketMsgCount,duration:periodic.duration,rowsRead:periodic.rowsRead,rowsWritten:periodic.rowsWritten};
 if(!uint(usage.requests)||!number(usage.duration)||!uint(usage.rowsRead)||!uint(usage.rowsWritten))return {state:'UNKNOWN',withinReserve:false};
 return {state:'MEASURED_ESTIMATE',usage,withinReserve:Object.keys(LIMITS).every(k=>usage[k]+MARGIN[k]<LIMITS[k]*0.7),billingExact:false};
}
async function audit({account,token,clock=Date.now,fetcher=fetch}={}){
 if(account!==ACCOUNT||typeof token!=='string'||!/^\S{20,500}$/.test(token))fail('CONFIG');
 const now=clock();if(!Number.isSafeInteger(now)||now<0||now>8640000000000000)fail('CLOCK');
 const end=new Date(now).toISOString(),day=end.slice(0,10),start=day+'T00:00:00.000Z';
 if(start===end)fail('NO_DATA');
 async function read(url,body){
  let r,b;try{r=await fetcher(url,{method:body?'POST':'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)})}catch{fail('UNAVAILABLE')}
  if(r?.status===401||r?.status===403)fail('ACCESS_DENIED');
  if(r?.status===429)fail('RATE_LIMIT');
  if(r?.ok!==true||r.redirected!==false)fail('HTTP');
  try{b=await r.json()}catch{fail('INVALID_RESPONSE')}
  return b;
 }
 const rest=async path=>{
  const b=await read(BASE+'/accounts/'+account+path);
  if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('REST_RESPONSE');
  return b.result;
 };
 const w=await rest('/workers/workers/'+WORKER),d=await rest('/d1/database/'+DB);
 const refs=w?.references;
 if(w?.id!==WORKER||w.name!==NAME||w.deployed_on!==null||w.subdomain?.enabled!==false||w.subdomain?.previews_enabled!==false||
    w.logpush!==false||w.observability?.enabled!==false||w.observability?.logs?.enabled!==false||w.observability?.traces?.enabled!==false||!Array.isArray(w.tail_consumers)||w.tail_consumers.length||
    !refs||Object.keys(refs).sort().join(',')!=='dispatch_namespace_outbounds,domains,durable_objects,queues,workers'||Object.values(refs).some(x=>!Array.isArray(x)||x.length)||
    d?.uuid!==DB||d.name!==NAME+'-d1')fail('TARGET');
 // Reuse existing account-wide observations. No new permission or data writes.
 let d1;try{d1=await checkQuota({account,token,fetcher,now});}catch(e){d1=state(safeError(e));}
 if(/ACCESS_DENIED|RATE_LIMIT|UNAVAILABLE|HTTP_ERROR/.test(d1.state||''))fail('D1_TRANSPORT');
 const worker=await checkWorkerAnalytics({account,token,fetcher,now});
 if(['ACCESS_DENIED','RATE_LIMIT','UNAVAILABLE','HTTP_ERROR'].includes(worker.state))fail('WORKER_TRANSPORT');
 const query=key=>read(BASE+'/graphql',{query:QUERIES[key],variables:{accountTag:account,start,end}});
 const invocations=parseMetric(await query('invocations'),'durableObjectsInvocationsAdaptiveGroups',['requests']);
 const periodic=parseMetric(await query('periodic'),'durableObjectsPeriodicGroups',['duration','rowsRead','rowsWritten','inboundWebsocketMsgCount']);
 const storage=parseStorage(await query('storage'));
 const observed=assess(invocations,periodic),after=clock();
 if(!Number.isSafeInteger(after)||after<now||after-now>180000||new Date(after).toISOString().slice(0,10)!==day)fail('STALE');
 return {day,observedAt:end,targetPrivateUndeployed:true,d1,worker,doInvocations:invocations,doPeriodic:periodic,doStorage:storage,doComputeAndRows:observed,
  readOnly:true,billingExact:false,freePlanProven:false,proxyPermissionProven:false,storageHeadroomProven:false,deploymentAllowed:false};
}
function assertExecution(e){
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!=='1459765623'||e.GITHUB_ACTOR_ID!=='357278270'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='audit'||e.GITHUB_WORKFLOW_REF!==REPO+'/.github/workflows/shared-role-isolated-runtime-audit.yml@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==e.GITHUB_SHA||e.ZS_ISOLATED_ACCOUNT_ID!==ACCOUNT)fail('EXECUTION');
}
module.exports={audit,parseMetric,parseStorage,assess,assertExecution};
if(require.main===module){
 if(process.argv.length===3&&process.argv[2]==='--offline-test'){
  (async()=>{
   const assert=require('node:assert/strict'),at=Date.parse('2026-12-06T10:00:00Z'),token='a'.repeat(40),graph=r=>Response.json({data:{viewer:{accounts:[r]}}});
   const inv={state:'MEASURED_ESTIMATE',requests:10},per={state:'MEASURED_ESTIMATE',duration:1.5,rowsRead:3,rowsWritten:2,inboundWebsocketMsgCount:0};
   assert.equal(assess(inv,per).withinReserve,true);
   assert.equal(assess(inv,{...per,duration:9000}).withinReserve,false);
   assert.equal(assess(state('NO_DATA'),per).withinReserve,false);
   assert.equal(parseMetric({errors:[{message:'secret'}]},'x',['requests']).state,'GRAPHQL_ERROR');
   assert.equal(parseMetric({data:{viewer:{accounts:[{x:[]}]}}},'x',['requests']).state,'NO_DATA');
   assert.throws(()=>assertExecution({}),/EXECUTION/);
   for(const mode of ['ok','empty','denied','wrongTarget','graphError','storageDuplicate']){
    const calls=[];
    const fetcher=async(url,o)=>{
     calls.push([url,o.method]);assert.equal(o.headers.authorization,'Bearer '+token);
     if(url.endsWith('/workers/workers/'+WORKER))return Response.json({success:true,errors:null,result:{id:WORKER,name:mode==='wrongTarget'?'other':NAME,deployed_on:null,subdomain:{enabled:false,previews_enabled:false},logpush:false,observability:{enabled:false,logs:{enabled:false},traces:{enabled:false}},tail_consumers:[],references:{dispatch_namespace_outbounds:[],domains:[],durable_objects:[],queues:[],workers:[]}}});
     if(url.endsWith('/d1/database/'+DB))return Response.json({success:true,result:{uuid:DB,name:NAME+'-d1'}});
     assert.equal(url,BASE+'/graphql');assert.equal(o.method,'POST');const q=JSON.parse(o.body).query;
     assert.ok(q.startsWith('query '));assert.ok(!q.includes('mutation'));
     if(q.includes('d1AnalyticsAdaptiveGroups'))return graph({d1AnalyticsAdaptiveGroups:[{dimensions:{date:'2026-12-06'},sum:{rowsRead:62,rowsWritten:5}}]});
     if(q.includes('workersInvocationsAdaptive'))return graph({workersInvocationsAdaptive:[{sum:{requests:10}}]});
     if(q===QUERIES.invocations){
      if(mode==='denied')return new Response(null,{status:403});
      if(mode==='graphError')return Response.json({errors:[{message:'not logged'}]});
      return graph({durableObjectsInvocationsAdaptiveGroups:mode==='empty'?[]:[{sum:{requests:10}}]});
     }
     if(q===QUERIES.periodic)return graph({durableObjectsPeriodicGroups:[{sum:{duration:1.5,rowsRead:3,rowsWritten:2,inboundWebsocketMsgCount:0}}]});
     assert.equal(q,QUERIES.storage);
     const row={dimensions:{namespaceId:'a'.repeat(32)},max:{storedBytes:100}};
     return graph({durableObjectsSqlStorageGroups:mode==='storageDuplicate'?[row,row]:[row]});
    };
    if(mode==='denied'||mode==='wrongTarget'){await assert.rejects(audit({account:ACCOUNT,token,clock:()=>at,fetcher}),mode==='denied'?/ACCESS_DENIED/:/TARGET/);assert.equal(calls.length,mode==='denied'?5:2);continue;}
    const x=await audit({account:ACCOUNT,token,clock:()=>at,fetcher});
    assert.equal(calls.length,7);assert.equal(x.deploymentAllowed,false);assert.equal(x.storageHeadroomProven,false);
    assert.equal(x.doComputeAndRows.withinReserve,!['empty','graphError'].includes(mode));
    assert.equal(x.doStorage.state,mode==='storageDuplicate'?'UNKNOWN':'OBSERVED_NAMESPACE_MAXIMA');
   }
   console.log('GEN189 runtime audit read-only mock PASS');
  })().catch(e=>{console.error(e);process.exitCode=1});
 }else{
  (async()=>{
   const e=process.env;assertExecution(e);
   const x=await audit({account:e.ZS_ISOLATED_ACCOUNT_ID,token:e.ZS_ISOLATED_PROVISION_TOKEN});
   console.log('ISOLATED_RUNTIME_AUDIT_RESULT '+JSON.stringify(x));
  })().catch(e=>{const s=String(e?.message||'');console.error(/^ISOLATED_RUNTIME_AUDIT_[A-Z0-9_]+$/.test(s)?s:'ISOLATED_RUNTIME_AUDIT_UNKNOWN');process.exitCode=1});
 }
}
