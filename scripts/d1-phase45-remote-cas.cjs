#!/usr/bin/env node
'use strict';
// Phase45: REAL Cloudflare D1 REST CAS in a completely NEW disposable DB only.
// No Worker, LINE, GAS, business API, user record, old-DB write, or migration.
// REST batch is NOT proof of native Worker D1Database.batch behavior.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=
  require('./d1-phase14-readonly-postcheck.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const ORIGINAL='zenryoku-smash-staging-d1',FIXTURE='zenryoku-smash-d1-atomic-fixture-stage';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const NOW=1795300000;
const H=s=>createHash('sha256').update(s).digest('hex');
const ROOT=path.resolve(__dirname,'..');
const SCHEMA='d1-staging/phase45/auth-state-fixture-candidate.sql';
const QUERIES='d1-staging/phase45/atomic-queries.json';
const Q=JSON.parse(fs.readFileSync(path.join(ROOT,QUERIES),'utf8'));
let calls=0;
function guard(e){
  assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
  assert.equal(e.GITHUB_EVENT_NAME,'push');
  assert.equal(e.GITHUB_REF,'refs/heads/main');
  assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
  assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT);
  assert.match(e.D1_STAGE_DATABASE_ID||'',UUID);
  assert.ok((e.D1_STAGE_API_TOKEN||'').length>=20);
  assert.match(e.GITHUB_RUN_ID||'',/^[0-9]{8,15}$/);
  const name='zenryoku-smash-p45-'+e.GITHUB_RUN_ID+'-cas';
  assert.match(name,/^zenryoku-smash-p45-[0-9]{8,15}-cas$/);
  assert.ok(name.length<63 && ![ORIGINAL,FIXTURE].includes(name));
  return {name,base:e.D1_STAGE_DATABASE_ID.toLowerCase()};
}
function selftest(){
  assert.throws(()=>guard({}));
  const g=guard({GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
    GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main',
    D1_STAGE_ACCOUNT_ID:ACCOUNT,CLOUDFLARE_ACCOUNT_ID:ACCOUNT,
    D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',
    D1_STAGE_API_TOKEN:'synthetic_non_secret_only',
    GITHUB_RUN_ID:'44976538752'});
  assert.equal(g.name,'zenryoku-smash-p45-44976538752-cas');
  assert.equal(Q.claim.length,2);assert.equal(Q.complete.length,3);
  assert.match(Q.claim[0],/phase='pending'/);
  assert.match(Q.complete[0],/phase='claimed'/);
  assert.doesNotMatch(JSON.stringify(Q),/ledger_rows|members|GAS_/);
  const ddl=fs.readFileSync(path.join(ROOT,SCHEMA),'utf8');
  assert.equal(ddl.match(/^CREATE TABLE /gm).length,4);
  assert.doesNotMatch(ddl,/^\s*(?:DROP|INSERT|DELETE|UPDATE|ALTER|ATTACH)\b/im);
  console.log('PASS Phase45 remote guard selftest: owner, runID, exact old DB and 4 fixture tables');
}
async function request(method,pathPart,token,body,okCodes=[200,201,204]){
  assert.ok(++calls<=105,'TOO_MANY_CLOUDFLARE_REQUESTS');
  assert.match(pathPart,/^\/d1\/database(?:\?per_page=100&page=1|\/[a-f0-9-]{36}(?:\/query)?)?$/);
  const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+pathPart,{
    method,redirect:'error',signal:AbortSignal.timeout(25000),
    headers:{authorization:'Bearer '+token,accept:'application/json',
      ...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  if(!okCodes.includes(response.status))throw Error('D1_STATUS_'+response.status);
  if(method==='DELETE' && response.status===204)return {success:true};
  const json=await response.json().catch(()=>null);
  if(json?.success!==true)throw Error('D1_RESPONSE_ERROR');
  return json;
}
async function list(token){
  const x=await request('GET','/d1/database?per_page=100&page=1',token);
  assert.ok(Array.isArray(x.result)&&!(x.result_info?.total_pages>1));
  return x.result;
}
async function detail(token,id,name){
  assert.match(id,UUID);
  const x=await request('GET','/d1/database/'+id,token);
  assert.equal(x.result?.name,name,'UNKNOWN_DATABASE_OWNER');
}
function identity(dbs,base,name,id){
  assert.equal(dbs.length,id?3:2,'UNEXPECTED_DATABASE_RESOURCES');
  const orig=dbs.filter(x=>x.name!==name);
  const fixture=checkIdentity(orig,base);
  if(id){
    const isolated=dbs.filter(x=>x.name===name);
    assert.equal(isolated.length,1);
    assert.equal(isolated[0].uuid.toLowerCase(),id);
    assert.notEqual(id,base);assert.notEqual(id,fixture);
  } else assert.equal(dbs.filter(x=>x.name===name).length,0);
  return fixture;
}
async function read(token,id,sql){
  assert.match(id,UUID);
  assert.ok(/^SELECT /i.test(sql) && !sql.includes(';'));
  const r=await request('POST','/d1/database/'+id+'/query',token,{sql});
  assert.equal(r.result?.length,1);
  assert.equal(r.result[0].success,true);
  return r.result[0].results;
}
async function oldCheck(token,base,name,id){
  const two=await list(token);
  const fixture=identity(two,base,name,id);
  const original=(await read(token,base,sourceSQL()))[0];
  const fixtureState=(await read(token,fixture,fixtureSQL()))[0];
  compare(original,fixtureState);
  return {source:JSON.stringify(original),fixture:JSON.stringify(fixtureState)};
}
async function queryOwned(token,owned,id,sql,params=[]){
  assert.equal(id,owned,'WRITE_REFUSED_TO_NON_OWNED_D1');
  assert.match(sql,/^(CREATE TABLE|CREATE INDEX|INSERT |UPDATE |SELECT )/i);
  assert.ok(!sql.includes(';'),'ONE_STATEMENT_ONLY');
  const r=await request('POST','/d1/database/'+id+'/query',token,{sql,params});
  assert.equal(r.result.length,1);
  assert.equal(r.result[0].success,true);
  return r.result[0];
}
async function batchOwned(token,owned,id,which,params){
  assert.equal(id,owned,'BATCH_REFUSED_TO_NON_OWNED_D1');
  assert.ok(['claim','complete'].includes(which));
  const sql=Q[which];
  assert.equal(params.length,sql.length);
  const r=await request('POST','/d1/database/'+id+'/query',token,
    {batch:sql.map((statement,i)=>({sql:statement,params:params[i]}))});
  assert.equal(r.result?.length,sql.length,'D1_BATCH_RETURN_LENGTH');
  assert.ok(r.result.every(x=>x.success===true));
  return r.result.map(x=>Number(x.meta?.changes));
}
async function exercise(token,id){
  const state=H('Phase45-remote-state-A'),browser=H('Phase45-remote-browser-A');
  const other=H('Phase45-remote-browser-B'),nonce=H('Phase45-remote-nonce');
  const insBrowser='INSERT INTO p45_auth_browsers(browser_hash,expires_at) VALUES(?,?)';
  const insAttempt='INSERT INTO p45_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)';
  for(const b of [browser,other]){
    const r=await queryOwned(token,id,id,insBrowser,[b,NOW+1800]);
    assert.equal(Number(r.meta?.changes),1);
  }
  const row=await queryOwned(token,id,id,insAttempt,
    [state,browser,nonce,'aesgcm:synthetic-placeholder','fictional-iv',NOW+300]);
  assert.equal(Number(row.meta?.changes),1);
  const claim=async (c,b=browser,t=NOW,s=state)=>
    batchOwned(token,id,id,'claim',[
      [c,t,s,b,t,b,t],
      ['evt-claim-'+c,t,s,c]
    ]);
  assert.deepEqual(await claim('wrong-browser',other),[0,0]);
  assert.deepEqual(await claim('too-late',browser,NOW+301),[0,0]);
  const race=await Promise.all(Array.from({length:5},(_,i)=>claim('remote-claim-'+i)));
  assert.equal(race.filter(x=>JSON.stringify(x)==='[1,1]').length,1);
  assert.equal(race.filter(x=>JSON.stringify(x)==='[0,0]').length,4);
  const winner=race.findIndex(x=>x[0]===1),cid='remote-claim-'+winner;
  assert.deepEqual(await claim('replayed'),[0,0]);
  const claimed=(await read(token,id,
    "SELECT COUNT(*) AS n FROM p45_auth_audit WHERE event='claimed'"))[0];
  assert.equal(Number(claimed.n),1);
  const complete=async (c,session,s=state,k=cid)=>
    batchOwned(token,id,id,'complete',[
      [c,NOW+1,s,k,NOW+1],
      [H(session),'aesgcm:synthetic-subject',H('fictional-csrf'),NOW+901,s,c],
      ['evt-complete-'+c,NOW+1,s,c]
    ]);
  const completed=await Promise.all(Array.from({length:5},(_,i)=>
    complete('remote-complete-'+i,'remote-session-'+i)));
  assert.equal(completed.filter(x=>JSON.stringify(x)==='[1,1,1]').length,1);
  assert.equal(completed.filter(x=>JSON.stringify(x)==='[0,0,0]').length,4);
  const n=(await read(token,id,'SELECT COUNT(*) AS n FROM p45_auth_sessions'))[0];
  assert.equal(Number(n.n),1,'SESSION_DOUBLE_ISSUE');
  console.log('PHASE45_REAL_REST_CAS_PASS: concurrent 5 requests, exactly one claim and one session, no code exchange');

  // Deliberately violate session unique constraint inside the atomic batch.
  // An unsuccessful batch must not change completion state nor create audit.
  const another=H('Phase45-remote-state-B');
  await queryOwned(token,id,id,insAttempt,
    [another,browser,nonce,'aesgcm:synthetic-placeholder','fictional-iv',NOW+300]);
  assert.deepEqual(await claim('second-claim',browser,NOW,another),[1,1]);
  const prior='remote-complete-'+completed.findIndex(x=>x[0]===1);
  const firstSession=H('remote-session-'+completed.findIndex(x=>x[0]===1));
  const bad=[
    [ 'should-rollback',NOW+1,another,'second-claim',NOW+1 ],
    [ firstSession,'aesgcm:synthetic-subject',H('fictional-csrf'),NOW+901,another,'should-rollback' ],
    [ 'evt-fault',NOW+1,another,'should-rollback' ]
  ];
  let failed=false;
  try{await batchOwned(token,id,id,'complete',bad)}catch{failed=true}
  assert.equal(failed,true,'UNIQUE_VIOLATION_MUST_FAIL');
  const stage=(await read(token,id,
    "SELECT phase,completion_id FROM p45_auth_attempts WHERE state_hash='"+another+"'"))[0];
  assert.equal(stage.phase,'claimed','BATCH_MUST_ROLLBACK_COMPLETION');
  assert.equal(stage.completion_id,null);
  const audit=(await read(token,id,
    "SELECT COUNT(*) AS n FROM p45_auth_audit WHERE event='completed'"))[0];
  assert.equal(Number(audit.n),1,'FAULT_CREATED_AUDIT');
  assert.deepEqual(await complete('safe-second','new-unique-session',another,'second-claim'),[1,1,1]);
  console.log('PHASE45_REAL_REST_ATOMIC_ROLLBACK_PASS: failed session insert preserved claimed state and audit');
  const summary=(await read(token,id,
    "SELECT (SELECT COUNT(*) FROM p45_auth_attempts) AS attempts,(SELECT COUNT(*) FROM p45_auth_sessions) AS sessions,(SELECT COUNT(*) FROM p45_auth_audit) AS events"))[0];
  assert.deepEqual(Object.values(summary).map(Number),[2,2,4]);
}
async function run(e=process.env){
  const cfg=guard(e),token=e.D1_STAGE_API_TOKEN;
  let created=null,clean=true,stage='PRECHECK';
  try{
    const before=await oldCheck(token,cfg.base,cfg.name,null);
    stage='CREATE_NEW_DISPOSABLE_D1';
    const made=await request('POST','/d1/database',token,{name:cfg.name});
    assert.equal(made.result?.name,cfg.name);
    assert.match(made.result?.uuid||'',UUID);
    created=made.result.uuid.toLowerCase();
    assert.notEqual(created,cfg.base);
    await detail(token,created,cfg.name);
    identity(await list(token),cfg.base,cfg.name,created);
    stage='APPLY_ONLY_FOUR_NEW_TABLES';
    const schema=fs.readFileSync(path.join(ROOT,SCHEMA),'utf8')
      .replace(/^--.*$/gm,'').trim();
    const statements=schema.split(';').map(s=>s.trim()).filter(Boolean);
    assert.equal(statements.filter(s=>s.startsWith('CREATE TABLE')).length,4);
    assert.ok(statements.every(s=>/^(CREATE TABLE|CREATE INDEX) p45_/.test(s)));
    for(const sql of statements){
      await queryOwned(token,created,created,sql);
    }
    stage='REAL_D1_REST_CAS';
    await exercise(token,created);
    stage='READ_ONLY_ORIGINAL_CHECK';
    const after=await oldCheck(token,cfg.base,cfg.name,created);
    assert.deepEqual(after,before,'ORIGINAL_D1_DRIFT');
    console.log('PHASE45_ORIGINAL_TWO_D1_READ_ONLY_INVARIANT_PASS');
    stage='SUCCESS';
  }catch(_){
    console.log('PHASE45_REMOTE_NO_GO_STAGE: '+stage);
    throw Error('PHASE45_REMOTE_FAILED_'+stage);
  }finally{
    if(created){
      try{
        await detail(token,created,cfg.name);
        assert.notEqual(created,cfg.base);
        const li=await list(token);
        identity(li,cfg.base,cfg.name,created);
        await request('DELETE','/d1/database/'+created,token);
        console.log('PHASE45_DISPOSABLE_D1_DELETED');
      }catch(_){clean=false;console.log('PHASE45_DELETE_FAILED: dedicated fixture review required')}
    }
    try{await oldCheck(token,cfg.base,cfg.name,null)}
    catch(_){clean=false;console.log('PHASE45_POSTCHECK_FAILED')}
    if(!clean)process.exitCode=1;
  }
  assert.ok(clean && stage==='SUCCESS','PHASE45_INCOMPLETE');
  console.log('PHASE45_REAL_D1_REST_PASS_CLEANED: no Worker or production and 47 GAS_ONLY unchanged');
}
if(process.argv[2]==='self-test')selftest();
else if(process.argv[2]==='run')run().catch(e=>{console.error(e.message);process.exitCode=1});
else{console.error('Usage: self-test | run');process.exitCode=1;}
