'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
(async()=>{
 const {handleSyntheticNativeRequest:handle,SYNTHETIC_SUBJECT:subject}=
  await import('../d1-staging/app-native-integration/worker.mjs');
 assert.match(subject,/^U[a-f0-9]{32}$/);
 const secret='x'.repeat(43),now=new Date('2026-11-24T00:00:00.000Z');
 const marker='ZS-APPNATIVE-SYNTHETIC-ONLY-20261124';
 let dbReads=0,dbWrites=0,ready=true,hasMarker=true;
 const db={
  prepare(sql){
   return {
    bind(){
     return {async first(){
      dbReads++;
      if(sql.includes('zs_app_native_integration_guard'))
       return hasMarker?{marker}:null;
      if(sql.includes('FROM members'))return {member_id:'M-SYN'};
      return null;
     },async all(){dbReads++;return {success:true,results:[]};}};
    },
    async first(){
     dbReads++;
     if(sql.includes('SELECT state FROM app_setup_state'))
      return ready?{state:'ready'}:{state:'admin_ready'};
     return null;
    }
   };
  },
  async batch(){dbWrites++;throw Error('not expected to mutate');}
 };
 const env={APP_NATIVE_DB:db,ZS_APP_NATIVE_SYNTHETIC_ONLY:'true',
  ZS_APP_NATIVE_PROBE_TOKEN:secret,
  ZS_APP_NATIVE_AUDIT_HMAC_KEY:'a'.repeat(64)};
 const req=(route,method='GET',body,token=secret,origin)=>{
  const headers={};
  if(token)headers.authorization='Bearer '+token;
  if(body!==undefined)headers['content-type']='application/json';
  if(origin)headers.origin=origin;
  return new Request(
   'https://zenryoku-smash-app-native-integration-stage.example.workers.dev/__zs-native/'+route,{
    method,headers,...(body===undefined?{}:{body:JSON.stringify(body)})
   });
 };
 const run=async(r,e=env)=>{const x=await handle(r,e,{now});return [x.status,await x.json()];};
 assert.deepEqual((await run(req('health')))[1],{
  ok:true,service:'synthetic-only',realLine:false,
  dataSource:'isolated-app-native-d1',deployed:true});
 assert.equal((await run(req('list','GET',undefined,'')))[0],401);
 assert.equal((await run(req('setup','POST',{},'wrong')))[0],401);
 assert.equal(dbReads,0,'secret gate must precede DB calls');
 assert.equal(dbWrites,0);
 assert.equal((await run(req('setup','POST',{})))[1].already,true);
 assert.equal((await run(req('list')))[0],200);
 assert.equal((await run(req('add','POST',{practiceId:'PR-REAL-AAAA',place:'架空体育館'})))[0],400);
 assert.equal((await run(req('confirm','POST',{practiceId:'PR-REAL-AAAA'})))[0],400);
 assert.equal((await run(req('setup','POST',{lineUserId:'admin'})))[0],400);
 assert.equal((await run(req('setup','POST',{},secret,'https://foreign.example')))[0],403);
 hasMarker=false;
 assert.equal((await run(req('list')))[0],503);
 hasMarker=true;ready=false;
 assert.equal((await run(req('setup','POST',{})))[1].error,'result_unknown');
 assert.equal(dbWrites,0,'a partial setup never auto-retries');
 assert.equal((await run(req('missing')))[0],404);
 assert.equal((await run(new Request('https://evil.example/__zs-native/list',{
   headers:{authorization:'Bearer '+secret}})))[0],404);
 assert.equal((await run(req('list','PUT')))[0],405);
 const old=fs.readFileSync(path.join(__dirname,'../cloudflare-worker/worker.js'),'utf8');
 assert.doesNotMatch(old,/app-native-integration|ZS_APP_NATIVE_PROBE_TOKEN/);
 const runner=fs.readFileSync(path.join(
  __dirname,'../scripts/d1-app-native-integration-runner.cjs'),'utf8');
 assert.match(runner,/GITHUB_EVENT_NAME==='workflow_dispatch'/);
 assert.match(runner,/DATABASE_NOT_FRESH/);
 assert.match(runner,/DATABASE_NAME_UUID_MISMATCH/);
 for(const code of [
   'CRON_READ_UNAVAILABLE','SECRETS_READ_UNAVAILABLE',
   'CRON_NOT_PROVEN_EMPTY','SECRETS_NOT_PROVEN_EMPTY',
   'CUSTOM_DOMAINS_NOT_PROVEN_EMPTY','ROUTES_NOT_PROVEN_EMPTY',
   'ROUTES_NOT_VERIFIABLE','WORKER_IDENTITY_NOT_PROVEN'
 ])assert.ok(runner.includes(code),'fail-closed check: '+code);
 assert.match(runner,/ZS_APP_NATIVE_MANUAL_DOMAIN_ROUTE_VERIFIED/);
 assert.match(runner,/if\(!domainProof&&!manualVerified\)stop/);
 assert.match(runner,/if\(!routeProof&&!manualVerified\)stop/);
 const surface=runner.indexOf('await assertFreshWorkerSurface(account,workerToken');
 const sqlWrite=runner.indexOf('for(const file of files)wrangler(');
 assert.ok(surface>0&&sqlWrite>surface,
  'verified proof MUST run before the first SQL write');

 const {assertFreshWorkerSurface:checkSurface}=require(
  '../scripts/d1-app-native-integration-runner.cjs');
 const workerName='zenryoku-smash-app-native-integration-stage';
 const knownGood=async(account,token,endpoint)=>{
  if(endpoint.endsWith('/schedules'))return {schedules:[]};
  if(endpoint.endsWith('/secrets'))return [];
  if(endpoint.startsWith('/workers/domains'))return [];
  if(endpoint==='/workers/scripts')return [{id:workerName,routes:[]}];
  throw Error('unexpected synthetic request');
 };
 await checkSurface('fake','fake',{fetcher:knownGood});
 const denied=async(account,token,endpoint)=>{
  if(endpoint.endsWith('/schedules'))return {schedules:[]};
  if(endpoint.endsWith('/secrets'))return [];
  throw Error('synthetic worker-scoped permission denied');
 };
 await assert.rejects(checkSurface('fake','fake',{fetcher:denied}),
  /ZS_INTEGRATION_NO_GO_CUSTOM_DOMAINS_READ_UNAVAILABLE/);
 await checkSurface('fake','fake',{fetcher:denied,manualVerified:true});
 const beta=async(account,token,endpoint)=>{
  if(endpoint==='/workers/workers')
   return [{name:workerName,references:{domains:[]}}];
  return denied(account,token,endpoint);
 };
 await assert.rejects(checkSurface('fake','fake',{fetcher:beta}),
  /ZS_INTEGRATION_NO_GO_ROUTES_READ_UNAVAILABLE/);
 await checkSurface('fake','fake',{fetcher:beta,manualVerified:true});
 const nonEmptyDomains=async(account,token,endpoint)=>{
  if(endpoint.startsWith('/workers/domains'))return [{hostname:'synthetic.example'}];
  return knownGood(account,token,endpoint);
 };
 await assert.rejects(checkSurface('fake','fake',{
  fetcher:nonEmptyDomains,manualVerified:true}),
  /ZS_INTEGRATION_NO_GO_CUSTOM_DOMAINS_NOT_PROVEN_EMPTY/);
 const nonEmptyRoutes=async(account,token,endpoint)=>{
  if(endpoint==='/workers/scripts')
   return [{id:workerName,routes:[{pattern:'example.com/*'}]}];
  return knownGood(account,token,endpoint);
 };
 await assert.rejects(checkSurface('fake','fake',{
  fetcher:nonEmptyRoutes,manualVerified:true}),
  /ZS_INTEGRATION_NO_GO_ROUTES_NOT_PROVEN_EMPTY/);
 const nonEmptyBeta=async(account,token,endpoint)=>{
  if(endpoint==='/workers/workers')return [{
   name:workerName,references:{domains:[{hostname:'synthetic.example'}]}}];
  return denied(account,token,endpoint);
 };
 await assert.rejects(checkSurface('fake','fake',{
  fetcher:nonEmptyBeta,manualVerified:true}),
  /ZS_INTEGRATION_NO_GO_CUSTOM_DOMAINS_NOT_PROVEN_EMPTY/);
 const missingCron=async(account,token,endpoint)=>{
  if(endpoint.endsWith('/schedules'))throw Error('synthetic denied');
  return knownGood(account,token,endpoint);
 };
 await assert.rejects(checkSurface('fake','fake',{
  fetcher:missingCron,manualVerified:true}),
  /ZS_INTEGRATION_NO_GO_CRON_READ_UNAVAILABLE/);
 const hasSecret=async(account,token,endpoint)=>{
  if(endpoint.endsWith('/secrets'))return [{name:'synthetic-sentinel'}];
  return knownGood(account,token,endpoint);
 };
 await assert.rejects(checkSurface('fake','fake',{
  fetcher:hasSecret,manualVerified:true}),
  /ZS_INTEGRATION_NO_GO_SECRETS_NOT_PROVEN_EMPTY/);
 const diag=require('../scripts/d1-app-native-integration-runner.cjs');
 for(const [key,sql] of Object.entries({
  DIAG_TABLE_SQL:diag.DIAG_TABLE_SQL,
  DIAG_GUARD_SQL:diag.DIAG_GUARD_SQL,
  DIAG_BUSINESS_SQL:diag.DIAG_BUSINESS_SQL,
  DIAG_AUDIT_TRIGGER_SQL:diag.DIAG_AUDIT_TRIGGER_SQL
 })){
  assert.match(sql,/^SELECT /,'forensic SQL must be SELECT only: '+key);
  assert.ok(!sql.includes(';'),'no stacked statements: '+key);
 }
 assert.match(runner,/if\(mode==='diagnose'\)\{await diagnose\(account,id,workerToken,d1Token\);return;\}/);
 const mainRoutine=runner.slice(runner.indexOf('async function main(){'));
 assert.ok(mainRoutine.indexOf("if(mode==='diagnose')") <
  mainRoutine.indexOf("await assertFreshWorkerSurface(account,workerToken,"),
  'postfailure diagnose MUST avoid initial-only empty schema gates');
 const diagStart=runner.indexOf('async function diagnose(');
 const diagEnd=runner.indexOf('\nasync function resumeWorkerOnly(',diagStart);
 const diagPart=runner.slice(diagStart,diagEnd);
 assert.match(diagPart,/dryRunNativeBundle/);
 assert.match(diagPart,/NO_REMOTE_WRITES/);
 assert.doesNotMatch(diagPart,/secret','put'|wrangler\(account,workerToken,\['deploy'/);
 assert.match(diagPart,/if\(records!==0\|\|!complete\)/);
 const forensics=require('../scripts/d1-app-native-integration-runner.cjs');
 const id='11111111-2222-3333-4444-555555555555';
 assert.equal(forensics.classifyWorkerBindings({bindings:[]},id),'ZERO');
 assert.equal(forensics.classifyWorkerBindings({bindings:[
  {type:'d1',name:'APP_NATIVE_DB',database_id:id}]},id),'EXPECTED_D1_ONLY');
 assert.equal(forensics.classifyWorkerBindings({bindings:[
  {type:'d1',name:'APP_NATIVE_DB',database_id:'other'}]},id),'UNEXPECTED');
 assert.equal(forensics.classifyWorkerBindings({bindings:[
  {type:'service',name:'UNKNOWN'}]},id),'UNEXPECTED');
 assert.equal(forensics.classifyWorkerBindings({bindings:null},id),'UNKNOWN');
 assert.deepEqual(forensics.classifyWranglerOutput(
  '', 'A request to the Cloudflare API failed. [code: 10013]'),
  {category:'CLOUDFLARE_API_UNKNOWN',cloudCode:'10013'});
 assert.deepEqual(forensics.classifyWranglerOutput(
  'Unable to fetch bindings, routes, or services metadata from the dashboard',
  ''),
  {category:'DASHBOARD_METADATA_SCOPE',cloudCode:'NONE'});
 assert.deepEqual(forensics.classifyWranglerOutput(
  'A request to the Cloudflare API failed [code: 10000]', ''),
  {category:'TOKEN_SCOPE',cloudCode:'10000'});
 assert.deepEqual(forensics.classifyWranglerOutput(
  'irrelevant stdout with token-like-redacted-content', ''),
  {category:'UNCLASSIFIED',cloudCode:'NONE'});
 assert.ok(runner.includes("public_health='+healthState"),
   'postfail diagnose must distinguish native Worker code from Hello World');
 assert.match(runner,/publicRouteWitness\(account,workerToken\)/);
 assert.match(runner,/ZS_NATIVE_WRANGLER_DIAG/);
 assert.match(runner,/WRANGLER_VERSION='wrangler@4\.166\.0'/);
 assert.ok(runner.includes("if(mode==='resume'){await resumeWorkerOnly(account,id,workerToken,d1Token);return;}"));
 const resumeStart=runner.indexOf('async function resumeWorkerOnly(');
 const resumeEnd=runner.indexOf('\nconst jsonPost=',resumeStart);
 assert.ok(resumeStart>0&&resumeEnd>resumeStart,'isolated resume function must exist');
 const resume=runner.slice(resumeStart,resumeEnd);
 for(const essential of [
  "ZS_APP_NATIVE_DEPLOY_ENABLED!=='true'",
  "ZS_APP_NATIVE_ROUTES_EMPTY!=='true'",
  "ZS_APP_NATIVE_MANUAL_DOMAIN_ROUTE_VERIFIED!=='true'",
  "DATABASE_NAME_UUID_MISMATCH","RESUME_WORKER_NOT_EMPTY",
  "assertFreshWorkerSurface","DIAG_TABLE_SQL","DIAG_GUARD_SQL",
  "DIAG_BUSINESS_SQL","DIAG_AUDIT_TRIGGER_SQL",
  "tables!==6||guard!==1||rows!==0||triggers!==3",
  "dryRunNativeBundle","wrangler(account,workerToken,['deploy'",
  "'ZS_APP_NATIVE_PROBE_TOKEN'","'ZS_APP_NATIVE_AUDIT_HMAC_KEY'",
  "RESUME_DB_BINDING_NOT_VERIFIABLE","RESUME_SECRETS_NOT_VERIFIABLE"
 ])assert.ok(resume.includes(essential),'required continuation guard: '+essential);
 assert.doesNotMatch(resume,/d1','execute|--file|CREATE TABLE|DROP TABLE|INSERT INTO|DELETE FROM|UPDATE\s/);
 assert.ok(runner.indexOf("if(mode==='resume')")<
   runner.indexOf('const db=await cf(account,d1Token,'+
     "'/d1/database/'+id);",runner.indexOf("if(mode==='resume')")),
   'resume must not enter legacy empty-db path');
 assert.doesNotMatch(runner,/wrangler.*d1 delete|time-travel restore|wrangler.*routes/i);
 const wf=fs.readFileSync(path.join(
  __dirname,'../.github/workflows/d1-app-native-integration.yml'),'utf8');
 assert.match(wf,/if: github.event_name == 'workflow_dispatch'/);
 assert.doesNotMatch(wf,/^\s*push:/m);
 assert.ok(!wf.includes('D1_STAGE_API_TOKEN'));

 // Direct upload contract: one scoped PUT with all four bindings; no retry.
 const direct=require('../scripts/d1-app-native-integration-runner.cjs');
 const account='a'.repeat(32),probeKey='z'.repeat(43),workerKey='fake-worker-token';
 const metadata=direct.directUploadMetadata(id,probeKey);
 assert.equal(metadata.main_module,'worker.mjs');
 assert.deepEqual(metadata.bindings.map(x=>[x.name,x.type]),[
  ['APP_NATIVE_DB','d1'],['ZS_APP_NATIVE_SYNTHETIC_ONLY','plain_text'],
  ['ZS_APP_NATIVE_PROBE_TOKEN','secret_text'],['ZS_APP_NATIVE_AUDIT_HMAC_KEY','secret_text']]);
 assert.equal(metadata.bindings[0].id,id);
 assert.equal(metadata.bindings[1].text,'true');
 assert.equal(metadata.bindings[2].text,probeKey);
 assert.match(metadata.bindings[3].text,/^[a-f0-9]{64}$/);
 assert.throws(()=>direct.directUploadMetadata('bad',probeKey),/DIRECT_UPLOAD_CONFIG/);
 let uploads=0;
 await direct.uploadDedicatedBundle(account,id,workerKey,probeKey,'export default {}',{
  fetcher:async(url,opts)=>{
   uploads++;
   assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+account+
    '/workers/scripts/'+workerName);
   assert.equal(opts.method,'PUT');
   assert.equal(opts.redirect,'manual');
   assert.equal(opts.headers.authorization,'Bearer '+workerKey);
   assert.deepEqual(JSON.parse(await opts.body.get('metadata').text()),metadata);
   assert.equal(opts.body.get('worker.mjs').type,'application/javascript+module');
   assert.equal(await opts.body.get('worker.mjs').text(),'export default {}');
   return new Response(JSON.stringify({success:true,result:{id:workerName}}),{status:200});
  }});
 assert.equal(uploads,1);
 let unknown=0;
 await assert.rejects(direct.uploadDedicatedBundle(account,id,workerKey,probeKey,'export default {}',{
  fetcher:async()=>{unknown++;throw Error('synthetic timeout');}}),/DIRECT_UPLOAD_RESULT_UNKNOWN/);
 assert.equal(unknown,1,'unknown remote upload is never retried');
 const recovered=metadata.bindings.map(x=>x.type==='secret_text'?{name:x.name,type:x.type}:x);
 direct.assertRecoveredBindings({bindings:recovered},id);
 assert.throws(()=>direct.assertRecoveredBindings({bindings:recovered.slice(0,3)},id),/RECOVERY_BINDINGS_NOT_VERIFIABLE/);
 assert.throws(()=>direct.assertRecoveredBindings({bindings:[{...recovered[0],id:'wrong'},...recovered.slice(1)]},id),/RECOVERY_BINDINGS_NOT_VERIFIABLE/);
 direct.assertRecoveredSecrets(recovered.filter(x=>x.type==='secret_text'));
 assert.throws(()=>direct.assertRecoveredSecrets([{name:'other'}]),/RECOVERY_SECRETS_NOT_VERIFIABLE/);
 const recovery=runner.slice(runner.indexOf('async function recoverWorkerDirect('),runner.indexOf('async function main(){'));
 assert.match(recovery,/await uploadDedicatedBundle/);
 assert.match(recovery,/RECOVERY_WORKER_NOT_EMPTY/);
 assert.match(recovery,/setupRows!==0/);
 assert.match(recovery,/assertFreshWorkerSurface/);
 assert.match(recovery,/assertRecoveredBindings/);
 assert.match(recovery,/NO DB WRITES/);
 assert.doesNotMatch(recovery,/d1','execute|--file|CREATE TABLE|DROP TABLE|INSERT INTO|DELETE FROM|UPDATE\s/);
 assert.match(runner,/GITHUB_RUN_ATTEMPT!=='1'/);
 assert.match(runner,/RETIRED_INITIAL_OR_WRANGLER_PATH/);
 assert.match(runner,/PROBE_D1_NOT_PRISTINE_NO_REPLAY/);
 assert.match(wf,/options: \[diagnose\]/);


 const publicOrigin='https://'+workerName+'.example.workers.dev';
 const expectedHealth={ok:true,service:'synthetic-only',realLine:false,dataSource:'isolated-app-native-d1',deployed:true};
 const okHealth=async(url,opts)=>{
  assert.equal(url,publicOrigin+'/__zs-native/health');
  assert.equal(opts.method,'GET');assert.equal(opts.redirect,'manual');
  return new Response(JSON.stringify(expectedHealth),{status:200,headers:{'content-type':'application/json'}});
 };
 assert.deepEqual(await direct.inspectNativePublicHealth(publicOrigin,okHealth),{state:'NATIVE_HEALTH_ONLY',http:200});
 assert.deepEqual(await direct.inspectNativePublicHealth(publicOrigin,async()=>new Response('not found',{status:404})),{state:'NOT_NATIVE_HEALTH',http:404});
 assert.deepEqual(await direct.inspectNativePublicHealth(publicOrigin,async()=>new Response('Hello World',{status:200})),{state:'NOT_NATIVE_HEALTH',http:200});
 assert.deepEqual(await direct.inspectNativePublicHealth('https://evil.example',()=>{throw Error('must not fetch');}),{state:'INVALID_ORIGIN',http:'NONE'});
 assert.equal(await direct.readWorkerPublicRoute(account,workerKey,async(a,t,p)=>{
  assert.equal(p,'/workers/scripts/'+workerName+'/subdomain');return {enabled:true};
 }),'ENABLED');
 assert.equal(await direct.readWorkerPublicRoute(account,workerKey,async()=>({enabled:false})),'DISABLED');
 assert.equal(await direct.readWorkerPublicRoute(account,workerKey,async()=>{throw Error('denied');}),'UNAVAILABLE');
 assert.equal(direct.classifyUploadedBindings({bindings:recovered},id),'EXPECTED_FOUR');
 assert.equal(direct.classifyUploadedBindings({bindings:[]},id),'ZERO');
 assert.match(runner,/PROBE_WORKERS_DEV_DISABLED/);
 assert.match(runner,/PROBE_WORKERS_DEV_NOT_VERIFIABLE/);
 assert.match(runner,/\['deploy','resume','preflight','recover','probe'\]/);

 console.log('App-native integration synthetic-only HTTP, auth, marker and manual gate PASS (offline)');
})().catch(e=>{console.error(e);process.exitCode=1;});
