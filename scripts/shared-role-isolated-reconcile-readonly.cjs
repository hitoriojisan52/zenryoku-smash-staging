'use strict';
// GEN216: check fixed resources after failed initial dispatch, without mutation.
// No use of permit/runner, no user rows, no retry, no provider bodies in logs.
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const WORKER='5d5a776ed15e45bdbff8d7c4ad6d5ca7',DB='d8155e91-46bc-4399-9a40-4a4b01065df8';
const BASE='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT;
const SQL="SELECT COUNT(*) AS n FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL";
const uint=x=>Number.isSafeInteger(x)&&x>=0;
const result=(state,extra={})=>({state,...extra,readOnly:true,deploymentAllowed:false,retryAllowed:false});
async function reconcileUnusedTarget({account,token,baseline:b,workflow:w,fetcher=fetch,clock=Date.now}={}){
 if(account!==ACCOUNT||typeof token!=='string'||!/^\S{20,500}$/.test(token))return result('SCOPE');
 const fresh=x=>{const t=clock(),a=Date.parse(x?.observedAt);return uint(t)&&t<=8640000000000000&&Number.isFinite(a)&&a<=t&&t-a<=300000&&x?.day===new Date(t).toISOString().slice(0,10)&&x.day===new Date(a).toISOString().slice(0,10)};
 if(!fresh(b)||!fresh(w)||b.readOnly!==true||w.readOnly!==true||b.targetPrivateUndeployed!==true||w.deploymentAllowed!==false)return result('SCOPE_OR_STALE');
 const d=b.d1,k=b.worker;
 if(!fresh(d)||d.withinReserve!==true||!uint(d.rowsRead)||!uint(d.rowsWritten)||d.rowsRead+50000>=3500000||d.rowsWritten+2000>=70000||k?.state!=='MEASURED_ESTIMATE'||!uint(k.requests)||k.requests+100>=70000||k.periodStart!==b.day+'T00:00:00.000Z'||!fresh({day:b.day,observedAt:k.periodEnd}))return result('QUOTA');
 if([b.doInvocations,b.doPeriodic,b.doStorage].some(x=>x?.state!=='NO_DATA'))return result('DO_NOT_EMPTY_OR_UNKNOWN');
 if(w.workflows?.state!=='COMPLETE'||w.workflows.count!==0||w.workflows.fixedNameAbsent!==true||w.workflows.isolatedWorkerAbsent!==true||w.namespaces?.state!=='COMPLETE'||w.namespaces.count!==0)return result('INVENTORY_NOT_EMPTY_OR_UNKNOWN');
 if(!['GRAPHQL_ERROR','NO_DATA','MEASURED_ESTIMATE','UNKNOWN'].includes(w.steps?.state)||w.steps?.causes?.some(x=>['AUTH_OR_PERMISSION','RATE_OR_RESOURCE_LIMIT'].includes(x)))return result('PROTECTED_DIAGNOSTIC_ERROR');
 async function read(path,body){
  if(!fresh(b)||!fresh(w))return {state:'STALE'};
  let r,j;try{r=await fetcher(BASE+path,{method:body?'POST':'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});if(r?.redirected!==false)return {state:'INVALID_RESPONSE'};if(r.status===401||r.status===403)return {state:'ACCESS_DENIED'};if(r.status===429)return {state:'RATE_LIMIT'};if(r.ok!==true)return {state:'HTTP_ERROR'};j=await r.json()}catch{return {state:'UNAVAILABLE'}}
  if(!fresh(b)||!fresh(w))return {state:'STALE'};
  if(j?.success!==true||j.errors!=null&&(!Array.isArray(j.errors)||j.errors.length)||!Array.isArray(j.result))return {state:'INVALID_RESPONSE'};
  return {state:'OK',rows:j.result,info:j.result_info};
 }
 const v=await read('/workers/workers/'+WORKER+'/versions?page=1&per_page=100');
 if(v.state!=='OK')return result('VERSION_'+v.state);
 if(v.info?.page!==1||v.info.per_page!==100||v.info.count!==v.rows.length||v.info.total_count!==v.rows.length||v.rows.length>100)return result('VERSION_INCOMPLETE');
 if(v.rows.length!==0)return result('VERSION_EXISTS',{versionCount:v.rows.length});
 const q=await read('/d1/database/'+DB+'/query',{sql:SQL,params:[]});
 if(q.state!=='OK')return result('SCHEMA_'+q.state,{versionCount:0});
 const x=q.rows[0],n=x?.results?.[0]?.n;
 if(q.rows.length!==1||x?.success!==true||!Array.isArray(x.results)||x.results.length!==1||Object.keys(x.results[0]??{}).join(',')!=='n'||!uint(n)||!uint(x.meta?.rows_read)||x.meta.rows_read>50000||x.meta.rows_written!==0)return result('SCHEMA_UNKNOWN',{versionCount:0});
 return result(n===0?'UNUSED_TARGET_OBSERVED':'SCHEMA_EXISTS',{versionCount:0,schemaObjectCount:n,rowsRead:x.meta.rows_read,rowsWritten:0,workflowCount:0,namespaceCount:0,serviceUnavailableMatches:w.serviceUnavailableMatches===true});
}
module.exports={reconcileUnusedTarget};