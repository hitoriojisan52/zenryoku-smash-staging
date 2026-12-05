'use strict';
// Account-wide Workers + D1 preflight. Read-only; never create traffic to
// manufacture analytics. A missing group is not zero usage.
const {checkQuota}=require('./d1-quota-preflight.cjs');
const {verifyQuota}=require('./app-native-production-initialization-package.cjs');
const fail=c=>{throw Error('PRODUCTION_INIT_PREFLIGHT_NO_GO_'+c)};
const requestReserve=1000,workerCeiling=70000; // conservative initial-setup candidate
async function checkWorkerQuota({account,token,fetcher=fetch,now=Date.now()}={}){
 if(!/^[a-f0-9]{32}$/.test(account||'')||!/^\S{20,500}$/.test(token||'')||!Number.isFinite(now))fail('CONFIG');
 const day=new Date(now).toISOString().slice(0,10),start=day+'T00:00:00.000Z',end=new Date(now).toISOString();
 const query='query ProductionWorkerQuota($accountTag: string, $start: string, $end: string) { viewer { accounts(filter:{accountTag:$accountTag}) { workersInvocationsAdaptive(limit:2,filter:{datetime_geq:$start,datetime_leq:$end}) { sum { requests } } } } }';
 let r,b;try{r=await fetcher('https://api.cloudflare.com/client/v4/graphql',{method:'POST',redirect:'manual',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({query,variables:{accountTag:account,start,end}}),signal:AbortSignal.timeout(15000)});if(!r.ok||r.redirected!==false)fail('WORKER_ANALYTICS_HTTP');b=await r.json()}catch(e){if(e?.message==='PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_ANALYTICS_HTTP')throw e;fail('WORKER_ANALYTICS_UNAVAILABLE')}
 if(b?.errors!=null&&(!Array.isArray(b.errors)||b.errors.length))fail('WORKER_ANALYTICS_ERROR');
 const a=b?.data?.viewer?.accounts,g=a?.[0]?.workersInvocationsAdaptive;
 if(!Array.isArray(a)||a.length!==1||!Array.isArray(g))fail('WORKER_ANALYTICS_UNKNOWN');
 if(g.length===0)fail('WORKER_NO_DATA');
 const requests=g[0]?.sum?.requests;
 if(g.length!==1||!Number.isSafeInteger(requests)||requests<0)fail('WORKER_ANALYTICS_UNKNOWN');
 return {day,observedAt:end,requests,withinReserve:requests+requestReserve<workerCeiling};
}
function verifyCombinedQuota(q,now=Date.now()){
 verifyQuota(q?.d1,now);
 const w=q?.worker,at=Date.parse(w?.observedAt);
 if(w?.withinReserve!==true||at<Date.parse(q.d1.observedAt)||w.day!==new Date(now).toISOString().slice(0,10)||!Number.isFinite(at)||at>now||now-at>300000||!Number.isSafeInteger(w.requests)||w.requests<0||w.requests+requestReserve>=workerCeiling)fail('WORKER_RESERVE');
 return true;
}
async function collectQuota({account,token,fetcher=fetch,clock=Date.now,readD1=checkQuota,readWorker=checkWorkerQuota}={}){
 const d1=await readD1({account,token,fetcher,now:clock()});
 verifyQuota(d1,clock()); // never issue the second query after failed D1 gate
 const worker=await readWorker({account,token,fetcher,now:clock()});
 const q={d1,worker};verifyCombinedQuota(q,clock());return q;
}
// Initial construction only: D1 MUST have a normal fresh measured reserve.
// An exact Worker NO_DATA is not a numerical zero. The narrow exception
// is scoped to one existing permit/operation, exact target, closed surface,
// complete Pages isolation and the approved planned Worker budget.
// No exception for D1 NO_DATA, missing permissions, malformed or high usage.
const initialWorkerProofs=new WeakMap();
const confirmedInspectionProofs=new WeakMap();
const initialOperations=new Set(['closed-version-create','recover-closed-version','closed-version-deploy','publish-initialization']);
function verifyOperationQuota(q,now,scope){
 const p=q&&initialWorkerProofs.get(q);
 if(!p)return verifyCombinedQuota(q,now);
 if(!scope||p.operation!==scope.operation||p.revision!==scope.revision||p.targetHash!==scope.targetHash||!initialOperations.has(scope.operation)||!Number.isFinite(now)||now<p.at||now-p.at>300000||q.worker.day!==new Date(now).toISOString().slice(0,10)||q.worker.state!=='NO_DATA'||Object.hasOwn(q.worker,'requests'))fail('INITIAL_WORKER_SCOPE');
 verifyQuota(q.d1,now);
 return true;
}
async function collectInitialWorkerQuota({env,target,operation,guard,proveMain,readSurface,fetcher=fetch,clock=Date.now}={}){
 const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
 const {targetHash:confirmedTarget,schemaDigest}=require('./app-native-production-initialization-evidence.cjs');
 const {plannedInitialBudget}=require('./app-native-production-init-budget.cjs');
 const {buildPlan}=require('./app-native-production-schema.cjs');
 const {verifyEmptyPages}=require('./app-native-production-initialization-inspect.cjs');
 const revision=env?.GITHUB_SHA,account=env?.ZS_APP_PROD_ACCOUNT_ID,approval=operation==='publish-initialization'?'production-initialization-publish':operation==='recover-closed-version'?'production-initialization-recover':'production-initialization-deploy';
 if(!initialOperations.has(operation)||env?.ZS_APP_PROD_INITIALIZATION_APPROVAL!==approval||env.GITHUB_ACTOR_ID!=='357278270'||env.GITHUB_ACTOR!=='hitoriojisan52'||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||!/^[a-f0-9]{40}$/.test(revision||'')||revision!==env.ZS_APP_PROD_EXPECTED_SHA||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||target?.accountId!==account||targetCommitment(target)!==confirmedTarget||typeof guard?.verify!=='function'||[proveMain,readSurface,fetcher,clock].some(v=>typeof v!=='function'))fail('INITIAL_WORKER_SCOPE');
 const scope=Object.freeze({operation,target:Object.freeze({...target})});
 const token=env.ZS_APP_PROD_ANALYTICS_TOKEN;
 // Ordinary strict path unchanged when the actual metrics exist.
 const d1=await checkQuota({account,token,fetcher,now:clock()});
 verifyQuota(d1,clock());
 let worker;
 try{worker=await checkWorkerQuota({account,token,fetcher,now:clock()})}
 catch(e){
  if(e?.message!=='PRODUCTION_INIT_PREFLIGHT_NO_GO_WORKER_NO_DATA')throw e;
  const at=clock();
  if(await proveMain(revision)!==true||await guard.verify(scope)!==true)fail('INITIAL_WORKER_SCOPE');
  const s=await readSurface();
  if(s?.workerId!==target.workerId||s.databaseId!==target.databaseId||s.publicEnabled!==false||s.previewEnabled!==false||s.routesEmpty!==true||s.cronEmpty!==true||
     operation==='closed-version-create'&&(s.empty!==true||s.evidence!=='never-deployed-version-inventory')||
     ['closed-version-deploy','recover-closed-version'].includes(operation)&&(s.empty!==false||s.evidence!=='closed-version-inventory')||
     operation==='publish-initialization'&&(s.empty!==false||!s.settings||!Array.isArray(s.secrets)))fail('INITIAL_WORKER_SURFACE');
  await verifyEmptyPages({account,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher});
  const budget=plannedInitialBudget();
  if(buildPlan().digest!==schemaDigest||budget.reads>=50000||budget.writes>=2000||budget.workerRequests>=1000)fail('INITIAL_WORKER_PLAN');
  if(await proveMain(revision)!==true||await guard.verify(scope)!==true)fail('INITIAL_WORKER_SCOPE');
  // Keep the actual D1 reserve unchanged. No fabricated worker counter.
  const q=Object.freeze({d1:Object.freeze({...d1}),worker:Object.freeze({state:'NO_DATA',day:d1.day,observedAt:new Date(at).toISOString(),plannedRequests:budget.workerRequests})});
  const p=Object.freeze({operation,revision,targetHash:confirmedTarget,at});
  initialWorkerProofs.set(q,p);confirmedInspectionProofs.set(q,p);verifyOperationQuota(q,clock(),p);return q;
 }
 const q=Object.freeze({d1:Object.freeze({...d1}),worker:Object.freeze({...worker})});verifyCombinedQuota(q,clock());
 if(await proveMain(revision)!==true||await guard.verify(scope)!==true)fail('INITIAL_WORKER_SCOPE');
 verifyCombinedQuota(q,clock());
 confirmedInspectionProofs.set(q,Object.freeze({operation,revision,targetHash:confirmedTarget,at:clock()}));return q;
}

// GEN101: separate initial-standard proof, not a normal quota result and
// never accepted by verifyCombinedQuota or the older operation exception.
const standardInitialProofs=new WeakMap();
const standardInitialScopes=new Set(['standard-initial-read-evidence','standard-closed-upload','standard-publication']);
function verifyStandardInitialQuota(q,now,scope){
 const p=q&&standardInitialProofs.get(q);
 if(!p)return verifyCombinedQuota(q,now);
 if(!scope||p.operation!==scope.operation||p.revision!==scope.revision||p.targetHash!==scope.targetHash||!standardInitialScopes.has(p.operation)||!Number.isFinite(now)||now<p.at||now-p.at>300000||q.day!==new Date(now).toISOString().slice(0,10))fail('STANDARD_INITIAL_SCOPE');
 for(const [kind,v,keys] of [['d1',q.d1,['rowsRead','rowsWritten']],['worker',q.worker,['requests']]]){
  const at=Date.parse(v?.observedAt);
  if(!Number.isFinite(at)||at>now||now-at>300000||v.day!==q.day||!['observed','NO_DATA'].includes(v.state))fail('STANDARD_INITIAL_SCOPE');
  if(v.state==='NO_DATA'){
   if(keys.some(k=>Object.hasOwn(v,k))||Object.hasOwn(v,'withinReserve'))fail('STANDARD_INITIAL_SCOPE');
  }else if(kind==='d1')verifyQuota(v,now);
  else if(v.withinReserve!==true||!Number.isSafeInteger(v.requests)||v.requests<0||v.requests+requestReserve>=workerCeiling)fail('WORKER_RESERVE');
 }
 if(Date.parse(q.worker.observedAt)<Date.parse(q.d1.observedAt)||q.accountQuotaVerified!==(q.d1.state==='observed'&&q.worker.state==='observed')||q.deploymentAllowed!==false)fail('STANDARD_INITIAL_SCOPE');
 return true;
}
async function collectStandardInitialQuota({env,target,operation,guard,proveMain,inspectIsolation,fetcher=fetch,clock=Date.now,plan}={}){
 const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
 const {targetHash:confirmedTarget,schemaDigest,collectInitialQuotaEvidence}=require('./app-native-production-initialization-evidence.cjs');
 const {plannedInitialBudget}=require('./app-native-production-init-budget.cjs');
 const revision=env?.GITHUB_SHA,account=env?.ZS_APP_PROD_ACCOUNT_ID;
 const permitOperation=operation==='standard-publication'?'publish-initialization':operation;
 const approval=operation==='standard-initial-read-evidence'?'production-initialization-read-evidence':operation==='standard-publication'?'production-initialization-publish':'production-initialization-deploy';
 const verify=operation==='standard-initial-read-evidence'?guard?.verifyInitialRead:guard?.verify;
 if(!standardInitialScopes.has(operation)||env?.ZS_APP_PROD_INITIALIZATION_APPROVAL!==approval||env.GITHUB_ACTOR_ID!=='357278270'||env.GITHUB_ACTOR!=='hitoriojisan52'||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_RUN_ATTEMPT!=='1'||!/^[a-f0-9]{40}$/.test(revision||'')||revision!==env.ZS_APP_PROD_EXPECTED_SHA||env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||target?.accountId!==account||targetCommitment(target)!==confirmedTarget||plan?.digest!==schemaDigest||[verify,proveMain,inspectIsolation,fetcher,clock].some(f=>typeof f!=='function'))fail('STANDARD_INITIAL_SCOPE');
 const budget=plannedInitialBudget();
 if(budget.reads>=50000||budget.writes>=2000||budget.workerRequests>=1000||budget.accountQuotaVerified!==false||budget.globalCapVerified!==false)fail('STANDARD_INITIAL_PLAN');
 const assertScope=async()=>{if(await proveMain(revision)!==true||await verify({operation:permitOperation,target})!==true)fail('STANDARD_INITIAL_SCOPE')};
 await assertScope();
 // The runner supplies its exact closed inventory/code verification, with
 // the complete empty Pages check performed by the same one-shot adapter.
 const s=await inspectIsolation();
 if(s?.workerId!==target.workerId||s.databaseId!==target.databaseId||s.publicEnabled!==false||s.previewEnabled!==false||s.routesEmpty!==true||s.cronEmpty!==true||s.empty!==false||
    (operation==='standard-publication'?(!s.settings||!Array.isArray(s.secrets)):s.evidence!=='standard-retained-candidate'||s.worker?.deployed_on!==null))fail('STANDARD_INITIAL_SURFACE');
 await assertScope();
 const q=await collectInitialQuotaEvidence({account,token:env.ZS_APP_PROD_ANALYTICS_TOKEN,fetcher,clock});
 await assertScope();
 const p=Object.freeze({operation,revision,targetHash:confirmedTarget,at:clock()});
 standardInitialProofs.set(q,p);verifyStandardInitialQuota(q,clock(),p);
 return q;
}

// Keep the 2048-row plan on every confirmed initial setup operation,
// including when Worker analytics are observed. Normal strict account
// reserves and all non-initial inspectors remain unchanged.
function createInitialWorkerSchemaInspector({env,target,operation,guard,proveMain,plan,fetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const {targetCommitment}=require('./app-native-production-initialization-execution.cjs');
 const {createBoundedTargetInspector}=require('./app-native-production-initialization-evidence.cjs');
 const targetHash=targetCommitment(target),scope={operation,revision:env.GITHUB_SHA,targetHash};
 let attempted=false;
 return async({quota,databaseId,initialQuota}={})=>{
  if(attempted)fail('SCHEMA_REPEAT_NO_RETRY');attempted=true;
  const proof=initialQuota&&confirmedInspectionProofs.get(initialQuota);
  if(!proof||proof.operation!==operation||proof.revision!==scope.revision||proof.targetHash!==targetHash||initialQuota.d1!==quota||databaseId!==target.databaseId)fail('INITIAL_WORKER_SCOPE');
  const assertScope=async()=>{
   const at=clock();
   if(!Number.isFinite(at)||at<proof.at||at-proof.at>300000)fail('INITIAL_WORKER_SCOPE');
   verifyOperationQuota(initialQuota,at,scope);
   if(await proveMain(scope.revision)!==true||await guard.verify({operation,target})!==true)fail('INITIAL_WORKER_SCOPE');
   verifyOperationQuota(initialQuota,clock(),scope);return true;
  };
  const read=createBoundedTargetInspector({plan,target,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher,assertScope,clock});
  const result=await read();
  if(result.currentSchemaVerified!==true||result.currentBusinessRowsVerified!==true||result.rowsRead>2048||result.rowsWritten!==0)fail('INITIAL_WORKER_SCHEMA');
  report('READ_METRICS',{reads:result.rowsRead,writes:0});
  return {state:'verified'};
 };
}

// Reuse CP111's read-only schema verifier, not its one-shot probe or DDL.
// Bind the immutable DB UUID, reuse the existing quota snapshot, and stop on
// an unknown result instead of issuing a second attempt.
function createSchemaInspector({env,fetcher=fetch,proveMain,report=()=>{},clock=Date.now,runSchema,plan,readOnlyAuthorization,publicationAuthorization}={}){
 if(!env||typeof proveMain!=='function'||typeof fetcher!=='function'||typeof clock!=='function'||typeof report!=='function')fail('SCHEMA_DEPENDENCIES');
 const runner=runSchema??require('./app-native-production-schema.cjs').run;
 if(typeof runner!=='function')fail('SCHEMA_DEPENDENCIES');
 let attempted=false;
 return async({quota,databaseId}={})=>{
  if(attempted)fail('SCHEMA_REPEAT_NO_RETRY');
  attempted=true;
  if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(databaseId||''))fail('SCHEMA_TARGET');
  const snapshot={...quota};verifyQuota(snapshot,clock());
  let quotaUsed=false;
  const quotaCheck=async({account,now}={})=>{
   if(quotaUsed||account!==env.ZS_APP_PROD_ACCOUNT_ID||!Number.isFinite(now))fail('SCHEMA_QUOTA_SCOPE');
   quotaUsed=true;verifyQuota(snapshot,now);return snapshot;
  };
  const r=await runner(env,'inspect',{fetcher,proveMain,report,now:clock,expectedDatabaseId:databaseId,quotaCheck,...(plan===undefined?{}:{plan}),...(readOnlyAuthorization===undefined?{}:{readOnlyAuthorization}),...(publicationAuthorization===undefined?{}:{publicationAuthorization})});
  if(!quotaUsed||r?.state!=='verified'||r.databaseId!==databaseId)fail('SCHEMA_TARGET_UNVERIFIED');
  verifyQuota(snapshot,clock());
  return {state:'verified'};
 };
}

// One-shot closed deployment orchestration. This library has no command-line
// entrypoint: a separately reviewed manual Environment workflow must supply
// authenticated live witnesses and explicit user approval. No release route.
async function prepareClosedDeployment({operation='closed-upload',env,privateTarget,ownerLineUserId,lineSecret,seed,read,proveMain,transport,inspectSchema,readQuota,verifyReceipt,verifyLine,verifyExecution,expectedTarget,expectedRetainedVersionHash,clock=Date.now,report=()=>{}}={}){
 if(env?.ZS_APP_PROD_INITIALIZATION_APPROVAL!=='production-initialization-deploy'||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA)fail('APPROVAL');
 const versionOnly=operation==='closed-version-create',standard=operation==='standard-closed-upload';
 if(!versionOnly&&!standard&&operation!=='closed-upload')fail('OPERATION');
 if([proveMain,inspectSchema,readQuota,verifyReceipt,verifyLine,verifyExecution,read].some(f=>typeof f!=='function')||typeof transport?.surface!=='function'||typeof transport?.[standard?'uploadRetainedClosed':versionOnly?'createClosedVersion':'uploadClosed']!=='function')fail('DEPENDENCIES');
 const revision=env.GITHUB_SHA;
 const execution={revision,environment:'app-native-business-production',mode:'deploy',...(standard?{operation}:{})};
 if(standard&&(!/^[a-f0-9]{64}$/.test(expectedRetainedVersionHash||'')||expectedTarget?.accountId!==privateTarget?.accountId||expectedTarget?.databaseId!==privateTarget?.databaseId||!/^[a-f0-9]{32}$/.test(expectedTarget?.workerId||'')))fail('STANDARD_TARGET');
 if(env.ZS_APP_PROD_FREE_CONFIRMED!=='true'||env.ZS_APP_PROD_SCOPE_CONFIRMED!=='true'||(await verifyExecution(execution))!==true)fail('ATTESTATION');
 if(!await proveMain(revision))fail('MAIN_CHANGED');
 const s=await transport.surface();
 if((standard?s.empty!==false||s.evidence!=='standard-retained-candidate'||s.worker?.deployed_on!==null||s.workerId!==expectedTarget.workerId:!s.empty)||s.publicEnabled!==false||s.previewEnabled!==false||s.routesEmpty!==true||s.cronEmpty!==true||privateTarget?.accountId!==env.ZS_APP_PROD_ACCOUNT_ID||privateTarget?.databaseId!==s.databaseId||privateTarget?.revision!==revision)fail('TARGET');
 // Validate private inputs before D1 reads or a partial deployment.
 const {prepareInitializationPackage}=require('./app-native-production-initialization-package.cjs');
 const line=await verifyLine({target:privateTarget});
 const receipt=await verifyReceipt({target:privateTarget});
 if(!line||receipt!==true)fail('DEPENDENCY_PROOF');
 const plannedAt=clock(),plannedFrom=Math.floor(plannedAt/1000);
 const packInput={input:privateTarget,line,ownerLineUserId,seed,lineSecret,mode:'active',read};
 // First build verifies the real module graph and private input before SQL reads.
 const candidate=prepareInitializationPackage({...packInput,from:plannedFrom,until:plannedFrom+1800,now:plannedAt});
 const quotaScope={operation,revision,targetHash:require('./app-native-production-initialization-execution.cjs').targetCommitment({accountId:privateTarget.accountId,workerId:s.workerId,databaseId:s.databaseId})};
 const q=await readQuota();const verifyQ=()=>standard?verifyStandardInitialQuota(q,clock(),quotaScope):verifyOperationQuota(q,clock(),quotaScope);verifyQ();
 const schema=await inspectSchema({quota:q.d1,databaseId:s.databaseId,...(confirmedInspectionProofs.has(q)?{initialQuota:q}:{})});
 if(schema?.state!=='verified')fail('SCHEMA');
 if(!await proveMain(revision))fail('MAIN_CHANGED');
 const now=clock();verifyQ();
 if(standard){
  // Ordinary reserves or an authenticated, exact initial-standard proof.
  verifyStandardInitialQuota(q,now,quotaScope);
  const observed={revision,workerId:s.workerId,databaseId:s.databaseId,targetVerified:true,exclusive:true,previewEnabled:false,routesEmpty:true,cronEmpty:true,freePlan:true,publicEnabled:false,codeState:'retained-undeployed',schemaVerified:true,ownerVerified:true,lineTargetVerified:true,receiptVerified:true};
  report('PREFLIGHT_VERIFIED',{revision,d1Reads:q.d1.rowsRead,d1Writes:q.d1.rowsWritten,workerRequests:q.worker.requests,workerState:q.worker.state||'observed',d1State:q.d1.state||'observed'});
  if(await verifyExecution(execution)!==true)fail('ATTESTATION');
  const result=await transport.uploadRetainedClosed({expectedTarget,expectedRetainedVersionHash,expectedPackageDigest:candidate.digest,observed,quota:q,approval:'production-initialization-deploy',preparePackage:time=>prepareInitializationPackage({...packInput,...time})});
  if(result?.state!=='standard-closed-deployment-verified'||result.revision!==revision||result.targetHash!==quotaScope.targetHash||result.packageDigest!==candidate.digest||result.retainedVersionHash!==expectedRetainedVersionHash||result.publicationAllowed!==false||result.registrationVerified!==false||!['versionHash','deploymentHash'].every(k=>/^[a-f0-9]{64}$/.test(result[k]||''))||!Number.isSafeInteger(result.window?.from)||result.window.until-result.window.from!==1800)fail('STANDARD_UPLOAD_UNCONFIRMED');
  return result;
 }
 const from=Math.floor(now/1000);
 const pack=prepareInitializationPackage({...packInput,from,until:from+1800,now});
 if(pack.digest!==candidate.digest)fail('PACKAGE_CHANGED');
 report('PREFLIGHT_VERIFIED',{revision,d1Reads:q.d1.rowsRead,d1Writes:q.d1.rowsWritten,workerRequests:q.worker.requests,workerState:q.worker.state||'observed'});
 const observed={revision,workerId:s.workerId,databaseId:s.databaseId,targetVerified:true,exclusive:true,previewEnabled:false,routesEmpty:true,cronEmpty:true,freePlan:true,publicEnabled:false,codeState:'empty',schemaVerified:true,ownerVerified:true,lineTargetVerified:true,receiptVerified:true};
 // Recheck the execution witness immediately before the one mutation.
 if((await verifyExecution({revision,environment:'app-native-business-production',mode:'deploy'}))!==true)fail('ATTESTATION');
 if(versionOnly){
  const result=await transport.createClosedVersion({pack,observed,quota:q,approval:'production-initialization-deploy'});
  if(result?.state!=='closed-version-verified'||result.deploymentAllowed!==false||result.publicationAllowed!==false)fail('VERSION_UNCONFIRMED');
  return {state:'closed-version-verified',revision,packageDigest:pack.digest,window:pack.window,deploymentAllowed:false,publicationAllowed:false};
 }
 if(await transport.uploadClosed({pack,observed,quota:q,approval:'production-initialization-deploy'})!==true)fail('UPLOAD_UNCONFIRMED');
 return {state:'closed-upload-verified',revision,packageDigest:pack.digest,window:pack.window};
}
module.exports={checkWorkerQuota,verifyCombinedQuota,verifyOperationQuota,verifyStandardInitialQuota,collectStandardInitialQuota,collectQuota,collectInitialWorkerQuota,createInitialWorkerSchemaInspector,createSchemaInspector,prepareClosedDeployment};
