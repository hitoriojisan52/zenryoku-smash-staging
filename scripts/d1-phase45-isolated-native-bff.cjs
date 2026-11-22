#!/usr/bin/env node
'use strict';
// Phase45 native Worker experiment. NEVER uses original D1 for writes.
// D1 names are run-ID disposable. Worker is a single pre-created, isolated, inert fixture.
// Per-Worker Editor may deploy but cannot create/delete Worker scripts.
// Run only from protected staging main with dedicated per-environment credentials.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),https=require('node:https');
const {execFileSync}=require('node:child_process');
const {randomBytes,createHash}=require('node:crypto');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=require('./d1-phase14-readonly-postcheck.cjs');
const ROOT=path.resolve(__dirname,'..'),ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const ORIGINAL='zenryoku-smash-staging-d1',OLD_FIXTURE='zenryoku-smash-d1-atomic-fixture-stage';
const MARKER='ZS_PHASE45_RUN_ID_NATIVE_FIXTURE_20261122';
const DISABLED_MARKER='ZS_PHASE45_PRECREATED_DISABLED_20261122';
const WORKER='zenryoku-smash-p45-native-fixture-stage';
const DISABLED_SOURCE='d1-staging/phase45/precreated-disabled-worker.mjs';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const H=v=>createHash('sha256').update(v).digest('hex');
const rand=()=>randomBytes(32).toString('base64url');
let calls=0;
function guard(e){
  assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
  assert.equal(e.GITHUB_REF,'refs/heads/main');
  assert.equal(e.GITHUB_EVENT_NAME,'push');
  assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT);
  assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
  assert.match(e.D1_STAGE_DATABASE_ID||'',UUID);
  assert.ok((e.D1_STAGE_API_TOKEN||'').length>20);
  assert.ok((e.D1_PHASE45_SCOPED_WORKER_TOKEN||'').length>20);
  assert.match(e.GITHUB_RUN_ID||'',/^[0-9]{8,15}$/);
  const n=e.GITHUB_RUN_ID;
  const cfg={db:'zenryoku-smash-p45-'+n+'-native',
    restore:'zenryoku-smash-p45-'+n+'-restore',
    worker:WORKER,
    base:e.D1_STAGE_DATABASE_ID.toLowerCase()};
  for(const name of [cfg.db,cfg.restore]){
    assert.match(name,/^zenryoku-smash-p45-[0-9]{8,15}-(native|restore)$/);
    assert.ok(name.length<63&&!name.includes('staging-api'));
  }
  assert.equal(cfg.worker,WORKER);
  assert.ok(![ORIGINAL,OLD_FIXTURE,'zenryoku-smash-staging-api'].includes(cfg.worker));
  return cfg;
}
function selfTest(){
  assert.throws(()=>guard({}));
  const x=guard({GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
    GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
    D1_STAGE_ACCOUNT_ID:ACCOUNT,CLOUDFLARE_ACCOUNT_ID:ACCOUNT,
    D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',
    D1_STAGE_API_TOKEN:'synthetic_staging_only_token',
    D1_PHASE45_SCOPED_WORKER_TOKEN:'synthetic_worker_only_token',
    GITHUB_RUN_ID:'44976822134'});
  assert.equal(x.worker,WORKER);
  assert.equal(x.db,'zenryoku-smash-p45-44976822134-native');
  assert.throws(()=>guard({...{GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',D1_STAGE_ACCOUNT_ID:ACCOUNT,CLOUDFLARE_ACCOUNT_ID:ACCOUNT,D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',D1_STAGE_API_TOKEN:'synthetic_staging_only_token',D1_PHASE45_SCOPED_WORKER_TOKEN:'synthetic_worker_only_token',GITHUB_RUN_ID:'44976822134'},GITHUB_REF:'refs/heads/not-main'}));
  const sql=fs.readFileSync(path.join(ROOT,'d1-staging/phase45/auth-state-fixture-candidate.sql'),'utf8');
  assert.equal((sql.match(/^CREATE TABLE /gm)||[]).length,4);
  assert.doesNotMatch(sql,/^\s*(?:INSERT|DROP|UPDATE|DELETE|ALTER|ATTACH)\b/im);
  const worker=fs.readFileSync(path.join(ROOT,'d1-staging/phase45/isolated-native-fictional-bff-worker.mjs'),'utf8');
  assert.ok(worker.includes(MARKER)&&worker.includes('db.batch(')&&worker.includes('P45_FRESH_DB'));
  assert.doesNotMatch(worker,/fetch\(['"]https:\/\/api\.line\.me|GAS_WEB_APP_URL|ledger_rows|LINE_LOGIN_CHANNEL_ID/);
  assert.match(worker,/fictional-code-ONLY-123456/);
  const disabled=fs.readFileSync(path.join(ROOT,DISABLED_SOURCE),'utf8');
  assert.match(disabled,/fixture_disabled/);
  assert.match(disabled,/ZS_PHASE45_PRECREATED_DISABLED_20261122/);
  assert.doesNotMatch(disabled,/P45_FRESH_DB|D1_PHASE41|GAS_WEB_APP_URL|LINE_LOGIN_CHANNEL_ID/);
  assert.equal(preflightWorker(disabled),'disabled');
  assert.equal(preflightWorker("export default {async fetch(){return new Response('Hello World!')}}"),'starter');
  assert.throws(()=>preflightWorker(worker));
  assert.throws(()=>preflightWorker("export default {async fetch(){return new Response('unknown')}}"));
  assert.deepEqual(readSecretNames('[]'),[]);
  assert.deepEqual(readSecretNames('[{"name":"P45_PROBE_KEY","type":"secret_text"}]'),['P45_PROBE_KEY']);
  console.log('PHASE45_NATIVE_OFFLINE_GUARD_PASS: fixed pre-created Worker, per-worker scope, two run-ID D1, safe disabled cleanup');
}
function cfgFile(dir,obj,name){const file=path.join(dir,name+'.json');fs.writeFileSync(file,JSON.stringify(obj),{mode:0o600});return file}
function wrangler(args,token,timeout=190000){
  try{return execFileSync('npx',['--yes','wrangler@4',...args],{
    cwd:ROOT,encoding:'utf8',timeout,stdio:['ignore','pipe','pipe'],
    env:{...process.env,CLOUDFLARE_API_TOKEN:token}})}
  catch{throw Error('WRANGLER_'+args[0].toUpperCase()+'_FAILED')}
}
async function api(method,endpoint,token,body,allow=[200,201,204]){
  assert.ok(++calls<210,'CF_REQUEST_LIMIT');
  assert.ok(/^\/d1\/database(?:\?per_page=100&page=1|\/[0-9a-f-]{36}(?:\/query)?)?$/.test(endpoint)||
    endpoint==='/workers/scripts/'+WORKER,'CF_ENDPOINT_NOT_ALLOWED');
  const workerEndpoint=endpoint.startsWith('/workers/');
  if(workerEndpoint)assert.equal(method,'GET','WORKER_DELETE_FORBIDDEN_PER_WORKER_EDITOR');
  const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+endpoint,{
    method,redirect:'error',signal:AbortSignal.timeout(30000),
    headers:{Authorization:'Bearer '+token,Accept:'application/json',
      ...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  if(workerEndpoint && method==='GET') console.log('P45_WORKER_READ_HTTP_STATUS: '+r.status);
  if(!allow.includes(r.status))throw Error('CF_HTTP_'+r.status);
  if(workerEndpoint)return {status:r.status,body:r.status===200?await r.text():''};
  if(method==='DELETE'&&r.status===204)return {success:true};
  const x=await r.json().catch(()=>null);
  assert.equal(x?.success,true,'CF_RESPONSE_FAILURE');
  return x;
}
const listing=async token=>{
  const x=await api('GET','/d1/database?per_page=100&page=1',token);
  assert.ok(Array.isArray(x.result)&&!(x.result_info?.total_pages>1));
  return x.result;
};
function identity(dbs,base,extras={}){
  assert.equal(dbs.length,2+Object.keys(extras).length,'UNEXPECTED_DB_IN_ACCOUNT');
  const original=dbs.filter(x=>!Object.keys(extras).includes(x.name));
  const fixture=checkIdentity(original,base);
  for(const [name,id] of Object.entries(extras)){
    const matching=dbs.filter(x=>x.name===name);
    assert.equal(matching.length,1,'MISSING_RUN_ID_DATABASE');
    assert.equal(matching[0].uuid.toLowerCase(),id);
    assert.notEqual(id,base);assert.notEqual(id,fixture);
  }
  return fixture;
}
async function read(token,id,sql,params=[]){
  assert.match(id,UUID);
  assert.ok(/^SELECT /i.test(sql)&&!sql.includes(';'),'READ_ONLY_SQL');
  const x=await api('POST','/d1/database/'+id+'/query',token,{sql,params});
  assert.equal(x.result.length,1);assert.equal(x.result[0].success,true);
  return x.result[0].results;
}
async function oldInvariant(token,base,extras={}){
  const fixture=identity(await listing(token),base,extras);
  const source=(await read(token,base,sourceSQL()))[0];
  const f=(await read(token,fixture,fixtureSQL()))[0];
  compare(source,f);
  return {source,f};
}
async function detail(token,id,name){
  assert.match(id,UUID);
  const x=await api('GET','/d1/database/'+id,token);
  assert.equal(x.result?.name,name,'OWNERSHIP_MISMATCH');
}
async function createDB(token,name){
  const x=await api('POST','/d1/database',token,{name});
  assert.equal(x.result?.name,name);assert.match(x.result?.uuid||'',UUID);
  return x.result.uuid.toLowerCase();
}
async function ownWrite(token,id,owned,sql,params=[]){
  assert.equal(id,owned,'WRITE_NOT_OWNED');
  assert.match(id,UUID);
  assert.ok(/^(CREATE TRIGGER|DROP TRIGGER) p45_|^INSERT INTO p45_/i.test(sql));
  const x=await api('POST','/d1/database/'+id+'/query',token,{sql,params});
  assert.equal(x.result?.[0]?.success,true,'WRITE_FAILED');
  return x.result[0];
}
async function workerState(token,name){
  assert.equal(name,WORKER,'WORKER_NAME_NOT_OWNED');
  return api('GET','/workers/scripts/'+name,token,undefined,[200,404]);
}
function preflightWorker(source){
  assert.ok(typeof source==='string'&&source.length>0&&source.length<12000,'UNTRUSTED_PRECREATED_WORKER');
  if(source.includes(DISABLED_MARKER)&&source.includes('fixture_disabled'))return 'disabled';
  assert.ok(!source.includes(MARKER),'ACTIVE_WORKER_MUST_FAIL_PREFLIGHT');
  assert.match(source,/export\s+default\s*\{/);
  assert.match(source,/new\s+Response\s*\(/);
  assert.match(source,/Hello\s+(?:World|Worker)!?/i);
  assert.doesNotMatch(source,/GAS_WEB_APP_URL|LINE_LOGIN|P45_FRESH_DB|Authorization/i);
  return 'starter';
}
function readSecretNames(raw){
  const arr=JSON.parse(raw.trim());assert.ok(Array.isArray(arr));
  const names=arr.map(x=>{assert.match(x.name||'',/^[A-Z][A-Z0-9_]{1,70}$/);return x.name});
  assert.equal(new Set(names).size,names.length);
  return names;
}
function listSecrets(config,token){
  return readSecretNames(wrangler(['secret','list','--format','json','--config',config],token,70000));
}
async function snapshot(token,id){
  const snapshot={};
  for(const [key,order] of [['p45_auth_browsers','browser_hash'],['p45_auth_attempts','state_hash'],['p45_auth_sessions','session_hash'],['p45_auth_audit','event_id']]){
    snapshot[key]=await read(token,id,'SELECT * FROM '+key+' ORDER BY '+order);
  }
  return snapshot;
}
function writeConfig(dir,cfg,name,id){
  assert.match(id,UUID);
  return cfgFile(dir,{
    name:cfg.worker,main:path.join(ROOT,'d1-staging/phase45/isolated-native-fictional-bff-worker.mjs'),
    compatibility_date:'2026-11-21',workers_dev:true,preview_urls:false,
    vars:{P45_DISPOSABLE:'true'},
    d1_databases:[{binding:'P45_FRESH_DB',database_name:name,database_id:id}]
  },'worker-native');
}
function restoreConfig(dir,cfg,name,id){
  return cfgFile(dir,{name:cfg.worker,compatibility_date:'2026-11-21',
    main:path.join(ROOT,'d1-staging/phase45/isolated-native-fictional-bff-worker.mjs'),
    d1_databases:[{binding:'P45_FRESH_DB',database_name:name,database_id:id}]},'restore-db');
}
function disabledConfig(dir,cfg){
  return cfgFile(dir,{name:cfg.worker,main:path.join(ROOT,DISABLED_SOURCE),
    compatibility_date:'2026-11-21',workers_dev:true,preview_urls:false,
    vars:{P45_DISPOSABLE:'false'}},'disabled');
}
function workerOrigin(output,expected){
  const urls=[...output.matchAll(/https:\/\/[a-z0-9.-]+\.workers\.dev/g)].map(x=>x[0])
    .filter(x=>{try{return new URL(x).hostname.startsWith(expected+'.')}catch{return false}});
  const unique=[...new Set(urls)];
  assert.equal(unique.length,1,'WORKER_URL_UNEXPECTED');
  assert.ok(new URL(unique[0]).hostname.startsWith(WORKER+'.'),'WORKER_HOST_MISMATCH');
  return new URL(unique[0]).origin;
}
async function hit(origin,key,route,method='GET',body,extra={}){
  const r=await fetch(origin+route,{method,redirect:'manual',signal:AbortSignal.timeout(25000),
    headers:{'x-p45-fixture-key':key,...(body?{'content-type':'application/json'}:{}),...extra},
    ...(body?{body:JSON.stringify(body)}:{})});
  const t=await r.text();
  let data;try{data=JSON.parse(t)}catch{}
  return {status:r.status,headers:r.headers,data};
}
// Node's fetch forcibly overwrites Sec-Fetch-Mode: navigate with cors.
 // Use TLS client without forbidden-header rewriting to test ONLY the
 // fictional top-level-navigation request. This is NOT a real browser test.
function hitSyntheticNavigation(origin,key){
  const root=new URL(origin);
  assert.equal(root.protocol,'https:','NAV_HTTPS_ONLY');
  assert.ok(root.hostname.startsWith(WORKER+'.')&&root.hostname.endsWith('.workers.dev'),'NAV_FIXTURE_HOST_ONLY');
  return new Promise((resolve,reject)=>{
    const req=https.request(new URL('/auth/start',root),{
      method:'GET',timeout:25000,
      headers:{'x-p45-fixture-key':key,'sec-fetch-site':'cross-site','sec-fetch-mode':'navigate'}
    },res=>{
      // Never log, follow redirects, or read a response body containing cookies.
      const safeHeaders={get:name=>{
        const v=res.headers[String(name).toLowerCase()];
        return Array.isArray(v)?v[0]:(v??null);
      }};
      res.resume();
      res.once('end',()=>resolve({status:res.statusCode,headers:safeHeaders}));
      res.once('error',reject);
    });
    req.once('timeout',()=>req.destroy(Error('P45_NAV_TLS_TIMEOUT')));
    req.once('error',reject);
    req.end();
  });
}
function cookieValue(setCookie){
  const one=(setCookie||'').split(';')[0];
  assert.match(one,/^__Host-zs_p45_(browser|session)=[A-Za-z0-9_-]{43}$/);
  return one;
}
async function exercise(origin,key,token,id,dbName,dir,nativeCfg){
  const browser=H('phase45-real-native-fictional-browser'),nonce=H('phase45-fictional-nonce');
  const stateA=H('phase45-native-state-a'),stateB=H('phase45-native-state-b'),csrf=H('phase45-fixture-csrf');
  for(const state of [stateA,stateB]){
    const s=await hit(origin,key,'/probe/seed','POST',{state,browser,nonce});
    assert.equal(s.status,201,'SEED_FAILED');
  }
  const claim=async(state,who)=>hit(origin,key,'/probe/claim','POST',{state,browser,id:who});
  const races=await Promise.all(Array.from({length:5},(_,i)=>claim(stateA,'nativeClaim'+i+'abcdef')));
  assert.equal(races.filter(x=>x.status===200).length,1,'CLAIM_MORE_THAN_ONE_WINNER');
  assert.equal(races.filter(x=>x.status===409).length,4,'CLAIM_MISSING_LOSER');
  const winnerClaim='nativeClaim'+races.findIndex(x=>x.status===200)+'abcdef';
  assert.equal((await claim(stateA,'nativeReplay123456')).status,409);
  const complete=async(state,claimId,who,session)=>
    hit(origin,key,'/probe/complete','POST',{state,claim:claimId,id:who,session,csrf});
  const cmp=await Promise.all(Array.from({length:5},(_,i)=>
    complete(stateA,winnerClaim,'nativeDone'+i+'abcdef',H('native-session-'+i))));
  assert.equal(cmp.filter(x=>x.status===200).length,1,'MORE_THAN_ONE_COMPLETE');
  assert.equal(cmp.filter(x=>x.status===409).length,4,'COMPLETE_MISSING_LOSER');
  const sessionA=H('native-session-'+cmp.findIndex(x=>x.status===200));
  assert.equal((await claim(stateB,'nativeClaimB123456')).status,200);
  console.log('PHASE45_NATIVE_BATCH_CAS_PASS: 5 parallel native claim and 5 native complete each one winner, 4 losers');

  // Failure 1: duplicate session PK in batch statement 2 rolls back statement 1.
  assert.equal((await complete(stateB,'nativeClaimB123456','nativeDupSession123456',sessionA)).status,409);
  let state=(await hit(origin,key,'/probe/state')).data;
  const b=state.attempts.find(x=>x.state_hash===stateB);
  assert.equal(b.phase,'claimed');assert.equal(b.completion_id,null);
  assert.equal(state.sessions.length,1);assert.equal(state.audit.length,3,'DUPLICATE_SESSION_AUDIT');
  console.log('PHASE45_NATIVE_SESSION_ROLLBACK_PASS');

  // Failure 2: synthetic audit trigger abort in statement 3. Must also undo
  // prior completion UPDATE and new session INSERT, not only the audit.
  const trigger="CREATE TRIGGER p45_synthetic_audit_abort BEFORE INSERT ON p45_auth_audit WHEN NEW.event='completed' AND NEW.state_hash='"+stateB+"' BEGIN SELECT RAISE(ABORT,'fictional_audit_failure'); END";
  const triggerFile=path.join(dir,'p45-audit-fault.sql');
  fs.writeFileSync(triggerFile,trigger+';',{mode:0o600});
  wrangler(['d1','execute',dbName,'--remote','--file',triggerFile,'--config',nativeCfg],token);
  const sessionB=H('phase45-fake-second-session');
  assert.equal((await complete(stateB,'nativeClaimB123456','nativeAuditFault123456',sessionB)).status,409);
  state=(await hit(origin,key,'/probe/state')).data;
  assert.equal(state.attempts.find(x=>x.state_hash===stateB).phase,'claimed');
  assert.equal(state.sessions.length,1);assert.equal(state.audit.length,3);
  const dropFile=path.join(dir,'p45-drop-trigger.sql');
  fs.writeFileSync(dropFile,'DROP TRIGGER p45_synthetic_audit_abort;',{mode:0o600});
  wrangler(['d1','execute',dbName,'--remote','--file',dropFile,'--config',nativeCfg],token);
  assert.equal((await complete(stateB,'nativeClaimB123456','nativeSecondSafe123456',sessionB)).status,200);
  state=(await hit(origin,key,'/probe/state')).data;
  assert.equal(state.sessions.length,2);assert.equal(state.audit.length,4);
  console.log('PHASE45_NATIVE_AUDIT_ROLLBACK_PASS: failed last statement undid update and insert');

  // Session revocation is also one-winner. Subsequent lookups fail closed.
  const rev=await Promise.all(Array.from({length:5},()=>hit(origin,key,'/probe/revoke','POST',{session:sessionA,browser})));
  assert.equal(rev.filter(x=>x.status===200).length,1);
  assert.equal(rev.filter(x=>x.status===409).length,4);
  console.log('PHASE45_NATIVE_SESSION_REVOKE_CAS_PASS');

  // Fictional HTTPS same-origin BFF. Node manually carries Cookies: NOT
  // evidence of real browser/LIFF/SameSite persistence or LINE authenticity.
  const httpHit=async(step,...args)=>{
    const res=await hit(...args);
    console.log('PHASE45_FAKE_HTTP_STEP_'+step+'_STATUS: '+res.status);
    return res;
  };
  const start=await hitSyntheticNavigation(origin,key);
  console.log('PHASE45_FAKE_HTTP_STEP_START_STATUS: '+start.status);
  assert.equal(start.status,302);
  const bCookie=cookieValue(start.headers.get('set-cookie'));
  assert.ok(start.headers.get('set-cookie').includes('Secure; HttpOnly; SameSite=Lax'));
  assert.ok(!start.headers.get('set-cookie').includes('Domain='));
  const location=start.headers.get('location');
  assert.match(location,/^\/mock\/provider\?state=/);
  const provider=await httpHit('PROVIDER',origin,key,location);
  assert.equal(provider.status,303);
  const callback=provider.headers.get('location');
  assert.match(callback,/^\/oidc\/callback\?state=/);
  assert.equal((await httpHit('INVALID_BROWSER',origin,key,callback,'GET',null,{'cookie':'__Host-zs_p45_browser=invalid'})).status,401);
  const cb=await httpHit('CALLBACK',origin,key,callback,'GET',null,{cookie:bCookie,'sec-fetch-mode':'navigate'});
  assert.equal(cb.status,303);
  const sCookie=cookieValue(cb.headers.get('set-cookie'));
  const both=bCookie+'; '+sCookie;
  const auth=await httpHit('SESSION',origin,key,'/mock/session','GET',null,{cookie:both});
  assert.equal(auth.status,200);assert.equal(auth.data.fictional,true);
  const csrfToken=auth.data.csrf;assert.match(csrfToken,/^[A-Za-z0-9_-]{43}$/);
  assert.equal((await httpHit('CROSS_ORIGIN',origin,key,'/mock/write','POST',{}, {cookie:both,origin:'https://other.invalid','x-csrf-token':csrfToken})).status,403);
  assert.equal((await httpHit('BAD_CSRF',origin,key,'/mock/write','POST',{}, {cookie:both,origin,'x-csrf-token':'x'})).status,403);
  assert.equal((await httpHit('CROSS_SITE',origin,key,'/mock/write','POST',{}, {cookie:both,origin,'x-csrf-token':csrfToken,'sec-fetch-site':'cross-site'})).status,403);
  assert.equal((await httpHit('VALID_WRITE',origin,key,'/mock/write','POST',{}, {cookie:both,origin,'x-csrf-token':csrfToken})).status,200);
  assert.equal((await httpHit('REPLAY',origin,key,callback,'GET',null,{cookie:bCookie})).status,409);
  assert.equal((await httpHit('LOGOUT',origin,key,'/auth/logout','POST',{}, {cookie:both,origin,'x-csrf-token':csrfToken})).status,200);
  assert.equal((await httpHit('REVOKED_SESSION',origin,key,'/mock/session','GET',null,{cookie:both})).status,401);
  assert.equal((await httpHit('LOGOUT_REPLAY',origin,key,'/auth/logout','POST',{}, {cookie:both,origin,'x-csrf-token':csrfToken})).status,409);
  const crossStart=await httpHit('CROSS_START',origin,key,'/auth/start','GET',null,{'sec-fetch-mode':'cors','sec-fetch-site':'cross-site'});
  assert.equal(crossStart.status,403);
  console.log('PHASE45_FICTIONAL_SAME_ORIGIN_HTTP_PASS: top-level navigation simulation, cookie flags, state+browser, CSRF, replay, logout');
  const s=await snapshot(token,id);
  assert.equal(s.p45_auth_attempts.length,3);
  assert.equal(s.p45_auth_sessions.length,3);
  assert.equal(s.p45_auth_audit.length,6);
}
async function run(e=process.env){
  const cfg=guard(e),token=e.D1_STAGE_API_TOKEN,workerToken=e.D1_PHASE45_SCOPED_WORKER_TOKEN;
  const dir=fs.mkdtempSync(path.join(e.RUNNER_TEMP||os.tmpdir(),'p45-native-'));
  let db=null,restore=null,workerAttempted=false,workerPreflightOwned=false,passed=false,clean=true,stage='PRECHECK';
  try{
    const before=await oldInvariant(token,cfg.base);
    stage='WORKER_OWNERSHIP_PREFLIGHT';
    const wk=await workerState(workerToken,cfg.worker);
    assert.equal(wk.status,200,'PRECREATED_WORKER_NOT_ACCESSIBLE');
    const ownerKind=preflightWorker(wk.body);
    workerPreflightOwned=true;
    const inertCfg=disabledConfig(dir,cfg);
    assert.deepEqual(listSecrets(inertCfg,workerToken),[],'PRECREATED_WORKER_SECRET_NOT_EMPTY');
    console.log('PHASE45_PRECREATED_WORKER_OWNER_AND_ZERO_SECRETS_PASS: '+ownerKind);
    stage='CREATE_NEW_NATIVE_D1';
    db=await createDB(token,cfg.db);
    await detail(token,db,cfg.db);
    await oldInvariant(token,cfg.base,{[cfg.db]:db});
    const nativeCfg=writeConfig(dir,cfg,cfg.db,db);
    stage='APPLY_P45_ONLY_SCHEMA';
    wrangler(['d1','execute',cfg.db,'--remote','--file',
      path.join(ROOT,'d1-staging/phase45/auth-state-fixture-candidate.sql'),'--config',nativeCfg],token);
    assert.equal((await read(token,db,"SELECT COUNT(*) AS n FROM p45_auth_attempts"))[0].n,0);
    stage='DEPLOY_SCOPED_PRECREATED_WORKER';
    const key=rand(),file=cfgFile(dir,{P45_PROBE_KEY:key},'secret');
    workerAttempted=true; // even a rejected update can leave partial deployment
    const output=wrangler(['deploy','--config',nativeCfg,'--secrets-file',file],workerToken,180000);
    const origin=workerOrigin(output,cfg.worker);
    const deployed=await workerState(workerToken,cfg.worker);
    assert.equal(deployed.status,200);assert.ok(deployed.body.includes(MARKER),'WRONG_WORKER_SOURCE');
    stage='REAL_NATIVE_BATCH_AND_FICTIONAL_HTTP';
    await exercise(origin,key,token,db,cfg.db,dir,nativeCfg);
    const original=await snapshot(token,db);
    stage='EXPORT_BACKUP';
    const backup=path.join(dir,'p45-native-export.sql');
    wrangler(['d1','export',cfg.db,'--remote','--output',backup,
      '--config',nativeCfg,'--skip-confirmation'],token,200000);
    const exported=fs.readFileSync(backup,'utf8');
    assert.ok(exported.length>1100&&exported.length<1000000);
    for(const name of Object.keys(original))assert.ok(exported.includes(name),'BACKUP_MISSING_TABLE');
    const digest=H(exported);
    const normalized=exported.replace(/^\s*(?:BEGIN(?:\s+TRANSACTION)?|COMMIT|END)\s*;\s*$/gmi,'');
    const sql=path.join(dir,'p45-restore.sql');
    fs.writeFileSync(sql,normalized,{mode:0o600});
    stage='CREATE_RESTORE_D1';
    restore=await createDB(token,cfg.restore);
    await detail(token,restore,cfg.restore);
    await oldInvariant(token,cfg.base,{[cfg.db]:db,[cfg.restore]:restore});
    stage='RESTORE_BACKUP';
    const restoreCfg=restoreConfig(dir,cfg,cfg.restore,restore);
    wrangler(['d1','execute',cfg.restore,'--remote','--file',sql,'--config',restoreCfg],token,200000);
    assert.deepEqual(await snapshot(token,restore),original,'BACKUP_RESTORE_ROWS_DIFFER');
    console.log('PHASE45_NATIVE_BACKUP_RESTORE_PASS: second NEW run-ID D1 row-for-row; export SHA256 '+digest);
    const after=await oldInvariant(token,cfg.base,{[cfg.db]:db,[cfg.restore]:restore});
    assert.deepEqual(after,before,'ORIGINAL_D1_INVARIANT_DRIFT');
    console.log('PHASE45_NATIVE_ORIGINAL_TWO_D1_READ_ONLY_PASS');
    passed=true;stage='PASS';
  }catch{
    console.log('PHASE45_NATIVE_NO_GO_STAGE: '+stage);
    throw Error('PHASE45_NATIVE_FAILURE_AT_'+stage);
  }finally{
    if(workerAttempted&&workerPreflightOwned){
      try{
        const w=await workerState(workerToken,cfg.worker);
        assert.equal(w.status,200,'PRECREATED_WORKER_DISAPPEARED');
        // No cleanup mutation if an unrelated Worker replaced our fixture.
        assert.ok(w.body.includes(MARKER)||['starter','disabled'].includes(preflightWorker(w.body)),
          'WORKER_SOURCE_NOT_OWNED');
        const inert=disabledConfig(dir,cfg);
        const purge=cfgFile(dir,{P45_PROBE_KEY:null},'purge-secret');
        let disabledOutput;
        try {
          disabledOutput=wrangler(['deploy','--config',inert,'--secrets-file',purge],workerToken,180000);
        }catch {
          // Inert code first; then bulk removal. Fail-closed on any failure.
          console.log('PHASE45_PRECREATED_INERT_DEPLOY_FALLBACK');
          disabledOutput=wrangler(['deploy','--config',inert],workerToken,180000);
        }
        let survivors=listSecrets(inert,workerToken);
        assert.ok(survivors.every(n=>n==='P45_PROBE_KEY'),'FOREIGN_SECRET_ON_WORKER');
        if(survivors.length){
          console.log('PHASE45_PRECREATED_SECRET_BULK_REQUIRED: '+survivors.length);
          wrangler(['secret','bulk',purge,'--config',inert],workerToken,180000);
          survivors=listSecrets(inert,workerToken);
        }
        assert.deepEqual(survivors,[],'P45_SECRET_SURVIVED_CLEANUP');
        const after=await workerState(workerToken,cfg.worker);
        assert.equal(after.status,200);
        assert.equal(preflightWorker(after.body),'disabled');
        const noAccess=await fetch(workerOrigin(disabledOutput,cfg.worker)+'/probe/owner',{
          redirect:'manual',signal:AbortSignal.timeout(20000)
        });
        assert.equal(noAccess.status,503,'WORKER_PUBLIC_NOT_DISABLED');
        assert.equal(noAccess.headers.get('x-zs-p45-disabled'),DISABLED_MARKER);
        assert.equal(await noAccess.text(),'fixture_disabled');
        console.log('PHASE45_PRECREATED_WORKER_INERT_ZERO_SECRETS_PASS: worker preserved, no D1 binding or auth routes, public 503');
      }catch {
        clean=false;
        console.log('PHASE45_PRECREATED_WORKER_DISABLE_FAILED: manual review of single dedicated Worker required');
      }
    }
    for(const [id,name] of [[restore,cfg.restore],[db,cfg.db]]){
      if(!id)continue;
      try{
        await detail(token,id,name);
        const x=await api('DELETE','/d1/database/'+id,token);
        assert.equal(x.success,true);
        console.log('PHASE45_NATIVE_TEMP_D1_DELETED: '+name);
      }catch{clean=false;console.log('PHASE45_NATIVE_D1_CLEANUP_FAILED: '+name)}
    }
    try{await oldInvariant(token,cfg.base)}
    catch{clean=false;console.log('PHASE45_NATIVE_POSTCHECK_FAILED')}
    fs.rmSync(dir,{recursive:true,force:true});
    if(!clean)process.exitCode=1;
  }
  assert.ok(passed&&clean,'P45_NOT_CLEANED');
  console.log('PHASE45_REAL_NATIVE_AND_FICTIONAL_HTTP_PASS_CLEANED: only original two D1, fixed Worker disabled and zero secrets');
}
if(process.argv[2]==='self-test')selfTest();
else if(process.argv[2]==='run')run().catch(e=>{console.error(e.message);process.exitCode=1});
else{console.error('usage: self-test | run');process.exitCode=1}
