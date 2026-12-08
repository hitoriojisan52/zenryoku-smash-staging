'use strict';
// Initial construction ONLY. Historical evidence and bounded read-only plan.
// No mutation executor, quota bypass, or production permit is issued here.
const {verifyQuota}=require('./app-native-production-initialization-package.cjs');
const {schemaSql,seedCounts}=require('./app-native-production-schema.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623,ownerId=357278270;
const targetHash='de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667';
const schemaDigest='4b07f6b747dd3b61717a1f7fdfeabbe987657767b111a7218f7a5d32c0de27a4';
const historical=Object.freeze([
 Object.freeze({id:46703211178,job:142842153247,workflow:437261375,path:'.github/workflows/app-native-production-schema.yml',sha:'84084752e3c0742566c98f8972f4d126da53a69c',event:'workflow_dispatch',step:'Exact target schema only (optional one-shot read probe)',name:'schema'}),
 Object.freeze({id:47013020637,job:143935426314,workflow:439037415,path:'.github/workflows/app-native-production-schema-once-20261203.yml',sha:'8d70efff839349890ca36849ccebfee0a0e93fb3',event:'push',step:'One fixed read-only schema catalog, no deployment',name:'schema_once'})
]);
const fail=c=>{throw Error('PRODUCTION_INIT_EVIDENCE_NO_GO_'+c)};
const validInt=n=>Number.isSafeInteger(n)&&n>=0;
const iso=n=>new Date(n).toISOString();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function verifyPlan(plan){
 const expected=plan?.expected;
 if(plan?.digest!==schemaDigest||expected?.tables?.length!==59||expected?.objects?.length!==162||new Set(expected.tables).size!==59||expected.tables.some(n=>!Object.hasOwn(expected.rows||{},n)||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(n))||Object.keys(expected.rows).length!==59||expected.tables.some(n=>!Array.isArray(expected.rows[n])||expected.rows[n].length!==(seedCounts[n]||0)))fail('SCHEMA_DRIFT');
 return expected;
}
// These exact recorded runs are historical evidence, not current row
// counts, current quota, or proof of no out-of-band SQL after verification.
function verifyHistoricalEvidence({plan,target,records}={}){
 verifyPlan(plan);
 if(target!==targetHash||!Array.isArray(records)||records.length!==historical.length)fail('TARGET');
 for(let i=0;i<historical.length;i++){
  const h=historical[i],r=records[i]?.run,j=records[i]?.jobs;
  if(r?.id!==h.id||r.workflow_id!==h.workflow||r.path!==h.path||r.head_sha!==h.sha||r.head_branch!=='main'||r.event!==h.event||r.run_attempt!==1||r.actor?.id!==ownerId||r.repository?.id!==repoId||r.head_repository?.id!==repoId||r.status!=='completed'||r.conclusion!=='success')fail('HISTORY_RUN');
  if(j?.total_count!==1||!Array.isArray(j.jobs)||j.jobs.length!==1)fail('HISTORY_JOB');
  const job=j.jobs[0];
  if(job.id!==h.job||job.name!==h.name||job.run_id!==h.id||job.head_sha!==h.sha||job.status!=='completed'||job.conclusion!=='success'||!Array.isArray(job.steps)||job.steps.filter(s=>s.name===h.step&&s.status==='completed'&&s.conclusion==='success').length!==1)fail('HISTORY_JOB');
 }
 return Object.freeze({targetHash,schemaDigest,historicalSchemaVerified:true,historicalEmptyBusinessRows:true,currentSchemaVerified:false,currentBusinessRowsVerified:false,accountQuotaVerified:false,deploymentAllowed:false});
}
// The authoritative readers must be the existing strict GraphQL readers.
// Capture actual observations or an exact typed missing result. Never make
// up zero metrics, or convert any other error into missing.
async function collectInitialQuotaEvidence({account,token,fetcher=fetch,clock=Date.now,requireD1Measured=false}={}){
 if(!/^[a-f0-9]{32}$/.test(account||'')||!/^\S{20,500}$/.test(token||'')||typeof fetcher!=='function'||typeof clock!=='function')fail('QUOTA_CONFIG');
 const start=clock();if(!Number.isFinite(start))fail('QUOTA_WINDOW');
 const day=iso(start).slice(0,10);
 function current(){
  const n=clock();if(!Number.isFinite(n)||n<start||n-start>300000||iso(n).slice(0,10)!==day)fail('QUOTA_WINDOW');return n;
 }
 const {checkQuota}=require('./d1-quota-preflight.cjs');
 const {checkWorkerQuota}=require('./app-native-production-initialization-preflight.cjs');
 const missing=n=>Object.freeze({state:'NO_DATA',day,observedAt:iso(n)});
 let d1,worker;const dAt=current();
 try{
  const q=await checkQuota({account,token,fetcher,now:dAt});verifyQuota(q,current());
  d1=Object.freeze({state:'observed',...q});
 }catch(e){if(e?.message!=='ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA'||requireD1Measured)throw e;d1=missing(dAt)}
 const wAt=current();
 try{
  const q=await checkWorkerQuota({account,token,fetcher,now:wAt}),now=current();
  if(q.day!==day||q.observedAt!==iso(wAt)||!validInt(q.requests)||q.withinReserve!==true||q.requests+1000>=70000||now-wAt>300000)fail('WORKER_RESERVE');
  worker=Object.freeze({state:'observed',...q});
 }catch(e){if(e?.message!=='PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_NO_DATA')throw e;worker=missing(wAt)}
 current();
 return Object.freeze({day,d1,worker,accountQuotaVerified:d1.state==='observed'&&worker.state==='observed',deploymentAllowed:false});
}
// Reuse current exact schema and historical digest. Cap every result set to
// expected rows + one sentinel, including business tables expected empty.
// No COUNT(*) scan of potentially populated business tables. SQL is fixed
// from validated plan; never accept arbitrary query strings at runtime.
// This is a candidate plan, not authorization to execute SQL on production.
function boundedSchemaReadPlan(plan){
 const e=verifyPlan(plan);
 // Only nonpersonal seed tables need their values. An unexpected business
 // row must stop initialization without reading any of its fields.
 const seeds=e.tables.map(n=>Object.freeze({sql:Object.hasOwn(seedCounts,n)?'SELECT * FROM "'+n+'" LIMIT '+(seedCounts[n]+1):'SELECT 1 AS occupied FROM "'+n+'" LIMIT 1',params:Object.freeze([])}));
 return Object.freeze([Object.freeze([{sql:schemaSql+' LIMIT 163',params:Object.freeze([])}].map(Object.freeze)),Object.freeze(seeds)]);
}
function verifySchemaCatalog(plan,results){
 const e=verifyPlan(plan);
 const actual=results.map(o=>({type:o.type,name:o.name,tbl_name:o.tbl_name,sql:o.sql}));
 if(!same(actual,e.objects))fail('SCHEMA_CHANGED');
}
function recordBatch(batch,expected,used){
 if(!Array.isArray(batch)||batch.length!==expected.length)fail('READ_SHAPE');
 for(const r of batch){
  if(r?.success!==true||!Array.isArray(r.results)||!validInt(r.meta?.rows_read)||r.meta?.rows_written!==0)fail('READ_METRICS');
  used.reads+=r.meta.rows_read;if(!validInt(used.reads)||used.reads>2048)fail('READ_BUDGET');
 }
}
function verifyBoundedSchemaRead(plan,responses){
 const e=verifyPlan(plan),queries=boundedSchemaReadPlan(plan);
 if(!Array.isArray(responses)||responses.length!==queries.length)fail('READ_SHAPE');
 const used={reads:0};
 recordBatch(responses[0],queries[0],used);verifySchemaCatalog(plan,responses[0][0].results);
 recordBatch(responses[1],queries[1],used);
 const canonical=rows=>rows.map(r=>JSON.stringify(Object.fromEntries(Object.keys(r).sort().map(k=>[k,r[k]])))).sort();
 if(e.tables.some((n,i)=>!same(canonical(responses[1][i].results),canonical(e.rows[n]))))fail('ROW_CHANGED');
 return Object.freeze({currentSchemaVerified:true,currentBusinessRowsVerified:true,rowsRead:used.reads,rowsWritten:0,accountQuotaVerified:false,deploymentAllowed:false});
}
// One-shot library, no production credentials or authority. A future
// reviewed execution adapter must supply the exact target-scoped read
// transport and check current main, permit, exclusivity and quota evidence.
function createBoundedSchemaInspector({plan,readBatch,assertScope,clock=Date.now,onBatchVerified}={}){
 const queries=boundedSchemaReadPlan(plan);
 if([readBatch,assertScope,clock].some(f=>typeof f!=='function')||onBatchVerified!==undefined&&typeof onBatchVerified!=='function')fail('READ_SCOPE');
 let attempted=false;
 return async()=>{
  if(attempted)fail('READ_REPEAT_NO_RETRY');attempted=true;
  const start=clock();if(!Number.isFinite(start))fail('READ_WINDOW');
  const scope=async()=>{
   const n=clock();if(!Number.isFinite(n)||n<start||n-start>300000||iso(n).slice(0,10)!==iso(start).slice(0,10)||(await assertScope())!==true)fail('READ_SCOPE');
  };
  const used={reads:0};await scope();
  const first=await readBatch(queries[0]);
  recordBatch(first,queries[0],used);verifySchemaCatalog(plan,first[0].results);
  if(used.reads>1024)fail('READ_BUDGET'); // preserve planned margin for remaining bounded reads
  if(onBatchVerified)onBatchVerified({batch:1,rowsRead:used.reads,rowsWritten:0});
  await scope();
  const second=await readBatch(queries[1]);
  const result=verifyBoundedSchemaRead(plan,[first,second]);
  if(onBatchVerified)onBatchVerified({batch:2,rowsRead:result.rowsRead-used.reads,rowsWritten:0});
  await scope();return result;
 };
}
// Shared exact two-batch reader; authorization remains with the caller.
// No general query gate or retry is available, including on unknown I/O.
function createBoundedTargetInspector({plan,target,token,fetcher=fetch,assertScope,clock=Date.now,beforeRead,onBatchVerified}={}){
 const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
 if(targetCommitment(target)!==targetHash||!/^\S{20,500}$/.test(token||'')||typeof fetcher!=='function'||beforeRead!==undefined&&typeof beforeRead!=='function')fail('INITIAL_SCOPE');
 const fixed=boundedSchemaReadPlan(plan),url='https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/d1/database/'+target.databaseId+'/query';
 let phase=0;
 const inspect=createBoundedSchemaInspector({plan,clock,assertScope,onBatchVerified,readBatch:async queries=>{
  if(phase>=fixed.length||!same(queries,fixed[phase]))fail('INITIAL_SQL_SCOPE');phase++;
  // Optional, operation-local pre-dispatch proof; its failure is distinct
  // from a dispatched SQL result of unknown status. No retry in either case.
  if(beforeRead!==undefined&&await beforeRead(phase)!==true)fail('INITIAL_SQL_PRECHECK');
  let r,b;try{
   r=await fetcher(url,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:queries}),signal:AbortSignal.timeout(15000)});
   if(r?.ok!==true||r.redirected!==false)fail('INITIAL_SQL_HTTP');b=await r.json();
  }catch{fail('INITIAL_SQL_UNKNOWN_NO_RETRY')}
  if(b?.success!==true||!Array.isArray(b.result)||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('INITIAL_SQL_UNKNOWN_NO_RETRY');
  return b.result;
 }});
 return async()=>{
  const result=await inspect();
  if(phase!==2||result.rowsWritten!==0)fail('INITIAL_READ_UNVERIFIED');
  return result;
 };
}

// The initial-only scoped read adapter. It is deliberately not a mutation
// permit. Caller must use the existing authenticated run guard (verify)
// and a closed surface read from the production transport, not cached
// booleans. No caller-supplied SQL, paths, token, historical IDs or retries.
function createInitialReadEvidence({env,target,plan,guard,fetcher=fetch,githubFetcher=fetch,proveMain,readSurface,clock=Date.now}={}){
 const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
 const {createReadOnlyFetch,verifyEmptyPages}=require('./app-native-production-initialization-inspect.cjs');
 const expected=verifyPlan(plan),account=env?.ZS_APP_PROD_ACCOUNT_ID,revision=env?.GITHUB_SHA;
 if(!/^[a-f0-9]{32}$/.test(account||'')||!/^([a-f0-9]{40})$/.test(revision||'')||revision!==env.ZS_APP_PROD_EXPECTED_SHA||
    env.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!=='production-initialization-read-evidence'||
    !/^\S{20,500}$/.test(env.ZS_APP_PROD_BOOTSTRAP_TOKEN||'')||!/^\S{20,500}$/.test(env.ZS_APP_PROD_ANALYTICS_TOKEN||'')||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')||
    typeof guard?.verifyInitialRead!=='function'||[fetcher,githubFetcher,proveMain,readSurface,clock].some(x=>typeof x!=='function')||target?.accountId!==account||targetCommitment(target)!==targetHash)fail('INITIAL_SCOPE');
 const scope=Object.freeze({operation:'initial-read-evidence',target:Object.freeze({...target})});
 const quotaGate=createReadOnlyFetch(account,fetcher,plan);
 let attempted=false;
 return async()=>{
  if(attempted)fail('INITIAL_REPEAT_NO_RETRY');attempted=true;
  const started=clock(),day=iso(started).slice(0,10);
  const assertScope=async()=>{
   const n=clock();
   if(!Number.isFinite(n)||n<started||n-started>300000||iso(n).slice(0,10)!==day||await proveMain(revision)!==true||(await guard.verifyInitialRead(scope))!==true)fail('INITIAL_SCOPE');
   return true;
  };
  const checkSurface=async()=>{
   const s=await readSurface();
   if(s?.workerId!==target.workerId||s.databaseId!==target.databaseId||s.empty!==true||s.evidence!=='never-deployed-version-inventory'||s.publicEnabled!==false||s.previewEnabled!==false||s.routesEmpty!==true||s.cronEmpty!==true)fail('INITIAL_SURFACE');
  };
  const gh=async path=>{
   const r=await githubFetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
   if(r?.ok!==true||r.redirected!==false||r.headers?.get?.('link'))fail('HISTORY_READ');
   return r.json();
  };
  await assertScope();await checkSurface();
  await verifyEmptyPages({account,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher:quotaGate.read});
  const q=await collectInitialQuotaEvidence({account,token:env.ZS_APP_PROD_ANALYTICS_TOKEN,fetcher:quotaGate.read,clock});
  if(q.accountQuotaVerified)fail('NORMAL_QUOTA_REQUIRED');
  const records=[];
  for(const h of historical)records.push({run:await gh('/actions/runs/'+h.id),jobs:await gh('/actions/runs/'+h.id+'/jobs?per_page=100')});
  verifyHistoricalEvidence({plan,target:targetHash,records});
  const inspect=createBoundedTargetInspector({plan,target,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher,assertScope,clock});
  const schema=await inspect();
  await checkSurface();await assertScope();
  return Object.freeze({state:'initial-only-read-evidence',revision,targetHash,schemaDigest,day,quota:q,rowsRead:schema.rowsRead,rowsWritten:0,currentSchemaVerified:true,currentBusinessRowsVerified:true,accountQuotaVerified:false,deploymentAllowed:false});
 };
}
// Actual read-only entrypoint. This operation cannot reach any version,
// deployment, publication or DDL executor. No LINE/GAS secrets required.
function createConfirmedInitialReadEvidenceExecutor({env,event,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{}}={}){
 if(env?.GITHUB_ACTOR_ID!=='357278270'||env.GITHUB_ACTOR!=='hitoriojisan52'||event?.sender?.id!==357278270||event.sender.login!=='hitoriojisan52'||event?.inputs?.operation!=='initial-read-evidence'||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!=='production-initialization-read-evidence'||[proveMain,fetcher,githubFetcher,clock,report].some(x=>typeof x!=='function'))fail('INITIAL_SCOPE');
 let attempted=false;
 return async()=>{
  if(attempted)fail('INITIAL_REPEAT_NO_RETRY');attempted=true;
  const {createExecutionGuard,targetCommitment}=require('./app-native-production-initialization-execution.cjs');
  const {createTransport}=require('./app-native-production-initialization-transport.cjs');
  const {createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
  const {buildPlan}=require('./app-native-production-schema.cjs');
  const guard=await createExecutionGuard({env,event,proveMain,fetcher:githubFetcher,clock});
  const scope={operation:'initial-read-evidence',targetHash};
  await guard.verifyPreparation(scope);
  const plan=buildPlan();verifyPlan(plan);
  const account=env.ZS_APP_PROD_ACCOUNT_ID;
  const gate=createReadOnlyFetch(account,fetcher,plan);
  // Transport can only issue GET requests here. SQL and GraphQL are only
  // available to the separately fixed bounded read adapter.
  const transport=createTransport(env,'inspect',{fetcher:async(url,o)=>{
   if(o?.method!=='GET'||o.body!==undefined)fail('INITIAL_HTTP_SCOPE');
   return gate.read(url,o);
  },proveMain,now:clock,report});
  const first=await transport.surface();
  const target={accountId:account,workerId:first.workerId,databaseId:first.databaseId};
  if(targetCommitment(target)!==targetHash)fail('TARGET');
  let used=false;
  const run=createInitialReadEvidence({env,target,plan,guard,fetcher,githubFetcher,proveMain,clock,
   readSurface:async()=>{if(!used){used=true;return first}return transport.surface()}});
  const result=await run();
  if(result.state!=='initial-only-read-evidence'||result.rowsWritten!==0||result.deploymentAllowed!==false)fail('INITIAL_READ_UNVERIFIED');
  // Only aggregate consumption and fixed state, no raw schema or IDs.
  return Object.freeze({state:result.state,targetHash,schemaDigest,day:result.day,rowsRead:result.rowsRead,rowsWritten:0,d1State:result.quota.d1.state,workerState:result.quota.worker.state,currentSchemaVerified:true,currentBusinessRowsVerified:true,accountQuotaVerified:false,deploymentAllowed:false,publicationAllowed:false,generalReleaseAllowed:false,registrationVerified:false,routeMutationPerformed:false});
 };
}
module.exports={historical,targetHash,schemaDigest,verifyHistoricalEvidence,collectInitialQuotaEvidence,boundedSchemaReadPlan,verifyBoundedSchemaRead,createBoundedSchemaInspector,createBoundedTargetInspector,createInitialReadEvidence,createConfirmedInitialReadEvidenceExecutor};
