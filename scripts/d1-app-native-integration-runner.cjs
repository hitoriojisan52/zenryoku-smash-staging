#!/usr/bin/env node
'use strict';
/**
 * MANUAL-MAIN-ONLY integration for two explicitly approved, NEW resources.
 * No default/push deployment; no write to existing Workers or D1 databases.
 * Modes: preflight, deploy, probe, diagnose (read only), resume (guarded code-only continuation).
 */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const cp=require('node:child_process');
const crypto=require('node:crypto');
const NAME='zenryoku-smash-app-native-integration-stage';
const DBNAME='zenryoku-smash-app-native-integration-stage-d1';
const MARKER='ZS-APPNATIVE-SYNTHETIC-ONLY-20261124';
const WRANGLER_VERSION='wrangler@4.166.0'; // Known release with scoped Worker token fixes.
const ROOT=path.resolve(__dirname,'..');
const mode=process.argv[2];
function stop(stage){throw Error('ZS_INTEGRATION_NO_GO_'+stage);}
function required(name,regex){
 const v=process.env[name]||'';
 if(!regex.test(v))stop('CONFIG_'+name);
 return v;
}
const canRemote=()=>process.env.GITHUB_REPOSITORY==='hitoriojisan52/zenryoku-smash-staging'&&
 process.env.GITHUB_REF==='refs/heads/main'&&
 process.env.GITHUB_EVENT_NAME==='workflow_dispatch';
function ensureMain(){
 if(!canRemote())stop('NOT_MAIN_MANUAL');
 if(process.env.GITHUB_RUN_ATTEMPT!=='1')stop('RERUN_FORBIDDEN');
 if(['deploy','resume','preflight','recover'].includes(mode))stop('RETIRED_INITIAL_OR_WRANGLER_PATH');
 if(!['probe','diagnose'].includes(mode))stop('INVALID_MODE');
}
const quietEnv=(token,account)=>({
 ...process.env,CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:account,
 WRANGLER_SEND_METRICS:'false'
});

/** Never return raw CLI output, credentials, arbitrary values, or API URLs. */
function classifyWranglerOutput(stdout,stderr){
 const msg=String(stdout||'')+'\n'+String(stderr||'');
 const match=/(?:\bcode\b|error_code)\s*["'\]]?\s*[:=\[]\s*["']?\s*(10000|10013|10021|10057|9106|7403)\b/i.exec(msg);
 const cloudCode=match?match[1]:'NONE';
 let category='UNCLASSIFIED';
 if(/Unable to fetch bindings, routes, or services metadata/i.test(msg))
  category='DASHBOARD_METADATA_SCOPE';
 else if(/(?:\b403\b|authentication error|access denied|not.authorized|\bforbidden\b|permission denied)/i.test(msg))
  category='TOKEN_SCOPE';
 else if(/(?:\b10013\b|unknown error has occurred)/i.test(msg))
  category='CLOUDFLARE_API_UNKNOWN';
 else if(/(?:\b10021\b|startup|script validation)/i.test(msg))
  category='WORKER_STARTUP_VALIDATION';
 else if(/(?:\b10000\b|\b9106\b)/i.test(msg))
  category='TOKEN_SCOPE';
 else if(/(?:resolve|module|bundle|import|syntax)/i.test(msg))
  category='WORKER_BUNDLE';
 else if(/(?:timeout|timed out|ETIMEDOUT|ECONNRESET|EAI_AGAIN)/i.test(msg))
  category='RESULT_UNKNOWN';
 return {category,cloudCode};
}

function wrangler(account,token,args,{input}={}){
 const result=cp.spawnSync('npx',['--yes',WRANGLER_VERSION,...args],{
  cwd:ROOT,env:quietEnv(token,account),input,encoding:'utf8',
  timeout:180000,maxBuffer:6*1024*1024
 });
 if(result.error||result.status!==0){
  const stage=args[0].replace(/\W/g,'_');
  const failure=classifyWranglerOutput(result.stdout,result.stderr);
  // Print ONLY whitelisted error classes, no provider error body.
  console.error('ZS_NATIVE_WRANGLER_DIAG: stage='+stage+
    ', category='+failure.category+', cloudCode='+failure.cloudCode);
  stop('WRANGLER_'+stage+'_'+failure.category);
 }
 return result.stdout;
}
async function cf(account,token,endpoint){
 const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+
  account+endpoint,{
  headers:{authorization:'Bearer '+token,'accept':'application/json'},
  signal:AbortSignal.timeout(15000),redirect:'manual'
 });
 if(!res.ok||res.redirected)stop('CLOUDFLARE_META');
 let json;try{json=await res.json();}catch{stop('CLOUDFLARE_JSON');}
 if(json.success!==true)stop('CLOUDFLARE_STATUS');
 return json.result;
}
/**
 * Fail-closed GET-only inspection of the exact new Worker. The already
 * approved token has Individual Workers Editor on THIS worker only.
 * If Cloudflare does not expose a required read endpoint at this scope, stop
 * BEFORE the first SQL/Worker mutation; never ask for broader tokens.
 */
/**
 * Keep mandatory read-only checks on schedules/secrets. Cloudflare's
 * account-wide domains and script-list endpoints may not accept a token
 * scoped to just ONE Worker, even when the Worker Editor token can deploy.
 *
 * Never broaden the token. If the account-level GET cannot prove 0 routes
 * / domains, an explicit manual verification of this exact Worker is needed.
 * The independent GitHub Environment attestation flag is OFF by default;
 * humans must verify the new Worker's Domains & Routes page first.
 * A known non-empty result can NEVER be bypassed by that flag.
 *
 * fetcher injection is ONLY for offline test, and never supplied by main().
 */
async function assertFreshWorkerSurface(account,workerToken,
  {manualVerified=false,fetcher=cf}={}){
 const prefix='/workers/scripts/'+NAME;
 const read=async(endpoint)=>{
  try{return await fetcher(account,workerToken,endpoint);}
  catch{return undefined;}
 };
 const schedules=await read(prefix+'/schedules');
 if(schedules===undefined)stop('CRON_READ_UNAVAILABLE');
 if(!Array.isArray(schedules?.schedules)||schedules.schedules.length!==0)
  stop('CRON_NOT_PROVEN_EMPTY');
 const secrets=await read(prefix+'/secrets');
 if(secrets===undefined)stop('SECRETS_READ_UNAVAILABLE');
 if(!Array.isArray(secrets)||secrets.length!==0)
  stop('SECRETS_NOT_PROVEN_EMPTY');

 // Legacy domains API requires broader Workers Scripts Read/Write permissions.
 // Try the resource-scoped beta Worker metadata API as a read-only fallback.
 let domainProof=false;
 const domains=await read('/workers/domains?service='+encodeURIComponent(NAME));
 if(domains!==undefined){
  if(!Array.isArray(domains)||domains.length!==0)
   stop('CUSTOM_DOMAINS_NOT_PROVEN_EMPTY');
  domainProof=true;
 }else{
  const workers=await read('/workers/workers');
  if(workers!==undefined){
   if(!Array.isArray(workers))stop('CUSTOM_DOMAINS_NOT_VERIFIABLE');
   const own=workers.filter(x=>x?.name===NAME);
   if(own.length!==1)stop('WORKER_IDENTITY_NOT_PROVEN');
   const refs=own[0].references?.domains;
   if(!Array.isArray(refs)||refs.length!==0)
    stop('CUSTOM_DOMAINS_NOT_PROVEN_EMPTY');
   domainProof=true;
  }
 }
 if(!domainProof&&!manualVerified)stop('CUSTOM_DOMAINS_READ_UNAVAILABLE');

 // Account-wide script listing can likewise reject Individual Workers Editor.
 let routeProof=false;
 const scripts=await read('/workers/scripts');
 if(scripts!==undefined){
  if(!Array.isArray(scripts))stop('ROUTES_NOT_VERIFIABLE');
  const own=scripts.filter(x=>x?.id===NAME);
  if(own.length!==1)stop('WORKER_IDENTITY_NOT_PROVEN');
  if(Array.isArray(own[0].routes)){
   if(own[0].routes.length!==0)stop('ROUTES_NOT_PROVEN_EMPTY');
   routeProof=true;
  }
 }
 if(!routeProof&&!manualVerified)stop('ROUTES_READ_UNAVAILABLE');

 // Distinguish API-backed from user-approved dashboard verification.
 console.log('ZS_NATIVE_WORKER_SURFACE_PASS: cron/secrets GET; domains='+
  (domainProof?'GET':'MANUALLY_VERIFIED')+',routes='+
  (routeProof?'GET':'MANUALLY_VERIFIED'));
}

function writeConfig(dir,id){
 const dest=path.join(dir,'wrangler.json');
 fs.writeFileSync(dest,JSON.stringify({
  name:NAME,main:path.join(ROOT,'d1-staging/app-native-integration/worker.mjs'),
  compatibility_date:'2026-11-24',workers_dev:true,
  d1_databases:[{binding:'APP_NATIVE_DB',database_name:DBNAME,database_id:id}],
  vars:{ZS_APP_NATIVE_SYNTHETIC_ONLY:'true'}
 }));
 return dest;
}
function parseSqlCount(txt){
 let payload;
 try{payload=JSON.parse(txt);}catch{stop('D1_QUERY_NOT_JSON');}
 // Wrangler --json usually returns an array of D1 result objects.
 const items=Array.isArray(payload)?payload:[payload];
 const data=items.flatMap(x=>x?.results||x?.result?.results||[]);
 const n=data.length===1?data[0]?.n:undefined;
 if(!Number.isSafeInteger(n)||n<0)stop('D1_QUERY_SHAPE');
 return n;
}
function d1Count(account,token,config){
 const sql="SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' "+
   "AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%'";
 const text=wrangler(account,token,['d1','execute','APP_NATIVE_DB','--remote',
  '--config',config,'--command',sql,'--json']);
 return parseSqlCount(text);
}

/** Post-failure forensic inspection: SELECT and GET only, and local dry-run.
 * No D1 schema changes, no Worker upload, no secret writes, no retry.
 * Once the database has schema, the legacy preflight/deploy are unsafe.
 */
const DIAG_TABLE_SQL = "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name IN "+
 "('members','practices','ledger_rows','operation_audit','app_setup_state','zs_app_native_integration_guard')";
const DIAG_GUARD_SQL = "SELECT COUNT(*) AS n FROM zs_app_native_integration_guard "+
 "WHERE marker='ZS-APPNATIVE-SYNTHETIC-ONLY-20261124' AND fixture_only=1";
const DIAG_BUSINESS_SQL = "SELECT ((SELECT COUNT(*) FROM members) + "+
 "(SELECT COUNT(*) FROM practices) + (SELECT COUNT(*) FROM ledger_rows) + "+
 "(SELECT COUNT(*) FROM operation_audit)) AS n";
const DIAG_AUDIT_TRIGGER_SQL = "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='trigger' "+
 "AND name IN ('tr_app_native_schedule_confirm_guard','tr_app_native_auto_audit_guard',"+
 "'tr_p39_first_admin_guard')";
function readNewD1Count(account,token,config,sql){
 if(!sql.startsWith('SELECT ')||/;/.test(sql))stop('DIAG_NON_READONLY');
 const result=wrangler(account,token,['d1','execute','APP_NATIVE_DB','--remote',
  '--config',config,'--command',sql,'--json']);
 return parseSqlCount(result);
}
function dryRunNativeBundle(config,dir){
 const out=path.join(dir,'bundle');
 const result=cp.spawnSync('npx',['--yes',WRANGLER_VERSION,'deploy','--dry-run',
   '--config',config,'--outdir',out],{
    cwd:ROOT,env:{...process.env,WRANGLER_SEND_METRICS:'false'},
    encoding:'utf8',timeout:180000,maxBuffer:6*1024*1024
   });
 if(result.error||result.status!==0)stop('BUNDLE_DRY_RUN_FAILED');
 return true;
}

function classifyWorkerBindings(settings,id){
 if(!Array.isArray(settings?.bindings))return 'UNKNOWN';
 if(settings.bindings.length===0)return 'ZERO';
 if(settings.bindings.length===1){
  const binding=settings.bindings[0];
  if(binding?.name==='APP_NATIVE_DB'&&binding?.type==='d1'&&
     (binding.database_id===id||binding.id===id))
   return 'EXPECTED_D1_ONLY';
 }
 return 'UNEXPECTED';
}
async function inspectNativePublicHealth(origin,fetcher=fetch){
 try{
  const u=new URL(origin);
  if(u.protocol!=='https:'||u.pathname!=='/'||u.port||u.search||u.hash||
     u.username||u.password||
     !u.hostname.endsWith('.workers.dev')||
     !u.hostname.startsWith(NAME+'.'))return {state:'INVALID_ORIGIN',http:'NONE'};
  const result=await fetcher(u.origin+'/__zs-native/health',{
   method:'GET',redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(12000)
  });
  const http=Number.isInteger(result.status)?result.status:'NONE';
  if(result.status!==200||result.redirected)return {state:'NOT_NATIVE_HEALTH',http};
  if(!/^application\/json\b/i.test(result.headers.get('content-type')||''))
   return {state:'NOT_NATIVE_HEALTH',http};
  let body;try{body=await result.json();}catch{return {state:'NOT_NATIVE_HEALTH',http};}
  if(body?.ok===true&&body.service==='synthetic-only'&&
     body.realLine===false&&body.dataSource==='isolated-app-native-d1'&&body.deployed===true)
   return {state:'NATIVE_HEALTH_ONLY',http};
  return {state:'NOT_NATIVE_HEALTH',http};
 }catch{return {state:'HEALTH_READ_UNAVAILABLE',http:'NONE'};}
}
async function checkNativePublicHealth(){
 return (await inspectNativePublicHealth(process.env.ZS_APP_NATIVE_WORKER_ORIGIN||'')).state;
}
async function readWorkerPublicRoute(account,workerToken,fetcher=cf){
 try{
  const info=await fetcher(account,workerToken,'/workers/scripts/'+NAME+'/subdomain');
  return info?.enabled===true?'ENABLED':info?.enabled===false?'DISABLED':'UNKNOWN';
 }catch{return 'UNAVAILABLE';}
}
/** Post-upload read-only witness. No route mutation, code upload or secret write.
 * Two additional GETs at most if propagation has not caught up.
 */
async function publicRouteWitness(account,workerToken){
 const route=await readWorkerPublicRoute(account,workerToken);
 let health;
 for(let i=0;i<3;i++){
  if(i)await new Promise(resolve=>setTimeout(resolve,3000));
  health=await inspectNativePublicHealth(process.env.ZS_APP_NATIVE_WORKER_ORIGIN||'');
  if(health.state==='NATIVE_HEALTH_ONLY'||route==='DISABLED'||health.state==='INVALID_ORIGIN')break;
 }
 console.log('ZS_NATIVE_PUBLIC_WITNESS: workers_dev='+route+
  ', health='+health.state+', http='+health.http);
 return {route,health};
}
function classifyUploadedBindings(settings,id){
 try{assertRecoveredBindings(settings,id);return 'EXPECTED_FOUR';}
 catch{return classifyWorkerBindings(settings,id);}
}

async function diagnose(account,id,workerToken,d1Token){
 // Exact protected names are checked BEFORE any scoped remote D1 SELECT.
 const db=await cf(account,d1Token,'/d1/database/'+id);
 if(db?.name!==DBNAME||db?.uuid!==id)stop('DATABASE_NAME_UUID_MISMATCH');
 const settings=await cf(account,workerToken,'/workers/scripts/'+NAME+'/settings');
 if(!settings||!Array.isArray(settings.bindings))stop('WORKER_BINDINGS_UNVERIFIABLE');
 const bindingState=classifyUploadedBindings(settings,id);
 if(bindingState==='EXPECTED_FOUR')assertRecoveredSecrets(await cf(account,workerToken,'/workers/scripts/'+NAME+'/secrets'));
 const witness=await publicRouteWitness(account,workerToken);
 const healthState=witness.health.state;
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-native-inspect-'));
 try{
  const config=writeConfig(tmp,id);
  // The named guard must be present; otherwise STOP for human review.
  const tables=readNewD1Count(account,d1Token,config,DIAG_TABLE_SQL);
  const guard=readNewD1Count(account,d1Token,config,DIAG_GUARD_SQL);
  const records=readNewD1Count(account,d1Token,config,DIAG_BUSINESS_SQL);
  const triggers=readNewD1Count(account,d1Token,config,DIAG_AUDIT_TRIGGER_SQL);
  const complete=tables===6&&guard===1&&triggers===3;
  if(records!==0||!complete)
   stop('DIAG_D1_PARTIAL_OR_NONEMPTY_REVIEW_REQUIRED');
  dryRunNativeBundle(config,tmp);
  console.log('ZS_NATIVE_POSTFAIL_DIAG_PASS: new DB schema guard='+guard+
   ', expected_tables='+tables+', required_triggers='+triggers+
   ', business_rows='+records+', worker_bindings='+bindingState+
   ', public_health='+healthState+', local_bundle=PASS; NO_REMOTE_WRITES');
  if(bindingState!=='ZERO'&&bindingState!=='EXPECTED_FOUR')stop('DIAG_WORKER_BINDINGS_REVIEW_REQUIRED');
  // No deploy action follows. This mode always terminates after diagnostics.
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}


/**
 * Safe continuation ONLY after the #9 post-failure witness was checked.
 * All queries are D1 SELECT; no migrations or data inserts in this function.
 * The Worker must still be untouched, in its Hello World empty-binding state.
 * If ANY step fails, do not rerun: the remote Worker may now be partially
 * uploaded and requires another read-only diagnosis.
 */
async function resumeWorkerOnly(account,id,workerToken,d1Token){
 if(process.env.ZS_APP_NATIVE_DEPLOY_ENABLED!=='true'||
    process.env.ZS_APP_NATIVE_ROUTES_EMPTY!=='true'||
    process.env.ZS_APP_NATIVE_MANUAL_DOMAIN_ROUTE_VERIFIED!=='true')
  stop('RESUME_MANUAL_GATE_NOT_READY');
 const db=await cf(account,d1Token,'/d1/database/'+id);
 if(db?.name!==DBNAME||db?.uuid!==id)stop('DATABASE_NAME_UUID_MISMATCH');
 const settings=await cf(account,workerToken,'/workers/scripts/'+NAME+'/settings');
 if(!settings||!Array.isArray(settings.bindings)||
    settings.bindings.length!==0)stop('RESUME_WORKER_NOT_EMPTY');
 await assertFreshWorkerSurface(account,workerToken,{
  manualVerified:true
 });
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-native-resume-'));
 try{
  const config=writeConfig(tmp,id);
  const tables=readNewD1Count(account,d1Token,config,DIAG_TABLE_SQL);
  const guard=readNewD1Count(account,d1Token,config,DIAG_GUARD_SQL);
  const rows=readNewD1Count(account,d1Token,config,DIAG_BUSINESS_SQL);
  const triggers=readNewD1Count(account,d1Token,config,DIAG_AUDIT_TRIGGER_SQL);
  if(tables!==6||guard!==1||rows!==0||triggers!==3)
   stop('RESUME_D1_SCHEMA_OR_DATA_NOT_EXPECTED');
  dryRunNativeBundle(config,tmp);
  const token=required('ZS_APP_NATIVE_PROBE_TOKEN',/^[A-Za-z0-9_-]{43,128}$/);
  const hmac=crypto.createHmac('sha256',token)
   .update('zs-app-native-audit-hmac-v1').digest('hex');
  // UPLOAD ONLY; never re-run the six D1 migration files.
  // An unknown result halts; subsequent stages must inspect remote state.
  wrangler(account,workerToken,['deploy','--config',config]);
  const after=await cf(account,workerToken,'/workers/scripts/'+NAME+'/settings');
  const matches=after?.bindings?.filter(x=>
   x?.name==='APP_NATIVE_DB'&&x?.type==='d1'&&
   (x.id===id||x.database_id===id));
  if(!Array.isArray(matches)||matches.length!==1)
   stop('RESUME_DB_BINDING_NOT_VERIFIABLE');
  // Do not create any business data. Secrets are installed only on this
  // new Worker; each result must be confirmed before proceeding.
  wrangler(account,workerToken,['secret','put','ZS_APP_NATIVE_PROBE_TOKEN',
   '--config',config],{input:token+'\n'});
  wrangler(account,workerToken,['secret','put','ZS_APP_NATIVE_AUDIT_HMAC_KEY',
   '--config',config],{input:hmac+'\n'});
  const secrets=await cf(account,workerToken,
   '/workers/scripts/'+NAME+'/secrets');
  if(!Array.isArray(secrets)||secrets.length!==2||
     !['ZS_APP_NATIVE_PROBE_TOKEN','ZS_APP_NATIVE_AUDIT_HMAC_KEY']
       .every(n=>secrets.some(x=>x?.name===n)))
   stop('RESUME_SECRETS_NOT_VERIFIABLE');
  console.log('ZS_NATIVE_RESUME_DEPLOY_PASS: new Worker bound to new D1, two protected secrets, no DB writes');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}

const jsonPost=async(origin,token,route,body)=>{
 let res;
 try{res=await fetch(origin+'/__zs-native/'+route,{
  method:'POST',redirect:'manual',
  headers:{authorization:'Bearer '+token,'content-type':'application/json'},
  body:JSON.stringify(body),signal:AbortSignal.timeout(12000)
 });}catch{stop('PROBE_HTTP_RESULT_UNKNOWN_'+route);}
 let data;try{data=await res.json();}catch{stop('PROBE_BAD_RESPONSE_'+route);}
 if(res.status!==200||data?.ok!==true)
  stop('PROBE_'+route.toUpperCase().replace(/-/g,'_')+
    '_'+(data?.error==='result_unknown'?'RESULT_UNKNOWN':'REJECTED'));
 return data;
};
async function probe(){
 const origin=required('ZS_APP_NATIVE_WORKER_ORIGIN',/^https:\/\/[a-z0-9.-]+\.workers\.dev$/);
 const u=new URL(origin);
 if(u.pathname!=='/'||u.search||u.hash||u.port||
    !u.hostname.startsWith(NAME+'.'))stop('WORKER_ORIGIN_MISMATCH');
 const key=required('ZS_APP_NATIVE_PROBE_TOKEN',/^[A-Za-z0-9_-]{43,128}$/);
 // New dedicated Worker: no migrations, no real LINE, no actual members.
 const health=await fetch(origin+'/__zs-native/health',{redirect:'manual',
  signal:AbortSignal.timeout(12000)});
 if(health.status!==200||(await health.json()).service!=='synthetic-only')
  stop('NOT_ISOLATED_WORKER');
 const setup=await jsonPost(origin,key,'setup',{});
 if(!setup.synthetic&&!setup.already)stop('SETUP_NOT_SYNTHETIC');
 const stamp=process.env.GITHUB_RUN_ID||'';
 if(!/^\d{6,20}$/.test(stamp))stop('NO_RUN_ID');
 const iso=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',
  year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const day=new Date(iso+'T00:00:00Z');
 day.setUTCDate(day.getUTCDate()+7);
 const target=day.toISOString().slice(0,10),pid='PR-SYN-'+stamp;
 const add={operationId:'OP-SYN-ADD-'+stamp,practiceId:pid,
  date:target,place:'架空体育館',startTime:'09:00',endTime:'12:00',
  hours:3,remark:'架空データだけ'};
 const a=await jsonPost(origin,key,'add',add);
 if(a.data?.practiceId!==pid||a.data.version!==1)stop('ADD_BAD_ACK');
 const p=await jsonPost(origin,key,'confirm',{practiceId:pid,
  operationId:'OP-SYN-CFM-'+stamp,expectedVersion:1});
 if(p.data?.version!==2||p.data?.ledgerCreated!==true)stop('CONFIRM_BAD_ACK');
 const receipt=await jsonPost(origin,key,'lookup-confirm',{
  practiceId:pid,operationId:'OP-SYN-CFM-'+stamp,expectedVersion:1
 });
 if(receipt.data?.status!=='committed')stop('CONFIRM_NO_READONLY_WITNESS');
 const res=await fetch(origin+'/__zs-native/list',{
  headers:{authorization:'Bearer '+key},redirect:'manual',
  signal:AbortSignal.timeout(12000)});
 if(res.status!==200)stop('LIST_REJECTED');
 const listed=await res.json();
 if(!listed.ok||!listed.data.schedules.some(x=>x.practiceId===pid&&x.enabled===true))
  stop('LIST_NOT_COMMITTED');
 console.log('ZS_NATIVE_SYNTHETIC_WORKER_D1_PROBE_PASS: setup/add/confirm/lookup/list');
}

/** #15 confirmed empty Worker bindings, non-native public health and intact
 * new D1. Use a single Worker-scoped API PUT instead of Wrangler's remote
 * deploy metadata discovery. Bundle creation is local only.
 * Do not modify routes, Cron, D1 SQL, existing resources or token scope.
 */
function directUploadMetadata(id,token){
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)||
    !/^[A-Za-z0-9_-]{43,128}$/.test(token))stop('DIRECT_UPLOAD_CONFIG');
 return {main_module:'worker.mjs',compatibility_date:'2026-11-24',
  bindings:[
   {name:'APP_NATIVE_DB',type:'d1',id},
   {name:'ZS_APP_NATIVE_SYNTHETIC_ONLY',type:'plain_text',text:'true'},
   {name:'ZS_APP_NATIVE_PROBE_TOKEN',type:'secret_text',text:token},
   {name:'ZS_APP_NATIVE_AUDIT_HMAC_KEY',type:'secret_text',
    text:crypto.createHmac('sha256',token).update('zs-app-native-audit-hmac-v1').digest('hex')}
  ]};
}
async function uploadDedicatedBundle(account,id,workerToken,probeToken,bundle,{fetcher=fetch}={}){
 if(!/^[a-f0-9]{32}$/i.test(account)||typeof bundle!=='string'||!bundle.trim())
  stop('DIRECT_UPLOAD_CONFIG');
 const form=new FormData();
 form.append('metadata',new Blob([JSON.stringify(directUploadMetadata(id,probeToken))],
  {type:'application/json'}),'metadata.json');
 form.append('worker.mjs',new Blob([bundle],{type:'application/javascript+module'}),'worker.mjs');
 let res;
 try{
  res=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+account+
   '/workers/scripts/'+NAME,{
    method:'PUT',headers:{authorization:'Bearer '+workerToken,accept:'application/json'},
    body:form,redirect:'manual',signal:AbortSignal.timeout(60000)
   });
 }catch{stop('DIRECT_UPLOAD_RESULT_UNKNOWN');}
 let body;
 try{body=await res.json();}catch{stop('DIRECT_UPLOAD_RESULT_UNKNOWN');}
 if(res.redirected||!res.ok||body?.success!==true){
  const allowed=new Set([10000,10013,10021,10057,9106,7403]);
  const codes=Array.isArray(body?.errors)?body.errors.map(e=>e?.code).filter(c=>allowed.has(c)):[];
  const status=Number.isInteger(res.status)&&res.status>=100&&res.status<=599?res.status:'UNKNOWN';
  console.error('ZS_NATIVE_DIRECT_UPLOAD_DIAG: http='+status+', codes='+
   (codes.length?[...new Set(codes)].join(','):'NONE'));
  stop('DIRECT_UPLOAD_REJECTED_OR_UNKNOWN');
 }
}
function assertRecoveredBindings(settings,id){
 const b=settings?.bindings;
 if(!Array.isArray(b)||b.length!==4)stop('RECOVERY_BINDINGS_NOT_VERIFIABLE');
 const match=(name,type)=>b.filter(x=>x?.name===name&&x?.type===type);
 const d=match('APP_NATIVE_DB','d1');
 if(d.length!==1||(d[0].id!==id&&d[0].database_id!==id)||
    match('ZS_APP_NATIVE_SYNTHETIC_ONLY','plain_text').length!==1||
    match('ZS_APP_NATIVE_SYNTHETIC_ONLY','plain_text')[0].text!=='true'||
    match('ZS_APP_NATIVE_PROBE_TOKEN','secret_text').length!==1||
    match('ZS_APP_NATIVE_AUDIT_HMAC_KEY','secret_text').length!==1)
  stop('RECOVERY_BINDINGS_NOT_VERIFIABLE');
}
function assertRecoveredSecrets(secrets){
 if(!Array.isArray(secrets)||secrets.length!==2||
    !['ZS_APP_NATIVE_PROBE_TOKEN','ZS_APP_NATIVE_AUDIT_HMAC_KEY']
     .every(n=>secrets.filter(x=>x?.name===n).length===1))
  stop('RECOVERY_SECRETS_NOT_VERIFIABLE');
}
async function recoverWorkerDirect(account,id,workerToken,d1Token){
 if(process.env.ZS_APP_NATIVE_DEPLOY_ENABLED!=='true'||
    process.env.ZS_APP_NATIVE_ROUTES_EMPTY!=='true'||
    process.env.ZS_APP_NATIVE_MANUAL_DOMAIN_ROUTE_VERIFIED!=='true')
  stop('RECOVERY_MANUAL_GATE_NOT_READY');
 const db=await cf(account,d1Token,'/d1/database/'+id);
 if(db?.name!==DBNAME||db?.uuid!==id)stop('DATABASE_NAME_UUID_MISMATCH');
 const prefix='/workers/scripts/'+NAME;
 const before=await cf(account,workerToken,prefix+'/settings');
 if(classifyWorkerBindings(before,id)!=='ZERO')stop('RECOVERY_WORKER_NOT_EMPTY');
 if(await checkNativePublicHealth()!=='NOT_NATIVE_HEALTH')
  stop('RECOVERY_PUBLIC_HEALTH_UNEXPECTED');
 await assertFreshWorkerSurface(account,workerToken,{manualVerified:true});
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-native-direct-'));
 try{
  const config=writeConfig(tmp,id);
  const tables=readNewD1Count(account,d1Token,config,DIAG_TABLE_SQL);
  const guard=readNewD1Count(account,d1Token,config,DIAG_GUARD_SQL);
  const rows=readNewD1Count(account,d1Token,config,DIAG_BUSINESS_SQL);
  const triggers=readNewD1Count(account,d1Token,config,DIAG_AUDIT_TRIGGER_SQL);
  const setupRows=readNewD1Count(account,d1Token,config,'SELECT COUNT(*) AS n FROM app_setup_state');
  if(tables!==6||guard!==1||rows!==0||triggers!==3||setupRows!==0)
   stop('RECOVERY_D1_SCHEMA_OR_DATA_NOT_EXPECTED');
  dryRunNativeBundle(config,tmp);
  const dir=path.join(tmp,'bundle');
  const modules=fs.readdirSync(dir,{withFileTypes:true}).filter(x=>/\.(m?js)$/.test(x.name));
  if(modules.length!==1||!modules[0].isFile())stop('RECOVERY_BUNDLE_NOT_SINGLE_MODULE');
  const bundle=fs.readFileSync(path.join(dir,modules[0].name),'utf8');
  const probeToken=required('ZS_APP_NATIVE_PROBE_TOKEN',/^[A-Za-z0-9_-]{43,128}$/);
  // Repeat scoped read-only gates immediately before the ONE remote PUT.
  if(classifyWorkerBindings(await cf(account,workerToken,prefix+'/settings'),id)!=='ZERO')
   stop('RECOVERY_WORKER_NOT_EMPTY');
  await assertFreshWorkerSurface(account,workerToken,{manualVerified:true});
  await uploadDedicatedBundle(account,id,workerToken,probeToken,bundle);
  // No retry after the upload, even if acknowledgement or verification fails.
  assertRecoveredBindings(await cf(account,workerToken,prefix+'/settings'),id);
  assertRecoveredSecrets(await cf(account,workerToken,prefix+'/secrets'));
  if(await checkNativePublicHealth()!=='NATIVE_HEALTH_ONLY')
   stop('RECOVERY_HEALTH_NOT_VERIFIED');
  console.log('ZS_NATIVE_DIRECT_RECOVERY_PASS: exact new D1 binding, synthetic flag, two secret names and native health; NO DB WRITES; probe not run');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}

async function main(){
 ensureMain();
 const account=required('ZS_APP_NATIVE_ACCOUNT_ID',/^[a-f0-9]{32}$/i);
 const id=required('ZS_APP_NATIVE_DB_ID',
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i);
 const workerToken=required('ZS_APP_NATIVE_WORKER_TOKEN',/^[^\s]{20,500}$/);
 const d1Token=required('ZS_APP_NATIVE_D1_TOKEN',/^[^\s]{20,500}$/);
 if(mode==='recover'){await recoverWorkerDirect(account,id,workerToken,d1Token);return;}
 if(mode==='probe'){
  const db=await cf(account,d1Token,'/d1/database/'+id);
  if(db?.name!==DBNAME||db?.uuid!==id)stop('DATABASE_NAME_UUID_MISMATCH');
  const prefix='/workers/scripts/'+NAME;
  assertRecoveredBindings(await cf(account,workerToken,prefix+'/settings'),id);
  assertRecoveredSecrets(await cf(account,workerToken,prefix+'/secrets'));
  const witness=await publicRouteWitness(account,workerToken);
  if(witness.route==='DISABLED')stop('PROBE_WORKERS_DEV_DISABLED');
  if(witness.route!=='ENABLED')stop('PROBE_WORKERS_DEV_NOT_VERIFIABLE');
  if(witness.health.state!=='NATIVE_HEALTH_ONLY')stop('PROBE_HEALTH_NOT_VERIFIED');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zs-native-probe-check-'));
  try{
   const config=writeConfig(dir,id);
   if(readNewD1Count(account,d1Token,config,DIAG_TABLE_SQL)!==6||
      readNewD1Count(account,d1Token,config,DIAG_GUARD_SQL)!==1||
      readNewD1Count(account,d1Token,config,DIAG_AUDIT_TRIGGER_SQL)!==3||
      readNewD1Count(account,d1Token,config,DIAG_BUSINESS_SQL)!==0||
      readNewD1Count(account,d1Token,config,'SELECT COUNT(*) AS n FROM app_setup_state')!==0)
    stop('PROBE_D1_NOT_PRISTINE_NO_REPLAY');
   await probe();
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
  return;
 }
 if(mode==='diagnose'){await diagnose(account,id,workerToken,d1Token);return;}
 if(mode==='resume'){await resumeWorkerOnly(account,id,workerToken,d1Token);return;}
 // Prove the database UUID belongs to the EXACT freshly created name.
 const db=await cf(account,d1Token,'/d1/database/'+id);
 if(db?.name!==DBNAME||db?.uuid!==id)stop('DATABASE_NAME_UUID_MISMATCH');
 // Prove a pre-existing, dedicated Worker, never create/rename an old one.
 const script=await cf(account,workerToken,'/workers/scripts/'+NAME+'/settings');
 if(!script||!['object'].includes(typeof script))stop('WORKER_NOT_FOUND');
 const existingBindings=script.bindings||[];
 if(!Array.isArray(existingBindings)||existingBindings.length!==0)
  stop('WORKER_NOT_EMPTY');
 // Four Cloudflare GET checks run in preflight AND deploy; the GitHub
 // attestation flag alone is not sufficient proof.
 await assertFreshWorkerSurface(account,workerToken,{
  manualVerified:process.env.ZS_APP_NATIVE_MANUAL_DOMAIN_ROUTE_VERIFIED==='true'
 });
 if((process.env.ZS_APP_NATIVE_ROUTES_EMPTY||'false')!=='true'&&
    mode==='deploy')stop('ROUTES_NOT_VERIFIED_EMPTY');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'zs-native-integration-'));
 try{
  const config=writeConfig(tmp,id);
  const tables=d1Count(account,d1Token,config);
  if(tables!==0)stop('DATABASE_NOT_FRESH');
  if(mode==='preflight'){
   console.log('ZS_NATIVE_PREFLIGHT_PASS: exact new Worker/D1; empty D1; no writes');
   return;
  }
  if((process.env.ZS_APP_NATIVE_DEPLOY_ENABLED||'false')!=='true')
   stop('DEPLOY_FLAG_NOT_ENABLED');
  // No wildcard names, deletion, route edits, migration of old data, or
  // automatic Cron. Only one explicitly approved NEW D1 gets schema files.
  const files=[
   'd1-staging/migrations/0002_business_skeleton.sql',
   'd1-staging/phase38/app-native-candidate.sql',
   'd1-staging/phase39/initialization-guards-candidate.sql',
   'd1-staging/app-native/schedule-confirm-guards-candidate.sql',
   'd1-staging/app-native/schedule-auto-guards-candidate.sql',
   'd1-staging/app-native-integration/synthetic-only-guard.sql'];
  for(const file of files)wrangler(account,d1Token,[
    'd1','execute','APP_NATIVE_DB','--remote','--config',config,
    '--file',path.join(ROOT,file),'--yes']);
  const token=required('ZS_APP_NATIVE_PROBE_TOKEN',/^[A-Za-z0-9_-]{43,128}$/);
  // The probe token has domain-separated deterministic audit use. Neither
  // value is printed, returned or committed to git.
  const hmac=crypto.createHmac('sha256',token)
   .update('zs-app-native-audit-hmac-v1').digest('hex');
  wrangler(account,workerToken,['deploy','--config',config]);
  wrangler(account,workerToken,['secret','put','ZS_APP_NATIVE_PROBE_TOKEN',
   '--config',config],{input:token+'\n'});
  wrangler(account,workerToken,['secret','put','ZS_APP_NATIVE_AUDIT_HMAC_KEY',
   '--config',config],{input:hmac+'\n'});
  console.log('ZS_NATIVE_DEPLOY_FINISHED: new Worker/D1 only, probe NOT run yet');
 }finally{
  fs.rmSync(tmp,{recursive:true,force:true});
 }
}
if(require.main===module)main().catch(e=>{
 // Do not log underlying provider responses (might contain a credential).
 console.error(e.message?.startsWith('ZS_INTEGRATION_NO_GO_')?e.message:
  'ZS_INTEGRATION_NO_GO_UNCLASSIFIED');
 process.exitCode=1;
});

module.exports={inspectNativePublicHealth,readWorkerPublicRoute,classifyUploadedBindings,directUploadMetadata,uploadDedicatedBundle,assertRecoveredBindings,assertRecoveredSecrets,assertFreshWorkerSurface,DIAG_TABLE_SQL,DIAG_GUARD_SQL,DIAG_BUSINESS_SQL,DIAG_AUDIT_TRIGGER_SQL,classifyWorkerBindings,classifyWranglerOutput};
