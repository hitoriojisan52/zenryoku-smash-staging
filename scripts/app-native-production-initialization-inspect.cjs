'use strict';
// Read-only infrastructure preflight; never deploy or publish, even on success.
// The remaining LINE, receipt target and production approval are separate gates.
const {validateContext,createTransport}=require('./app-native-production-initialization-transport.cjs');
const {collectQuota,checkWorkerQuota,verifyCombinedQuota,createSchemaInspector}=require('./app-native-production-initialization-preflight.cjs');
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {schemaSql,seedCounts,buildPlan}=require('./app-native-production-schema.cjs');
const {spec}=require('./app-native-production-target.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {authorizeAutomatic,isReadOnlyAuthorized,operations}=require('./app-native-production-initialization-auto.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',workflow='.github/workflows/app-native-production-initialization-preflight.yml';
const approval='production-initialization-preflight',environment='app-native-business-production';
const fail=c=>{throw Error('PRODUCTION_INIT_INSPECT_NO_GO_'+c)};
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const hex32=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
function validateExecution(env,event,readOnlyAuthorization){
 const context=validateContext(env,'inspect',readOnlyAuthorization);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_JOB!=='preflight'||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==context.revision||!/^[1-9][0-9]*$/.test(env.GITHUB_RUN_ID||'')||env.ZS_APP_PROD_EXECUTION_ENVIRONMENT!==environment||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==approval)fail('EXECUTION');
 if(env.GITHUB_EVENT_NAME==='issue_comment'){
  if(!isReadOnlyAuthorized(env,readOnlyAuthorization)||event?.comment?.id!==readOnlyAuthorization.requestId)fail('EVENT');
 }else if(event?.repository?.full_name!==repo||!['main','refs/heads/main'].includes(event?.ref)||event?.inputs?.expected_sha!==context.revision||event?.inputs?.approval!==approval)fail('EVENT');
 if(!/^\S{20,500}$/.test(env.ZS_APP_PROD_ANALYTICS_TOKEN||''))fail('ANALYTICS_CONFIG');
 return context;
}
// The caller and workflow are trusted only after exact checkout and current main.
function createMainProof(execFileSync){
 return revision=>{
  if(!/^[a-f0-9]{40}$/.test(revision||''))return false;
  const git=args=>execFileSync('git',args,{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']}).trim();
  try{
   const origin=git(['remote','get-url','origin']);
   if(!['https://github.com/'+repo,'https://github.com/'+repo+'.git'].includes(origin))return false;
   return git(['rev-parse','HEAD'])===revision&&git(['ls-remote','origin','refs/heads/main'])===revision+'\trefs/heads/main';
  }catch{return false}
 };
}
// Defense in depth: read-only Cloudflare operations only. Even a downstream
// regression cannot send PUT/PATCH/DELETE, a probe or arbitrary SQL here.
function createReadOnlyFetch(account,fetcher=fetch,plan,allowClosedVersionDeploymentRead=false){
 if(!hex32(account)||typeof fetcher!=='function')fail('FETCH_CONFIG');
 const tables=plan?.expected?.tables,seeds=Object.keys(seedCounts).sort();
 if(!Array.isArray(tables)||tables.length!==59||new Set(tables).size!==59||tables.some(x=>typeof x!=='string'||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(x))||seeds.length!==8||seeds.some(x=>!tables.includes(x)))fail('SCHEMA_PLAN');
 const root='https://api.cloudflare.com/client/v4/',accountRoot=root+'accounts/'+account+'/';
 const script='workers/scripts/'+spec.worker;
 const fixedReads=new Set(['workers/workers?page=1&per_page=100','d1/database?page=1&per_page=100','workers/subdomain','workers/domains?service='+encodeURIComponent(spec.worker),'workers/scripts',...['schedules','settings','secrets','subdomain'].map(x=>script+'/'+x)]);
 const queries=[[schemaSql],tables.map(x=>'SELECT COUNT(*) AS n FROM "'+x+'"'),seeds.map(x=>'SELECT * FROM "'+x+'" ORDER BY rowid')];
 const d1Query='query EntryQuota($accountTag: string!, $day: Date!) { viewer { accounts(filter:{accountTag:$accountTag}) { d1AnalyticsAdaptiveGroups(limit:1,filter:{date_geq:$day,date_leq:$day},orderBy:[date_DESC]) { dimensions { date } sum { rowsRead rowsWritten } } } } }';
 const workerQuery='query ProductionWorkerQuota($accountTag: string, $start: string, $end: string) { viewer { accounts(filter:{accountTag:$accountTag}) { workersInvocationsAdaptive(limit:2,filter:{datetime_geq:$start,datetime_leq:$end}) { sum { requests } } } } }';
 const exactKeys=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
 const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString().slice(0,10)===v;
 const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(Date.parse(v)).toISOString()===v;
 let databaseId=null,sqlPhase=0,analyticsPhase=0,analyticsDay=null,pagesRead=false;
 const bindDatabase=id=>{if(!uuid(id)||databaseId!==null)fail('DB_SCOPE');databaseId=id};
 const read=async(url,o={})=>{
  if(typeof url!=='string'||o.redirect!=='manual')fail('FETCH_SCOPE');
  const method=o.method,zone=root+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
  if(method==='GET'&&o.body===undefined){
   const path=url.startsWith(accountRoot)?url.slice(accountRoot.length):null;
   if(allowClosedVersionDeploymentRead===true&&path===script+'/deployments?page=1&per_page=100')return fetcher(url,o);
   if(path==='pages/projects?page=1&per_page=10'){
    if(pagesRead)fail('PAGES_REPEAT_NO_RETRY');pagesRead=true;return fetcher(url,o);
   }
   if(url===zone||path!==null&&(fixedReads.has(path)||/^workers\/workers\/[a-f0-9]{32}(?:\/versions\?page=1&per_page=100)?$/.test(path)||/^d1\/database\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(path)))return fetcher(url,o);
   fail('FETCH_SCOPE');
  }
  if(method!=='POST'||typeof o.body!=='string')fail('MUTATION_FORBIDDEN');
  let b;try{b=JSON.parse(o.body)}catch{fail('READ_BODY')}
  if(url===root+'graphql'){
   const v=b?.variables;
   if(!exactKeys(b,['query','variables'])||v?.accountTag!==account)fail('GRAPHQL_SCOPE');
   if(analyticsPhase===0&&b.query===d1Query&&exactKeys(v,['accountTag','day'])&&day(v.day)){
    analyticsPhase=1;analyticsDay=v.day;return fetcher(url,o);
   }
   if(analyticsPhase===1&&b.query===workerQuery&&exactKeys(v,['accountTag','start','end'])&&v.start===analyticsDay+'T00:00:00.000Z'&&iso(v.end)&&v.end.slice(0,10)===analyticsDay&&v.end>=v.start){
    analyticsPhase=2;return fetcher(url,o);
   }
   fail('GRAPHQL_SCOPE');
  }
  if(databaseId!==null&&url===accountRoot+'d1/database/'+databaseId+'/query'){
   const expected=queries[sqlPhase];
   if(analyticsPhase!==2||!expected||!exactKeys(b,['batch'])||!Array.isArray(b.batch)||b.batch.length!==expected.length||b.batch.some((x,i)=>!exactKeys(x,['sql','params'])||!Array.isArray(x.params)||x.params.length!==0||x.sql!==expected[i]))fail('SQL_SCOPE');
   // Advance before I/O: an unknown response cannot replay a read batch.
   sqlPhase++;return fetcher(url,o);
  }
  fail('FETCH_SCOPE');
 };
 return {read,bindDatabase};
}
// Pages Functions share the account's Worker quota. A complete empty
// Pages inventory is necessary for the initial-only isolation claim.
// Existing scoped token only; no permission expansion, no project data logged.
async function verifyEmptyPages({account,token,fetcher}={}){
 if(!hex32(account)||!/^\S{20,500}$/.test(token||'')||typeof fetcher!=='function')fail('PAGES_CONFIG');
 let r,b;
 try{r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects?page=1&per_page=10',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)})}catch{fail('PAGES_UNAVAILABLE')}
 if([401,403].includes(r?.status))fail('PAGES_READ_ACCESS_DENIED');
 if(r?.ok!==true||r.redirected!==false)fail('PAGES_UNAVAILABLE');
 try{b=await r.json()}catch{fail('PAGES_UNAVAILABLE')}
 if(b?.success!==true||!Array.isArray(b.result)||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('PAGES_UNVERIFIED');
 if(b.result.length!==0)fail('PAGES_PRESENT');
 const i=b.result_info;
 if(i?.page!==1||i.count!==0||i.total_count!==0||![0,1].includes(i.total_pages)||i.per_page!==undefined&&i.per_page!==10)fail('PAGES_UNVERIFIED');
 return true;
}
// Read-only diagnostic only. An exact D1 NO_DATA allows one additional
// metadata-only Worker analytics query; never a D1 SQL query or deployment.
// Normal collectors/executors and reserve gates remain unchanged.
async function collectDiagnosticQuota({account,token,fetcher=fetch,clock=Date.now,report=()=>{},readD1=checkQuota,readWorker=checkWorkerQuota}={}){
 const started=clock(),day=new Date(started).toISOString().slice(0,10);
 let missing=null;
 try{return await collectQuota({account,token,fetcher,clock,readWorker,readD1:async o=>{
  try{return await readD1(o)}catch(e){
   if(e?.message==='ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA')missing=e;
   throw e;
  }
 }})}catch(e){
  if(e!==missing||missing===null)throw e;
 }
 const at=clock();
 if(!Number.isFinite(at)||at<started||at-started>300000||new Date(at).toISOString().slice(0,10)!==day)fail('DIAGNOSTIC_WINDOW_CHANGED');
 report('D1_ANALYTICS_NO_DATA',{day,observedAt:new Date(at).toISOString(),deploymentAllowed:false});
 try{
  const w=await readWorker({account,token,fetcher,now:at});
  const observed=Date.parse(w?.observedAt),finished=clock();
  if(!Number.isFinite(observed)||!Number.isFinite(finished)||finished<at||observed<at||observed>finished||finished-observed>300000||new Date(finished).toISOString().slice(0,10)!==day||w.day!==day||!Number.isSafeInteger(w.requests)||w.requests<0||w.withinReserve!==(w.requests+1000<70000))fail('WORKER_DIAGNOSTIC_UNKNOWN');
  report('WORKER_ANALYTICS_OBSERVED',{day,observedAt:w.observedAt,requests:w.requests,withinReserve:w.withinReserve,deploymentAllowed:false});
 }catch(e){
  if(e?.message==='PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_NO_DATA')report('WORKER_ANALYTICS_NO_DATA',{day,observedAt:new Date(at).toISOString(),deploymentAllowed:false});
  else throw e;
 }
 throw missing;
}
async function runInfrastructurePreflight({env,event,proveMain,fetcher=fetch,clock=Date.now,report=()=>{},transportFactory=createTransport,quotaCollector=collectDiagnosticQuota,schemaFactory=createSchemaInspector,planFactory=buildPlan,githubFetcher=fetch}={}){
 const readOnlyAuthorization=env?.GITHUB_EVENT_NAME==='issue_comment'?await authorizeAutomatic({env,event,operation:operations.read,proveMain,fetcher:githubFetcher,clock}):undefined;
 const context=validateExecution(env,event,readOnlyAuthorization);
 // The previous live run stopped at ROUTES_UNKNOWN. Do not repeat remote
 // calls until its missing read scope is configured. Manual path unchanged.
 if(readOnlyAuthorization&&(env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.ZS_APP_PROD_ZONE_READ_TOKEN||'')))fail('AUTO_ROUTE_SCOPE_MISSING');
 if(typeof proveMain!=='function'||!await proveMain(context.revision))fail('MAIN_CHANGED');
 const plan=planFactory();
 const gate=createReadOnlyFetch(context.account,fetcher,plan);
 const transport=transportFactory(env,'inspect',{fetcher:gate.read,proveMain,now:clock,report,readOnlyAuthorization});
 const surface=await transport.surface();
 if(!hex32(surface?.workerId)||!uuid(surface.databaseId)||surface.empty!==true||surface.publicEnabled!==false||surface.previewEnabled!==false||surface.routesEmpty!==true||surface.cronEmpty!==true)fail('TARGET');
 gate.bindDatabase(surface.databaseId);
 const targetHash=targetCommitment({accountId:context.account,workerId:surface.workerId,databaseId:surface.databaseId});
 report('TARGET_VERIFIED',{targetHash});
 await verifyEmptyPages({account:context.account,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher:gate.read});
 report('PAGES_EMPTY_VERIFIED',{count:0});
 const quota=await quotaCollector({account:context.account,token:env.ZS_APP_PROD_ANALYTICS_TOKEN,fetcher:gate.read,clock,report});
 verifyCombinedQuota(quota,clock());
 report('QUOTA_VERIFIED',{day:quota.d1.day,rowsRead:quota.d1.rowsRead,rowsWritten:quota.d1.rowsWritten,workerRequests:quota.worker.requests});
 const inspect=schemaFactory({env,fetcher:gate.read,proveMain,clock,report,plan,readOnlyAuthorization});
 if((await inspect({quota:quota.d1,databaseId:surface.databaseId}))?.state!=='verified')fail('SCHEMA_UNVERIFIED');
 verifyCombinedQuota(quota,clock());
 if(!await proveMain(context.revision))fail('MAIN_CHANGED');
 // This is not a release receipt and never authorizes mutation.
 const result={state:'infrastructure-verified-only',revision:context.revision,targetHash,deploymentAllowed:false};
 report('INFRASTRUCTURE_VERIFIED_ONLY',result);
 return result;
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process');
 const env=process.env,p=env.GITHUB_EVENT_PATH;
 if(!p||fs.statSync(p).size>1024*1024)fail('EVENT');
 let event;try{event=JSON.parse(fs.readFileSync(p,'utf8'))}catch{fail('EVENT')}
 await runInfrastructurePreflight({env,event,proveMain:createMainProof(execFileSync),report:(name,value)=>console.log('PRODUCTION_INIT_INSPECT_'+name+(value?' '+JSON.stringify(value):''))});
}
if(require.main===module)main().catch(e=>{const code=e?.message;console.error(/^(PRODUCTION_INIT_(INSPECT|TRANSPORT|PREFLIGHT|PACKAGE|AUTO)_NO_GO_|PRODUCTION_SCHEMA_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(code||'')?code:'PRODUCTION_INIT_INSPECT_NO_GO_UNKNOWN');process.exitCode=1});
module.exports={validateExecution,createMainProof,createReadOnlyFetch,verifyEmptyPages,collectDiagnosticQuota,runInfrastructurePreflight,approval,environment,workflow};
