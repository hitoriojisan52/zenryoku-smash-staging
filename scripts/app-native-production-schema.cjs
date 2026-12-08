'use strict';
// Build the exact final empty schema offline. The only remote mutation is one
// explicitly approved D1 SQL batch, never Worker deployment or business data.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {DatabaseSync}=require('node:sqlite');
const {spec,prepareProductionMarker,productionSchemaParts}=require('./app-native-production-target.cjs');
const signed=require('./native-signed-collection.cjs');
const {checkQuota,ordinaryQuotaFailureCode}=require('./d1-quota-preflight.cjs');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const fail=c=>{throw Error('PRODUCTION_SCHEMA_NO_GO_'+c)};
const repo='hitoriojisan52/zenryoku-smash-staging',approval='20261202-prd-schema-only';
// CP108 approval: only the next run of this existing workflow, never a rerun.
const probeApproval='20261202-prd-probe-then-schema',probeRunNumber='2';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const ident=s=>{if(typeof s!=='string'||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(s))fail('IDENTIFIER');return '"'+s+'"'};
const q=(sql,...params)=>({sql,params});
const schemaSql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
const seedCounts=Object.freeze({[spec.markerTable]:1,app_notification_settings:1,app_smash_ticket_program:1,app_smash_publication:1,app_smash_draw_control:1,app_smash_program_epoch:1,app_smash_admin_control:1,app_smash_sample_catalog:24});
const budget=Object.freeze({reads:50000,writes:2000}); // conservative reservation, not a measured bill
const guard=(condition,...p)=>q("SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('PRODUCTION_SCHEMA_GUARD','$.ok') END AS authorized",...p);
const stable=v=>JSON.stringify(v);
function contents(db){
 const objects=db.prepare(schemaSql).all().map(x=>({...x}));
 const tables=objects.filter(o=>o.type==='table').map(o=>o.name);
 if(tables.length!==59||tables.some(n=>n===spec.stageTable||/tournament_entry/.test(n)))fail('TABLE_SCOPE');
 const expected=require('./app-native-business-stage.cjs').expectedSchema(...Array(15).fill(true));
 if(stable(tables.slice().sort())!==stable(expected.tables.map(n=>n===spec.stageTable?spec.markerTable:n).sort()))fail('TABLE_SCOPE');
 const extra=['tr_native_receipt_trash_audit_update','tr_native_receipt_trash_audit_delete','tr_native_receipt_trash_pending_delete','tr_native_receipt_trash_pending_reference'];
 if(stable(objects.filter(o=>o.type==='trigger').map(o=>o.name).sort())!==stable([...new Set([...expected.triggers,...extra])].sort()))fail('TRIGGER_SCOPE');
 const rows={};
 for(const n of tables){const r=db.prepare('SELECT * FROM '+ident(n)+' ORDER BY rowid').all().map(x=>({...x}));if(r.length!==(seedCounts[n]||0))fail('SEED_SCOPE');rows[n]=r;}
 if(Object.keys(seedCounts).some(n=>!tables.includes(n)))fail('SEED_SCOPE');
 if(rows[spec.markerTable][0].marker!==spec.marker||rows[spec.markerTable][0].auth_only!==1||rows.app_smash_ticket_program[0].state!=='inactive'||rows.app_smash_draw_control[0].state!=='paused')fail('SEED_STATE');
 if(signed.schemaState(db.prepare(signed.schemaSql).all())!=='signed'||db.prepare('PRAGMA foreign_key_check').all().length||db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')fail('LOCAL_INTEGRITY');
 return {objects,tables,rows};
}
function localBatch(db,batch){
 db.exec('BEGIN IMMEDIATE');
 try{for(const b of batch)db.prepare(b.sql).all(...b.params);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
}
function buildPlan(){
 const db=new DatabaseSync(':memory:'),replay=new DatabaseSync(':memory:');
 try{
  db.exec('PRAGMA foreign_keys=ON');replay.exec('PRAGMA foreign_keys=ON');
  for(const s of productionSchemaParts(prepareProductionMarker(read('d1-staging/app-native/business-stage-marker.sql')),read))db.exec(s);
  localBatch(db,signed.plan(db.prepare(signed.schemaSql).all(),db.prepare(signed.triggerSql).all(),db.prepare(signed.snapshotSql).get().payload));
  const expected=contents(db);
  // Construct fresh final DDL, not a migration of any real rows. Preserve
  // exact SQLite definitions and all indexes/triggers, including signed ledger.
  const byType=k=>expected.objects.filter(o=>o.type===k);
  if(expected.objects.some(o=>!['table','index','trigger'].includes(o.type)))fail('OBJECT_SCOPE');
  const batch=[guard('NOT EXISTS(SELECT 1 FROM sqlite_master WHERE substr(name,1,7)<>\'sqlite_\' AND name<>\'_cf_KV\')')];
  for(const o of byType('table'))batch.push(q(o.sql));
  for(const n of expected.tables)for(const row of expected.rows[n]){
   const keys=Object.keys(row);
   if(Object.values(row).some(v=>v!==null&&!['string','number'].includes(typeof v)))fail('SEED_TYPE');
   batch.push(q('INSERT INTO '+ident(n)+' ('+keys.map(ident).join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')',...keys.map(k=>row[k])));
  }
  for(const k of ['index','trigger'])for(const o of byType(k))batch.push(q(o.sql));
  batch.push(guard('('+schemaSql.replace('SELECT type,name,tbl_name,sql','SELECT COUNT(*)').replace(' ORDER BY type,name','')+')=?',expected.objects.length));
  for(const n of expected.tables)batch.push(guard('(SELECT COUNT(*) FROM '+ident(n)+')=?',seedCounts[n]||0));
  if(batch.length>600||batch.some(x=>Buffer.byteLength(x.sql)>100000||x.params.length>100)||Buffer.byteLength(stable({batch}))>500000)fail('BATCH_LIMIT');
  localBatch(replay,batch);
  if(stable(contents(replay))!==stable(expected))fail('REPLAY_MISMATCH');
  // Replaying against an occupied DB must fail before any DDL.
  let rejected=false;try{localBatch(replay,batch)}catch{rejected=true}
  if(!rejected||stable(contents(replay))!==stable(expected))fail('REPLAY_FENCE');
  const rollback=new DatabaseSync(':memory:');
  try{rollback.exec('PRAGMA foreign_keys=ON');let failed=false;try{localBatch(rollback,[...batch.slice(0,Math.floor(batch.length/2)),q('SELECT json_extract(?,?)','FAIL','$.x')])}catch{failed=true}if(!failed||rollback.prepare(schemaSql).all().length!==0)fail('ROLLBACK_PROOF')}finally{rollback.close()}
  return {batch,expected,digest:crypto.createHash('sha256').update(stable(batch)).digest('hex')};
 }finally{db.close();replay.close()}
}
const {isReadOnlyAuthorized}=require('./app-native-production-initialization-auto.cjs');
function validate(env,mode,readOnlyAuthorization){
 if(!['inspect','apply','probe-apply'].includes(mode)||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REF!=='refs/heads/main'||(env.GITHUB_EVENT_NAME!=='workflow_dispatch'&&!(mode==='inspect'&&isReadOnlyAuthorized(env,readOnlyAuthorization)))||env.GITHUB_RUN_ATTEMPT!=='1'||!/^[a-f0-9]{40}$/.test(env.GITHUB_SHA||'')||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA)fail('EXACT_MAIN_ONLY');
 if(env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||!/^[a-f0-9]{32}$/.test(env.ZS_APP_PROD_ACCOUNT_ID||'')||env.ZS_APP_PROD_ACCOUNT_ID==='5817f07a73dbb56011012074ce1b11c5'||!/^\S{20,500}$/.test(env.ZS_APP_PROD_BOOTSTRAP_TOKEN||''))fail('TARGET_CONFIG');
 if(mode==='apply'&&env.ZS_APP_PROD_SCHEMA_APPROVAL!==approval)fail('APPROVAL');
 if(mode==='probe-apply'&&(env.ZS_APP_PROD_SCHEMA_APPROVAL!==probeApproval||env.GITHUB_RUN_NUMBER!==probeRunNumber||!/^\S{20,500}$/.test(env.ZS_APP_PROD_ANALYTICS_TOKEN||'')))fail('PROBE_SCOPE');
 return {account:env.ZS_APP_PROD_ACCOUNT_ID,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN};
}
async function run(env,mode,{fetcher=fetch,proveMain,quotaCheck=checkQuota,plan=buildPlan(),report=()=>{},now=Date.now,expectedDatabaseId,readOnlyAuthorization,publicationAuthorization}={}){
 // Initialization-only binding: never authorize apply/probe through this adapter.
 if(expectedDatabaseId!==undefined&&(mode!=='inspect'||!uuid.test(expectedDatabaseId||'')))fail('INSPECT_TARGET_SCOPE');
 if(readOnlyAuthorization!==undefined&&(mode!=='inspect'||!uuid.test(expectedDatabaseId||'')||!isReadOnlyAuthorized(env,readOnlyAuthorization)))fail('INSPECT_TARGET_SCOPE');
 let publishedWorker=null;
 if(publicationAuthorization!==undefined){
  if(mode!=='inspect'||!uuid.test(expectedDatabaseId||'')||readOnlyAuthorization!==undefined)fail('INSPECT_TARGET_SCOPE');
  publishedWorker=require('./app-native-production-initialization-execution.cjs').publicationSchemaTarget(env,publicationAuthorization,expectedDatabaseId);
  if(!publishedWorker)fail('INSPECT_TARGET_SCOPE');
 }
 const c=validate(env,mode,readOnlyAuthorization);if(typeof proveMain!=='function'||!await proveMain(env.GITHUB_SHA))fail('MAIN_CHANGED');
 report('PLAN',{digest:plan.digest,tables:plan.expected.tables.length,objects:plan.expected.objects.length,statements:plan.batch.length,budget});
 async function api(method,p,body,{write=false}={}){
  let res,b;try{res=await fetcher('https://api.cloudflare.com/client/v4/accounts/'+c.account+p,{method,redirect:'manual',headers:{authorization:'Bearer '+c.token,'content-type':'application/json'},...(body?{body:stable(body)}:{}),signal:AbortSignal.timeout(write?45000:15000)});b=await res.json()}catch{fail(write?'RESULT_UNKNOWN':'READ_UNAVAILABLE')}
  if(!res.ok||res.redirected||b?.success!==true)fail(write?'RESULT_UNKNOWN':'READ_UNAVAILABLE');
  return b;
 }
 async function list(p){const b=await api('GET',p+'?page=1&per_page=100'),r=b.result,i=b.result_info;if(!Array.isArray(r)||i?.page!==1||i?.count!==r.length||i?.total_count!==r.length||r.length!==1)fail('INVENTORY');return r[0]}
 const w=await list('/workers/workers'),d=await list('/d1/database');
 const closed=x=>x?.name===spec.worker&&/^[a-f0-9]{32}$/.test(x.id||'')&&x.subdomain?.enabled===false&&x.subdomain?.previews_enabled===false&&(publishedWorker===null?x.deployed_on===null:x.id===publishedWorker&&typeof x.deployed_on==='string'&&Number.isFinite(Date.parse(x.deployed_on))&&x.observability?.enabled===false&&x.logpush===false);
 if(!closed(w)||d?.name!==spec.database||!uuid.test(d.uuid||'')||expectedDatabaseId!==undefined&&d.uuid!==expectedDatabaseId)fail('TARGET');
 const observed=(await api('GET','/workers/workers/'+w.id)).result,dbPath='/d1/database/'+d.uuid;
 if(!closed(observed)||observed.id!==w.id||(await api('GET','/workers/subdomain')).result?.subdomain!==spec.subdomain)fail('TARGET');
 const meta=(await api('GET',dbPath)).result;
 if(meta?.name!==spec.database||meta.uuid!==d.uuid||!Number.isSafeInteger(meta.num_tables)||meta.num_tables<0)fail('TARGET');
 report('TARGET',{closedWorker:true,brandReady:true,numTables:meta.num_tables});
 const used={reads:0,writes:0};
 const probeMode=mode==='probe-apply',applyMode=mode==='apply'||probeMode;
 const getQuota=()=>quotaCheck({account:c.account,token:env.ZS_APP_PROD_ANALYTICS_TOKEN||c.token,fetcher,now:now()});
 const quotaStop=e=>{report('QUOTA_STOP',{code:ordinaryQuotaFailureCode(e)});fail('QUOTA_UNAVAILABLE')};
 let quota;
 try{quota=await getQuota();if(probeMode)report('PROBE_SKIPPED_DATA_AVAILABLE')}catch(e){
  // The approval authorizes exactly one fixed, table-free SELECT on an empty,
  // closed production target, only after a genuine NO_DATA from Analytics.
  // It never authorizes treating missing data as zero or any mutation.
  if(!probeMode||ordinaryQuotaFailureCode(e)!=='ZS_APP_STAGE_QUOTA_PREFLIGHT_NO_DATA')quotaStop(e);
  if(meta.num_tables!==0)fail('EXISTING_SCHEMA_INSPECT_ONLY');
  const probeDay=new Date(now()).toISOString().slice(0,10);
  if(!await proveMain(env.GITHUB_SHA)||probeDay!==new Date(now()).toISOString().slice(0,10))fail('STALE_PREFLIGHT');
  report('PROBE_INTENT',{runNumber:probeRunNumber,day:probeDay});
  let response;
  try{response=await api('POST',dbPath+'/query',{batch:[q('SELECT 1 AS quota_probe')]})}catch{fail('PROBE_RESULT_UNKNOWN')}
  const result=response.result;
  if(!Array.isArray(result)||result.length!==1||result[0]?.success!==true||stable(result[0].results)!=='[{"quota_probe":1}]')fail('PROBE_RESULT_UNKNOWN');
  const reads=result[0].meta?.rows_read,writes=result[0].meta?.rows_written;
  if(!Number.isSafeInteger(reads)||reads<0||reads>1||writes!==0)fail('PROBE_METRICS_UNKNOWN');
  used.reads=reads;report('PROBE_OK',{rowsRead:reads,rowsWritten:writes});
  if(probeDay!==new Date(now()).toISOString().slice(0,10))fail('STALE_PREFLIGHT');
  // One recheck only: eventual consistency may require a later normal apply.
  // A failed/unknown probe is never sent again, even in another dispatch.
  try{quota=await getQuota()}catch(e2){quotaStop(e2)}
 }
 if(!quota?.withinReserve||![quota.rowsRead,quota.rowsWritten].every(x=>Number.isSafeInteger(x)&&x>=0)||quota.rowsRead+budget.reads>=3500000||quota.rowsWritten+budget.writes>=70000||quota.day!==new Date(now()).toISOString().slice(0,10))fail('QUOTA_RESERVE');
 report('QUOTA',{day:quota.day,observedAt:quota.observedAt,rowsRead:quota.rowsRead,rowsWritten:quota.rowsWritten,budget});
 async function query(batch,write=false){
  const b=await api('POST',dbPath+'/query',{batch},{write}),r=b.result;
  if(!Array.isArray(r)||r.length!==batch.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail(write?'RESULT_UNKNOWN':'READ_UNAVAILABLE');
  const metrics={reads:0,writes:0};for(const x of r){if(![x.meta?.rows_read,x.meta?.rows_written].every(v=>Number.isSafeInteger(v)&&v>=0))fail(write?'RESULT_UNKNOWN':'METRICS_UNKNOWN');metrics.reads+=x.meta.rows_read;metrics.writes+=x.meta.rows_written}
  if(!write&&metrics.writes!==0)fail('UNEXPECTED_WRITE');
  used.reads+=metrics.reads;used.writes+=metrics.writes;
  report(write?'WRITE_METRICS':'READ_METRICS',{...metrics,cumulative:{...used}});
  if(used.reads>=budget.reads||used.writes>=budget.writes)fail('RESERVATION_REACHED_INSPECT_ONLY');
  return r.map(x=>x.results)
 }
 const before=(await query([q(schemaSql)]))[0];
 if(applyMode){
  if(meta.num_tables!==0||before.length!==0)fail('EXISTING_SCHEMA_INSPECT_ONLY');
  if(!await proveMain(env.GITHUB_SHA)||quota.day!==new Date(now()).toISOString().slice(0,10)||now()-Date.parse(quota.observedAt)>300000)fail('STALE_PREFLIGHT');
  report('DDL_INTENT',{digest:plan.digest});
  await query(plan.batch,true);report('DDL_RESPONSE_OK');
 }
 // Bound initialization reuses the first schema read, not a second identical query.
 const actual=expectedDatabaseId===undefined?(await query([q(schemaSql)]))[0]:before;
 if(actual.length===0&&mode==='inspect'){if(meta.num_tables!==0)fail('SCHEMA_METADATA_MISMATCH');report('EMPTY');return {state:'empty'}}
 const canonical=rows=>rows.map(o=>({type:o.type,name:o.name,tbl_name:o.tbl_name,sql:o.sql}));
 if(stable(canonical(actual))!==stable(canonical(plan.expected.objects)))fail('SCHEMA_MISMATCH_INSPECT_ONLY');
 const checks=await query(plan.expected.tables.map(n=>q('SELECT COUNT(*) AS n FROM '+ident(n))));
 if(checks.some((r,i)=>r.length!==1||r[0].n!==(seedCounts[plan.expected.tables[i]]||0)))fail('ROW_COUNT_MISMATCH');
 const seedTables=Object.keys(seedCounts).sort(),seeds=await query(seedTables.map(n=>q('SELECT * FROM '+ident(n)+' ORDER BY rowid')));
 const canonicalRows=rows=>rows.map(r=>Object.fromEntries(Object.keys(r).sort().map(k=>[k,r[k]])));
 if(seeds.some((r,i)=>stable(canonicalRows(r))!==stable(canonicalRows(plan.expected.rows[seedTables[i]]))))fail('SEED_MISMATCH');
 report('VERIFIED',{tables:plan.expected.tables.length,objects:actual.length,businessRows:0,seedRows:Object.values(seedCounts).reduce((a,b)=>a+b,0),digest:plan.digest});
 return expectedDatabaseId===undefined?{state:'verified'}:{state:'verified',databaseId:d.uuid};
}
if(require.main===module){
 const {execFileSync}=require('node:child_process'),proveMain=sha=>{try{return execFileSync('git',['ls-remote','origin','refs/heads/main'],{encoding:'utf8',timeout:10000,stdio:['ignore','pipe','ignore']}).trim()===sha+'\trefs/heads/main'}catch{return false}};
 const report=(e,v)=>console.log('PRODUCTION_SCHEMA_'+e+(v?' '+stable(v):''));
 if(process.argv[2]==='offline'){try{const p=buildPlan();report('OFFLINE_PASS',{digest:p.digest,tables:p.expected.tables.length,objects:p.expected.objects.length,statements:p.batch.length,bytes:Buffer.byteLength(stable({batch:p.batch})),budget})}catch(e){console.error('PRODUCTION_SCHEMA_OFFLINE_FAILURE',e.message);process.exitCode=1}}
 else run(process.env,process.argv[2],{proveMain,report}).catch(e=>{console.error(/^PRODUCTION_SCHEMA_NO_GO_[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_SCHEMA_NO_GO_UNKNOWN');process.exitCode=1});
}
module.exports={buildPlan,validate,run,approval,probeApproval,probeRunNumber,seedCounts,budget,schemaSql,localBatch,guard};
