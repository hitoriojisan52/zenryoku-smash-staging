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
const {checkWorkerAnalytics}=require('./shared-worker-analytics.cjs');
const account='5817f07a73dbb56011012074ce1b11c5',workerId='5d5a776ed15e45bdbff8d7c4ad6d5ca7',databaseId='d8155e91-46bc-4399-9a40-4a4b01065df8';
const endpoint='https://api.cloudflare.com/client/v4/accounts/'+account;
const stop=x=>{throw Error('ISOLATED_INIT_'+x)};
const dispatchPermits=new WeakSet(),limitedPermits=new WeakSet();
const RECOVERY_APPROVAL='7462365924',FAILED_RUN=47680486976,FAILED_REVISION='1866ed1a1b3159f938e9d3450c69bb5f6fd63b73';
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
function validateArtifact(a,expectedFileDigest,raw,candidate=CANDIDATE,httpsOrigin=null){
 if(!/^[a-f0-9]{40}$/.test(candidate)||httpsOrigin!==null&&(!/^https:\/\/zenryoku-smash-shared-role-isolated\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev$/.test(httpsOrigin)))stop('ARTIFACT_SCOPE');
 if(!Buffer.isBuffer(raw)||raw.length>6*1024*1024||!hex64(expectedFileDigest)||sha(raw)!==expectedFileDigest||!exact(a,'revision,fixture,bundle')||a.revision!==candidate)stop('ARTIFACT');
 const p=a.fixture,b=a.bundle;
 if(!exact(p,'body,bodyDigest,inventoryDigest,statements,counts,state,revision')||p.revision!==candidate||!hex64(p.inventoryDigest)||!exact(p.body,'batch')||!Array.isArray(p.body.batch)||p.statements!==p.body.batch.length||p.statements<2||p.statements>1000||Buffer.byteLength(JSON.stringify(p.body))>900000||hash(p.body)!==p.bodyDigest||!Array.isArray(p.counts)||!exact(p.state,'sql,params')||p.state.sql!==stateSql||JSON.stringify(p.state.params)!==JSON.stringify([MARK,candidate]))stop('FIXTURE');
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
 if(!exact(b,'source,digest,revision')||b.revision!==candidate||typeof b.source!=='string'||!b.source.includes(candidate)||!b.source.includes(cls)||!b.source.includes(MARK)||sha(b.source)!==b.digest||require('node:zlib').gzipSync(b.source).length>=3*1024*1024)stop('BUNDLE');
 if(httpsOrigin!==null&&(!b.source.includes(httpsOrigin)||!b.source.includes('ISOLATED_HTTPS_WINDOW')||!b.source.includes('x-zs-isolated-https')||b.source.includes('SharedRoleIsolatedWorkflow')))stop('HTTPS_ARTIFACT');
 return a;
}
// Only the reproducible GEN197/200 Workflow bundle is eligible for live use.
const ORIGINAL_DIGEST='ae06caffbc10bde893e5a8873f23d10022c16569f4a1ac18d6cfb284d4b9eb00';
const WORKFLOW_DIGEST='b5885913c9f8bbdfc12bc11eeb6e6f4735d6b689f451fd86c9f358b370320d60';
function validateWorkflowBundle(raw,digest,original){
 if(!Buffer.isBuffer(raw)||raw.length>6*1024*1024||!hex64(digest)||sha(raw)!==digest||original?.digest!==ORIGINAL_DIGEST)stop('WORKFLOW_ARTIFACT');
 let b;try{b=JSON.parse(raw.toString('utf8'))}catch{stop('WORKFLOW_ARTIFACT')}
 if(!exact(b,'revision,originalDigest,source,digest')||b.revision!==CANDIDATE||b.originalDigest!==original.digest||b.digest!==WORKFLOW_DIGEST||typeof b.source!=='string'||sha(b.source)!==b.digest||!b.source.includes(CANDIDATE)||!b.source.includes('SharedRoleIsolatedWorkflow')||!b.source.includes(cls)||require('node:zlib').gzipSync(b.source).length>=3*1024*1024)stop('WORKFLOW_ARTIFACT');
 return {source:b.source,digest:b.digest,revision:b.revision};
}
function verifyTarget(w,d,deployed=false,routeEnabled=false){
 if(w?.id!==workerId||w.name!==NAME||(deployed?!Number.isFinite(Date.parse(w.deployed_on)):w.deployed_on!==null)||w.logpush!==false||w.observability?.enabled!==false||w.observability?.logs?.enabled!==false||w.observability?.traces?.enabled!==false||w.subdomain?.enabled!==routeEnabled||w.subdomain?.previews_enabled!==false||!Array.isArray(w.tail_consumers)||w.tail_consumers.length||JSON.stringify(w.tags)!==JSON.stringify(['zs-shared-role-isolated-20261206']))stop('WORKER_TARGET');
 const refs=w.references;if(!refs||Object.keys(refs).sort().join(',')!=='dispatch_namespace_outbounds,domains,durable_objects,queues,workers'||Object.values(refs).some(x=>!Array.isArray(x)||x.length))stop('WORKER_REFERENCES');
 if(d?.uuid!==databaseId||d.name!==DBNAME)stop('D1_TARGET');
}
const versionUrl=endpoint+'/workers/workers/'+workerId+'/versions';
const workerUrl=endpoint+'/workers/workers/'+workerId;
const dbUrl=endpoint+'/d1/database/'+databaseId;
const deploymentUrl=endpoint+'/workers/scripts/'+NAME+'/deployments';
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(x);
const namespaceOk=x=>typeof x==='string'&&(/^[a-f0-9]{32}$/.test(x)||uuid(x));
function makeVersion(bundle,secrets,{revision=CANDIDATE,window=null}={}){
 if(!exact(secrets,secretNames.join(','))||secretNames.some(k=>!hex64(secrets[k]))||new Set(Object.values(secrets)).size!==secretNames.length)stop('SECRET_SCOPE');
 if(!/^[a-f0-9]{40}$/.test(revision)||window!==null&&(typeof window!=='string'||!/^\d{13}:\d{13}$/.test(window)||Number(window.slice(14))-Number(window.slice(0,13))!==120000))stop('HTTPS_VERSION_SCOPE');
 return {main_module:'worker.mjs',compatibility_date:'2026-11-24',annotations:{'workers/tag':'isolated-'+revision,'workers/message':'Private fictional role validation '+revision},modules:[{name:'worker.mjs',content_type:'application/javascript+module',content_base64:Buffer.from(bundle.source,'utf8').toString('base64')}],bindings:[{name:'ISOLATED_DB',type:'d1',database_id:databaseId},{name:'ISOLATED_REVISION',type:'plain_text',text:revision},{name:'SHARED_CREDENTIAL_SCOPE',type:'plain_text',text:scope},{name:'SHARED_CREDENTIAL_OBJECT',type:'durable_object_namespace',class_name:cls},...secretNames.map(name=>({name,type:'secret_text',text:secrets[name]})),...(window===null?[]:[{name:'ISOLATED_HTTPS_WINDOW',type:'plain_text',text:window}])],migrations:{new_tag:tag,new_sqlite_classes:[cls]}};
}
function verifyVersion(v,id,bundle,{revision=CANDIDATE,window=null}={}){
 if(!uuid(id)||v?.id!==id||v.number!==1||v.main_module!=='worker.mjs'||v.compatibility_date!=='2026-11-24'||v.migration_tag!==tag||!Array.isArray(v.urls)||v.urls.length||v.assets!=null||v.containers!=null&&(!Array.isArray(v.containers)||v.containers.length)||!Array.isArray(v.modules)||v.modules.length!==1||v.modules[0]?.name!=='worker.mjs'||v.modules[0]?.content_type!=='application/javascript+module'||v.modules[0]?.content_base64!==Buffer.from(bundle.source,'utf8').toString('base64'))stop('VERSION_READBACK_RECONCILE');
 const b=v.bindings;
 const names=['ISOLATED_DB','ISOLATED_REVISION','SHARED_CREDENTIAL_SCOPE','SHARED_CREDENTIAL_OBJECT',...secretNames,...(window===null?[]:['ISOLATED_HTTPS_WINDOW'])];
 if(!Array.isArray(b)||b.length!==names.length||new Set(b.map(x=>x?.name)).size!==names.length||names.some(n=>!b.some(x=>x?.name===n)))stop('BINDINGS_RECONCILE');
 for(const x of b){
  if(x.name==='ISOLATED_DB'){if(x.type!=='d1'||x.database_id!==databaseId||(x.id!=null&&x.id!==databaseId))stop('D1_BINDING_RECONCILE');}
  else if(x.name==='ISOLATED_REVISION'||x.name==='SHARED_CREDENTIAL_SCOPE'){if(x.type!=='plain_text'||x.text!==(x.name==='ISOLATED_REVISION'?revision:scope))stop('TEXT_BINDING_RECONCILE');}
  else if(x.name==='ISOLATED_HTTPS_WINDOW'){if(window===null||x.type!=='plain_text'||x.text!==window)stop('HTTPS_WINDOW_RECONCILE');}
  else if(x.name==='SHARED_CREDENTIAL_OBJECT'){if(x.type!=='durable_object_namespace'||x.class_name!==cls||x.script_name!=null&&x.script_name!==NAME||x.environment!=null||x.dispatch_namespace!=null)stop('DO_BINDING_RECONCILE');}
  else if(x.type!=='secret_text')stop('SECRET_BINDING_RECONCILE');
 }
 return {version:id,bundleDigest:bundle.digest,bindingNamesMatched:true,secretValuesVerified:false};
}
function verifyDeployment(rows,id){
 // The legacy GET is read-only and is tied to the immutable worker ID
 // by verified name/ID metadata on both sides. No name-addressed writes.
 if(!rows||!Array.isArray(rows.deployments)||rows.deployments.length!==1||!Array.isArray(rows.deployments[0]?.versions)||rows.deployments[0].versions.length!==1||rows.deployments[0].versions[0]?.version_id!==id||rows.deployments[0].versions[0]?.percentage!==100)stop('ACTIVE_VERSION_RECONCILE');
}
function verifyNamespace(rows){
 if(!Array.isArray(rows)||rows.length>1000)stop('DO_INVENTORY_RECONCILE');
 const own=rows.filter(x=>x?.script===NAME);
 if(own.length!==1||own[0].class!==cls||own[0].use_sqlite!==true||!namespaceOk(own[0].id))stop('DO_NAMESPACE_RECONCILE');
 return own[0].id;
}
async function run({artifact,artifactDigest,raw,mainRevision,token,accountId,freeConfirmed,proveCurrent,runtime,workflowRaw,workflowDigest,dispatchPermit,limitedHttps,limitedPermit,fetcher=fetch,clock=Date.now,emit=()=>{}}={}){
 if(accountId!==account||freeConfirmed!==true||typeof proveCurrent!=='function'||!/^[a-f0-9]{40}$/.test(mainRevision||'')||!/^\S{20,500}$/.test(token||''))stop('SCOPE');
 // The CLI must not perform initialization/deployment alone. A trusted
 // reviewed same-run remote driver and a positive resource-budget proof
 // are required for real transport. Existing offline mocks may omit them.
 const workflowMode=workflowRaw!==undefined,limited=limitedHttps!==undefined;
 if((!workflowMode&&!limited||runtime)&&fetcher===fetch)stop('RUNTIME_UNAVAILABLE');
 if(limited&&(runtime||workflowMode||!exact(limitedHttps,'revision,origin,fetcher')||!/^[a-f0-9]{40}$/.test(limitedHttps.revision||'')||!/^https:\/\/zenryoku-smash-shared-role-isolated\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev$/.test(limitedHttps.origin||'')||typeof limitedHttps.fetcher!=='function'))stop('HTTPS_SCOPE');
 const approvedLimited=limited&&limitedPermit&&limitedPermits.delete(limitedPermit)&&limitedPermit.approval==='7478415415'&&limitedPermit.mainRevision===mainRevision&&limitedPermit.candidate===limitedHttps.revision;
 if(limited&&fetcher===fetch&&(!approvedLimited||limitedHttps.fetcher!==fetch))stop('HTTPS_DISPATCH_PROOF');
 const recoveryFirstUse=!!dispatchPermit&&dispatchPermits.delete(dispatchPermit)&&dispatchPermit.recoveryApproval===RECOVERY_APPROVAL&&dispatchPermit.revision===mainRevision;
 if(fetcher===fetch&&!recoveryFirstUse&&!approvedLimited)stop('DISPATCH_PROOF');
 if(workflowMode&&runtime)stop('RUNTIME_SCOPE');
 if(runtime&&(!exact(runtime,'getPlatformProxy,proveBudget')||typeof runtime.getPlatformProxy!=='function'||typeof runtime.proveBudget!=='function'))stop('RUNTIME_SCOPE');
 const budget=async phase=>{if(runtime&&await runtime.proveBudget({phase,account,workerId,databaseId,maxCalls:40})!==true)stop('RUNTIME_BUDGET');};
 const {observe:observeDo,createFence}=require('./shared-role-isolated-first-use.cjs');
 const firstUse=runtime||workflowMode||limited?createFence({clock}):null;
 const revision=limited?limitedHttps.revision:CANDIDATE;
 const {fixture:p,bundle:originalBundle}=validateArtifact(artifact,artifactDigest,raw,revision,limited?limitedHttps.origin:null);
 const bundle=workflowMode?validateWorkflowBundle(workflowRaw,workflowDigest,originalBundle):originalBundle;
 let baseline,permit;
 const current=async()=>{if(await proveCurrent(mainRevision)!==true)stop('MAIN_CHANGED')};
 const request=async(method,url,body,kind)=>{
  let r,b;try{r=await fetcher(url,{method,redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json',...(body?{'content-type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(25000)});if(limited&&(r?.status===429||r?.headers?.get('retry-after')!=null))stop('HTTPS_RATE_LIMIT');if(limited&&[401,403].includes(r?.status))stop('HTTPS_ACCESS_DENIED');if(r?.ok!==true||r.redirected!==false)stop('HTTP');b=await r.json()}catch(e){if(limited&&['ISOLATED_INIT_HTTPS_RATE_LIMIT','ISOLATED_INIT_HTTPS_ACCESS_DENIED'].includes(e?.message))throw e;stop(kind+'_RECONCILE')}
  if(b?.success!==true||(b.errors!==undefined&&!(kind==='WORKER'&&b.errors===null)&&(!Array.isArray(b.errors)||b.errors.length)))stop(kind+'_RECONCILE');
  if(url.endsWith('?page=1&per_page=100')){
   const i=b.result_info;
   if(!Array.isArray(b.result)||!i||i.page!==1||i.per_page!==100||i.count!==b.result.length||i.total_count!==b.result.length||b.result.length>100)stop(kind+'_PAGINATION_RECONCILE');
  }
  return b.result;
 };
 const nsUrl=endpoint+'/workers/durable_objects/namespaces?page=1&per_page=100';
 const namespacesNow=()=>request('GET',nsUrl,null,'WORKER');
 const observe=()=>observeDo({account,token,fetcher,clock});
 const sqlUrl=endpoint+'/d1/database/'+databaseId+'/query';
 let usedRead=0,usedWrite=0;
 const queries=async(body,kind,expected)=>{
  const r=await request('POST',sqlUrl,body,kind);
  if(!Array.isArray(r)||r.length!==expected||r.some(x=>x?.success!==true||!Array.isArray(x.results)))stop(kind+'_ACK_RECONCILE');
  for(const x of r){const a=x.meta?.rows_read,b=x.meta?.rows_written;if(!Number.isSafeInteger(a)||a<0||!Number.isSafeInteger(b)||b<0||!Number.isSafeInteger(usedRead+a)||!Number.isSafeInteger(usedWrite+b))stop(kind+'_METADATA_RECONCILE');usedRead+=a;usedWrite+=b}
  if(usedRead>50000||usedWrite>2000)stop('BUDGET_RECONCILE');
  return r;
 };
 await current();await budget('before-mutation');
 if(workflowMode){
  const {audit}=require('./shared-role-isolated-runtime-audit.cjs');
  const {observeWorkflow}=require('./shared-role-isolated-workflow-readiness.cjs');
  const {createPermit}=require('./shared-role-isolated-workflow-first-use.cjs');
  const options={account,token,fetcher,clock};
  baseline=await audit(options);
  emit({kind:'PREFLIGHT_AUDIT',targetPrivateUndeployed:baseline.targetPrivateUndeployed,d1:baseline.d1?.state??(baseline.d1?.withinReserve===true?'WITHIN_RESERVE':'NOT_PROVEN'),worker:baseline.worker?.state,doInvocations:baseline.doInvocations?.state,doPeriodic:baseline.doPeriodic?.state,doStorage:baseline.doStorage?.state});
  const observation=await observeWorkflow({...options,firstUseServiceUnavailable:true,recoveryFirstUse});
  emit({kind:'PREFLIGHT_MEASUREMENT',recoveryFirstUse,stepsState:observation.steps?.state,causes:observation.steps?.causes,providerCodes:observation.steps?.providerCodes,measurementMissingAccepted:observation.steps?.measurementMissingAccepted===true,billingState:observation.billing?.state,workflowInventory:observation.workflows?.state,namespaceInventory:observation.namespaces?.state});
  permit=createPermit({clock,recoveryFirstUse})({account,freeConfirmed,baseline,workflow:observation});
  emit({kind:'WORKFLOW_FIRST_USE_PROOF',...permit});await current();
 }
 const w=await request('GET',workerUrl,null,'WORKER'),d=await request('GET',dbUrl,null,'D1');verifyTarget(w,d);
 const versions=await request('GET',versionUrl+'?page=1&per_page=100',null,'WORKER');
 if(!Array.isArray(versions)||versions.length!==0)stop('VERSION_EXISTS_RECONCILE');
 if(limited){const d=await request('GET',endpoint+'/workers/subdomain',null,'WORKER');if(typeof d?.subdomain!=='string'||limitedHttps.origin!=='https://'+NAME+'.'+d.subdomain+'.workers.dev')stop('HTTPS_ORIGIN');}
 const quota=workflowMode?baseline.d1:await checkQuota({account,token,fetcher,now:clock()});
 if(!quota.withinReserve||quota.rowsRead+50000>=3500000||quota.rowsWritten+2000>=70000)stop('QUOTA_RESERVE');
 const wq=workflowMode?baseline.worker:await checkWorkerAnalytics({account,token,fetcher,now:clock()});
 if(wq.state!=='MEASURED_ESTIMATE'||!Number.isSafeInteger(wq.requests)||wq.requests<0||wq.requests+100>=70000)stop('WORKER_QUOTA');
 const fresh=()=>{const now=clock(),at=Date.parse(quota.observedAt),wt=Date.parse(wq.periodEnd);if(!Number.isFinite(at)||!Number.isFinite(wt)||now<at||now<wt||now-at>300000||now-wt>300000||new Date(now).toISOString().slice(0,10)!==quota.day||new Date(wt).toISOString().slice(0,10)!==quota.day)stop('STALE_QUOTA')};
 const empty=await queries({sql:inventorySql,params:[]},'EMPTY',1);
 if(empty[0].results.length||usedWrite!==0)stop('NOT_EMPTY_RECONCILE');
 await current();
 if(firstUse){const observation=workflowMode?{account,day:baseline.day,observedAt:baseline.observedAt,states:{invocations:baseline.doInvocations.state,periodic:baseline.doPeriodic.state,storage:baseline.doStorage.state}}:await observe();const rows=await namespacesNow();const proof=firstUse.begin(observation,rows);emit({kind:'FIRST_USE_PROOF',...proof});}
 await current();fresh();
 if(firstUse){
  // REST batch rollback is not independently established by the Worker binding
  // guarantee. Prove on the fixed, empty fictional D1 before loading its schema.
  // Deliberate CHECK failure must be acknowledged and the entire schema still empty.
  const probeName='zs_isolated_rollback_probe',guardName='zs_isolated_rollback_guard';
  const probe={batch:[q('CREATE TABLE '+probeName+' (n INTEGER NOT NULL CONSTRAINT '+guardName+' CHECK(n=1))'),q('INSERT INTO '+probeName+' (n) VALUES (1)'),q('INSERT INTO '+probeName+' (n) VALUES (0)')]};
  emit({kind:'ROLLBACK_PROBE_INTENT',revision});
  let r,b;try{
   r=await fetcher(sqlUrl,{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json','content-type':'application/json'},body:JSON.stringify(probe),signal:AbortSignal.timeout(25000)});
   if(r.redirected!==false||![200,400].includes(r.status))stop('ROLLBACK_PROBE_RECONCILE');
   b=await r.json();
  }catch{stop('ROLLBACK_PROBE_RECONCILE')}
  // No generic transport failure may be mistaken for the intended constraint.
  if(b?.success!==false||!Array.isArray(b.errors)||b.errors.length!==1||b.errors[0]?.code!==7500||typeof b.errors[0]?.message!=='string'||!b.errors[0].message.includes('CHECK constraint failed: '+guardName))stop('ROLLBACK_PROBE_RECONCILE');
  const emptyAfter=await queries(q(inventorySql),'ROLLBACK_POSTIMAGE',1);
  if(emptyAfter[0].results.length||usedWrite!==0)stop('ROLLBACK_POSTIMAGE_RECONCILE');
  // Even rolled-back writes can consume quota. Retain the existing 2,000-row
  // estimate for the full operation and the 50,000-row read reserve.
  emit({kind:'ROLLBACK_PROBE_VERIFIED',revision,emptySchema:true});
  await current();fresh();
 }
 emit({kind:'INITIALIZE_INTENT',revision,bodyDigest:p.bodyDigest,inventoryDigest:p.inventoryDigest,statements:p.statements});
 // Exactly one fixture initialization. The first and last SQL guards run inside the
 // batch. Any lost/partial acknowledgment stops; do not repeat this call.
 const ack=await queries(p.body,'INITIALIZE',p.statements);
 if(ack.at(-1).results.length!==1||ack.at(-1).results[0]?.authorized!==1)stop('INITIALIZE_GUARD_RECONCILE');
 const beforePostWrites=usedWrite;
 const post=await queries({batch:[q(inventorySql),p.state]},'POSTIMAGE',2);
 if(usedWrite!==beforePostWrites||inventoryDigest(post[0].results)!==p.inventoryDigest||post[1].results.length!==1||!sameState(post[1].results[0]))stop('POSTIMAGE_RECONCILE');
 await current();
 const result={revision,mainRevision,workerId,databaseId,bodyDigest:p.bodyDigest,inventoryDigest:p.inventoryDigest,statements:p.statements,rowsRead:usedRead,rowsWritten:usedWrite,initialized:true,readbackVerified:true,retryAllowed:false,deploymentAllowed:false};
 emit({kind:'INITIALIZED',...result});
 // After the independently verified initial state, check again that the
 // target has never been deployed. A partial success never repeats SQL.
 fresh();const before=await request('GET',workerUrl,null,'WORKER');verifyTarget(before,d);
 const again=await request('GET',versionUrl+'?page=1&per_page=100',null,'WORKER');
 if(!Array.isArray(again)||again.length)stop('VERSION_EXISTS_RECONCILE');
 // New, independent, fixture-only secrets. Values stay in memory, never
 // logged, persisted to artifact, or reused from the provisioning token.
 const secrets=Object.fromEntries(secretNames.map(k=>[k,crypto.randomBytes(32).toString('hex')]));
 if(firstUse)firstUse.beforeDeploy(await namespacesNow());
 await current();fresh();
 const at=clock(),window=limited?at+':'+(at+120000):null;
 const body=makeVersion(bundle,secrets,{revision,window});
 emit({kind:'DEPLOY_INTENT',revision,bundleDigest:bundle.digest,workerId,databaseId});
 // Official Workers ID endpoint with deploy=true applies the new SQLite
 // migration and first 100% version in one call; no staged inherit/retry.
 const versionAck=await request('POST',versionUrl+'?deploy=true',body,'WORKER');
 if(!uuid(versionAck?.id))stop('DEPLOY_ACK_RECONCILE');
 const id=versionAck.id;emit({kind:'VERSION_ACK',version:id});
 const v=await request('GET',versionUrl+'/'+id+'?include=modules',null,'WORKER');
 const proof=verifyVersion(v,id,bundle,{revision,window});
 const active=await request('GET',deploymentUrl,null,'WORKER');verifyDeployment(active,id);
 const namespaces=await namespacesNow();
 const namespaceId=verifyNamespace(namespaces);
 const nsBinding=v.bindings.find(x=>x.name==='SHARED_CREDENTIAL_OBJECT');
 if(nsBinding.namespace_id!=null&&nsBinding.namespace_id!==namespaceId)stop('DO_ID_RECONCILE');
 const after=await request('GET',workerUrl,null,'WORKER');verifyTarget(after,d,true);
 await current();
 // The only secret transferred to the fixed scenario is the newly
 // generated fixture gate. The other four secrets stay inside this run.
 const deployedProof={...result,...proof,namespaceId,privateSurfaceVerified:true,activeVersionVerified:true,sqliteNamespaceVerified:true,deployed:true,runtimeInvocationVerified:false,deploymentAllowed:false};
 if(!runtime&&!workflowMode&&!limited)return deployedProof; // offline transport regression only
 await budget('before-invocation');fresh();
 firstUse.beforeInvocation(await namespacesNow(),namespaceId);
 const {runFixedAndVerify,runtimePostimageSql}=require('./shared-role-isolated-fixed-scenario.cjs');
 const proveTarget=async(routeEnabled=false)=>{
  await current();fresh();
  const target=await request('GET',workerUrl,null,'WORKER'),database=await request('GET',dbUrl,null,'D1');
  verifyTarget(target,database,true,routeEnabled===true);
  verifyDeployment(await request('GET',deploymentUrl,null,'WORKER'),id);
  return true;
 };
 const readPostimage=async sql=>{
  if(sql!==runtimePostimageSql)stop('RUNTIME_SQL_SCOPE');
  const before=usedWrite;
  const rows=await queries(q(sql),'RUNTIME_POSTIMAGE',1);
  if(usedWrite!==before||rows[0].results.length!==1)stop('RUNTIME_POSTIMAGE_RECONCILE');
  return rows[0].results[0];
 };
 if(limited){
  const {withLimitedHttpsTransport,createLimitedHttpsRoute}=require('./shared-role-isolated-private-transport.cjs');
  const {verifyRuntimePostimage}=require('./shared-role-isolated-scenario-core.cjs');
  const route=createLimitedHttpsRoute({request:(method,url,body)=>request(method,url,body,'WORKER'),clock,emit,proveActive:async target=>{
   if(target?.window!==window)stop('HTTPS_WINDOW_RECONCILE');
   await current();fresh();verifyDeployment(await request('GET',deploymentUrl,null,'WORKER'),id);return true;
  }});
  emit({kind:'HTTPS_RUNTIME_INTENT',revision,version:id,maxCalls:40});
  const validated=await route({window,run:()=>withLimitedHttpsTransport({fetcher:limitedHttps.fetcher,gate:secrets.ISOLATED_GATE_KEY,origin:limitedHttps.origin,revision,window,clock,proveTarget:()=>proveTarget(true)})});
  if(validated.routeClosedVerified!==true||!await proveTarget())stop('HTTPS_CLOSE_RECONCILE');
  if(validated.calls!==34||validated.counters?.[200]!==23||validated.counters?.[403]!==7||validated.counters?.[404]!==1||validated.counters?.[409]!==2||validated.counters?.[429]!==1||validated.checks?.length!==11)stop('HTTPS_COUNTERS');
  const postimageVerified=verifyRuntimePostimage(await readPostimage(runtimePostimageSql));
  const usage=firstUse.finish({...validated,postimageVerified},await observe());await current();fresh();
  emit({kind:'HTTPS_RUNTIME_VERIFIED',calls:validated.calls,checks:validated.checks.length,postimageVerified,routeClosedVerified:true,...usage});
  return {...deployedProof,runtimeInvocationVerified:true,runtimePostimageVerified:true,runtimeCalls:validated.calls,routeClosedVerified:true,rowsRead:usedRead,rowsWritten:usedWrite,...usage};
 }
 if(workflowMode){
  const {createDriver}=require('./shared-role-isolated-workflow-first-use.cjs');
  const {DDL,ARM,READ,INSTANCE,REVISION,WINDOW_MS}=require('./shared-role-isolated-workflow-engine.cjs');
  const {verifyRuntimePostimage}=require('./shared-role-isolated-scenario-core.cjs');
  const matches=(row,deadline,state,step)=>row&&exact(row,'instance_id,revision,deadline_ms,next_step,state')&&row.instance_id===INSTANCE&&row.revision===REVISION&&row.deadline_ms===deadline&&row.state===state&&row.next_step===step;
  const readFence=async()=>{const before=usedWrite,r=await queries(q(READ),'WORKFLOW_FENCE_READ',1);if(usedWrite!==before||r[0].results.length!==1)stop('WORKFLOW_FENCE_READ');return r[0].results[0]};
  const arm=async({instanceId,revision:rev,deadline})=>{
   await current();fresh();
   if(instanceId!==INSTANCE||rev!==REVISION||!Number.isSafeInteger(deadline)||deadline<=clock()||deadline-clock()>WINDOW_MS)stop('WORKFLOW_ARM_SCOPE');
   await queries({batch:[q(DDL),q(ARM,INSTANCE,REVISION,String(deadline))]},'WORKFLOW_ARM',2);
   if(!matches(await readFence(),deadline,'armed',0))stop('WORKFLOW_ARM_READBACK');
   return true;
  };
  const readFinal=async({instanceId,revision:rev,deadline})=>{
   if(instanceId!==INSTANCE||rev!==REVISION||!matches(await readFence(),deadline,'completed',35))stop('WORKFLOW_FENCE_POSTIMAGE');
   return verifyRuntimePostimage(await readPostimage(runtimePostimageSql));
  };
  const driver=createDriver({request:(method,url,body)=>request(method,url,body,'WORKFLOW'),proveTarget,arm,readPostimage:readFinal,clock});
  emit({kind:'WORKFLOW_INTENT',revision,version:id,maxCalls:40,maxSteps:100});
  let validated;try{validated=await driver(permit)}catch{stop('WORKFLOW_RECONCILE')}
  const usage=firstUse.finish(validated,await observe());await current();fresh();
  emit({kind:'WORKFLOW_VERIFIED',calls:validated.calls,steps:validated.steps,checks:validated.checks,postimageVerified:true,...usage});
  return {...deployedProof,runtimeInvocationVerified:true,runtimePostimageVerified:true,runtimeCalls:validated.calls,workflowSteps:validated.steps,workflowInstance:validated.instanceId,rowsRead:usedRead,rowsWritten:usedWrite,...usage,additionalUseAllowed:false};
 }
 emit({kind:'RUNTIME_INTENT',revision,version:id,maxCalls:40});
 let validated;
 try{
  validated=await runFixedAndVerify({getPlatformProxy:runtime.getPlatformProxy,gate:secrets.ISOLATED_GATE_KEY,proveTarget,readPostimage});
 }catch{stop('RUNTIME_RECONCILE');}
 await current();fresh();
 // Never treat an empty post-run analytics result as zero or allow a second use.
 const usage=firstUse.finish(validated,await observe());
 await current();fresh();
 emit({kind:'RUNTIME_VERIFIED',calls:validated.calls,checks:validated.checks.length,postimageVerified:true,...usage});
 return {...deployedProof,runtimeInvocationVerified:true,runtimePostimageVerified:true,runtimeCalls:validated.calls,rowsRead:usedRead,rowsWritten:usedWrite,...usage};
}
function assertExecution(e){
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!=='1459765623'||e.GITHUB_ACTOR_ID!=='357278270'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_JOB!=='initialize'||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==e.GITHUB_SHA||e.ZS_ISOLATED_ACCOUNT_ID!==account||e.ZS_ISOLATED_FREE_CONFIRMED!=='true')stop('EXECUTION');
}
// A fresh workflow_dispatch is not the same as a rerun of one run.
// Require the complete single-dispatch history before reading any Cloudflare
// credentials or making any provider calls. A deleted/lagging GitHub history
// is not independently provable; the fixed resource and D1 fences remain.
// Fixed issue record independent of deletable Actions history. The operator
// reserves a unique workflow run number before dispatch, then binds its actual
// run ID once. Neither a pending record nor a missing history is permission.
const RECOVERY_RECORD=7463024740;
function recoveryRecordBody(state,revision,number,runId){
 return 'ZS_ISOLATED_RECOVERY_V1\napproval='+RECOVERY_APPROVAL+'\nstate='+state+'\nrevision='+revision+'\nrunNumber='+number+(state==='BOUND'?'\nrunId='+runId:'');
}
async function verifyRecoveryRecord(e,fetcher=fetch,{wait}={}){
 const number=Number(e.GITHUB_RUN_NUMBER),runId=Number(e.GITHUB_RUN_ID),revision=e.GITHUB_SHA;
 const canonical=(s,n)=>typeof s==='string'&&/^[1-9][0-9]*$/.test(s)&&Number.isSafeInteger(n)&&n>0&&String(n)===s;
 if(e.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!=='1459765623'||e.GITHUB_ACTOR_ID!=='357278270'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||!['artifact','initialize'].includes(e.GITHUB_JOB)||e.GITHUB_WORKFLOW_REF!==REPO+'/'+WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==revision||typeof revision!=='string'||!(/^[a-f0-9]{40}$/.test(revision))||!canonical(e.GITHUB_RUN_NUMBER,number)||!canonical(e.GITHUB_RUN_ID,runId)||runId===FAILED_RUN)stop('RECOVERY_RECORD_SCOPE');
 if(wait!==undefined&&(e.GITHUB_JOB!=='artifact'||typeof wait!=='function'))stop('RECOVERY_RECORD_SCOPE');
 const root='https://api.github.com/repos/'+REPO+'/issues/';
 for(let i=0;i<3;i++){
  let r,b;try{
   // Public repository. Send neither a GitHub token nor a provider token.
   r=await fetcher(root+'comments/'+RECOVERY_RECORD,{method:'GET',redirect:'error',cache:'no-store',headers:{accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
   if(r?.ok!==true||r.redirected!==false)stop('RECOVERY_RECORD_READ');
   b=await r.json();
  }catch{stop('RECOVERY_RECORD_READ')}
  if(b?.id!==RECOVERY_RECORD||b.user?.id!==357278270||b.issue_url!==root+'517'||typeof b.body!=='string')stop('RECOVERY_RECORD_IDENTITY');
  if(b.body===recoveryRecordBody('BOUND',revision,number,runId))return true;
  // Wait only for exact reserved run in the credential-free artifact job.
  if(wait&&i<2&&b.body===recoveryRecordBody('RESERVED',revision,number)){await wait();continue}
  stop('RECOVERY_RECORD_MISMATCH');
 }
 stop('RECOVERY_RECORD_MISMATCH');
}
async function verifySingleDispatch(e,fetcher=fetch){
 assertExecution(e);
 const runId=Number(e.GITHUB_RUN_ID),token=e.GITHUB_TOKEN;
 if(!/^\d+$/.test(e.GITHUB_RUN_ID||'')||!Number.isSafeInteger(runId)||runId<=0||typeof token!=='string'||!/^\S{20,500}$/.test(token)||!hex64(e.ZS_ISOLATED_ARTIFACT_DIGEST)||!hex64(e.ZS_ISOLATED_WORKFLOW_ARTIFACT_DIGEST))stop('DISPATCH_SCOPE');
 await verifyRecoveryRecord(e,fetcher);
 const url='https://api.github.com/repos/'+REPO+'/actions/workflows/shared-role-isolated-initialize-deploy.yml/runs?event=workflow_dispatch&per_page=100';
 let r,b;try{
  r=await fetcher(url,{method:'GET',redirect:'error',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
  if(r?.ok!==true||r.redirected!==false||/rel="next"/.test(r.headers.get('link')||''))stop('DISPATCH_HISTORY');
  b=await r.json();
 }catch{stop('DISPATCH_HISTORY')}
 // Only the specifically approved recovery after the known failed run.
 if(b?.total_count!==2||!Array.isArray(b.workflow_runs)||b.workflow_runs.length!==2||runId===FAILED_RUN)stop('DISPATCH_HISTORY');
 const prior=b.workflow_runs.find(x=>x?.id===FAILED_RUN),x=b.workflow_runs.find(x=>x?.id===runId);
 if(!prior||prior.event!=='workflow_dispatch'||prior.run_attempt!==1||prior.status!=='completed'||prior.conclusion!=='failure'||prior.head_branch!=='main'||prior.head_sha!==FAILED_REVISION||prior.path!==WORKFLOW||prior.repository?.id!==1459765623||prior.repository?.full_name!==REPO||prior.head_repository?.id!==1459765623||prior.actor?.id!==357278270||prior.triggering_actor?.id!==357278270)stop('DISPATCH_HISTORY');
 // Prior no-mutation-intent log and unused-target observation are pinned in #517 GEN217.
 // Fresh version/empty schema/namespace checks below still precede every mutation.
 if(x?.id!==runId||x.run_number!==Number(e.GITHUB_RUN_NUMBER)||x.event!=='workflow_dispatch'||x.run_attempt!==1||x.status!=='in_progress'||x.head_branch!=='main'||x.head_sha!==e.GITHUB_SHA||x.path!==WORKFLOW||x.repository?.id!==1459765623||x.repository?.full_name!==REPO||x.head_repository?.id!==1459765623||x.actor?.id!==357278270||x.triggering_actor?.id!==357278270)stop('DISPATCH_IDENTITY');
 const proof=Object.freeze({runId,revision:e.GITHUB_SHA,recoveryApproval:RECOVERY_APPROVAL,priorRun:FAILED_RUN,runNumber:Number(e.GITHUB_RUN_NUMBER),recoveryRecord:RECOVERY_RECORD});dispatchPermits.add(proof);
 return proof;
}
// GEN9 new execution path: a trusted main-only workflow must pin the reviewed
// candidate and a NEW owner-bound receipt. No old approval/dispatch is reusable.
const LIMITED_WORKFLOW='.github/workflows/shared-role-isolated-limited-https.yml';
async function verifyLimitedDispatch(e,candidate,fetcher=fetch){
 const runId=Number(e?.GITHUB_RUN_ID),receiptId=Number(e?.ZS_ISOLATED_LIMITED_RECEIPT_ID),rev=e?.GITHUB_SHA;
 if(e?.GITHUB_ACTIONS!=='true'||e.GITHUB_REPOSITORY!==REPO||e.GITHUB_REPOSITORY_ID!=='1459765623'||e.GITHUB_ACTOR_ID!=='357278270'||e.GITHUB_EVENT_NAME!=='workflow_dispatch'||e.GITHUB_REF!=='refs/heads/main'||e.GITHUB_RUN_ATTEMPT!=='1'||e.GITHUB_RUN_NUMBER!=='1'||e.GITHUB_JOB!=='initialize'||e.GITHUB_WORKFLOW_REF!==REPO+'/'+LIMITED_WORKFLOW+'@refs/heads/main'||e.GITHUB_WORKFLOW_SHA!==rev||!/^[a-f0-9]{40}$/.test(rev||'')||!/^[a-f0-9]{40}$/.test(candidate||'')||e.ZS_ISOLATED_ACCOUNT_ID!==account||e.ZS_ISOLATED_FREE_CONFIRMED!=='true'||!Number.isSafeInteger(runId)||runId<=0||String(runId)!==e.GITHUB_RUN_ID||!Number.isSafeInteger(receiptId)||receiptId<=0||String(receiptId)!==e.ZS_ISOLATED_LIMITED_RECEIPT_ID||!/^\S{20,500}$/.test(e.GITHUB_TOKEN||''))stop('HTTPS_EXECUTION');
 const root='https://api.github.com/repos/'+REPO;
 const read=async(path,auth=false)=>{
  let r;try{r=await fetcher(root+path,{method:'GET',redirect:'error',cache:'no-store',headers:{accept:'application/vnd.github+json',...(auth?{authorization:'Bearer '+e.GITHUB_TOKEN}:{})},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false||/rel="next"/.test(r.headers.get('link')||''))stop('HTTPS_RECEIPT');return await r.json();}catch{stop('HTTPS_RECEIPT');}
 };
 const receipt=await read('/issues/comments/'+receiptId);
 const expected='ZS_ISOLATED_LIMITED_HTTPS_V1\napproval=7478415415\nstate=BOUND\nmain='+rev+'\ncandidate='+candidate+'\nrunNumber=1\nrunId='+runId;
 if(receipt?.id!==receiptId||receipt.user?.id!==357278270||receipt.author_association!=='OWNER'||receipt.issue_url!==root+'/issues/517'||receipt.minimized===true||receipt.body!==expected)stop('HTTPS_RECEIPT');
 const history=await read('/actions/workflows/shared-role-isolated-limited-https.yml/runs?event=workflow_dispatch&per_page=100',true),x=history?.workflow_runs?.[0];
 if(history?.total_count!==1||history.workflow_runs.length!==1||x?.id!==runId||x.run_number!==1||x.run_attempt!==1||x.status!=='in_progress'||x.event!=='workflow_dispatch'||x.head_branch!=='main'||x.head_sha!==rev||x.path!==LIMITED_WORKFLOW||x.repository?.id!==1459765623||x.repository?.full_name!==REPO||x.head_repository?.id!==1459765623||x.actor?.id!==357278270||x.triggering_actor?.id!==357278270)stop('HTTPS_DISPATCH_PROOF');
 const proof=Object.freeze({approval:'7478415415',mainRevision:rev,candidate,runId,receiptId});limitedPermits.add(proof);return proof;
}
if(require.main===module){
 (async()=>{
  const e=process.env;assertExecution(e);
  const dispatchPermit=await verifySingleDispatch(e);
  const raw=fs.readFileSync(e.ZS_ISOLATED_ARTIFACT_PATH),artifact=JSON.parse(raw.toString('utf8'));
  const workflowRaw=fs.readFileSync(e.ZS_ISOLATED_WORKFLOW_ARTIFACT_PATH);
  const proveCurrent=async rev=>{try{return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev&&execFileSync('git',['ls-remote','origin','refs/heads/main'],{encoding:'utf8',timeout:15000,maxBuffer:4096}).trim()===rev+'\trefs/heads/main'}catch{return false}};
  const result=await run({artifact,raw,artifactDigest:e.ZS_ISOLATED_ARTIFACT_DIGEST,mainRevision:e.GITHUB_SHA,token:e.ZS_ISOLATED_PROVISION_TOKEN,accountId:e.ZS_ISOLATED_ACCOUNT_ID,freeConfirmed:true,proveCurrent,workflowRaw,workflowDigest:e.ZS_ISOLATED_WORKFLOW_ARTIFACT_DIGEST,dispatchPermit,emit:x=>console.log('ISOLATED_INIT_EVENT '+JSON.stringify(x))});
  console.log('ISOLATED_INIT_RESULT '+JSON.stringify(result));
 })().catch(e=>{console.error(require('./shared-role-isolated-safe-error.cjs').safeInitError(e));process.exitCode=1});
}
module.exports={run,verifyLimitedDispatch,validateArtifact,validateWorkflowBundle,assertExecution,verifySingleDispatch,verifyRecoveryRecord,verifyTarget,makeVersion,verifyVersion,verifyDeployment,verifyNamespace,CANDIDATE,account,workerId,databaseId,stateSql,expectedState};
