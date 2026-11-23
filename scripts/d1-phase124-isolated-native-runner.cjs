#!/usr/bin/env node
'use strict';
// PHASE124_NEW_ONLY: real Cloudflare fixture runner for user-approved A.
// Never import or redeploy retired 95-99 workflows. No business data or API.
// NEVER call this against existing D1 or any Worker except the NEW exact name.
// Runs only by GitHub manual workflow_dispatch main with explicit opt-in.
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {randomBytes,createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const gate=require('./d1-phase124-isolated-readonly-preflight.cjs');
const {checkIdentity,compare,sourceSQL,fixtureSQL}=
  require('./d1-phase14-readonly-postcheck.cjs');
const ACCOUNT=gate.ACCOUNT,WORKER=gate.WORKER,WORKER_ROUTE=gate.ROUTE;
const ROOT=path.resolve(__dirname,'..');
const SRC=path.join(ROOT,'d1-staging/phase124/isolated-native-worker.mjs');
const SCHEMA=path.join(ROOT,'d1-staging/phase124/synthetic-native-schema.sql');
const MARKER='ZS_PHASE124_NEW_ISOLATED_NATIVE_ONLY_20261123';
const URL='https://'+WORKER+'.hitori-ojisan-52.workers.dev';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TABLES=['p124_state','p124_guard','p124_audit'];
const selTable=t=>'SELECT * FROM '+t+' ORDER BY 1';
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let requestCount=0;
const hash=s=>createHash('sha256').update(s).digest('hex');
function sourceHash(src){
  // Cloudflare may return fresh multipart boundaries on each source GET.
  const start=/^--([^\r\n]{12,160})\r?\n/.exec(src);
  if(start){
    const parts=src.split('--'+start[1]);
    if(parts.length>=3&&parts[0]===''&&/^--\s*$/.test(parts.at(-1).trim()))
      return hash(parts.slice(1,-1).map(s=>s.replace(/^\r?\n/,'')
        .replace(/\r?\n$/,'')).sort().join('\n--P124-PART--\n'));
  }
  return hash(src);
}
function config(e) {
  const initial=gate.config(e);
  assert.equal(e.P124_MODE,'native','P124_MANUAL_NATIVE_MODE_ONLY');
  assert.equal(e.P124_NATIVE_ENABLED,'true','P124_NATIVE_EXPLICIT_OPT_IN');
  // Routes/Custom Domains cannot be attested by dedicated worker GET token.
  // This is an additional user dashboard attestation, NOT API proof.
  assert.equal(e.P124_ROUTES_CONFIRMED_EMPTY,'true','P124_ROUTES_UI_PROOF_REQUIRED');
  assert.match(e.D1_STAGE_DATABASE_ID||'',UUID,'P124_ORIGINAL_D1_ID_REQUIRED');
  assert.ok(typeof e.D1_STAGE_API_TOKEN==='string'&&
    e.D1_STAGE_API_TOKEN.length>20,'P124_D1_STAGE_TOKEN_REQUIRED');
  const run=e.GITHUB_RUN_ID;
  const native='zenryoku-smash-p124-'+run+'-native';
  const restore='zenryoku-smash-p124-'+run+'-restore';
  for(const n of [native,restore]){
    assert.match(n,/^zenryoku-smash-p124-[1-9][0-9]{7,19}-(native|restore)$/);
    assert.ok(n.length<=63,'P124_NEW_DB_NAME_TOO_LONG');
  }
  return {...initial,native,restore,run,base:e.D1_STAGE_DATABASE_ID.toLowerCase(),
    d1Token:e.D1_STAGE_API_TOKEN};
}
function dbGuard(method,ep,body,o) {
  if(method==='GET'&&ep==='/d1/database?per_page=100&page=1')return;
  if(method==='POST'&&ep==='/d1/database'){
    assert.ok([o.native,o.restore].includes(body?.name),'P124_NEW_DB_NAME_ONLY');
    return;
  }
  const m=/^\/d1\/database\/([a-f0-9-]{36})(\/query)?$/i.exec(ep);
  assert.ok(m,'P124_D1_ENDPOINT_UNEXPECTED');
  const id=m[1].toLowerCase(),query=!!m[2];
  assert.match(id,UUID,'P124_DATABASE_UUID_INVALID');
  if(query){
    assert.equal(method,'POST','P124_DB_QUERY_SELECT_ONLY');
    assert.match(body?.sql||'',/^SELECT\s/i,'P124_DB_QUERY_IS_NOT_SELECT');
    if(id===o.base || id===o.otherOriginal) {
      assert.ok(body.sql===sourceSQL()||body.sql===fixtureSQL(),
        'P124_ORIGINAL_DB_SQL_NOT_ALLOWLISTED');
    } else {
      assert.ok([o.nativeId,o.restoreId].includes(id),
        'P124_DB_QUERY_UNOWNED');
      assert.ok(TABLES.some(t=>body.sql===selTable(t)),
        'P124_SYN_DB_SQL_NOT_ALLOWLISTED');
    }
  }else{
    assert.ok([o.nativeId,o.restoreId].includes(id)&&id!==o.base&&
      id!==o.otherOriginal,'P124_DB_NOT_CREATED_THIS_RUN');
    assert.ok(method==='GET'||method==='DELETE','P124_DB_MUTATION_NOT_ALLOWED');
  }
}
function workerGuard(method,ep){
  assert.equal(ep,WORKER_ROUTE,'P124_OLD_OR_OTHER_WORKER_DENIED');
  assert.ok(method==='GET'||method==='DELETE','P124_WORKER_ACTION_DENIED');
}
async function api(method,ep,token,body,kind,owned,allow=[200,201,204]){
  if(kind==='worker')workerGuard(method,ep);
  else dbGuard(method,ep,body,owned);
  assert(++requestCount<=500,'P124_API_BUDGET');
  const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+ep,{
    method,redirect:'error',signal:AbortSignal.timeout(29000),
    headers:{Authorization:'Bearer '+token,Accept:'application/json',
      ...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{})
  });
  if(!allow.includes(response.status))
    throw Error('P124_'+kind.toUpperCase()+'_'+method+'_HTTP_'+response.status);
  if(kind==='worker'&&method==='GET'){
    return {status:response.status,body:response.status===200?await response.text():''};
  }
  if(response.status===204)return {success:true,status:204};
  if(kind==='worker'&&response.status===404)return {success:false,status:404};
  const data=await response.json().catch(()=>null);
  assert.equal(data?.success,true,'P124_CLOUDFLARE_RESPONSE_NOT_SUCCESS');
  return data;
}
async function dbList(token,o){
  const result=await api('GET','/d1/database?per_page=100&page=1',token,null,'d1',o);
  assert.ok(Array.isArray(result.result),'P124_D1_LIST_MISSING');
  assert.ok(!result.result_info||result.result_info.total_pages<=1,
    'P124_D1_LIST_INCOMPLETE');
  return result.result;
}
function dbIdentity(items,o){
  const extras=[[o.native,o.nativeId],[o.restore,o.restoreId]]
    .filter(x=>x[1]);
  assert.equal(items.length,2+extras.length,'P124_ACCOUNT_D1_INVENTORY_CHANGED');
  for(const [name,id] of extras){
    assert.match(id,UUID);
    assert.equal(items.filter(d=>d.name===name &&
      (d.uuid||'').toLowerCase()===id).length,1,
      'P124_DISPOSABLE_DB_IDENTITY_CHANGED');
  }
  const remaining=items.filter(x=>!extras.some(y=>x.name===y[0]));
  const other=checkIdentity(remaining,o.base);
  if(o.otherOriginal)assert.equal(other.toLowerCase(),o.otherOriginal);
  o.otherOriginal=other.toLowerCase();
  return o.otherOriginal;
}
async function dbSelect(token,id,sql,o){
  const d=await api('POST','/d1/database/'+id+'/query',token,{sql,params:[]},'d1',o);
  assert.equal(d.result?.length,1,'P124_SELECT_RESULT_SHAPE');
  assert.equal(d.result[0]?.success,true,'P124_SELECT_FAILED');
  assert.ok(Array.isArray(d.result[0].results),'P124_SELECT_RESULTS_MISSING');
  return d.result[0].results;
}
async function originals(token,o){
  dbIdentity(await dbList(token,o),o);
  const a=(await dbSelect(token,o.base,sourceSQL(),o))[0];
  const b=(await dbSelect(token,o.otherOriginal,fixtureSQL(),o))[0];
  compare(a,b);
  return {a,b};
}
async function newDb(token,name,o){
  assert.ok([o.native,o.restore].includes(name));
  assert.ok(!o.nativeId || name!==o.native,'P124_ALREADY_CREATED_NATIVE');
  assert.ok(!o.restoreId || name!==o.restore,'P124_ALREADY_CREATED_RESTORE');
  const reply=await api('POST','/d1/database',token,{name},'d1',o);
  const id=(reply.result?.uuid||'').toLowerCase();
  assert.match(id,UUID,'P124_CREATE_MISSING_UUID');
  assert.equal(reply.result?.name,name,'P124_CREATE_WRONG_DB_NAME');
  assert.ok(![o.base,o.otherOriginal].includes(id),'P124_OLD_DB_ID_COLLISION');
  if(name===o.native)o.nativeId=id;
  else o.restoreId=id;
  await databaseDetail(token,id,name,o);
  dbIdentity(await dbList(token,o),o);
  return id;
}
async function databaseDetail(token,id,name,o){
  const x=await api('GET','/d1/database/'+id,token,null,'d1',o);
  assert.equal(x.result?.name,name,'P124_DB_DETAIL_NAME_MISMATCH');
  assert.equal((x.result?.uuid||'').toLowerCase(),id,
    'P124_DB_DETAIL_ID_MISMATCH');
}
async function snapshot(token,id,o){
  const data={};
  for(const table of TABLES)data[table]=await dbSelect(token,id,selTable(table),o);
  return data;
}
function assertInitial(snapshot) {
  assert.deepEqual(snapshot.p124_state,[{id:1,version:0}]);
  assert.deepEqual(snapshot.p124_guard,[]);
  assert.deepEqual(snapshot.p124_audit,[]);
}
function assertWinner(snapshot){
  assert.deepEqual(snapshot.p124_state,[{id:1,version:1}]);
  assert.deepEqual(snapshot.p124_guard,[{op:'SYN-P124-NATIVE-CAS-ONE',changed:1}]);
  assert.deepEqual(snapshot.p124_audit,[{op:'SYN-P124-NATIVE-CAS-ONE',version:1}]);
}
function jsonFile(dir,label,data) {
  const file=path.join(dir,label+'.json');
  fs.writeFileSync(file,JSON.stringify(data),{mode:0o600,flag:'wx'});
  return file;
}
function cli(args,token,timeout=240000) {
  assert.ok((args[0]==='d1'&&['execute','export'].includes(args[1]))||
    (args[0]==='deploy'&&args[1]==='--config'),
    'P124_WRANGLER_COMMAND_NOT_ALLOWLISTED');
  assert.ok(args.includes('--config'),'P124_GENERATED_WRANGLER_CONFIG_REQUIRED');
  try{
    return execFileSync('npx',['--yes','wrangler@4',...args],{
      cwd:ROOT,encoding:'utf8',timeout,stdio:['ignore','pipe','pipe'],
      env:{...process.env,CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:ACCOUNT}
    });
  }catch{
    throw Error('P124_WRANGLER_COMMAND_FAILED_'+args[0]);
  }
}
function dbConfig(dir,o,which){
  const name=which==='native'?o.native:o.restore;
  const id=which==='native'?o.nativeId:o.restoreId;
  assert.match(id||'',UUID);
  return jsonFile(dir,'db-'+which,{name:WORKER,main:SRC,
    compatibility_date:'2026-11-23',
    d1_databases:[{binding:'P124_RUN_DB',database_name:name,database_id:id}]});
}
function workerConfig(dir,o,probe){
  assert.match(o.nativeId||'',UUID);
  assert.ok(typeof probe==='string'&&probe.length>=43);
  return jsonFile(dir,'worker',{name:WORKER,main:SRC,
    compatibility_date:'2026-11-23',workers_dev:true,preview_urls:false,
    vars:{P124_SYN_PROBE_MODE:'SYN_P124_FICTIONAL_D1_ONLY',
      P124_RUN_PROBE_KEY:probe},
    d1_databases:[{binding:'P124_RUN_DB',
      database_name:o.native,database_id:o.nativeId}]});
}
async function workerDetails(token){
  const prefix='https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT;
  async function direct(route) {
    assert.ok([WORKER_ROUTE+'/settings',WORKER_ROUTE+'/schedules',WORKER_ROUTE+'/secrets']
      .includes(route),'P124_WORKER_DETAIL_ROUTE_NOT_FIXED');
    const res=await fetch(prefix+route,{method:'GET',redirect:'error',
      signal:AbortSignal.timeout(25000),
      headers:{Authorization:'Bearer '+token,Accept:'application/json'}});
    if(res.status!==200)throw Error('P124_WORKER_DETAILS_HTTP_'+res.status);
    const body=await res.json().catch(()=>null);
    assert.equal(body?.success,true,'P124_WORKER_DETAILS_UNREADABLE');
    return body;
  }
  const [settings,schedules,secrets]=await Promise.all([
    direct(WORKER_ROUTE+'/settings'),
    direct(WORKER_ROUTE+'/schedules'),
    direct(WORKER_ROUTE+'/secrets')
  ]);
  assert.ok(Array.isArray(settings.result?.bindings),'P124_BINDINGS_MISSING');
  assert.deepEqual(schedules.result?.schedules,[],'P124_CRON_MUST_STAY_ZERO');
  assert.deepEqual(secrets.result,[],'P124_SECRETS_MUST_STAY_ZERO');
  return settings.result.bindings;
}
async function deployedWorker(token,o) {
  const worker=await api('GET',WORKER_ROUTE,token,null,'worker',o,[200]);
  assert.ok(worker.body.includes(MARKER),'P124_DEPLOYED_SOURCE_MARKER_MISSING');
  const bindings=await workerDetails(token);
  const d1=bindings.filter(b=>['d1','d1_database','d1_databases'].includes(b.type));
  assert.equal(bindings.length,3,'P124_UNEXPECTED_WORKER_BINDINGS');
  assert.equal(d1.length,1,'P124_NOT_EXACTLY_ONE_NEW_D1_BINDING');
  assert.deepEqual(bindings.filter(b=>b!==d1[0]).map(b=>[b.name,b.type]).sort(),
    [['P124_RUN_PROBE_KEY','plain_text'],['P124_SYN_PROBE_MODE','plain_text']],
    'P124_ONLY_EPHEMERAL_SYNTHETIC_VARIABLES');
  assert.equal(d1[0].name,'P124_RUN_DB','P124_D1_BINDING_NAME');
  assert.equal((d1[0].id||d1[0].database_id||'').toLowerCase(),
    o.nativeId,'P124_D1_BOUND_WRONG_UUID');
  return sourceHash(worker.body);
}
async function probe(method,endpoint,key,expected){
  assert.ok(['/__p124/read','/__p124/fault','/__p124/cas'].includes(
    endpoint.split('?')[0]),'P124_PROBE_ROUTE');
  const reply=await fetch(URL+endpoint,{method,redirect:'error',
    signal:AbortSignal.timeout(25000),
    headers:{'x-zs-p124-probe':key,'cache-control':'no-store'}});
  if(expected!==undefined)assert.equal(reply.status,expected,'P124_WORKER_HTTP_UNEXPECTED');
  const data=await reply.json().catch(()=>null);
  assert.ok(data&&typeof data==='object','P124_WORKER_RESULT_NOT_JSON');
  return {status:reply.status,data};
}
function readProof(r,expectedVersion){
  assert.equal(r.status,200);
  assert.equal(r.data.status,'synthetic_read_only');
  assert.equal(r.data.version,expectedVersion);
  assert.equal(r.data.auditCount,expectedVersion);
  assert.equal(r.data.guardCount,expectedVersion);
  assert.equal(r.data.writeAllowed,false);
  assert.equal(r.data.retryAllowed,false);
  assert.ok(typeof r.data.bookmark==='string'&&r.data.bookmark.length>=10,
    'P124_SESSION_BOOKMARK_MISSING');
}
async function nativeProbe(key){
  const pre=await probe('GET','/__p124/read',key,200);
  readProof(pre,0);
  const fault=await probe('POST','/__p124/fault',key,409);
  assert.equal(fault.data.status,'synthetic_fault_rolled_back');
  readProof(await probe('GET','/__p124/read',key,200),0);
  const attempts=await Promise.allSettled(Array.from({length:8},
    ()=>probe('POST','/__p124/cas',key)));
  assert.ok(attempts.every(x=>x.status==='fulfilled'),'P124_HTTP_FAILURE_IN_RACE');
  const winners=attempts.filter(x=>x.value.status===200);
  const conflict=attempts.filter(x=>x.value.status===409);
  assert.equal(winners.length,1,'P124_NATIVE_CAS_NOT_EXACTLY_ONE_WINNER');
  assert.equal(conflict.length,7,'P124_NATIVE_CAS_NOT_SEVEN_CONFLICTS');
  assert.equal(winners[0].value.data.status,'synthetic_committed');
  const w=winners[0].value.data.bookmark;
  assert.ok(typeof w==='string'&&w.length>=10&&w.length<500);
  const post=await probe('GET','/__p124/read',key,200);
  readProof(post,1);
  readProof(await probe('GET','/__p124/read?bookmark='+encodeURIComponent(w),key,200),1);
  // Lost response must NOT POST again. Read-only snapshot shows receipt only.
  readProof(await probe('GET','/__p124/read',key,200),1);
  console.log('P124_NATIVE_REAL_BATCH_CHECK_ROLLBACK_PASS');
  console.log('P124_NATIVE_REAL_EIGHT_CONCURRENT_CAS_ONE_WINNER_PASS');
  console.log('P124_FIRST_PRIMARY_BOOKMARK_READ_ONLY_PASS');
}
async function workerDeletion(token,o,expectedSource=null,blankHash=null){
  const before=await api('GET',WORKER_ROUTE,token,null,'worker',o,[200]);
  const source=sourceHash(before.body);
  if(expectedSource)assert.equal(source,expectedSource,'P124_WORKER_CHANGED_BEFORE_DELETE');
  else {
    assert.ok(blankHash&&source===blankHash,'P124_UNKNOWN_WORKER_SOURCE_NO_DELETE');
    gate.sourceKind(before.body);
  }
  const bindings=await workerDetails(token);
  if(expectedSource) {
    assert.equal(bindings.length,3);
    assert.deepEqual(bindings.filter(b=>b.name!=='P124_RUN_DB')
      .map(b=>[b.name,b.type]).sort(),
      [['P124_RUN_PROBE_KEY','plain_text'],['P124_SYN_PROBE_MODE','plain_text']],
      'P124_UNEXPECTED_POSTDEPLOY_VARIABLES');
    const bound=bindings.find(b=>b.name==='P124_RUN_DB');
    assert.ok(bound&&['d1','d1_database','d1_databases'].includes(bound.type));
    assert.equal((bound.id||bound.database_id||'').toLowerCase(),o.nativeId);
  }else assert.deepEqual(bindings,[],'P124_UNKNOWN_PREDEPLOY_BINDING');
  await api('DELETE',WORKER_ROUTE,token,null,'worker',o,[200,202,204]);
  // Scoped token can lose access after deletion: API GET may 403 or 404.
  // Public 404 twice is necessary; HTTP 503 is NOT adequate proof of removal.
  for(let i=0;i<2;i++){
    const response=await fetch(URL+'/?p124_deleted_check=1',{redirect:'error',
      signal:AbortSignal.timeout(20000)});
    assert.equal(response.status,404,'P124_PUBLIC_WORKER_NOT_DELETED');
    await sleep(1000);
  }
  return true;
}
async function backupRestore(dir,token,o){
  const sqlFile=path.join(dir,'p124-new-db-export.sql');
  const nConfig=dbConfig(dir,o,'native');
  cli(['d1','export',o.native,'--remote','--output',sqlFile,
    '--config',nConfig],token);
  assert.ok(fs.existsSync(sqlFile),'P124_NATIVE_EXPORT_MISSING');
  const sql=fs.readFileSync(sqlFile,'utf8');
  assert.ok(sql.includes('p124_state')&&sql.includes('p124_guard')&&
    sql.includes('p124_audit'),'P124_EXPORT_TABLES_MISSING');
  assert.ok(!/\bLINE\b|\bGAS\b|zenryoku-smash-staging-d1/i.test(sql),
    'P124_EXPORT_CONTAINS_EXTERNAL_DATA');
  await newDb(token,o.restore,o);
  cli(['d1','execute',o.restore,'--remote','--file',sqlFile,
    '--config',dbConfig(dir,o,'restore')],token);
  const primary=await snapshot(token,o.nativeId,o);
  const recovered=await snapshot(token,o.restoreId,o);
  assertWinner(primary);
  assert.deepEqual(recovered,primary,'P124_NEW_RESTORED_DB_NOT_IDENTICAL');
  console.log('P124_ONLY_NEW_D1_EXPORT_AND_NEW_DB_RESTORE_PARITY_PASS');
}
async function deleteD1(token,id,name,o){
  assert.ok(id&&[o.nativeId,o.restoreId].includes(id),'P124_DELETION_NOT_RUN_OWNED_DB');
  assert.ok([o.native,o.restore].includes(name));
  await databaseDetail(token,id,name,o);
  await api('DELETE','/d1/database/'+id,token,null,'d1',o,[200,202,204]);
  if(name===o.native)o.nativeId=null;
  else o.restoreId=null;
  assert.ok((await dbList(token,o)).every(db=>db.uuid?.toLowerCase()!==id),
    'P124_DELETED_DB_STILL_LISTED');
}
async function run(e=process.env) {
  const c=config(e),o={native:c.native,restore:c.restore,base:c.base,
    nativeId:null,restoreId:null,otherOriginal:null};
  let phase='INIT',preSource=null,postSource=null,workerTouched=false;
  let workerGone=false,workerBlankUnbound=false,dbBefore=null,success=false,cleanupOK=true;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'SYN-p124-new-'));
  try{
    phase='EXACT_NEW_WORKER_READ_ONLY_PREFLIGHT';
    const p=await gate.preflight(e);
    assert.equal(p.source,'fresh-hello-world-only');
    const w=await api('GET',WORKER_ROUTE,c.token,null,'worker',o,[200]);
    gate.sourceKind(w.body);
    preSource=sourceHash(w.body);
    phase='EXISTING_TWO_D1_READ_ONLY_BASELINE';
    dbBefore=await originals(c.d1Token,o);
    assert.equal((await dbList(c.d1Token,o)).length,2);
    phase='NEW_RUN_ID_D1_CREATE';
    await newDb(c.d1Token,o.native,o);
    phase='NEW_RUN_ID_D1_SCHEMA';
    cli(['d1','execute',o.native,'--remote','--file',SCHEMA,
      '--config',dbConfig(dir,o,'native')],c.d1Token);
    assertInitial(await snapshot(c.d1Token,o.nativeId,o));
    assert.deepEqual(await originals(c.d1Token,o),dbBefore);
    phase='WORKER_SOURCE_RECHECK_BEFORE_DEPLOY';
    const w2=await api('GET',WORKER_ROUTE,c.token,null,'worker',o,[200]);
    assert.equal(sourceHash(w2.body),preSource,'P124_PREDEPLOY_SOURCE_CHANGED');
    assert.deepEqual(await workerDetails(c.token),[],'P124_PREDEPLOY_BINDING_CHANGED');
    phase='SCOPED_WORKER_DEPLOY_NEW_DB_ONLY';
    const key=randomBytes(32).toString('base64url');
    workerTouched=true;
    cli(['deploy','--config',workerConfig(dir,o,key)],c.token);
    phase='WORKER_BINDING_AND_SOURCE_POSTCHECK';
    postSource=await deployedWorker(c.token,o);
    phase='REAL_NATIVE_BATCH_AND_STRONG_READ_PROBE';
    await nativeProbe(key);
    assertWinner(await snapshot(c.d1Token,o.nativeId,o));
    assert.deepEqual(await originals(c.d1Token,o),dbBefore);
    phase='EXACT_NEW_WORKER_DELETE_BEFORE_DB_BACKUP';
    workerGone=await workerDeletion(c.token,o,postSource);
    phase='NEW_D1_BACKUP_RESTORE_AND_PARITY';
    await backupRestore(dir,c.d1Token,o);
    phase='NEW_RESTORE_DB_DELETE';
    await deleteD1(c.d1Token,o.restoreId,o.restore,o);
    phase='NEW_NATIVE_DB_DELETE';
    await deleteD1(c.d1Token,o.nativeId,o.native,o);
    phase='FINAL_ORIGINALS_AND_ZERO_RESIDUAL';
    assert.deepEqual(await originals(c.d1Token,o),dbBefore);
    assert.equal((await dbList(c.d1Token,o)).length,2);
    success=true;
  }catch(err){
    console.error('P124_REAL_NATIVE_NO_GO_STAGE:'+phase);
    console.error('P124_FAILURE_CLASS:'+String(err.message).slice(0,130));
  }finally{
    // Safe cleanup only after exact source+binding checks and Worker 404 proof.
    if(!workerGone && preSource){
      try{
        const current=await api('GET',WORKER_ROUTE,c.token,null,'worker',o,[200]);
        if(current.body.includes(MARKER)){
          // After an unknown deployment outcome, only *our* exact fixture
          // with an exclusively *new* D1 binding may be deleted.
          const proof=await deployedWorker(c.token,o);
          workerGone=await workerDeletion(c.token,o,proof);
        }else{
          gate.sourceKind(current.body);
          assert.equal(sourceHash(current.body),preSource,
            'P124_PRECREATED_WORKER_SOURCE_CHANGED');
          assert.deepEqual(await workerDetails(c.token),[],
            'P124_BLANK_WORKER_HAS_UNEXPECTED_BINDING');
          workerBlankUnbound=true;
          console.log('P124_UNUSED_PRECREATED_WORKER_LEFT_BLANK_FOR_SAFE_RETRY');
        }
      }catch(err){
        cleanupOK=false;
        console.error('P124_MANUAL_WORKER_REVIEW_REQUIRED:'+String(err.message).slice(0,110));
      }
    }
    if(workerGone||workerBlankUnbound){
      for(const [id,name] of [[o.restoreId,o.restore],[o.nativeId,o.native]]){
        if(id)try{await deleteD1(c.d1Token,id,name,o);}
        catch(err){cleanupOK=false;
          console.error('P124_MANUAL_DB_REVIEW_REQUIRED:'+name+':'+
            String(err.message).slice(0,90));}
      }
    }else{
      cleanupOK=false;
      console.error('P124_DB_RETAINED_UNTIL_WORKER_UNBOUND_OR_DELETION_PROVEN');
    }
    if(dbBefore)try{
      assert.deepEqual(await originals(c.d1Token,o),dbBefore);
      assert.equal((await dbList(c.d1Token,o)).length,2);
      console.log('P124_ORIGINAL_TWO_D1_READ_ONLY_PARITY_AND_NO_EXTRAS_PASS');
    }catch{
      cleanupOK=false;
      console.error('P124_MANUAL_D1_INVENTORY_REVIEW_REQUIRED');
    }
    fs.rmSync(dir,{recursive:true,force:true});
  }
  if(!success||!cleanupOK||!workerGone)
    throw Error('P124_NATIVE_RUN_OR_CLEANUP_NOT_PROVEN');
  console.log('P124_REAL_NEW_WORKER_AND_NEW_D1_CLEANUP_CONFIRMED_PASS');
}
async function selfTest(){
  const e={GITHUB_REPOSITORY:gate.REPO,GITHUB_REF:'refs/heads/main',
    GITHUB_EVENT_NAME:'workflow_dispatch',D1_STAGE_ACCOUNT_ID:ACCOUNT,
    P124_PREFLIGHT_ENABLED:'true',GITHUB_RUN_ID:'45180000001',
    D1_PHASE124_SCOPED_WORKER_ADMIN_TOKEN:'SYN_P124_FAKE_WORKER_ADMIN_TOKEN',
    P124_MODE:'native',P124_NATIVE_ENABLED:'true',
    P124_ROUTES_CONFIRMED_EMPTY:'true',
    D1_STAGE_DATABASE_ID:'11111111-2222-4333-8444-555555555555',
    D1_STAGE_API_TOKEN:'SYN_P124_FAKE_D1_ADMIN_TOKEN'};
  const c=config(e);
  assert.equal(c.native,'zenryoku-smash-p124-45180000001-native');
  for(const diff of [
    {P124_MODE:'preflight'}, {P124_NATIVE_ENABLED:'false'},
    {P124_ROUTES_CONFIRMED_EMPTY:'false'}, {GITHUB_EVENT_NAME:'push'},
    {GITHUB_REF:'refs/heads/test'}, {D1_STAGE_API_TOKEN:''},
    {D1_STAGE_DATABASE_ID:'0'.repeat(36)}
  ])assert.throws(()=>config({...e,...diff}));
  assert.throws(()=>workerGuard('GET','/workers/scripts/zenryoku-smash-staging-api'));
  assert.throws(()=>workerGuard('DELETE','/workers/scripts/zenryoku-smash-p94-native-cron-fixture-stage'));
  assert.throws(()=>workerGuard('PUT',WORKER_ROUTE));
  const o={native:c.native,restore:c.restore,base:c.base,
    otherOriginal:'22222222-3333-4444-8555-666666666666',
    nativeId:'33333333-4444-4555-8666-777777777777',restoreId:null};
  dbGuard('GET','/d1/database?per_page=100&page=1',null,o);
  dbGuard('POST','/d1/database',{name:o.native},o);
  assert.throws(()=>dbGuard('POST','/d1/database',{name:'zenryoku-smash-staging-d1'},o));
  assert.throws(()=>dbGuard('DELETE','/d1/database/'+o.base,null,o));
  assert.throws(()=>dbGuard('POST','/d1/database/'+o.base+'/query',
    {sql:'DELETE FROM ledger_rows'},o));
  assert.throws(()=>dbGuard('POST','/d1/database/'+o.nativeId+'/query',
    {sql:'DROP TABLE p124_audit'},o));
  assert.throws(()=>dbGuard('GET','/d1/database/00000000-0000-4000-8000-000000000000',null,o));
  assert.match(fs.readFileSync(SRC,'utf8'),/ZS_PHASE124_NEW_ISOLATED_NATIVE_ONLY_20261123/);
  assert.equal((fs.readFileSync(SCHEMA,'utf8').match(/^CREATE TABLE /gm)||[]).length,3);
  assert.ok(fs.readFileSync(SRC,'utf8').includes("withSession('first-primary')"));
  assert.ok(fs.readFileSync(SRC,'utf8').includes('session.batch('));
  console.log('SYN_P124_ONLY_NEW_WORKER_AND_RUN_ID_D1_MUTATION_GUARD_PASS');
  console.log('SYN_P124_NATIVE_APPROVAL_ROUTE_UI_AND_MANUAL_DISPATCH_GUARD_PASS');
  console.log('SYN_P124_OLD_D1_READ_ONLY_AND_CLEANUP_UUID_BOUNDARY_PASS');
}
if(require.main===module){
  if(process.argv[2]==='self-test')selfTest().catch(e=>{
    console.error('SYN_P124_SELFTEST_NO_GO:'+String(e.message).slice(0,120));process.exitCode=1;
  });
  else if(process.argv[2]==='run')run().catch(e=>{
    console.error('P124_REMOTE_FINAL_NO_GO:'+String(e.message).slice(0,100));process.exitCode=1;
  });
  else throw Error('P124_ONLY_SELF_TEST_OR_RUN');
}
module.exports={config,dbGuard,workerGuard,sourceHash,assertInitial,assertWinner,selfTest,run};
