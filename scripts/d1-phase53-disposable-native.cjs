#!/usr/bin/env node
'use strict';
// Phase53 ACTUAL Cloudflare native test ONLY on fresh, disposable run-ID D1s.
// No legacy Sheets/Form reads/migrations, no real LINE identities/admin/balance,
// no existing D1 writes, no production or business Worker modifications.
// Fixed Phase45 idle Worker is reused with its existing per-Worker Editor token.
// A failed or unknown preflight forbids ALL Cloudflare writes.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {randomBytes,createHash}=require('node:crypto');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=
  require('./d1-phase14-readonly-postcheck.cjs');
const ROOT=path.resolve(__dirname,'..');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const WORKER='zenryoku-smash-p45-native-fixture-stage';
const DISABLED='d1-staging/phase45/precreated-disabled-worker.mjs';
const ACTIVE='d1-staging/phase53/disposable-native-audit-worker.mjs';
const MARKER='ZS_PHASE53_TEMP_NATIVE_AUDIT_20261122';
const DISABLED_MARKER='ZS_PHASE45_PRECREATED_DISABLED_20261122';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const H=s=>createHash('sha256').update(s).digest('hex');
const rand=()=>randomBytes(32).toString('base64url');
let budget=0;
function config(e) {
  assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
  assert.equal(e.GITHUB_REF,'refs/heads/main');
  assert.equal(e.GITHUB_EVENT_NAME,'push');
  assert.equal(e.D1_PHASE45_FIXED_WORKER_ENABLED,'true');
  assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
  assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT);
  assert.match(e.D1_STAGE_DATABASE_ID||'',UUID);
  assert.ok((e.D1_STAGE_API_TOKEN||'').length>20);
  assert.ok((e.D1_PHASE45_SCOPED_WORKER_TOKEN||'').length>20);
  assert.match(e.GITHUB_RUN_ID||'',/^[0-9]{8,15}$/);
  const name='zenryoku-smash-p53-'+e.GITHUB_RUN_ID;
  assert.ok(name.length<55);
  const native=name+'-native',restore=name+'-restore';
  for(const n of [native,restore]){
    assert.match(n,/^zenryoku-smash-p53-[0-9]{8,15}-(native|restore)$/);
    assert.ok(!n.includes('staging-api'));
  }
  return {native,restore,base:e.D1_STAGE_DATABASE_ID.toLowerCase(),
    run:e.GITHUB_RUN_ID,worker:WORKER};
}
function selfTest(){
  assert.throws(()=>config({}));
  const e={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
    GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
    D1_PHASE45_FIXED_WORKER_ENABLED:'true',
    D1_STAGE_ACCOUNT_ID:ACCOUNT,CLOUDFLARE_ACCOUNT_ID:ACCOUNT,
    D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',
    D1_STAGE_API_TOKEN:'fictional_temporary_api_token_only',
    D1_PHASE45_SCOPED_WORKER_TOKEN:'fictional_worker_scope_only',
    GITHUB_RUN_ID:'44998717493'};
  const c=config(e);
  assert.equal(c.native,'zenryoku-smash-p53-44998717493-native');
  for(const bad of [{GITHUB_REF:'refs/heads/feature'},
    {GITHUB_EVENT_NAME:'pull_request'},
    {D1_PHASE45_FIXED_WORKER_ENABLED:'false'},
    {D1_STAGE_DATABASE_ID:'bogus'},
    {GITHUB_REPOSITORY:'some/other'}]){
    assert.throws(()=>config({...e,...bad}));
  }
  assert.equal(workerStateKind(
    fs.readFileSync(path.join(ROOT,DISABLED),'utf8')),'disabled');
  assert.throws(()=>workerStateKind('export default {fetch(){return 200}}'));
  const source=fs.readFileSync(path.join(ROOT,ACTIVE),'utf8');
  assert.ok(source.includes(MARKER));
  assert.ok(source.includes('db.batch('));
  assert.ok(source.includes("env.P53_FRESH_DB"));
  assert.doesNotMatch(source,/GAS_WEB_APP_URL|LINE_LOGIN_CHANNEL_ID|ledger_rows|api\.line\.me/);
  assert.doesNotMatch(source,/^export\s+(?:const|function)\s+(?:setup|admin|opening)/m);
  const schema=fs.readFileSync(path.join(ROOT,'d1-staging/phase53/minimal-new-app-fixture.sql'),'utf8');
  assert.equal((schema.match(/^CREATE TABLE /gm)||[]).length,2);
  assert.doesNotMatch(schema,/CREATE TABLE (?:ledger_rows|operation_audit|practices)/);
  const driver=fs.readFileSync(__filename,'utf8');
  assert.ok(driver.includes("'--remote','--no-schema','--output',dataBackup"));
  assert.ok(driver.includes("stage='RESTORE_VERSIONED_SCHEMA_INTO_OWN_D1'"));
  assert.ok(driver.includes("stage='IMPORT_EXPORTED_DATA_INTO_OWN_D1'"));
  assert.ok(!driver.includes('restore-candidate.sql'));

  const p51=fs.readFileSync(path.join(ROOT,
    'd1-staging/phase51/single-d1-authority-candidate.sql'),'utf8');
  assert.ok(p51.includes('p51_member_withdraw_atomic'));
  assert.ok(p51.includes('p51_ack_event_atomic'));
  const q=JSON.parse(fs.readFileSync(path.join(ROOT,
    'd1-staging/phase51/single-d1-review-queries.json'),'utf8'));
  for(const k of ['insertInspection','acknowledgeInspection']){
    assert.ok(q[k].includes(':cookie_hash')&&q[k].includes(':browser_hash')&&
      q[k].includes(':csrf_hash')&&q[k].includes('p51_authority_fence'));
  }
  console.log('PHASE53_OFFLINE_GUARD_PASS: main-push gate, ownership, fake schema, isolated Worker only');
}
function workerStateKind(source){
  assert.ok(typeof source==='string'&&source.length>0&&source.length<12000);
  if(source.includes(DISABLED_MARKER)&&source.includes('fixture_disabled'))return 'disabled';
  assert.ok(!source.includes(MARKER));
  assert.match(source,/export\s+default\s*\{/);
  assert.match(source,/new\s+Response\s*\(/);
  assert.match(source,/Hello\s+(?:World|Worker)!?/i);
  assert.doesNotMatch(source,/P53_FRESH_DB|P45_FRESH_DB|GAS_WEB_APP_URL|LINE_LOGIN_CHANNEL_ID/);
  return 'starter';
}
function wrangler(args,token,timeout=210000){
  try{return execFileSync('npx',['--yes','wrangler@4',...args],{
    cwd:ROOT,encoding:'utf8',timeout,stdio:['ignore','pipe','pipe'],
    env:{...process.env,CLOUDFLARE_API_TOKEN:token}
  })}catch(err){
    const raw=String(err?.stderr||'').replace(/\x1b\[[0-9;]*m/g,'');
    const classes=[
      ['FOREIGN_KEY',/foreign.key|FOREIGN KEY constraint/i],
      ['SQLITE_CONSTRAINT',/constraint failed|SQLITE_CONSTRAINT/i],
      ['SYNTAX',/syntax error|parse error/i],
      ['DUPLICATE',/already exists|duplicate/i],
      ['MISSING_TABLE',/no such table|no such column/i],
      ['D1_ERROR',/D1_ERROR/i],
      ['AUTH',/unauthorized|forbidden|HTTP 403/i],
      ['EXECUTE_FILE',/execute|import|query/i]
    ];
    const found=classes.filter(x=>x[1].test(raw)).map(x=>x[0]);
    console.log('PHASE53_WRANGLER_FAILURE_CATEGORY: '+args[0]+' '+(found.join(',')||'UNKNOWN'));
    // Only diagnostic error lines, redacted. Never print raw SQL, params,
    // credentials, tokens, Subject/LINE IDs, HMACs, or full worker config.
    const lines=raw.split(/\r?\n/).filter(x=>/error|failed|cause|sqlite|parse/i.test(x))
      .filter(x=>!/authorization|bearer|api.token|secret/i.test(x)).slice(-4);
    for(let line of lines){
      line=line.replace(/\b[a-f0-9]{64}\b/gi,'<HASH>')
        .replace(/\b[A-Za-z0-9_-]{43}\b/g,'<TOKEN>')
        .replace(/['"][^'"]{1,300}['"]/g,'<LITERAL>')
        .replace(/[0-9]{8,15}/g,'<RUN>')
        .slice(0,170);
      console.log('PHASE53_REDACTED_WRANGLER_ERROR: '+line);
    }
    throw Error('WRANGLER_'+args[0].toUpperCase()+'_FAILED');
  }
}
function cfgFile(dir,name,obj){
  const p=path.join(dir,name+'.json');
  fs.writeFileSync(p,JSON.stringify(obj),{mode:0o600});return p;
}
function workerConfig(dir,c,name,id){
  return cfgFile(dir,'active-worker',{
    name:WORKER,main:path.join(ROOT,ACTIVE),
    compatibility_date:'2026-11-22',workers_dev:true,preview_urls:false,
    vars:{P53_DISPOSABLE:'true',P53_RUN_ID:c.run},
    d1_databases:[{binding:'P53_FRESH_DB',database_name:name,database_id:id}]
  });
}
function disabledConfig(dir){
  return cfgFile(dir,'inactive-worker',{
    name:WORKER,main:path.join(ROOT,DISABLED),
    compatibility_date:'2026-11-22',workers_dev:true,preview_urls:false,
    vars:{P53_DISPOSABLE:'false'}
  });
}
function dbConfig(dir,db,id,label){
  return cfgFile(dir,label,{name:WORKER,
    compatibility_date:'2026-11-22',
    d1_databases:[{binding:'P53_FRESH_DB',database_name:db,database_id:id}]});
}
function secretNames(dir,token){
  const out=wrangler(['secret','list','--format','json','--config',disabledConfig(dir)],token,75000);
  const parsed=JSON.parse(out.trim());
  assert.ok(Array.isArray(parsed));
  return parsed.map(x=>x.name);
}
async function api(method,suffix,token,body,allow=[200,201,204]){
  assert.ok(++budget<200,'CLOUDFLARE_CALL_BUDGET');
  assert.ok(suffix==='/d1/database?per_page=100&page=1'||
    suffix==='/d1/database'||
    /^\/d1\/database\/[0-9a-f-]{36}(?:\/query)?$/.test(suffix)||
    suffix==='/workers/scripts/'+WORKER,'CLOUDFLARE_ENDPOINT_DENIED');
  if(suffix==='/d1/database'&&method==='POST')
    assert.match(body?.name||'',/^zenryoku-smash-p53-[0-9]{8,15}-(native|restore)$/);
  if(suffix==='/workers/scripts/'+WORKER)assert.equal(method,'GET');
  const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+suffix,{
    method,redirect:'error',signal:AbortSignal.timeout(28000),
    headers:{Authorization:'Bearer '+token,Accept:'application/json',
      ...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  if(!allow.includes(res.status))throw Error('CF_HTTP_'+res.status);
  if(suffix.startsWith('/workers/scripts/')){
    return {status:res.status,body:res.status===200?await res.text():''};
  }
  if(method==='DELETE'&&res.status===204)return {success:true};
  const response=await res.json().catch(()=>null);
  assert.equal(response?.success,true,'CF_RESPONSE_INVALID');
  return response;
}
const list=async token=>{
  const x=await api('GET','/d1/database?per_page=100&page=1',token);
  assert.ok(Array.isArray(x.result)&&!(x.result_info?.total_pages>1));
  return x.result;
};
function identities(dbs,base,extras={}){
  const names=Object.keys(extras);
  assert.equal(dbs.length,2+names.length,'UNEXPECTED_D1_IN_ACCOUNT');
  const original=dbs.filter(x=>!names.includes(x.name));
  const fixture=checkIdentity(original,base);
  for(const [name,id] of Object.entries(extras)){
    assert.match(id,UUID);
    const matches=dbs.filter(x=>x.name===name&&x.uuid?.toLowerCase()===id);
    assert.equal(matches.length,1,'RUN_ID_DB_OWNER_MISMATCH');
    assert.notEqual(id,base);
    assert.notEqual(id,fixture);
  }
  return fixture;
}
async function oldInvariant(token,base,extras={}){
  const fixture=identities(await list(token),base,extras);
  const previous=(await select(token,base,sourceSQL()))[0];
  const generated=(await select(token,fixture,fixtureSQL()))[0];
  compare(previous,generated);
  return {previous,generated};
}
async function select(token,id,sql,params=[]){
  assert.match(id,UUID);
  assert.ok(/^SELECT /i.test(sql)&&!sql.includes(';'),'READ_ONLY_SQL_ONLY');
  const r=await api('POST','/d1/database/'+id+'/query',token,{sql,params});
  assert.equal(r.result?.length,1);
  assert.equal(r.result[0]?.success,true);
  return r.result[0].results;
}
async function ownedWrite(token,id,owned,sql,params=[]){
  assert.equal(id,owned,'WRITE_ONLY_NEW_D1');
  assert.ok(/^(INSERT INTO (members|p51_authority_fence|p51_bff_session|p51_manual_case)|CREATE TRIGGER p53_|DROP TRIGGER p53_)/.test(sql),
    'RESTRICTED_FIXTURE_SQL');
  const r=await api('POST','/d1/database/'+id+'/query',token,{sql,params});
  assert.equal(r.result?.[0]?.success,true);
  return r.result[0];
}
async function detail(token,id,name){
  assert.match(id,UUID);
  const x=await api('GET','/d1/database/'+id,token);
  assert.equal(x.result?.name,name);
}
async function makeDB(token,name){
  const d=await api('POST','/d1/database',token,{name});
  assert.equal(d.result?.name,name);assert.match(d.result?.uuid||'',UUID);
  return d.result.uuid.toLowerCase();
}
function workerURL(output){
  const urls=[...output.matchAll(/https:\/\/[a-z0-9.-]+\.workers\.dev/g)].map(x=>x[0])
    .filter(x=>new URL(x).hostname.startsWith(WORKER+'.'));
  const unique=[...new Set(urls)];
  assert.equal(unique.length,1,'FIXTURE_WORKER_URL_MISSING');
  return new URL(unique[0]).origin;
}
async function hit(origin,key,route,method='GET',body){
  const response=await fetch(origin+route,{
    method,redirect:'manual',signal:AbortSignal.timeout(24000),
    headers:{'x-p53-fixture-key':key,
      ...(body?{'content-type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  let parsed;
  try{parsed=await response.json()}catch{}
  return {status:response.status,data:parsed};
}
function params(c){
  const make=label=>H('P53 SYNTHETIC '+c.run+' '+label+' '+c.run);
  const ref=letter=>({
    binding:make('binding'),browser_hash:make('browser'),
    case_ref:'CASE_P53_'+c.run+'_'+letter,
    cookie_hash:make('cookie'),csrf_hash:make('csrf'),
    inspection_ref:'INSPECT_P53_'+c.run+'_'+letter,
    operation:'setup.opening',revision:1,scope:make('scope'),
    session_hash:make('session')
  });
  return {make,ref};
}
async function seed(token,id,c){
  const {make,ref}=params(c);
  const now=Math.floor(Date.now()/1000);
  const line='U'+make('synthetic-subject').slice(0,32);
  const other='U'+make('synthetic-subject-other').slice(0,32);
  for(const item of [
    {sql:'INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,?,?)',
      args:['P53_MEMBER_A','FAKE PHASE53 OWNER',line,1,1]},
    {sql:'INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,?,?)',
      args:['P53_MEMBER_B','FAKE PHASE53 OTHER',other,1,1]},
    {sql:'INSERT INTO p51_authority_fence VALUES(?,?,?,?,?)',
      args:['P53_MEMBER_A',make('scope'),make('binding'),1,'active']},
    {sql:'INSERT INTO p51_authority_fence VALUES(?,?,?,?,?)',
      args:['P53_MEMBER_B',make('other-scope'),make('other-binding'),1,'active']},
    {sql:'INSERT INTO p51_bff_session(session_hash,cookie_hash,member_id,owner_scope_hmac,browser_hash,csrf_hash,authority_revision,expires_at) VALUES(?,?,?,?,?,?,?,?)',
      args:[make('session'),make('cookie'),'P53_MEMBER_A',make('scope'),make('browser'),make('csrf'),1,now+900]},
    ...['A01','B01','C01','D01'].map(letter=>({
      sql:'INSERT INTO p51_manual_case VALUES(?,?,?,?,?,?,?)',
      args:[ref(letter).case_ref,make('scope'),'setup.opening',make('binding'),1,'manual_review',now-60]
    }))
  ]){
    const x=await ownedWrite(token,id,id,item.sql,item.args);
    assert.equal(Number(x.meta?.changes),1,'SEED_NOT_ONE_ROW');
  }
}
const count=(arr,x)=>arr.filter(x).length;
function snapshotTables(){
  return [
    ['members','member_id'],
    ['p51_authority_fence','member_id'],
    ['p51_bff_session','session_hash'],
    ['p51_manual_case','case_ref'],
    ['p51_inspection','inspection_ref'],
    ['p51_inspection_event','event_seq'],
    ['p51_authority_event','event_seq'],
    ['p53_batch_probe','probe_id']
  ];
}
async function snapshot(token,id){
  const o={};
  for(const [t,order] of snapshotTables())o[t]=await select(token,id,'SELECT * FROM '+t+' ORDER BY '+order);
  o.triggers=await select(token,id,
    "SELECT name FROM sqlite_master WHERE type='trigger' AND name LIKE 'p51_%' ORDER BY name");
  return o;
}
async function exercise(origin,key,token,id,c,dir,dbCfg){
  const {ref}=params(c);
  const state=async()=>{
    const r=await hit(origin,key,'/p53/state');
    assert.equal(r.status,200);return r.data;
  };
  const unauth=await hit(origin,'incorrect-secret','/p53/owner');
  console.log('PHASE53_DIAG_UNAUTH_HTTP: '+unauth.status);
  assert.equal(unauth.status,404);
  const owner=await hit(origin,key,'/p53/owner');
  console.log('PHASE53_DIAG_OWNER_HTTP: '+owner.status);
  assert.equal(owner.status,200);
  assert.equal(owner.data?.marker,MARKER);
  assert.equal(owner.data?.runId,c.run);
  const post=(route,body)=>hit(origin,key,route,'POST',body);
  for(const suffix of ['A01','B01','C01','D01']){
    const inspection=await post('/p53/inspect',ref(suffix));
    console.log('PHASE53_DIAG_INSPECTION_'+suffix+': '+inspection.status+' '+
      (inspection.data?.step||'ok')+'/'+(inspection.data?.reason||'none'));
    assert.equal(inspection.status,200);
  }
  const duplicate=await post('/p53/inspect',ref('A01'));
  console.log('PHASE53_DIAG_DUPLICATE_INSPECTION: '+duplicate.status);
  assert.equal(duplicate.status,409);
  const result=await Promise.all(Array.from({length:8},()=>post('/p53/ack',ref('A01'))));
  console.log('PHASE53_DIAG_ACK_PARALLEL_STATUS: '+result.map(x=>x.status).sort().join(','));
  const sample=result.find(x=>x.status!==200);
  if(sample){
    const data=sample.data||{};
    // No parameter values, SQL, cookies or tokens may enter Actions logs.
    const safeReason=['binding','schema','constraint','sql','other'].includes(data.reason)?
      data.reason:'none';
    const safeStep=['guard','recognized','insert_inspection','batch_ack',
      'member_role','withdraw'].includes(data.step)?data.step:'none';
    const changed=Number.isSafeInteger(data.changed)?data.changed:-1;
    const event=Number.isSafeInteger(data.event)?data.event:-1;
    console.log('PHASE53_DIAG_ACK_409_SAMPLE: step='+safeStep+
      ' reason='+safeReason+' changes='+changed+' event='+event);
  }
  for(const x of result.filter(x=>x.status!==200&&x.status!==409))
    console.log('PHASE53_DIAG_ACK_ERROR: '+(x.data?.step||'unknown')+'/'+(x.data?.reason||'unknown'));
  assert.equal(result.filter(x=>x.status===200).length,1,'ACK_WINNER_NOT_ONE');
  assert.equal(result.filter(x=>x.status===409).length,7,'ACK_LOSERS_NOT_SEVEN');
  assert.equal((await post('/p53/ack',ref('A01'))).status,409);
  console.log('PHASE53_NATIVE_BATCH_ACK_8_PARALLEL_ONE_WINNER_PASS');
  let s=await state();
  assert.equal(count(s.events,x=>x.inspection_ref===ref('A01').inspection_ref),1);
  assert.equal(count(s.inspections,x=>x.inspection_ref===ref('A01').inspection_ref&&x.acknowledged===1),1);
  // Fail the exact same SQLite statement's AFTER UPDATE audit trigger.
  const target=ref('B01').inspection_ref;
  const fault="CREATE TRIGGER p53_fault_audit BEFORE INSERT ON p51_inspection_event WHEN NEW.inspection_ref='"+target+"' BEGIN SELECT RAISE(ABORT,'fictional_audit_failure'); END";
  const faultPath=path.join(dir,'p53-fault.sql');
  fs.writeFileSync(faultPath,fault+';', {mode:0o600});
  wrangler(['d1','execute',c.native,'--remote','--file',faultPath,'--config',dbCfg],token);
  assert.equal((await post('/p53/ack',ref('B01'))).status,409);
  s=await state();
  assert.equal(count(s.inspections,x=>x.inspection_ref===target&&x.acknowledged===1),0);
  assert.equal(count(s.events,x=>x.inspection_ref===target),0);
  const clear=path.join(dir,'p53-unfault.sql');
  fs.writeFileSync(clear,'DROP TRIGGER p53_fault_audit;',{mode:0o600});
  wrangler(['d1','execute',c.native,'--remote','--file',clear,'--config',dbCfg],token);
  assert.equal((await post('/p53/ack',ref('B01'))).status,200);
  console.log('PHASE53_NATIVE_ACK_AUDIT_TRIGGER_ROLLBACK_PASS');
  // Invalid second statement of native batch aborts the first write.
  assert.equal((await post('/p53/rollback',{probe:'fault'})).status,409);
  s=await state();assert.equal(s.batch.length,0);
  console.log('PHASE53_NATIVE_FAILED_BATCH_ALL_ROLLBACK_PASS');
  // A third acknowledgement is historical even if the role is later revoked.
  const cAck=await post('/p53/ack',ref('C01'));
  console.log('PHASE53_DIAG_ACK_C01: '+cAck.status);
  assert.equal(cAck.status,200);
  const demoted=await post('/p53/role',{member:'P53_MEMBER_A',mode:'demote'});
  console.log('PHASE53_DIAG_ROLE_A_STATUS: '+demoted.status+
    ' updated='+(demoted.data?.changed??-1)+' effects='+(demoted.data?.writeEffects??-1));
  assert.equal(demoted.status,200);
  s=await state();
  assert.deepEqual(s.fences.find(x=>x.member_id==='P53_MEMBER_A'),
    {member_id:'P53_MEMBER_A',revision:2,status:'revoked'});
  assert.equal(s.sessions.find(x=>x.member_id==='P53_MEMBER_A')?.revoked,1);
  assert.equal((await post('/p53/ack',ref('D01'))).status,409);
  const last=await post('/p53/role',{member:'P53_MEMBER_B',mode:'demote'});
  console.log('PHASE53_DIAG_LAST_ADMIN_REJECT: '+last.status);
  assert.equal(last.status,409,
    'LAST_ADMIN_DEMOTED');
  const withdrew=await post('/p53/withdraw',{member:'P53_MEMBER_A'});
  console.log('PHASE53_DIAG_WITHDRAW_A_STATUS: '+withdrew.status+
    ' updated='+(withdrew.data?.changed??-1)+' effects='+(withdrew.data?.writeEffects??-1));
  assert.equal(withdrew.status,200);
  s=await state();
  assert.equal(s.members.some(x=>x.member_id==='P53_MEMBER_A'),false);
  assert.equal(s.fences.find(x=>x.member_id==='P53_MEMBER_A')?.revision,3);
  assert.equal(s.events.length,3);
  assert.deepEqual(s.authorityEvents.map(x=>x.kind),['role_changed','withdrawal']);
  assert.equal(s.inspections.filter(x=>x.acknowledged===1).length,3);
  console.log('PHASE53_NATIVE_ROLE_REVOKE_WITHDRAW_SESSION_LAST_ADMIN_PASS');
  const native=await snapshot(token,id);
  assert.equal(native.members.length,1);
  assert.equal(native.p51_inspection_event.length,3);
  assert.equal(native.p51_authority_event.length,2);
  return native;
}
function summary(line){
  if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,'- '+line+'\n');
}
async function run(e=process.env){
  const c=config(e);
  const token=e.D1_STAGE_API_TOKEN,workerToken=e.D1_PHASE45_SCOPED_WORKER_TOKEN;
  const dir=fs.mkdtempSync(path.join(e.RUNNER_TEMP||os.tmpdir(),'p53-native-'));
  let nativeId=null,restoreId=null,attempted=false,ownedWorker=false;
  let passed=false,clean=true,stage='READ_ONLY_PREFLIGHT';
  const createdNames=[c.native,c.restore];
  try{
    const before=await oldInvariant(token,c.base);
    const listing=await list(token);
    assert.ok(createdNames.every(name=>!listing.some(x=>x.name===name)),'RUN_ID_NAME_ALREADY_EXISTS');
    stage='SCOPED_WORKER_PREFLIGHT';
    const state=await api('GET','/workers/scripts/'+WORKER,workerToken,undefined,[200,404]);
    assert.equal(state.status,200,'PRECREATED_WORKER_UNAVAILABLE');
    const kind=workerStateKind(state.body);
    const secrets=secretNames(dir,workerToken);
    assert.deepEqual(secrets,[],'DEDICATED_WORKER_NOT_SECRET_FREE');
    ownedWorker=true;
    console.log('PHASE53_WORKER_OWNERSHIP_AND_ZERO_SECRETS_PASS: '+kind);
    stage='CREATE_RUN_ID_NATIVE_D1';
    nativeId=await makeDB(token,c.native);
    await detail(token,nativeId,c.native);
    await oldInvariant(token,c.base,{[c.native]:nativeId});
    stage='APPLY_MINIMAL_MEMBERS_AND_P51_CANDIDATE';
    const dbCfg=dbConfig(dir,c.native,nativeId,'native-db');
    for(const file of [
      'd1-staging/phase53/minimal-new-app-fixture.sql',
      'd1-staging/phase51/single-d1-authority-candidate.sql'
    ]){
      wrangler(['d1','execute',c.native,'--remote','--file',
        path.join(ROOT,file),'--config',dbCfg],token);
    }
    assert.equal((await select(token,nativeId,'SELECT COUNT(*) AS n FROM members'))[0].n,0);
    stage='SYNTHETIC_SEED';
    await seed(token,nativeId,c);
    stage='DEPLOY_ONLY_FIXED_SCOPED_WORKER';
    const key=rand();
    const secretPath=cfgFile(dir,'probe-secret',{P53_PROBE_KEY:key});
    const liveCfg=workerConfig(dir,c,c.native,nativeId);
    attempted=true; // rollback must run even if deployment response is lost
    const output=wrangler(['deploy','--config',liveCfg,
      '--secrets-file',secretPath],workerToken,190000);
    const origin=workerURL(output);
    const source=await api('GET','/workers/scripts/'+WORKER,workerToken);
    assert.equal(source.status,200);
    assert.ok(source.body.includes(MARKER),'UNKNOWN_WORKER_SOURCE');
    stage='NATIVE_WORKER_D1_BATCH_AUDIT_AND_REVOCATION';
    const original=await exercise(origin,key,token,nativeId,c,dir,dbCfg);
    stage='NATIVE_EXPORT_BACKUP';
    const backup=path.join(dir,'native-export.sql');
    wrangler(['d1','export',c.native,'--remote','--output',backup,
      '--config',dbCfg,'--skip-confirmation'],token,220000);
    const dumped=fs.readFileSync(backup,'utf8');
    assert.ok(dumped.length>1500&&dumped.length<1000000,'BACKUP_BOUNDS');
    for(const table of snapshotTables().map(x=>x[0]))
      assert.ok(dumped.includes(table),'BACKUP_MISSING_'+table);
    assert.ok(!/CREATE TABLE ["']?(ledger_rows|payments|practices)["']?/i.test(dumped),
      'OLD_BUSINESS_SCHEMA_IN_EXPORT');
    const digest=H(dumped);
    // Cloudflare D1 supports data-only export. Restore the exact versioned
    // Phase53+Phase51 schema/trigger DDL first, and import only exported
    // synthetic rows. The full export is retained as an additional one-run
    // backup integrity check, but is not re-executed as a trigger-rich SQL
    // program: Wrangler d1 execute rejected that full dump (syntax offset).
    stage='EXPORT_NATIVE_DATA_ONLY_BACKUP';
    const dataBackup=path.join(dir,'native-data-only.sql');
    wrangler(['d1','export',c.native,'--remote','--no-schema','--output',dataBackup,
      '--config',dbCfg,'--skip-confirmation'],token,220000);
    const rowsDump=fs.readFileSync(dataBackup,'utf8');
    assert.ok(rowsDump.length>200&&rowsDump.length<500000,'DATA_BACKUP_SIZE');
    assert.ok(/INSERT\s+INTO\s+["']?members\b/i.test(rowsDump),
      'DATA_BACKUP_MEMBERS_MISSING');
    assert.ok(!/\b(?:CREATE\s+(?:TABLE|TRIGGER)|ALTER\s+TABLE|DROP\s+(?:TABLE|TRIGGER))\b/i.test(rowsDump),
      'DATA_BACKUP_MUST_NOT_MODIFY_SCHEMA');
    assert.ok(!/\b(?:ledger_rows|payments|practices|GAS_WEB_APP_URL|LINE_LOGIN_CHANNEL_ID)\b/i.test(rowsDump),
      'DATA_BACKUP_UNEXPECTED_BUSINESS_TABLE');
    const normalized=rowsDump.replace(
      /^\s*(?:BEGIN(?:\s+TRANSACTION)?|COMMIT|END)\s*;\s*$/gmi,'');
    const restoreSQL=path.join(dir,'restore-data-only.sql');
    fs.writeFileSync(restoreSQL,normalized,{mode:0o600});
    const dataDigest=H(rowsDump);
    stage='CREATE_RUN_ID_RESTORE_D1';
    restoreId=await makeDB(token,c.restore);
    await detail(token,restoreId,c.restore);
    await oldInvariant(token,c.base,{[c.native]:nativeId,[c.restore]:restoreId});
    stage='RESTORE_VERSIONED_SCHEMA_INTO_OWN_D1';
    const restoreCfg=dbConfig(dir,c.restore,restoreId,'restore-db');
    for(const file of [
      'd1-staging/phase53/minimal-new-app-fixture.sql',
      'd1-staging/phase51/single-d1-authority-candidate.sql'
    ]){
      wrangler(['d1','execute',c.restore,'--remote','--file',
        path.join(ROOT,file),'--config',restoreCfg],token);
    }
    stage='IMPORT_EXPORTED_DATA_INTO_OWN_D1';
    wrangler(['d1','execute',c.restore,'--remote','--file',
      restoreSQL,'--config',restoreCfg],token,220000);
    const restored=await snapshot(token,restoreId);
    assert.deepEqual(restored,original,'NATIVE_BACKUP_RESTORE_PARITY_FAIL');
    console.log('PHASE53_NATIVE_BACKUP_RESTORE_EXACT_ROWS_AND_TRIGGERS_PASS: full='+digest+' data='+dataDigest);
    stage='ORIGINAL_TWO_D1_POSTCHECK';
    const after=await oldInvariant(token,c.base,{[c.native]:nativeId,[c.restore]:restoreId});
    assert.deepEqual(after,before,'ORIGINAL_TWO_D1_DRIFT');
    console.log('PHASE53_ORIGINAL_TWO_D1_READ_ONLY_INVARIANT_PASS');
    summary('Native Phase53 disposable D1: BFF-free fixture Worker D1.batch ACK 8 parallel winner=1, audit and batch rollback, role/withdrawal/session CAS PASS');
    summary('Native Phase53 export into independent restore D1: exact rows/triggers parity PASS; SHA256 '+digest);
    passed=true;stage='PASS';
  }catch(e){
    console.log('PHASE53_NATIVE_FAIL_CLOSED_STAGE: '+stage);
    if(e?.code==='ERR_ASSERTION'){
      const safe=String(e.message||'').replace(/\b[a-f0-9]{64}\b/gi,'<HASH>')
        .replace(/\b[A-Za-z0-9_-]{43}\b/g,'<TOKEN>').slice(0,240);
      console.log('PHASE53_DIAG_ASSERTION: '+safe.replace(/\s+/g,' '));
    }else console.log('PHASE53_DIAG_ERROR_CLASS: '+String(e?.name||'error'));
    throw Error('PHASE53_NATIVE_FAILURE_AT_'+stage);
  }finally{
    // Disable the ONLY pre-created dedicated fixture Worker and remove secret
    // before deleting D1. A failed Worker update must NOT touch business Worker.
    if(attempted&&ownedWorker){
      try{
        const current=await api('GET','/workers/scripts/'+WORKER,workerToken,undefined,[200,404]);
        assert.equal(current.status,200);
        assert.ok(current.body.includes(MARKER)||
          ['disabled','starter'].includes(workerStateKind(current.body)),
          'WORKER_SOURCE_OWNER_MISMATCH');
        const disabled=disabledConfig(dir);
        const purge=cfgFile(dir,'purge-secret',{P53_PROBE_KEY:null});
        let output;
        try{
          output=wrangler(['deploy','--config',disabled,'--secrets-file',purge],
            workerToken,190000);
        }catch{
          console.log('PHASE53_DISABLED_WORKER_DEPLOY_FALLBACK');
          output=wrangler(['deploy','--config',disabled],workerToken,190000);
        }
        let remaining=secretNames(dir,workerToken);
        assert.ok(remaining.every(n=>n==='P53_PROBE_KEY'),'FOREIGN_SECRET_ON_FIXTURE');
        if(remaining.length){
          wrangler(['secret','bulk',purge,'--config',disabled],workerToken,190000);
          remaining=secretNames(dir,workerToken);
        }
        assert.deepEqual(remaining,[],'P53_SECRET_NOT_PURGED');
        const again=await api('GET','/workers/scripts/'+WORKER,workerToken);
        assert.equal(workerStateKind(again.body),'disabled');
        const publicResponse=await fetch(workerURL(output)+'/p53/owner',{
          redirect:'manual',signal:AbortSignal.timeout(20000)});
        assert.equal(publicResponse.status,503);
        assert.equal(publicResponse.headers.get('x-zs-p45-disabled'),DISABLED_MARKER);
        assert.equal(await publicResponse.text(),'fixture_disabled');
        console.log('PHASE53_FIXED_WORKER_DISABLED_ZERO_SECRETS_NO_D1_BINDING_PASS');
      }catch{
        clean=false;
        console.log('PHASE53_WORKER_DISABLE_NOT_VERIFIED: inspect ONLY '+WORKER);
      }
    }
    // Resolve a missing create response by unique run-ID name only if the
    // preflight proved both names absent. Never delete unknown DBs.
    for(const [name,id] of [[c.restore,restoreId],[c.native,nativeId]]){
      try{
        const current=await list(token);
        const match=current.filter(x=>x.name===name);
        assert.ok(match.length<=1,'DUPLICATE_RUN_ID_NAME');
        if(!match.length)continue;
        const actual=match[0].uuid?.toLowerCase();
        assert.match(actual||'',UUID);
        if(id)assert.equal(actual,id,'RUN_ID_OWNER_MISMATCH');
        assert.notEqual(actual,c.base);
        await detail(token,actual,name);
        const result=await api('DELETE','/d1/database/'+actual,token);
        assert.equal(result.success,true);
        console.log('PHASE53_DISPOSABLE_D1_DELETED: '+name);
      }catch{
        clean=false;
        console.log('PHASE53_MANUAL_CLEANUP_REQUIRED: '+name);
      }
    }
    try{
      await oldInvariant(token,c.base);
      console.log('PHASE53_ONLY_ORIGINAL_TWO_D1_REMAIN_PASS');
    }catch{clean=false;console.log('PHASE53_POST_CLEANUP_D1_OWNER_FAILURE')}
    fs.rmSync(dir,{recursive:true,force:true});
    if(!clean)process.exitCode=1;
  }
  assert.ok(passed&&clean,'PHASE53_NOT_CLEANED_OR_FAILED');
  summary('Phase53 cleanup PASS: both run-ID temporary D1 removed, only original two D1 remain, fixed Worker disabled with zero secrets');
  console.log('PHASE53_NATIVE_DISPOSABLE_CAS_RESTORE_CLEANED_PASS');
}
if(process.argv[2]==='self-test')selfTest();
else if(process.argv[2]==='run')run().catch(e=>{
  console.error(e.message);process.exitCode=1;
});
else {console.error('usage: self-test | run');process.exitCode=1}
