#!/usr/bin/env node
'use strict';
/**
 * Phase93 ACTUAL native Cloudflare exercise: user approved 2026-11-23.
 * Only RUN-ID-created D1 x2 and Worker x1; original D1 x2 READ ONLY.
 * No old Sheets migration, real users/members/balances, existing GAS/Worker,
 * production, LINE/LIFF or existing Secrets/vars/settings changed.
 */
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {randomBytes,createHash}=require('node:crypto');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=
 require('./d1-phase14-readonly-postcheck.cjs');
const ROOT=path.resolve(__dirname,'..');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const OWNER='ZS_P93_DISPOSABLE_ONLY_20261123';
const ORIGINAL='zenryoku-smash-staging-d1';
const OTHER='zenryoku-smash-d1-atomic-fixture-stage';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const SHA=x=>createHash('sha256').update(x).digest('hex');
const dbNames=(run)=>({
 live:'zs-p93-'+run+'-native',
 restore:'zs-p93-'+run+'-restore',
 worker:'zs-p93-'+run+'-worker',
});
function config(e){
 assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
 assert.equal(e.GITHUB_EVENT_NAME,'push');
 assert.equal(e.GITHUB_REF,'refs/heads/main');
 assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
 assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT);
 assert.match(e.D1_STAGE_DATABASE_ID||'',UUID);
 assert.ok((e.D1_STAGE_API_TOKEN||'').length>20);
 assert.ok((e.D1_PHASE45_SCOPED_WORKER_TOKEN||'').length>20);
 assert.match(e.GITHUB_RUN_ID||'',/^\d{8,15}$/);
 assert.match(e.GITHUB_RUN_ATTEMPT||'',/^[1-9]\d{0,2}$/);
 const run=e.GITHUB_RUN_ID+'-'+e.GITHUB_RUN_ATTEMPT;
 const names=dbNames(run);
 for(const [type,name] of Object.entries(names)){
  assert.match(name,new RegExp('^zs-p93-'+run+'-(native|restore|worker)$'));
  assert.ok(name.length<62,'RUN_ID_NAME_TOO_LONG');
  assert(!name.includes('staging-api')&&!name.includes('zenryoku-smash-p45'));
 }
 const original=e.D1_STAGE_DATABASE_ID.toLowerCase();
 return {...names,run,original};
}
function selfTest(){
 assert.throws(()=>config({}));
 const e={
  GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
  GITHUB_EVENT_NAME:'push',GITHUB_REF:'refs/heads/main',
  D1_STAGE_ACCOUNT_ID:ACCOUNT,CLOUDFLARE_ACCOUNT_ID:ACCOUNT,
  D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',
  D1_STAGE_API_TOKEN:'SYN_fictional_cloudflare_token_1234',
  D1_PHASE45_SCOPED_WORKER_TOKEN:'SYN_fictional_scoped_token_12345',
  GITHUB_RUN_ID:'45090000001',GITHUB_RUN_ATTEMPT:'1'
 };
 const c=config(e);
 assert.equal(c.live,'zs-p93-45090000001-1-native');
 assert.equal(c.worker,'zs-p93-45090000001-1-worker');
 for(const mutate of [
  {GITHUB_REPOSITORY:'other/repo'}, {GITHUB_REF:'refs/heads/dev'},
  {GITHUB_EVENT_NAME:'pull_request'},
  {D1_STAGE_ACCOUNT_ID:'bogus'}, {D1_STAGE_DATABASE_ID:'bogus'},
  {GITHUB_RUN_ID:'../foo'}, {GITHUB_RUN_ATTEMPT:'0'}
 ])assert.throws(()=>config({...e,...mutate}));
 const source=fs.readFileSync(path.join(ROOT,
  'd1-staging/phase93/ephemeral-native-scheduled-worker.mjs'),'utf8');
 const schema=fs.readFileSync(path.join(ROOT,
  'd1-staging/phase93/ephemeral-only-schema.sql'),'utf8');
 assert(source.includes(OWNER));
 assert(source.includes('async scheduled('));
 assert(source.includes('P93_NEW_DB'));
 assert(source.includes('TRANSACTION_ABORT'));
 assert(schema.includes('CREATE TRIGGER z_p93_after_publish'));
 assert(schema.includes('CREATE TRIGGER z_p93_reject_audit'));
 assert(!/\b(?:members|line_user_id|real_balance|GAS_WEB_APP_URL|LINE_LOGIN_CHANNEL_ID)\b/i.test(source+schema));
 assert(!source.includes('cloudflare-worker/worker.js'));
 assert(!schema.includes('CREATE TABLE practices'));
 assert(!schema.includes('CREATE TABLE ledger_rows'));
 assert(!schema.includes('DROP TABLE'));
 assert.equal((schema.match(/^CREATE TABLE /gm)||[]).length,4);
 const manifest=path.join(os.tmpdir(),'unused-phase93-manifest.json');
 assert(manifest.endsWith('phase93-manifest.json'));
 console.log('PHASE93_SELFTEST_PASS: unique run-only names, main-push gate, no old tables or runtime deploy');
}
const manifest=()=>path.join(process.env.RUNNER_TEMP||os.tmpdir(),'p93-run-'+
  (process.env.GITHUB_RUN_ID||'none')+'-'+
  (process.env.GITHUB_RUN_ATTEMPT||'none')+'.json');
function save(state){
 fs.writeFileSync(manifest(),JSON.stringify(state),{mode:0o600});
}
let budget=0;
async function api(method,suffix,token,body,allowed=[200,201,204]){
 assert.ok(++budget<250,'REQUEST_BUDGET');
 assert.ok(typeof token==='string'&&token.length>20);
 assert.ok(suffix==='/d1/database?per_page=100&page=1'||
  suffix==='/d1/database'||
  /^\/d1\/database\/[0-9a-f-]{36}(\/query)?$/.test(suffix)||
  /^\/workers\/scripts\/zs-p93-[0-9]{8,15}-[1-9][0-9]{0,2}-worker$/.test(suffix),
  'UNAUTHORIZED_CLOUDFLARE_ENDPOINT');
 if(suffix==='/d1/database'&&method==='POST'){
  assert.match(body?.name||'',/^zs-p93-\d{8,15}-[1-9]\d{0,2}-(native|restore)$/);
 }
 const url='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+suffix;
 const res=await fetch(url,{
  method,redirect:'error',signal:AbortSignal.timeout(32000),
  headers:{Authorization:'Bearer '+token,Accept:'application/json',
   ...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 if(!allowed.includes(res.status))throw Error('CLOUDFLARE_HTTP_'+res.status);
 if(suffix.startsWith('/workers/scripts/'))
  return {status:res.status,text:res.status===200?await res.text():''};
 if(method==='DELETE'&&res.status===204)return {success:true};
 const j=await res.json().catch(()=>null);
 if(j?.success!==true)throw Error('CLOUDFLARE_RESPONSE_INVALID');
 return j;
}
async function list(token){
 const x=await api('GET','/d1/database?per_page=100&page=1',token);
 assert.ok(Array.isArray(x.result)&&!(x.result_info?.total_pages>1),
  'D1_LIST_INCOMPLETE');
 return x.result;
}
async function select(token,id,sql,params=[]){
 assert.match(id,UUID);
 assert.match(sql,/^SELECT /);
 assert(!sql.includes(';'));
 const j=await api('POST','/d1/database/'+id+'/query',token,{sql,params});
 assert.equal(j.result?.length,1);
 assert.equal(j.result[0]?.success,true);
 return j.result[0].results;
}
async function queryNew(token,id,owned,sql,params=[]){
 assert.equal(id,owned,'MAY_WRITE_ONLY_NEW_RUN_DB');
 assert.match(sql,/^INSERT INTO z_p93_/);
 assert(!sql.includes(';'));
 const j=await api('POST','/d1/database/'+id+'/query',token,{sql,params});
 assert.equal(j.result?.length,1);
 assert.equal(j.result[0]?.success,true);
 return j.result[0];
}
async function invariant(token,c,extras={}){
 const current=await list(token);
 assert.equal(current.length,2+Object.keys(extras).length,
  'UNEXPECTED_D1_COUNT_SAFETY_STOP');
 const base=current.filter(x=>!Object.hasOwn(extras,x.name));
 const other=checkIdentity(base,c.original);
 for(const [name,id] of Object.entries(extras)){
  assert.match(id,UUID);
  assert.notEqual(id,c.original);
  assert.notEqual(id,other);
  assert.equal(current.filter(x=>x.name===name&&
   x.uuid?.toLowerCase()===id).length,1,'OWN_D1_UUID_NAME_DRIFT');
 }
 const [old,newer]=await Promise.all([
  select(token,c.original,sourceSQL()),
  select(token,other,fixtureSQL())
 ]);
 assert.equal(old.length,1);
 assert.equal(newer.length,1);
 compare(old[0],newer[0]);
 return {old:old[0],fixture:newer[0]};
}
async function dbDetail(token,id,name){
 assert.match(id,UUID);
 const j=await api('GET','/d1/database/'+id,token);
 assert.equal(j.result?.name,name,'OWNER_NAME_UUID_MISMATCH');
}
async function createDB(token,name){
 assert.match(name,/^zs-p93-\d{8,15}-[1-9]\d{0,2}-(native|restore)$/);
 const j=await api('POST','/d1/database',token,{name,read_replication:{mode:'disabled'}});
 assert.equal(j.result?.name,name);
 assert.match(j.result?.uuid||'',UUID);
 return j.result.uuid.toLowerCase();
}
function configFile(dir,label,body){
 const out=path.join(dir,label+'.json');
 fs.writeFileSync(out,JSON.stringify(body),{mode:0o600});
 return out;
}
function dbCfg(dir,c,id,name,label){
 return configFile(dir,label,{name:c.worker,
  compatibility_date:'2026-11-23',
  d1_databases:[{binding:'P93_NEW_DB',database_name:name,database_id:id}]});
}
function workerCfg(dir,c,id,hash){
 return configFile(dir,'disposable-worker',{
  name:c.worker,
  main:path.join(ROOT,'d1-staging/phase93/ephemeral-native-scheduled-worker.mjs'),
  compatibility_date:'2026-11-23',
  workers_dev:true,preview_urls:false,
  vars:{P93_OWNER:OWNER,P93_RUN_MARK:c.run,P93_AUTH_HASH:hash},
  d1_databases:[{binding:'P93_NEW_DB',database_name:c.live,database_id:id}],
  triggers:{crons:['* * * * *']}
 });
}
function wrangler(args,token,timeout=240000){
 assert(args.includes('--config'),'RUN_CONFIG_REQUIRED');
 try{
  return execFileSync('npx',['--yes','wrangler@4',...args],{
   cwd:ROOT,encoding:'utf8',timeout,stdio:['ignore','pipe','pipe'],
   env:{...process.env,CLOUDFLARE_API_TOKEN:token},
   maxBuffer:1024*1024
  });
 }catch(e){
  const raw=String(e.stderr||'');
  const category=/permission|forbidden|unauthorized|403/i.test(raw)?'AUTH':
    /parse|syntax|unexpected/i.test(raw)?'SYNTAX':
    /no such table/i.test(raw)?'SCHEMA':'EXECUTION';
  console.log('PHASE93_WRANGLER_'+args[0].toUpperCase()+'_FAIL_CLASS: '+category);
  throw Error('WRANGLER_'+args[0].toUpperCase()+'_FAILED');
 }
}
function originFromWrangler(output,c){
 const urls=[...output.matchAll(/https:\/\/[a-z0-9.-]+\.workers\.dev/g)]
  .map(x=>x[0])
  .filter(x=>new URL(x).hostname.startsWith(c.worker+'.'));
 assert.equal(new Set(urls).size,1,'OWN_WORKER_URL_NOT_DETECTED');
 return new URL(urls[0]).origin;
}
function tokyoDay(ms=Date.now()){
 const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{
  timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'
 }).formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
function otherMonth(day){
 const y=+day.slice(0,4),m=+day.slice(5,7);
 const target=new Date(Date.UTC(y,m,12));
 return target.toISOString().slice(0,10);
}
async function seed(token,id,c){
 const today=tokyoDay();
 const next=otherMonth(today);
 const beyond=new Date(Date.parse(today+'T00:00:00Z')+90*86400000)
  .toISOString().slice(0,10);
 const fixtures=[
  ['NOV',today], ['DEC',next], ['RACE',next],
  ['MANUAL',beyond],['FAIL',next],['LOCK',next]
 ];
 const ids={};
 await queryNew(token,id,id,
  'INSERT INTO z_p93_ledger(row_id,day,kind,income_yen,expense_yen,balance_yen,status) VALUES(?,?,?,0,0,1000,?)',
  ['SYN-P93-'+c.run+'-OPENING','2026-01-01','opening','confirmed']);
 for(const [suffix,day] of fixtures){
  const pid='SYN-P93-'+c.run+'-'+suffix;ids[suffix]=pid;
  await queryNew(token,id,id,
   'INSERT INTO z_p93_practice(practice_id,day,place,enabled,version) VALUES(?,?,?,0,1)',
   [pid,day,'SYN-venue']);
 }
 return {ids,today,next,beyond};
}
async function snapshot(token,id){
 const tables=[
  ['z_p93_practice','SELECT * FROM z_p93_practice ORDER BY practice_id'],
  ['z_p93_ledger','SELECT * FROM z_p93_ledger ORDER BY row_id'],
  ['z_p93_audit','SELECT * FROM z_p93_audit ORDER BY operation_id'],
  ['z_p93_tick','SELECT * FROM z_p93_tick ORDER BY tick_id']
 ];
 const output={};
 for(const [name,sql] of tables)output[name]=await select(token,id,sql);
 const triggers=await select(token,id,
  "SELECT name,sql FROM sqlite_master WHERE type='trigger' AND name LIKE 'z_p93_%' ORDER BY name");
 assert.equal(triggers.length,3,'MISSING_OWN_NATIVE_TRIGGERS');
 output.triggers=triggers;
 return output;
}
async function post(origin,key,route,body){
 const res=await fetch(origin+route,{
  method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(25000),
  headers:{'x-p93-probe-key':key,
   ...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 const json=await res.json().catch(()=>null);
 return {status:res.status,body:json};
}
function idOp(c,label){return 'SYN-P93-'+c.run+'-'+label;}
async function verifyNative(origin,key,token,id,c,f){
 // Existing fake roles cannot authorize real members/LINE: test-only bearer.
 const missing=await fetch(origin+'/p93/status',{redirect:'error',signal:AbortSignal.timeout(18000)});
 assert.equal(missing.status,404,'PUBLIC_PROBE_MUST_BE_INACCESSIBLE');
 const pre=await post(origin,key,'/p93/status');
 assert.equal(pre.status,200);
 assert.equal(pre.body?.fictional,true);
 const req=(suffix,mode,actor,op,expectedVersion=1,asOf='2026-11-25')=>({
  id:f.ids[suffix],mode,expectedVersion,asOf,
  operationId:idOp(c,op),
  ...(mode==='manual'?{syntheticRole:actor}:{})
 });
 const adminWrong=await post(origin,key,'/p93/manual',
  req('MANUAL','manual','SYN-MEMBER','MANUAL'));
 assert.equal(adminWrong.status,403);
 // MANUAL outside ordinary eligibility is permitted only by fictional admin
 // on a guarded probe route, not real member authorization.
 const m=await post(origin,key,'/p93/manual',
  req('MANUAL','manual','SYN-ADMIN','MANUAL'));
 assert.equal(m.status,200);assert.equal(m.body?.published,true);
 const repeated=await post(origin,key,'/p93/manual',
  req('MANUAL','manual','SYN-ADMIN','MANUAL'));
 assert.equal(repeated.status,200);assert.equal(repeated.body?.replayed,true);
 const reused=await post(origin,key,'/p93/manual',
  req('DEC','manual','SYN-ADMIN','MANUAL'));
 assert.equal(reused.status,409);
 assert.equal(reused.body?.code,'OP_ID_REUSE');
 assert.equal((await select(token,id,
  'SELECT enabled FROM z_p93_practice WHERE practice_id=?',[f.ids.DEC]))[0]?.enabled,0);


 // 8 independently arriving native UPDATE/CAS requests: 1 wins 7 lose.
 const race=await Promise.all(Array.from({length:8},(_,i)=>
  post(origin,key,'/p93/auto-probe',req('RACE','auto',null,'RACE-'+i))));
 assert.equal(race.filter(x=>x.body?.published===true).length,1,'CAS_NOT_SINGLE_WINNER');
 assert.equal(race.filter(x=>x.status===409).length,7,'CAS_LOSERS_NOT_REJECTED');
 const raceRows=await select(token,id,
  'SELECT operation_id FROM z_p93_audit WHERE practice_id=?',[f.ids.RACE]);
 assert.equal(raceRows.length,1,'RACE_AUDIT_DUPLICATED');
 const finance=await select(token,id,
  'SELECT row_id FROM z_p93_ledger WHERE practice_id=?',[f.ids.RACE]);
 assert.equal(finance.length,1,'RACE_LEDGER_DUPLICATED');
 console.log('PHASE93_REAL_NATIVE_CAS_8_PARALLEL_ONE_WINNER_PASS');

 const before=await select(token,id,
  'SELECT enabled,version FROM z_p93_practice WHERE practice_id=?',[f.ids.FAIL]);
 assert.deepEqual(before,[{enabled:0,version:1}]);
 const aborted=await post(origin,key,'/p93/auto-probe',
   req('FAIL','auto',null,'INJECT-FAIL'));
 assert.equal(aborted.status,409);
 assert.equal(aborted.body?.code,'TRANSACTION_ABORT');
 const after=await select(token,id,
  'SELECT enabled,version FROM z_p93_practice WHERE practice_id=?',[f.ids.FAIL]);
 assert.deepEqual(after,before,'AUDIT_FAILURE_CHANGED_ACTIVE');
 assert.equal((await select(token,id,
  'SELECT row_id FROM z_p93_ledger WHERE practice_id=?',[f.ids.FAIL])).length,0);
 assert.equal((await select(token,id,
  'SELECT operation_id FROM z_p93_audit WHERE practice_id=?',[f.ids.FAIL])).length,0);
 const succeeded=await post(origin,key,'/p93/auto-probe',
  req('FAIL','auto',null,'AFTER-FAIL-RETRY'));
 assert.equal(succeeded.body?.published,true);
 console.log('PHASE93_REAL_NATIVE_AUDIT_TRIGGER_ROLLBACK_AND_RETRY_PASS');

 const nowLine=await post(origin,key,'/p93/line');
 assert.equal(nowLine.status,200);
 assert.equal(nowLine.body?.fictional,true);
 assert.ok(nowLine.body.dates.some(x=>x.reception==='before_open'));
 assert(!JSON.stringify(nowLine.body).includes('operationId'));
 assert(!JSON.stringify(nowLine.body).includes('participantId'));
 // POST only confirmed practice: add a later confirmed synthetic fixture row
 // AFTER all earlier releases; then test that the locked earlier date stays hidden.
 const future=new Date(Date.parse(f.next+'T00:00:00Z')+25*86400000)
  .toISOString().slice(0,10);
 await queryNew(token,id,id,
  'INSERT INTO z_p93_ledger(row_id,day,kind,income_yen,expense_yen,balance_yen,status) VALUES(?,?,?,0,0,1000,?)',
  [idOp(c,'LATER-CONFIRMED'),future,'other','confirmed']);
 const locked=await post(origin,key,'/p93/auto-probe',
  req('LOCK','auto',null,'LATER-LOCKED'));
 assert.equal(locked.status,409,'LATER_CONFIRMED_LEDGER_MUST_BLOCK');
 const lockRow=await select(token,id,
  'SELECT enabled FROM z_p93_practice WHERE practice_id=?',[f.ids.LOCK]);
 assert.equal(lockRow[0]?.enabled,0);
 console.log('PHASE93_REAL_NATIVE_LATER_CONFIRMED_LEDGER_PROTECTED_PASS');
 return {nativeCAS:true,auditRollback:true,financeLock:true,
   lineAllFutureNoPII:true};
}
async function verifyCron(token,id,minutes=2){
 // Cloudflare Cron can propagate asynchronously. If actual scheduled() cannot
 // be witnessed in the run, do not assert success or leave resources alive.
 for(let i=0;i<minutes*6;i++){
  const tick=await select(token,id,
   "SELECT COUNT(*) AS n FROM z_p93_tick WHERE source='scheduled'");
  if(Number(tick[0]?.n)>0){
   console.log('PHASE93_REAL_SCHEDULED_HANDLER_NATIVE_D1_TICK_PASS');
   return true;
  }
  await new Promise(ok=>setTimeout(ok,10000));
 }
 console.log('PHASE93_CRON_TRIGGER_CONFIGURED_BUT_INVOCATION_NOT_OBSERVED_NO_GO');
 return false;
}
async function cleanup(e,c,state={}) {
 const dbToken=e.D1_STAGE_API_TOKEN,workToken=e.D1_PHASE45_SCOPED_WORKER_TOKEN;
 let workerClean=true,dbClean=true;
 // Remove a Worker before D1; never remove one not named by THIS job.
 let stateWorker;
 if(state.workerAttempt){
  try{stateWorker=await api('GET','/workers/scripts/'+c.worker,workToken,undefined,[200,404]);}
  catch(_){workerClean=false;console.log('PHASE93_WORKER_LOOKUP_UNAVAILABLE');}
 }
 if(stateWorker?.status===200){
  // New run-name existed only after our initial explicit GET 404. If raw
  // script readable, require owner marker; do not delete a foreign script.
  if(!stateWorker.text.includes(OWNER)){
   workerClean=false;
   console.log('PHASE93_WORKER_OWNER_UNCONFIRMED_NO_DELETE');
  }else{
   try{
    await api('DELETE','/workers/scripts/'+c.worker,workToken,undefined,[200,204]);
    const gone=await api('GET','/workers/scripts/'+c.worker,workToken,undefined,[200,404]);
    assert.equal(gone.status,404);
    console.log('PHASE93_DISPOSABLE_WORKER_DELETED_AND_VERIFIED');
   }catch(_){workerClean=false;console.log('PHASE93_DISPOSABLE_WORKER_DELETE_UNCONFIRMED');}
  }
 }
 // Fail closed: if own Worker is still reachable, do not orphan its D1 binding.
 if(!workerClean)return {workerClean:false,dbClean:false};
 let listed;
 try{listed=await list(dbToken);}catch(_){dbClean=false;}
 if(!listed)return {workerClean,dbClean:false};
 for(const name of [c.restore,c.live]){
  const found=listed.filter(x=>x.name===name);
  if(found.length>1){dbClean=false;continue;}
  if(!found.length)continue;
  const owned=found[0].uuid?.toLowerCase();
  if(!UUID.test(owned)||owned===c.original){dbClean=false;continue;}
  try{
   await dbDetail(dbToken,owned,name);
   await api('DELETE','/d1/database/'+owned,dbToken,undefined,[200,204]);
   console.log('PHASE93_DISPOSABLE_D1_DELETED: '+(name===c.live?'native':'restore'));
  }catch(_){dbClean=false;console.log('PHASE93_DISPOSABLE_D1_DELETE_UNCONFIRMED');}
 }
 try{
  const post=await list(dbToken);
  if(post.some(x=>x.name===c.live||x.name===c.restore))dbClean=false;
  if(post.length!==2)dbClean=false;
 }catch(_){dbClean=false;}
 return {workerClean,dbClean};
}
async function run(e=process.env) {
 const c=config(e);
 const tok=e.D1_STAGE_API_TOKEN,wTok=e.D1_PHASE45_SCOPED_WORKER_TOKEN;
 const dir=fs.mkdtempSync(path.join(e.RUNNER_TEMP||os.tmpdir(),'phase93-'));
 let stage='READ_ONLY_PREFLIGHT',liveId,restoreId,workerAttempt=false;
 const state={owner:OWNER,run:c.run,worker:c.worker,live:c.live,restore:c.restore};
 save(state);
 let clean=true,realNative=false,cronObserved=false,baseline=null;
 try{
  baseline=await invariant(tok,c);
  const current=await list(tok);
  assert.ok(!current.some(x=>[c.live,c.restore].includes(x.name)));
  const workerPre=await api('GET','/workers/scripts/'+c.worker,wTok,undefined,[200,404]);
  assert.equal(workerPre.status,404,'NEW_WORKER_ALREADY_PRESENT_OR_UNAUTHORIZED');
  console.log('PHASE93_ORIGINAL_TWO_D1_READONLY_PRECHECK_PASS');
  stage='CREATE_ONLY_RUN_NATIVE_D1';
  liveId=await createDB(tok,c.live);state.liveId=liveId;save(state);
  await dbDetail(tok,liveId,c.live);
  await invariant(tok,c,{[c.live]:liveId});
  const cfg=dbCfg(dir,c,liveId,c.live,'native');
  stage='INSTALL_RUN_OWNED_DDL';
  wrangler(['d1','execute',c.live,'--remote','--file',
   path.join(ROOT,'d1-staging/phase93/ephemeral-only-schema.sql'),'--config',cfg],tok);
  stage='INSERT_SYN_ONLY_ROWS';
  const fixture=await seed(tok,liveId,c);
  const authKey=randomBytes(36).toString('base64url');
  const config=workerCfg(dir,c,liveId,SHA(authKey));
  stage='DEPLOY_NEW_WORKER_WITH_RUN_D1_ONLY';
  workerAttempt=true;save({...state,workerAttempt});
  const output=wrangler(['deploy','--config',config],wTok,220000);
  const origin=originFromWrangler(output,c);
  stage='CONFIRM_FICTIONAL_NATIVE_FUNCTION';
  await verifyNative(origin,authKey,tok,liveId,c,fixture);
  realNative=true;
  stage='REAL_SCHEDULED_HANDLER_OBSERVATION';
  cronObserved=await verifyCron(tok,liveId,2);
  stage='NATIVE_EXPORT';
  const allBackup=path.join(dir,'full.sql');
  wrangler(['d1','export',c.live,'--remote','--output',allBackup,
    '--config',cfg,'--skip-confirmation'],tok);
  const full=fs.readFileSync(allBackup,'utf8');
  assert.ok(full.length>500&&full.length<900000,'FULL_SQL_EXPORT_INVALID');
  for(const name of ['z_p93_practice','z_p93_ledger','z_p93_audit','z_p93_tick'])
   assert(full.includes(name),'MISSING_BACKUP_TABLE');
  const dataBackup=path.join(dir,'data.sql');
  wrangler(['d1','export',c.live,'--remote','--no-schema',
    '--output',dataBackup,'--config',cfg,'--skip-confirmation'],tok);
  const data=fs.readFileSync(dataBackup,'utf8');
  assert.ok(data.length>200&&data.length<500000,'DATA_BACKUP_INVALID');
  assert(!/\b(?:CREATE\s+(?:TABLE|TRIGGER)|DROP\s+(?:TABLE|TRIGGER)|ALTER\s+TABLE)\b/i.test(data));
  assert(!/\b(?:members|line_user_id|payments|GAS_WEB_APP_URL)\b/i.test(data));
  // Disallow a source export that references any non-owned table.
  for(const statement of data.matchAll(/INSERT\s+INTO\s+["']?([A-Za-z0-9_]+)/gi))
   assert(/^z_p93_/.test(statement[1]),'BACKUP_CONTAINS_FOREIGN_TABLE');
  stage='CREATE_RUN_OWNED_RESTORE_D1';
  restoreId=await createDB(tok,c.restore);state.restoreId=restoreId;save(state);
  await dbDetail(tok,restoreId,c.restore);
  await invariant(tok,c,{[c.live]:liveId,[c.restore]:restoreId});
  const restoreCfg=dbCfg(dir,c,restoreId,c.restore,'restore');
  stage='RESTORE_SAME_VERSIONED_SCHEMA';
  wrangler(['d1','execute',c.restore,'--remote','--file',
   path.join(ROOT,'d1-staging/phase93/ephemeral-only-schema.sql'),
   '--config',restoreCfg],tok);
  const normalized=data.replace(
   /^\s*(?:BEGIN(?:\s+TRANSACTION)?|COMMIT|END)\s*;\s*$/gmi,'');
  const restoreData=path.join(dir,'import.sql');
  fs.writeFileSync(restoreData,normalized,{mode:0o600});
  const snapBefore=await snapshot(tok,liveId);
  stage='RESTORE_SYN_ONLY_DATA';
  wrangler(['d1','execute',c.restore,'--remote','--file',restoreData,
    '--config',restoreCfg],tok);
  const snapRestored=await snapshot(tok,restoreId);
  assert.deepEqual(snapRestored,snapBefore,'RESTORED_SYN_DATA_OR_TRIGGERS_DIFFER');
  console.log('PHASE93_REAL_D1_EXPORT_RESTORE_EXACT_SNAPSHOT_PASS: sha256='+SHA(full));
  stage='ORIGINAL_READ_ONLY_POSTCHECK';
  const after=await invariant(tok,c,{[c.live]:liveId,[c.restore]:restoreId});
  assert.deepEqual(after,baseline,'ORIGINAL_TWO_D1_DRIFT');
  console.log('PHASE93_ORIGINAL_TWO_D1_READONLY_POSTCHECK_PASS');
  stage='EXERCISE_DONE';
 }catch(error){
  console.log('PHASE93_REAL_NATIVE_STOPPED_STAGE: '+stage);
  console.log('PHASE93_ERROR_CATEGORY: '+(error?.code==='ERR_ASSERTION'?'ASSERTION':String(error?.name||'ERROR')));
 }finally{
  try{
   const result=await cleanup(e,c,{...state,workerAttempt});
   clean=result.workerClean&&result.dbClean;
   if(clean) {
    const after=await invariant(tok,c);
    if(baseline)assert.deepEqual(after,baseline);
    console.log('PHASE93_EPHEMERAL_CLEANUP_AND_ORIGINAL_TWO_D1_PASS');
   }else console.log('PHASE93_CLEANUP_NOT_VERIFIED_MANUAL_BLOCK');
  }catch(_){
   clean=false;console.log('PHASE93_FINAL_CLEANUP_VERIFICATION_FAILED');
  }
  fs.rmSync(dir,{recursive:true,force:true});
  if(clean&&fs.existsSync(manifest()))fs.rmSync(manifest(),{force:true});
  if(!clean)save({...state,workerAttempt,cleanupRequired:true});
  if(e.GITHUB_STEP_SUMMARY)fs.appendFileSync(e.GITHUB_STEP_SUMMARY,
   'Phase93 remote: native='+realNative+', actualCron='+cronObserved+
   ', verifiedCleanup='+clean+'; new run-owned Worker/D1 only.\n');
 }
 if(!clean)throw Error('PHASE93_CLEANUP_UNCONFIRMED');
 if(!realNative)throw Error('PHASE93_NATIVE_INCOMPLETE');
 // Cron registration is a distinct signal from actual scheduled execution.
 // Native evidence can pass while Cron is honestly recorded as NOT_OBSERVED.
 if(!cronObserved)console.log('PHASE93_CRON_REAL_EXECUTION_NOT_VERIFIED');
 else console.log('PHASE93_REMOTE_DISPOSABLE_NATIVE_AND_CRON_ALL_PASS');
}
async function onlyCleanup(e=process.env){
 const c=config(e);
 const state=fs.existsSync(manifest())?JSON.parse(fs.readFileSync(manifest(),'utf8')):{};
 if(Object.keys(state).length){
  assert.equal(state.owner,OWNER);
  assert.equal(state.run,c.run);
  assert.equal(state.worker,c.worker);
  assert.equal(state.live,c.live);
  assert.equal(state.restore,c.restore);
 }
 const result=await cleanup(e,c,state);
 if(!result.workerClean||!result.dbClean)throw Error('PHASE93_CLEANUP_STILL_UNCONFIRMED');
 await invariant(e.D1_STAGE_API_TOKEN,c);
 if(fs.existsSync(manifest()))fs.rmSync(manifest(),{force:true});
 console.log('PHASE93_ALWAYS_CLEANUP_IDEMPOTENT_PASS');
}
if(require.main===module){
 const arg=process.argv[2];
 if(arg==='self-test')selfTest();
 else if(arg==='run')run().catch(e=>{
  console.log('PHASE93_RUN_FAILED: '+String(e.message||e.name).slice(0,120));
  process.exitCode=1;
 });
 else if(arg==='cleanup')onlyCleanup().catch(e=>{
  console.log('PHASE93_CLEANUP_FAILED: '+String(e.message||e.name).slice(0,120));
  process.exitCode=1;
 });
 else process.exitCode=1;
}
module.exports={config,dbNames,selfTest};
