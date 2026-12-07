'use strict';
// GEN29: fresh observation only; no D1 SQL, worker invocation, deployment, or release authority.
const repo='hitoriojisan52/zenryoku-smash-staging', owner='hitoriojisan52', ownerId=357278270, repositoryId=1459765623;
const workflow='.github/workflows/app-native-production-quota-observation.yml', sourceRunId=47718259787, approvalRecord=7467667132;
const fail=c=>{throw Error('PROD_QUOTA_OBSERVATION_'+c)};
const pos=n=>Number.isSafeInteger(n)&&n>0;
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const empty=a=>Array.isArray(a)&&a.length===0;
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(b).every(k=>a[k]===b[k]);
async function createAuthorization({env,event,proveMain,get,clock=Date.now,targetHash}={}){
 const revision=env?.GITHUB_SHA,runId=Number(env?.GITHUB_RUN_ID),runNumber=Number(env?.GITHUB_RUN_NUMBER),permitId=Number(event?.inputs?.permit_record);
 if(env?.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||!['authorize','observe'].includes(env.GITHUB_JOB)||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==revision||!/^[a-f0-9]{40}$/.test(revision||'')||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs?.expected_sha!==revision||!['main','refs/heads/main'].includes(event.ref)||!pos(runId)||!pos(runNumber)||!pos(permitId)||!hash(targetHash)||env.GITHUB_JOB==='observe'&&!['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true')||typeof get!=='function'||typeof proveMain!=='function')fail('AUTH');
 let original,until,claimed=false,failed=false,checks=0,workflowId,approvedAt,sourceEnded;
 const ownerComment=(c,id,issue)=>c?.id===id&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/'+issue&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=4096;
 const check=async()=>{
  if(failed||++checks>3)fail('AUTH_CONSUMED');
  try{
   if(await proveMain(revision)!==true)fail('MAIN');
   if(!workflowId){
    const w=await get('/actions/workflows/'+workflow.split('/').at(-1));
    if(!pos(w?.id)||w.path!==workflow||w.state!=='active')fail('WORKFLOW');
    workflowId=w.id;
    const source=await get('/actions/runs/'+sourceRunId);
    if(source?.id!==sourceRunId||source.workflow_id!==442113753||source.run_attempt!==1||source.run_number!==5||source.status!=='completed'||source.conclusion!=='failure'||source.actor?.id!==ownerId||source.repository?.id!==repositoryId||source.head_sha!=='2d3c7ead78da828d10a864ebe6d9eb4b00529735'||source.head_branch!=='main'||source.event!=='workflow_dispatch')fail('SOURCE_RUN');
    sourceEnded=Date.parse(source.updated_at);
    const a=await get('/issues/comments/'+approvalRecord);
    if(!ownerComment(a,approvalRecord,981)||!a.body.includes('上記のD1利用量取得復旧対策を承認します。開発・検証を進めて下さい。'))fail('APPROVAL');
    approvedAt=Date.parse(a.created_at);
    if(!Number.isFinite(approvedAt)||!Number.isFinite(sourceEnded)||approvedAt<sourceEnded)fail('APPROVAL_WINDOW');
   }
   const c=await get('/issues/comments/'+permitId),r=await get('/actions/runs/'+runId);
   if(!ownerComment(c,permitId,517)||original!==undefined&&original!==c.body)fail('PERMIT');
   if(r?.id!==runId||r.workflow_id!==workflowId||r.run_number!==runNumber||r.run_attempt!==1||r.head_sha!==revision||r.head_branch!=='main'||r.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.triggering_actor?.id!==ownerId||r.repository?.id!==repositoryId||r.head_repository?.id!==repositoryId)fail('RUN');
   let p;try{p=JSON.parse(c.body)}catch{fail('PERMIT')}
   if(!exact(p,{kind:'zs-prod-quota-observation-permit-v1',approvalRecord,sourceRunId,revision,workflowId,runNumber,targetHash,validUntil:p?.validUntil}))fail('PERMIT');
   const n=clock(),created=Date.parse(c.created_at),started=Date.parse(r.created_at),expires=Date.parse(p.validUntil);
   if(![n,created,started,expires].every(Number.isFinite)||new Date(expires).toISOString()!==p.validUntil||created<approvedAt||created<sourceEnded||created>started||started>n||expires<=n||expires-created>3600000)fail('WINDOW');
   original=c.body;until=expires;
   if(await proveMain(revision)!==true||clock()>=until)fail('MAIN_OR_WINDOW');
   return true;
  }catch(e){failed=true;throw e}
 };
 await check();
 return Object.freeze({
  claim:()=>{if(claimed||failed||clock()>=until)fail('AUTH_CONSUMED');claimed=true;return true},
  refresh:async()=>{if(!claimed)fail('AUTH_CONSUMED');return check()},
  assertLocal:()=>{if(!claimed||failed||!Number.isFinite(clock())||clock()>=until)fail('AUTH_CONSUMED');return true}
 });
}
function createGithubGet(token,fetcher){
 if(!/^\S{20,500}$/.test(token||'')||typeof fetcher!=='function')fail('GITHUB_CONFIG');
 return async path=>{
  if(!(path==='/actions/workflows/'+workflow.split('/').at(-1)||/^\/(?:actions\/runs|issues\/comments)\/[1-9]\d{0,19}$/.test(path)))fail('GITHUB_SCOPE');
  const r=await fetcher('https://api.github.com/repos/'+repo+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false||r.headers?.get('retry-after')!=null)fail('GITHUB_READ');
  return r.json();
 };
}
function productionDependencies(){
 const {spec}=require('./app-native-production-target.cjs');
 const {targetHash,createClient}=require('./app-native-production-version-reset.cjs');
 const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
 const {complete}=require('./app-native-production-upload-diagnostic.cjs');
 const {createMainProof,createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
 const {checkQuota}=require('./d1-quota-preflight.cjs');
 const {checkWorkerQuota}=require('./app-native-production-initialization-preflight.cjs');
 const {verifyQuota}=require('./app-native-production-initialization-package.cjs');
 const {buildPlan}=require('./app-native-production-schema.cjs');
 return {spec,targetHash,createClient,targetCommitment,complete,createMainProof,createReadOnlyFetch,checkQuota,checkWorkerQuota,verifyQuota,buildPlan};
}
async function runObservation({env,auth,fetcher,clock=Date.now,report=()=>{},deps=productionDependencies()}={}){
 const {spec,targetHash,targetCommitment,createClient,complete,createReadOnlyFetch,checkQuota,checkWorkerQuota,verifyQuota,buildPlan}=deps;
 const account=env?.ZS_APP_PROD_ACCOUNT_ID,token=env?.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env?.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env?.ZS_APP_PROD_ANALYTICS_TOKEN;
 if(env?.GITHUB_JOB!=='observe'||!/^[a-f0-9]{32}$/.test(account||'')||account==='5817f07a73dbb56011012074ce1b11c5'||![token,zoneToken,analytics].every(x=>typeof x==='string'&&/^\S{20,500}$/.test(x))||!hash(targetHash)||typeof fetcher!=='function'||!auth||auth.claim()!==true)fail('CONFIG');
 const start=clock(),day=new Date(start).toISOString().slice(0,10);
 const root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',zone=root+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
 const sp='workers/scripts/'+spec.worker,workerList=prefix+'workers/workers?page=1&per_page=100';
 const allowed=new Set([workerList,prefix+'d1/database?page=1&per_page=100',prefix+sp+'/subdomain',prefix+'workers/domains?service='+encodeURIComponent(spec.worker),prefix+sp+'/schedules',prefix+'workers/scripts',zone,prefix+'pages/projects?page=1&per_page=10']);
 let calls=0,analyticsCalls=0,stage='GET';
 const window=()=>{const n=clock();if(!Number.isFinite(n)||n<start||n-start>300000||new Date(n).toISOString().slice(0,10)!==day)fail('WINDOW');auth.assertLocal();return n};
 const transport=async(url,o)=>{
  window();
  if(o?.redirect!=='manual'||++calls>20)fail('HTTP_SCOPE');
  if(stage==='GET'){
   if(o.method!=='GET'||o.body!==undefined||!allowed.has(url)||o.headers?.authorization!=='Bearer '+(url===zone?zoneToken:token))fail('HTTP_SCOPE');
  }else if(stage==='ANALYTICS'){
   if(o.method!=='POST'||url!==root+'graphql'||o.headers?.authorization!=='Bearer '+analytics||++analyticsCalls>2)fail('HTTP_SCOPE');
  }else fail('HTTP_SCOPE');
  const r=await fetcher(url,o);
  if(r?.headers?.get('retry-after')!=null&&r.status!==429)fail('RETRY_AFTER');
  return r;
 };
 const get=createClient({account,token,zoneToken,closureReadOnly:true,fetcher:transport,clock,report:n=>{if(/^REST_[A-Z0-9_]+$/.test(n))report('REST_PHASE',{code:n})}});
 const closed=w=>w?.name===spec.worker&&typeof w.id==='string'&&w.subdomain?.enabled===false&&w.subdomain?.previews_enabled===false&&w.observability?.enabled===false&&w.logpush===false&&Number.isFinite(Date.parse(w.deployed_on));
 const w=complete(await get({path:'workers/workers?page=1&per_page=100'}),1)[0],d=complete(await get({path:'d1/database?page=1&per_page=100'}),1)[0];
 if(!closed(w)||d?.name!==spec.database||targetCommitment({accountId:account,workerId:w.id,databaseId:d.uuid})!==targetHash)fail('TARGET');
 report('TARGET_MATCHED',{matched:true});
 const s=(await get({path:sp+'/subdomain'})).result;
 if(s?.enabled!==false||s?.previews_enabled!==false)fail('CLOSURE_SUBDOMAIN');
 const domains=(await get({path:'workers/domains?service='+encodeURIComponent(spec.worker)})).result;
 if(!empty(domains))fail('CLOSURE_DOMAINS');
 const schedules=(await get({path:sp+'/schedules'})).result?.schedules;
 if(!empty(schedules))fail('CLOSURE_SCHEDULES');
 const scripts=(await get({path:'workers/scripts'})).result;
 if(!Array.isArray(scripts)||scripts.length!==1||scripts[0]?.id!==spec.worker)fail('CLOSURE_SCRIPTS');
 // Cloudflare's scripts.list routes field is optional and nullable. Neither
 // absence nor null proves no route. Require independent complete empty zones
 // (routes are zone-scoped), no custom domains, no Pages, and closed Worker.
 // Keep the ordinary deployment gate unchanged; this is observation only.
 const routes=scripts[0].routes,routeShape=routes===undefined&&!Object.hasOwn(scripts[0],'routes')?'OMITTED':routes===null?'NULL':empty(routes)?'EMPTY':'INVALID_OR_PRESENT';
 report('SCRIPT_ROUTES_SHAPE',{state:routeShape});
 if(routeShape==='INVALID_OR_PRESENT')fail('CLOSURE_ROUTES');
 try{complete(await get({path:zone.slice(root.length),zone:true}),0)}catch(e){if(e?.message==='PRODUCTION_UPLOAD_DIAGNOSTIC_NO_GO_INVENTORY')fail('CLOSURE_ZONES');throw e}
 try{complete(await get({path:'pages/projects?page=1&per_page=10'}),0)}catch(e){if(e?.message==='PRODUCTION_UPLOAD_DIAGNOSTIC_NO_GO_INVENTORY')fail('CLOSURE_PAGES');throw e}
 const latest=complete(await get({path:'workers/workers?page=1&per_page=100'}),1)[0];
 if(!closed(latest)||latest.id!==w.id)fail('CLOSURE_RECHECK');
 report('CLOSURE_CONFIRMED',{routeShape,emptyZones:true,emptyPages:true,publicEnabled:false,previewEnabled:false,deploymentAllowed:false});
 if(await auth.refresh()!==true)fail('AUTH');
 stage='ANALYTICS';
 const fence=createReadOnlyFetch(account,transport,buildPlan()).read;
 // Observation is not a deployment gate. Valid measurements are retained
 // even if they leave insufficient reserve; only exact NO_DATA is recoverable.
 const observe=async(kind,read,missingCode)=>{
  const at=window(),observedAt=new Date(at).toISOString();
  let v;
  try{v=await read({account,token:analytics,fetcher:fence,now:at})}
  catch(e){if(e?.message!==missingCode)throw e;window();return Object.freeze({state:'NO_DATA',day,observedAt})}
  const finished=window();
  if(v?.day!==day||v.observedAt!==observedAt||finished-at>300000)fail('ANALYTICS_TIME');
  if(kind==='d1'){
   if(![v.rowsRead,v.rowsWritten].every(x=>Number.isSafeInteger(x)&&x>=0)||v.withinReserve!==(v.rowsRead<3500000&&v.rowsWritten<70000))fail('D1_INVALID');
   let withinReserve=true;
   try{verifyQuota(v,finished)}catch(e){if(e?.message!=='PRODUCTION_INIT_PACKAGE_NO_GO_QUOTA')throw e;withinReserve=false}
   return Object.freeze({state:withinReserve?'MEASURED':'INSUFFICIENT_RESERVE',day,observedAt,rowsRead:v.rowsRead,rowsWritten:v.rowsWritten,withinReserve});
  }
  if(!Number.isSafeInteger(v.requests)||v.requests<0||v.withinReserve!==(v.requests+1000<70000))fail('WORKER_INVALID');
  return Object.freeze({state:v.withinReserve?'MEASURED':'INSUFFICIENT_RESERVE',day,observedAt,requests:v.requests,withinReserve:v.withinReserve});
 };
 const d1=await observe('d1',checkQuota,'ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA');
 report('D1_OBSERVED',{...d1,deploymentAllowed:false});
 const worker=await observe('worker',checkWorkerQuota,'PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_NO_DATA');
 stage='DONE';window();if(await auth.refresh()!==true)fail('AUTH');window();
 if(analyticsCalls!==2)fail('ANALYTICS_INCOMPLETE');
 const common={day,revision:env.GITHUB_SHA,targetHash,calls,analyticsCalls,sqlCalls:0,closureObserved:true,routeShape,versionVerified:false,accountCoverageComplete:false,deploymentAllowed:false,publicationAllowed:false,remoteAuthorized:false,retryAllowed:false};
 const state=d1.state==='NO_DATA'?'D1_NO_DATA':worker.state==='NO_DATA'?'WORKER_NO_DATA':d1.withinReserve&&worker.withinReserve?'MEASURED':'INSUFFICIENT_RESERVE';
 const result={...common,state,d1,worker};
 report('RESULT',result);
 return Object.freeze(result);
}
async function main(){
 const fs=require('node:fs'),{execFileSync}=require('node:child_process'),env=process.env,dep=productionDependencies();
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1048576)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const auth=await createAuthorization({env,event,proveMain:dep.createMainProof(execFileSync),get:createGithubGet(env.GITHUB_TOKEN,fetch),targetHash:dep.targetHash});
 if(env.GITHUB_JOB==='authorize'){auth.claim();auth.assertLocal();console.log('PROD_QUOTA_OBSERVATION_PREAUTHORIZED');return}
 await runObservation({env,auth,fetcher:fetch,report:(name,data)=>console.log('PROD_QUOTA_OBSERVATION_'+name+' '+JSON.stringify(data))});
}
module.exports={createAuthorization,createGithubGet,runObservation};
if(require.main===module)main().catch(e=>{console.error(/^(?:PROD_QUOTA_OBSERVATION_|ZS_APP_STAGE_QUOTA_PREFLIGHT_|PRODUCTION_INIT_PREFLIGHT_NO_GO_|PRODUCTION_INIT_PACKAGE_NO_GO_|PRODUCTION_INIT_INSPECT_NO_GO_|PRODUCTION_VERSION_RESET_NO_GO_|PRODUCTION_UPLOAD_DIAGNOSTIC_NO_GO_)[A-Z0-9_]+$/.test(e?.message||'')?e.message:'PROD_QUOTA_OBSERVATION_STOP');process.exitCode=1});
