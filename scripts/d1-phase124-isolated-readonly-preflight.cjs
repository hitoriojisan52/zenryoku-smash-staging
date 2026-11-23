#!/usr/bin/env node
'use strict';
// Phase124 NEW/INDEPENDENT user-approved fixture, preflight ONLY.
// No write request to Cloudflare. No reuse of Phase95-99 retired resources.
const assert = require('node:assert/strict');
const ACCOUNT = '5817f07a73dbb56011012074ce1b11c5';
const REPO = 'hitoriojisan52/zenryoku-smash-staging';
const WORKER = 'zenryoku-smash-p124-native-isolated-stage';
const ROUTE = '/workers/scripts/' + WORKER;
const ENDPOINTS = new Set([ROUTE,ROUTE+'/settings',ROUTE+'/schedules',ROUTE+'/secrets']);
function config(e) {
  assert.equal(e.GITHUB_REPOSITORY,REPO,'P124_WRONG_REPOSITORY');
  assert.equal(e.GITHUB_REF,'refs/heads/main','P124_MAIN_ONLY');
  assert.equal(e.GITHUB_EVENT_NAME,'workflow_dispatch','P124_MANUAL_DISPATCH_ONLY');
  assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT,'P124_WRONG_ACCOUNT');
  assert.equal(e.P124_PREFLIGHT_ENABLED,'true','P124_PREFLIGHT_OPT_IN_MISSING');
  assert.match(e.GITHUB_RUN_ID||'',/^[1-9][0-9]{7,19}$/,'P124_RUN_ID');
  assert.ok(typeof e.D1_PHASE124_SCOPED_WORKER_ADMIN_TOKEN==='string' &&
    e.D1_PHASE124_SCOPED_WORKER_ADMIN_TOKEN.length>20,
    'P124_NEW_SCOPED_WORKER_TOKEN_REQUIRED');
  return {worker:WORKER,token:e.D1_PHASE124_SCOPED_WORKER_ADMIN_TOKEN};
}
function guard(method,resource) {
  assert.equal(method,'GET','P124_PREFLIGHT_READ_ONLY');
  assert.ok(ENDPOINTS.has(resource),'P124_NOT_THE_NEW_FIXTURE_WORKER');
  assert.ok(!resource.includes('?'),'P124_UNEXPECTED_QUERY');
}
function sourceKind(source) {
  assert.ok(typeof source==='string'&&source.length>0&&source.length<19000,
    'P124_SOURCE_INVALID_OR_UNKNOWN');
  const starter = /Hello World/i.test(source) &&
    /(?:export\s+default|addEventListener\s*\(\s*['"]fetch)/.test(source) &&
    /(?:new\s+Response\s*\(|Response\.json\s*\()/.test(source);
  assert.ok(starter,'P124_UNKNOWN_PRECREATED_WORKER_SOURCE');
  assert.doesNotMatch(source,
    /(?:\bimport\b|\brequire\s*\(|\beval\s*\(|\b(?:await|return)\s+fetch\s*\(|\bWebSocket\b|\bD1Database\b|\bLINE_\b|\bGAS_\b|\bSECRET\b|\bAuthorization\b|\bP12[0-3]_\b)/i,
    'P124_NOT_BLANK_PRECREATED_WORKER');
  return 'fresh-hello-world-only';
}
function zeroSettings(value) {
  assert.equal(value?.success,true,'P124_SETTINGS_UNREADABLE');
  assert.ok(Array.isArray(value?.result?.bindings),'P124_BINDINGS_UNOBSERVABLE');
  assert.equal(value.result.bindings.length,0,'P124_PREEXISTING_BINDING');
  return 'zero-bindings';
}
function zeroSchedules(value) {
  assert.equal(value?.success,true,'P124_CRON_UNREADABLE');
  assert.ok(Array.isArray(value?.result?.schedules),'P124_CRON_LIST_UNOBSERVABLE');
  assert.equal(value.result.schedules.length,0,'P124_PREEXISTING_CRON');
  return 'zero-crons';
}
function zeroSecrets(value) {
  assert.equal(value?.success,true,'P124_SECRETS_UNREADABLE');
  assert.ok(Array.isArray(value?.result),'P124_SECRET_LIST_UNOBSERVABLE');
  assert.equal(value.result.length,0,'P124_PREEXISTING_SECRET');
  return 'zero-secrets';
}
async function request(resource,token) {
  guard('GET',resource);
  const result = await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+resource,{
    method:'GET',redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{Authorization:'Bearer '+token,Accept:'application/json'}
  });
  if(result.status!==200)throw Error('P124_WORKER_GET_HTTP_'+result.status);
  if(resource===ROUTE)return await result.text();
  const json=await result.json().catch(()=>null);
  assert.ok(json,'P124_CLOUDFLARE_JSON_INVALID');
  return json;
}
async function preflight(e,transport=request) {
  const c=config(e);
  const source=sourceKind(await transport(ROUTE,c.token));
  const bindings=zeroSettings(await transport(ROUTE+'/settings',c.token));
  const crons=zeroSchedules(await transport(ROUTE+'/schedules',c.token));
  const secrets=zeroSecrets(await transport(ROUTE+'/secrets',c.token));
  // Routes and custom domains are NOT attested by these four GET endpoints.
  // Absence requires a separate UI check, even if all four GET calls succeed.
  return {status:'P124_READ_ONLY_PREFLIGHT_PASS',worker:WORKER,
    source,bindings,crons,secrets,workerRoutesVerified:false,
    noMutationsExecuted:true,nativeD1Verified:false,
    safeToDeploy:false,requiresIndependentRoutesCheck:true};
}
function selfTest() {
  const e={GITHUB_REPOSITORY:REPO,GITHUB_REF:'refs/heads/main',
    GITHUB_EVENT_NAME:'workflow_dispatch',D1_STAGE_ACCOUNT_ID:ACCOUNT,
    P124_PREFLIGHT_ENABLED:'true',GITHUB_RUN_ID:'45180000001',
    D1_PHASE124_SCOPED_WORKER_ADMIN_TOKEN:'SYN_P124_ONLY_FAKE_SCOPE_TOKEN'};
  assert.equal(config(e).worker,WORKER);
  for(const diff of [
    {GITHUB_REF:'refs/heads/old'}, {GITHUB_EVENT_NAME:'push'},
    {GITHUB_REPOSITORY:'other/repo'}, {D1_STAGE_ACCOUNT_ID:'wrong'},
    {P124_PREFLIGHT_ENABLED:'false'},
    {D1_PHASE124_SCOPED_WORKER_ADMIN_TOKEN:''},{GITHUB_RUN_ID:'../evil'}
  ])assert.throws(()=>config({...e,...diff}));
  guard('GET',ROUTE);
  for(const [verb,url] of [
    ['POST',ROUTE],['DELETE',ROUTE],['GET','/workers/scripts/zenryoku-smash-staging-api'],
    ['GET','/workers/scripts/zenryoku-smash-p94-native-cron-fixture-stage'],
    ['GET',ROUTE+'/routes'],['GET',ROUTE+'?test=1']
  ])assert.throws(()=>guard(verb,url));
  assert.equal(sourceKind('export default { async fetch(){ return new Response("Hello World!") } }'),
    'fresh-hello-world-only');
  for(const code of [
    'export default {async fetch(){ return new Response("secret") }}',
    'export default {async fetch(){ return fetch("Hello World") }}',
    'import {x} from "y"; export default {async fetch(){return new Response("Hello World")}}'
  ])assert.throws(()=>sourceKind(code));
  assert.equal(zeroSettings({success:true,result:{bindings:[]}}),'zero-bindings');
  assert.equal(zeroSchedules({success:true,result:{schedules:[]}}),'zero-crons');
  assert.equal(zeroSecrets({success:true,result:[]}), 'zero-secrets');
  assert.throws(()=>zeroSettings({success:true,result:{bindings:[{name:'DB'}]}}));
  assert.throws(()=>zeroSchedules({success:true,result:{schedules:[{cron:'* * * * *'}]}}));
  assert.throws(()=>zeroSecrets({success:true,result:[{name:'secret'}]}));
  const fake=async resource=>{
    if(resource===ROUTE)return 'export default {async fetch(){return new Response("Hello World")}}';
    if(resource===ROUTE+'/settings')return {success:true,result:{bindings:[]}};
    if(resource===ROUTE+'/schedules')return {success:true,result:{schedules:[]}};
    return {success:true,result:[]};
  };
  return preflight(e,fake).then(x=>{
    assert.equal(x.noMutationsExecuted,true);
    assert.equal(x.safeToDeploy,false);
    assert.equal(x.workerRoutesVerified,false);
    console.log('SYN_P124_EXACT_NEW_WORKER_GET_ONLY_PREFLIGHT_PASS');
    console.log('SYN_P124_UNKNOWN_BINDINGS_SECRETS_CRON_SOURCE_DENIED_PASS');
    console.log('SYN_P124_ROUTE_PROOF_MISSING_ALWAYS_NO_DEPLOY_PASS');
  });
}
if(require.main===module){
  if(process.argv[2]==='self-test')selfTest().catch(e=>{
    console.error('SYN_P124_SELFTEST_NO_GO:'+String(e.message).slice(0,100));process.exitCode=1;
  });
  else if(process.argv[2]==='preflight')preflight(process.env).then(x=>{
    // Output is deliberately a finite collection of labels, no API content.
    console.log(JSON.stringify(x));
  }).catch(e=>{console.error('P124_READ_ONLY_NO_GO:'+String(e.message).slice(0,120));process.exitCode=1});
  else throw Error('P124_UNSUPPORTED_COMMAND');
}
module.exports={ACCOUNT,REPO,WORKER,ROUTE,config,guard,sourceKind,
  zeroSettings,zeroSchedules,zeroSecrets,preflight,selfTest};
