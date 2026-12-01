'use strict';
// Provision only empty, unpublished resources. No deployment, SQL, binding,
// domain, token management, or mutation of an existing resource.
const WORKER='zenryoku-smash-app-native-production';
const DB='zenryoku-smash-app-native-production-d1';
const REPO='hitoriojisan52/zenryoku-smash-staging';
const stop=code=>{throw Error('PRODUCTION_EMPTY_NO_GO_'+code)};
function validate(env,mode){
 if(!['inspect','create'].includes(mode)||env.GITHUB_REPOSITORY!==REPO||
    env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||
    env.GITHUB_RUN_ATTEMPT!=='1'||! /^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||
    env.ZS_APP_PROD_EXPECTED_SHA!==env.GITHUB_SHA)stop('MANUAL_EXACT_MAIN_ONLY');
 if(env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true')stop('FREE_ACCOUNT_ATTESTATION_REQUIRED');
 if(!/^[a-f0-9]{32}$/.test(env.ZS_APP_PROD_ACCOUNT_ID||'')||!/^\S{20,500}$/.test(env.ZS_APP_PROD_BOOTSTRAP_TOKEN||''))stop('CONFIG');
 if(mode==='create'&&env.ZS_APP_PROD_EMPTY_APPROVAL!=='20261201-empty-only')stop('APPROVAL');
 return {account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN};
}
const isWorker=w=>w?.name===WORKER&&/^[a-f0-9]{32}$/.test(w.id||'')&&w.deployed_on===null&&w.subdomain?.enabled===false&&w.subdomain?.previews_enabled===false;
const isDb=d=>d?.name===DB&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(d.uuid||'');
async function run(env,mode,{fetcher=fetch,proveMain,report=()=>{},signalFactory=()=>AbortSignal.timeout(12000)}={}){
 const c=validate(env,mode);
 if(typeof proveMain!=='function'||!await proveMain(env.GITHUB_SHA))stop('MAIN_CHANGED');
 async function cf(method,path,data){
  let res,body;try{res=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+path,{method,redirect:'manual',headers:{authorization:'Bearer '+c.token,accept:'application/json',...(data?{'content-type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{}),signal:signalFactory()});body=await res.json();}
  catch{stop(method==='POST'?'RESULT_UNKNOWN':'METADATA_UNAVAILABLE')}
  if(!res.ok||res.redirected||body?.success!==true)stop(method==='POST'?'RESULT_UNKNOWN':'METADATA_UNAVAILABLE');
  return body;
 }
 const workers='/workers/workers',dbs='/d1/database';
 async function list(path){
  const b=await cf('GET',path+'?page=1&per_page=100'),a=b.result,i=b.result_info;
  if(!Array.isArray(a)||i?.page!==1||i?.total_count!==a.length||i?.count!==a.length||a.length>100)stop('INVENTORY_INCOMPLETE');
  return a;
 }
 async function inventory(){return {workers:await list(workers),databases:await list(dbs)}}
 const before=await inventory();
 const summarize=x=>({workers:x.workers.length,databases:x.databases.length,targetWorker:x.workers.filter(w=>w.name===WORKER).length,targetDatabase:x.databases.filter(d=>d.name===DB).length,closedWorker:x.workers.some(isWorker)});
 report('INVENTORY',summarize(before));
 if(mode==='inspect')return summarize(before);
 // Fresh dedicated account only. Even an exact existing name means stop
 // and reconcile previous result; no upsert and no automatic retry.
 if(before.workers.length||before.databases.length)stop('EXISTING_RESOURCES_INSPECT_ONLY');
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
