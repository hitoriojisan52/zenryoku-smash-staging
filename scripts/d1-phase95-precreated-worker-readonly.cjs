#!/usr/bin/env node
'use strict';
// Phase95 A: READ ONLY preflight of a new, user-precreated ONE Worker.
// No PUT, POST, PATCH, DELETE, worker deploy, cron update or existing D1 writes.
// No API or source body, credential, binding value or PII is ever printed.
const assert=require('node:assert/strict');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const WORKER='zenryoku-smash-p94-native-cron-fixture-stage';
const PREFIX='/workers/scripts/'+WORKER;
const PATHS=new Set([PREFIX,PREFIX+'/settings',PREFIX+'/schedules',PREFIX+'/secrets']);
function config(e){
 assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging','P95_REPOSITORY');
 assert.equal(e.GITHUB_REF,'refs/heads/main','P95_MAIN_ONLY');
 assert.equal(e.GITHUB_EVENT_NAME,'push','P95_PUSH_ONLY');
 assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT,'P95_ACCOUNT');
 assert.equal(e.P95_PREFLIGHT_ENABLED,'true','P95_OPT_IN');
 assert.ok(typeof e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN==='string'&&
  e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN.length>20,'P95_DEDICATED_TOKEN_REQUIRED');
 assert.match(e.GITHUB_RUN_ID||'',/^[1-9][0-9]{7,19}$/,'P95_RUN_ID');
 return {worker:WORKER,token:e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN};
}
function sourceKind(source){
 assert.ok(typeof source==='string'&&source.length>0&&source.length<18000,'P95_SOURCE_INVALID');
 if(source.includes('ZS_P95_PRECREATED_DISABLED_20261123')&&
    source.includes('fixture_disabled')&&source.includes('status: 503'))
   return 'phase95-disabled';
 if(source.includes('ZS_PHASE95_ACTIVE'))throw Error('P95_ACTIVE_SOURCE_MUST_NOT_BE_REUSED');
 // New blank dashboard-created Worker only; this can be stricter than Cloudflare template.
 const knownStarter=source.includes('Hello World')&&
  /(?:export\s+default|addEventListener\s*\(\s*['"]fetch)/.test(source)&&
  /(?:new\s+Response\s*\(|Response\.json\s*\()/.test(source);
 assert.ok(knownStarter,'P95_UNRECOGNIZED_WORKER_SOURCE');
 assert.doesNotMatch(source,/(?:\bimport\b|\brequire\s*\(|\beval\s*\(|\b(?:await|return)\s+fetch\s*\(|\bWebSocket\b|\bD1Database\b|\bLINE_|\bGAS_|\bSECRET\b|\bAuthorization\b)/i,
   'P95_STARTER_SOURCE_NOT_ISOLATED');
 return 'blank-starter';
}
function parseSettings(value){
 assert.equal(value?.success,true,'P95_SETTINGS_RESPONSE_INVALID');
 assert.ok(value?.result&&Array.isArray(value.result.bindings),'P95_SETTINGS_BINDINGS_UNOBSERVABLE');
 assert.equal(value.result.bindings.length,0,'P95_PREEXISTING_WORKER_BINDING');
 // Unknown URL/routing state is not a proof of zero routes. Live runner must
 // independently verify routes/domains with appropriate read access.
 return 'no-bindings';
}
function parseSchedules(value){
 assert.equal(value?.success,true,'P95_SCHEDULE_RESPONSE_INVALID');
 assert.ok(Array.isArray(value?.result?.schedules),'P95_SCHEDULES_UNOBSERVABLE');
 assert.equal(value.result.schedules.length,0,'P95_PREEXISTING_CRON');
 return 'no-cron';
}
function parseSecrets(value){
 assert.equal(value?.success,true,'P95_SECRETS_RESPONSE_INVALID');
 assert.ok(Array.isArray(value?.result),'P95_SECRETS_UNOBSERVABLE');
 assert.equal(value.result.length,0,'P95_PREEXISTING_SECRET');
 return 'no-secrets';
}
function pathGuard(method,resource){
 assert.equal(method,'GET','P95_READ_ONLY_METHOD');
 assert.ok(PATHS.has(resource),'P95_WORKER_ONLY_ENDPOINT');
 assert.ok(!resource.includes('?'),'P95_QUERY_NOT_ALLOWED');
 return resource;
}
async function api(resource,token){
 pathGuard('GET',resource);
 const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+resource,{
  method:'GET',redirect:'error',signal:AbortSignal.timeout(20000),
  headers:{Authorization:'Bearer '+token,Accept:'application/json'}
 });
 if(r.status!==200)throw Error('P95_WORKER_READ_HTTP_STATUS_'+r.status);
 const body=await r.text();
 if(resource===PREFIX)return body;
 let result;
 try{result=JSON.parse(body)}catch{throw Error('P95_JSON_RESPONSE_INVALID')}
 return result;
}
async function preflight(e,transport=api){
 const c=config(e);
 const source=sourceKind(await transport(PREFIX,c.token));
 const bindings=parseSettings(await transport(PREFIX+'/settings',c.token));
 const cron=parseSchedules(await transport(PREFIX+'/schedules',c.token));
 const secrets=parseSecrets(await transport(PREFIX+'/secrets',c.token));
 return {phase:95,mode:'INDIVIDUAL_WORKER_ADMIN_A',source,bindings,cron,secrets,
  status:'READ_ONLY_PREFLIGHT_PASS_NO_MUTATION',
  safeToDeploy:false,ownerVerifiedFromCloudflare:false,
  workerName:WORKER,
  remainingChecks:['Worker identity and other-route/domain read-only inventory',
   'Owner+version pinned before any write','Native binding/cron and atomic tests',
   'Delete worker plus both disposable D1 and prove residual zero']};
}
function selfTest(){
 const env={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
  GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
  D1_STAGE_ACCOUNT_ID:ACCOUNT,
  P95_PREFLIGHT_ENABLED:'true',GITHUB_RUN_ID:'45084484658',
  D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN:'synthetic_fixture_token_not_live'};
 assert.equal(config(env).worker,WORKER);
 for(const e of [{GITHUB_REF:'refs/heads/feature'}, {GITHUB_EVENT_NAME:'pull_request'},
  {D1_STAGE_ACCOUNT_ID:'other'}, {P95_PREFLIGHT_ENABLED:'false'},
  {D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN:''},{GITHUB_RUN_ID:'../../etc'}])
  assert.throws(()=>config({...env,...e}));
 assert.equal(pathGuard('GET',PREFIX),PREFIX);
 assert.throws(()=>pathGuard('POST',PREFIX));
 assert.throws(()=>pathGuard('DELETE',PREFIX));
 assert.throws(()=>pathGuard('GET','/workers/scripts/zenryoku-smash-staging-api'));
 assert.equal(sourceKind("export default {async fetch(){return new Response('Hello World!')}}"),'blank-starter');
 assert.throws(()=>sourceKind('export default {async fetch(){return new Response("secret")}}'));
 assert.throws(()=>sourceKind('export default {async fetch(){return fetch("Hello World")}}'));
 assert.equal(parseSettings({success:true,result:{bindings:[]}}),'no-bindings');
 assert.throws(()=>parseSettings({success:true,result:{bindings:[{type:'d1',name:'SENSITIVE'}]}}));
 assert.throws(()=>parseSettings({success:true,result:{}}));
 assert.equal(parseSchedules({success:true,result:{schedules:[]}}),'no-cron');
 assert.throws(()=>parseSchedules({success:true,result:{schedules:[{cron:'* * * * *'}]}}));
 assert.equal(parseSecrets({success:true,result:[]}), 'no-secrets');
 assert.throws(()=>parseSecrets({success:true,result:[{name:'FAKE',type:'secret_text'}]}));
 assert.throws(()=>parseSecrets({success:true,result:undefined}));
 console.log('PHASE95_USER_PRECREATED_INDIVIDUAL_ADMIN_READ_ONLY_GUARD_PASS');
 console.log('PHASE95_UNKNOWN_SOURCE_BINDING_CRON_SECRET_REJECT_PASS');
 console.log('PHASE95_NO_REMOTE_MUTATION_AND_NO_EXISTING_WORKER_PATH_PASS');
}
if(require.main===module){
 const cmd=process.argv[2];
 if(cmd==='self-test')selfTest();
 else if(cmd==='preflight')preflight(process.env).then(x=>{
  // Explicit safe status names only. No raw Cloudflare API bodies/secrets.
  console.log('PHASE95_REAL_NEW_WORKER_READ_ONLY_PREFLIGHT_PASS');
  console.log('PHASE95_BUT_NO_NATIVE_CRON_DEPLOY_OR_CLEANUP_RUN');
  process.stdout.write(JSON.stringify({status:x.status,source:x.source,bindings:x.bindings,cron:x.cron,secrets:x.secrets,
   ownerVerifiedFromCloudflare:x.ownerVerifiedFromCloudflare,safeToDeploy:x.safeToDeploy})+'\n');
 }).catch(e=>{console.error('PHASE95_PREFLIGHT_NO_GO:'+String(e.message).slice(0,100));process.exitCode=1});
 else throw Error('P95_COMMAND_NOT_ALLOWED');
}
module.exports={config,sourceKind,parseSettings,parseSchedules,parseSecrets,pathGuard,preflight,selfTest,ACCOUNT,WORKER,PREFIX};
