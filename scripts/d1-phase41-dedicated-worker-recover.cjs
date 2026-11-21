#!/usr/bin/env node
'use strict';
// Phase41 emergency repair. ONLY the dedicated synthetic Worker is writable.
// No D1 credentials or D1 API calls, no existing Worker route changes, no data read.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');

const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const WORKER='zenryoku-smash-d1-phase41-setup-worker-stage';
const OWNER='ZENRYOKU_P41_EPHEMERAL_NATIVE_20261122';
const NAMES=Object.freeze([
  'PHASE41_PILOT_RUN_KEY','PHASE41_PILOT_IDENTITY_KEY',
  'PHASE39_BOOTSTRAP_KEY','PHASE39_AUDIT_HMAC_KEY',
  'PHASE39_BOOTSTRAP_SUB_SHA256'
]);
const root=path.resolve(__dirname,'..');
function versionCheck(output){
  const v=String(output).match(/\b(\d+)\.(\d+)\.(\d+)\b/);
  assert.ok(v && Number(v[1])===4 && Number(v[2])>=97,'WRANGLER_VERSION_NOT_SUPPORTED');
}
function namesFromJSON(raw){
  const items=JSON.parse(raw);
  assert.ok(Array.isArray(items)&&items.length<=25,'BAD_SECRET_LIST');
  const names=items.map(x=>{
    assert.ok(x&&typeof x.name==='string'&&/^[A-Z][A-Z0-9_]+$/.test(x.name),'BAD_SECRET_NAME');
    return x.name;
  });
  assert.equal(new Set(names).size,names.length,'DUPLICATE_SECRET_NAMES');
  for(const n of names)assert.ok(NAMES.includes(n),'UNKNOWN_WORKER_SECRET_STOP');
  return names;
}
function envCheck(e){
  assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
  assert.equal(e.GITHUB_REF,'refs/heads/main');
  assert.equal(e.GITHUB_EVENT_NAME,'push');
  assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
  assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT);
  assert.equal(e.D1_PHASE41_WORKER_DEPLOY_ENABLED,'true');
  assert.ok((e.D1_PHASE41_WORKER_STAGE_API_TOKEN||'').length>20,'SCOPED_TOKEN_REQUIRED');
}
function wrangler(args,token,ms=180000){
  try{
    return execFileSync('npx',['--yes','wrangler@4',...args],{
      cwd:root,encoding:'utf8',timeout:ms,
      env:{...process.env,CLOUDFLARE_API_TOKEN:token},
      stdio:['ignore','pipe','pipe']
    });
  }catch(e){
    // Never print CLI stdout/stderr; they may include sensitive diagnostics.
    throw Error('WRANGLER_COMMAND_FAILED');
  }
}
async function getOwnedWorker(token){
  const url='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/workers/scripts/'+WORKER;
  const resp=await fetch(url,{
    headers:{Authorization:'Bearer '+token,Accept:'application/javascript'},
    redirect:'error',signal:AbortSignal.timeout(20000)
  });
  console.log('P41_RECOVERY_WORKER_READ_HTTP_STATUS: '+resp.status);
  assert.equal(resp.status,200,'DEDICATED_WORKER_UNAVAILABLE');
  const source=await resp.text();
  assert.ok(source.length<200000&&source.includes(OWNER),'NOT_OUR_PHASE41_WORKER');
  return source;
}
function selfTest(){
  assert.throws(()=>envCheck({}));
  assert.throws(()=>versionCheck('wrangler 4.96.9'));
  versionCheck('wrangler 4.97.0');
  versionCheck('wrangler 4.123.1');
  assert.deepEqual(namesFromJSON('[]'),[]);
  assert.deepEqual(namesFromJSON('[{"name":"PHASE41_PILOT_RUN_KEY"}]'),['PHASE41_PILOT_RUN_KEY']);
  assert.throws(()=>namesFromJSON('[{"name":"EXISTING_APP_SECRET"}]'));
  assert.throws(()=>namesFromJSON('{"name":"PHASE41_PILOT_RUN_KEY"}'));
  assert.deepEqual(Object.keys(Object.fromEntries(NAMES.map(n=>[n,null]))),NAMES);
  console.log('P41_RECOVERY_OFFLINE_PASS: scoped Worker ownership, known secret allowlist, null purge');
}
async function recover(e=process.env){
  envCheck(e);
  const token=e.D1_PHASE41_WORKER_STAGE_API_TOKEN;
  const dir=fs.mkdtempSync(path.join(e.RUNNER_TEMP||os.tmpdir(),'p41-recover-'));
  let stage='OWNER_PREFLIGHT';
  try{
    const source=await getOwnedWorker(token);
    assert.ok(source.includes(OWNER),'UNKNOWN_SOURCE_STOP');
    const config=path.join(dir,'disabled.json');
    const main=path.join(root,'d1-staging/phase41/disabled-worker.mjs');
    const inert=fs.readFileSync(main,'utf8');
    assert.ok(inert.includes(OWNER)&&inert.includes('fixture_disabled'));
    // Deliberately no routes, no D1 binding, no production environment.
    const disabled={
      name:WORKER,main,compatibility_date:'2026-11-21',
      workers_dev:true,preview_urls:false,
      vars:{PHASE41_ISOLATED_FIXTURE:'false'}
    };
    fs.writeFileSync(config,JSON.stringify(disabled),{mode:0o600});
    const purgeFile=path.join(dir,'purge.json');
    fs.writeFileSync(purgeFile,JSON.stringify(Object.fromEntries(NAMES.map(n=>[n,null]))),{mode:0o600});
    stage='CLI_PREFLIGHT';
    versionCheck(wrangler(['--version'],token,70000));
    stage='SECRET_PREFLIGHT';
    const list=()=>namesFromJSON(wrangler(['secret','list','--format','json','--config',config],token,70000));
    const before=list();
    console.log('P41_RECOVERY_SECRETS_BEFORE: '+before.length+' (names allowlisted, never values)');
    stage='DEPLOY_INERT_WITH_NULL_PURGE';
    try{
      wrangler(['deploy','--config',config,'--secrets-file',purgeFile],token);
      console.log('P41_RECOVERY_INERT_DEPLOY_WITH_NULL_PURGE: completed');
    }catch{
      // Some Wrangler/Cloudflare combinations cannot apply null in deploy.
      // Deploy inert source FIRST; then remove secrets using documented secret bulk.
      console.log('P41_RECOVERY_DEPLOY_WITH_NULL_FAILED: using inert+bulk fallback');
      stage='DEPLOY_INERT_FALLBACK';
      wrangler(['deploy','--config',config],token);
    }
    stage='SECRET_VERIFY_OR_BULK';
    let after=list();
    if(after.length){
      console.log('P41_RECOVERY_SECRET_BULK_REQUIRED: '+after.length);
      wrangler(['secret','bulk',purgeFile,'--config',config],token);
      after=list();
    }
    assert.deepEqual(after,[],'SECRETS_NOT_REMOVED');
    console.log('P41_RECOVERY_SECRETS_AFTER: 0');
    stage='VERIFY_DISABLED_SOURCE';
    const finalSource=await getOwnedWorker(token);
    assert.ok(finalSource.includes('fixture_disabled'),'DISABLED_SCRIPT_NOT_CONFIRMED');
    assert.ok(!finalSource.includes('PHASE39_BOOTSTRAP_KEY'),'BOOTSTRAP_SCRIPT_SURVIVED');
    console.log('P41_RECOVERY_DISABLED_WORKER_PASS: dedicated Worker inert, no business API, no D1 config, secrets 0');
    console.log('P41_RECOVERY_SUCCESS: dedicated Worker only; no D1 API accessed');
  }catch(e){
    console.log('P41_RECOVERY_FAILURE_STAGE: '+stage);
    throw Error('P41_RECOVERY_FAILED_'+stage);
  }finally{
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
if(process.argv[2]==='self-test')selfTest();
else if(process.argv[2]==='recover')recover().catch(e=>{console.error(e.message);process.exitCode=1});
else{console.error('Usage: self-test | recover');process.exitCode=1;}
