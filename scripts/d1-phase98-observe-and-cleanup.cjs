#!/usr/bin/env node
'use strict';
// Phase98: single exact previously deployed Worker + ONE run-ID SYN D1.
// No other Worker, no original D1 writes, no legacy Sheets, no business APIs.
// Initial Phase97 live GET proved exactly two expected bindings and Cron.
// On main only: inspect native results, stop+delete Worker FIRST, then backup,
// restore and delete owned disposable D1s. Unknown state => NO-GO.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=
 require('./d1-phase14-readonly-postcheck.cjs');
const {workerFingerprint,verifyNative}=require('./d1-phase96-one-worker-native-cron.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const NAME='zenryoku-smash-p94-native-cron-fixture-stage';
const NATIVE='zenryoku-smash-p96-45088542595-native';
const RESTORE='zenryoku-smash-p96-45088542595-restore';
const MARKER='ZS_PHASE96_ACTIVE_20261123';
const SCHEMA=path.resolve(__dirname,'../d1-staging/phase96/synthetic_native_only.sql');
const SRC=path.resolve(__dirname,'../d1-staging/phase96/precreated-native-cron-worker.mjs');
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const WD='/workers/scripts/'+NAME;
const WAIT_MS=990000; // 16.5 min: max 15min trigger propagation + margin
const hash=s=>createHash('sha256').update(s).digest('hex');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let calls=0;
function config(e){
 assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
 assert.equal(e.GITHUB_REF,'refs/heads/main');
 assert.equal(e.GITHUB_EVENT_NAME,'push');
 assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
 assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT);
 assert.equal(e.P95_PREFLIGHT_ENABLED,'true');
 assert.match(e.GITHUB_RUN_ID||'',/^[1-9][0-9]{7,19}$/);
 assert.match(e.D1_STAGE_DATABASE_ID||'',UUID);
 assert.ok(typeof e.D1_STAGE_API_TOKEN==='string'&&e.D1_STAGE_API_TOKEN.length>20);
 assert.ok(typeof e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN==='string'&&
  e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN.length>20);
 return {base:e.D1_STAGE_DATABASE_ID.toLowerCase(),d1Token:e.D1_STAGE_API_TOKEN,
  workerToken:e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN};
}
function workerGuard(method,resource){
 assert([WD,WD+'/settings',WD+'/schedules',WD+'/secrets'].includes(resource),
  'P98_ONE_FIXED_WORKER_ONLY');
 assert(
  method==='GET'||
  method==='PUT'&&resource===WD+'/schedules'||
  method==='DELETE'&&resource===WD,
  'P98_WORKER_WRITE_NOT_ALLOWLISTED');
}
function dbGuard(method,resource,body,owned){
 assert(resource==='/d1/database?per_page=100&page=1'&&method==='GET'||
  resource==='/d1/database'&&method==='POST'&&body?.name===RESTORE||
  /^\/d1\/database\/[0-9a-f-]{36}(?:\/query)?$/i.test(resource),
  'P98_D1_UNEXPECTED_ROUTE');
 if(resource==='/d1/database?per_page=100&page=1'||resource==='/d1/database')return;
 const m=/^\/d1\/database\/([0-9a-f-]{36})(\/query)?$/i.exec(resource);
 assert(m,'P98_D1_PATH');
 const id=m[1].toLowerCase(),query=Boolean(m[2]);
 if(query){
  assert.equal(method,'POST','P98_D1_QUERY_POST');
  const sql=body?.sql;
  assert.ok(typeof sql==='string'&&!sql.includes(';'),'P98_SINGLE_SQL');
  if(id===owned.base||id===owned.fixture){
   assert.match(sql,/^SELECT\s/i,'P98_ORIGINAL_D1_READONLY');
  }else{
   assert.ok([owned.native,owned.restore].includes(id),'P98_QUERY_OWNED_ONLY');
   assert.match(sql,/^SELECT\s/i,'P98_NO_DIRECT_D1_WRITES');
  }
 }else{
  assert([owned.native,owned.restore].includes(id),'P98_NEW_UUID_ONLY');
  assert((method==='GET'||method==='DELETE'),'P98_D1_DETAIL_OR_DELETE');
 }
}
async function request(method,route,token,body,owned,which,allow){
 if(which==='worker')workerGuard(method,route);
 else dbGuard(method,route,body,owned);
 assert(++calls<600,'P98_CLOUD_API_BUDGET');
 const r=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+route,{
  method,redirect:'error',signal:AbortSignal.timeout(28000),
  headers:{authorization:'Bearer '+token,accept:'application/json',
   ...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 if(!(allow||[200,201,204]).includes(r.status))
  throw Error('P98_'+which.toUpperCase()+'_'+method+'_HTTP_'+r.status);
 if(which==='worker'&&route===WD&&method==='GET')
  return {status:r.status,source:r.status===200?await r.text():''};
 if(r.status===204)return {status:204,success:true};
 const x=await r.json().catch(()=>null);
 assert.equal(x?.success,true,'P98_CLOUD_RESPONSE_NOT_SUCCESS');
 return {status:r.status,...x};
}
async function worker(method,route,c,body,allow){
 return request(method,route,c.workerToken,body,null,'worker',allow);
}
async function d1(method,route,c,owned,body){
 return request(method,route,c.d1Token,body,owned,'d1');
}
async function list(c,owned){
 const x=await d1('GET','/d1/database?per_page=100&page=1',c,owned);
 assert(Array.isArray(x.result)&&!(x.result_info?.total_pages>1),'P98_D1_LIST_INCOMPLETE');
 return x.result;
}
async function select(c,id,sql,owned,params=[]){
 assert.match(sql,/^SELECT\s/i);assert(!sql.includes(';'));
 const x=await d1('POST','/d1/database/'+id+'/query',c,owned,{sql,params});
 assert.equal(x.result?.length,1);assert.equal(x.result[0].success,true);
 return x.result[0].results;
}
function classifyD1(rows,owned,restoreExpected){
 assert.equal(rows.length,restoreExpected?4:3,'P98_ACCOUNT_D1_COUNT_UNEXPECTED');
 const originals=rows.filter(x=>![NATIVE,RESTORE].includes(x.name));
 const fixture=checkIdentity(originals,owned.base);
 owned.fixture=fixture.toLowerCase();
 const candidate=rows.filter(x=>x.name===NATIVE);
 assert.equal(candidate.length,1,'P98_EXACT_NATIVE_NAME_REQUIRED');
 assert.equal(candidate[0].uuid?.toLowerCase(),owned.native,'P98_NATIVE_UUID_CHANGED');
 if(restoreExpected){
  const restores=rows.filter(x=>x.name===RESTORE);
  assert.equal(restores.length,1);
  assert.equal(restores[0].uuid?.toLowerCase(),owned.restore,'P98_RESTORE_UUID_CHANGED');
 }else assert.equal(rows.filter(x=>x.name===RESTORE).length,0,'P98_RESTORE_ALREADY_EXISTS');
}
async function originalSnapshot(c,owned){
 const a=(await select(c,owned.base,sourceSQL(),owned))[0];
 const b=(await select(c,owned.fixture,fixtureSQL(),owned))[0];
 compare(a,b);
 return {a,b};
}
async function snapshot(c,owned,id){
 assert([owned.native,owned.restore].includes(id));
 const x={};
 for(const t of ['p93_practices','p93_ledger','p93_audit','p93_guard','p96_race_probe'])
  x[t]=await select(c,id,'SELECT * FROM '+t+' ORDER BY 1',owned);
 return x;
}
function ownedSyntheticOnly(s){
 assert.equal(s.p93_practices.length,5,'P98_EXPECT_ONLY_FIVE_SYN_PRACTICES');
 const expected=['BLOCK','FAULT','OUTSIDE','RACE','WIN'].map(x=>'SYN-P93-P96-'+x).sort();
 assert.deepEqual(s.p93_practices.map(x=>x.practice_id).sort(),expected);
 assert(s.p93_practices.every(x=>[0,1].includes(x.enabled)&&[1,2].includes(x.version)),
  'P98_BAD_SYN_PRACTICE_FIELDS');
 assert(s.p93_ledger.length<=3,'P98_UNEXPECTED_LEDGER_COUNT');
 for(const row of s.p93_ledger){
  assert(/^SYN-P96-LATER-CONFIRMED$|^P-SYN-P93-P96-(?:WIN|RACE)$/.test(row.row_id),
   'P98_LEDGER_NOT_SYN_ONLY');
  assert.equal(row.balance_yen,1000);
 }
 assert.equal(s.p93_ledger.filter(x=>x.row_id==='SYN-P96-LATER-CONFIRMED').length,1);
 for(const row of s.p93_audit){
  assert(/^SYN-P93-CRON-(?:HEARTBEAT-\d+|SYN-P93-P96-(?:RACE|WIN))$/.test(row.operation_id),
   'P98_AUDIT_NON_SYN_ENTRY');
  assert.equal(row.actor,'SYN-P96-SCHEDULER');
 }
 assert.deepEqual(s.p93_guard,[],'P98_ORPHAN_GUARD_RESIDUE');
 assert(s.p96_race_probe.length<=1);
 for(const row of s.p96_race_probe)
  assert.equal(row.probe_id,'SYN-P96-RACE');
 return true;
}
function classifyBindings(settings,cron,secrets,source,nativeId){
 assert.equal(settings?.success,true);
 assert.ok(Array.isArray(settings?.result?.bindings));
 const b=settings.result.bindings;
 assert.equal(b.length,2,'P98_ONLY_TWO_KNOWN_BINDINGS');
 assert.equal(new Set(b.map(x=>x.name)).size,2,'P98_DUPLICATE_BINDING');
 const d=b.find(x=>x.name==='P96_RUN_DB');
 const v=b.find(x=>x.name==='P96_DISPOSABLE_ONLY');
 assert.equal(d?.type,'d1','P98_D1_BINDING_TYPE');
 assert.equal((d?.id||d?.database_id)?.toLowerCase(),nativeId,'P98_D1_BINDING_UUID');
 assert.equal(v?.type,'plain_text','P98_FIXTURE_VAR_TYPE');
 assert.equal(v?.text,'SYN-P96-FIXTURE-ONLY','P98_FIXTURE_VAR_VALUE');
 assert.equal(cron?.success,true);
 assert.deepEqual(cron.result?.schedules?.map(x=>x.cron),['* * * * *'],
  'P98_ONLY_EXACT_DISPOSABLE_CRON');
 assert.equal(secrets?.success,true);
 assert.deepEqual(secrets.result,[],'P98_WORKER_SECRET_NOT_ZERO');
 assert.ok(source.includes(MARKER),'P98_SOURCE_MARKER_NOT_OURS');
 assert.ok(source.includes('P96_RUN_DB')&&source.includes('fixture_disabled'),
  'P98_SOURCE_DISPOSABLE_ONLY');
 return true;
}
async function workerState(c,owned){
 const [source,settings,crons,secrets]=await Promise.all([
  worker('GET',WD,c),worker('GET',WD+'/settings',c),
  worker('GET',WD+'/schedules',c),worker('GET',WD+'/secrets',c)
 ]);
 assert.equal(source.status,200,'P98_FIXED_WORKER_MISSING');
 classifyBindings(settings,crons,secrets,source.source,owned.native);
 return {fp:workerFingerprint(source.source)};
}
function nativeProof(s){
 try{verifyNative(s);return {pass:true};}
 catch(err){return {pass:false,reason:String(err.message).slice(0,90)}}
}
async function waitForNative(c,owned){
 const start=Date.now();
 for(let i=0;Date.now()-start<WAIT_MS;i++){
  const s=await snapshot(c,owned,owned.native);
  ownedSyntheticOnly(s);
  const proof=nativeProof(s);
  if(proof.pass){
   console.log('PHASE98_REAL_CLOUD_CRON_AND_NATIVE_BATCH_ALL_ASSERTIONS_PASS');
   console.log('PHASE98_8_NATIVE_CAS_ONE_WIN_LEDGER_AUDIT_ROLLBACK_PASS');
   return {s,proof};
  }
  if(i%12===0)
   console.log('PHASE98_REAL_CRON_PROOF_PENDING: heartbeat_count='+
    s.p93_audit.filter(x=>x.practice_id==='SYN-P93-SCHEDULED-EVENT').length+
    ' race_probe_count='+s.p96_race_probe.length);
  await sleep(15000);
 }
 const s=await snapshot(c,owned,owned.native);
 ownedSyntheticOnly(s);
 const proof=nativeProof(s);
 console.log('PHASE98_REAL_CRON_NATIVE_NOT_ALL_PROVEN_NO_GO: '+proof.reason);
 return {s,proof};
}
async function deleteWorker(c,owned,initialFingerprint){
 const state=await workerState(c,owned);
 assert.equal(state.fp,initialFingerprint,'P98_WORKER_VERSION_CHANGED_BEFORE_DELETE');
 console.log('PHASE98_EXACT_WORKER_OWNERSHIP_RECHECKED_BEFORE_DELETE_PASS');
 const cleared=await worker('PUT',WD+'/schedules',c,{schedules:[]},[200]);
 assert.equal(cleared.success,true,'P98_CRON_CANCEL_FAILED');
 const clearedRead=await worker('GET',WD+'/schedules',c);
 assert.deepEqual(clearedRead.result?.schedules,[],'P98_CRON_CANCEL_NOT_VERIFIED');
 console.log('PHASE98_EXACT_ONE_WORKER_CRON_SCHEDULE_REMOVED_PASS');
 // Worker script itself is pinned by content and exact known bindings.
 const current=await worker('GET',WD,c);
 assert.equal(workerFingerprint(current.source),initialFingerprint,'P98_SOURCE_CHANGED_AFTER_CRON_STOP');
 const result=await worker('DELETE',WD,c,undefined,[200,204]);
 assert.equal(result.success,true,'P98_WORKER_DELETE_NOT_SUCCESS');
 const gone=await worker('GET',WD,c,undefined,[404]);
 assert.equal(gone.status,404,'P98_WORKER_DELETE_GET404_NOT_PROVEN');
 console.log('PHASE98_FIXED_DISPOSABLE_WORKER_DELETED_GET404_PASS');
}
function wrangler(args,token){
 assert.equal(args[0],'d1','P98_ONLY_D1_CLI');
 assert(['execute','export'].includes(args[1]));
 assert([NATIVE,RESTORE].includes(args[2]),'P98_ONLY_OWNED_D1_CLI');
 try{
  execFileSync('npx',['--yes','wrangler@4',...args],{
   cwd:path.resolve(__dirname,'..'),encoding:'utf8',timeout:230000,
   stdio:['ignore','pipe','pipe'],
   env:{...process.env,CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:ACCOUNT}
  });
 }catch{throw Error('P98_WRANGLER_D1_'+args[1].toUpperCase()+'_FAILED')}
}
function dbConfig(dir,name,id){
 assert.match(id,UUID);
 return path.join(dir,(function(){
  const filename=path.join(dir,name===NATIVE?'native.json':'restore.json');
  fs.writeFileSync(filename,JSON.stringify({name:NAME,main:SRC,
   compatibility_date:'2026-11-23',
   d1_databases:[{binding:'P96_RUN_DB',database_name:name,database_id:id}]}),{mode:0o600});
  return path.basename(filename);
 })());
}
async function createRestore(c,owned){
 assert.equal(owned.restore,null);
 const r=await d1('POST','/d1/database',c,owned,{name:RESTORE});
 assert.equal(r.result?.name,RESTORE,'P98_RESTORE_NAME_MISMATCH');
 assert.match(r.result?.uuid||'',UUID);
 const id=r.result.uuid.toLowerCase();
 assert.notEqual(id,owned.native);assert.notEqual(id,owned.base);
 owned.restore=id;
 return id;
}
async function backupAndRestore(c,owned,dir){
 const before=await snapshot(c,owned,owned.native);
 ownedSyntheticOnly(before);
 const backup=path.join(dir,'p98-native-data.sql');
 const nativeCfg=dbConfig(dir,NATIVE,owned.native);
 wrangler(['d1','export',NATIVE,'--remote','--no-schema','--output',
  backup,'--config',nativeCfg,'--skip-confirmation'],c.d1Token);
 const data=fs.readFileSync(backup,'utf8');
 assert(data.length>100&&data.length<1000000,'P98_EXPORT_SIZE');
 for(const t of ['p93_practices','p93_ledger','p93_audit','p96_race_probe'])
  assert(data.includes(t),'P98_EXPORT_MISSING_'+t);
 assert.doesNotMatch(data,/CREATE TABLE|DROP TABLE|LINE_LOGIN|GAS_WEB_APP/);
 const file=path.join(dir,'p98-data.sql');
 fs.writeFileSync(file,data.replace(/^\s*(?:BEGIN(?:\s+TRANSACTION)?|COMMIT|END)\s*;\s*$/gmi,''),
  {mode:0o600});
 await createRestore(c,owned);
 classifyD1(await list(c,owned),owned,true);
 const restoreCfg=dbConfig(dir,RESTORE,owned.restore);
 wrangler(['d1','execute',RESTORE,'--remote','--file',SCHEMA,'--config',restoreCfg],c.d1Token);
 wrangler(['d1','execute',RESTORE,'--remote','--file',file,'--config',restoreCfg],c.d1Token);
 const restored=await snapshot(c,owned,owned.restore);
 assert.deepEqual(restored,before,'P98_BACKUP_RESTORE_SYN_ROWS_DIFFER');
 console.log('PHASE98_NEW_D1_BACKUP_RESTORE_EXACT_SYN_ROWS_PASS sha256='+hash(data));
}
async function deleteDb(c,owned,name){
 const id=name===RESTORE?owned.restore:owned.native;
 assert.match(id||'',UUID);
 const rows=await list(c,owned);
 const hit=rows.filter(x=>x.name===name);
 assert.equal(hit.length,1);
 assert.equal(hit[0].uuid?.toLowerCase(),id,'P98_D1_OWNERSHIP_CHANGED');
 const resp=await d1('DELETE','/d1/database/'+id,c,owned);
 assert.equal(resp.success,true);
 if(name===RESTORE)owned.restore=null;
 else owned.native=null;
 assert.equal((await list(c,owned)).some(x=>x.name===name),false,'P98_D1_DELETE_STILL_EXISTS');
 console.log('PHASE98_EXACT_RUN_ID_D1_DELETED: '+(name===RESTORE?'restore':'native'));
}
async function execute(e=process.env){
 const c=config(e);
 const owned={base:c.base,fixture:null,native:null,restore:null};
 const dir=fs.mkdtempSync(path.join(e.RUNNER_TEMP||os.tmpdir(),'p98-syn-'));
 let workerVerified=false,workerGone=false,backupVerified=false,nativePass=false;
 let phase='READONLY_PREFLIGHT',baseline=null,initialFp=null,error=null;
 try{
  const all=await list(c,owned);
  const hits=all.filter(x=>x.name===NATIVE);
  assert.equal(hits.length,1,'P98_NEW_NATIVE_NOT_FOUND');
  owned.native=hits[0].uuid.toLowerCase();
  assert.match(owned.native,UUID);
  classifyD1(all,owned,false);
  baseline=await originalSnapshot(c,owned);
  const initial=await workerState(c,owned);
  const second=await workerState(c,owned);
  assert.equal(initial.fp,second.fp,'P98_WORKER_SOURCE_NOT_STABLE');
  initialFp=initial.fp;
  workerVerified=true;
  console.log('PHASE98_FIXED_WORKER_TWO_BINDINGS_ONLY_AND_TWO_ORIGINAL_D1_INVARIANT_PASS');
  // Additional identity check of all SYN data before attempting mutations.
  ownedSyntheticOnly(await snapshot(c,owned,owned.native));
  phase='OBSERVE_REAL_CLOUD_CRON_AND_NATIVE';
  const observation=await waitForNative(c,owned);
  nativePass=observation.proof.pass;
  phase='STOP_AND_DELETE_ONE_NEW_WORKER';
  // Retire the one temporary every-minute Worker EVEN IF Cron proof failed;
  // leaving an active worker would be less safe than a guarded cleanup.
  await deleteWorker(c,owned,initialFp);
  workerGone=true;
  phase='BACKUP_AND_RESTORE_TWO_NEW_D1_ONLY';
  await sleep(3000);
  await backupAndRestore(c,owned,dir);
  backupVerified=true;
  phase='ORIGINALS_READONLY_AFTER_RESTORE';
  assert.deepEqual(await originalSnapshot(c,owned),baseline);
  phase='DELETE_ONLY_TWO_NEW_D1';
  await deleteDb(c,owned,RESTORE);
  await deleteDb(c,owned,NATIVE);
  const last=await list(c,owned);
  assert.equal(last.length,2,'P98_D1_ACCOUNT_RESIDUAL');
  const remaining=checkIdentity(last,c.base);
  assert.equal(remaining.toLowerCase(),owned.fixture);
  assert.deepEqual(await originalSnapshot(c,owned),baseline);
  console.log('PHASE98_ONLY_ORIGINAL_TWO_D1_LEFT_UNCHANGED_PASS');
 }catch(err){
  error=String(err.message).slice(0,150);
  console.error('PHASE98_NO_GO_STAGE: '+phase);
  console.error('PHASE98_CLASS: '+error);
 }finally{
  // In case verification failed, preserve potentially foreign resources.
  // If Worker already verified but deletion was not confirmed, NEVER delete D1.
  if(workerVerified&&!workerGone){
   try{
    phase='FAILURE_PATH_STOP_AND_DELETE_VERIFIED_ONE_WORKER';
    await deleteWorker(c,owned,initialFp);
    workerGone=true;
   }catch(err){
    console.error('PHASE98_MANUAL_WORKER_CLEANUP_REQUIRED: '+String(err.message).slice(0,140));
   }
  }
  if(workerGone&&!backupVerified){
   // D1 is now isolated, but no verified backup/restore. Retain D1 rows.
   console.error('PHASE98_NEW_SYN_D1_RETAINED_BECAUSE_BACKUP_NOT_PROVEN');
  }
  if(!workerGone&&workerVerified)
   console.error('PHASE98_KEEP_NEW_D1_WHILE_WORKER_DELETION_UNPROVEN');
  fs.rmSync(dir,{recursive:true,force:true});
 }
 if(error||!workerGone||!backupVerified||owned.native||owned.restore||!nativePass)
  throw Error('PHASE98_REAL_CRON_NATIVE_OR_CLEANUP_NO_GO');
 console.log('PHASE98_REAL_NATIVE_CRON_BACKUP_RESTORE_WORKER_AND_2_D1_ZERO_RESIDUE_PASS');
}
function selfTest(){
 const e={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
  GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',P95_PREFLIGHT_ENABLED:'true',
  GITHUB_RUN_ID:'45088973661',D1_STAGE_ACCOUNT_ID:ACCOUNT,CLOUDFLARE_ACCOUNT_ID:ACCOUNT,
  D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',
  D1_STAGE_API_TOKEN:'synthetic_database_token_only',
  D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN:'synthetic_individual_worker_admin_token'};
 assert.equal(config(e).base,e.D1_STAGE_DATABASE_ID);
 for(const diff of [{GITHUB_REF:'refs/heads/dev'},{GITHUB_EVENT_NAME:'pull_request'},
  {P95_PREFLIGHT_ENABLED:'false'},{CLOUDFLARE_ACCOUNT_ID:'other'},
  {D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN:''}])
  assert.throws(()=>config({...e,...diff}));
 for(const other of ['/workers/scripts/zenryoku-smash-staging-api',
  '/workers/scripts/zenryoku-smash-p45-native-fixture-stage'])
  assert.throws(()=>workerGuard('GET',other));
 assert.throws(()=>workerGuard('POST',WD));
 assert.throws(()=>workerGuard('DELETE',WD+'/settings'));
 assert.throws(()=>dbGuard('POST','/d1/database',{name:NATIVE},{}));
 assert.throws(()=>dbGuard('POST','/d1/database/11111111-2222-4333-8444-555555555555/query',
  {sql:'UPDATE anything SET status=1'},{base:e.D1_STAGE_DATABASE_ID}));
 const settings={success:true,result:{bindings:[
  {name:'P96_RUN_DB',type:'d1',id:'synthetic-native-uuid'},
  {name:'P96_DISPOSABLE_ONLY',type:'plain_text',text:'SYN-P96-FIXTURE-ONLY'}]}};
 const cron={success:true,result:{schedules:[{cron:'* * * * *'}]}};
 const sec={success:true,result:[]};
 assert.equal(classifyBindings(settings,cron,sec,MARKER+' P96_RUN_DB fixture_disabled',
  'synthetic-native-uuid'),true);
 const added={success:true,result:{bindings:[...settings.result.bindings,{name:'FOREIGN',type:'secret_text'}]}};
 assert.throws(()=>classifyBindings(added,cron,sec,MARKER,'synthetic-native-uuid'));
 assert.throws(()=>classifyBindings(settings,{success:true,result:{schedules:[]}},
  sec,MARKER+' P96_RUN_DB fixture_disabled','synthetic-native-uuid'));
 assert.throws(()=>classifyBindings(settings,cron,{success:true,result:[{name:'FOREIGN'}]},
  MARKER+' P96_RUN_DB fixture_disabled','synthetic-native-uuid'));
 assert.equal(nativeProof({}).pass,false);
 console.log('PHASE98_FIXED_ONE_WORKER_ONLY_TWO_EXACT_BINDINGS_AND_CRON_GUARD_PASS');
 console.log('PHASE98_ORIGINAL_D1_SELECT_ONLY_NEW_D1_UUID_DELETE_ONLY_PASS');
 console.log('PHASE98_NATIVE_PROOF_AND_CLEANUP_SEPARATE_STATUS_GUARD_PASS');
}
if(require.main===module){
 if(process.argv[2]==='self-test')selfTest();
 else if(process.argv[2]==='run')execute().catch(e=>{
  console.error('PHASE98_EXECUTION_FAILED: '+String(e.message).slice(0,130));
  process.exitCode=1;
 });
 else throw Error('P98_SELF_TEST_OR_RUN_ONLY');
}
module.exports={config,workerGuard,dbGuard,classifyBindings,ownedSyntheticOnly,nativeProof,selfTest,execute};
