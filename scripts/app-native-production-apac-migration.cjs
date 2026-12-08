'use strict';
// GEN69: fixed two-database, one-shot migration. No deployment or route writes.
// Standard Wrangler export/import; no arbitrary command or SQL inputs.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {DatabaseSync}=require('node:sqlite');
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
const workflow='.github/workflows/app-native-production-normal-closed.yml',workflowId=442113753,approvalRecord=7522309905;
const sourceId='f53689ca-9164-4255-9164-6be17cd031e2',targetId='8c1b5f39-966a-441b-87ba-e57d07ab44a7',targetName=spec.database+'-apac';
const activeHash='119976c652d255c520176388d26adb56d059786d8e1c162e421ed31b5be9882c',deploymentHash='586ce0396b1ca5b21e9beb3ced531acdf94d3bc1fd32b8bc167866f0063942f2';
class ApacFailure extends Error{}
const fail=code=>{throw new ApacFailure('PROD_APAC_'+code)},need=(v,c)=>{if(!v)fail(c)};
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b),empty=v=>Array.isArray(v)&&v.length===0;
const pos=v=>Number.isSafeInteger(v)&&v>0,nonnegative=v=>Number.isSafeInteger(v)&&v>=0;
const uuid=v=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(v);
const exact=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&Object.entries(b).every(([k,v])=>a[k]===v);
const otherModes=['ordinary_closed_update','initial_release_version_upload','initial_release_existing_version_deploy','initial_release_line_menu_prepare','initial_release_line_menu_inspect'];
function permitFor(revision,runNumber,validUntil){return {kind:'zs-prod-apac-copy-recovery-permit-v1',approvalRecord,reconcileRun:48095658353,reconcileRecord:7522246144,revision,workflowId,runNumber,sourceId,targetId,activeHash,deploymentHash,validUntil}}
async function authorize({env,event,get,proveMain,clock=Date.now}){
 const rev=env.GITHUB_SHA,n=Number(env.GITHUB_RUN_NUMBER),run=Number(env.GITHUB_RUN_ID),id=Number(event?.inputs?.permit_record);
 need(env.GITHUB_ACTIONS==='true'&&env.RUNNER_ENVIRONMENT==='github-hosted'&&env.GITHUB_REPOSITORY===repo&&env.GITHUB_REPOSITORY_ID===String(repoId)&&env.GITHUB_REF==='refs/heads/main'&&env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.GITHUB_RUN_ATTEMPT==='1'&&env.GITHUB_JOB==='migrate_apac'&&env.GITHUB_ACTOR_ID===String(ownerId)&&env.GITHUB_ACTOR===owner&&env.GITHUB_WORKFLOW_REF===repo+'/'+workflow+'@refs/heads/main'&&env.GITHUB_WORKFLOW_SHA===rev&&/^[a-f0-9]{40}$/.test(rev||'')&&env.ZS_APP_PROD_EXPECTED_SHA===rev&&event?.repository?.id===repoId&&event.sender?.id===ownerId&&event.sender.login===owner&&event.inputs?.expected_sha===rev&&event.inputs?.apac_data_migration==='true'&&otherModes.every(k=>event.inputs[k]==='false')&&['main','refs/heads/main'].includes(event.ref)&&[n,run,id].every(pos)&&n>25&&id!==approvalRecord&&id!==7522246144&&['ZS_APP_PROD_FREE_CONFIRMED','ZS_APP_PROD_SCOPE_CONFIRMED','ZS_APP_PROD_ZONE_SCOPE_CONFIRMED'].every(k=>env[k]==='true'),'AUTH');
 const ownerComment=(c,i)=>c?.id===i&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user?.login===owner&&c.user?.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string'&&c.body.length<=4096;
 let original,deadline,checks=0;
 const check=async()=>{
  need(++checks<=3&&await proveMain(rev)===true,'MAIN');
  const a=await get('/issues/comments/'+approvalRecord),p=await get('/issues/comments/'+id),r=await get('/actions/runs/'+run),f=await get('/actions/runs/48095658353');
  need(f?.id===48095658353&&f.workflow_id===workflowId&&f.run_number===25&&f.run_attempt===1&&f.head_sha==='c7f2e727abf2920958875754985371d92c80f681'&&f.status==='completed'&&f.conclusion==='success','RECONCILE_RUN');
  need(ownerComment(a,approvalRecord)&&a.body.includes('上記の改善方針および実データ移行の再実施を承認します。')&&ownerComment(p,id)&&(original===undefined||original===p.body),'APPROVAL');
  need(r?.id===run&&r.workflow_id===workflowId&&r.run_number===n&&r.run_attempt===1&&r.head_sha===rev&&r.head_branch==='main'&&r.event==='workflow_dispatch'&&[workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)&&r.status==='in_progress'&&r.conclusion===null&&r.actor?.id===ownerId&&r.triggering_actor?.id===ownerId&&r.repository?.id===repoId&&r.head_repository?.id===repoId,'RUN');
  let v;try{v=JSON.parse(p.body)}catch{fail('PERMIT')}
  need(exact(v,permitFor(rev,n,v?.validUntil)),'PERMIT');
  const now=clock(),approved=Date.parse(a.created_at),created=Date.parse(p.created_at),started=Date.parse(r.created_at),until=Date.parse(v.validUntil);
  need([now,approved,created,started,until].every(Number.isFinite)&&new Date(until).toISOString()===v.validUntil&&Date.parse(f.updated_at)<=approved&&approved<=created&&created<=started&&started<=now&&now<until&&until-created<=3600000&&await proveMain(rev)===true,'WINDOW');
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
   const values=cols.map(x=>{const k=ident(x.name);return "json_array(typeof("+k+"),CASE typeof("+k+") WHEN 'null' THEN NULL WHEN 'real' THEN printf('%!.26g',"+k+") ELSE hex(CAST("+k+" AS BLOB)) END)"});
   return {name:o.name,sql:'SELECT json_array('+values.join(',')+') AS v FROM '+ident(o.name)+' ORDER BY '+order+' LIMIT 2001',indexes:db.prepare('PRAGMA index_list('+ident(o.name)+')').all().length};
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
function checkLocalDump(dump,p,expected){
 need(typeof dump==='string'&&Buffer.byteLength(dump)>0&&Buffer.byteLength(dump)<=8*1024*1024,'DUMP_SIZE');
 const db=new DatabaseSync(':memory:',{enableForeignKeyConstraints:false});
 try{
  localStage('DUMP_SQL_RESTORE',()=>db.exec(dump));
  const cat=localStage('DUMP_CATALOG_READ',()=>db.prepare(catalogSql).all());
  need(!cat.some(o=>o.name==='_cf_KV'||o.name==='sqlite_sequence'),'DUMP_RESERVED');
  try{checkCatalog({success:true,result:[{success:true,results:cat,meta:{rows_read:cat.length,rows_written:0}}]})}catch{fail('DUMP_CATALOG_MISMATCH')}
  localStage('DUMP_INTEGRITY_READ',()=>need(eq(db.prepare('PRAGMA foreign_key_check').all(),[])&&db.prepare('PRAGMA integrity_check').get().integrity_check==='ok','INTEGRITY'));
  localStage('DUMP_ROWS_READ',()=>compare(p.map(t=>normalize(db.prepare(t.sql).all())),expected));
  localStage('DUMP_WRITE_COUNT_READ',()=>need(db.prepare('SELECT total_changes() AS n').get().n===usage(p,expected).count,'DUMP_EXTRA_WRITES'));
 }finally{db.close()}
}
// Only strip a single outer BEGIN/COMMIT (or END) pair. Lex SQL without
// touching quoted text, comments or CREATE TRIGGER ... BEGIN ... END bodies.
// Reject unknown transaction shapes rather than guess. Limit each statement.
function prepareImport(dump){
 need(typeof dump==='string'&&Buffer.byteLength(dump)>0&&Buffer.byteLength(dump)<=8*1024*1024,'DUMP_SIZE');
 const lex=/(?:\s+|--[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:''|[^'])*'|"(?:\"\"|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|[A-Za-z_][A-Za-z_0-9$]*|;|[^\s])/gy;
 const statements=[];let offset=0,start=null,words=[],trigger=false,last=null,finalEnd=false;
 while(offset<dump.length){
  lex.lastIndex=offset;const m=lex.exec(dump);need(m&&m.index===offset,'SQL_LEX');
  const raw=m[0],i=offset;offset=lex.lastIndex;
  if(/^\s|^--|^\/\*/.test(raw))continue;
  need(!["'","\"","`","["].includes(raw)&&!(raw==='/'&&dump[offset]==='*'),'SQL_LEX');
  const token=raw.toUpperCase();
  if(start===null){start=i;words=[];trigger=false;last=null;finalEnd=false}
  if(raw===';'){
   if(!trigger||finalEnd){statements.push({start,end:offset,words});start=null;continue}
   last=';';continue;
  }
  if(words.length<5)words.push(token);
  if(words[0]==='CREATE'&&(words[1]==='TRIGGER'||['TEMP','TEMPORARY'].includes(words[1])&&words[2]==='TRIGGER'))trigger=true;
  finalEnd=trigger&&last===';'&&token==='END';
  last=token;
 }
 need(start===null&&statements.length>0,'SQL_INCOMPLETE');
 const controls=statements.map((st,i)=>({st,i})).filter(({st})=>['BEGIN','COMMIT','END','ROLLBACK','SAVEPOINT','RELEASE'].includes(st.words[0]));
 const wrapper=controls.length===2&&controls[0].st.words.join(' ').match(/^BEGIN(?: TRANSACTION)?$/)&&controls[1].st.words.join(' ').match(/^(?:COMMIT|END)(?: TRANSACTION)?$/)&&controls[0].i<controls[1].i&&statements.slice(0,controls[0].i).every(x=>x.words[0]==='PRAGMA')&&statements.slice(controls[1].i+1).every(x=>x.words[0]==='PRAGMA');
 need(controls.length===0||wrapper,'SQL_TRANSACTION_SHAPE');
 const removed=new Set(controls.map(x=>x.st));
 for(const st of statements)if(!removed.has(st))need(Buffer.byteLength(dump.slice(st.start,st.end))<=100000,'SQL_STATEMENT_SIZE');
 let sql=dump;for(const {st} of controls.reverse())sql=sql.slice(0,st.start)+sql.slice(st.end);
 return {sql,removed:removed.size,statements:statements.length-removed.size};
}
function importFailureClass(e){
 // Captured only in memory; no raw output, SQL, URL, stack, or provider message.
 const raw=[e?.stderr,e?.stdout].map(x=>Buffer.isBuffer(x)?x.toString('utf8'):typeof x==='string'?x:'').join('\n');
 if(e?.code==='ETIMEDOUT')return 'TIMEOUT';
 if(e?.code==='ENOBUFS')return 'OUTPUT_LIMIT';
 if(/cannot start a transaction within a transaction|To execute a transaction, please use/i.test(raw))return 'TRANSACTION';
 if(/FOREIGN KEY constraint failed/i.test(raw))return 'FOREIGN_KEY';
 if(/SQLITE_TOOBIG|statement too long/i.test(raw))return 'STATEMENT_SIZE';
 if(/SQLITE_ERROR|SQLITE_CONSTRAINT/i.test(raw))return 'SQL';
 if(/unknown argument|unknown option/i.test(raw))return 'CLI_ARGUMENT';
 if(/rate limit|too many requests/i.test(raw))return 'RATE_LIMIT';
 if(/not authorized|authentication error|permission denied/i.test(raw))return 'AUTH_OR_SQL';
 return 'UNKNOWN';
}
function verifyDatabases(b){const a=complete(b,2);need(a.some(x=>x.name===spec.database&&x.uuid===sourceId)&&a.some(x=>x.name===targetName&&x.uuid===targetId),'DATABASES');return true}
function verifyDeployment(d,version){const a=d?.result?.deployments;need(Array.isArray(a)&&a.length===6&&uuid(a[0]?.id)&&deploymentCommitment(a[0].id)===deploymentHash&&Array.isArray(a[0].versions)&&a[0].versions.length===1&&a[0].versions[0].percentage===100&&a[0].versions[0].version_id===version,'DEPLOYMENT');return true}
function wranglerConfig(id,account){need(id===sourceId||id===targetId,'DB_SCOPE');return {name:'zs-prod-apac-copy',account_id:account,compatibility_date:'2026-11-24',d1_databases:[{binding:'MIGRATION_D1',database_name:id===sourceId?spec.database:targetName,database_id:id}]}}
function commands(dir){return {export:['d1','export',spec.database,'--remote','--output',path.join(dir,'copy.sql'),'--config',path.join(dir,'source.json'),'--skip-confirmation','--experimental-auto-create=false','--experimental-provision=false'],import:['d1','execute',targetName,'--remote','--file',path.join(dir,'copy.sql'),'--config',path.join(dir,'target.json'),'--yes','--experimental-auto-create=false','--experimental-provision=false']}}
async function execute({env,auth,fetcher=fetch,clock=Date.now,report=()=>{}}){
 const account=env.ZS_APP_PROD_ACCOUNT_ID,token=env.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env.ZS_APP_PROD_ANALYTICS_TOKEN;
 need(/^[a-f0-9]{32}$/.test(account||'')&&account!=='5817f07a73dbb56011012074ce1b11c5'&&[token,zoneToken,analytics].every(x=>/^\S{20,500}$/.test(x||'')),'CONFIG');
 const start=clock(),day=new Date(start).toISOString().slice(0,10),root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',wl='workers/workers?page=1&per_page=100',sp='workers/scripts/'+spec.worker;
 const tick=()=>{auth.local();const t=clock();need(t>=start&&t-start<540000&&new Date(t).toISOString().slice(0,10)===day,'WINDOW');return t};
 let calls=0,rowsRead=0,imported=false;
 // The 61-table migration uses 16-statement read batches and global rate
 // brackets. Count all explicit calls (up to 96) separately from Wrangler's
 // standard export/import polling; retain the existing fresh rate checks.
 const transport=async(url,o)=>{tick();need(++calls<=96,'CALL_LIMIT');const r=await fetcher(url,o);need(r?.ok===true&&r.redirected===false&&r.headers?.get('retry-after')==null,'HTTP');return r};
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
  need([sourceId,targetId].includes(id)&&Array.isArray(sqls)&&sqls.length>0&&sqls.length<=16,'SQL_SCOPE');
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
 const p=plan(),snapshot=async id=>{const out=[];for(let i=0;i<p.length;i+=16){const r=await query(id,p.slice(i,i+16).map(x=>x.sql));out.push(...r.result.map(x=>normalize(x.results)))}usage(p,out);return out};
 const emptyTarget=async()=>{const r=await query(targetId,[catalogSql]);need(r.result[0].results.length<512&&visible(r.result[0].results).length===0,'TARGET_NOT_EMPTY');};
 const closureVersion=await closed();verifyDatabases(await get({path:'d1/database?page=1&per_page=100'}));
 const q0=await q();quotaRoom(q0,tick(),{readEstimate:100000,writeEstimate:2000});
 const before=await bookmark(sourceId);checkCatalog(await query(sourceId,[catalogSql]));
 await emptyTarget();const beforeTarget=await bookmark(targetId);
 const source=await snapshot(sourceId),estimate=usage(p,source);quotaRoom(q0,tick(),estimate);
 const dir=fs.mkdtempSync(path.join(env.RUNNER_TEMP,'zs-apac-'));fs.chmodSync(dir,0o700);
 const cli=path.join(env.ZS_OFFLINE_RUNTIME_DIR||'','node_modules','.bin','wrangler');
 const args=commands(dir),childEnv={PATH:env.PATH,HOME:dir,CI:'true',WRANGLER_SEND_METRICS:'false',CLOUDFLARE_API_TOKEN:token,CLOUDFLARE_ACCOUNT_ID:account};
 const run=mode=>{tick();need(mode==='export'||mode==='import'&&!imported,'COMMAND');if(mode==='import')imported=true;report(mode==='export'?'EXPORT_INTENT':'IMPORT_INTENT',{});try{execFileSync(cli,args[mode],{cwd:dir,env:childEnv,timeout:120000,stdio:['ignore','pipe','pipe'],maxBuffer:1024*1024})}catch(e){report('CLI_FAILURE_CLASS',{mode,reason:importFailureClass(e)});fail(mode==='import'?'IMPORT_RESULT_UNKNOWN_NO_RETRY':'EXPORT_STOP_NO_RETRY')}};
 try{
  need(fs.existsSync(cli),'WRANGLER');
  fs.writeFileSync(path.join(dir,'source.json'),JSON.stringify(wranglerConfig(sourceId,account)),{mode:0o600});
  fs.writeFileSync(path.join(dir,'target.json'),JSON.stringify(wranglerConfig(targetId,account)),{mode:0o600});
  await auth.check();await freshRate();run('export');report('EXPORT_COMPLETE',{});
  const file=path.join(dir,'copy.sql');
  const dump=localStage('DUMP_FILE_READ',()=>{fs.chmodSync(file,0o600);need(fs.statSync(file).size<=8*1024*1024,'DUMP_SIZE');return fs.readFileSync(file,'utf8')});
  localStage('DUMP_LOCAL_CHECK',()=>checkLocalDump(dump,p,source));report('DUMP_LOCAL_VERIFIED',{});
  const prepared=prepareImport(dump);
  localStage('DUMP_IMPORT_CHECK',()=>checkLocalDump(prepared.sql,p,source));
  localStage('DUMP_IMPORT_WRITE',()=>fs.writeFileSync(file,prepared.sql,{mode:0o600}));
  report('IMPORT_SQL_VERIFIED',{removedControls:prepared.removed,statements:prepared.statements});
  await remoteStage('SOURCE_BOOKMARK',async()=>need(await bookmark(sourceId)===before,'SOURCE_CHANGED'),report);
  await remoteStage('TARGET_EMPTY',emptyTarget,report);
  await remoteStage('TARGET_BOOKMARK',async()=>need(await bookmark(targetId)===beforeTarget,'TARGET_CHANGED'),report);
  await remoteStage('CLOSURE',async()=>need(await closed()===closureVersion,'CLOSURE_CHANGED'),report);
  await remoteStage('DATABASES',async()=>verifyDatabases(await get({path:'d1/database?page=1&per_page=100'})),report);
  await remoteStage('QUOTA',async()=>quotaRoom(await q(),tick(),estimate),report);
  await remoteStage('AUTH',()=>auth.check(),report);
  await remoteStage('RATE',freshRate,report);
  run('import');
  checkCatalog(await query(targetId,[catalogSql]));
  compare(await snapshot(targetId),source);
  need(empty((await query(targetId,['PRAGMA foreign_key_check'])).result[0].results),'INTEGRITY');
  need(await bookmark(sourceId)===before,'SOURCE_CHANGED');
  need(await closed()===closureVersion,'CLOSURE_CHANGED');
  const final=await q();verifyQuota(final,tick());
  report('RESULT',{state:'copied-and-verified',tables:p.length,objects:166,rows:estimate.count,rowsRead,oldUnchanged:true,rowsMatch:true,sourceBookmarkUnchanged:true,versionUnchanged:true,closureVerified:true,foreignKeysVerified:true,connectionChanged:false,publicationAllowed:false,retryAllowed:false,apiCalls:calls});
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
async function main(){
 const env=process.env;
 need(/^\S{20,500}$/.test(env.GITHUB_TOKEN||'')&&env.GITHUB_EVENT_PATH&&fs.statSync(env.GITHUB_EVENT_PATH).size<=1048576,'EVENT');
 const get=async p=>{need(/^\/(?:issues\/comments|actions\/runs)\/[1-9]\d{0,19}$/.test(p),'GITHUB_SCOPE');const r=await fetch('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});need(r.ok&&!r.redirected&&r.headers.get('retry-after')==null&&r.headers.get('x-ratelimit-remaining')!=='0','GITHUB');return r.json()};
 const auth=await authorize({env,event:JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8')),get,proveMain:createMainProof(execFileSync)});
 await execute({env,auth,report:(name,data)=>console.log('PROD_APAC_'+name+' '+JSON.stringify(data))});
}
module.exports={plan,normalize,compare,usage,quotaRoom,checkLocalDump,verifyDatabases,verifyDeployment,wranglerConfig,commands,permitFor,authorize,remoteStage,prepareImport,importFailureClass};
if(require.main===module)main().catch(e=>{console.error(e instanceof ApacFailure?e.message:'PROD_APAC_STOP_NO_RETRY');process.exitCode=1});
