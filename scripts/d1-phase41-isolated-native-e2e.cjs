#!/usr/bin/env node
'use strict';
// Phase41: disposable NEW D1/Worker only, fictional identity and money only.
// No Google reads/import, existing D1 writes, 47-route Worker or production.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const https=require('node:https');
const {randomBytes,createHash,createHmac}=require('node:crypto');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=
  require('./d1-phase14-readonly-postcheck.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const ORIGINAL='zenryoku-smash-staging-d1';
const FIXTURE='zenryoku-smash-d1-atomic-fixture-stage';
const MARKER='ZENRYOKU_P41_EPHEMERAL_NATIVE_20261122';
const WORKER='zenryoku-smash-d1-phase41-setup-worker-stage';
const DISABLED_SOURCE='d1-staging/phase41/disabled-worker.mjs';
const TEMP_SECRETS=Object.freeze(['PHASE41_PILOT_RUN_KEY','PHASE41_PILOT_IDENTITY_KEY',
  'PHASE39_BOOTSTRAP_KEY','PHASE39_AUDIT_HMAC_KEY','PHASE39_BOOTSTRAP_SUB_SHA256']);
const purgeJSON=()=>Object.fromEntries(TEMP_SECRETS.map(name=>[name,null]));
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const SUBJECT='U'+'a'.repeat(32),OTHER='U'+'b'.repeat(32);
const CHANNEL='p41-synthetic-no-real-line';
const ddlFiles=[
  'd1-staging/migrations/0001_bootstrap_probe.sql',
  'd1-staging/migrations/0002_business_skeleton.sql',
  'd1-staging/phase38/app-native-candidate.sql',
  'd1-staging/phase39/initialization-guards-candidate.sql'
];
const root=path.resolve(__dirname,'..');
const random=()=>randomBytes(32).toString('base64url');
let calls=0;
function envGuard(e){
  assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
  assert.equal(e.GITHUB_REF,'refs/heads/main');
  assert.equal(e.GITHUB_EVENT_NAME,'push');
  assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
  assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT);
  assert.match(e.D1_STAGE_DATABASE_ID||'',UUID);
  assert.ok((e.D1_STAGE_API_TOKEN||'').length>20);
  assert.ok((e.D1_PHASE41_WORKER_STAGE_API_TOKEN||'').length>20);
  assert.match(e.GITHUB_RUN_ID||'',/^[0-9]{8,15}$/);
  const suffix=e.GITHUB_RUN_ID;
  const db='zenryoku-smash-p41-'+suffix+'-db';
  const restore='zenryoku-smash-p41-'+suffix+'-restore';
  const worker=WORKER;
  for(const name of [db,restore,worker]){
    assert.ok(name===WORKER || /^zenryoku-smash-p41-[0-9]{8,15}-(db|restore)$/.test(name));
    assert.ok(name.length<63);
    assert.notEqual(name,ORIGINAL);assert.notEqual(name,FIXTURE);
  }
  return {db,restore,worker,baseId:e.D1_STAGE_DATABASE_ID.toLowerCase()};
}
function selfTest(){
  assert.throws(()=>envGuard({}));
  const g=envGuard({
    GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
    GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
    CLOUDFLARE_ACCOUNT_ID:ACCOUNT,D1_STAGE_ACCOUNT_ID:ACCOUNT,
    D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',
    D1_STAGE_API_TOKEN:'synthetic_only_token_long_enough',
    D1_PHASE41_WORKER_STAGE_API_TOKEN:'synthetic_worker_token_long_enough',
    GITHUB_RUN_ID:'44951218321'
  });
  assert.equal(g.worker,WORKER);
  assert.equal(ddlFiles.length,4);
  assert.equal(TEMP_SECRETS.length,5);
  assertWranglerSupportsNullSecretPurge('wrangler 4.97.0');
  assertWranglerSupportsNullSecretPurge('wrangler 4.111.2');
  assert.throws(()=>assertWranglerSupportsNullSecretPurge('wrangler 4.96.9'));
  assert.throws(()=>assertWranglerSupportsNullSecretPurge('wrangler 5.1.0'));
  assert.deepEqual(Object.values(purgeJSON()),[null,null,null,null,null]);
  assert.match(auditFailureSql('setup.admin','P41ADMIN1234567890'),/RAISE\(ABORT/);
  assert.throws(()=>auditFailureSql('setup.ledger','P41ADMIN1234567890'));
  assert.throws(()=>auditFailureSql('setup.admin',"x';DROP TABLE members;--"));
  assert.ok(Number(signed('synthetic-only-key'.repeat(3),SUBJECT,-60).split('.')[1])<
    Math.floor(Date.now()/1000));
  assert.deepEqual(readSecretNames('[]'),[]);
  assert.deepEqual(readSecretNames('[{"name":"PHASE39_BOOTSTRAP_KEY","type":"secret_text"}]'),['PHASE39_BOOTSTRAP_KEY']);
  assert.throws(()=>readSecretNames('{"value":"EXPOSED"}'));
  for(const f of ddlFiles){
    const s=fs.readFileSync(path.join(root,f),'utf8');
    assert.match(s,/CREATE (?:TABLE|INDEX|UNIQUE INDEX|TRIGGER)/);
    assert.doesNotMatch(s,/^\s*(?:INSERT|UPDATE|DELETE|DROP|ALTER|REPLACE|ATTACH)\b/im);
  }
  assert.ok(!ddlFiles.some(x=>x.includes('migration-plan')||x.includes('sheet')));
  assert.equal(OWNER_NAME(g.worker),g.worker);
  assert.throws(()=>OWNER_NAME('zenryoku-smash-staging-api'));
  assert.throws(()=>OWNER_NAME(FIXTURE));
  assert.equal(OWNER_NAME(WORKER),WORKER);
  assert.throws(()=>preflightWorker('source other than first party'));
  assert.equal(preflightWorker("export default {async fetch(){return new Response('Hello World!')}}"),'starter');
  assert.equal(preflightWorker('// '+MARKER+'\nexport default {}'),'ours');
  const testOrigin='https://'+WORKER+'.synthetic-only.workers.dev';
  assert.equal(endpointForWire(testOrigin,'/d1-pilot/setup/admin').pathname,'/d1-pilot/setup/admin');
  assert.throws(()=>endpointForWire('https://zenryoku-smash-staging-api.synthetic-only.workers.dev','/d1-pilot/setup/admin'));
  assert.throws(()=>endpointForWire(testOrigin,'/health'));
  assert.match(GATE_DDL,/CREATE TABLE p41_delay_gate/);
  assert.throws(()=>gateOperation('P41OPENA1234'));
  assert.equal(gateOperation('P41OPENA'+'a'.repeat(20)),'P41OPENA'+'a'.repeat(20));
  console.log('PHASE41_OFFLINE_GATES_PASS: new resource naming, DDL-only, no old source');
}
function OWNER_NAME(n){assert.equal(n,WORKER,'UNAUTHORIZED_WORKER_NAME');return n;}
function assertWranglerSupportsNullSecretPurge(output){
  const m=String(output).match(/\b(\d+)\.(\d+)\.(\d+)\b/);
  assert.ok(m&&Number(m[1])===4&&Number(m[2])>=97,'WRANGLER_4_97_REQUIRED');
}
function readSecretNames(raw){
  assert.ok(typeof raw==='string'&&raw.length<20000);
  const data=JSON.parse(raw.trim());
  assert.ok(Array.isArray(data),'BAD_SECRET_LIST');
  const names=data.map(x=>{
    assert.ok(x&&typeof x.name==='string'&&/^[A-Z][A-Z0-9_]{1,100}$/.test(x.name));
    return x.name;
  });
  assert.equal(new Set(names).size,names.length);
  return names;
}
function listSecretNames(config,token){
  return readSecretNames(wrangler(['secret','list','--format','json','--config',config],token,60000));
}
function preflightWorker(script){
  assert.ok(typeof script==='string'&&script.length>0&&script.length<200000);
  if(script.includes(MARKER))return 'ours';
  const s=script.trim();
  assert.ok(s.length<12000,'UNKNOWN_WORKER_TOO_LARGE');
  assert.match(s,/export\s+default\s*\{/);
  assert.match(s,/new\s+Response\s*\(/);
  assert.match(s,/Hello\s+(?:World|Worker)!?/i);
  assert.doesNotMatch(s,/\b(?:GAS_WEB_APP_URL|LINE_LOGIN|D1_STAGE|P41_FRESH_DB|PHASE39_|PHASE41_|Bearer|sharedSecret)\b/i);
  return 'starter';
}
async function cf(method,endpoint,token,body,okCodes=[200,201,204]){
  assert.ok(++calls<=140,'API_CALL_LIMIT');
  const isD1=endpoint.startsWith('/d1/database');
  const d1Allowed=/^\/d1\/database(?:\?per_page=100&page=1|\/[0-9a-f-]{36}(?:\/query)?)?$/.test(endpoint);
  const workerAllowed=endpoint==='/workers/scripts/'+WORKER;
  assert.ok((isD1&&d1Allowed)||workerAllowed,'ENDPOINT_NOT_ALLOWLISTED');
  if(workerAllowed)assert.ok(['GET','DELETE'].includes(method));
  if(method==='DELETE'&&!workerAllowed)
    assert.match(endpoint,/^\/d1\/database\/[0-9a-f-]{36}$/);
  const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+endpoint,{
    method,redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{Authorization:'Bearer '+token,Accept:'application/json',
      ...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  if(!okCodes.includes(res.status)){
    // Numeric status only; never log authorization, body, SQL or Cloudflare URLs.
    if(workerAllowed)console.log('PHASE41_WORKER_READ_HTTP_STATUS: '+res.status);
    throw Error('REMOTE_HTTP_STATUS');
  }
  if(workerAllowed)return {status:res.status,body:res.status===200?await res.text():''};
  if(method==='DELETE'&&res.status===204)return {success:true};
  let obj;try{obj=await res.json()}catch{}
  assert.equal(obj?.success,true,'REMOTE_API_FAILURE');
  return obj;
}
async function listing(token){
  const x=await cf('GET','/d1/database?per_page=100&page=1',token);
  assert.ok(Array.isArray(x.result)&&!(x.result_info?.total_pages>1));
  return x.result;
}
function identity(list,baseId,allowed=[]){
  assert.equal(list.length,2+allowed.length,'DATABASE_COUNT_CHANGED');
  const fresh=list.filter(x=>allowed.includes(x.name));
  assert.equal(fresh.length,allowed.length);
  const original=list.filter(x=>!allowed.includes(x.name));
  const source=checkIdentity(original,baseId);
  for(const d of fresh){assert.match(d.uuid,UUID);assert.notEqual(d.uuid.toLowerCase(),baseId);assert.notEqual(d.uuid.toLowerCase(),source)}
  return source;
}
async function query(token,id,sql,params=[]){
  assert.match(id,UUID);
  assert.ok(!sql.includes(';') && /^SELECT |^PRAGMA /i.test(sql),'QUERY_ONLY');
  const x=await cf('POST','/d1/database/'+id+'/query',token,{sql,params});
  assert.equal(x.result?.length,1);assert.equal(x.result[0]?.success,true);
  return x.result[0].results;
}
async function checkOld(token,baseId){
  const list=await listing(token),fixtureId=identity(list,baseId);
  const original=(await query(token,baseId,sourceSQL()))[0];
  const fixture=(await query(token,fixtureId,fixtureSQL()))[0];
  compare(original,fixture);
  return fixtureId;
}
async function createDb(token,name){
  const made=await cf('POST','/d1/database',token,{name});
  assert.equal(made.result?.name,name,'CREATE_NAME_MISMATCH');
  assert.match(made.result.uuid,UUID);
  return made.result.uuid.toLowerCase();
}
async function dbDetail(token,id,name){
  const x=await cf('GET','/d1/database/'+id,token);
  assert.equal(x.result?.name,name,'DATABASE_OWNERSHIP_MISMATCH');
}
async function workerCheck(token,name){
  const x=await cf('GET','/workers/scripts/'+OWNER_NAME(name),token,undefined,[200,404]);
  return x;
}
function writeMode600(p,s){fs.writeFileSync(p,s,{mode:0o600})}
function wrangler(args,token,timeout=150000){
  try{return execFileSync('npx',['--yes','wrangler@4',...args],{
    cwd:root,encoding:'utf8',timeout,
    env:{...process.env,CLOUDFLARE_API_TOKEN:token},
    stdio:['ignore','pipe','pipe']
  })}catch{throw Error('WRANGLER_COMMAND_FAILED');}
}
function makeConfig(dir,name,id,workerName){
  assert.match(id,UUID);
  assert.equal(workerName,WORKER);
  const cfg={
    name:workerName,main:path.join(root,'d1-staging/phase41/isolated-live-fixture-worker.mjs'),
    compatibility_date:'2026-11-21',workers_dev:true,preview_urls:false,
    vars:{PHASE41_ISOLATED_FIXTURE:'true',LINE_LOGIN_CHANNEL_ID:CHANNEL},
    d1_databases:[{binding:'P41_FRESH_DB',database_name:name,database_id:id}]
  };
  const output=path.join(dir,name+'.json');writeMode600(output,JSON.stringify(cfg));
  return output;
}
function makeDisabledConfig(dir){
  const cfg={name:WORKER,main:path.join(root,DISABLED_SOURCE),
    compatibility_date:'2026-11-21',workers_dev:true,preview_urls:false,
    vars:{PHASE41_ISOLATED_FIXTURE:'false'}};
  const p=path.join(dir,'p41-disabled.json');writeMode600(p,JSON.stringify(cfg));return p;
}
function verifyUrl(output,worker){
  const matches=[...output.matchAll(/https:\/\/[a-z0-9-.]+\.workers\.dev/g)]
    .map(m=>m[0]).filter(u=>{try{return new URL(u).hostname.startsWith(worker+'.')}catch{return false}});
  assert.ok(matches.length,'NO_EXPECTED_WORKER_URL');
  const urls=[...new Set(matches)];
  assert.equal(urls.length,1,'MULTIPLE_WORKER_URLS');
  const u=new URL(urls[0]);
  assert.equal(u.protocol,'https:');
  assert.match(u.hostname,/^zenryoku-smash-d1-phase41-setup-worker-stage\.[a-z0-9-]+\.workers\.dev$/);
  return u.origin;
}

// The gate exists ONLY in each new disposable D1; it is not part of the
// business schema, migrations, original D1, or Phase39 production candidate.
const GATE_DDL="CREATE TABLE p41_delay_gate ("+
  "operation_id TEXT PRIMARY KEY,operation TEXT NOT NULL CHECK(operation='setup.opening'),"+
  "arrived INTEGER NOT NULL DEFAULT 0,released INTEGER NOT NULL DEFAULT 0,"+
  "finished INTEGER NOT NULL DEFAULT 0,http_status INTEGER NOT NULL DEFAULT 0);";
const GATE_ARM="INSERT INTO p41_delay_gate(operation_id,operation) VALUES(?,'setup.opening')";
const GATE_RELEASE="UPDATE p41_delay_gate SET released=1 WHERE operation_id=? AND arrived=1 AND released=0";
function gateOperation(id){
  assert.match(id,/^P41OPEN[AB][a-f0-9]{20}$/,'SYNTHETIC_GATE_OPERATION_ONLY');
  return id;
}
async function gateMutation(ctx,sql,op){
  gateOperation(op);
  assert.ok([GATE_ARM,GATE_RELEASE].includes(sql),'UNAUTHORIZED_GATE_SQL');
  assert.match(ctx.name,/^zenryoku-smash-p41-[0-9]{8,15}-db$/);
  assert.match(ctx.id,UUID);
  assert.notEqual(ctx.id,ctx.baseId);
  await dbDetail(ctx.token,ctx.id,ctx.name);
  const r=await cf('POST','/d1/database/'+ctx.id+'/query',ctx.token,{sql,params:[op]});
  assert.equal(r.result?.[0]?.success,true,'SYNTHETIC_GATE_WRITE_FAILED');
}
async function gateState(ctx,op){
  const rows=await query(ctx.token,ctx.id,
    'SELECT arrived,released,finished,http_status FROM p41_delay_gate WHERE operation_id=?',[gateOperation(op)]);
  assert.equal(rows.length,1,'MISSING_SYNTHETIC_GATE');
  return Object.fromEntries(Object.entries(rows[0]).map(([k,v])=>[k,Number(v)]));
}
async function awaitGate(ctx,op,field,value){
  assert.ok(['arrived','finished'].includes(field));
  for(let i=0;i<30;i++){
    const state=await gateState(ctx,op);
    if(state[field]===value)return state;
    await new Promise(r=>setTimeout(r,180));
  }
  throw Error('P41_SYNTHETIC_GATE_TIMEOUT');
}
function auditFailureSql(operation,operationId){
  assert.ok(['setup.admin','setup.opening'].includes(operation),'FAULT_OPERATION_ALLOWLIST');
  assert.match(operationId,/^[a-zA-Z0-9_-]{12,80}$/);
  return "CREATE TRIGGER p41_forced_audit_abort BEFORE INSERT ON operation_audit "+
    "WHEN NEW.operation='"+operation+"' AND NEW.operation_id='"+operationId+"' "+
    "BEGIN SELECT RAISE(ABORT,'p41_synthetic_audit_fault'); END;\n";
}
async function stateCounts(token,id){
  const r=(await query(token,id,"SELECT (SELECT COUNT(*) FROM members) AS m,"+
    "(SELECT COUNT(*) FROM app_setup_state) AS s,"+
    "(SELECT COUNT(*) FROM ledger_rows) AS l,"+
    "(SELECT COUNT(*) FROM operation_audit) AS a"))[0];
  return Object.fromEntries(Object.entries(r).map(([k,v])=>[k,Number(v)]));
}
async function auditFaultProbe(ctx,operation,operationId,attempt,expected){
  // Only the freshly-created run-ID D1 is writable. No old DB or Worker change.
  assert.match(ctx.id,UUID);
  assert.match(ctx.name,/^zenryoku-smash-p41-[0-9]{8,15}-db$/);
  assert.notEqual(ctx.id,ctx.baseId);
  await dbDetail(ctx.token,ctx.id,ctx.name);
  const sqlPath=path.join(ctx.dir,'p41-single-audit-fault.sql');
  writeMode600(sqlPath,auditFailureSql(operation,operationId));
  let installed=false;
  try{
    wrangler(['d1','execute',ctx.name,'--remote','--file',sqlPath,'--config',ctx.config],ctx.token);
    installed=true;
    assert.equal(Number((await query(ctx.token,ctx.id,
      "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='trigger' AND name='p41_forced_audit_abort'"))[0].n),1);
    await attempt();
    assert.deepEqual(await stateCounts(ctx.token,ctx.id),expected,
      'AUDIT_FAILURE_MUST_ROLL_BACK_ALL_BUSINESS_WRITES');
  } finally {
    if(installed)wrangler(['d1','execute',ctx.name,'--remote',
      '--command','DROP TRIGGER p41_forced_audit_abort','--config',ctx.config],ctx.token);
  }
  assert.equal(Number((await query(ctx.token,ctx.id,
    "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='trigger' AND name='p41_forced_audit_abort'"))[0].n),0);
  console.log('PHASE41_AUDIT_NATIVE_ROLLBACK_PASS: '+operation);
}

function signed(identityKey,sub,ttlSeconds=180){
  const exp=String(Math.floor(Date.now()/1000)+ttlSeconds);
  const data='p41.'+exp+'.'+sub;
  return data+'.'+createHmac('sha256',identityKey).update(data).digest('hex');
}
let httpCase=0;
async function hit(url,runKey,idKey,route,body,sub=SUBJECT,bootstrap=null,options={}){
  // These case indices and numeric status codes contain no identity, amount,
  // key, operationId, URL, or response body. Needed for safe live diagnosis.
  const caseNo=++httpCase;
  const headers={'content-type':'application/json',
    'x-p41-fixture-authorization':options.noGate?'invalid':'Bearer '+runKey,
    authorization:options.badToken?'Bearer fakeinvalidtoken00000000000':'Bearer '+signed(idKey,sub,options.expiredToken?-60:180)};
  if(bootstrap)headers['x-setup-authorization']=bootstrap;
  let r;
  try {
    r=await fetch(url+route,{method:'POST',headers,
      body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});
  } catch {
    console.log('PHASE41_HTTP_TRANSPORT_FAILURE: case='+caseNo);
    throw Error('PHASE41_HTTP_TRANSPORT_FAILED');
  }
  if(options.discardResponse){
    // This is a deterministic lost-response CLIENT drill, not a physical TCP cut.
    if(r.body)await r.body.cancel();
    console.log('PHASE41_CLIENT_RESPONSE_DISCARDED: case='+caseNo);
    return {unknown:true};
  }
  console.log('PHASE41_HTTP_STATUS: case='+caseNo+' status='+r.status);
  let json;
  try { json=await r.json(); } catch {
    console.log('PHASE41_HTTP_NON_JSON: case='+caseNo);
    throw Error('PHASE41_HTTP_NON_JSON');
  }
  return {status:r.status,body:json};
}

function endpointForWire(origin,route){
  assert.ok(['/d1-pilot/setup/admin','/d1-pilot/setup/opening'].includes(route),
    'PHASE41_TRANSPORT_ROUTE_NOT_ALLOWED');
  const url=new URL(origin+route);
  assert.equal(url.protocol,'https:');
  assert.equal(url.port,'');
  assert.match(url.hostname,
    /^zenryoku-smash-d1-phase41-setup-worker-stage\.[a-z0-9-]+\.workers\.dev$/);
  assert.equal(url.pathname,route);
  assert.equal(url.search,'');
  return url;
}

// REAL TLS connection termination, unlike the earlier fetch-response discard.
// Dedicated one-request socket (agent:false); no HTTP response body is read.
// 'after_headers' gives a committed-but-response-lost admin write;
// 'before_headers' severs the socket after request upload on an idempotent replay.
// Do not use this method for the existing 47 API, any real identity or real D1.
function cutTLSWire(origin,runKey,idKey,route,body,bootstrap,mode,hold=false,arrivedProof=null){
  assert.ok(['after_headers','before_headers'].includes(mode),'BAD_CUT_MODE');
  if(hold){
    assert.ok(mode==='before_headers'&&route==='/d1-pilot/setup/opening',
      'HOLD_IS_DISPOSABLE_FIRST_OPENING_ONLY');
    assert.equal(typeof arrivedProof,'function','ARRIVAL_PROOF_REQUIRED_BEFORE_CUT');
  }
  const target=endpointForWire(origin,route);
  const payload=Buffer.from(JSON.stringify(body),'utf8');
  const headers={
    'content-type':'application/json',
    'content-length':String(payload.byteLength),
    'x-p41-fixture-authorization':'Bearer '+runKey,
    authorization:'Bearer '+signed(idKey,SUBJECT,180)
  };
  if(bootstrap)headers['x-setup-authorization']=bootstrap;
  if(hold)headers['x-p41-test-hold']='before_batch';
  return new Promise((resolve,reject)=>{
    let socket,finishedUpload=false,headersSeen=false,stageCorrect=false;
    let deliberateCut=false,settled=false,timeout;
    function settle(error,answer){
      if(settled)return;
      settled=true;clearTimeout(timeout);
      if(error)reject(error);else resolve(answer);
    }
    function terminateSocket(){
      if(socket && !socket.destroyed){
        deliberateCut=true;
        socket.destroy();
      }
    }
    const req=https.request(target,{method:'POST',agent:false,headers},res=>{
      headersSeen=true;
      // The response stream is deliberately NOT read, piped, or resumed.
      if(mode==='after_headers')stageCorrect=finishedUpload&&!res.complete;
      else stageCorrect=false;
      terminateSocket();
      res.destroy();
    });
    req.on('socket',s=>{socket=s;});
    req.on('finish',()=>{
      finishedUpload=true;
      if(mode==='before_headers'){
        if(hold){
          // A local write finish is NOT evidence the Worker received a POST.
          // Keep TLS connected while a separate, read-only D1 call confirms
          // the first, uncommitted operation reached the fixture's hold gate.
          // Only THEN sever this original TLS socket, still before headers.
          Promise.resolve().then(arrivedProof).then(()=>{
            if(!headersSeen && !deliberateCut){
              stageCorrect=true;
              terminateSocket();
            } else settle(Error('PHASE41_ARRIVAL_BEFORE_HEADERS_NOT_PROVED'));
          }).catch(()=>{
            settle(Error('PHASE41_SYNTHETIC_ARRIVAL_NOT_PROVED'));
            req.destroy();
          });
        } else {
          // Original idempotent replay cut is unchanged.
          setTimeout(()=>{
            if(!headersSeen){stageCorrect=true;terminateSocket();}
          },10);
        }
      }
    });
    req.on('error',()=>{
      if(!deliberateCut)settle(Error('PHASE41_UNEXPECTED_TLS_ERROR'));
    });
    req.on('close',()=>{
      if(!deliberateCut||!socket?.destroyed||!stageCorrect)
        return settle(Error('PHASE41_REAL_TLS_CUT_NOT_PROVED'));
      // This is a transport interruption, not proof of an operation outcome.
      console.log('PHASE41_REAL_TLS_SOCKET_CUT: stage='+mode+' body_read=0');
      settle(null,{unknown:true,mode});
    });
    timeout=setTimeout(()=>{
      req.destroy();
      settle(Error('PHASE41_REAL_TLS_CUT_TIMEOUT'));
    },18000);
    req.end(payload);
  });
}

async function exercise(url,keys,context){
  const runKey=keys.PHASE41_PILOT_RUN_KEY,idKey=keys.PHASE41_PILOT_IDENTITY_KEY;
  const bootstrap=keys.PHASE39_BOOTSTRAP_KEY;
  const adminId='P41ADMIN'+randomBytes(10).toString('hex');
  const openingA='P41OPENA'+randomBytes(10).toString('hex');
  const openingB='P41OPENB'+randomBytes(10).toString('hex');
  const a='/d1-pilot/setup/admin',o='/d1-pilot/setup/opening',l='/d1-pilot/setup/result';
  const admin={operationId:adminId,expectedGeneration:0,displayName:'架空管理者',nameKana:'カクウ'};
  const result={operation:'setup.admin',operationId:adminId};
  let x=await hit(url,runKey,idKey,a,admin,SUBJECT,bootstrap,{noGate:true});
  assert.equal(x.status,401,'OUTER_GATE_MISSING');
  x=await hit(url,runKey,idKey,a,admin,SUBJECT,bootstrap,{badToken:true});
  assert.equal(x.status,401,'FORGED_TOKEN_ALLOWED');
  x=await hit(url,runKey,idKey,a,admin,SUBJECT,bootstrap,{expiredToken:true});
  assert.equal(x.status,401,'EXPIRED_ADMIN_TOKEN_ALLOWED');
  x=await hit(url,runKey,idKey,l,result,SUBJECT,bootstrap,{expiredToken:true});
  assert.equal(x.status,401,'EXPIRED_PREADMIN_LOOKUP_ALLOWED');
  x=await hit(url,runKey,idKey,l,result,SUBJECT,bootstrap);
  assert.equal(x.status,202,'NO_ADMIN_PENDING_LOOKUP');
  assert.equal(x.body.status,'pending_or_not_found');
  x=await hit(url,runKey,idKey,a,admin,OTHER,bootstrap);
  assert.equal(x.status,403,'OTHER_BOOTSTRAP_SUBJECT');
  await auditFaultProbe(context,'setup.admin',adminId,async()=>{
    const blocked=await hit(url,runKey,idKey,a,admin,SUBJECT,bootstrap);
    assert.equal(blocked.status,409,'AUDIT_FAULT_ADMIN_NOT_REJECTED');
    assert.equal(blocked.body.resultUnknown,true);
    const lookup=await hit(url,runKey,idKey,l,result,SUBJECT,bootstrap);
    assert.equal(lookup.status,202,'AUDIT_FAULT_ADMIN_LOOKUP_NOT_PENDING');
  },{m:0,s:0,l:0,a:0});
  // First execution: truly sever the TLS socket when response headers arrive.
  // The Worker has replied, but the test client never reads the response body.
  let disconnected=await cutTLSWire(url,runKey,idKey,a,admin,bootstrap,'after_headers');
  assert.equal(disconnected.unknown,true);
  x=await hit(url,runKey,idKey,l,result,SUBJECT,bootstrap);
  assert.equal(x.status,200,'REAL_CUT_ADMIN_RESULT_NOT_COMMITTED');
  assert.equal(x.body.status,'committed');
  assert.equal(x.body.response.state,'admin_ready');
  assert.deepEqual(await stateCounts(context.token,context.id),{m:1,s:1,l:0,a:1},
    'REAL_CUT_MUST_HAVE_ONE_ADMIN_AND_AUDIT');
  console.log('PHASE41_REAL_TRANSPORT_RECOVERY_PASS: committed admin looked up after real TLS cut');

  // Second timing: terminate the real TLS socket after request-body upload,
  // BEFORE response headers. Even a replay's outcome is not assumed.
  disconnected=await cutTLSWire(url,runKey,idKey,a,admin,bootstrap,'before_headers');
  assert.equal(disconnected.unknown,true);
  x=await hit(url,runKey,idKey,l,result,SUBJECT,bootstrap);
  assert.equal(x.status,200,'INFLIGHT_REPLAY_CUT_LOOKUP_FAILED');
  assert.equal(x.body.status,'committed');
  assert.deepEqual(await stateCounts(context.token,context.id),{m:1,s:1,l:0,a:1},
    'REAL_CUT_REPLAY_DUPLICATED_ADMIN');
  console.log('PHASE41_REAL_INFLIGHT_REPLAY_CUT_PASS: authenticated lookup before retry');

  // Keep the previous deterministic discarded-response drill as regression.
  x=await hit(url,runKey,idKey,a,admin,SUBJECT,bootstrap,{discardResponse:true});
  assert.equal(x.unknown,true,'CLIENT_LOST_RESPONSE_NOT_SIMULATED');
  x=await hit(url,runKey,idKey,l,result,SUBJECT,bootstrap);
  assert.equal(x.status,200,'UNKNOWN_ADMIN_RESULT_LOOKUP_NOT_COMMITTED');
  assert.equal(x.body.status,'committed');
  console.log('PHASE41_UNKNOWN_RESULT_RECOVERY_PASS: admin lookup before idempotent replay');
  x=await hit(url,runKey,idKey,a,admin,SUBJECT,bootstrap);
  assert.equal(x.status,200,'ADMIN_REPLAY_FAILED');assert.equal(x.body.replayed,true);
  x=await hit(url,runKey,idKey,l,result,SUBJECT,bootstrap);
  assert.equal(x.status,200,'ADMIN_COMMITTED_LOOKUP');
  assert.equal(x.body.status,'committed');
  x=await hit(url,runKey,idKey,l,result,OTHER,bootstrap);
  assert.equal(x.status,403,'OTHER_ADMIN_LOOKUP_ALLOWED');
  const pending={operation:'setup.opening',operationId:openingA};
  x=await hit(url,runKey,idKey,l,pending);
  assert.equal(x.status,202,'OPENING_PENDING_LOOKUP');
  const payload={expectedGeneration:1,openingDate:'2027-04-01',amountYen:12345};
  x=await hit(url,runKey,idKey,l,result,SUBJECT,bootstrap,{expiredToken:true});
  assert.equal(x.status,401,'EXPIRED_COMMITTED_ADMIN_LOOKUP_ALLOWED');
  await auditFaultProbe(context,'setup.opening',openingA,async()=>{
    const blocked=await hit(url,runKey,idKey,o,{...payload,operationId:openingA});
    assert.equal(blocked.status,409,'AUDIT_FAULT_OPENING_NOT_REJECTED');
    assert.equal(blocked.body.resultUnknown,true);
    const lookup=await hit(url,runKey,idKey,l,{operation:'setup.opening',operationId:openingA});
    assert.equal(lookup.status,202,'AUDIT_FAULT_OPENING_LOOKUP_NOT_PENDING');
    const state=(await query(context.token,context.id,
      "SELECT state,generation FROM app_setup_state WHERE singleton_key='app'"))[0];
    assert.deepEqual(state,{state:'admin_ready',generation:1},
      'OPENING_FAULT_MUST_PRESERVE_PREVIOUS_ADMIN');
  },{m:1,s:1,l:0,a:1});
  x=await hit(url,runKey,idKey,o,{...payload,operationId:openingA},SUBJECT,null,{expiredToken:true});
  assert.equal(x.status,401,'EXPIRED_OPENING_TOKEN_ALLOWED');
  // Both are FIRST, not-yet-committed opening writes, not idempotent replays.
  // A prior run demonstrated that destroying TLS only 10ms after local upload
  // could drop a request before Cloudflare ever receives it; do not repeat it.
  // The synthetic Worker first acknowledges receipt in a separate test table,
  // then keeps the real Phase39 batch suspended via waitUntil after actual TLS
  // sockets are destroyed before either response headers or body arrive.
  await gateMutation(context,GATE_ARM,openingA);
  await gateMutation(context,GATE_ARM,openingB);
  for(const op of [openingA,openingB]){
    const cut=await cutTLSWire(url,runKey,idKey,o,{...payload,operationId:op},
      null,'before_headers',true,async()=>{
        const arrived=await awaitGate(context,op,'arrived',1);
        assert.equal(arrived.released,0,'GATE_RELEASED_BEFORE_TLS_CUT');
        assert.equal(arrived.finished,0,'ALREADY_COMMITTED_BEFORE_TLS_CUT');
      });
    assert.equal(cut.unknown,true,'FIRST_WRITE_CUT_MUST_BE_UNKNOWN');
    const afterCut=await gateState(context,op);
    assert.equal(afterCut.arrived,1,'SERVER_ARRIVAL_MUST_BE_PROVED');
    assert.equal(afterCut.released,0);
    assert.equal(afterCut.finished,0);
  }
  assert.deepEqual(await stateCounts(context.token,context.id),{m:1,s:1,l:0,a:1},
    'GATED_FIRST_WRITES_MUST_NOT_COMMIT_BEFORE_LOOKUP');
  for(const op of [openingA,openingB]){
    const pendingResult=await hit(url,runKey,idKey,l,{operation:'setup.opening',operationId:op});
    assert.equal(pendingResult.status,202,'INFLIGHT_UNCOMMITTED_MUST_BE_202');
    assert.equal(pendingResult.body.status,'pending_or_not_found');
  }
  console.log('PHASE41_FIRST_UNCOMMITTED_PREHEADER_202_PASS: two arrived requests, two actual cuts, no business commit');

  // Release A: a *late native commit*, followed by authenticated lookup and
  // SAME operationId/payload replay. Do not treat 202 as evidence of failure.
  await gateMutation(context,GATE_RELEASE,openingA);
  const committedGate=await awaitGate(context,openingA,'finished',1);
  assert.equal(committedGate.http_status,201,'LATE_FIRST_COMMIT_FAILED');
  let resolved=await hit(url,runKey,idKey,l,{operation:'setup.opening',operationId:openingA});
  assert.equal(resolved.status,200,'LATE_COMMIT_RESULT_NOT_FOUND');
  assert.equal(resolved.body.status,'committed');
  assert.equal(resolved.body.response.amountYen,12345);
  assert.deepEqual(await stateCounts(context.token,context.id),{m:1,s:1,l:1,a:2},
    'LATE_COMMIT_DUPLICATED_BUSINESS_ROWS');
  console.log('PHASE41_LATE_COMMIT_RESULT_PASS: new native opening+audit atomically committed after 202');

  // Release B after A has committed: its stale generation must lose CAS and
  // roll back its ledger and audit. A 202 for B still means UNKNOWN, not "safe
  // to invent a new operationId". Re-query, same-id retry => conflict only.
  await gateMutation(context,GATE_RELEASE,openingB);
  const loserGate=await awaitGate(context,openingB,'finished',1);
  assert.equal(loserGate.http_status,409,'LATE_CAS_LOSER_WAS_NOT_REJECTED');
  const winner=openingA,loser=openingB;
  resolved=await hit(url,runKey,idKey,o,{...payload,operationId:winner});
  assert.equal(resolved.status,200,'LATE_COMMIT_SAME_ID_REPLAY_FAILED');
  assert.equal(resolved.body.replayed,true);
  resolved=await hit(url,runKey,idKey,l,{operation:'setup.opening',operationId:loser});
  assert.equal(resolved.status,202,'LOSING_ID_MUST_NOT_APPEAR_COMMITTED');
  resolved=await hit(url,runKey,idKey,o,{...payload,operationId:loser});
  assert.equal(resolved.status,409,'STALE_CAS_SAME_ID_MUST_NOT_WRITE');
  assert.deepEqual(await stateCounts(context.token,context.id),{m:1,s:1,l:1,a:2},
    'LOSING_LATE_CAS_CREATED_ORPHAN_LEDGER_OR_AUDIT');
  console.log('PHASE41_LATE_CAS_SAFE_RECOVERY_PASS: original loser ID 202, same-id 409, no second commit');
  x=await hit(url,runKey,idKey,o,{...payload,operationId:winner});
  assert.equal(x.status,200,'OPENING_REPLAY_FAILED');assert.equal(x.body.replayed,true);
  x=await hit(url,runKey,idKey,o,{...payload,operationId:winner,amountYen:12346});
  assert.equal(x.status,409,'CONFLICTING_REPLAY_ALLOWED');
  x=await hit(url,runKey,idKey,l,{operation:'setup.opening',operationId:winner},SUBJECT,null,{expiredToken:true});
  assert.equal(x.status,401,'EXPIRED_COMMITTED_OPENING_LOOKUP_ALLOWED');
  x=await hit(url,runKey,idKey,l,{operation:'setup.opening',operationId:winner});
  assert.equal(x.status,200,'COMMITTED_OPENING_LOOKUP');
  assert.equal(x.body.response.amountYen,12345);
  x=await hit(url,runKey,idKey,l,{operation:'setup.opening',operationId:loser});
  assert.equal(x.status,202,'LOSING_OPERATION_MUST_NOT_COMMIT');
  x=await hit(url,runKey,idKey,l,{operation:'setup.admin',operationId:winner},SUBJECT,bootstrap);
  assert.equal(x.status,404,'CROSS_OPERATION_DISCLOSURE');
  x=await hit(url,runKey,idKey,l,{operation:'setup.opening',operationId:winner},OTHER);
  assert.equal(x.status,403,'OTHER_OPENING_LOOKUP');
  x=await hit(url,runKey,idKey,o,{...payload,operationId:'P41BAD'+randomBytes(9).toString('hex'),amountYen:-1});
  assert.equal(x.status,400,'INVALID_OPENING_AMOUNT');
  return {adminId,winner,loser};
}
async function snapshot(token,id){
  const sql="SELECT (SELECT COUNT(*) FROM members) AS m,(SELECT COUNT(*) FROM app_setup_state) AS s,(SELECT COUNT(*) FROM ledger_rows) AS l,(SELECT COUNT(*) FROM operation_audit) AS a,(SELECT COUNT(*) FROM practices) AS p,(SELECT COUNT(*) FROM payments) AS pay";
  const r=(await query(token,id,sql))[0];
  assert.deepEqual(Object.values(r).map(Number),[1,1,1,2,0,0],'BUSINESS_FINGERPRINT');
  const setup=(await query(token,id,"SELECT state,generation FROM app_setup_state"))[0];
  assert.deepEqual(setup,{state:'ready',generation:2});
  const gates=await query(token,id,
    'SELECT operation,arrived,released,finished,http_status FROM p41_delay_gate ORDER BY operation_id');
  assert.deepEqual(gates.map(x=>[x.operation,...['arrived','released','finished','http_status'].map(k=>Number(x[k]))]),
    [['setup.opening',1,1,1,201],['setup.opening',1,1,1,409]],
    'DELAYED_CAS_EVIDENCE_NOT_RESTORED');
  const opening=(await query(token,id,"SELECT kind,ledger_date,balance_yen,income_yen,expense_yen,status FROM ledger_rows"))[0];
  assert.deepEqual(opening,{kind:'opening',ledger_date:'2027-04-01',
    balance_yen:12345,income_yen:0,expense_yen:0,status:'confirmed'});
  return {r,setup,opening,gates};
}
async function run(e=process.env){
  const cfg=envGuard(e),token=e.D1_STAGE_API_TOKEN,workerToken=e.D1_PHASE41_WORKER_STAGE_API_TOKEN;
  const dir=fs.mkdtempSync(path.join(e.RUNNER_TEMP||os.tmpdir(),'p41-native-'));
  let db=null,restore=null,workerDeployed=false,passed=false,clean=true,phase='PREFLIGHT';
  try{
    await checkOld(token,cfg.baseId);
    phase='CLI_VERSION_PREFLIGHT';
    assertWranglerSupportsNullSecretPurge(wrangler(['--version'],token,70000));
    phase='WORKER_OWNERSHIP_PREFLIGHT';
    const ownership=await workerCheck(workerToken,cfg.worker);
    console.log('PHASE41_WORKER_OWNERSHIP_PREFLIGHT: '+(ownership.status===404?'not_present':ownership.status===200?'unexpected_existing':'blocked'));
    assert.equal(ownership.status,200,'DEDICATED_WORKER_STUB_MISSING');
    console.log('PHASE41_EXISTING_DEDICATED_WORKER: '+preflightWorker(ownership.body));
    // A starter Worker must be clean; prior aborted runs with residual keys are No-Go.
    assert.deepEqual(listSecretNames(makeDisabledConfig(dir),workerToken),[],
      'DEDICATED_WORKER_RETAINS_SECRETS');
    phase='FRESH_DB_CREATE';
    db=await createDb(token,cfg.db);
    await dbDetail(token,db,cfg.db);
    identity(await listing(token),cfg.baseId,[cfg.db]);
    const mainCfg=makeConfig(dir,cfg.db,db,cfg.worker);
    phase='SCHEMA_APPLY';
    for(const rel of ddlFiles){
      const contents=fs.readFileSync(path.join(root,rel),'utf8');
      assert.doesNotMatch(contents,/^\s*(?:INSERT|UPDATE|DELETE|DROP|ALTER|REPLACE|ATTACH)\b/im,'NON_DDL_SQL');
      const file=path.join(root,rel);
      wrangler(['d1','execute',cfg.db,'--remote','--file',file,'--config',mainCfg],token);
    }
    const empty=(await query(token,db,'SELECT COUNT(*) AS n FROM members'))[0].n;
    assert.equal(Number(empty),0,'DATABASE_NOT_EMPTY');
    // This throwaway fixture table is deliberately absent from the canonical
    // Phase38/39 candidate SQL and every existing D1.
    const gateFile=path.join(dir,'p41-synthetic-delay-gate.sql');
    writeMode600(gateFile,GATE_DDL);
    wrangler(['d1','execute',cfg.db,'--remote','--file',gateFile,'--config',mainCfg],token);
    phase='WORKER_PRIVATE_DEPLOY';
    const keys={
      PHASE41_PILOT_RUN_KEY:random(),PHASE41_PILOT_IDENTITY_KEY:random(),
      PHASE39_BOOTSTRAP_KEY:random(),PHASE39_AUDIT_HMAC_KEY:random(),
      PHASE39_BOOTSTRAP_SUB_SHA256:createHash('sha256').update(SUBJECT).digest('hex')
    };
    const secretFile=path.join(dir,'worker-secrets.json');
    writeMode600(secretFile,JSON.stringify(keys));
    workerDeployed=true;
    const output=wrangler(['deploy','--config',mainCfg,'--secrets-file',secretFile],workerToken,180000);
    const origin=verifyUrl(output,cfg.worker);
    const owned=await workerCheck(workerToken,cfg.worker);
    assert.equal(owned.status,200,'WORKER_DEPLOYED_NOT_FOUND');
    assert.ok(owned.body.includes(MARKER),'WORKER_MARKER_NOT_FOUND');
    phase='HTTP_REAL_NATIVE_E2E';
    await exercise(origin,keys,{token,id:db,name:cfg.db,baseId:cfg.baseId,config:mainCfg,dir});
    const originalSnapshot=await snapshot(token,db);
    phase='D1_EXPORT';
    const dump=path.join(dir,'p41-backup.sql');
    wrangler(['d1','export',cfg.db,'--remote','--output',dump,'--config',mainCfg,'--skip-confirmation'],token);
    const raw=fs.readFileSync(dump,'utf8');
    assert.ok(raw.length>3000 && raw.length<1000000,'UNEXPECTED_BACKUP_SIZE');
    assert.match(raw,/app_setup_state/);
    assert.match(raw,/operation_audit/);
    const digest=createHash('sha256').update(raw).digest('hex');
    const cleaned=raw.replace(/^\s*(?:BEGIN(?:\s+TRANSACTION)?|COMMIT|END)\s*;\s*$/gmi,'');
    const restoreSql=path.join(dir,'p41-restore.sql');
    writeMode600(restoreSql,cleaned);
    phase='FRESH_RESTORE_DB_CREATE';
    restore=await createDb(token,cfg.restore);
    await dbDetail(token,restore,cfg.restore);
    identity(await listing(token),cfg.baseId,[cfg.db,cfg.restore]);
    const restoreCfg=makeConfig(dir,cfg.restore,restore,cfg.worker);
    phase='BACKUP_RESTORE';
    wrangler(['d1','execute',cfg.restore,'--remote','--file',restoreSql,'--config',restoreCfg],token,200000);
    const restoredSnapshot=await snapshot(token,restore);
    assert.deepEqual(restoredSnapshot,originalSnapshot,'RESTORED_STATE_MISMATCH');
    await checkOldAfter(token,cfg.baseId,[cfg.db,cfg.restore]);
    passed=true;phase='PASS';
    console.log('PHASE41_REAL_NATIVE_PASS: disposable Worker and NEW D1; synthetic admin/opening, auth, lookup, concurrent CAS, idempotency');
    console.log('PHASE41_BACKUP_RESTORE_PASS: full fictional D1 state restored to second new DB; SHA256 '+digest);
  }catch(_){
    console.log('PHASE41_SAFE_STAGE_FAILURE: '+phase);
    throw Error('PHASE41_REMOTE_FAILED_'+phase);
  }finally{
    // Do not allow errors in cleanup to be hidden behind a passed test.
    if(workerDeployed){
      try {
        const own=await workerCheck(workerToken,cfg.worker);
        assert.equal(own.status,200,'DEDICATED_WORKER_DISAPPEARED');
        const kind=preflightWorker(own.body);
        if(kind==='ours'){
          const disabled=makeDisabledConfig(dir);
          // Wrangler >=4.97: JSON null removes each named ephemeral secret
          // in the SAME upload as the inert Worker code. No value is logged.
          const purgeFile=path.join(dir,'p41-purge-secrets.json');
          writeMode600(purgeFile,JSON.stringify(purgeJSON()));
          try {
            wrangler(['deploy','--config',disabled,'--secrets-file',purgeFile],workerToken,180000);
          } catch {
            // Fail-closed but recover when null-removal in deploy is rejected.
            // Deploy inert code BEFORE any non-atomic purge.
            console.log('PHASE41_INERT_DEPLOY_FALLBACK: use bulk null purge');
            wrangler(['deploy','--config',disabled],workerToken,180000);
          }
          let survivors=listSecretNames(disabled,workerToken);
          assert.ok(survivors.every(n=>TEMP_SECRETS.includes(n)),
            'UNRECOGNIZED_SECRET_ON_DEDICATED_WORKER');
          if(survivors.length){
            // Observed in real run #44955367034: deploy --secrets-file
            // succeeded but all five null-target secrets survived.
            console.log('PHASE41_SECRET_BULK_REQUIRED: '+survivors.length);
            wrangler(['secret','bulk',purgeFile,'--config',disabled],workerToken,180000);
            survivors=listSecretNames(disabled,workerToken);
          }
          assert.deepEqual(survivors,[],
            'EPHEMERAL_SECRETS_SURVIVED_DISABLING');
          const after=await workerCheck(workerToken,cfg.worker);
          assert.equal(after.status,200);
          assert.equal(preflightWorker(after.body),'ours');
          assert.ok(after.body.includes('fixture_disabled'),
            'INERT_WORKER_NOT_CONFIRMED');
          console.log('PHASE41_DEDICATED_WORKER_DISABLED: no D1/API routes and zero residual secrets');
        } else {
          console.log('PHASE41_ORIGINAL_STARTER_PRESERVED');
        }
      }catch {
        clean=false;
        console.log('PHASE41_WORKER_DISABLE_FAILED: do not reuse; manual dedicated-worker review required');
      }
    }
    for(const [id,name] of [[restore,cfg.restore],[db,cfg.db]]){
      if(!id)continue;
      try{
        await dbDetail(token,id,name);
        assert.notEqual(id,cfg.baseId);
        await cf('DELETE','/d1/database/'+id,token);
        console.log('PHASE41_TEMP_D1_CLEANED: '+name);
      }catch{clean=false;console.log('PHASE41_D1_CLEANUP_FAILED: manual isolated-resource review required: '+name)}
    }
    try{await checkOld(token,cfg.baseId)}catch{clean=false;console.log('PHASE41_ORIGINAL_D1_POSTCHECK_FAILED')}
    fs.rmSync(dir,{recursive:true,force:true});
    if(!clean)process.exitCode=1;
  }
  assert.ok(passed&&clean,'PHASE41_NOT_COMPLETE');
  console.log('PHASE41_ALL_RESOURCES_CLEANED: original two D1 only, dedicated Worker disabled; no real data moved');
}
async function checkOldAfter(token,baseId,names){
  const list=await listing(token);
  identity(list,baseId,names);
  // There are no operations that write either original database.
}
if(process.argv[2]==='self-test')selfTest();
else if(process.argv[2]==='run')run().catch(e=>{console.error(e.message);process.exitCode=1});
else{console.error('Usage: self-test | run');process.exitCode=1}
