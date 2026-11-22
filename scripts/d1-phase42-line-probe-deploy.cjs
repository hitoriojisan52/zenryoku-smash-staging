#!/usr/bin/env node
'use strict';
/**
 * P42 GitHub-only deployment gate. Uses ONLY the separately-owned Phase41
 * one-worker Editor token. Does not read/write D1, business Workers or LINE data.
 * Source/config change is opt-in: disabled by default; active requires LIFF ID.
 * After testing, config mode=cleanup disables the Worker and purges P42 Secrets.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {randomBytes}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const WORKER='zenryoku-smash-d1-phase41-setup-worker-stage';
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const MARKER='ZENRYOKU_P41_EPHEMERAL_NATIVE_20261122';
const P42=['P42_ENABLED','P42_CHANNEL_ID','P42_CHALLENGE_KEY','P42_EXPIRES_AT'];
const ORIGIN=/^https:\/\/zenryoku-smash-d1-phase41-setup-worker-stage\.[a-z0-9-]+\.workers\.dev$/;
const configPath=path.join(root,'p42-line-auth-config.js');
const file=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const write=(p,data)=>fs.writeFileSync(p,data,{mode:0o600});
function publicConfig(){
  const text=file('p42-line-auth-config.js');
  const pick=k=>{
    const hit=new RegExp('\\b'+k+":'([^']*)'").exec(text);
    assert.ok(hit,'missing public config: '+k);
    return hit[1];
  };
  return {mode:pick('mode'),liffId:pick('liffId'),apiBaseUrl:pick('apiBaseUrl')};
}
function checkActivation(c){
  assert.equal(c.mode,'active');
  assert.match(c.liffId,/^\d{9,15}-[A-Za-z0-9]{6,30}$/);
  assert.match(c.apiBaseUrl,ORIGIN);
  const channel=c.liffId.split('-')[0];
  assert.match(channel,/^\d{9,15}$/);
  return channel;
}
function gate(e){
  assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
  assert.equal(e.GITHUB_REF,'refs/heads/main');
  assert.ok(['push','workflow_dispatch'].includes(e.GITHUB_EVENT_NAME));
  assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT);
  assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
  assert.equal(e.P42_OPT_IN,'true');
  assert.ok((e.D1_PHASE41_WORKER_STAGE_API_TOKEN||'').length>20);
  assert.match(e.GITHUB_RUN_ID||'',/^\d{8,15}$/);
  return e.D1_PHASE41_WORKER_STAGE_API_TOKEN;
}
function runWrangler(args,token,timeout=150000){
  try{
    return execFileSync('npx',['--yes','wrangler@4',...args],{
      cwd:root,encoding:'utf8',timeout,maxBuffer:1024*1024,
      env:{...process.env,CLOUDFLARE_API_TOKEN:token},stdio:['ignore','pipe','pipe']
    });
  }catch(err){
    // Fixed numeric diagnostic only: never log stderr, URL, env or secrets.
    const exitCode=Number.isSafeInteger(err?.status)?err.status:-1;
    console.log('P42_WRANGLER_NUMERIC_EXIT: '+exitCode);
    throw Error('P42_WRANGLER_COMMAND_FAILED')
  }
}
function secretNames(config,token){
  const raw=runWrangler(['secret','list','--format','json','--config',config],token,60000);
  const obj=JSON.parse(raw);
  assert.ok(Array.isArray(obj));
  return obj.map(x=>x.name);
}
async function ownership(token,expected){
  const url='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+
    '/workers/scripts/'+WORKER;
  let response;
  try{
    response=await fetch(url,{method:'GET',redirect:'error',
      headers:{'authorization':'Bearer '+token},signal:AbortSignal.timeout(20000)});
  }catch{throw Error('P42_OWNERSHIP_REQUEST_FAILED')}
  assert.equal(response.status,200,'P42_WORKER_NOT_OWNED');
  const text=await response.text();
  assert.ok(text.includes(MARKER),'P42_WORKER_OWNER_MISMATCH');
  assert.ok(text.length<200000);
  if(expected==='disabled')assert.ok(text.includes('fixture_disabled'),'P42_NOT_IDLE');
  if(expected==='probe')assert.ok(text.includes('P42_OWNER'),'P42_PROBE_NOT_INSTALLED');
  assert.ok(!text.includes('P41_FRESH_DB'),'P42_OLD_D1_BINDING_NOT_ALLOWED');
  return text;
}
function makeConfig(dir,active){
  const main=active?'d1-staging/phase42/line-verify-probe.mjs':
    'd1-staging/phase41/disabled-worker.mjs';
  const cfg={name:WORKER,main:path.join(root,main),
    compatibility_date:'2026-11-21',workers_dev:true,preview_urls:false};
  const dest=path.join(dir,active?'p42-on.json':'p42-off.json');
  write(dest,JSON.stringify(cfg));
  return dest;
}
async function verifyPublicDisabled(url){
  assert.match(url,ORIGIN,'P42_PUBLIC_HOST_DENIED');
  let response;
  try{
    response=await fetch(url+'/',{
      method:'GET',redirect:'error',
      headers:{accept:'application/json'},signal:AbortSignal.timeout(12000)
    });
  }catch{throw Error('P42_PUBLIC_READONLY_UNAVAILABLE')}
  assert.equal(response.status,503,'P42_PUBLIC_WORKER_NOT_DISABLED');
  assert.equal(response.headers.get('x-p41-owner-marker'),MARKER,
    'P42_PUBLIC_OWNER_MARKER_MISMATCH');
  const body=await response.text();
  assert.ok(body.length<1500,'P42_PUBLIC_RESPONSE_TOO_LARGE');
  let json;
  try{json=JSON.parse(body)}catch{throw Error('P42_PUBLIC_BODY_NOT_JSON')}
  assert.equal(json?.error,'fixture_disabled','P42_PUBLIC_WRONG_SCRIPT');
  console.log('P42_PUBLIC_INERT_OWNER_VERIFIED: GET only, no token or D1');
}
function matchHost(text,expected){
  const hosts=[...text.matchAll(/https:\/\/[a-z0-9-.]+\.workers\.dev/g)]
    .map(x=>x[0]).filter(x=>ORIGIN.test(x));
  assert.ok(hosts.length>0,'P42_NO_ISOLATED_WORKER_URL');
  assert.equal(new Set(hosts).size,1);
  assert.equal(hosts[0],expected,'P42_WORKER_URL_MISMATCH');
}
function selfTest(){
  assert.deepEqual(P42,['P42_ENABLED','P42_CHANNEL_ID','P42_CHALLENGE_KEY','P42_EXPIRES_AT']);
  const current=publicConfig();
  if(current.mode==='disabled'){
    assert.equal(current.liffId,'');assert.equal(current.apiBaseUrl,'');
  } else if(current.mode==='active'||current.mode==='preflight')
    checkActivation({...current,mode:'active'});
  else assert.equal(current.mode,'cleanup');
  assert.throws(()=>checkActivation({mode:'active',liffId:'',apiBaseUrl:''}));
  assert.equal(checkActivation({mode:'active',liffId:'1234567890-AbcdEfgh',
    apiBaseUrl:'https://'+WORKER+'.fake-only.workers.dev'}),'1234567890');
  assert.throws(()=>checkActivation({mode:'active',liffId:'1234567890-AbcdEfgh',
    apiBaseUrl:'https://zenryoku-smash-staging-api.fake-only.workers.dev'}));
  assert.throws(()=>gate({}));
  assert.match(file('d1-staging/phase42/line-verify-probe.mjs'),/P42_OWNER/);
  assert.match(file('d1-staging/phase41/disabled-worker.mjs'),/fixture_disabled/);
  console.log('PASS Phase42 deployment self-test: blank-by-default, strict dedicated Worker, expiry/cleanup contract');
}
async function main(){
  if(process.argv[2]==='self-test'){selfTest();return}
  assert.equal(process.argv[2],'apply');
  const state=publicConfig();
  if(state.mode==='disabled'){
    assert.equal(state.liffId,'');assert.equal(state.apiBaseUrl,'');
    console.log('P42_NOT_ACTIVATED: no LIFF setup, no Cloudflare request');
    return;
  }
  assert.ok(['preflight','active','cleanup'].includes(state.mode));
  const channel=state.mode!=='cleanup'?checkActivation({...state,mode:'active'}):null;
  const token=gate(process.env);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'p42-line-'));
  fs.chmodSync(tmp,0o700);
  const on=makeConfig(tmp,true),off=makeConfig(tmp,false);
  let attempted=false,activationStage='not_started';
  async function disable(){
    const names=secretNames(off,token);
    assert.ok(names.every(x=>P42.includes(x)),'P42_UNKNOWN_SECRET_WILL_NOT_DELETE');
    runWrangler(['deploy','--config',off],token);
    if(names.length){
      const purge=path.join(tmp,'purge.json');
      write(purge,JSON.stringify(Object.fromEntries(P42.map(n=>[n,null]))));
      runWrangler(['secret','bulk',purge,'--config',off],token,60000);
    }
    assert.deepEqual(secretNames(off,token),[],'P42_RESIDUAL_SECRETS');
    await ownership(token,'disabled');
    // The cleanup contract must prove public traffic is inert as well.
    await verifyPublicDisabled(state.apiBaseUrl);
    console.log('P42_WORKER_INERT_ZERO_SECRETS: no D1 or business route');
  }
  try{
    if(state.mode==='preflight'){
      await ownership(token,'disabled');
      assert.deepEqual(secretNames(off,token),[],'P42_PREEXISTING_SECRET_BLOCK');
      await verifyPublicDisabled(state.apiBaseUrl);
      console.log('P42_READONLY_PREFLIGHT_PASS: channel='+channel+
        ' existing isolated Worker disabled; Secrets0; no Cloudflare mutation');
      return;
    }
    if(state.mode==='cleanup'){
      await ownership(token,'probe');
      await disable();
      console.log('P42_REAL_LINE_CLEANUP_COMPLETE: owner disabled, Secrets0, public 503');
      return;
    }
    activationStage='owner_precheck';
    await ownership(token,'disabled');
    activationStage='secret_precheck';
    assert.deepEqual(secretNames(off,token),[],'P42_PREEXISTING_SECRET_BLOCK');
    activationStage='public_precheck';
    await verifyPublicDisabled(state.apiBaseUrl);
    attempted=true;
    activationStage='deployment';
    const secrets=path.join(tmp,'pilot.json');
    write(secrets,JSON.stringify({
      P42_ENABLED:'true',P42_CHANNEL_ID:channel,
      P42_CHALLENGE_KEY:randomBytes(32).toString('hex'),
      P42_EXPIRES_AT:String(Math.floor(Date.now()/1000)+3600)
    }));
    const result=runWrangler(['deploy','--config',on,'--secrets-file',secrets],token);
    activationStage='deployment_url';
    matchHost(result,state.apiBaseUrl);
    activationStage='probe_owner';
    await ownership(token,'probe');
    activationStage='probe_secrets';
    assert.deepEqual(secretNames(on,token).sort(),P42.slice().sort());
    activationStage='challenge_http';
    // Test the challenge without sending any real user identity or token.
    const check=await fetch(state.apiBaseUrl+'/p42/challenge',{
      method:'POST',headers:{origin:'https://hitoriojisan52.github.io',
        'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});
    console.log('P42_CHALLENGE_HTTP_STATUS: '+check.status);
    assert.equal(check.status,200,'P42_NOT_CHALLENGING');
    activationStage='challenge_payload';
    const resultBody=await check.json();
    assert.match(resultBody.challenge||'',/^p42\.\d{10}\.[a-f0-9]{32}\.[a-f0-9]{64}$/);
    console.log('P42_READONLY_LIVE_CHALLENGE_READY: one hour maximum, no real LINE called');
  }catch{
    if(state.mode==='active'){
      // All values are hardcoded short stage labels; never log credentials.
      console.log('P42_ACTIVATION_FAILED_AT_STAGE: '+activationStage);
    }
    if(attempted){
      try{await disable()}catch{throw Error('P42_ACTIVATION_FAILED_AND_CLEANUP_UNVERIFIED')}
    }
    throw Error('P42_ACTIVATION_NO_GO');
  }finally{
    fs.rmSync(tmp,{recursive:true,force:true});
  }
}
main().catch(err=>{console.error(err.message);process.exitCode=1});
