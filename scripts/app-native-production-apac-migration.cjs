'use strict';
// GEN70: fixed two-database, one-shot REST batch. No deployment or route writes.
// Reuse production schema guards and transaction replay; no file import or arbitrary SQL.
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {DatabaseSync}=require('node:sqlite');
const {localBatch,guard}=require('./app-native-production-schema.cjs');
const {spec}=require('./app-native-production-target.cjs');
const {initialFriendshipSchemaPlan,verifyInitialFriendshipSchema}=require('./app-native-production-last-access-schema.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {createClient,targetHash,versionHash}=require('./app-native-production-version-reset.cjs');
const {deploymentCommitment}=require('./app-native-production-initialization-package.cjs');
const {createMainProof}=require('./app-native-production-initialization-inspect.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {verifyQuota}=require('./app-native-production-measured-quota.cjs');
const {rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner='hitoriojisan52',ownerId=357278270,repoId=1459765623;
const workflow='.github/workflows/app-native-production-normal-closed.yml',workflowId=442113753,approvalRecord=7532365522;
const sourceId='f53689ca-9164-4255-9164-6be17cd031e2',targetId='8c1b5f39-966a-441b-87ba-e57d07ab44a7',targetName=spec.database+'-apac';
const activeHash='119976c652d255c520176388d26adb56d059786d8e1c162e421ed31b5be9882c',deploymentHash='586ce0396b1ca5b21e9beb3ced531acdf94d3bc1fd32b8bc167866f0063942f2';
class ApacFailure extends Error{}
const fail=code=>{throw new ApacFailure('PROD_APAC_'+code)},need=(v,c)=>{if(!v)fail(c)};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),empty=v=>Array.isArray(v)&&v.length===0;
const pos=v=>Number.isSafeInteger(v)&&v>0,nonnegative=v=>Number.isSafeInteger(v)&&v>=0;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
const otherModes=['ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'];
function permitFor(revision,runNumber,validUntil){return {kind:'zs-prod-apac-rest-batch-permit-v1',approvalRecord,reconcileRun:48105895126,reconcileRecord:7524507992,revision,workflowId,runNumber,sourceId,targetId,activeHash,deploymentHash,validUntil}}
async function authorize({env,event,get,proveMain,clock=Date.now}){
 const rev=env.GITHUB_SHA,n=Number(env.GITHUB_RUN_NUMBER),run=Number(env.GITHUB_RUN_ID),id=Number(event?.inputs?.permit_record);
 need(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REPOSITORY_ID===String(repoId)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='migrate_apac'&&env.GITHUB_ACTOR_ID===String(ownerId)&&env.GITHUB_ACTOR===owner&&env.GITHUB_WORKFLOW_REF===repo+'/'+workflow+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===rev&&/^[a-f0-9]{40}$/.test(rev||'')&&env.ZS_APP_PROD_EXPECTED_SHA===rev&&event?.repository?.id===repoId&&event.sender?.id===ownerId&&event.sender.login===owner&&event.inputs?.expected_sha===rev&&event.inputs?.apac_data_migration==='true'&&otherModes.every(k=>event.inputs[k]==='false')&&['main','refs/heads/main'].includes(event.ref)&&[n,run,id].every(pos)&&n>27&&id!==approvalRecord&&id!==7524507992&&['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true'),'AUTH');
 const ownerComment=(c,i)=>c?.id===i&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user?.login===owner&&c.user?.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=4096;
 let original,deadline,checks=0;
 const check=async()=>{
  need(++checks<=3&&await proveMain(rev)===true,'MAIN');
  const a=await get('/issues/comments/'+approvalRecord),p=await get('/issues/comments/'+id),r=await get('/actions/runs/'+run),f=await get('/actions/runs/48105895126'),proof=await get('/issues/comments/7524507992');
  need(f?.id===48105895126&&f.workflow_id===workflowId&&f.run_number===27&&f.run_attempt===1&&f.head_sha==='15fa0fd83067799ddab75884d38afd08b29eacbc'&&f.status==='completed'&&f.conclusion==='success'&&ownerComment(proof,7524507992)&&proof.body.includes('run48105895126 #27 attempt1')&&proof.body.includes('state=empty sourceRows=60')&&proof.body.includes('retryAllowed=false'),'RECONCILE_RUN');
  need(ownerComment(a,approvalRecord)&&a.body.includes('既存の本番DB構築処理を再利用したREST API一括登録方式への変更および実データ移行を承認します。')&&ownerComment(p,id)&&(original===undefined||original===p.body),'APPROVAL');
  need(r?.id===run&&r.workflow_id===workflowId&&r.run_number===n&&r.run_attempt===1&&r.head_sha===rev&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)&&r.status==='in_progress'&&r.conclusion===null&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repoId&&r.head_repository?.id===repoId,'RUN');
  let v;try{v=JSON.parse(p.body)}catch{fail('PERMIT')}
  need(exact(v,permitFor(rev,n,v?.validUntil)),'PERMIT');
  const now=clock(),approved=Date.parse(a.created_at),created=Date.parse(p.created_at),started=Date.parse(r.created_at),until=Date.parse(v.validUntil);
  need([now,approved,created,started,until].every(Number.isFinite)&&new Date(until).toISOString()===v.validUntil&&Date.parse(f.updated_at)<=Date.parse(proof.created_at)&&Date.parse(proof.created_at)<=approved&&approved<=created&&created<=started&&started<=now&&now<until&&until-created<=3600000&&await proveMain(rev)===true,'WINDOW');
  original=p.body;deadline=until;return true;
 };
 await check();return {check,local:()=>need(clock()<deadline,'WINDOW')};
}
const ident=n=>'"'+n.replaceAll('"','""')+'"';
const catalogSql='SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY rowid LIMIT 512';
const visible=rows=>rows.filter(r=>!r.name.startsWith('sqlite_')&&r.name!=='_cf_KV'&&r.sql!==null).sort((a,b)=>a.type.localeCompare(b.type)||a.name.localeCompare(b.name));
function plan(){
 const objects=initialFriendshipSchemaPlan().objects;
 const db=new DatabaseSync(':memory:',{enableForeignKeyConstraints:false});
 try{
  for(const o of objects.filter(o=>o.type==='table')){need(!/\b(?:AUTOINCREMENT|VIRTUAL TABLE)\b/i.test(o.sql),'SCHEMA_UNSUPPORTED');db.exec(o.sql)}
  for(const o of objects.filter(o=>o.type==='index'))db.exec(o.sql);
  return objects.filter(o=>o.type==='table').map(o=>{
   const cols=db.prepare('PRAGMA table_xinfo('+ident(o.name)+')').all();
   need(cols.length>0&&!cols.some(x=>x.hidden!==0||['rowid','_rowid_','oid'].includes(x.name.toLowerCase())),'COLUMN');
   const order=/\bWITHOUT ROWID\b/i.test(o.sql)?cols.filter(x=>x.pk>0).sort((a,b)=>a.pk-b.pk).map(x=>ident(x.name)).join(','):'rowid';
   need(order.length>0,'ORDER');
   const indexes=db.prepare('PRAGMA index_list('+ident(o.name)+')').all();
   const pk=cols.filter(x=>x.pk>0),without=/\bWITHOUT ROWID\b/i.test(o.sql);
   const alias=pk.length===1&&pk[0].type.toUpperCase()==='INTEGER'&&!indexes.some(x=>x.origin==='pk');
   const columns=(!without&&!alias?['rowid']:[]).concat(cols.map(x=>x.name));
   const values=columns.map(name=>{const k=ident(name);return "json_array(typeof("+k+"),CASE typeof("+k+") WHEN 'null' THEN NULL WHEN 'real' THEN printf('%!.26g',"+k+") ELSE hex(CAST("+k+" AS BLOB)) END)"});
   return {name:o.name,columns,sql:'SELECT json_array('+values.join(',')+') AS v FROM '+ident(o.name)+' ORDER BY '+order+' LIMIT 2001',indexes:indexes.length};
  });
 }finally{db.close()}
}
function normalize(rows){need(Array.isArray(rows)&&rows.length<=2000,'ROW_LIMIT');return rows.map(r=>{need(Object.keys(r).length===1&&typeof r.v==='string','ROW_SHAPE');const a=JSON.parse(r.v);need(Array.isArray(a)&&a.every(v=>Array.isArray(v)&&v.length===2&&['null','integer','real','text','blob'].includes(v[0])&&(v[0]==='null'?v[1]===null:typeof v[1]==='string')),'ROW_TYPE');return a})}
function compare(a,b){need(eq(a,b),'DATA_MISMATCH');return true}
function usage(p,rows){
 need(p.length===rows.length,'ROW_SHAPE');
 const count=rows.reduce((n,r)=>n+r.length,0),indexed=rows.reduce((n,r,i)=>n+r.length*(1+p[i].indexes),0);
 need(count<=4000,'ROW_LIMIT');
 // Conservative planning allowance, not a claim of exact provider billing.
 return {count,writeEstimate:4*indexed+2000,readEstimate:50000};
}
function quotaRoom(q,now,estimate={writeEstimate:0,readEstimate:0}){
 verifyQuota(q,now);need(q.rowsRead+50000+estimate.readEstimate<3500000&&q.rowsWritten+2000+estimate.writeEstimate<70000,'QUOTA');
}
function checkCatalog(body){
 try{verifyInitialFriendshipSchema(body);return true}catch{fail('CATALOG_MISMATCH')}
}
// Never emit SQL text, file paths, SQLite error messages or upstream bodies.
function localStage(code,fn){try{return fn()}catch(e){if(e instanceof ApacFailure)throw e;fail(code)}}
// The reused guards are fail-closed, but their fixed errors must not be
// erased by the migration's generic catch. Map only known literal codes;
// never echo a provider response, thrown text, URL, SQL, or credentials.
const remoteReasons=new Map([
 ['PRODUCTION_VERSION_RESET_NO_GO_REST_LIMIT_UNKNOWN','REST_LIMIT_UNKNOWN'],
 ['PRODUCTION_VERSION_RESET_NO_GO_REST_LIMIT','REST_LIMIT'],
 ['PRODUCTION_VERSION_RESET_NO_GO_REST_READ_FAILED','REST_READ_FAILED'],
 ['PRODUCTION_VERSION_RESET_NO_GO_REST_SCOPE','REST_SCOPE'],
 ['PRODUCTION_VERSION_RESET_NO_GO_REST_READ_SCOPE','REST_READ_SCOPE'],
 ['PRODUCTION_VERSION_RESET_NO_GO_REST_REPEAT','REST_REPEAT'],
 ['PRODUCTION_VERSION_RESET_NO_GO_TARGET','TARGET'],
 ['PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_REST_RATE','RATE_SAMPLE'],
 ['PRODUCTION_REGISTRATION_EVIDENCE_NO_GO_REST_RATE_STALE','RATE_STALE'],
 ['PRODUCTION_UPLOAD_DIAGNOSTIC_NO_GO_INVENTORY','INVENTORY'],
 ['PRODUCTION_INIT_PACKAGE_NO_GO_QUOTA','QUOTA'],
 ...['CONFIG','UNAVAILABLE','ACCESS_DENIED','RATE_LIMIT','HTTP_ERROR','INVALID_RESPONSE','GRAPHQL_ERROR','NO_DATA','UNKNOWN','RESERVE'].map(x=>['ZS_APP_STAGE_QUOTA_PREFLIGHT_'+x,'D1_QUOTA_'+x])
]);
const remoteStages=new Set(['SOURCE_BOOKMARK','TARGET_EMPTY','TARGET_BOOKMARK','CLOSURE','DATABASES','QUOTA','AUTH','RATE']);
async function remoteStage(stage,fn,report=()=>{}){
 need(remoteStages.has(stage),'DIAGNOSTIC_SCOPE');
 try{return await fn()}catch(e){
  // Preserve the existing fixed migration failure, and record which check
  // failed. Unknown exceptions are reduced to a fixed stage-specific code.
  const reason=remoteReasons.get(e?.message)||'UNKNOWN';
  report('PREIMPORT_CHECK_FAILED',{stage,reason:e instanceof ApacFailure?'APAC_CHECK':reason});
  if(e instanceof ApacFailure)throw e;
  fail('PREIMPORT_'+stage+'_'+reason);
 }
}
// Every SQL identifier is from the approved schema. Hex literals are restricted
// to canonical hex from SQLite; decimal integers never pass through JS Number.
function valueSql(v,params){
 need(Array.isArray(v)&&v.length===2,'ROW_TYPE');
 const [kind,raw]=v;
 if(kind==='null'){need(raw===null,'ROW_TYPE');return 'NULL'}
 need(typeof raw==='string','ROW_TYPE');
 if(kind==='real'){
  need(/^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)&&Number.isFinite(Number(raw)),'REAL');
  params.push(raw);return 'CAST(? AS REAL)';
 }
 need(/^(?:[0-9A-F]{2})*$/.test(raw)&&raw.length<=200000,'HEX');
 if(kind==='integer'){
  const n=Buffer.from(raw,'hex').toString('utf8');
  need(/^(?:0|-?[1-9]\d{0,18})$/.test(n)&&BigInt(n)>=-9223372036854775808n&&BigInt(n)<=9223372036854775807n,'INTEGER');
  params.push(n);return 'CAST(? AS INTEGER)';
 }
 need(kind==='text'||kind==='blob','ROW_TYPE');
 const hex="X'"+raw+"'";
 return kind==='text'?'CAST('+hex+' AS TEXT)':hex;
}
const stmt=(sql,...params)=>({sql,params});
const businessCatalog="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
const emptyCondition="NOT EXISTS(SELECT 1 FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV')";
function buildCopyBatch(source){
 const p=plan(),objects=initialFriendshipSchemaPlan().objects,estimate=usage(p,source);
 need(objects.every(o=>['table','index','trigger'].includes(o.type)),'OBJECT_SCOPE');
 const batch=[guard(emptyCondition),stmt('PRAGMA defer_foreign_keys = ON')];
 for(const o of objects.filter(o=>o.type==='table'))batch.push(stmt(o.sql));
 // FK parent keys may rely on explicit UNIQUE indexes; create those first.
 const unique=o=>/^\s*CREATE\s+UNIQUE\s+INDEX\b/i.test(o.sql);
 for(const o of objects.filter(o=>o.type==='index'&&unique(o)))batch.push(stmt(o.sql));
 for(const [i,t] of p.entries())for(const row of source[i]){
  need(Array.isArray(row)&&row.length===t.columns.length,'ROW_SHAPE');
  const params=[],values=row.map(v=>valueSql(v,params));
  batch.push(stmt('INSERT INTO '+ident(t.name)+' ('+t.columns.map(ident).join(',')+') VALUES ('+values.join(',')+')',...params));
 }
 for(const o of objects.filter(o=>o.type==='index'&&!unique(o)))batch.push(stmt(o.sql));
 for(const o of objects.filter(o=>o.type==='trigger'))batch.push(stmt(o.sql));
 // Guard exact schema and typed ordered row contents inside the same batch.
 // The normal post-read independently verifies FK and all rows.
 batch.push(guard('(SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM ('+businessCatalog+'))=?',JSON.stringify(objects.map(o=>[o.type,o.name,o.tbl_name,o.sql]))));
 for(const [i,t] of p.entries())batch.push(guard('(SELECT json_group_array(json(v)) FROM ('+t.sql+'))=?',JSON.stringify(source[i])));
 const body=JSON.stringify({batch});
 need(batch.length<=600&&batch.every(x=>Buffer.byteLength(x.sql)<=100000&&x.params.length<=100)&&Buffer.byteLength(body)<=500000,'BATCH_LIMIT');
 return {batch,body,estimate};
}
function verifyLocalBatch(source,prepared){
 const p=plan(),db=new DatabaseSync(':memory:');
 try{
  localStage('LOCAL_BATCH',()=>localBatch(db,prepared.batch));
  const cat=db.prepare(catalogSql).all();
  checkCatalog({success:true,result:[{success:true,results:cat,meta:{rows_read:cat.length,rows_written:0}}]});
  need(empty(db.prepare('PRAGMA foreign_key_check').all())&&db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','LOCAL_INTEGRITY');
  compare(p.map(t=>normalize(db.prepare(t.sql).all())),source);
  need(db.prepare('SELECT total_changes() AS n').get().n===prepared.estimate.count,'LOCAL_EXTRA_WRITES');
 }finally{db.close()}
}
function writeMetrics(b,batch){
 need(b?.success===true&&(b.errors==null||empty(b.errors))&&Array.isArray(b.result)&&b.result.length===batch.length,'BATCH_RESPONSE');
 let reads=0,writes=0;
 for(const [i,x] of b.result.entries()){
  need(x?.success===true&&Array.isArray(x.results)&&nonnegative(x.meta?.rows_read)&&nonnegative(x.meta?.rows_written),'BATCH_METRICS');
  if(batch[i].sql.startsWith('SELECT CASE WHEN ('))need(eq(x.results,[{authorized:1}])&&x.meta.rows_written===0,'BATCH_GUARD');
  reads+=x.meta.rows_read;writes+=x.meta.rows_written;
  need(nonnegative(reads)&&nonnegative(writes),'BATCH_METRICS');
 }
 return {reads,writes};
}
function oneShot(fn){
 let started=false;
 return async()=>{need(!started,'WRITE_REPEAT');started=true;try{return await fn()}catch{fail('BATCH_RESULT_UNKNOWN_NO_RETRY')}};
}
function verifyDatabases(b){const a=complete(b,2);need(a.some(x=>x.name===spec.database&&x.uuid===sourceId)&&a.some(x=>x.name===targetName&&x.uuid===targetId),'DATABASES');return true}
function verifyDeployment(d,version){const a=d?.result?.deployments;need(Array.isArray(a)&&a.length===6&&uuid(a[0]?.id)&&deploymentCommitment(a[0].id)===deploymentHash&&Array.isArray(a[0].versions)&&a[0].versions.length===1&&a[0].versions[0].percentage===100&&a[0].versions[0].version_id===version,'DEPLOYMENT');return true}
async function execute({env,auth,fetcher=fetch,clock=Date.now,report=()=>{}}){
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN;
 need(/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&[token,zoneToken,analytics].every(x=>/^\S{20,500}$/.test(x||'')),'CONFIG');
 const start=clock(),day=new Date(start).toISOString().slice(0,10),root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker;
 const tick=()=>{auth.local();const t=clock();need(t>=start&&t-start<540000&&new Date(t).toISOString().slice(0,10)===day,'WINDOW');return t};
 let calls=0,rowsRead=0,writeBody=null,armed=false,sent=false;
 const p=plan(),isRead=sql=>sql===catalogSql||sql==='PRAGMA foreign_key_check'||p.some(t=>t.sql===sql);
 const transport=async(url,o)=>{
  tick();need(++calls<=96,'CALL_LIMIT');
  if(o?.method==='POST'&&[sourceId,targetId].some(id=>url===prefix+'d1/database/'+id+'/query')){
   if(armed&&url===prefix+'d1/database/'+targetId+'/query'&&o.body===writeBody){need(!sent,'WRITE_REPEAT');sent=true}
   else{
    const body=JSON.parse(o.body);
    need(Array.isArray(body?.batch)&&body.batch.length>0&&body.batch.length<=16&&body.batch.every(x=>isRead(x.sql)&&empty(x.params)),'SQL_SCOPE');
   }
  }else need(o?.method==='GET'||o?.method==='POST'&&url===root+'graphql','TRANSPORT_SCOPE');
  const r=await fetcher(url,o);need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'HTTP');return r;
 };
 const get=createClient({account,token,zoneToken,closureReadOnly:true,fetcher:transport,clock});
 const read=async p=>(await get({path:p})).result;
 const closed=async()=>{
  const w=complete(await get({path:wl}),1)[0];need(w?.name===spec.worker&&/^[a-f0-9]{32}$/.test(w.id)&&targetCommitment({accountId:account,workerId:w.id,databaseId:sourceId})===targetHash,'TARGET');
  need(w.subdomain?.enabled===false&&w.subdomain?.previews_enabled===false&&w.observability?.enabled===false&&w.logpush===false,'CLOSURE');
  const sub=await read(sp+'/subdomain');need(sub?.enabled===false&&sub?.previews_enabled===false,'CLOSURE');
  need(empty(await read('workers/domains?service='+encodeURIComponent(spec.worker)))&&empty((await read(sp+'/schedules'))?.schedules),'ROUTES');
  const scripts=await read('workers/scripts');need(Array.isArray(scripts)&&scripts.length===1&&scripts[0].id===spec.worker&&(scripts[0].routes==null||empty(scripts[0].routes)),'SCRIPTS');
  complete(await get({path:'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal',zone:true}),0);
  complete(await get({path:'pages/projects?page=1&per_page=10'}),0);
  const v=complete(await get({path:'workers/workers/'+w.id+'/versions?page=1&per_page=100'}),7).find(x=>x.number===8);
  need(uuid(v?.id)&&versionHash(v.id)===activeHash,'VERSION');
  verifyDeployment(await get({path:sp+'/deployments?page=1&per_page=100'}),v.id);
  const active=await read(sp+'/versions/'+v.id);
  const binds=active?.resources?.bindings;need(active?.id===v.id&&active.number===8&&Array.isArray(binds)&&binds.filter(x=>x.type==='d1').length===1&&binds.some(x=>x.name==='APP_NATIVE_BFF_DB'&&x.type==='d1'&&x.id===sourceId),'BINDING');
  return v.id;
 };
 const freshRate=async()=>{const r=await transport(prefix+wl,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)});const sample=rateSample(r.headers,tick());const body=await r.json(),w=complete(body,1)[0];need(w?.name===spec.worker&&targetCommitment({accountId:account,workerId:w.id,databaseId:sourceId})===targetHash&&w.subdomain?.enabled===false&&w.subdomain?.previews_enabled===false,'TARGET_OR_CLOSURE');return sample};
 const query=async(id,sqls)=>{
  need([sourceId,targetId].includes(id)&&Array.isArray(sqls)&&sqls.length>0&&sqls.length<=16&&sqls.every(isRead),'SQL_SCOPE');
  const sample=await freshRate();requireFresh(sample,tick());
  const r=await transport(prefix+'d1/database/'+id+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({batch:sqls.map(sql=>({sql,params:[]}))}),signal:AbortSignal.timeout(30000)});
  const raw=await r.text();need(Buffer.byteLength(raw)<=12*1024*1024,'RESPONSE_SIZE');const b=JSON.parse(raw);
  need(b?.success===true&&(b.errors==null||empty(b.errors))&&Array.isArray(b.result)&&b.result.length===sqls.length,'SQL');
  for(const x of b.result){need(x.success===true&&Array.isArray(x.results)&&nonnegative(x.meta?.rows_read)&&x.meta?.rows_written===0,'SQL_METRICS');rowsRead+=x.meta.rows_read;need(rowsRead<=50000,'READ_BUDGET')}
  await freshRate();return b;
 };
 const bookmark=async id=>{
  need([sourceId,targetId].includes(id),'DB_SCOPE');const sample=await freshRate();requireFresh(sample,tick());
  const r=await transport(prefix+'d1/database/'+id+'/time_travel/bookmark',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(15000)}),b=await r.json();
  need(b?.success===true&&(b.errors==null||empty(b.errors))&&typeof b.result?.bookmark==='string'&&/^[a-f0-9-]{20,128}$/.test(b.result.bookmark),'BOOKMARK');
  await freshRate();return b.result.bookmark;
 };
 const q=()=>checkQuota({account,token:analytics,fetcher:transport,now:tick()});
 const snapshot=async id=>{
  // 63 fixed statements fit the same four 16-statement read batches,
  // including schema/FK checks, keeping the existing 96-call ceiling.
  const sqls=[catalogSql,...p.map(t=>t.sql),'PRAGMA foreign_key_check'],out=[];
  for(let i=0;i<sqls.length;i+=16)out.push(...(await query(id,sqls.slice(i,i+16))).result);
  checkCatalog({success:true,result:[out[0]]});
  need(empty(out.at(-1).results),'INTEGRITY');
  const rows=out.slice(1,-1).map(x=>normalize(x.results));usage(p,rows);return rows;
 };
 const emptyTarget=async()=>{const c=(await query(targetId,[catalogSql])).result[0].results;need(c.length<512&&visible(c).length===0,'TARGET_NOT_EMPTY')};
 const closureVersion=await closed();verifyDatabases(await get({path:'d1/database?page=1&per_page=100'}));
 const q0=await q();quotaRoom(q0,tick(),{readEstimate:100000,writeEstimate:2000});
 const before=await bookmark(sourceId),beforeTarget=await bookmark(targetId);
 await emptyTarget();
 const source=await snapshot(sourceId),prepared=buildCopyBatch(source),estimate=prepared.estimate;
 quotaRoom(q0,tick(),estimate);
 verifyLocalBatch(source,prepared);
 report('LOCAL_BATCH_VERIFIED',{tables:p.length,objects:166,rows:estimate.count,statements:prepared.batch.length,bytes:Buffer.byteLength(prepared.body)});
 await remoteStage('SOURCE_BOOKMARK',async()=>need(await bookmark(sourceId)===before,'SOURCE_CHANGED'),report);
 await remoteStage('TARGET_EMPTY',emptyTarget,report);
 await remoteStage('TARGET_BOOKMARK',async()=>need(await bookmark(targetId)===beforeTarget,'TARGET_CHANGED'),report);
 await remoteStage('CLOSURE',async()=>need(await closed()===closureVersion,'CLOSURE_CHANGED'),report);
 await remoteStage('DATABASES',async()=>verifyDatabases(await get({path:'d1/database?page=1&per_page=100'})),report);
 await remoteStage('QUOTA',async()=>quotaRoom(await q(),tick(),estimate),report);
 await remoteStage('AUTH',()=>auth.check(),report);
 const sample=await remoteStage('RATE',freshRate,report);requireFresh(sample,tick());
 writeBody=prepared.body;
 const write=oneShot(async()=>{
  const r=await transport(prefix+'d1/database/'+targetId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:writeBody,signal:AbortSignal.timeout(30000)});
  const raw=await r.text();need(Buffer.byteLength(raw)<=12*1024*1024,'RESPONSE_SIZE');
  const metrics=writeMetrics(JSON.parse(raw),prepared.batch);
  rowsRead+=metrics.reads;need(rowsRead<=50000&&metrics.writes<=estimate.writeEstimate,'WRITE_BUDGET');
  return metrics;
 });
 armed=true;report('BATCH_INTENT',{});let metrics;
 try{metrics=await write()}finally{armed=false;writeBody=null}
 report('BATCH_RESPONSE_OK',{rowsRead:metrics.reads,rowsWritten:metrics.writes});
 const afterTarget=await bookmark(targetId);
 compare(await snapshot(targetId),source);
 need(await bookmark(targetId)===afterTarget,'TARGET_CHANGED');
 need(await bookmark(sourceId)===before,'SOURCE_CHANGED');
 need(await closed()===closureVersion,'CLOSURE_CHANGED');
 verifyDatabases(await get({path:'d1/database?page=1&per_page=100'}));
 await remoteStage('QUOTA',async()=>quotaRoom(await q(),tick()),report);
 await auth.check();
 report('RESULT',{state:'copied-and-verified',tables:p.length,objects:166,rows:estimate.count,rowsRead,rowsWritten:metrics.writes,oldUnchanged:true,sourceBookmarkUnchanged:true,targetBookmarkStable:true,rowsMatch:true,versionUnchanged:true,closureVerified:true,foreignKeysVerified:true,connectionChanged:false,publicationAllowed:false,retryAllowed:false,apiCalls:calls});
}

async function main(){
 const env=process.env;
 need(/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')&&env.GITHUB_EVENT_PATH&&fs.statSync(env.GITHUB_EVENT_PATH).size<=1048576,'EVENT');
 const get=async p=>{need(/^\/(?:issues\/comments|actions\/runs)\/[1-9]\d{0,19}$/.test(p),'GITHUB_SCOPE');const r=await fetch('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});need(r.ok&&!r.redirected&&r.headers.get('retry-after')==null&&r.headers.get('x-ratelimit-remaining')!=='0','GITHUB');return r.json()};
 const auth=await authorize({env,event:JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),get,proveMain:createMainProof(execFileSync)});
 await execute({env,auth,report:(name,data)=>console.log('PROD_APAC_'+name+' '+JSON.stringify(data))});
}
module.exports={plan,normalize,compare,usage,quotaRoom,verifyDatabases,verifyDeployment,permitFor,authorize,remoteStage,buildCopyBatch,verifyLocalBatch,valueSql,writeMetrics,oneShot};
if(require.main===module)main().catch(e=>{console.error(e instanceof ApacFailure?e.message:'PROD_APAC_STOP_NO_RETRY');process.exitCode=1});
