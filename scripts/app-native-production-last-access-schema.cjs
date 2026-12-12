'use strict';
// One approved additive DDL, never replay the original production schema.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {buildPlan,schemaSql}=require('./app-native-production-schema.cjs');
const {schemaDigest}=require('./app-native-production-initialization-evidence.cjs');
const {sql:registrationSql,verifyResult,validateClosure,rateSample,requireFresh}=require('./app-native-production-registration-evidence.cjs');
const {inspectOnly}=require('./app-native-production-closure-diagnostic.cjs');
const {createClient,targetHash}=require('./app-native-production-version-reset.cjs');
const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
const {createMainProof,createReadOnlyFetch}=require('./app-native-production-initialization-inspect.cjs');
const {collectQuota,verifyCombinedQuota}=require('./app-native-production-initialization-preflight.cjs');
const {complete}=require('./app-native-production-upload-diagnostic.cjs');
const {spec}=require('./app-native-production-target.cjs');
const repo='hitoriojisan52/zenryoku-smash-staging',owner=repo.split('/')[0],ownerId=357278270,repositoryId=1459765623;
const workflow='.github/workflows/app-native-production-last-access-schema.yml',approvalRecord=7439858828,priorRun=47528682163,priorRevision='60aec42399da0e7cbf5dd19047f96561f3885519';
const fail=c=>{throw Error('PRODUCTION_LAST_ACCESS_SCHEMA_NO_GO_'+c)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const empty=x=>Array.isArray(x)&&x.length===0;
const pos=n=>Number.isSafeInteger(n)&&n>0;
const table='app_member_last_access';
const definition=fs.readFileSync(path.join(__dirname,'../d1-staging/app-native/member-last-access-candidate.sql'),'utf8').match(/^CREATE TABLE app_member_last_access \([\s\S]*?\);$/m)?.[0];
const ddl="CREATE TABLE app_member_last_access (\n member_id TEXT PRIMARY KEY NOT NULL,\n last_access_at INTEGER NOT NULL CHECK(typeof(last_access_at)='integer' AND last_access_at>0)\n);";
const q=(sql,...params)=>({sql,params});
const catalog=rows=>rows.map(r=>[r.type,r.name,r.tbl_name,r.sql]);
function makePlan(subject){
 if(!/^U[0-9a-f]{32}$/i.test(subject||'')||definition!==ddl)fail('SOURCE');
 const original=buildPlan();
 if(original.digest!==schemaDigest||original.expected.tables.length!==59||original.expected.objects.length!==162)fail('SOURCE');
 const before=original.expected.objects,after=before.concat({type:'table',name:table,tbl_name:table,sql:ddl.slice(0,-1)}).sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0);
 const registration="(SELECT setupCount=1 AND memberCount=1 AND ledgerCount=1 AND auditCount=2 AND setupReady=1 AND ownerAdmin=1 AND openingVerified=1 AND auditVerified=1 FROM ("+registrationSql+"))";
 const catalogExpr="(SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM ("+schemaSql+" LIMIT 164))=?";
 const noCollision="NOT EXISTS(SELECT 1 FROM sqlite_master WHERE lower(name)='app_member_last_access' OR lower(tbl_name)='app_member_last_access')";
 const guard=(expected,post)=>q("SELECT CASE WHEN "+catalogExpr+" AND "+registration+" AND "+(post?"(SELECT COUNT(*) FROM app_member_last_access)=0":noCollision)+" THEN 1 ELSE json_extract('LAST_ACCESS_SCHEMA_GUARD','$.ok') END AS authorized",JSON.stringify(catalog(expected)),subject);
 const read=(post)=>[q(schemaSql+' LIMIT 164'),q(registrationSql,subject),...(post?[q('SELECT COUNT(*) AS count FROM app_member_last_access')]:[])];
 const batches=[read(false),[guard(before,false),q(ddl),guard(after,true)],read(true)];
 return {original,before,after,batches,digest:hash(JSON.stringify(batches.map((b,i)=>b.map(x=>[x.sql,x.params.map(v=>v===subject?'[subject]':v)]))))};
}
function verifyBatch(plan,index,body){
 const expected=plan.batches[index],rs=body?.result;
 if(!expected||body?.success!==true||!(body.errors===null||body.errors===undefined||empty(body.errors))||!Array.isArray(rs)||rs.length!==expected.length)fail('SQL_RESULT');
 let reads=0,writes=0;
 for(const [i,r] of rs.entries()){
  if(r?.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||!Number.isSafeInteger(r.meta?.rows_written)||r.meta.rows_written<0||(index!==1||i!==1)&&r.meta.rows_written!==0)fail('SQL_METRICS');
  reads+=r.meta.rows_read;writes+=r.meta.rows_written;
 }
 if(reads>2048||writes>32)fail('SQL_BUDGET');
 if(index===1){
  if(!same(rs[0].results,[{authorized:1}])||!empty(rs[1].results)||!same(rs[2].results,[{authorized:1}]))fail('DDL_ACK');
 }else{
  if(!same(catalog(rs[0].results),catalog(index===0?plan.before:plan.after))||rs[0].results.some(r=>Object.keys(r).length!==4))fail('CATALOG');
  if(!verifyResult({success:true,result:[rs[1]]}).registrationVerified)fail('REGISTRATION');
  if(index===2&&!same(rs[2].results,[{count:0}]))fail('NOT_EMPTY');
 }
 return {rowsRead:reads,rowsWritten:writes};
}
// Code-only update: prove the exact catalog without reading member, ledger
// or audit rows. Initial registration/count guards remain in makePlan/verifyBatch.
// Limit the raw catalog scan BEFORE filtering or sorting. Reaching the
// limit is incomplete evidence, never an acceptable partial schema.
const ordinaryCatalogScanLimit=512;
const ordinaryCatalogSql='SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY rowid LIMIT '+ordinaryCatalogScanLimit;
function ordinarySchemaPlan(){
 const original=buildPlan();
 if(definition!==ddl||original.digest!==schemaDigest||original.expected.tables.length!==59||original.expected.objects.length!==162)fail('SOURCE');
 const objects=original.expected.objects.concat({type:'table',name:table,tbl_name:table,sql:ddl.slice(0,-1)}).sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0);
 return {query:q(ordinaryCatalogSql),objects};
}
function verifyOrdinarySchema(body){return verifyExactCatalog(body,ordinarySchemaPlan().objects)}
function verifyExactCatalog(body,objects){
 const rs=body?.result;
 if(body?.success!==true||!(body.errors===null||body.errors===undefined||empty(body.errors))||!Array.isArray(rs)||rs.length!==1)fail('SQL_RESULT');
 const r=rs[0];
 if(r?.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||r.meta.rows_read>2048||r.meta.rows_written!==0)fail('SQL_METRICS');
 if(r.results.length>=ordinaryCatalogScanLimit)fail('CATALOG_INCOMPLETE');
 const seen=new Set();
 for(const x of r.results){
  if(!x||Object.keys(x).length!==4||!['type','name','tbl_name','sql'].every(k=>Object.hasOwn(x,k))||typeof x.type!=='string'||typeof x.name!=='string'||typeof x.tbl_name!=='string'||!(x.sql===null||typeof x.sql==='string'))fail('CATALOG');
  const key=JSON.stringify([x.type,x.name]);if(seen.has(key))fail('CATALOG');seen.add(key);
  // A null definition is only legitimate for an implicit internal index.
  if(x.sql===null&&(x.type!=='index'||!x.name.startsWith('sqlite_autoindex_')))fail('CATALOG');
 }
 // The exact existing visible-object policy is retained. Do not move this
 // filter back into SQL: the pre-filter raw limit is the bounded scan.
 const visible=r.results.filter(x=>!x.name.startsWith('sqlite_')&&x.name!=='_cf_KV'&&x.sql!==null)
  .sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0);
 if(!same(catalog(visible),catalog(objects)))fail('CATALOG');
 return Object.freeze({rowsRead:r.meta.rows_read,rowsWritten:0,catalogDigest:hash(JSON.stringify(catalog(objects))),remoteAuthorized:false});
}
// GEN44 offline additive plan for the already-deployed closed Version 7.
// Do not connect to the historical Version 4-only authorization/transport.
function initialFriendshipSchemaPlan(){
 const before=ordinarySchemaPlan().objects;
 const f=require('./app-native-production-normal.cjs').prepareInitialFriendshipSchema();
 const objects=before.concat(f.objects.map(([type,name,tbl_name,sql])=>({type,name,tbl_name,sql}))).sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0);
 if(before.length!==163||objects.length!==166||new Set(objects.map(x=>x.name.toLowerCase())).size!==166||objects.filter(x=>x.type==='table').length!==61)fail('FRIENDSHIP_SCHEMA_SOURCE');
 return {query:q(ordinaryCatalogSql),objects,sql:f.sql};
}
function verifyInitialFriendshipSchema(body){return verifyExactCatalog(body,initialFriendshipSchemaPlan().objects)}
function makeInitialFriendshipPlan(subject){
 if(!/^U[0-9a-f]{32}$/i.test(subject||''))fail('SOURCE');
 const before=ordinarySchemaPlan().objects,after=initialFriendshipSchemaPlan();
 const registration="(SELECT setupCount=1 AND memberCount=1 AND ledgerCount=1 AND auditCount=2 AND setupReady=1 AND ownerAdmin=1 AND openingVerified=1 AND auditVerified=1 FROM ("+registrationSql+"))";
 const catalogExpr="(SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM ("+schemaSql+" LIMIT 167))=?";
 const noCollision="NOT EXISTS(SELECT 1 FROM sqlite_master WHERE lower(name) IN ('app_entry_friendship','app_entry_friendship_withdraw','app_entry_friendship_identity_change') OR lower(tbl_name)='app_entry_friendship')";
 const guard=(objects,post)=>q("SELECT CASE WHEN "+catalogExpr+" AND "+registration+" AND "+(post?"(SELECT COUNT(*) FROM app_entry_friendship)=0":noCollision)+" THEN 1 ELSE json_extract('FRIENDSHIP_SCHEMA_GUARD','$.ok') END AS authorized",JSON.stringify(catalog(objects)),subject);
 const read=post=>[q(ordinaryCatalogSql),q(registrationSql,subject),...(post?[q('SELECT COUNT(*) AS count FROM app_entry_friendship')]:[])];
 const batches=[read(false),[guard(before,false),...after.sql.map(sql=>q(sql)),guard(after.objects,true)],read(true)];
 return {before,after:after.objects,batches,digest:hash(JSON.stringify(batches.map(b=>b.map(x=>[x.sql,x.params.map(v=>v===subject?'[subject]':v)])))),deploymentAllowed:false};
}
function verifyInitialFriendshipBatch(plan,index,body){
 const expected=plan?.batches?.[index],rs=body?.result;
 if(!expected||body?.success!==true||!(body.errors===null||body.errors===undefined||empty(body.errors))||!Array.isArray(rs)||rs.length!==expected.length)fail('SQL_RESULT');
 let reads=0,writes=0;
 for(const [i,r] of rs.entries()){
  const ddl=index===1&&i>=1&&i<=3;
  if(r?.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||!Number.isSafeInteger(r.meta?.rows_written)||r.meta.rows_written<0||!ddl&&r.meta.rows_written!==0)fail('SQL_METRICS');
  reads+=r.meta.rows_read;writes+=r.meta.rows_written;
 }
 if(reads>2048||writes>32)fail('SQL_BUDGET');
 if(index===1){
  if(!same(rs[0].results,[{authorized:1}])||!rs.slice(1,4).every(r=>empty(r.results))||!same(rs[4].results,[{authorized:1}]))fail('DDL_ACK');
 }else{
  (index===0?verifyOrdinarySchema:verifyInitialFriendshipSchema)({success:true,result:[rs[0]]});
  if(!verifyResult({success:true,result:[rs[1]]}).registrationVerified)fail('REGISTRATION');
  if(index===2&&!same(rs[2].results,[{count:0}]))fail('NOT_EMPTY');
 }
 return {rowsRead:reads,rowsWritten:writes};
}
// Fixed read-only registration anchors for the already accepted, closed
// APAC migration. Do not change the first-registration/DDL predicates.
// Scope is limited to the two V9 paths; the entire 60-row snapshot and
// bookmarks remain mandatory. No identities or monetary values returned.
const registeredSql="WITH s AS (SELECT singleton_key,state,generation,bootstrap_admin_member_id,opening_row_id,operation_id FROM app_setup_state LIMIT 2) SELECT (SELECT COUNT(*) FROM s)=1 AND EXISTS(SELECT 1 FROM s WHERE singleton_key='app' AND state='ready' AND generation=2) AS setupReady,EXISTS(SELECT 1 FROM s JOIN members m ON m.member_id=s.bootstrap_admin_member_id WHERE m.line_user_id=? AND m.active=1 AND m.is_admin=1) AS ownerAdmin,EXISTS(SELECT 1 FROM s JOIN ledger_rows l ON l.row_id=s.opening_row_id WHERE l.ledger_date='2026-12-05' AND l.kind='opening' AND l.status='confirmed' AND l.version=1 AND l.income_yen=0 AND l.expense_yen=0 AND l.balance_yen=0 AND l.adjustment_yen=0 AND l.practice_id IS NULL AND l.created_by_member_id=s.bootstrap_admin_member_id) AS openingVerified,(SELECT COUNT(*) FROM (SELECT a.operation_id FROM s JOIN operation_audit a ON a.actor_member_id=s.bootstrap_admin_member_id WHERE a.operation='setup.admin' AND a.target_id='app' AND a.operation_id<>s.operation_id LIMIT 2))=1 AS adminAuditVerified,(SELECT COUNT(*) FROM (SELECT a.operation_id FROM s JOIN operation_audit a ON a.actor_member_id=s.bootstrap_admin_member_id WHERE a.operation='setup.opening' AND a.target_id=s.opening_row_id AND a.operation_id=s.operation_id LIMIT 2))=1 AS openingAuditVerified";
const friendshipIntegritySql="SELECT NOT EXISTS(SELECT 1 FROM app_entry_friendship f LEFT JOIN members m ON m.member_id=f.member_id WHERE m.member_id IS NULL OR m.active IS NOT 1 OR m.line_user_id IS NULL OR length(m.line_user_id)<>33 OR substr(m.line_user_id,1,1)<>'U' OR lower(substr(m.line_user_id,2)) GLOB '*[^0-9a-f]*' OR typeof(f.subject_hash)<>'text' OR length(f.subject_hash)<>64 OR lower(f.subject_hash) GLOB '*[^0-9a-f]*' OR typeof(f.observed_ms)<>'integer' OR f.observed_ms<0 OR f.source NOT IN ('follow','unfollow','liff','unknown') OR NOT ((f.source='follow' AND f.following IS 1) OR (f.source='unfollow' AND f.following IS 0) OR (f.source='liff' AND (f.following IS 0 OR f.following IS 1)) OR (f.source='unknown' AND f.following IS NULL))) AS friendshipVerified";
function makeRegisteredReadPlan(subject){
 if(!/^U[0-9a-f]{32}$/i.test(subject||''))fail('SOURCE');
 return [q(ordinaryCatalogSql),q(registeredSql,subject),q(friendshipIntegritySql)];
}
function verifyRegisteredRead(body,report=()=>{}){
 const rs=body?.result;
 if(body?.success!==true||!(body.errors===null||body.errors===undefined||empty(body.errors))||!Array.isArray(rs)||rs.length!==3)fail('SQL_RESULT');
 let reads=0;
 for(const r of rs){
  if(r?.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||r.meta.rows_written!==0)fail('SQL_METRICS');
  reads+=r.meta.rows_read;
 }
 if(reads>2048)fail('SQL_BUDGET');
 verifyInitialFriendshipSchema({success:true,result:[rs[0]]});
 const keys=['setupReady','ownerAdmin','openingVerified','adminAuditVerified','openingAuditVerified'],friend=['friendshipVerified'];
 const flags=(r,ks)=>{
  const row=r.results[0];
  if(r.results.length!==1||!row||Object.keys(row).length!==ks.length||!ks.every(k=>Object.hasOwn(row,k)&&[0,1].includes(row[k])))fail('REGISTERED_SHAPE');
  return Object.fromEntries(ks.map(k=>[k,row[k]===1]));
 };
 const status={...flags(rs[1],keys),...flags(rs[2],friend)};
 report('REGISTERED_ANCHORS',status);
 if(!keys.every(k=>status[k]))fail('REGISTRATION');
 if(!status.friendshipVerified)fail('REGISTERED_FRIENDSHIP');
 return {rowsRead:reads,rowsWritten:0,registrationVerified:true};
}
async function authorization({env,event,proveMain,fetcher=fetch,clock=Date.now}={}){
 const rev=env.GITHUB_SHA,runId=Number(env.GITHUB_RUN_ID),runNumber=Number(env.GITHUB_RUN_NUMBER),id=Number(event?.inputs?.permit_record);
 if(env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_REPOSITORY_ID!==String(repositoryId)||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_JOB!=='add_schema'||env.GITHUB_ACTOR_ID!==String(ownerId)||env.GITHUB_ACTOR!==owner||env.GITHUB_WORKFLOW_REF!==repo+'/'+workflow+'@refs/heads/main'||env.GITHUB_WORKFLOW_SHA!==rev||!/^[a-f0-9]{40}$/.test(rev||'')||event?.repository?.id!==repositoryId||event.sender?.id!==ownerId||event.sender.login!==owner||event.inputs.expected_sha!==rev||!['main','refs/heads/main'].includes(event.ref)||!pos(id)||!pos(runId)||!pos(runNumber)||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||env.ZS_APP_PROD_ZONE_SCOPE_CONFIRMED!=='true'||!/^\S{20,500}$/.test(env.GITHUB_TOKEN||''))fail('AUTHORIZATION');
 let original,at=null,deadline=null;
 const get=async p=>{const r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.GITHUB_TOKEN,accept:'application/vnd.github+json'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('GITHUB_READ');return r.json()};
 const ownerComment=(c,n)=>c?.id===n&&c.issue_url==='https://api.github.com/repos/'+repo+'/issues/517'&&c.author_association==='OWNER'&&c.user?.id===ownerId&&c.user.login===owner&&c.user.type==='User'&&c.created_at===c.updated_at&&c.minimized!==true&&typeof c.body==='string';
 const authorize=async()=>{
  at=null;if(await proveMain(rev)!==true)fail('MAIN_CHANGED');
  const a=await get('/issues/comments/'+approvalRecord),c=await get('/issues/comments/'+id),p=await get('/actions/runs/'+priorRun),r=await get('/actions/runs/'+runId),w=await get('/actions/workflows/app-native-production-last-access-schema.yml');
  if(!ownerComment(a,approvalRecord)||!a.body.includes('本番D1への最終アクセス記録用テーブル1件の追加を承認します。')||!ownerComment(c,id)||c.body.length>2048)fail('APPROVAL');
  if(p?.id!==priorRun||p.workflow_id!==442029755||p.run_number!==5||p.run_attempt!==1||p.head_sha!==priorRevision||p.head_branch!=='main'||p.event!=='workflow_dispatch'||p.status!=='completed'||p.conclusion!=='success'||p.actor?.id!==ownerId||p.repository?.id!==repositoryId)fail('PRIOR_RUN');
  if(!pos(w?.id)||w.path!==workflow||w.state!=='active'||r?.id!==runId||r.workflow_id!==w.id||r.run_number!==runNumber||r.run_attempt!==1||r.head_sha!==rev||r.head_branch!=='main'||r.event!=='workflow_dispatch'||![workflow,workflow+'@main',workflow+'@refs/heads/main'].includes(r.path)||r.status!=='in_progress'||r.conclusion!==null||r.actor?.id!==ownerId||r.repository?.id!==repositoryId||r.head_repository?.id!==repositoryId)fail('RUN');
  let permit;try{permit=JSON.parse(c.body)}catch{fail('PERMIT')}
  const expected={kind:'zs-prod-last-access-schema-permit-v1',approvalRecord,priorRun,revision:rev,workflowId:w.id,runNumber,targetHash,validUntil:permit?.validUntil};
  const until=Date.parse(permit?.validUntil),created=Date.parse(c.created_at),now=clock(),approved=Date.parse(a.created_at);
  if(!permit||Object.keys(permit).length!==Object.keys(expected).length||Object.keys(expected).some(k=>permit[k]!==expected[k])||!Number.isFinite(until)||new Date(until).toISOString()!==permit.validUntil||!Number.isFinite(created)||!Number.isFinite(approved)||approved<Date.parse(p.updated_at)||created<approved||created>now||until<=now||until-created>86400000||original!==undefined&&original!==c.body)fail('PERMIT');
  original=c.body;if(await proveMain(rev)!==true||clock()>=until)fail('MAIN_CHANGED');
  at=clock();deadline=until;return true;
 };
 authorize.assertLocal=()=>{const n=clock();if(!Number.isFinite(at)||n<at||n-at>15000||n>=deadline)fail('LOCAL_PROOF');return true};
 return authorize;
}
async function run({env,authorize,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const account=env?.ZS_APP_PROD_ACCOUNT_ID,token=env?.ZS_APP_PROD_BOOTSTRAP_TOKEN,zoneToken=env?.ZS_APP_PROD_ZONE_READ_TOKEN,analytics=env?.ZS_APP_PROD_ANALYTICS_TOKEN;
 if(!/^[a-f0-9]{32}$/.test(account||'')||account==='5817f07a73dbb56011012074ce1b11c5'||![token,zoneToken,analytics].every(x=>/^\S{20,500}$/.test(x||''))||typeof authorize!=='function'||typeof authorize.assertLocal!=='function'||await authorize()!==true)fail('CONFIG');
 const plan=makePlan(env.ZS_APP_PROD_OWNER_LINE_USER_ID),root='https://api.cloudflare.com/client/v4/',prefix=root+'accounts/'+account+'/',workerList=prefix+'workers/workers?page=1&per_page=100',zone=root+'zones?account.id='+account+'&page=1&per_page=50&type=full,partial,secondary,internal';
 const started=clock(),day=new Date(started).toISOString().slice(0,10);
 const window=()=>{const n=clock();if(!Number.isFinite(n)||n<started||n-started>300000||new Date(n).toISOString().slice(0,10)!==day)fail('WINDOW');return n};
 let calls=0,target=null,quota=null,phase=0,armed=false,rate=null,bracket=false,analyticsCount=0;
 const bodies=plan.batches.map(batch=>JSON.stringify({batch}));
 const scoped=async(url,o)=>{
  if(o?.redirect!=='manual'||++calls>60)fail('HTTP_SCOPE');
  if(o.method==='GET'&&o.body===undefined&&(url.startsWith(prefix)||url===zone)){
   const r=await fetcher(url,o);
   if(bracket&&url===workerList&&o.headers?.authorization==='Bearer '+token){if(r?.ok!==true||r.redirected!==false)fail('REST_READ');rate=rateSample(r.headers,window())}
   return r;
  }
  if(o.method==='POST'&&url===root+'graphql'&&o.headers?.authorization==='Bearer '+analytics&&phase===0&&!armed&&++analyticsCount<=2)return fetcher(url,o);
  if(o.method==='POST'&&target&&url===prefix+'d1/database/'+target.databaseId+'/query'&&o.headers?.authorization==='Bearer '+token&&armed&&phase<3&&o.body===bodies[phase]){
   requireFresh(rate,window());authorize.assertLocal();verifyCombinedQuota(quota,window());armed=false;phase++;
   report('SQL_DISPATCH',{phase,ddl:phase===2});return fetcher(url,o);
  }
  fail('HTTP_SCOPE');
 };
 const inspect=async()=>{
  let found=null;
  const v=await inspectOnly({account,token,zoneToken,authorize,fetcher:scoped,clock,report,onTarget:t=>{if(found)fail('TARGET');found=t}});
  validateClosure(v);
  if(!found||targetCommitment({accountId:found.accountId,workerId:found.workerId,databaseId:found.databaseId})!==targetHash||target&&!same(found,target))fail('TARGET_CHANGED');
  return found;
 };
 target=await inspect();
 quota=await collectQuota({account,token:analytics,fetcher:createReadOnlyFetch(account,scoped,plan.original).read,clock});
 report('QUOTA_VERIFIED',{day,rowsRead:quota.d1.rowsRead,rowsWritten:quota.d1.rowsWritten,workerRequests:quota.worker.requests});
 const get=createClient({account,token,zoneToken,closureReadOnly:true,fetcher:scoped,clock});
 const fresh=async()=>{rate=null;bracket=true;try{const w=complete(await get({path:'workers/workers?page=1&per_page=100'}),1)[0];if(w?.id!==target.workerId||w.name!==spec.worker||w.subdomain?.enabled!==false||w.subdomain?.previews_enabled!==false)fail('TARGET_CHANGED');requireFresh(rate,window());return rate}finally{bracket=false}};
 const totals={rowsRead:0,rowsWritten:0};
 for(let i=0;i<3;i++){
  await authorize();verifyCombinedQuota(quota,window());
  const pre=await fresh();armed=true;
  let response,b;
  try{response=await scoped(prefix+'d1/database/'+target.databaseId+'/query',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:bodies[i],signal:AbortSignal.timeout(20000)});if(response?.ok!==true||response.redirected!==false)fail('SQL_HTTP');b=await response.json()}catch{fail(phase>i?'SQL_UNKNOWN_NO_RETRY':'SQL_PRECHECK')}
  const counts=verifyBatch(plan,i,b);totals.rowsRead+=counts.rowsRead;totals.rowsWritten+=counts.rowsWritten;
  report(i===1?'DDL_ACK_NOT_FINAL':'SQL_VERIFIED',{phase:i+1,...counts,final:false});
  if(response.headers?.get('ratelimit')!=null){const sample=rateSample(response.headers,window());if(sample.name!==pre.name)fail('REST_RATE')}
  const post=await fresh();if(post.name!==pre.name)fail('REST_RATE');
 }
 await inspect();await authorize();verifyCombinedQuota(quota,window());
 return {state:'last-access-schema-verified',targetHash,schemaDigest,planDigest:plan.digest,tablesBefore:59,tablesAfter:60,objectsBefore:162,objectsAfter:163,registrationPreserved:true,newTableEmpty:true,...totals,ddlBatches:1,sqlBatches:3,apiCalls:calls,activeVersion:4,publicEnabled:false,previewEnabled:false,publicationAllowed:false,deploymentAllowed:false};
}
async function main(){
 const env=process.env,{execFileSync}=require('node:child_process');
 if(!env.GITHUB_EVENT_PATH||fs.statSync(env.GITHUB_EVENT_PATH).size>1048576)fail('EVENT');
 const event=JSON.parse(fs.readFileSync(env.GITHUB_EVENT_PATH,'utf8'));
 const mode=event?.inputs?.initial_friendship;
 if(mode!==undefined&&mode!=='false'&&mode!=='true')fail('MODE');
 if(mode==='true'){
  const {initialFriendshipAuthorization,runAuthorizedInitialFriendship}=require('./app-native-production-normal-execution.cjs'),proveMain=createMainProof(execFileSync),report=(n,d)=>console.log('PRODUCTION_INITIAL_FRIENDSHIP_PHASE '+n+' '+JSON.stringify(d));
  const authorize=await initialFriendshipAuthorization({env,event,proveMain,report});
  const result=await runAuthorizedInitialFriendship({env,authorize,proveMain,fetcher:fetch,report});
  console.log('PRODUCTION_INITIAL_FRIENDSHIP_RESULT '+JSON.stringify(result));return;
 }
 const authorize=await authorization({env,event,proveMain:createMainProof(execFileSync)});
 const result=await run({env,authorize,report:(n,d)=>console.log('PRODUCTION_LAST_ACCESS_SCHEMA_PHASE '+n+' '+JSON.stringify(d))});
 console.log('PRODUCTION_LAST_ACCESS_SCHEMA_RESULT '+JSON.stringify(result));
}
module.exports={ordinarySchemaPlan,verifyOrdinarySchema,initialFriendshipSchemaPlan,verifyInitialFriendshipSchema,verifyExactCatalog,makeInitialFriendshipPlan,verifyInitialFriendshipBatch,makeRegisteredReadPlan,verifyRegisteredRead,makePlan,verifyBatch,authorization,run};
if(require.main===module)main().catch(e=>{console.error(/^(?:PRODUCTION_[A-Z_]+_NO_GO_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z_]+$/.test(e?.message||'')?e.message:'PRODUCTION_LAST_ACCESS_SCHEMA_NO_GO_UNKNOWN');process.exitCode=1});
