'use strict';
// Only the two new resources proven by run 47635757300. No creation,
// deletion, upload, CLI entry or automatic retry. A reviewed main-only
// runner must prove the authorization, shared lock and exact revision.
const path=require('node:path'),crypto=require('node:crypto'),{DatabaseSync}=require('node:sqlite');
const {buildIsolatedFixture,localBatch,NAME,DBNAME,MARK,TABLE}=require('./shared-role-isolated-fixture.cjs');
const {inventorySql,inventoryDigest}=require('./shared-role-stage-package.cjs');
const {checkQuota}=require('./d1-quota-preflight.cjs');
const account='5817f07a73dbb56011012074ce1b11c5',workerId='5d5a776ed15e45bdbff8d7c4ad6d5ca7',databaseId='d8155e91-46bc-4399-9a40-4a4b01065df8';
const endpoint='https://api.cloudflare.com/client/v4/accounts/'+account;
const stop=x=>{throw Error('ISOLATED_INIT_'+x)};
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
const ident=x=>{if(!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(x))stop('IDENTIFIER');return '"'+x+'"'};
const q=(sql,...params)=>({sql,params});
const guard=(c,...p)=>q("SELECT CASE WHEN ("+c+") THEN 1 ELSE json_extract('ISOLATED_INIT_GUARD','$.x') END AS authorized",...p);
function restStatement(x){
 if(typeof x?.sql!=='string'||!Array.isArray(x.params)||x.params.length>100||Buffer.byteLength(x.sql)>100000)stop('STATEMENT');
 if(x.params.some(v=>v!==null&&typeof v!=='string'&&!(typeof v==='number'&&Number.isSafeInteger(v))))stop('PARAM');
 if(x.params.includes(null)){
  // Only trusted fixture INSERTs have nullable literal positions.
  if(!/^INSERT INTO "[A-Za-z_][A-Za-z0-9_]*" \("[A-Za-z_][A-Za-z0-9_]*"(?:,"[A-Za-z_][A-Za-z0-9_]*")*\) VALUES \(\?(?:,\?)*\)$/.test(x.sql)||x.sql.split('?').length-1!==x.params.length)stop('NULL_PARAM');
  let i=0;return {sql:x.sql.replace(/\?/g,()=>x.params[i++]===null?'NULL':'?'),params:x.params.filter(v=>v!==null).map(String)};
 }
 return {sql:x.sql,params:x.params.map(String)};
}
const snapshot=db=>db.prepare(inventorySql).all().map(x=>({...x}));
const counts=(db,objects)=>objects.filter(x=>x.type==='table').map(x=>[x.name,db.prepare('SELECT COUNT(*) n FROM '+ident(x.name)).get().n]);
const allRows=(db,objects)=>objects.filter(x=>x.type==='table').map(x=>[x.name,db.prepare('SELECT * FROM '+ident(x.name)+' ORDER BY rowid').all()]);
const stateSql="SELECT (SELECT COUNT(*) FROM members) AS members, (SELECT COUNT(*) FROM members WHERE member_id='M-iso-owner' AND line_user_id='Uaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' AND active=1 AND is_admin=1) AS owner, (SELECT COUNT(*) FROM members WHERE member_id='M-iso-member' AND line_user_id='Ubbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb' AND active=1 AND is_admin=0) AS member, (SELECT COUNT(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2 AND opening_row_id='ISO-OPEN') AS ready, (SELECT COUNT(*) FROM ledger_rows WHERE row_id='ISO-OPEN' AND balance_yen=0 AND status='confirmed') AS opening, (SELECT COUNT(*) FROM operation_audit) AS audit, (SELECT COUNT(*) FROM "+TABLE+" WHERE marker=? AND revision=?) AS marker, (SELECT COUNT(*) FROM app_shared_role_config)+(SELECT COUNT(*) FROM app_shared_role_state)+(SELECT COUNT(*) FROM app_developer_accounts)+(SELECT COUNT(*) FROM app_liff_sessions) AS credentials";
const expectedState={members:2,owner:1,member:1,ready:1,opening:1,audit:2,marker:1,credentials:0};
const sameState=x=>x&&Object.keys(x).length===Object.keys(expectedState).length&&Object.entries(expectedState).every(([k,v])=>x[k]===v);
async function prepare(root,revision){
 const p=await buildIsolatedFixture(root,{revision}),a=new DatabaseSync(':memory:'),b=new DatabaseSync(':memory:');
 try{
  for(const db of [a,b])db.exec('PRAGMA foreign_keys=ON');
  localBatch(a,p.batch);
  const objects=snapshot(a),expectedCounts=counts(a,objects);
  const state=q(stateSql,MARK,revision);
  if(!sameState(a.prepare(state.sql).get(...state.params)))stop('LOCAL_STATE');
  const batch=[...p.batch,...expectedCounts.map(([n,c])=>guard('(SELECT COUNT(*) FROM '+ident(n)+')=CAST(? AS INTEGER)',c)),guard('EXISTS(SELECT 1 FROM ('+stateSql+') WHERE '+Object.entries(expectedState).map(([k,v])=>ident(k)+'='+v).join(' AND ')+')',...state.params)].map(restStatement);
  const body={batch};
  if(batch.length>1000||Buffer.byteLength(JSON.stringify(body))>900000)stop('BATCH_LIMIT');
  localBatch(b,batch);
  if(inventoryDigest(snapshot(b))!==p.inventoryDigest||hash(allRows(a,objects))!==hash(allRows(b,objects))||!sameState(b.prepare(state.sql).get(...state.params))||b.prepare('PRAGMA foreign_key_check').all().length)stop('REST_REPLAY');
  return {body,bodyDigest:hash(body),inventoryDigest:p.inventoryDigest,statements:batch.length,counts:expectedCounts,state,revision};
 }finally{a.close();b.close()}
}
function verifyTarget(w,d){
 if(w?.id!==workerId||w.name!==NAME||w.deployed_on!==null||w.logpush!==false||w.observability?.enabled!==false||w.observability?.logs?.enabled!==false||w.observability?.traces?.enabled!==false||w.subdomain?.enabled!==false||w.subdomain?.previews_enabled!==false||!Array.isArray(w.tail_consumers)||w.tail_consumers.length||JSON.stringify(w.tags)!==JSON.stringify(['zs-shared-role-isolated-20261206']))stop('WORKER_TARGET');
 const refs=w.references;if(!refs||Object.keys(refs).sort().join(',')!=='dispatch_namespace_outbounds,domains,durable_objects,queues,workers'||Object.values(refs).some(x=>!Array.isArray(x)||x.length))stop('WORKER_REFERENCES');
 if(d?.uuid!==databaseId||d.name!==DBNAME)stop('D1_TARGET');
}
async function initialize({root,revision,token,accountId,freeConfirmed,proveCurrent,fetcher=fetch,clock=Date.now,emit=()=>{}}={}){
 if(accountId!==account||freeConfirmed!==true||typeof proveCurrent!=='function'||!/^[a-f0-9]{40}$/.test(revision||'')||!/^\S{20,500}$/.test(token||''))stop('SCOPE');
 const p=await prepare(root,revision);
 const current=async()=>{if(await proveCurrent(revision)!==true)stop('MAIN_CHANGED')};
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
 const now=clock(),at=Date.parse(quota.observedAt);if(now<at||now-at>300000||new Date(now).toISOString().slice(0,10)!==quota.day)stop('STALE_QUOTA');
 emit({kind:'INITIALIZE_INTENT',revision,bodyDigest:p.bodyDigest,inventoryDigest:p.inventoryDigest,statements:p.statements});
 // Exactly one mutation. The first and last SQL guards run inside the
 // batch. Any lost/partial acknowledgment stops; do not repeat this call.
 const ack=await queries(p.body,'INITIALIZE',p.statements);
 if(ack.at(-1).results.length!==1||ack.at(-1).results[0]?.authorized!==1)stop('INITIALIZE_GUARD_RECONCILE');
 const beforePostWrites=usedWrite;
 const post=await queries({batch:[q(inventorySql),p.state]},'POSTIMAGE',2);
 if(usedWrite!==beforePostWrites||inventoryDigest(post[0].results)!==p.inventoryDigest||post[1].results.length!==1||!sameState(post[1].results[0]))stop('POSTIMAGE_RECONCILE');
 await current();
 return {revision,workerId,databaseId,bodyDigest:p.bodyDigest,inventoryDigest:p.inventoryDigest,statements:p.statements,rowsRead:usedRead,rowsWritten:usedWrite,initialized:true,readbackVerified:true,retryAllowed:false,deploymentAllowed:false};
}
module.exports={prepare,initialize,restStatement,verifyTarget,account,workerId,databaseId,stateSql,expectedState};
