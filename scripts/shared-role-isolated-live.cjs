'use strict';
// Only the two new resources proven by run 47635757300. No creation,
// deletion, upload, CLI entry or automatic retry. A reviewed main-only
// runner must prove the authorization, shared lock and exact revision.
const crypto=require('node:crypto'),fs=require('node:fs'),{execFileSync}=require('node:child_process'),{DatabaseSync}=require('node:sqlite');
const {NAME,DBNAME}=require('./shared-role-isolated-preflight.cjs');
const MARK='ZS_SHARED_ROLE_ISOLATED_20261206',TABLE='zs_shared_role_isolated_guard';
const inventorySql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
const CANDIDATE='b32284049b6507fe6909f29d224b99ca45aed1c6';
const REPO='hitoriojisan52/zenryoku-smash-staging',WORKFLOW='.github/workflows/shared-role-isolated-initialize-deploy.yml';
const {checkQuota}=require('./d1-quota-preflight.cjs');
const account='5817f07a73dbb56011012074ce1b11c5',workerId='5d5a776ed15e45bdbff8d7c4ad6d5ca7',databaseId='d8155e91-46bc-4399-9a40-4a4b01065df8';
const endpoint='https://api.cloudflare.com/client/v4/accounts/'+account;
const stop=x=>{throw Error('ISOLATED_INIT_'+x)};
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ident=x=>{if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(x))stop('IDENTIFIER');return '"'+x+'"'};
const q=(sql,...params)=>({sql,params});
const stateSql="SELECT (SELECT COUNT(*) FROM members) AS members, (SELECT COUNT(*) FROM members WHERE member_id='M-iso-owner' AND line_user_id='Uaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' AND active=1 AND is_admin=1) AS owner, (SELECT COUNT(*) FROM members WHERE member_id='M-iso-member' AND line_user_id='Ubbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' AND active=1 AND is_admin=0) AS member, (SELECT COUNT(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2 AND opening_row_id='ISO-OPEN') AS ready, (SELECT COUNT(*) FROM ledger_rows WHERE row_id='ISO-OPEN' AND balance_yen=0 AND status='confirmed') AS opening, (SELECT COUNT(*) FROM operation_audit) AS audit, (SELECT COUNT(*) FROM "+TABLE+" WHERE marker=? AND revision=?) AS marker, (SELECT COUNT(*) FROM app_shared_role_config)+(SELECT COUNT(*) FROM app_shared_role_state)+(SELECT COUNT(*) FROM app_developer_accounts)+(SELECT COUNT(*) FROM app_liff_sessions) AS credentials";
const expectedState={members:2,owner:1,member:1,ready:1,opening:1,audit:2,marker:1,credentials:0};
const sameState=x=>x&&Object.keys(x).length===Object.keys(expectedState).length&&Object.entries(expectedState).every(([k,v])=>x[k]===v);
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const hex64=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.split(',').sort().join(',');
function inventoryDigest(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>600||rows.some(x=>!exact(x,'type,name,tbl_name,sql')||!['table','trigger','index','view'].includes(x.type)||![x.name,x.tbl_name,x.sql].every(v=>typeof v==='string'))||new Set(rows.map(x=>x.type+':'+x.name)).size!==rows.length)stop('INVENTORY');
 return hash(rows.map(({type,name,tbl_name,sql})=>({type,name,tbl_name,sql})).sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0));
}
const snapshot=db=>db.prepare(inventorySql).all().map(x=>({...x}));
const emptyGuard="SELECT CASE WHEN (NOT EXISTS(SELECT 1 FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV')) THEN 1 ELSE json_extract('SHARED_ISOLATED_GUARD','$.x') END AS authorized";
const cls='SharedCredentialObjectCandidate',tag='isolated-shared-role-sqlite-v1',scope='zs-shared-isolated-v1';
const secretNames=Object.freeze(['ISOLATED_GATE_KEY','ISOLATED_AUTH_KEY','ISOLATED_AUDIT_KEY','SHARED_ROLE_SERVICE_KEY','SHARED_CREDENTIAL_PEPPER']);
function validateArtifact(a,expectedFileDigest,raw){
 if(!Buffer.isBuffer(raw)||raw.length>6*1024*1024||!hex64(expectedFileDigest)||sha(raw)!==expectedFileDigest||!exact(a,'revision,fixture,bundle')||a.revision!==CANDIDATE)stop('ARTIFACT');
 const p=a.fixture,b=a.bundle;
 if(!exact(p,'body,bodyDigest,inventoryDigest,statements,counts,state,revision')||p.revision!==CANDIDATE||!hex64(p.inventoryDigest)||!exact(p.body,'batch')||!Array.isArray(p.body.batch)||p.statements!==p.body.batch.length||p.statements<2||p.statements>1000||Buffer.byteLength(JSON.stringify(p.body))>900000||hash(p.body)!==p.bodyDigest||!Array.isArray(p.counts)||!exact(p.state,'sql,params')||p.state.sql!==stateSql||JSON.stringify(p.state.params)!==JSON.stringify([MARK,CANDIDATE]))stop('FIXTURE');
 if(p.body.batch[0]?.sql!==emptyGuard||p.body.batch[0]?.params?.length!==0||p.body.batch.some(x=>!exact(x,'sql,params')||typeof x.sql!=='string'||Buffer.byteLength(x.sql)>100000||!Array.isArray(x.params)||x.params.length>100||x.params.some(v=>typeof v!=='string')||! /^(CREATE (?:TABLE|INDEX|UNIQUE INDEX|TRIGGER|VIEW) |INSERT INTO |UPDATE app_setup_state |SELECT CASE WHEN )/.test(x.sql)))stop('SQL_SCOPE');
 // Re-run only on a fresh in-memory SQLite database. No attached databases,
 // provider data, extensions or dynamic SQL. Candidate SHA is fixed in main.
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('PRAGMA foreign_keys=ON; BEGIN IMMEDIATE');
  for(const x of p.body.batch)db.prepare(x.sql).all(...x.params);
  db.exec('COMMIT');
  const objects=snapshot(db),counts=objects.filter(x=>x.type==='table').map(x=>[x.name,db.prepare('SELECT COUNT(*) n FROM '+ident(x.name)).get().n]);
  if(inventoryDigest(objects)!==p.inventoryDigest||JSON.stringify(counts)!==JSON.stringify(p.counts)||objects.some(x=>['zs_app_business_stage_guard','zs_app_production_guard','zs_app_native_integration_guard'].includes(x.name))||!sameState(db.prepare(stateSql).get(...p.state.params))||db.prepare('PRAGMA foreign_key_check').all().length)stop('FIXTURE_REPLAY');
 }finally{db.close()}
 if(!exact(b,'source,digest,revision')||b.revision!==CANDIDATE||typeof b.source!=='string'||!b.source.includes(CANDIDATE)||!b.source.includes(cls)||!b.source.includes(MARK)||sha(b.source)!==b.digest||require('node:zlib').gzipSync(b.source).length>=3*1024*1024)stop('BUNDLE');
 return a;
}
function verifyTarget(w,d){
 if(w?.id!==workerId||w.name!==NAME||w.deployed_on!==null||w.logpush!==false||w.observability?.enabled!==false||w.observability?.logs?.enabled!==false||w.observability?.traces?.enabled!==false||w.subdomain?.enabled!==false||w.subdomain?.previews_enabled!==false||!Array.isArray(w.tail_consumers)||w.tail_consumers.length||JSON.stringify(w.tags)!==JSON.stringify(['zs-shared-role-isolated-20261206']))stop('WORKER_TARGET');
 const refs=w.references;if(!refs||Object.keys(refs).sort().join(',')!=='dispatch_namespace_outbounds,domains,durable_objects,queues,workers'||Object.values(refs).some(x=>!Array.isArray(x)||x.length))stop('WORKER_REFERENCES');
 if(d?.uuid!==databaseId||d.name!==DBNAME)stop('D1_TARGET');
}
async function run({artifact,artifactDigest,raw,mainRevision,token,accountId,freeConfirmed,proveCurrent,fetcher=fetch,clock=Date.now,emit=()=>{}}={}){
 if(accountId!==account||freeConfirmed!==true||typeof proveCurrent!=='function'||!/^[a-f0-9]{40}$/.test(mainRevision||'')||!/^\S{20,500}$/.test(token||''))stop('SCOPE');
 const {fixture:p,bundle}=validateArtifact(artifact,artifactDigest,raw),revision=CANDIDATE;
 const current=async()=>{if(await proveCurrent(mainRevision)!==true)stop('MAIN_CHANGED')};
 const request=async(method,url,body,kind)=>{
  let r,b;try{r=await fetcher(url,{method,redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000)});if(r?.ok!==true||r.redirected!==false)stop('HTTP');b=await r.json()}catch{stop(kind+'_RECONCILE')}
  if(b?.success!==true||(b.errors!==undefined&&!(kind==='WORKER'&&b.errors===null)&&(!Array.isArray(b.errors)||b.errors.length)))stop(kind+'_RECONCILE');
  return b.result;
 };
 const sqlUrl=endpoint+'/d1/database/'+databaseId+'/query';
 let usedRead=0,usedWrite=0;
 const queries=async(body,kind,expected)=>{
  const r=await request('POST',sqlUrl,body,kind);
  if(!Array.isArray(r)||r.length!==expected||r.some(x=>x?.success!==true||!Array.isArray(x.results)))stop(kind+'_ACK_RECONCILE');
  for(const x of r){const a=x.meta?.rows_read,b=x.meta?.rows_written;if(!Number.isSafeInteger(a)||a<0||!Number.isSafeInteger(b)||b<0||!Number.isSafeInteger(usedRead+a)||!Number.isSafeInteger(usedWrite+b))stop(kind+'_METADATA_RECONCILE');usedRead+=a;usedWrite+=b}
  if(usedRead>50000||usedWrite>2000)stop('BUDGET_RECONCILE');
  return r;
 };
 await current();
 const w=await request('GET',endpoint+'/workers/workers/'+workerId,null,'WORKER'),d=await request('GET',endpoint+'/d1/database/'+databaseId,null,'D1');verifyTarget(w,d);
 const quota=await checkQuota({account,token,fetcher,now:clock()});
 if(!quota.withinReserve||quota.rowsRead+50000>=3500000||quota.rowsWritten+2000>=70000)stop('QUOTA_RESERVE');
 const empty=await queries({sql:inventorySql,params:[]},'EMPTY',1);
 if(empty[0].results.length||usedWrite!==0)stop('NOT_EMPTY_RECONCILE');
 await current();
 const now=clock(),at=Date.parse(quota.observedAt);if(!Number.isFinite(at)||now<at||now-at>300000||new Date(now).toISOString().slice(0,10)!==quota.day)stop('STALE_QUOTA');
 emit({kind:'INITIALIZE_INTENT',revision,bodyDigest:p.bodyDigest,inventoryDigest:p.inventoryDigest,statements:p.statements});
 // Exactly one mutation. The first and last SQL guards run inside the
 // batch. Any lost/partial acknowledgment stops; do not repeat this call.
 const ack=await queries(p.body,'INITIALIZE',p.statements);
 if(ack.at(-1).results.length!==1||ack.at(-1).results[0]?.authorized!==1)stop('INITIALIZE_GUARD_RECONCILE');
 const beforePostWrites=usedWrite;
 const post=await queries({batch:[q(inventorySql),p.state]},'POSTIMAGE',2);
 if(usedWrite!==beforePostWrites||inventoryDigest(post[0].results)!==p.inventoryDigest||post[1].results.length!==1||!sameState(post[1].results[0]))stop('POSTIMAGE_RECONCILE');
 await current();
 const result={revision,mainRevision,workerId,databaseId,bodyDigest:p.bodyDigest,inventoryDigest:p.inventoryDigest,statements:p.statements,rowsRead:usedRead,rowsWritten:usedWrite,initialized:true,readbackVerified:true,retryAllowed:false,deploymentAllowed:false};
 emit({kind:'INITIALIZED',...result});
 // Separate deployment step is intentionally not enabled until the exact
 // version/DO migration and post-deploy verification contract is reviewed.
 return result;
}
function assertExecution(e){
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!=='1459765623'||e.GITHUB_ACTOR_ID!=='357278270'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='initialize'||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==e.GITHUB_SHA||e.ZS_ISOLATED_ACCOUNT_ID!==account||e.ZS_ISOLATED_FREE_CONFIRMED!=='true')stop('EXECUTION');
}
if(require.main===module){
 (async()=>{
  const e=process.env;assertExecution(e);
  const raw=fs.readFileSync(e.ZS_ISOLATED_ARTIFACT_PATH),artifact=JSON.parse(raw.toString('utf8'));
  const proveCurrent=async rev=>{try{return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev&&execFileSync('git',['ls-remote','origin','refs/heads/main'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev+'\trefs/heads/main'}catch{return false}};
  const result=await run({artifact,raw,artifactDigest:e.ZS_ISOLATED_ARTIFACT_DIGEST,mainRevision:e.GITHUB_SHA,token:e.ZS_ISOLATED_PROVISION_TOKEN,accountId:e.ZS_ISOLATED_ACCOUNT_ID,freeConfirmed:true,proveCurrent,emit:x=>console.log('ISOLATED_INIT_EVENT '+JSON.stringify(x))});
  console.log('ISOLATED_INIT_RESULT '+JSON.stringify(result));
 })().catch(e=>{const s=String(e?.message||'');console.error(/^(ISOLATED_INIT_|ZS_APP_STAGE_QUOTA_PREFLIGHT_)[A-Z0-9_]+$/.test(s)?s:'ISOLATED_INIT_UNKNOWN_RECONCILE');process.exitCode=1});
}
module.exports={run,validateArtifact,assertExecution,verifyTarget,CANDIDATE,account,workerId,databaseId,stateSql,expectedState};
