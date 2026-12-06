'use strict';
// Read-only Cloudflare transport. No deployment or creation entry point.
// POST only to the existing account-wide quota GraphQL read query.
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {createHash}=require('node:crypto');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const stop=x=>{throw Error('ISOLATED_PREFLIGHT_'+x)};
const accountOk=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const shaOk=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const tokenOk=x=>typeof x==='string'&&/^\S{20,500}$/.test(x);
const base='https://api.cloudflare.com/client/v4/accounts/';
const NAME='zenryoku-smash-shared-role-isolated',DBNAME=NAME+'-d1';
async function inspect({account,revision,token,fetcher=fetch,clock=Date.now,diagnostic=()=>{}}={}){
 if(!accountOk(account)||!shaOk(revision)||!tokenOk(token))stop('CONFIG');
 const get=async (endpoint,kind)=>{
  let r,b;
  try{r=await fetcher(base+account+endpoint,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)})}catch{stop('UNAVAILABLE')}
  if(r?.status===401||r?.status===403)stop('ACCESS_DENIED');
  if(r?.status===429)stop('RATE_LIMIT');
  if(r?.ok!==true||r.redirected!==false)stop('HTTP');
  const type=v=>v===null?'null':Array.isArray(v)?'array':typeof v;
  try{b=await r.json()}catch{diagnostic({kind,status:r.status,json:false});stop(kind+'_JSON')}
  // Only fixed labels, booleans, shape types and bounded numeric metadata.
  // Never log response body, error messages, names, IDs, headers or credentials.
  const info=b?.result_info,errors=b?.errors;
  diagnostic({kind,status:r.status,json:true,bodyType:type(b),success:b?.success===true?'true':b?.success===false?'false':type(b?.success),errorsType:type(errors),errorCount:Array.isArray(errors)?Math.min(errors.length,100):null,errorCodes:Array.isArray(errors)?errors.slice(0,5).map(e=>Number.isSafeInteger(e?.code)&&e.code>=1000&&e.code<=999999?e.code:null):[],resultType:type(b?.result),resultCount:Array.isArray(b?.result)?Math.min(b.result.length,1001):null,infoType:type(info),page:Number.isSafeInteger(info?.page)?info.page:null,perPage:Number.isSafeInteger(info?.per_page)?info.per_page:null,count:Number.isSafeInteger(info?.count)?info.count:null,totalCount:Number.isSafeInteger(info?.total_count)?info.total_count:null});
  if(b?.success!==true)stop(kind+'_SUCCESS');
  // Live run 47634225409: Workers beta list HTTP 200, success:true,
  // errors:null, result array, complete 9/9 pagination. This is an empty
  // error envelope only for WORKERS; no relaxation for D1 or nonempty errors.
  if(errors!==undefined&&!(kind==='WORKERS'&&errors===null)&&(!Array.isArray(errors)||errors.length))stop(kind+'_ERRORS');
  if(!Array.isArray(b.result))stop(kind+'_RESULT');
  return b;
 };
 async function list(endpoint,kind){
  const rows=[];let total;
  for(let page=1;page<=10;page++){
   const b=await get(endpoint+'?page='+page+'&per_page=100',kind),i=b.result_info;
   if(!i||i.page!==page||i.per_page!==100||i.count!==b.result.length||!Number.isSafeInteger(i.total_count)||i.total_count<0||i.total_count>1000||(total!==undefined&&total!==i.total_count)||b.result.length>100)stop('PAGINATION');
   total=i.total_count;rows.push(...b.result);
   if(rows.length>total)stop('PAGINATION');
   if(rows.length===total)return {complete:true,rows};
   if(b.result.length!==100)stop('PAGINATION');
  }
  stop('PAGINATION');
 }
 // Inventory and quota checks are independent reads. Gather all three
 // outcomes once when a shape fails; stop immediately on transport/auth/rate
 // failures. Never issue a creation request or treat incomplete proof as pass.
 const failures=[];
 async function attempt(kind,f){
  try{return await f()}catch(e){
   const msg=String(e?.message||'');
   if(/ACCESS_DENIED|RATE_LIMIT|UNAVAILABLE|_HTTP|_CONFIG/.test(msg))throw e;
   const code=/^(ISOLATED_PREFLIGHT_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z0-9_]+$/.test(msg)?msg:'ISOLATED_PREFLIGHT_UNKNOWN';
   diagnostic({kind,outcome:code});failures.push(code);return null;
  }
 }
 const workers=await attempt('WORKERS',()=>list('/workers/workers','WORKERS'));
 const databases=await attempt('D1',()=>list('/d1/database','D1'));
 const quota=await attempt('QUOTA',()=>checkQuota({account,token,fetcher,now:clock()}));
 if(quota)diagnostic({kind:'QUOTA',withinReserve:quota.withinReserve,rowsRead:quota.rowsRead,rowsWritten:quota.rowsWritten,day:quota.day});
 if(failures.length)throw Error(failures[0]);
 const normalize=(items,k,regex)=>{
  if(items.some(x=>!x||typeof x!=='object'||typeof x.name!=='string'||!x.name||!regex.test(x[k]||'')))stop('INVENTORY');
  const rows=items.map(x=>({id:x[k],name:x.name})).sort((a,b)=>a.id.localeCompare(b.id));
  if(new Set(rows.map(x=>x.id)).size!==rows.length||new Set(rows.map(x=>x.name)).size!==rows.length)stop('INVENTORY_DUPLICATE');
  return rows;
 };
 const w=normalize(workers.rows,'id',/^[a-f0-9]{32}$/),d=normalize(databases.rows,'uuid',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
 if(w.some(x=>x.name===NAME)||d.some(x=>x.name===DBNAME))stop('ALREADY_EXISTS_RECONCILE');
 if(quota.withinReserve!==true||quota.rowsRead+50000>=3500000||quota.rowsWritten+2000>=70000)stop('QUOTA_RESERVE');
 const end=clock(),at=Date.parse(quota.observedAt);
 if(!Number.isFinite(end)||end<at||end-at>300000||new Date(end).toISOString().slice(0,10)!==quota.day)stop('QUOTA_UNKNOWN');
 const plan={proofDigest:digest({account,revision,observedAt:quota.observedAt,workerInventoryDigest:digest(w),databaseInventoryDigest:digest(d)})};
 const summary={workerCount:workers.rows.length,databaseCount:databases.rows.length,quota,proofDigest:plan.proofDigest,readOnly:true,freePlanProven:false,creationPermissionProven:false,deploymentAllowed:false};
 // The raw snapshot remains in memory for the separately gated creation runner.
 return {summary,workers,databases,quota};
}
async function observe(options){return (await inspect(options)).summary;}
if(require.main===module){
 const env=process.env;
 if(env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.ZS_ISOLATED_ACCOUNT_ID!=='5817f07a73dbb56011012074ce1b11c5'){
  console.error('ISOLATED_PREFLIGHT_SCOPE');process.exitCode=1;
 }else observe({account:env.ZS_ISOLATED_ACCOUNT_ID,revision:env.GITHUB_SHA,token:env.ZS_ISOLATED_PROVISION_TOKEN,diagnostic:x=>console.log('ISOLATED_PREFLIGHT_DIAGNOSTIC '+JSON.stringify(x))}).then(x=>console.log('ISOLATED_PREFLIGHT_RESULT '+JSON.stringify(x))).catch(e=>{const msg=String(e?.message||'');console.error(/^(ISOLATED_PREFLIGHT_|SHARED_ISOLATED_PROVISION_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z0-9_]+$/.test(msg)?msg:'ISOLATED_PREFLIGHT_UNKNOWN');process.exitCode=1});
}
module.exports={observe,inspect,NAME,DBNAME};
