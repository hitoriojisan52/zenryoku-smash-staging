'use strict';
// Provision only empty, unpublished resources. No deployment, SQL, binding,
// existing resource mutation, or token management. The one approved account
// setting is the brand subdomain on a verified empty dedicated account.
const {spec}=require('./app-native-production-target.cjs');
const WORKER=spec.worker,DB=spec.database,SUBDOMAIN=spec.subdomain;
const REPO='hitoriojisan52/zenryoku-smash-staging';
const stop=code=>{throw Error('PRODUCTION_EMPTY_NO_GO_'+code)};
function validate(env,mode){
 if(!['inspect','create'].includes(mode)||env.GITHUB_REPOSITORY!==REPO||
    env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||
    env.GITHUB_RUN_ATTEMPT!=='1'||! /^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||
    env.ZS_APP_PROD_EXPECTED_SHA!==env.GITHUB_SHA)stop('MANUAL_EXACT_MAIN_ONLY');
 if(env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true')stop('FREE_ACCOUNT_ATTESTATION_REQUIRED');
 if(!/^[a-f0-9]{32}$/.test(env.ZS_APP_PROD_ACCOUNT_ID||'')||!/^\S{20,500}$/.test(env.ZS_APP_PROD_BOOTSTRAP_TOKEN||''))stop('CONFIG');
 if(mode==='create'&&env.ZS_APP_PROD_EMPTY_APPROVAL!=='20261202-prd-empty-only')stop('APPROVAL');
 return {account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN};
}
const isWorker=w=>w?.name===WORKER&&/^[a-f0-9]{32}$/.test(w.id||'')&&w.deployed_on===null&&w.subdomain?.enabled===false&&w.subdomain?.previews_enabled===false;
const isDb=d=>d?.name===DB&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(d.uuid||'');
async function run(env,mode,{fetcher=fetch,proveMain,report=()=>{},signalFactory=()=>AbortSignal.timeout(12000)}={}){
 const c=validate(env,mode);
 if(typeof proveMain!=='function'||!await proveMain(env.GITHUB_SHA))stop('MAIN_CHANGED');
 async function cf(method,path,data,{allowUnregistered=false}={}){
  let res,body;try{res=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+path,{method,redirect:'manual',headers:{authorization:'Bearer '+c.token,accept:'application/json',...(data?{'content-type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{}),signal:signalFactory()});body=await res.json();}
  catch{report('API_TRANSPORT_FAILURE',{method,operation:path==='/workers/subdomain'?'subdomain':'resource'});stop(method!=='GET'?'RESULT_UNKNOWN':'METADATA_UNAVAILABLE')}
  if(!res.ok||res.redirected||body?.success!==true){
   const codes=Array.isArray(body?.errors)?body.errors.slice(0,10).map(e=>Number.isSafeInteger(e?.code)?e.code:null):[];
   report('API_REJECTED',{method,operation:path==='/workers/subdomain'?'subdomain':'resource',status:Number.isSafeInteger(res.status)?res.status:null,codes});
   // Cloudflare documents 10007 as Worker or workers.dev subdomain not found.
   // Only the account subdomain GET, explicit absence, and initial empty-account
   // check permit provisioning; never treat auth, transport or mixed errors as absence.
   if(allowUnregistered&&method==='GET'&&path==='/workers/subdomain'&&!res.redirected&&[400,404].includes(res.status)&&body?.success===false&&Array.isArray(body.errors)&&body.errors.length===1&&codes[0]===10007)return {result:{subdomain:''}};
   stop(method!=='GET'?'RESULT_UNKNOWN':'METADATA_UNAVAILABLE');
  }
  return body;
 }
 const workers='/workers/workers',dbs='/d1/database';
 async function list(path){
  const b=await cf('GET',path+'?page=1&per_page=100'),a=b.result,i=b.result_info;
  if(!Array.isArray(a)||a.length>100)stop('INVENTORY_INCOMPLETE');
  const complete=i?.page===1&&i?.total_count===a.length&&i?.count===a.length;
  if(!complete){
   const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
   report('INVENTORY_PAGE_INCOMPLETE',{resource:path===workers?'workers':'d1',returned:a.length,page:count(i?.page),count:count(i?.count),totalCount:count(i?.total_count)});
   if(mode!=='inspect')stop('INVENTORY_INCOMPLETE');
  }
  return {items:a,complete};
 }
 async function inventory(){
  const w=await list(workers),d=await list(dbs);
  return {workers:w.items,databases:d.items,complete:w.complete&&d.complete};
 }
 const before=await inventory();
 const subpath='/workers/subdomain';
 async function readSubdomain(allowUnregistered=false){const v=(await cf('GET',subpath,undefined,{allowUnregistered})).result?.subdomain;if(typeof v!=='string'||(v!==''&&!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(v)))stop('SUBDOMAIN_METADATA_UNAVAILABLE');return v;}
 const summarize=x=>({workers:x.workers.length,databases:x.databases.length,targetWorker:x.workers.filter(w=>w.name===WORKER).length,targetDatabase:x.databases.filter(d=>d.name===DB).length,closedWorker:x.workers.some(isWorker)});
 report('INVENTORY',summarize(before));
 if(mode==='inspect'){
  const brandReady=(await readSubdomain(true))===SUBDOMAIN;
  report('BRAND_STATUS',{brandReady});
  const summary=summarize(before);
  const ws=before.workers.filter(w=>w?.name===WORKER),ds=before.databases.filter(d=>d?.name===DB);
  let workerVerified=false,databaseVerified=false,numTables=null;
  if(ws.length===1&&isWorker(ws[0])){
   const w=(await cf('GET',workers+'/'+ws[0].id)).result;
   workerVerified=isWorker(w)&&w.id===ws[0].id;
  }
  if(ds.length===1&&isDb(ds[0])){
   const d=(await cf('GET',dbs+'/'+ds[0].uuid)).result;
   databaseVerified=isDb(d)&&d.uuid===ds[0].uuid;
   if(databaseVerified&&Number.isSafeInteger(d.num_tables)&&d.num_tables>=0)numTables=d.num_tables;
  }
  const result={...summary,inventoryComplete:before.complete,brandReady,workerVerified,databaseVerified,numTables};
  report('READONLY_RECONCILIATION',result);
  return result;
 }
 // Fresh dedicated account only. Even an exact existing name means stop
 // and reconcile previous result; no upsert and no automatic retry.
 if(before.workers.length||before.databases.length)stop('EXISTING_RESOURCES_INSPECT_ONLY');
 if(!await proveMain(env.GITHUB_SHA))stop('MAIN_CHANGED');
 // No fallback/name guessing or repeat PUT after an unknown result. A
 // missing/unreadable provider response is a stop, not proof of absence.
 const current=await readSubdomain(true);
 if(current!==SUBDOMAIN){
  if(current==='')report('BRAND_UNREGISTERED');
  if(!await proveMain(env.GITHUB_SHA))stop('MAIN_CHANGED');
  report('BRAND_SET_INTENT');
  const updated=(await cf('PUT',subpath,{subdomain:SUBDOMAIN})).result;
  if(updated?.subdomain!==SUBDOMAIN)stop('SUBDOMAIN_RESULT_UNKNOWN');
 }
 if(await readSubdomain()!==SUBDOMAIN)stop('SUBDOMAIN_RESULT_UNKNOWN');
 report('BRAND_READY',{origin:spec.origin});
 const brandInventory=await inventory();
 if(brandInventory.workers.length||brandInventory.databases.length)stop('INVENTORY_CHANGED');
 if(!await proveMain(env.GITHUB_SHA))stop('MAIN_CHANGED');
 report('WORKER_CREATE_INTENT');
 const w=(await cf('POST',workers,{name:WORKER,subdomain:{enabled:false,previews_enabled:false},logpush:false,observability:{enabled:false}})).result;
 if(!isWorker(w))stop('WORKER_RESULT_UNKNOWN');
 const observed=(await cf('GET',workers+'/'+w.id)).result;
 if(!isWorker(observed)||observed.id!==w.id)stop('WORKER_RESULT_UNKNOWN');
 report('WORKER_CREATED_UNDEPLOYED');
 // Check both inventories again before creating the database.
 const mid=await inventory();
 if(mid.workers.length!==1||!isWorker(mid.workers[0])||mid.workers[0].id!==w.id||mid.databases.length!==0)stop('INVENTORY_CHANGED');
 if(!await proveMain(env.GITHUB_SHA))stop('MAIN_CHANGED');
 report('D1_CREATE_INTENT');
 const d=(await cf('POST',dbs,{name:DB})).result;
 if(!isDb(d))stop('D1_RESULT_UNKNOWN');
 const after=await inventory();
 if(after.workers.length!==1||!isWorker(after.workers[0])||after.workers[0].id!==w.id||
    after.databases.length!==1||!isDb(after.databases[0])||after.databases[0].uuid!==d.uuid)stop('FINAL_INVENTORY_UNKNOWN');
 if(await readSubdomain()!==SUBDOMAIN)stop('SUBDOMAIN_RESULT_UNKNOWN');
 report('EMPTY_RESOURCES_CREATED',summarize(after));
 // No database query: business emptiness is not claimed solely from metadata.
 return summarize(after);
}
module.exports={run,validate,WORKER,DB};
if(require.main===module){
 const {execFileSync}=require('node:child_process');
 const proveMain=sha=>{try{return execFileSync('git',['ls-remote','origin','refs/heads/main'],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']}).trim()===sha+'\trefs/heads/main'}catch{return false}};
 run(process.env,process.argv[2],{proveMain,report:(event,summary)=>console.log('PRODUCTION_EMPTY_'+event+(summary?' '+JSON.stringify(summary):''))}).catch(e=>{console.error(/^PRODUCTION_EMPTY_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_EMPTY_NO_GO_UNKNOWN');process.exitCode=1});
}
