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
   'CRON_NOT_PROVEN_EMPTY','SECRETS_NOT_PROVEN_EMPTY',
   'CUSTOM_DOMAINS_NOT_PROVEN_EMPTY','ROUTES_NOT_PROVEN_EMPTY',
   'ROUTES_NOT_VERIFIABLE'
 ])assert.ok(runner.includes(code),'fail-closed check: '+code);
 assert.ok(runner.includes("stop(stage+'_READ_UNAVAILABLE')"),
  'all Cloudflare GET failures must halt before mutating');
 for(const label of ["'CRON'","'SECRETS'","'CUSTOM_DOMAINS'","'ROUTES'"])
  assert.ok(runner.includes(label),'GET failure stage: '+label);
 const surface=runner.indexOf('await assertFreshWorkerSurface(account,workerToken)');
 const sqlWrite=runner.indexOf('for(const file of files)wrangler(');
 assert.ok(surface>0&&sqlWrite>surface,
  'read-only 4-point guard MUST run before the first SQL write');
 assert.doesNotMatch(runner,/wrangler.*d1 delete|time-travel restore|wrangler.*routes/i);
 const wf=fs.readFileSync(path.join(
  __dirname,'../.github/workflows/d1-app-native-integration.yml'),'utf8');
 assert.match(wf,/if: github.event_name == 'workflow_dispatch'/);
 assert.doesNotMatch(wf,/^\s*push:/m);
 assert.ok(!wf.includes('D1_STAGE_API_TOKEN'));
 console.log('App-native integration synthetic-only HTTP, auth, marker and manual gate PASS (offline)');
})().catch(e=>{console.error(e);process.exitCode=1;});
