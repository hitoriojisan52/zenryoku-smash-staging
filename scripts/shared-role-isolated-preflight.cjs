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
async function observe({account,revision,token,fetcher=fetch,clock=Date.now}={}){
 if(!accountOk(account)||!shaOk(revision)||!tokenOk(token))stop('CONFIG');
 const get=async endpoint=>{
  let r,b;
  try{r=await fetcher(base+account+endpoint,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)})}catch{stop('UNAVAILABLE')}
  if(r?.status===401||r?.status===403)stop('ACCESS_DENIED');
  if(r?.status===429)stop('RATE_LIMIT');
  if(r?.ok!==true||r.redirected!==false)stop('HTTP');
  try{b=await r.json()}catch{stop('RESPONSE')}
  if(b?.success!==true||!Array.isArray(b.errors)||b.errors.length||!Array.isArray(b.result))stop('RESPONSE');
  return b;
 };
 async function list(endpoint){
  const rows=[];let total;
  for(let page=1;page<=10;page++){
   const b=await get(endpoint+'?page='+page+'&per_page=100'),i=b.result_info;
   if(!i||i.page!==page||i.per_page!==100||i.count!==b.result.length||!Number.isSafeInteger(i.total_count)||i.total_count<0||i.total_count>1000||(total!==undefined&&total!==i.total_count)||b.result.length>100)stop('PAGINATION');
   total=i.total_count;rows.push(...b.result);
   if(rows.length>total)stop('PAGINATION');
   if(rows.length===total)return {complete:true,rows};
   if(b.result.length!==100)stop('PAGINATION');
  }
  stop('PAGINATION');
 }
 const workers=await list('/workers/workers');
 const databases=await list('/d1/database');
 // Do not emit IDs, existing names, token or provider bodies.
 const quota=await checkQuota({account,token,fetcher,now:clock()});
 const normalize=(items,k,regex)=>{
  if(items.some(x=>typeof x.name!=='string'||!x.name||!regex.test(x[k]||'')))stop('INVENTORY');
  const rows=items.map(x=>({id:x[k],name:x.name})).sort((a,b)=>a.id.localeCompare(b.id));
  if(new Set(rows.map(x=>x.id)).size!==rows.length||new Set(rows.map(x=>x.name)).size!==rows.length)stop('INVENTORY_DUPLICATE');
  return rows;
 };
 const w=normalize(workers.rows,'id',/^[a-f0-9]{32}$/),d=normalize(databases.rows,'uuid',/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/);
 if(w.some(x=>x.name==='zenryoku-smash-shared-role-isolated')||d.some(x=>x.name==='zenryoku-smash-shared-role-isolated-d1'))stop('ALREADY_EXISTS_RECONCILE');
 if(quota.withinReserve!==true||quota.rowsRead+50000>=3500000||quota.rowsWritten+2000>=70000)stop('QUOTA_RESERVE');
 const end=clock(),at=Date.parse(quota.observedAt);
 if(!Number.isFinite(end)||end<at||end-at>300000||new Date(end).toISOString().slice(0,10)!==quota.day)stop('QUOTA_UNKNOWN');
 const plan={proofDigest:digest({account,revision,observedAt:quota.observedAt,workerInventoryDigest:digest(w),databaseInventoryDigest:digest(d)})};
 return {workerCount:workers.rows.length,databaseCount:databases.rows.length,quota,proofDigest:plan.proofDigest,readOnly:true,freePlanProven:false,creationPermissionProven:false,deploymentAllowed:false};
}
if(require.main===module){
 const env=process.env;
 if(env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.ZS_ISOLATED_ACCOUNT_ID!=='5817f07a73dbb56011012074ce1b11c5'){
  console.error('ISOLATED_PREFLIGHT_SCOPE');process.exitCode=1;
 }else observe({account:env.ZS_ISOLATED_ACCOUNT_ID,revision:env.GITHUB_SHA,token:env.ZS_ISOLATED_PROVISION_TOKEN}).then(x=>console.log('ISOLATED_PREFLIGHT_RESULT '+JSON.stringify(x))).catch(e=>{const msg=String(e?.message||'');console.error(/^(ISOLATED_PREFLIGHT_|SHARED_ISOLATED_PROVISION_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(msg)?msg:'ISOLATED_PREFLIGHT_UNKNOWN');process.exitCode=1});
}
module.exports={observe};
