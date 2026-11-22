#!/usr/bin/env node
'use strict';
// Phase93 REAL Cloudflare REST D1 ONLY on NEW run-ID databases.
// No existing Worker, OIDC/LINE/GAS, original DB mutation or production.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=
 require('./d1-phase14-readonly-postcheck.cjs');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const ORIGINAL='zenryoku-smash-staging-d1';
const FIXTURE='zenryoku-smash-d1-atomic-fixture-stage';
const SCHEMA=path.resolve(__dirname,'../d1-staging/phase93/synthetic_schedule_only.sql');
const hash=s=>createHash('sha256').update(s).digest('hex');
let budget=0;
function config(e){
 assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging');
 assert.equal(e.GITHUB_REF,'refs/heads/main');
 assert.equal(e.GITHUB_EVENT_NAME,'push');
 assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT);
 assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT);
 assert.match(e.D1_STAGE_DATABASE_ID||'',UUID);
 assert.ok((e.D1_STAGE_API_TOKEN||'').length>20);
 assert.match(e.GITHUB_RUN_ID||'',/^[0-9]{8,15}$/);
 const run=e.GITHUB_RUN_ID;
 const native='zenryoku-smash-p93-'+run+'-native';
 const restore='zenryoku-smash-p93-'+run+'-restore';
 for(const name of [native,restore]){
  assert.match(name,/^zenryoku-smash-p93-[0-9]{8,15}-(native|restore)$/);
  assert.ok(name.length<63);
  assert.notEqual(name,ORIGINAL);assert.notEqual(name,FIXTURE);
 }
 return {native,restore,base:e.D1_STAGE_DATABASE_ID.toLowerCase(),run};
}
function selfTest(){
 assert.throws(()=>config({}));
 const e={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
 GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
 D1_STAGE_ACCOUNT_ID:ACCOUNT,CLOUDFLARE_ACCOUNT_ID:ACCOUNT,
 D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',
 D1_STAGE_API_TOKEN:'synthetic-fixture-token-000000',GITHUB_RUN_ID:'45081122333'};
 const c=config(e);
 assert.equal(c.native,'zenryoku-smash-p93-45081122333-native');
 for(const patch of [{GITHUB_EVENT_NAME:'pull_request'}, {GITHUB_REF:'refs/heads/dev'},
  {D1_STAGE_ACCOUNT_ID:'bogus'}, {GITHUB_RUN_ID:'123/../../'}])
  assert.throws(()=>config({...e,...patch}));
 const schema=fs.readFileSync(SCHEMA,'utf8');
 assert.equal((schema.match(/^CREATE TABLE /gm)||[]).length,4);
 assert.ok(schema.includes('CHECK(changed=1)'));
 assert.doesNotMatch(schema,/CREATE TABLE (?:practices|ledger_rows|members|payments|operation_audit)/);
 assert.doesNotMatch(schema,/DROP TABLE|ATTACH |GAS_WEB_APP_URL|LINE_LOGIN_CHANNEL_ID/);
 const stmt=sqlStatements(schema);
 assert.equal(stmt.length,4);
 assert(stmt.every(s=>/^CREATE TABLE p93_/.test(s)));
 assert.throws(()=>ownedId('abc','def'));
 assert.equal(ownedId('abc','abc'),'abc');
 console.log('PHASE93_GUARD_SELFTEST_PASS: account, runID, schema, D1 owner, no original Worker');
}
function sqlStatements(schema){
 return schema.split('\n').filter(x=>!x.trim().startsWith('--')).join('\n')
  .split(';').map(x=>x.trim()).filter(Boolean);
}
function ownedId(actual,only){
 assert.equal(actual,only,'WRITE_ONLY_FRESH_DISPOSABLE_D1');
 return only;
}
async function api(method,route,token,body,allow=[200,201,204]){
 assert.ok(++budget<260,'PHASE93_CLOUD_API_BUDGET');
 assert.ok(route==='/d1/database'||route==='/d1/database?per_page=100&page=1'||
  /^\/d1\/database\/[a-f0-9-]{36}(?:\/query)?$/.test(route),'CF_API_ROUTE_DENIED');
 if(route==='/d1/database'&&method==='POST')
  assert.match(body?.name||'',/^zenryoku-smash-p93-[0-9]{8,15}-(native|restore)$/);
 const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+route,{
  method,redirect:'error',signal:AbortSignal.timeout(28000),
  headers:{authorization:'Bearer '+token,accept:'application/json',
           ...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 if(!allow.includes(response.status))throw Error('CF_HTTP_STATUS_'+response.status);
 if(method==='DELETE'&&response.status===204)return {success:true};
 const parsed=await response.json().catch(()=>null);
 if(parsed?.success!==true)throw Error('CF_API_RESPONSE_FAILURE');
 return parsed;
}
async function list(token){
 const r=await api('GET','/d1/database?per_page=100&page=1',token);
 assert.ok(Array.isArray(r.result)&&!(r.result_info?.total_pages>1));
 return r.result;
}
function ownerCheck(all,base,extras={}){
 const names=Object.keys(extras);
 assert.equal(all.length,2+names.length,'UNEXPECTED_DATABASE_ACCOUNT_INVENTORY');
 const original=all.filter(x=>!names.includes(x.name));
 const fixture=checkIdentity(original,base);
 for(const [name,id] of Object.entries(extras)){
  assert.match(id,UUID);
  assert.notEqual(id,base);assert.notEqual(id,fixture);
  assert.equal(all.filter(x=>x.name===name&&x.uuid?.toLowerCase()===id).length,1,
   'UNKNOWN_DISPOSABLE_DATABASE_OWNER');
 }
 return fixture;
}
async function select(token,id,sql,params=[]){
 assert.match(id,UUID);
 assert.match(sql,/^SELECT /i);
 assert(!sql.includes(';'));
 const r=await api('POST','/d1/database/'+id+'/query',token,{sql,params});
 assert.equal(r.result?.length,1);
 assert.equal(r.result[0].success,true);
 return r.result[0].results;
}
async function originals(token,base,extra={}){
 const fixture=ownerCheck(await list(token),base,extra);
 const source=(await select(token,base,sourceSQL()))[0];
 const target=(await select(token,fixture,fixtureSQL()))[0];
 compare(source,target);
 return {source,target};
}
async function detail(token,id,name){
 assert.match(id,UUID);
 const x=await api('GET','/d1/database/'+id,token);
 assert.equal(x.result?.name,name,'FRESH_D1_OWNER_CONFLICT');
}
async function create(token,name){
 const x=await api('POST','/d1/database',token,{name});
 assert.equal(x.result?.name,name);
 assert.match(x.result.uuid||'',UUID);
 return x.result.uuid.toLowerCase();
}
async function write(token,id,owned,sql,params=[]){
 ownedId(id,owned);assert.match(id,UUID);
 assert.ok(/^(?:CREATE TABLE p93_|INSERT INTO p93_|UPDATE p93_|CREATE TRIGGER p93_)/.test(sql),
  'SYNTHETIC_ONLY_SQL');
 const r=await api('POST','/d1/database/'+id+'/query',token,{sql,params});
 assert.equal(r.result?.length,1);
 assert.equal(r.result[0].success,true);
 return r.result[0];
}
async function batch(token,id,owned,practiceId,opId,asOf,mode){
 ownedId(id,owned);
 assert.match(practiceId,/^SYN-P93-[A-Z0-9-]+$/);
 assert.match(opId,/^SYN-P93-[A-Z0-9-]+$/);
 assert.match(asOf,/^202[6-8]-\d{2}-\d{2}$/);
 assert.ok(['auto','manual'].includes(mode));
 // Single D1 REST batch transaction, NOT native Worker binding proof.
 // A D1 CHECK constraint makes CAS lost and later-confirmed financial locks
 // fail atomically; row/ledger/audit can never commit alone.
 const statements=[
  ['UPDATE p93_practices SET enabled=1,version=version+1 WHERE practice_id=? AND enabled=0 AND version=1 AND practice_date>=? AND (practice_date<=? OR ?=?)',
    [practiceId,asOf,'2026-12-31',mode,'manual']],
  ['INSERT INTO p93_guard(operation_id,changed) VALUES(?,changes() * (1-EXISTS(SELECT 1 FROM p93_ledger WHERE status=? AND ledger_date>(SELECT practice_date FROM p93_practices WHERE practice_id=?))))',
    [opId,'confirmed',practiceId]],
  ['INSERT INTO p93_ledger(row_id,practice_id,ledger_date,balance_yen,kind,status) SELECT ?,practice_id,practice_date,1000,?,? FROM p93_practices WHERE practice_id=?',
    ['P-'+practiceId,'practice','open',practiceId]],
  ['INSERT INTO p93_audit(operation_id,practice_id,mode,actor) VALUES(?,?,?,?)',
    [opId,practiceId,mode,mode==='auto'?'SYN-P93-SCHEDULER':'SYN-P93-ADMIN']],
  ['DELETE FROM p93_guard WHERE operation_id=?',[opId]]
 ];
 const r=await api('POST','/d1/database/'+id+'/query',token,{
  batch:statements.map(([sql,params])=>({sql,params}))
 });
 assert.equal(r.result?.length,statements.length);
 assert(r.result.every(x=>x.success===true),'ATOMIC_BATCH_FAILED');
 return r.result.map(x=>Number(x.meta?.changes));
}
async function batchExpectFail(token,id,op,practiceId,mode='auto'){
 let failed=false;
 try{await batch(token,id,id,practiceId,op,'2026-11-25',mode);}
 catch{failed=true}
 assert.equal(failed,true,'EXPECTED_ATOMIC_BATCH_REJECTION');
}
async function snapshot(token,id){
 const tables=['p93_practices','p93_ledger','p93_audit'];
 const values={};
 for(const name of tables){
  values[name]=await select(token,id,'SELECT * FROM '+name+' ORDER BY 1');
 }
 return values;
}
async function exercise(token,id){
 const p='SYN-P93-DEC01';
 const seed=['SYN-P93-DEC01','SYN-P93-DEC02','SYN-P93-DEC03','SYN-P93-MANUAL'];
 const dates=['2026-12-01','2026-12-02','2026-12-03','2027-02-07'];
 for(let i=0;i<seed.length;i++)
  await write(token,id,id,'INSERT INTO p93_practices(practice_id,practice_date,enabled,version) VALUES(?,?,0,1)',[seed[i],dates[i]]);
 await write(token,id,id,'INSERT INTO p93_ledger(row_id,practice_id,ledger_date,balance_yen,kind,status) VALUES(?,?,?,?,?,?)',
  ['SYN-P93-OPENING',null,'2026-01-01',1000,'opening','confirmed']);
 const before=await snapshot(token,id);
 assert.equal(before.p93_practices.every(x=>x.enabled===0),true);
 const requests=await Promise.allSettled(Array.from({length:8},(_,i)=>
  batch(token,id,id,p,'SYN-P93-AUTO-'+i,'2026-11-25','auto')));
 assert.equal(requests.filter(x=>x.status==='fulfilled').length,1,'CAS_8_WAY_WINNER_COUNT');
 let state=await snapshot(token,id);
 assert.equal(state.p93_practices.find(x=>x.practice_id===p).enabled,1);
 assert.equal(state.p93_audit.length,1);
 assert.equal(state.p93_ledger.filter(x=>x.practice_id===p).length,1);
 assert.equal(state.p93_ledger.find(x=>x.row_id==='P-'+p).balance_yen,1000);
 console.log('PHASE93_REAL_D1_REST_BATCH_8_PARALLEL_ONE_WIN_PASS');
 await batchExpectFail(token,id,'SYN-P93-REPLAY',p);
 assert.deepEqual(await snapshot(token,id),state);
 console.log('PHASE93_REAL_D1_REST_CAS_IDEMPOTENT_NO_DUPLICATE_PASS');
 // Real constraint/trigger failure after ledger insert must roll back pointer.
 await write(token,id,id,
  "CREATE TRIGGER p93_deny_audit BEFORE INSERT ON p93_audit WHEN NEW.operation_id='SYN-P93-FAULT' BEGIN SELECT RAISE(ABORT,'SYN_P93_FAULT'); END");
 await batchExpectFail(token,id,'SYN-P93-FAULT','SYN-P93-DEC02');
 assert.deepEqual(await snapshot(token,id),state);
 const success=await batch(token,id,id,'SYN-P93-DEC02','SYN-P93-RECOVER','2026-11-25','auto');
 assert.equal(success[0],1);
 state=await snapshot(token,id);
 assert.equal(state.p93_audit.length,2);
 console.log('PHASE93_REAL_D1_REST_AUDIT_TRIGGER_FULL_ROLLBACK_PASS');
 // Admin manual confirmation is permitted beyond next-month auto window,
 // while the synthetic server controller owns actor/mode (not user input).
 const advanced=await batch(token,id,id,'SYN-P93-MANUAL','SYN-P93-MANUAL-OP',
  '2026-11-25','manual');
 assert.equal(advanced[0],1,'MANUAL_CONFIRM_OUTSIDE_AUTO_WINDOW');
 state=await snapshot(token,id);
 assert.equal(state.p93_audit.length,3);
 console.log('PHASE93_REAL_D1_REST_MANUAL_CONFIRM_BEYOND_NEXT_MONTH_PASS');
 // The later confirmed row blocks older schedule. Do NOT bypass ledger order.
 await write(token,id,id,'INSERT INTO p93_ledger(row_id,practice_id,ledger_date,balance_yen,kind,status) VALUES(?,?,?,?,?,?)',
  ['SYN-P93-LATER',null,'2026-12-30',1000,'other','confirmed']);
 state=await snapshot(token,id);
 await batchExpectFail(token,id,'SYN-P93-BLOCK','SYN-P93-DEC03');
 assert.deepEqual(await snapshot(token,id),state);
 console.log('PHASE93_REAL_D1_REST_LATER_CONFIRMED_FINANCE_GUARD_PASS');
 // All upcoming dates (including unconfirmed) are visible in LINE calendar.
 const publicDates=await select(token,id,
  "SELECT practice_id,enabled FROM p93_practices WHERE practice_date>='2026-11-25' ORDER BY practice_date");
 assert.equal(publicDates.length,4);
 assert.equal(publicDates.filter(x=>x.enabled===0).length,1);
 console.log('PHASE93_REAL_D1_REST_LINE_UNCONFIRMED_READONLY_PASS');
 return await snapshot(token,id);
}
function wrangler(args,token,timeout=180000){
 try{return execFileSync('npx',['--yes','wrangler@4',...args],{
  cwd:path.resolve(__dirname,'..'),timeout,
  encoding:'utf8',stdio:['ignore','pipe','pipe'],
  env:{...process.env,CLOUDFLARE_API_TOKEN:token}
 });}catch(_){throw Error('PHASE93_WRANGLER_'+args[0].toUpperCase()+'_FAILED')}
}
function file(dir,name,obj){
 const p=path.join(dir,name+'.json');
 fs.writeFileSync(p,JSON.stringify(obj),{mode:0o600});return p;
}
function dbConfig(dir,name,id,label){
 return file(dir,label,{name:'p93-local-only-no-worker-deploy',
  compatibility_date:'2026-11-23',
  d1_databases:[{binding:'P93_FRESH_ONLY',database_name:name,database_id:id}]});
}
async function restore(token,nativeName,nativeId,restoreName,restoreId,dir,expected){
 const nativeConfig=dbConfig(dir,nativeName,nativeId,'native');
 const restoreConfig=dbConfig(dir,restoreName,restoreId,'restore');
 const exported=path.join(dir,'source-data.sql');
 wrangler(['d1','export',nativeName,'--remote','--no-schema','--output',exported,
  '--config',nativeConfig,'--skip-confirmation'],token,240000);
 const data=fs.readFileSync(exported,'utf8');
 assert.ok(data.length>100&&data.length<150000,'D1_DUMP_SIZE');
 assert.ok(data.includes('p93_practices')&&data.includes('p93_ledger')&&data.includes('p93_audit'));
 assert.doesNotMatch(data,/ledger_rows|GAS_WEB_APP_URL|LINE_LOGIN_CHANNEL_ID|CREATE TABLE|DROP TABLE/);
 // The export can include BEGIN/COMMIT. Remove wrapper when importing via
 // D1's transaction-managed CLI, without changing any synthetic row values.
 const normalized=data.replace(/^\s*(?:BEGIN(?:\s+TRANSACTION)?|COMMIT|END)\s*;\s*$/gmi,'');
 const input=path.join(dir,'restore-data.sql');
 fs.writeFileSync(input,normalized,{mode:0o600});
 wrangler(['d1','execute',restoreName,'--remote','--file',SCHEMA,
  '--config',restoreConfig],token,240000);
 wrangler(['d1','execute',restoreName,'--remote','--file',input,
  '--config',restoreConfig],token,240000);
 const actual=await snapshot(token,restoreId);
 assert.deepEqual(actual,expected,'BACKUP_RESTORE_EXACT_ROWS');
 console.log('PHASE93_REAL_D1_EXPORT_RESTORE_EXACT_ROWS_PASS: sha256='+hash(data));
}
async function run(e=process.env){
 const c=config(e),token=e.D1_STAGE_API_TOKEN;
 const dir=fs.mkdtempSync(path.join(e.RUNNER_TEMP||os.tmpdir(),'p93-only-'));
 let nativeId=null,restoreId=null,stage='PRECHECK',clean=true,passed=false;
 let ownershipVerified=false,baseline=null;
 const names=[c.native,c.restore];
 try{
  const prev=await originals(token,c.base);
  baseline=prev;
  assert(names.every(n=>n!==ORIGINAL&&n!==FIXTURE));
  const entries=await list(token);
  assert(names.every(n=>!entries.some(x=>x.name===n)),'RUN_ID_DB_ALREADY_EXISTS');
  ownershipVerified=true; // prior absence is required before ANY run-ID cleanup
  stage='CREATE_ONLY_NEW_D1';
  nativeId=await create(token,c.native);
  await detail(token,nativeId,c.native);
  await originals(token,c.base,{[c.native]:nativeId});
  stage='CREATE_SYNTHETIC_SCHEMA';
  const schemas=sqlStatements(fs.readFileSync(SCHEMA,'utf8'));
  for(const sql of schemas)await write(token,nativeId,nativeId,sql);
  stage='REST_BATCH_CAS_AND_AUDIT_FAULT';
  const expected=await exercise(token,nativeId);
  stage='CREATE_SEPARATE_RESTORE_DB';
  restoreId=await create(token,c.restore);
  await detail(token,restoreId,c.restore);
  stage='BACKUP_AND_RESTORE';
  await restore(token,c.native,nativeId,c.restore,restoreId,dir,expected);
  stage='ORIGINAL_TWO_D1_POSTCHECK';
  assert.deepEqual(await originals(token,c.base,{[c.native]:nativeId,[c.restore]:restoreId}),prev);
  console.log('PHASE93_ORIGINAL_TWO_D1_READONLY_INVARIANT_PASS');
  passed=true;stage='SUCCESS';
 }catch(_err){
  console.log('PHASE93_REMOTE_NO_GO_STAGE: '+stage);
  throw Error('PHASE93_REAL_REST_FAILED_'+stage);
 }finally{
  for(const [name,known] of (ownershipVerified ? [[c.restore,restoreId],[c.native,nativeId]] : [])){
   try{
    const matches=(await list(token)).filter(x=>x.name===name);
    assert(matches.length<=1,'UNKNOWN_DUPLICATE_D1');
    if(!matches.length)continue;
    const actual=matches[0].uuid?.toLowerCase();
    assert.match(actual||'',UUID);
    if(known)assert.equal(actual,known,'OWNER_UUID_CHANGED');
    assert.notEqual(actual,c.base);
    await detail(token,actual,name);
    const deleted=await api('DELETE','/d1/database/'+actual,token);
    assert.equal(deleted.success,true);
    console.log('PHASE93_DISPOSABLE_D1_DELETED: '+(name===c.restore?'restore':'native'));
   }catch{clean=false;console.log('PHASE93_MANUAL_CLEANUP_REQUIRED: '+(name===c.restore?'restore':'native'))}
  }
  try{
   if(baseline)assert.deepEqual(await originals(token,c.base),baseline);
   if(ownershipVerified)console.log('PHASE93_ONLY_ORIGINAL_TWO_D1_REMAIN_PASS');
  }catch{clean=false;console.log('PHASE93_ORIGINAL_D1_POST_CLEANUP_NO_GO')}
  fs.rmSync(dir,{force:true,recursive:true});
  if(!clean)process.exitCode=1;
 }
 assert(passed&&clean,'PHASE93_REMOTE_INCOMPLETE_OR_NOT_CLEAN');
 console.log('PHASE93_REAL_REST_D1_CLEANUP_SUCCESS_NO_WORKER_OR_ORIGINAL_CHANGE');
}
if(process.argv[2]==='self-test')selfTest();
else if(process.argv[2]==='run')run().catch(e=>{console.error(e.message);process.exitCode=1});
else{console.error('usage self-test|run');process.exitCode=1;}
