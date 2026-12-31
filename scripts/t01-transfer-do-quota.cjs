'use strict';
// Account aggregate, not per-script usage. These are estimates plus Free
// provider hard limits and a 30% reserve, not a billing ledger. Never infer
// zero from an empty analytics series.
const {ACCOUNT,gateBudget}=require('./t01-transfer-do-plan.cjs');
// Exact account dashboard observation, source in docs/Q29-T01-DO-VERIFICATION.md. Live provider quotas are still mandatory.
const FREE_OBSERVATION=Object.freeze({account:ACCOUNT,at:Date.parse('2026-12-31T03:44:00Z'),plan:'Free',monthlyUsd:0,source:'Cloudflare dashboard Workers plans Current plan'});
function verifyFreePlan(observation,now){
 if(observation?.account!==ACCOUNT||observation.plan!=='Free'||observation.monthlyUsd!==0||observation.source!==FREE_OBSERVATION.source||!Number.isSafeInteger(observation.at)||now<observation.at||now-observation.at>3600000||new Date(observation.at).toISOString().slice(0,10)!==new Date(now).toISOString().slice(0,10))fail('PLAN_EVIDENCE');
 return true;
}
const fail=x=>{throw Error('T01_DO_QUOTA_'+x+'_NO_RETRY')};
const INTROSPECTION='query T01DOMetricSchema { periodic: __type(name:"AccountDurableObjectsPeriodicGroupsSum") { fields { name description } } invocation: __type(name:"AccountDurableObjectsInvocationsAdaptiveGroupsSum") { fields { name description } } storage: __type(name:"AccountDurableObjectsStorageGroupsMax") { fields { name description } } }';
const USAGE='query T01DOUsage($accountTag: string!,$day: Date!){ viewer { accounts(filter:{accountTag:$accountTag}) { inv:durableObjectsInvocationsAdaptiveGroups(limit:1,filter:{date_geq:$day,date_leq:$day}){sum{requests}} periodic:durableObjectsPeriodicGroups(limit:1,filter:{date_geq:$day,date_leq:$day}){sum{activeTime rowsRead rowsWritten}} storage:durableObjectsStorageGroups(limit:1000,filter:{date_geq:$day,date_leq:$day}){dimensions{objectId} max{storedBytes}} } } }';
const finite=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0,integer=x=>Number.isSafeInteger(x)&&x>=0;
function verifyMetricSchema(r){
 const f=(obj,name)=>{const rows=obj?.fields;if(!Array.isArray(rows)||rows.filter(x=>x.name===name).length!==1)fail('SCHEMA');return rows.find(x=>x.name===name);};
 const s=r?.data,p=f(s?.periodic,'activeTime');
 // Check provider's own description; no implicit assumption of time unit.
 const desc=String(p.description??'').toLowerCase();const unit=/\bmilliseconds?\b/.test(desc)?1000:/\bmicroseconds?\b/.test(desc)?1000000:/\bnanoseconds?\b/.test(desc)?1000000000:/\bseconds?\b/.test(desc)?1:null;
 if(!unit)fail('DURATION_UNIT');
 for(const key of ['rowsRead','rowsWritten'])f(s?.periodic,key);f(s?.invocation,'requests');const b=f(s?.storage,'storedBytes');if(!/bytes?\b/i.test(b.description??''))fail('STORAGE_UNIT');
 return unit;
}
function parseUsage(b,unit){
 const accounts=b?.data?.viewer?.accounts;if(!Array.isArray(accounts)||accounts.length!==1)fail('ACCOUNT');
 const {inv,periodic,storage}=accounts[0];
 if(!Array.isArray(inv)||inv.length!==1||!Array.isArray(periodic)||periodic.length!==1||!Array.isArray(storage)||storage.length===0||storage.length>=1000)fail('NO_DATA_OR_PAGINATION');
 const a=inv[0].sum,p=periodic[0].sum;
 if(!integer(a?.requests)||!finite(p?.activeTime)||!integer(p?.rowsRead)||!integer(p?.rowsWritten)||![1,1000,1000000,1000000000].includes(unit)||
 storage.some(o=>typeof o?.dimensions?.objectId!=='string'||!o.dimensions.objectId||!integer(o?.max?.storedBytes))||new Set(storage.map(x=>x.dimensions.objectId)).size!==storage.length)fail('METRIC');
 const doGbSeconds=Math.ceil(p.activeTime/unit*0.128),doStorageBytes=storage.reduce((n,o)=>n+o.max.storedBytes,0);
 if(!integer(doGbSeconds)||!integer(doStorageBytes))fail('METRIC');
 return {doRequests:a.requests,doGbSeconds,doStorageBytes,doRowsRead:p.rowsRead,doRowsWritten:p.rowsWritten};
}
function parseLogQuota(limit,usage,day){
 if(limit?.plan!=='free'||limit.status!=='normal'||limit.sample_rate!==1||!['events','bytes'].includes(limit.limit?.unit)||!integer(limit.limit?.daily)||!Array.isArray(usage?.breakdown)||!integer(usage.events)||usage.breakdown.some(x=>Date.parse(x.bin)!==Date.parse(day+'T00:00:00.000Z')||!integer(x.count)||!integer(x.eventSize))||usage.breakdown.reduce((n,x)=>n+x.count,0)!==usage.events)fail('LOG_QUOTA');
 return {logUnit:limit.limit.unit,logLimit:limit.limit.unit==='bytes'?limit.limit.daily:Math.min(limit.limit.daily,200000),logUsage:limit.limit.unit==='bytes'?usage.breakdown.reduce((n,x)=>n+x.eventSize,0):usage.events};
}
async function observeQuota({gql,observation,quota,workerQuota,now,unit}){
 verifyFreePlan(FREE_OBSERVATION,now);
 const day=new Date(now).toISOString().slice(0,10),d=await quota(now),w=await workerQuota(now),u=unit??verifyMetricSchema(await gql({query:INTROSPECTION})),usage=parseUsage(await gql({query:USAGE,variables:{accountTag:ACCOUNT,day}}),u);
 if(d?.withinReserve!==true||d.day!==day||w?.state!=='MEASURED_ESTIMATE'||w.periodStart?.slice(0,10)!==day)fail('EXISTING_RESERVE');
 const log=parseLogQuota(await observation('/observability/usage/limit'),await observation('/workers/observability/usage?from='+String(Date.parse(day+'T00:00:00.000Z'))+'&to='+String(now)),day);
 return {unit:u,q:{freePlan:true,day,at:now,d1Read:d.rowsRead,d1Write:d.rowsWritten,workerRequests:w.requests,...usage,...log}};
}
module.exports={FREE_OBSERVATION,verifyFreePlan,INTROSPECTION,USAGE,verifyMetricSchema,parseUsage,parseLogQuota,observeQuota};
