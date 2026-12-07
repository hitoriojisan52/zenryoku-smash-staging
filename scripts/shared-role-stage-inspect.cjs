'use strict';
// Read-only preflight for the existing serialized validation-stage runner.
// Never expose the observed SQL definitions, credentials or member identifiers.
// This observation is NOT permission to retire or mutate the old Worker.
const path=require('node:path'),cp=require('node:child_process');
const stage=require('./app-native-business-stage.cjs');
const {stageMigrationPlan,inventorySql}=require('./shared-role-stage-package.cjs');
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {requireQuota,createReadBudget,activeVersion}=require('./tournament-entry-stage-upgrade.cjs');
const {assertTarget}=require('./member-last-access-deployment.cjs');
const {planStageBindings}=require('./shared-role-stage-bindings.cjs');
const ROOT=path.resolve(__dirname,'..'),MODE='inspect-shared-role',WORKFLOW='.github/workflows/app-native-business-stage.yml',REPO='hitoriojisan52/zenryoku-smash-staging';
const stop=code=>{throw Error('ZS_APP_STAGE_NO_GO_SHARED_INSPECT_'+code)};
const readySql="SELECT EXISTS(SELECT 1 FROM zs_app_business_stage_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124' AND auth_only=1) AS stage, EXISTS(SELECT 1 FROM app_setup_state z JOIN members m ON m.member_id=z.bootstrap_admin_member_id WHERE z.singleton_key='app' AND z.state='ready' AND z.generation=2 AND m.active=1 AND m.is_admin=1) AS ready, (SELECT COUNT(*) FROM (SELECT 1 FROM app_developer_accounts LIMIT 1001)) AS legacy, EXISTS(SELECT 1 FROM app_developer_switches WHERE state='processing' OR (state='pending' AND expires_at>unixepoch())) AS pending, EXISTS(SELECT 1 FROM app_developer_pin_state WHERE locked_until>unixepoch() OR (failures>0 AND locked_until=0)) AS locked";
function requestScope(env,mode){
 if(mode!==MODE||env.ZS_APP_STAGE_MODE!==MODE||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||!/^\d+$/.test(env.GITHUB_RUN_ID||''))stop('SCOPE');
 const allowed=new Set(['ZS_APP_STAGE_MODE','ZS_APP_STAGE_ACCOUNT_ID','ZS_APP_STAGE_DB_ID','ZS_APP_STAGE_ORIGIN','ZS_APP_STAGE_LINE_CHANNEL_ID','ZS_APP_STAGE_READY','ZS_APP_STAGE_WORKER_TOKEN','ZS_APP_STAGE_D1_TOKEN','ZS_APP_STAGE_ANALYTICS_TOKEN','ZS_APP_STAGE_LINE_SECRET','ZS_APP_STAGE_KEY_SEED','ZS_APP_STAGE_SETUP_APPROVAL','ZS_APP_STAGE_MESSAGING_CHANNEL_ID','ZS_APP_STAGE_MESSAGING_SECRET']);
 for(const [k,v] of Object.entries(env))if(k.startsWith('ZS_APP_STAGE_')&&v&&!allowed.has(k)&&!(k==='ZS_APP_STAGE_SETUP_ACTIVATION'&&v==='20261124-schedule-test-approved'))stop('COMBINED');
 if(env.ZS_RECEIPT_RECOVERY_DIAGNOSE||env.ZS_RECOVERY_RUN_ID)stop('COMBINED');
 if(!/^SR-[A-Za-z0-9-]{8,80}$/.test(env.ZS_SHARED_ROLE_INSPECT_REQUEST||'')||!/^\S{20,500}$/.test(env.GH_TOKEN||''))stop('REQUEST');
}
function strictMain(env){
 const run=args=>cp.execFileSync('git',args,{cwd:ROOT,encoding:'utf8',timeout:15000,maxBuffer:65536}).trim();
 if(run(['rev-parse','HEAD'])!==env.GITHUB_SHA||run(['ls-remote','origin','refs/heads/main'])!==env.GITHUB_SHA+'\trefs/heads/main')stop('MAIN_CHANGED');
}
// The existing serialized stage workflow supplies a unique run-name. Before
// any Cloudflare request, reject re-used IDs (even at another SHA) and any
// incomplete earlier stage operation. API pagination/unknown states stop.
// This is a bounded historical proof, not an atomic cross-service lock.
async function verifyRequest(env,fetcher,clock){
 const name='Shared role inspect '+env.ZS_SHARED_ROLE_INSPECT_REQUEST,base='https://api.github.com/repos/'+REPO+'/actions/runs',headers={authorization:'Bearer '+env.GH_TOKEN,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'};
 const get=async url=>{let r,b;try{r=await fetcher(url,{method:'GET',redirect:'manual',headers,signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false||r.headers?.get('link'))stop('RUN_HISTORY');b=await r.json();}catch{stop('RUN_HISTORY')}return b;};
 const current=await get(base+'/'+env.GITHUB_RUN_ID);
 const valid=r=>r?.repository?.full_name===REPO&&r.path===WORKFLOW&&r.head_branch==='main'&&Number.isSafeInteger(r.id)&&r.id>0&&Number.isSafeInteger(r.run_number)&&r.run_number>0&&Number.isSafeInteger(r.workflow_id)&&r.workflow_id>0;
 if(!valid(current)||current.head_sha!==env.GITHUB_SHA||String(current.id)!==env.GITHUB_RUN_ID||current.display_title!==name||current.run_attempt!==1||current.event!=='workflow_dispatch'||current.status!=='in_progress'||current.conclusion!==null)stop('RUN_SCOPE');
 const day=String(current.created_at||'').slice(0,10);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(current.created_at)))stop('RUN_HISTORY');
 // IDs are bound to a UTC date, and the first dispatch may only run that day.
 if(!env.ZS_SHARED_ROLE_INSPECT_REQUEST.startsWith('SR-'+day.replaceAll('-','')+'-')||new Date(clock()).toISOString().slice(0,10)!==day)stop('REQUEST_DAY');
 const list=await get('https://api.github.com/repos/'+REPO+'/actions/workflows/'+current.workflow_id+'/runs?branch=main&created='+encodeURIComponent('>='+day+'T00:00:00Z')+'&per_page=100');
 const rs=list?.workflow_runs;
 if(!Array.isArray(rs)||list.total_count!==rs.length||rs.length>100||rs.some(r=>!valid(r)||r.workflow_id!==current.workflow_id)||new Set(rs.map(r=>r.id)).size!==rs.length||!rs.some(r=>r.id===current.id&&r.display_title===name&&r.status==='in_progress'&&r.head_sha===env.GITHUB_SHA&&r.run_attempt===1))stop('RUN_HISTORY');
 if(rs.some(r=>r.id!==current.id&&(r.display_title===name||r.run_number<current.run_number&&r.status!=='completed')))stop('REQUEST_REUSED_OR_BUSY');
}
// Exact two SELECT statements; no generic query interface or external input.
async function fixedInventory(c,fetcher,budget){
 budget.assertOpen();
 let response,body;
 try{
  response=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/d1/database/'+c.id+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+c.d1Token,'content-type':'application/json'},body:JSON.stringify({batch:[{sql:inventorySql,params:[]},{sql:readySql,params:[]}]}),signal:AbortSignal.timeout(30000)});
  body=await response.json();
 }catch{stop('READ_UNKNOWN_NO_RETRY')}
 if(response?.ok!==true||response.redirected!==false||body?.success!==true||!Array.isArray(body.result)||body.result.length!==2||body.result.some(x=>x?.success!==true||!Array.isArray(x.results)))stop('READ_UNKNOWN_NO_RETRY');
 const metrics=stage.d1ReadMetrics(body.result);
 if(!Number.isSafeInteger(metrics.rowsRead)||metrics.rowsRead<0||metrics.rowsWritten!==0)stop('READ_METRICS');
 budget.note(metrics);budget.assertOpen();
 const [inventory,summary]=body.result.map(x=>x.results),v=summary[0];
 if(summary.length!==1||!v||Object.keys(v).sort().join(',')!=='legacy,locked,pending,ready,stage'||v.stage!==1||v.ready!==1||!Number.isSafeInteger(v.legacy)||v.legacy<0||v.legacy>1000||![0,1].includes(v.pending)||![0,1].includes(v.locked))stop('TARGET_STATE');
 return {inventory,legacyAccounts:v.legacy,blocked:v.pending===1||v.locked===1,pending:v.pending===1,locked:v.locked===1,metrics};
}
async function getActive(c,fetcher){
 let r,b;
 try{r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/workers/scripts/'+stage.NAME+'/deployments',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+c.workerToken,accept:'application/json'},signal:AbortSignal.timeout(15000)});b=await r.json();}catch{stop('VERSION_UNKNOWN')}
 if(r?.ok!==true||r.redirected!==false||b?.success!==true)stop('VERSION_UNKNOWN');
 return activeVersion(b.result);
}
// Read only the fixed target. The official Worker GET accepts its name or ID;
// the response must supply the exact name and immutable ID. No account list or
// retry/fallback after refusal. Origin is still independently verified.
async function observeWorker(c,fetcher){
 assertTarget(c);
 let r,b;
 try{r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/workers/workers/'+encodeURIComponent(stage.NAME),{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+c.workerToken,accept:'application/json'},signal:AbortSignal.timeout(15000)});}
 catch(e){
  // Preserve only fixed, trusted transport stop classifications; never log provider text.
  if(['SHARED_INSPECT_PROVIDER_STOP','SHARED_INSPECT_PROVIDER_UNKNOWN'].includes(e?.message))throw e;
  stop('BETA_WORKER_UNKNOWN_TRANSPORT');
 }
 if(r?.status===401||r?.status===403)stop('BETA_WORKER_UNKNOWN_ACCESS_DENIED');
 if(r?.status===429||r?.headers?.get('retry-after')!=null)stop('BETA_WORKER_UNKNOWN_RATE_LIMIT');
 if(r?.ok!==true||r.redirected!==false)stop('BETA_WORKER_UNKNOWN_HTTP');
 try{b=await r.json();}catch{stop('BETA_WORKER_UNKNOWN_JSON');}
 if(b?.success!==true||(b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length!==0)))stop('BETA_WORKER_UNKNOWN_ENVELOPE');
 const w=b.result;
 if(!w||typeof w!=='object'||Array.isArray(w)||w.name!==stage.NAME||!/^[a-f0-9]{32}$/.test(w.id||''))stop('BETA_WORKER_IDENTITY');
 const sub=w.subdomain,refs=w.references;
 if(sub?.enabled!==true||typeof sub.previews_enabled!=='boolean'||typeof w.observability?.enabled!=='boolean')stop('BETA_WORKER_SURFACE');
 if(Object.hasOwn(sub,'url')&&sub.url!==c.origin)stop('BETA_WORKER_SURFACE');
 const keys=['dispatch_namespace_outbounds','domains','durable_objects','queues','workers'];
 if(!refs||Object.keys(refs).sort().join(',')!==keys.join(',')||keys.some(k=>!Array.isArray(refs[k])))stop('BETA_WORKER_REFERENCES');
 // Existing stage must have no inbound service/queue/domain/dispatch/DO
 // references. Counts alone would not detect a same-count substitution.
 if(keys.some(k=>refs[k].length!==0))stop('BETA_WORKER_EXTERNAL_REFERENCE');
 // The documented response may omit url. Do not accept an absent URL as
 // proof: verify the account's single workers.dev subdomain and fixed name.
 if(!Object.hasOwn(sub,'url')){
  let response,body;
  try{response=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/workers/subdomain',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+c.workerToken,accept:'application/json'},signal:AbortSignal.timeout(15000)});}
  catch(e){if(['SHARED_INSPECT_PROVIDER_STOP','SHARED_INSPECT_PROVIDER_UNKNOWN'].includes(e?.message))throw e;stop('BETA_WORKER_ORIGIN_UNKNOWN');}
  if(response?.ok!==true||response.redirected!==false||[401,403,429].includes(response.status)||response.headers?.get('retry-after')!=null)stop('BETA_WORKER_ORIGIN_UNKNOWN');
  try{body=await response.json();}catch{stop('BETA_WORKER_ORIGIN_UNKNOWN');}
  const domain=body?.result?.subdomain;
  if(body?.success!==true||(body.errors!=null&&(!Array.isArray(body.errors)||body.errors.length!==0))||typeof domain!=='string'||!/^[a-z0-9-]+$/.test(domain)||'https://'+stage.NAME+'.'+domain+'.workers.dev'!==c.origin)stop('BETA_WORKER_ORIGIN_UNKNOWN');
 }
 return {id:w.id,versionUrlsEnabled:sub.previews_enabled,observabilityEnabled:w.observability.enabled,referenceCounts:Object.fromEntries(keys.map(k=>[k,refs[k].length]))};
}
// Domain references are not route references. Keep the established route
// observation, with explicit current evidence and no fallback after refusal.
async function observeRoutes(c,worker,fetcher){
 assertTarget(c);
 let r,b;
 try{r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+'/workers/scripts',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+c.workerToken,accept:'application/json'},signal:AbortSignal.timeout(15000)});}
 catch(e){if(['SHARED_INSPECT_PROVIDER_STOP','SHARED_INSPECT_PROVIDER_UNKNOWN'].includes(e?.message))throw e;stop('ROUTE_INVENTORY_UNKNOWN');}
 if(r?.ok!==true||r.redirected!==false||[401,403,429].includes(r.status)||r.headers?.get('retry-after')!=null||r.headers?.get('link')!=null)stop('ROUTE_INVENTORY_UNKNOWN');
 try{b=await r.json();}catch{stop('ROUTE_INVENTORY_UNKNOWN');}
 if(b?.success!==true||(b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length!==0))||!Array.isArray(b.result))stop('ROUTE_INVENTORY_UNKNOWN');
 const own=b.result.filter(x=>x?.id===stage.NAME);
 if(own.length!==1||(Object.hasOwn(own[0],'tag')&&own[0].tag!==worker.id))stop('ROUTE_IDENTITY');
 if(!Array.isArray(own[0].routes))stop('ROUTE_INVENTORY_UNKNOWN');
 if(own[0].routes.length!==0)stop('ROUTES_NOT_EMPTY');
}
// Read-only check of exact active version and account namespace inventory.
// A missing tag on an unrelated or undeployed version proves nothing. A
// partial/unknown list cannot prove that the target has no existing class.
// No code, secret values, namespace identifiers or unrelated rows are logged.
async function observeLegacyDo(c,worker,active,fetcher){
 assertTarget(c);
 const get=async(path,code)=>{
  try{
   const r=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+path,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+c.workerToken,accept:'application/json'},signal:AbortSignal.timeout(15000)});
   if(r?.ok!==true||r.redirected!==false)stop(code);
   const b=await r.json();if(b?.success!==true||(b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length!==0)))stop(code);return b;
  }catch{stop(code)}
 };
 if(!/^[a-f0-9]{32}$/.test(worker?.id||'')||!(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(active?.version||'')))stop('DO_TARGET');
 const {result:v}=await get('/workers/workers/'+worker.id+'/versions/'+active.version,'DO_VERSION_UNKNOWN');
 if(v?.id!==active.version||!Array.isArray(v.bindings)||!v.bindings.length||v.bindings.length>200||v.bindings.some(b=>typeof b?.type!=='string'||typeof b.name!=='string')||!Array.isArray(v.urls)||v.urls.some(u=>typeof u!=='string'))stop('DO_VERSION_UNKNOWN');
 if(v.migration_tag!=null||v.migrations!=null||v.bindings.some(b=>b.type==='durable_object_namespace')||(v.exports!=null&&(typeof v.exports!=='object'||Array.isArray(v.exports)||Object.keys(v.exports).length!==0)))stop('DO_VERSION_EXISTING');
 if(!worker.versionUrlsEnabled&&v.urls.length)stop('DO_VERSION_URL_CONFLICT');
 const ns=await get('/workers/durable_objects/namespaces?page=1&per_page=100','DO_NAMESPACE_UNKNOWN'),rows=ns.result,i=ns.result_info;
 if(!Array.isArray(rows)||rows.length>100||i?.page!==1||i.per_page!==100||i.count!==rows.length||i.total_count!==rows.length||(Object.hasOwn(i,'total_pages')&&!(i.total_pages===1||(!rows.length&&i.total_pages===0)))||rows.some(x=>typeof x?.id!=='string'||!x.id||typeof x.script!=='string'||!x.script||typeof x.class!=='string'||!x.class)||new Set(rows.map(x=>x.id)).size!==rows.length)stop('DO_NAMESPACE_UNKNOWN');
 if(rows.some(x=>x.script===stage.NAME))stop('DO_NAMESPACE_EXISTING');
 return {activeVersion:active.version,namespaceAbsent:true,migrationAbsent:true,versionUrlCount:v.urls.length,drainProven:false};
}
async function runInspect(env,mode,{fetcher=fetch,clock=Date.now,assertMain=()=>strictMain(env),log=console.log}={}){
 requestScope(env,mode);await assertMain();
 const c=stage.readConfig(env);assertTarget(c);
 const token=env.ZS_APP_STAGE_ANALYTICS_TOKEN;
 if(!token||[c.d1Token,c.workerToken,c.seed,c.lineSecret,env.GH_TOKEN].includes(token)||[c.d1Token,c.workerToken,c.seed,c.lineSecret].includes(env.GH_TOKEN))stop('ANALYTICS_CREDENTIAL');
 await verifyRequest(env,fetcher,clock);
 // DDL migration is special scope: retain the existing 70% reserve, not ordinary code-only 90%.
 const q=await checkQuota({account:c.account,token,fetcher,now:clock()});requireQuota(q,clock());
 const budget=createReadBudget(q,clock());
 await stage.proveDb(c,fetcher);
 // Bind the settings read to the same active version as the schema read.
 const before=await getActive(c,fetcher);
 const workerBefore=await observeWorker(c,fetcher);
 // The successful exact Worker detail already proves references.domains
 // empty. Do not request the broader domain API, which requires a different
 // permission. Route inventory is distinct; retain its check and stop on a
 // protected response instead of allowing the legacy optional-read catch.
 const surface=await stage.readWorkerSurface(c,{fresh:false,allowCron:true,fetcher});
 await observeRoutes(c,workerBefore,fetcher);
 const bindingPlan=planStageBindings(c,surface,stage.parseSetupApproval(env.ZS_APP_STAGE_SETUP_APPROVAL),before.version,env.GITHUB_SHA,workerBefore.id);
 const doBefore=await observeLegacyDo(c,workerBefore,before,fetcher);
 const observed=await fixedInventory(c,fetcher,budget);
 const plan=await stageMigrationPlan(ROOT,observed.inventory);
 await assertMain();
 const workerAfter=await observeWorker(c,fetcher);
 const after=await getActive(c,fetcher);
 if(JSON.stringify(workerBefore)!==JSON.stringify(workerAfter))stop('BETA_WORKER_CHANGED');
 if(before.version!==after.version||before.deployment!==after.deployment)stop('VERSION_CHANGED');
 const doAfter=await observeLegacyDo(c,workerAfter,after,fetcher);
 if(JSON.stringify(doBefore)!==JSON.stringify(doAfter))stop('DO_OBSERVATION_CHANGED');
 requireQuota(q,clock());budget.assertOpen();
 const result={revision:env.GITHUB_SHA,runId:env.GITHUB_RUN_ID,requestId:env.ZS_SHARED_ROLE_INSPECT_REQUEST,observedAt:new Date(clock()).toISOString(),schemaDigest:plan.beforeDigest,plannedSchemaDigest:plan.afterDigest,planDigest:plan.digest,schemaObjects:observed.inventory.length,batchStatements:plan.batch.length,entry:plan.entry,legacyAccounts:observed.legacyAccounts,legacyPending:observed.pending,legacyLocked:observed.locked,quota:q,readMetrics:observed.metrics,active:after,workerIdentityDigest:require('node:crypto').createHash('sha256').update(workerAfter.id).digest('hex'),versionUrlsEnabled:workerAfter.versionUrlsEnabled,observabilityEnabled:workerAfter.observabilityEnabled,referenceCounts:workerAfter.referenceCounts,legacyDo:doAfter,closureVerified:false,bindingPlanDigest:bindingPlan.digest,preservedBindings:bindingPlan.preserved.length,addedBindings:bindingPlan.added.length,deploymentAllowed:false};
 log('ZS_APP_STAGE_SHARED_ROLE_INSPECT: '+JSON.stringify(result));
 return result;
}
module.exports={MODE,readySql,requestScope,runInspect};
