'use strict';
// GEN192: explicitly approved first-use-only exception. Not a zero estimate.
// No network mutations, no new resources, no reusable permit.
const {parseMetric,parseStorage}=require('./shared-role-isolated-runtime-audit.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const STOP=x=>{throw Error('ISOLATED_FIRST_USE_'+x)};
const queries=[
 ['invocations','durableObjectsInvocationsAdaptiveGroups','sum { requests }',['requests']],
 ['periodic','durableObjectsPeriodicGroups','sum { duration rowsRead rowsWritten inboundWebsocketMsgCount }',['duration','rowsRead','rowsWritten','inboundWebsocketMsgCount']],
 ['storage','durableObjectsSqlStorageGroups','dimensions { namespaceId } max { storedBytes }',null]
];
async function observe({account,token,fetcher=fetch,clock=Date.now}={}){
 if(account!==ACCOUNT||typeof token!=='string'||!/^\S{20,500}$/.test(token))STOP('SCOPE');
 const t=clock();if(!Number.isSafeInteger(t)||t<0||t>8640000000000000)STOP('CLOCK');
 const end=new Date(t).toISOString(),day=end.slice(0,10),start=day+'T00:00:00.000Z';
 if(start===end)STOP('NO_DATA');
 const states={};
 for(const [key,dataset,fields,metrics] of queries){
  const query='query FirstUseDO($accountTag:string!,$start:Time!,$end:Time!) { viewer { accounts(filter:{accountTag:$accountTag}) { '+dataset+'(limit:'+(metrics?1:1000)+',filter:{datetime_geq:$start,datetime_lt:$end}) { '+fields+' } } } }';
  let r,b;try{r=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({query,variables:{accountTag:account,start,end}}),signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)STOP('TRANSPORT');b=await r.json()}catch{STOP('TRANSPORT')}
  const parsed=metrics?parseMetric(b,dataset,metrics):parseStorage(b);
  if(!['NO_DATA','MEASURED_ESTIMATE','OBSERVED_NAMESPACE_MAXIMA'].includes(parsed.state))STOP('OBSERVATION');
  states[key]=parsed.state;
 }
 const after=clock();if(!Number.isSafeInteger(after)||after<t||after-t>120000||new Date(after).toISOString().slice(0,10)!==day)STOP('STALE');
 return {account,day,observedAt:end,states};
}
function createFence({clock=Date.now,maxCalls=40}={}){
 if(maxCalls!==40)STOP('CALL_BOUND');
 let phase='new',observedAt,day;
 const fresh=()=>{const t=clock();if(!Number.isSafeInteger(t)||!Number.isFinite(observedAt)||t<observedAt||t-observedAt>300000||new Date(t).toISOString().slice(0,10)!==day)STOP('STALE')};
 function begin(observation,namespaceRows){
  if(phase!=='new')STOP('REUSE');
  phase='closed';
  if(observation?.account!==ACCOUNT||!Array.isArray(namespaceRows)||namespaceRows.length!==0||!observation.states||Object.keys(observation.states).sort().join(',')!=='invocations,periodic,storage'||Object.values(observation.states).some(x=>x!=='NO_DATA'))STOP('NOT_FIRST_USE');
  observedAt=Date.parse(observation.observedAt);day=observation.day;
  if(!Number.isFinite(observedAt)||new Date(observedAt).toISOString().slice(0,10)!==day)STOP('STALE');
  fresh();phase='initializing';
  return {mode:'APPROVED_FIRST_USE_ONLY',usageZeroProven:false,maxCalls,additionalUseAllowed:false};
 }
 function beforeDeploy(namespaceRows){
  if(phase!=='initializing')STOP('PHASE');
  phase='closed';fresh();
  if(!Array.isArray(namespaceRows)||namespaceRows.length!==0)STOP('NAMESPACE_CHANGED');
  phase='deploying';
 }
 function beforeInvocation(namespaceRows,id){
  if(phase!=='deploying')STOP('PHASE');
  phase='closed';fresh();
  if(!Array.isArray(namespaceRows)||namespaceRows.length!==1||typeof id!=='string'||namespaceRows[0]?.id!==id||namespaceRows[0]?.script!=='zenryoku-smash-shared-role-isolated'||namespaceRows[0]?.class!=='SharedCredentialObjectCandidate'||namespaceRows[0]?.use_sqlite!==true)STOP('NAMESPACE_CHANGED');
  phase='invoking';
 }
 function finish(result,observation){
  if(phase!=='invoking')STOP('PHASE');
  phase='closed';fresh();
  if(result?.postimageVerified!==true||!Number.isSafeInteger(result.calls)||result.calls!==34||result.calls>maxCalls)STOP('RESULT');
  if(observation?.account!==ACCOUNT||observation.day!==day||!observation.states||Object.keys(observation.states).sort().join(',')!=='invocations,periodic,storage'||Object.values(observation.states).some(x=>!['NO_DATA','MEASURED_ESTIMATE','OBSERVED_NAMESPACE_MAXIMA'].includes(x)))STOP('OBSERVATION');
  const post=Date.parse(observation.observedAt);
  if(!Number.isFinite(post)||post<observedAt||post>clock())STOP('STALE');
  return {mode:'FIRST_USE_COMPLETE',usageZeroProven:false,postUsageStates:observation.states,additionalUseAllowed:false,requiresOrdinaryQuota:true};
 }
 return Object.freeze({begin,beforeDeploy,beforeInvocation,finish});
}
module.exports={observe,createFence};
if(require.main===module){(async()=>{
 const assert=require('node:assert/strict'),t=Date.parse('2026-12-06T11:12:00Z');
 let now=t;const clock=()=>now;
 const obs={account:ACCOUNT,day:'2026-12-06',observedAt:new Date(t).toISOString(),states:{invocations:'NO_DATA',periodic:'NO_DATA',storage:'NO_DATA'}};
 const ns={id:'a'.repeat(32),script:'zenryoku-smash-shared-role-isolated',class:'SharedCredentialObjectCandidate',use_sqlite:true};
 const make=()=>createFence({clock});
 let f=make();assert.equal(f.begin(obs,[]).usageZeroProven,false);f.beforeDeploy([]);f.beforeInvocation([ns],ns.id);
 const done=f.finish({calls:34,postimageVerified:true},obs);assert.equal(done.additionalUseAllowed,false);assert.deepEqual(done.postUsageStates,obs.states);assert.throws(()=>f.begin(obs,[]),/REUSE/);
 for(const x of [{...obs,account:'other'},{...obs,states:{...obs.states,periodic:'MEASURED_ESTIMATE'}},{...obs,states:{invocations:'NO_DATA'}},{...obs,observedAt:new Date(t-300001).toISOString()}])assert.throws(()=>make().begin(x,[]),/FIRST_USE/);
 assert.throws(()=>make().begin(obs,[ns]),/NOT_FIRST_USE/);
 f=make();f.begin(obs,[]);assert.throws(()=>f.beforeDeploy([ns]),/NAMESPACE_CHANGED/);assert.throws(()=>f.beforeDeploy([]),/PHASE/);
 f=make();f.begin(obs,[]);f.beforeDeploy([]);assert.throws(()=>f.beforeInvocation([ns,{...ns,id:'b'.repeat(32)}],ns.id),/NAMESPACE_CHANGED/);
 f=make();f.begin(obs,[]);now+=300001;assert.throws(()=>f.beforeDeploy([]),/STALE/);now=t;
 f=make();f.begin(obs,[]);f.beforeDeploy([]);f.beforeInvocation([ns],ns.id);assert.throws(()=>f.finish({calls:41,postimageVerified:true},obs),/RESULT/);
 for(const mode of ['ok','graphError','denied']){
  let calls=0;const fetcher=async(url,o)=>{calls++;assert.equal(url,'https://api.cloudflare.com/client/v4/graphql');assert.equal(o.method,'POST');const q=JSON.parse(o.body).query;const dataset=queries[calls-1][1];assert.ok(q.includes(dataset));if(mode==='denied')return new Response(null,{status:403});if(mode==='graphError')return Response.json({errors:[{message:'hidden'}]});return Response.json({data:{viewer:{accounts:[{[dataset]:[]}]}}})};
  const p=observe({account:ACCOUNT,token:'a'.repeat(40),fetcher,clock});
  if(mode==='ok'){assert.deepEqual((await p).states,obs.states);assert.equal(calls,3)}else{await assert.rejects(p,/FIRST_USE/);assert.equal(calls,1)}
 }
 console.log('GEN192 first-use fence PASS; no real remote calls; ordinary NO_DATA unchanged');
})().catch(()=>{console.error('GEN192_FIRST_USE_OFFLINE_FAIL');process.exitCode=1})}
