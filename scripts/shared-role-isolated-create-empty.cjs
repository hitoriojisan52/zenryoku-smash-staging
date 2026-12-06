'use strict';
// Single-purpose first creation: no upload, SQL, invocation, delete, upgrade,
// billing API, existing-resource adoption, retry or cleanup. User must attest
// the current Workers Free plan in the owner-only dispatch; API usage is read
// afresh under the existing shared stage lock. Paid subscription is never enabled.
const {execFileSync}=require('node:child_process');
const {inspect}=require('./shared-role-isolated-preflight.cjs');
const {preflight,verifyWorker,verifyDatabase,verifyCreated,NAME,DBNAME}=require('./shared-role-isolated-provision.cjs');
const {checkWorkerAnalytics}=require('./shared-worker-analytics.cjs');
const REPO='hitoriojisan52/zenryoku-smash-staging',ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const WORKFLOW='.github/workflows/shared-role-isolated-create-empty.yml';
const stop=x=>{throw Error('ISOLATED_CREATE_'+x)};
const validId=(x,k)=>typeof x==='string'&&(k==='WORKER'?/^[a-f0-9]{32}$/:/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/).test(x);
function assertExecution(e){
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!=='1459765623'||e.GITHUB_ACTOR_ID!=='357278270'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='create-empty'||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==e.GITHUB_SHA||e.ZS_ISOLATED_ACCOUNT_ID!==ACCOUNT||e.ZS_ISOLATED_FREE_CONFIRMED!=='true'||!/^\d+$/.test(e.GITHUB_RUN_ID||''))stop('EXECUTION');
}
async function createEmpty({account,revision,token,freeConfirmed,proveCurrent,fetcher=fetch,clock=Date.now,emit=()=>{}}={}){
 if(account!==ACCOUNT||!freeConfirmed||typeof proveCurrent!=='function'||!/^[a-f0-9]{40}$/.test(revision||'')||!/^\S{20,500}$/.test(token||''))stop('SCOPE');
 const current=async()=>{if(await proveCurrent(revision)!==true)stop('MAIN_CHANGED')};
 await current();
 const snap=await inspect({account,revision,token,fetcher,clock,diagnostic:x=>emit({kind:'PREFLIGHT',...x})});
 const p=preflight({account,revision,quota:snap.quota,now:clock(),workers:snap.workers,databases:snap.databases});
 // Free account limits: 100 Workers / 10 D1 DBs. New empty resources
 // add no scheduled/runtime requests and run no SQL.
 if(snap.summary.workerCount>=100||snap.summary.databaseCount>=10)stop('RESOURCE_LIMIT');
 const wq=await checkWorkerAnalytics({account,token,fetcher,now:clock()});
 if(wq.state!=='MEASURED_ESTIMATE'||!Number.isSafeInteger(wq.requests)||wq.requests<0||wq.requests+100>=70000)stop('WORKER_QUOTA_'+(wq.state==='MEASURED_ESTIMATE'?'RESERVE':(['NO_DATA','ACCESS_DENIED','RATE_LIMIT','UNAVAILABLE','UNKNOWN','HTTP_ERROR','INVALID_RESPONSE','GRAPHQL_ERROR','CONFIG'].includes(wq.state)?wq.state:'UNKNOWN')));
 emit({kind:'QUOTA',d1RowsRead:snap.quota.rowsRead,d1RowsWritten:snap.quota.rowsWritten,workerRequestsEstimate:wq.requests,workerCount:snap.summary.workerCount,databaseCount:snap.summary.databaseCount,freePlanUserConfirmed:true});
 const fresh=async()=>{
  await current();
  const n=clock(),d=new Date(n).toISOString().slice(0,10),q=Date.parse(snap.quota.observedAt),w=Date.parse(wq.periodEnd);
  if(!Number.isFinite(n)||!Number.isFinite(q)||!Number.isFinite(w)||n<q||n<w||n-q>300000||n-w>300000||d!==snap.quota.day||d!==wq.periodEnd.slice(0,10))stop('STALE_QUOTA');
 };
 const request=async({method,url,body},kind)=>{
  let r,b;
  try{r=await fetcher(url,{method,redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json',...(method==='POST'?{'content-type':'application/json'}:{})},...(method==='POST'?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)});}catch{stop(kind+'_'+method+'_RECONCILE')}
  if(r?.ok!==true||r.redirected!==false)stop(kind+'_'+method+'_RECONCILE');
  try{b=await r.json()}catch{stop(kind+'_'+method+'_RECONCILE')}
  if(b?.success!==true||(b.errors!==undefined&&!(kind==='WORKER'&&b.errors===null)&&(!Array.isArray(b.errors)||b.errors.length))||!b.result||typeof b.result!=='object'||Array.isArray(b.result))stop(kind+'_'+method+'_RECONCILE');
  return b.result;
 };
 const stamp=(s,started)=>{const t=Date.parse(s);if(!Number.isFinite(t)||t<started-30000||t>clock()+30000)stop('CREATED_TIME_RECONCILE');return s};
 await fresh();
 let started=clock();
 const worker=await request(p.worker,'WORKER');
 if(validId(worker.id,'WORKER')&&worker.name===NAME&&!p.expected.workerIds.includes(worker.id))emit({kind:'WORKER_ACK',workerId:worker.id});
 verifyWorker(p,worker);
 stamp(worker.created_on,started);
 // Independent exact immutable-ID readback, not a name lookup or POST receipt.
 const wr=await request({method:'GET',url:p.worker.url+'/'+worker.id},'WORKER');
 verifyWorker(p,wr);
 if(wr.id!==worker.id||wr.created_on!==worker.created_on)stop('WORKER_READBACK_RECONCILE');
 emit({kind:'WORKER_VERIFIED',workerId:wr.id});
 await fresh();
 started=clock();
 const db=await request(p.database,'D1');
 if(validId(db.uuid,'D1')&&db.name===DBNAME&&!p.expected.databaseIds.includes(db.uuid))emit({kind:'D1_ACK',databaseId:db.uuid});
 verifyDatabase(p,db);
 stamp(db.created_at,started);
 const dr=await request({method:'GET',url:p.database.url+'/'+db.uuid},'D1');
 verifyDatabase(p,dr);
 if(dr.uuid!==db.uuid||dr.created_at!==db.created_at)stop('D1_READBACK_RECONCILE');
 await current();
 const result=verifyCreated(p,wr,dr);
 return {...result,readbackVerified:true,freePlanUserConfirmed:true,workerCountBefore:snap.summary.workerCount,databaseCountBefore:snap.summary.databaseCount};
}
if(require.main===module){
 (async()=>{
  const e=process.env;assertExecution(e);
  const proveCurrent=async rev=>{
   try{return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev&&execFileSync('git',['ls-remote','origin','refs/heads/main'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev+'\trefs/heads/main'}catch{return false}
  };
  const result=await createEmpty({account:e.ZS_ISOLATED_ACCOUNT_ID,revision:e.GITHUB_SHA,token:e.ZS_ISOLATED_PROVISION_TOKEN,freeConfirmed:e.ZS_ISOLATED_FREE_CONFIRMED==='true',proveCurrent,emit:x=>console.log('ISOLATED_CREATE_EVENT '+JSON.stringify(x))});
  console.log('ISOLATED_CREATE_RESULT '+JSON.stringify(result));
 })().catch(e=>{const s=String(e?.message||'');console.error(/^(ISOLATED_CREATE_|ISOLATED_PREFLIGHT_|SHARED_ISOLATED_PROVISION_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z0-9_]+$/.test(s)?s:'ISOLATED_CREATE_UNKNOWN_RECONCILE');process.exitCode=1});
}
module.exports={createEmpty,assertExecution,ACCOUNT,WORKFLOW};
