#!/usr/bin/env node
'use strict';
// Phase96: USER APPROVED A on 2026-11-23, new ONE precreated Worker only.
// Independent synthetic run-ID D1s. Never touches business Worker, original D1,
// old Sheets, real LINE, real balances, existing Secrets or production deployment.
// The Phase95 variable enables ONLY READ checks; this file's immutable
// per-run main-only code and explicit user approval in Issue #426 authorizes
// the *separate* run on THIS disposable Worker with bounded new D1s.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=
 require('./d1-phase14-readonly-postcheck.cjs');
const P95=require('./d1-phase95-precreated-worker-readonly.cjs');
const ROOT=path.resolve(__dirname,'..');
const ACCOUNT='5817f07a73dbb56011012074ce1b11c5';
const WORKER='zenryoku-smash-p94-native-cron-fixture-stage';
const MARKER='ZS_PHASE96_ACTIVE_20261123';
const SCHEMA=path.join(ROOT,'d1-staging/phase96/synthetic_native_only.sql');
const WORKER_SRC=path.join(ROOT,'d1-staging/phase96/precreated-native-cron-worker.mjs');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hash=s=>createHash('sha256').update(s).digest('hex');
// Cloudflare module-script GET can use a new multipart transport boundary
// on every request. Hash the canonical MIME *parts* rather than that boundary.
function workerFingerprint(source){
 assert.ok(typeof source==='string'&&source.length>0&&source.length<200000,
  'P96_WORKER_SOURCE_INVALID');
 const m=/^--([^\r\n]{12,160})\r?\n/.exec(source);
 if(m){
  const boundary='--'+m[1],sections=source.split(boundary);
  if(sections.length>=3&&sections[0]===''&&/^--\s*$/.test(sections.at(-1).trim())){
   const parts=sections.slice(1,-1)
    .map(x=>x.replace(/^\r?\n/,'').replace(/\r?\n$/,'')).sort();
   return hash(parts.join('\n--P96_MULTIPART_PART--\n'));
  }
 }
 return hash(source);
}

const delay=ms=>new Promise(r=>setTimeout(r,ms));
let budget=0;
function config(e){
 assert.equal(e.GITHUB_REPOSITORY,'hitoriojisan52/zenryoku-smash-staging','P96_REPO');
 assert.equal(e.GITHUB_REF,'refs/heads/main','P96_MAIN_ONLY');
 assert.equal(e.GITHUB_EVENT_NAME,'push','P96_PUSH_ONLY');
 assert.equal(e.D1_STAGE_ACCOUNT_ID,ACCOUNT,'P96_ACCOUNT');
 assert.equal(e.CLOUDFLARE_ACCOUNT_ID,ACCOUNT,'P96_ACCOUNT');
 assert.equal(e.P95_PREFLIGHT_ENABLED,'true','P96_READ_PREFLIGHT_REQUIRED');
 assert.match(e.GITHUB_RUN_ID||'',/^[1-9][0-9]{7,19}$/,'P96_RUN_ID');
 assert.match(e.D1_STAGE_DATABASE_ID||'',UUID,'P96_BASE_D1');
 assert.ok((e.D1_STAGE_API_TOKEN||'').length>20,'P96_STAGE_D1_TOKEN');
 assert.ok((e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN||'').length>20,
  'P96_ONE_WORKER_TOKEN');
 const run=e.GITHUB_RUN_ID;
 const native='zenryoku-smash-p96-'+run+'-native';
 const restore='zenryoku-smash-p96-'+run+'-restore';
 for(const name of [native,restore]){
  assert.match(name,/^zenryoku-smash-p96-[1-9][0-9]{7,19}-(native|restore)$/);
  assert.ok(name.length<63);
  assert(!name.includes('staging-d1'));
 }
 return {run,native,restore,base:e.D1_STAGE_DATABASE_ID.toLowerCase(),
  dbToken:e.D1_STAGE_API_TOKEN,workerToken:e.D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN};
}
function idOwned(id,known,name){
 assert.match(id||'',UUID);
 assert.equal(id,known,'P96_D1_ID_NOT_NEWLY_CREATED');
 assert.match(name,/^zenryoku-smash-p96-[1-9][0-9]{7,19}-(native|restore)$/);
 return id;
}
function fixedWorker(method,endpoint){
 assert.equal(endpoint.startsWith('/workers/'),true);
 assert.ok([
  '/workers/scripts/'+WORKER,
  '/workers/scripts/'+WORKER+'/settings',
  '/workers/scripts/'+WORKER+'/schedules',
  '/workers/scripts/'+WORKER+'/secrets'
 ].includes(endpoint),'P96_ONLY_ONE_WORKER_NAME');
 assert.ok(method==='GET'||
  (method==='DELETE'&&endpoint==='/workers/scripts/'+WORKER)||
  (method==='PUT'&&endpoint==='/workers/scripts/'+WORKER+'/schedules'),
  'P96_WORKER_MUTATION_ENDPOINT_DENIED');
 return true;
}
function fixedD1(method,endpoint,body,owned){
 assert.ok(endpoint==='/d1/database?per_page=100&page=1'&&method==='GET'||
  endpoint==='/d1/database'&&method==='POST'||
  /^\/d1\/database\/[0-9a-f-]{36}(?:\/query)?$/i.test(endpoint)&&
    ['GET','POST','DELETE'].includes(method),'P96_D1_ENDPOINT_DENIED');
 if(method==='POST'&&endpoint==='/d1/database'){
  assert.ok(owned.allowedNames.includes(body?.name),'P96_D1_CREATE_NAME_DENIED');
 }else if(endpoint.endsWith('/query')){
  assert.equal(method,'POST','P96_D1_QUERY_POST_ONLY');
  const id=endpoint.split('/')[3];
  assert.ok([owned.nativeId,owned.restoreId,owned.base,owned.originalFixtureId].includes(id),
    'P96_D1_QUERY_ID_DENIED');
  const sql=body?.sql||'';
  if([owned.base,owned.originalFixtureId].includes(id)){
   assert.match(sql,/^SELECT\s/i,'P96_ORIGINAL_D1_READ_ONLY');
   assert(!sql.includes(';'));
  }else{
   assert.ok(/^SELECT\s/i.test(sql)||
    /^INSERT INTO p93_(?:practices|ledger)\(/i.test(sql),
    'P96_DISPOSABLE_ONLY_INSERT_SELECT');
  }
 }else if(method==='DELETE'){
  const id=endpoint.split('/')[3];
  assert.ok([owned.nativeId,owned.restoreId].includes(id),'P96_D1_DELETE_ONLY_OWN_UUID');
 }else if(method==='GET'&&endpoint!=='/d1/database?per_page=100&page=1'){
  const id=endpoint.split('/')[3];
  assert.ok([owned.nativeId,owned.restoreId].includes(id),'P96_D1_DETAIL_ONLY_OWN_UUID');
 }
 return true;
}
async function cfWorker(method,endpoint,token,body,allow=[200]){
 fixedWorker(method,endpoint);assert.ok(++budget<500,'P96_API_BUDGET');
 const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+endpoint,{
  method,redirect:'error',signal:AbortSignal.timeout(29000),
  headers:{authorization:'Bearer '+token,accept:'application/json',
   ...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 if(!allow.includes(res.status))throw Error('P96_WORKER_HTTP_'+method+'_'+res.status);
 if(method==='GET'&&endpoint==='/workers/scripts/'+WORKER)
  return {status:res.status,body:res.status===200?await res.text():''};
 if(res.status===204)return {status:204,success:true};
 const txt=await res.text();
 let data={};try{data=JSON.parse(txt)}catch{throw Error('P96_WORKER_JSON_INVALID')}
 assert.equal(data.success,true,'P96_WORKER_API_ERROR');
 return {status:res.status,data};
}
async function cfD1(method,endpoint,token,body,owned){
 fixedD1(method,endpoint,body,owned);assert.ok(++budget<500,'P96_API_BUDGET');
 const res=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+endpoint,{
  method,redirect:'error',signal:AbortSignal.timeout(29000),
  headers:{authorization:'Bearer '+token,accept:'application/json',
   ...(body?{'content-type':'application/json'}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 if(![200,201,204].includes(res.status))throw Error('P96_D1_HTTP_'+method+'_'+res.status);
 if(res.status===204)return {success:true};
 const data=await res.json().catch(()=>null);
 assert.equal(data?.success,true,'P96_D1_API_ERROR');
 return data;
}
async function listD1(token,owned){
 const r=await cfD1('GET','/d1/database?per_page=100&page=1',token,undefined,owned);
 assert.ok(Array.isArray(r.result)&&!(r.result_info?.total_pages>1),'P96_D1_LIST_INCOMPLETE');
 return r.result;
}
function identity(items,owned){
 const extras=[owned.nativeId&&[owned.native,owned.nativeId],
  owned.restoreId&&[owned.restore,owned.restoreId]].filter(Boolean);
 assert.equal(items.length,2+extras.length,'P96_D1_ACCOUNT_INVENTORY_CHANGED');
 const originals=items.filter(x=>!extras.some(y=>y[0]===x.name));
 const fixture=checkIdentity(originals,owned.base);
 owned.originalFixtureId=fixture.toLowerCase();
 for(const [name,id] of extras){
  assert.equal(items.filter(x=>x.name===name&&x.uuid?.toLowerCase()===id).length,1,
    'P96_NEW_D1_OWNER_CHANGED');
  assert.notEqual(id,owned.base);assert.notEqual(id,fixture);
 }
 return fixture;
}
async function select(token,id,sql,owned,params=[]){
 assert.match(sql,/^SELECT\s/i);assert(!sql.includes(';'));
 const r=await cfD1('POST','/d1/database/'+id+'/query',token,{sql,params},owned);
 assert.equal(r.result?.length,1);assert.equal(r.result[0].success,true);
 return r.result[0].results;
}
async function originals(token,owned){
 identity(await listD1(token,owned),owned);
 const a=(await select(token,owned.base,sourceSQL(),owned))[0];
 const b=(await select(token,owned.originalFixtureId,fixtureSQL(),owned))[0];
 compare(a,b);
 return {a,b};
}
async function createD1(token,name,owned){
 const r=await cfD1('POST','/d1/database',token,{name},owned);
 assert.equal(r.result?.name,name,'P96_D1_WRONG_CREATE_RESPONSE');
 assert.match(r.result.uuid||'',UUID);
 return r.result.uuid.toLowerCase();
}
async function detail(token,id,name,owned){
 const r=await cfD1('GET','/d1/database/'+id,token,undefined,owned);
 assert.equal(r.result?.name,name,'P96_D1_DETAIL_OWNER');
 assert.equal(r.result?.uuid?.toLowerCase(),id);
}
async function insert(token,id,sql,params,owned){
 idOwned(id,owned.nativeId,owned.native);
 assert.ok(/^INSERT INTO p93_(?:practices|ledger)\(/.test(sql),'P96_INSERT_SYN_ONLY');
 const r=await cfD1('POST','/d1/database/'+id+'/query',token,{sql,params},owned);
 assert.equal(r.result?.length,1);
 assert.equal(r.result[0].success,true);
}
function wrangler(args,token,timeout=210000){
 // Wrapper can operate only on exact run-ID config written by this script;
 // CLI error logs never contain raw token, source code or credentials.
 assert.ok(args[0]==='d1'&&['execute','export'].includes(args[1])||
  args[0]==='deploy','P96_WRANGLER_COMMAND_DENIED');
 try{
  return execFileSync('npx',['--yes','wrangler@4',...args],{
   cwd:ROOT,encoding:'utf8',timeout,stdio:['ignore','pipe','pipe'],
   env:{...process.env,CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:ACCOUNT}
  });
 }catch{
  throw Error('P96_WRANGLER_'+args.slice(0,2).join('_').toUpperCase()+'_FAILED');
 }
}
function tmpJson(dir,name,value){
 const filename=path.join(dir,name+'.json');
 fs.writeFileSync(filename,JSON.stringify(value),{mode:0o600});
 return filename;
}
function workerConfig(dir,owned){
 idOwned(owned.nativeId,owned.nativeId,owned.native);
 const conf={name:WORKER,main:WORKER_SRC,compatibility_date:'2026-11-23',
  workers_dev:true,preview_urls:false,
  vars:{P96_DISPOSABLE_ONLY:'SYN-P96-FIXTURE-ONLY'},
  d1_databases:[{binding:'P96_RUN_DB',database_name:owned.native,database_id:owned.nativeId}],
  triggers:{crons:['* * * * *']}
 };
 return tmpJson(dir,'scoped-worker',conf);
}
function dbConfig(dir,name,id,owned){
 idOwned(id,name===owned.native?owned.nativeId:owned.restoreId,name);
 return tmpJson(dir,'db-'+(name===owned.native?'native':'restore'),{
  name:WORKER,main:WORKER_SRC,compatibility_date:'2026-11-23',
  d1_databases:[{binding:'P96_RUN_DB',database_name:name,database_id:id}]
 });
}
function dayPlus(day,days){
 const ms=Date.parse(day+'T00:00:00Z');
 return new Date(ms+days*86400000).toISOString().slice(0,10);
}
function seedDates(instant){
 const now=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Tokyo',
  year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(instant));
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',
  year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(instant));
 const m=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 const today=m.year+'-'+m.month+'-'+m.day;
 const y=Number(m.year),month=Number(m.month),d=Number(m.day);
 const cutoff=new Date(Date.UTC(y,month+(d>=25?1:0),0)).toISOString().slice(0,10);
 assert.ok(dayPlus(today,3)<=cutoff,'P96_CURRENT_JST_WINDOW_TOO_SHORT');
 return {today,cutoff,block:dayPlus(today,1),
  confirmed:dayPlus(today,2),win:dayPlus(today,3),
  outside:dayPlus(cutoff,1)};
}
async function seed(token,owned){
 const day=seedDates(Date.now());
 const stmt='INSERT INTO p93_practices(practice_id,practice_date,enabled,version) VALUES(?,?,0,1)';
 for(const [id,date] of [
  ['BLOCK',day.block],['FAULT',day.win],
  ['RACE',day.win],['WIN',day.win],['OUTSIDE',day.outside]
 ]){
  await insert(token,owned.nativeId,stmt,['SYN-P93-P96-'+id,date],owned);
 }
 await insert(token,owned.nativeId,
  'INSERT INTO p93_ledger(row_id,practice_id,ledger_date,balance_yen,kind,status) VALUES(?,?,?,?,?,?)',
  ['SYN-P96-LATER-CONFIRMED',null,day.confirmed,1000,'other','confirmed'],owned);
 return day;
}
async function snapshot(token,owned){
 const result={};
 for(const table of ['p93_practices','p93_ledger','p93_audit','p93_guard','p96_race_probe']){
  const id=owned.nativeId||owned.restoreId;
  assert.match(id,UUID);
  result[table]=await select(token,id,'SELECT * FROM '+table+' ORDER BY 1',owned);
 }
 return result;
}
async function snapshotOf(token,owned,id){
 const result={};
 for(const table of ['p93_practices','p93_ledger','p93_audit','p93_guard','p96_race_probe'])
  result[table]=await select(token,id,'SELECT * FROM '+table+' ORDER BY 1',owned);
 return result;
}
function verifyNative(state){
 const p=id=>state.p93_practices.find(x=>x.practice_id==='SYN-P93-P96-'+id);
 for(const id of ['WIN','RACE']){
  assert.equal(p(id)?.enabled,1,'P96_NATIVE_NOT_PUBLISHED_'+id);
  assert.equal(p(id)?.version,2,'P96_VERSION_CAS_'+id);
  assert.equal(state.p93_ledger.filter(x=>x.practice_id==='SYN-P93-P96-'+id).length,1,
    'P96_UNIQUE_P_LEDGER_'+id);
  assert.equal(state.p93_audit.filter(x=>x.practice_id==='SYN-P93-P96-'+id).length,1,
    'P96_UNIQUE_AUDIT_'+id);
 }
 for(const id of ['BLOCK','FAULT','OUTSIDE']){
  assert.equal(p(id)?.enabled,0,'P96_BLOCK_OR_FAULT_ROLLED_FORWARD_'+id);
  assert.equal(p(id)?.version,1,'P96_BLOCK_OR_FAULT_VERSION_'+id);
  assert.equal(state.p93_ledger.some(x=>x.practice_id==='SYN-P93-P96-'+id),false,
    'P96_PARTIAL_LEDGER_'+id);
  assert.equal(state.p93_audit.some(x=>x.practice_id==='SYN-P93-P96-'+id),false,
    'P96_PARTIAL_AUDIT_'+id);
 }
 assert.deepEqual(state.p93_guard,[],'P96_TRANSACTION_GUARD_NOT_CLEAN');
 assert.deepEqual(state.p96_race_probe,
  [{probe_id:'SYN-P96-RACE',winners:1,attempts:8}],
  'P96_REAL_NATIVE_8_WAY_CAS_COUNT');
 assert.ok(state.p93_audit.some(x=>x.practice_id==='SYN-P93-SCHEDULED-EVENT'&&
   x.operation_id.startsWith('SYN-P93-CRON-HEARTBEAT-')),'P96_REAL_CRON_HEARTBEAT_MISSING');
}
async function waitForCron(token,owned,limitMs=1050000){
 const begin=Date.now();
 for(let i=0;Date.now()-begin<limitMs;i++){
  const s=await snapshotOf(token,owned,owned.nativeId);
  if(s.p93_audit.some(x=>x.practice_id==='SYN-P93-SCHEDULED-EVENT')){
   verifyNative(s);
   console.log('PHASE96_CLOUD_REAL_CRON_HEARTBEAT_PASS');
   console.log('PHASE96_NATIVE_BATCH_8_WAY_CAS_ONE_WINNER_PASS');
   console.log('PHASE96_LATER_CONFIRMED_FINANCE_BLOCKED_PASS');
   console.log('PHASE96_AUDIT_TRIGGER_ATOMIC_ROLLBACK_PASS');
   console.log('PHASE96_UNPUBLISHED_FUTURE_VISIBLE_IN_D1_PASS');
   return s;
  }
  if(i%12===0)console.log('PHASE96_WAITING_FOR_REAL_CRON_PROPAGATION_NO_CLAIM');
  await delay(15000);
 }
 throw Error('P96_REAL_CLOUD_CRON_NOT_OBSERVED');
}
async function workerPreflight(workerToken,e){
 const status=await P95.preflight(e);
 assert.equal(status.status,'READ_ONLY_PREFLIGHT_PASS_NO_MUTATION');
 assert.equal(status.source,'blank-starter');
 const current=await cfWorker('GET','/workers/scripts/'+WORKER,workerToken);
 assert.equal(current.status,200);
 assert.equal(P95.sourceKind(current.body),'blank-starter');
 return workerFingerprint(current.body);
}
async function readSchedule(token){
 const result=await cfWorker('GET','/workers/scripts/'+WORKER+'/schedules',token);
 assert.ok(Array.isArray(result.data?.result?.schedules));
 return result.data.result.schedules.map(x=>x.cron);
}
async function workerUpdateProven(token,owned){
 const current=await cfWorker('GET','/workers/scripts/'+WORKER,token);
 assert.equal(current.status,200);
 assert.ok(current.body.includes(MARKER),'P96_DEPLOYED_SOURCE_MARKER_UNVERIFIED');
 const s=await cfWorker('GET','/workers/scripts/'+WORKER+'/settings',token);
 const bindings=s.data?.result?.bindings;
 assert.ok(Array.isArray(bindings),'P96_BINDINGS_UNOBSERVABLE');
 assert.equal(bindings.length,1,'P96_WORKER_UNEXPECTED_BINDINGS');
 assert.equal(bindings[0].name,'P96_RUN_DB','P96_ONLY_NEW_D1_BINDING');
 assert.equal(bindings[0].id||bindings[0].database_id,owned.nativeId,'P96_BOUND_UUID');
 const secrets=await cfWorker('GET','/workers/scripts/'+WORKER+'/secrets',token);
 assert.deepEqual(secrets.data?.result,[],'P96_WORKER_SECRET_APPEARED');
 const crons=await readSchedule(token);
 assert.deepEqual(crons,['* * * * *'],'P96_REAL_CRON_NOT_REGISTERED');
 return workerFingerprint(current.body);
}
async function deleteWorker(token,sourceHash,attempted,owned,verifiedHash=null){
 // This function MUST NOT be called if Phase95 preflight failed.
 const current=await cfWorker('GET','/workers/scripts/'+WORKER,token,undefined,[200,404]);
 if(current.status===404)return true;
 const actual=workerFingerprint(current.body);
 if(verifiedHash)assert.equal(actual,verifiedHash,'P96_WORKER_VERSION_CHANGED_DO_NOT_DELETE');
 if(attempted){
  assert.ok(current.body.includes(MARKER)||actual===sourceHash,
   'P96_WORKER_SOURCE_CHANGED_DO_NOT_DELETE');
 }else{
  assert.equal(actual,sourceHash,'P96_WORKER_CHANGED_NO_DELETE');
 }
 // Even during cleanup never delete a Worker whose mutable surface contains
 // unknown bindings or secrets. This is a newly-created SYN-only fixture.
 const settings=await cfWorker('GET','/workers/scripts/'+WORKER+'/settings',token);
 const bindings=settings.data?.result?.bindings;
 assert.ok(Array.isArray(bindings),'P96_DELETE_SETTINGS_UNOBSERVABLE');
 if(actual===sourceHash){
  assert.equal(bindings.length,0,'P96_DELETE_NEW_FOREIGN_BINDING');
 }else{
  assert.equal(bindings.length,1,'P96_DELETE_NEW_FOREIGN_BINDING');
  assert.equal(bindings[0].name,'P96_RUN_DB','P96_DELETE_BINDING_NAME_CHANGED');
  assert.equal(bindings[0].id||bindings[0].database_id,owned.nativeId,
   'P96_DELETE_BINDING_UUID_CHANGED');
 }
 const secrets=await cfWorker('GET','/workers/scripts/'+WORKER+'/secrets',token);
 assert.deepEqual(secrets.data?.result,[],'P96_DELETE_FOREIGN_SECRET');
 const crons=await readSchedule(token);
 if(crons.length){
  assert.deepEqual(crons,['* * * * *'],'P96_FOREIGN_CRON_DO_NOT_DELETE');
  await cfWorker('PUT','/workers/scripts/'+WORKER+'/schedules',token,{schedules:[]},[200]);
 }
 const r=await cfWorker('DELETE','/workers/scripts/'+WORKER,token,undefined,[200,204]);
 assert.equal(r.data?.success??r.success,true);
 const after=await cfWorker('GET','/workers/scripts/'+WORKER,token,undefined,[404]);
 assert.equal(after.status,404);
 console.log('PHASE96_ONE_PRECREATED_WORKER_DELETED_AND_404_VERIFIED');
 return true;
}
async function backupRestore(dir,token,owned){
 const before=await snapshotOf(token,owned,owned.nativeId);
 const file=path.join(dir,'native-data-only.sql');
 const nativeCfg=dbConfig(dir,owned.native,owned.nativeId,owned);
 wrangler(['d1','export',owned.native,'--remote','--no-schema','--output',
  file,'--config',nativeCfg,'--skip-confirmation'],token,230000);
 let data=fs.readFileSync(file,'utf8');
 assert.ok(data.length>100&&data.length<800000,'P96_EXPORT_INVALID_LENGTH');
 assert.ok(data.includes('p96_race_probe')&&data.includes('p93_practices'));
 assert.doesNotMatch(data,/GAS_WEB_APP_URL|LINE_LOGIN_CHANNEL_ID|CREATE TABLE|DROP TABLE/);
 const digest=hash(data);
 const normalized=data.replace(/^\s*(?:BEGIN(?:\s+TRANSACTION)?|COMMIT|END)\s*;\s*$/gmi,'');
 const input=path.join(dir,'restore-data.sql');
 fs.writeFileSync(input,normalized,{mode:0o600});
 const restored=await createD1(token,owned.restore,owned);
 owned.restoreId=restored;
 await detail(token,restored,owned.restore,owned);
 const restoreCfg=dbConfig(dir,owned.restore,restored,owned);
 wrangler(['d1','execute',owned.restore,'--remote','--file',SCHEMA,'--config',restoreCfg],token,230000);
 wrangler(['d1','execute',owned.restore,'--remote','--file',input,'--config',restoreCfg],token,230000);
 const after=await snapshotOf(token,owned,restored);
 assert.deepEqual(after,before,'P96_D1_BACKUP_RESTORE_MISMATCH');
 console.log('PHASE96_NATIVE_D1_EXPORT_RESTORE_INTO_SEPARATE_FRESH_D1_PASS digest='+digest);
}
async function cleanupD1(token,owned){
 for(const [name,id] of [[owned.restore,owned.restoreId],[owned.native,owned.nativeId]]){
  if(!id)continue;
  const all=await listD1(token,owned);
  const matches=all.filter(x=>x.name===name);
  if(!matches.length)continue;
  assert.equal(matches.length,1,'P96_D1_CLEANUP_DUPLICATE');
  assert.equal(matches[0].uuid?.toLowerCase(),id,'P96_D1_CLEANUP_UUID_MISMATCH');
  await detail(token,id,name,owned);
  const r=await cfD1('DELETE','/d1/database/'+id,token,undefined,owned);
  assert.equal(r.success,true);
  console.log('PHASE96_OWN_RUN_ID_D1_DELETED: '+(name===owned.restore?'restore':'native'));
  if(name===owned.restore)owned.restoreId=null;
  else owned.nativeId=null;
 }
}

// One-time recovery for the failed first Phase96 action #45087959176.
// The action stopped BEFORE wrangler deploy; only a new run-ID SYN D1 was
// seeded. Do NOT delete the precreated Worker: it is still the user's blank
// unbound fixture for an authorized rerun. Never wildcard-match D1 names.
async function recoverPreDeployOrphan(c,e){
 const former='zenryoku-smash-p96-45087959176-native';
 const recovery={base:c.base,native:former,restore:'zenryoku-smash-p96-45087959176-restore',
  nativeId:null,restoreId:null,originalFixtureId:null,
  allowedNames:[former]};
 const before=await listD1(c.dbToken,recovery);
 const found=before.filter(x=>x.name===former);
 if(!found.length){
  assert.equal(before.length,2,'P96_ORPHAN_ABSENT_BUT_D1_INVENTORY_CHANGED');
  console.log('PHASE96_NO_PRIOR_ORPHAN_REMAINING');
  return false;
 }
 assert.equal(before.length,3,'P96_RECOVERY_EXACT_THREE_DATABASES_REQUIRED');
 assert.equal(found.length,1,'P96_RECOVERY_ONE_PREVIOUS_RUN_ID_ONLY');
 recovery.nativeId=found[0].uuid?.toLowerCase();
 assert.match(recovery.nativeId||'',UUID,'P96_RECOVERY_UUID');
 const originalsBefore=await originals(c.dbToken,recovery);
 // A previous deploy attempt must not have occurred; this is proven by the
 // GitHub stage evidence plus a new, independent live Worker GET preflight.
 const p95=await P95.preflight(e);
 assert.equal(p95.source,'blank-starter','P96_RECOVERY_WORKER_MUST_BE_BLANK');
 const one=await cfWorker('GET','/workers/scripts/'+WORKER,c.workerToken);
 const two=await cfWorker('GET','/workers/scripts/'+WORKER,c.workerToken);
 assert.equal(P95.sourceKind(one.body),'blank-starter');
 assert.equal(P95.sourceKind(two.body),'blank-starter');
 assert.equal(workerFingerprint(one.body),workerFingerprint(two.body),
  'P96_RECOVERY_WORKER_SOURCE_UNSTABLE');
 const state=await snapshotOf(c.dbToken,recovery,recovery.nativeId);
 const expected=['BLOCK','FAULT','OUTSIDE','RACE','WIN'].map(x=>'SYN-P93-P96-'+x);
 assert.deepEqual(state.p93_practices.map(x=>x.practice_id).sort(),expected.sort(),
  'P96_RECOVERY_NOT_EXACT_FIVE_SYN_DATES');
 assert.ok(state.p93_practices.every(x=>x.enabled===0&&x.version===1),
  'P96_RECOVERY_CRON_WAS_ALREADY_ACTIVE');
 assert.equal(state.p93_ledger.length,1,'P96_RECOVERY_UNEXPECTED_LEDGER');
 assert.equal(state.p93_ledger[0].row_id,'SYN-P96-LATER-CONFIRMED');
 assert.equal(state.p93_ledger[0].practice_id,null);
 for(const key of ['p93_audit','p93_guard','p96_race_probe'])
  assert.deepEqual(state[key],[],'P96_RECOVERY_NONEMPTY_'+key);
 // Exact name/UUID and absence of bindings/Cron/secrets were all verified.
 // The user-created blank Worker stays alive for the actual native rerun.
 await detail(c.dbToken,recovery.nativeId,former,recovery);
 const deleted=await cfD1('DELETE','/d1/database/'+recovery.nativeId,c.dbToken,undefined,recovery);
 assert.equal(deleted.success,true);
 recovery.nativeId=null;
 assert.deepEqual(await originals(c.dbToken,recovery),originalsBefore);
 assert.equal((await listD1(c.dbToken,recovery)).length,2,'P96_RECOVERY_ORPHAN_RESIDUE');
 console.log('PHASE96_PRIOR_PREDEPLOY_NEW_D1_RECOVERED_AND_DELETED_PASS');
 console.log('PHASE96_PRECREATED_ONE_WORKER_STILL_BLANK_UNBOUND_FOR_RETRY');
 return true;
}
async function run(e=process.env){
 const c=config(e);
 const owned={native:c.native,restore:c.restore,base:c.base,
  nativeId:null,restoreId:null,originalFixtureId:null,
  allowedNames:[c.native,c.restore]};
 const dir=fs.mkdtempSync(path.join(e.RUNNER_TEMP||os.tmpdir(),'p96-native-'));
 let baseline=null,sourceHash=null,clean=true,done=false,workerOwned=false;
 let workerAttempted=false,workerGone=false,workerVerifiedUnbound=false,verifiedDeployedHash=null,phase='PRECHECK';
 try{
  phase='RECOVER_PRIOR_PREDEPLOY_SYN_D1';
  await recoverPreDeployOrphan(c,e);
  phase='PRECHECK';
  baseline=await originals(c.dbToken,owned);
  const entries=await listD1(c.dbToken,owned);
  assert(entries.every(x=>!owned.allowedNames.includes(x.name)),'P96_RUN_ID_D1_ALREADY_EXISTS');
  sourceHash=await workerPreflight(c.workerToken,e);
  // From here this exact newly created Worker is explicitly owned as a
  // disposable fixture; unfamiliar source/state => stop before any write.
  workerOwned=true;
  console.log('PHASE96_NEW_SINGLE_WORKER_AND_ORIGINAL_D1_READONLY_PREFLIGHT_PASS');
  phase='CREATE_NEW_RUN_ID_D1';
  owned.nativeId=await createD1(c.dbToken,owned.native,owned);
  await detail(c.dbToken,owned.nativeId,owned.native,owned);
  assert.deepEqual(await originals(c.dbToken,owned),baseline);
  phase='CREATE_SYN_ONLY_SCHEMA';
  const dbcfg=dbConfig(dir,owned.native,owned.nativeId,owned);
  wrangler(['d1','execute',owned.native,'--remote','--file',
   SCHEMA,'--config',dbcfg],c.dbToken,230000);
  phase='SEED_ONLY_SYNTHETIC_DATES';
  const seeded=await seed(c.dbToken,owned);
  assert.equal((await snapshotOf(c.dbToken,owned,owned.nativeId)).p93_practices.length,5);
  console.log('PHASE96_SYN_ONLY_SEED_WINDOW_JST: today='+seeded.today+' cutoff='+seeded.cutoff);
  phase='WORKER_LAST_BEFORE_WRITE_PREFLIGHT';
  const before=await cfWorker('GET','/workers/scripts/'+WORKER,c.workerToken);
  assert.equal(before.status,200);assert.equal(workerFingerprint(before.body),sourceHash,
   'P96_WORKER_CONCURRENT_CHANGE');
  phase='DEPLOY_NEW_WORKER_ONLY';
  const wcfg=workerConfig(dir,owned);
  workerAttempted=true;
  wrangler(['deploy','--config',wcfg],c.workerToken,230000);
  phase='CHECK_ONE_WORKER_BINDING_AND_CRON';
  verifiedDeployedHash=await workerUpdateProven(c.workerToken,owned);
  phase='WAIT_GENUINE_CLOUD_CRON';
  await waitForCron(c.dbToken,owned);
  console.log('PHASE96_WORKER_NATIVE_REAL_CRON_VALIDATED');
  // Delete the Worker FIRST, before D1 backup, to avoid a still-live cron
  // racing with the database export. If deletion is not independently proven,
  // we preserve run-ID D1s for investigation rather than orphan a live Worker.
  phase='DELETE_ONE_PRECREATED_WORKER';
  workerGone=await deleteWorker(c.workerToken,sourceHash,workerAttempted,owned,verifiedDeployedHash);
  phase='BACKUP_RESTORE_AFTER_WORKER_DELETE';
  await delay(4000);
  await backupRestore(dir,c.dbToken,owned);
  phase='ORIGINAL_D1_POST_NATIVITY_CHECK';
  assert.deepEqual(await originals(c.dbToken,owned),baseline);
  done=true;
 }catch(err){
  console.error('PHASE96_REMOTE_NO_GO_STAGE: '+phase);
  console.error('PHASE96_FAILURE_CLASS: '+String(err.message).slice(0,140));
 }finally{
  // Before any deploy attempt the blank Worker is a safe fixture to retain
  // for retry. To delete newly seeded run-ID D1 the Worker must be proven
  // unbound and unchanged with a second read-only preflight.
  if(workerOwned&&!workerGone&&!workerAttempted){
   try{
    const p95=await P95.preflight(e);
    assert.equal(p95.source,'blank-starter');
    const current=await cfWorker('GET','/workers/scripts/'+WORKER,c.workerToken);
    assert.equal(P95.sourceKind(current.body),'blank-starter');
    assert.equal(workerFingerprint(current.body),sourceHash,
     'P96_PREDEPLOY_WORKER_SOURCE_UNSTABLE');
    workerVerifiedUnbound=true;
    console.log('PHASE96_PREDEPLOY_WORKER_RETAINED_UNBOUND_FOR_RETRY');
   }catch(err){
    clean=false;
    console.error('PHASE96_PREDEPLOY_BINDING_UNVERIFIED: '+String(err.message).slice(0,140));
   }
  }
  if(workerOwned&&!workerGone&&workerAttempted){
   try{workerGone=await deleteWorker(c.workerToken,sourceHash,workerAttempted,owned,verifiedDeployedHash)}
   catch(err){
    clean=false;
    console.error('PHASE96_MANUAL_WORKER_CLEANUP_REQUIRED: '+String(err.message).slice(0,140));
   }
  }
  if(workerGone||workerVerifiedUnbound||!workerOwned){
   try{await cleanupD1(c.dbToken,owned);}
   catch(err){
    clean=false;console.error('PHASE96_MANUAL_D1_CLEANUP_REQUIRED: '+String(err.message).slice(0,140));
   }
  }else{
   clean=false;console.error('PHASE96_D1_NOT_DELETED_WHILE_WORKER_EXISTENCE_UNVERIFIED');
  }
  try{
   if(baseline){
    assert.deepEqual(await originals(c.dbToken,owned),baseline,'P96_ORIGINAL_D1_INVARIANT');
    assert.equal((await listD1(c.dbToken,owned)).length,2,'P96_D1_RESIDUAL');
    console.log('PHASE96_ONLY_ORIGINAL_TWO_D1_REMAIN_READONLY_PASS');
   }
  }catch(err){clean=false;console.error('PHASE96_D1_POST_CLEANUP_NO_GO: '+String(err.message).slice(0,80))}
  fs.rmSync(dir,{force:true,recursive:true});
 }
 if(!done||!clean||!workerGone)throw Error('PHASE96_NATIVE_CRON_OR_CLEANUP_NO_GO');
 console.log('PHASE96_ONE_WORKER_AND_TWO_DISPOSABLE_D1_FULL_CLEANUP_PASS');
}
function selfTest(){
 const e={GITHUB_REPOSITORY:'hitoriojisan52/zenryoku-smash-staging',
  GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'push',
  D1_STAGE_ACCOUNT_ID:ACCOUNT,CLOUDFLARE_ACCOUNT_ID:ACCOUNT,
  P95_PREFLIGHT_ENABLED:'true',GITHUB_RUN_ID:'45086161499',
  D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',
  D1_STAGE_API_TOKEN:'synthetic_stage_database_token',
  D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN:'synthetic_one_worker_admin_token'};
 const c=config(e);assert.equal(c.native,'zenryoku-smash-p96-45086161499-native');
 for(const diff of [{GITHUB_REF:'refs/heads/feature'}, {GITHUB_EVENT_NAME:'pull_request'},
  {P95_PREFLIGHT_ENABLED:'false'},{D1_PHASE95_SCOPED_WORKER_ADMIN_TOKEN:''},
  {D1_STAGE_ACCOUNT_ID:'other'}, {GITHUB_RUN_ID:'1/other'}])
  assert.throws(()=>config({...e,...diff}));
 for(const other of ['/workers/scripts/zenryoku-smash-p45-native-fixture-stage',
  '/workers/scripts/zenryoku-smash-staging-api'])
  assert.throws(()=>fixedWorker('GET',other));
 for(const verb of ['PATCH','POST'])
  assert.throws(()=>fixedWorker(verb,'/workers/scripts/'+WORKER));
 for(const verb of ['DELETE','PUT'])
  assert.throws(()=>fixedWorker(verb,'/workers/scripts/'+WORKER+'/settings'));
 assert.throws(()=>fixedD1('POST','/d1/database',{name:'zenryoku-smash-staging-d1'},
  {allowedNames:[c.native,c.restore]}));
 assert.throws(()=>fixedD1('DELETE','/d1/database/'+e.D1_STAGE_DATABASE_ID,null,{
  nativeId:'22222222-3333-4444-8555-666666666666',
  restoreId:null}));
 const d=seedDates(Date.parse('2026-11-23T15:30:00Z'));
 assert.equal(d.today,'2026-11-24');assert.equal(d.cutoff,'2026-11-30');
 const boundary=seedDates(Date.parse('2026-11-24T15:00:00Z'));
 assert.equal(boundary.today,'2026-11-25');assert.equal(boundary.cutoff,'2026-12-31');
 const source=fs.readFileSync(WORKER_SRC,'utf8');
 assert(source.includes(MARKER)&&source.includes('db.batch(')&&source.includes('Promise.allSettled('));
 assert(source.includes("status:503")&&source.includes('async scheduled('));
 assert(!source.includes('LINE_LOGIN_CHANNEL_ID')&&!source.includes('GAS_WEB_APP_URL'));
 const schema=fs.readFileSync(SCHEMA,'utf8');
 assert.equal((schema.match(/^CREATE TABLE /gm)||[]).length,5);
 assert(schema.includes('RAISE(ABORT')&&schema.includes('p96_race_probe'));
 console.log('PHASE96_NATIVE_ONE_WORKER_TWO_NEW_D1_EXPLICIT_SCOPE_OFFLINE_PASS');
 console.log('PHASE96_JST_25TH_AND_NATIVE_EIGHT_RACE_FAULT_DESIGN_PASS');
}
if(require.main===module){
 if(process.argv[2]==='self-test')selfTest();
 else if(process.argv[2]==='run')run().catch(err=>{
  console.error('PHASE96_REMOTE_FAILED: '+String(err.message).slice(0,120));
  process.exitCode=1;
 });
 else{console.error('P96_ONLY_SELF_TEST_OR_RUN');process.exitCode=1;}
}
module.exports={config,fixedWorker,fixedD1,seedDates,verifyNative,workerFingerprint,recoverPreDeployOrphan,run,selfTest};
