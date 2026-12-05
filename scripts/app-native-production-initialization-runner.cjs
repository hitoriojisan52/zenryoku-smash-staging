'use strict';
// Prepared executor library only. No CLI, workflow, permit issuance, public
// enable, D1 mutation or fallback around missing analytics. A future reviewed
// caller must acquire the private target and independent LINE/receipt evidence.
const {createExecutionGuard,targetCommitment,readVersionWitnessRecord,readActivationWitnessRecord}=require('./app-native-production-initialization-execution.cjs');
const {validateProductionTarget,spec,prepareInitialIdentity}=require('./app-native-production-target.cjs');
const {createTransport,buildClosedVersionRequest,verifySingleVersionInventory,resolveInitialVersion,verifyRetainedStandardInventory,verifyStandardDeploymentList,versionHash}=require('./app-native-production-initialization-transport.cjs');
const {createReadOnlyFetch,verifyEmptyPages}=require('./app-native-production-initialization-inspect.cjs');
const {collectQuota,verifyCombinedQuota,verifyOperationQuota,verifyStandardInitialQuota,collectStandardInitialQuota,collectInitialWorkerQuota,createInitialWorkerSchemaInspector,createSchemaInspector,prepareClosedDeployment}=require('./app-native-production-initialization-preflight.cjs');
const {buildPlan}=require('./app-native-production-schema.cjs');
const {buildVersionWitness,verifyVersionWitness,assertInitializationWindow,prepareInitializationPackage,buildActivationWitness,verifyActivationWitness,deploymentCommitment,closedPackage,buildStandardDeploymentWitness,verifyStandardDeploymentWitness}=require('./app-native-production-initialization-package.cjs');
const fail=c=>{throw Error('PRODUCTION_INIT_RUNNER_NO_GO_'+c)};
const ownerId='357278270',owner='hitoriojisan52';
const approval='production-initialization-deploy';

 // The private manifest is assembled only in memory. No CLI, credential
 // discovery, network request, permit issuance or actual evidence is implied.
 // The caller still must acquire independent, authenticated source records.
const {createHash}=require('node:crypto');
const {target:receiptTarget}=require('./app-native-production-receipt.cjs');
const confirmedInfrastructureHash='de151acae789e817d8b40f764a45d36bd12142b61b1a1e8f2269c69f9d755667';
const exactKeys=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function buildPrivateManifest({revision,target,receipt,protectedInventory,line,ownerLineUserId}={},pins={}){
 if(!exactKeys(pins,['targetHash','receiptFolderHash'])||![pins.targetHash,pins.receiptFolderHash].every(v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v))||
    !target||targetCommitment(target)!==pins.targetHash)fail('MANIFEST_INFRASTRUCTURE');
 if(!exactKeys(receipt,['deploymentId','folderId'])||typeof receipt.folderId!=='string'||receipt.folderId.length>200||
    createHash('sha256').update(receipt.folderId,'utf8').digest('hex')!==pins.receiptFolderHash)fail('MANIFEST_RECEIPT');
 const privateTarget={
  revision,accountId:target.accountId,databaseId:target.databaseId,origin:spec.origin,
  loginChannelId:'2012934945',messagingChannelId:'2012596717',fullLiffId:'2012934945-MPGHJQwN',
  receiptDeploymentId:receipt.deploymentId,receiptFolderId:receipt.folderId,
  legacyLine:{messagingChannelId:'2012596717',providerId:'2005805063',botBasicId:'@983lkprz',source:'confirmed-old-gas-official-account',approval:'20261202-legacy-official-account-only'},
  protected:structuredClone(protectedInventory)
 };
 validateProductionTarget(privateTarget);
 prepareInitialIdentity(privateTarget,line,{ownerLineUserId});
 return privateTarget;
}
// The real preparation entry point fixes the previously verified production
// target commitment and existing receipt-folder pin, never caller-supplied pins.
// Successful construction does not authenticate LINE or verify a GAS deployment.
function prepareConfirmedPrivateManifest(input){
 return buildPrivateManifest(input,{targetHash:confirmedInfrastructureHash,receiptFolderHash:receiptTarget.folderHash});
}


// Historical evidence is distinct from current live metadata and LINE OIDC.
// Exact prior records, not caller-supplied success booleans.
const receiptProof=Object.freeze({runId:46925184659,jobId:143617978604,workflowId:438450477,revision:'d34bbe51a4d2bb2c48bbdf0fae3ccfbdb49738d1',path:'.github/workflows/app-native-production-receipt.yml',codeHash:'79c2a4a1583d52d767ba159f16ac1771e171548784bdb314ca229d484520860a',manifestHash:'f5ff0d855f5c238b83403278611b2f921acf9e8d9d46766f072b185961d853fd'});
const lineProof=Object.freeze([
 Object.freeze({id:7321067414,at:'2026-12-01T18:30:52Z',required:Object.freeze(['Messaging API channel=2012596717','provider「全力☆スマッシュ」=2005805063','bot basic ID=@983lkprz','実画面報告でありAPI読戻しではない'])}),
 Object.freeze({id:7346180242,at:'2026-12-02T12:59:12Z',required:Object.freeze(['本番Full LIFF 2012934945-MPGHJQwN','endpoint https://zenryoku-smash-app-prd.zensuma.workers.dev/d1-app/liff/','Web app ON、callback一致、旧公式@983lkprz連携'])})
]);
const repo='hitoriojisan52/zenryoku-smash-staging',repoId=1459765623;
function verifyReceiptSource(read){
 if(typeof read!=='function')fail('RECEIPT_SOURCE');
 let generated;try{generated=require('./app-native-production-receipt.cjs').prepareProductionReceipt(read('gas-native-receipt-stage/Code.gs'),read('gas-native-receipt-stage/appsscript.json'))}catch{fail('RECEIPT_SOURCE')}
 const hash=x=>createHash('sha256').update(x,'utf8').digest('hex');
 if(hash(generated.code)!==receiptProof.codeHash||hash(generated.manifest)!==receiptProof.manifestHash)fail('RECEIPT_SOURCE_DRIFT');
 return true;
}
function verifyRecordedEvidence({run,jobs,comments,read}={}){
 if(run?.id!==receiptProof.runId||run.workflow_id!==receiptProof.workflowId||run.head_sha!==receiptProof.revision||run.path!==receiptProof.path||run.head_branch!=='main'||run.event!=='workflow_dispatch'||run.run_attempt!==1||run.status!=='completed'||run.conclusion!=='success'||run.repository?.id!==repoId||run.head_repository?.id!==repoId)fail('RECEIPT_HISTORY');
 if(jobs?.total_count!==2||!Array.isArray(jobs.jobs)||jobs.jobs.length!==2||new Set(jobs.jobs.map(j=>j.id)).size!==2||jobs.jobs.some(j=>j.status!=='completed'||j.conclusion!=='success'||j.run_id!==receiptProof.runId||j.head_sha!==receiptProof.revision))fail('RECEIPT_HISTORY');
 const connected=jobs.jobs.find(j=>j.id===receiptProof.jobId&&j.name==='connect-existing');
 if(!connected||!Array.isArray(connected.steps)||connected.steps.filter(s=>s.name==='Verify existing organization deployment and signed capability'&&s.status==='completed'&&s.conclusion==='success').length!==1||jobs.jobs.filter(j=>j.name==='commitment').length!==1)fail('RECEIPT_HISTORY');
 if(!Array.isArray(comments)||comments.length!==lineProof.length)fail('LINE_HISTORY');
 for(const p of lineProof){
  const c=comments.find(x=>x.id===p.id);
  if(!c||c.issue_url!=='https://api.github.com/repos/'+repo+'/issues/517'||c.author_association!=='OWNER'||c.user?.login!==owner||c.user?.id!==Number(ownerId)||c.created_at!==p.at||c.updated_at!==p.at||c.minimized===true||typeof c.body!=='string'||!p.required.every(x=>c.body.includes(x)))fail('LINE_HISTORY');
 }
 verifyReceiptSource(read);
 return Object.freeze({receiptHistoryVerified:true,receiptCurrentDeploymentVerified:false,lineConsoleEvidenceVerified:true,lineAuthenticationVerified:false,deploymentAllowed:false});
}
async function readRecordedEvidence({token,read,fetcher=fetch}={}){
 if(typeof token!=='string'||!/^\S{20,500}$/.test(token)||typeof fetcher!=='function')fail('EVIDENCE_CONFIG');
 const get=async p=>{
  let r,v;try{r=await fetcher('https://api.github.com/repos/'+repo+p,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'},signal:AbortSignal.timeout(15000)});if(r?.ok!==true||r.redirected!==false)fail('EVIDENCE_READ');v=await r.json()}catch{fail('EVIDENCE_READ')}return v;
 };
 const run=await get('/actions/runs/'+receiptProof.runId);
 const jobs=await get('/actions/runs/'+receiptProof.runId+'/jobs?per_page=100');
 const comments=[];for(const p of lineProof)comments.push(await get('/issues/comments/'+p.id));
 return verifyRecordedEvidence({run,jobs,comments,read});
}

// Exact previously confirmed production identifiers. Never accept a different
// login, LIFF or legacy Messaging API channel as an initialization target.
function verifyPrivateInputs({env,privateTarget,expectedTarget,ownerLineUserId,lineSecret,seed}){
 const t=validateProductionTarget(privateTarget);
 const commitment=targetCommitment(expectedTarget);
 if(t.accountId!==env.ZS_APP_PROD_ACCOUNT_ID||t.revision!==env.GITHUB_SHA||expectedTarget.accountId!==t.accountId||expectedTarget.databaseId!==t.databaseId||!t.legacyLine||t.loginChannelId!=='2012934945'||t.messagingChannelId!=='2012596717'||t.fullLiffId!=='2012934945-MPGHJQwN')fail('PRIVATE_TARGET');
 if(!/^U[0-9a-f]{32}$/i.test(ownerLineUserId||'')||!/^\S{16,128}$/.test(lineSecret||'')||!/^[A-Za-z0-9_-]{43,128}$/.test(seed||'')||seed===lineSecret||!/^\S{20,500}$/.test(env.ZS_APP_PROD_ANALYTICS_TOKEN||''))fail('PRIVATE_CONFIG');
 return commitment;
}
// Shared standard-only management cap. Ordinary and protective closure
// operations are unaffected. A missing rate sample cannot authorize SQL
// or the single mutation. Never infer a D1 or Worker daily usage counter.
function createStandardPublicationManagement({fetcher,bootstrap,clock,report}){
 const {parseLimits}=require('./app-native-production-version-reset.cjs');
 let managementCalls=0,lastRate=null,sqlTarget=null,bodies=null,sqlCalls=0,localSqlProof=null;
 const scoped=async(url,o)=>{
  if(typeof url!=='string'||!url.startsWith('https://api.cloudflare.com/client/v4/'))return fetcher(url,o);
  if(url.endsWith('/graphql'))return fetcher(url,o);
  if(++managementCalls>60)fail('STANDARD_MANAGEMENT_BUDGET');
  const credential=o.headers?.authorization;
  const sql=o.method==='POST'&&url.endsWith('/query');
  if(sql&&(!sqlTarget||!bodies||sqlCalls>=2||url!==sqlTarget||o.body!==bodies[sqlCalls]||credential!=='Bearer '+bootstrap))fail('STANDARD_INITIAL_SQL_SCOPE');
  if(sql||o.method==='PATCH'){
   if(sql&&(typeof localSqlProof!=='function'||localSqlProof()!==true))fail('STANDARD_INITIAL_SCOPE');
   if(lastRate?.calls!==managementCalls-1)fail('STANDARD_MANAGEMENT_RESERVE');
   const age=clock()-(lastRate?.at??-Infinity);
   if(credential!=='Bearer '+bootstrap||!lastRate||age<0||age>30000||[...lastRate.limits.values()].some(v=>v.t*1000<=age||v.r<60-managementCalls+11))fail('STANDARD_MANAGEMENT_RESERVE');
   lastRate=null;if(sql){sqlCalls++;report('STANDARD_INITIAL_SQL_DISPATCH',{batch:sqlCalls});}
  }else if(credential==='Bearer '+bootstrap)lastRate=null;
  const at=clock(),res=await fetcher(url,o),raw=res?.headers?.get('ratelimit'),policyRaw=res?.headers?.get('ratelimit-policy');
  if(sql)report('STANDARD_INITIAL_SQL_HTTP_RESULT',{batch:sqlCalls,status:res?.status});
  if(raw!=null){
   const limits=parseLimits(raw,['r','t']);
   if([...limits.values()].some(v=>v.r<60-managementCalls+10))fail('STANDARD_MANAGEMENT_RESERVE');
   if(policyRaw!=null){
    const policy=parseLimits(policyRaw,['q','w']);
    if(policy.size!==limits.size||[...limits].some(([k,v])=>!policy.has(k)||policy.get(k).q<=0||policy.get(k).w<=0||v.r>policy.get(k).q||v.t>policy.get(k).w))fail('STANDARD_MANAGEMENT_RESERVE');
   }
   if(credential==='Bearer '+bootstrap&&o.method==='GET'&&res.ok===true&&res.redirected===false)lastRate={at,limits,calls:managementCalls};
  }
  return res;
 };
 return Object.freeze({fetcher:scoped,arm:(target,fixed,proof)=>{if(sqlTarget||bodies||sqlCalls!==0||!Array.isArray(fixed)||fixed.length!==2||typeof proof!=='function')fail('STANDARD_INITIAL_SQL_SCOPE');sqlTarget='https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/d1/database/'+target.databaseId+'/query';bodies=Object.freeze([...fixed]);localSqlProof=proof;},disarm:()=>{sqlTarget=null;bodies=null;localSqlProof=null;lastRate=null;},count:()=>sqlCalls});
}
async function refreshStandardRateTarget({gate,target,token,deployed}){
 const url='https://api.cloudflare.com/client/v4/accounts/'+target.accountId+'/workers/workers?page=1&per_page=100';
 const r=await gate.read(url,{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+token,accept:'application/json'},signal:AbortSignal.timeout(15000)});
 const b=await r.json(),w=b?.result?.[0],i=b?.result_info;
 if(r.ok!==true||r.redirected!==false||b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length)||!Array.isArray(b.result)||b.result.length!==1||i?.page!==1||i.count!==1||i.total_count!==1||w?.id!==target.workerId||w.name!==spec.worker||(deployed?typeof w.deployed_on!=='string'||!Number.isFinite(Date.parse(w.deployed_on)):w.deployed_on!==null)||w.subdomain?.enabled!==false||w.subdomain?.previews_enabled!==false)fail('STANDARD_TARGET');
 if(typeof r.headers?.get('ratelimit')!=='string')fail('STANDARD_MANAGEMENT_RESERVE');
 return true;
}
function createExecutor(operation,{env,event,privateTarget,expectedTarget,ownerLineUserId,lineSecret,seed,read,proveMain,verifyLine,verifyReceipt,retainedPin,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{}}={},confirmed=false){
 const versionOnly=operation==='closed-version-create',standardInitialRead=operation==='standard-initial-read-evidence',standardRead=standardInitialRead||operation==='standard-read-evidence',standard=standardRead||operation==='standard-closed-upload';
 if(standardInitialRead&&!confirmed)fail('STANDARD_INITIAL_READ_SCOPE');
 const standardInitialUpload=standard&&!standardRead&&confirmed,standardBounded=standardInitialRead||standardInitialUpload;
 const operationApproval=standardRead?'production-initialization-read-evidence':approval;
 if(!versionOnly&&!standard&&operation!=='closed-upload')fail('OPERATION');
 if([read,proveMain,fetcher,githubFetcher,clock,report].some(v=>typeof v!=='function')||(!confirmed&&[verifyLine,verifyReceipt].some(v=>typeof v!=='function')))fail('DEPENDENCIES');
 if(confirmed&&(!versionOnly&&!standard||[privateTarget,expectedTarget,verifyLine,verifyReceipt,retainedPin].some(v=>v!==undefined)))fail('CONFIRMED_SCOPE');
 if(standard){
  if(!standardRead&&(event?.inputs?.owner_ready!=='true'||!Number.isSafeInteger(Number(event.inputs.publication_record))||!Number.isSafeInteger(Number(event.inputs.closure_record))||Number(event.inputs.publication_record)<1||Number(event.inputs.closure_record)<1))fail('STANDARD_READINESS');
  if(confirmed)retainedPin=require('./app-native-production-version-reset.cjs').pins[1];
  if(!retainedPin||retainedPin.number!==2||!/^[a-f0-9]{64}$/.test(retainedPin.hash||'')||!/^[a-f0-9]{64}$/.test(retainedPin.digest||'')||!Number.isSafeInteger(retainedPin.until)||clock()<retainedPin.until*1000)fail('STANDARD_RETAINED_PIN');
  retainedPin=Object.freeze({...retainedPin});
 }
 if(env?.GITHUB_ACTOR_ID!==ownerId||env.GITHUB_ACTOR!==owner||event?.sender?.id!==Number(ownerId)||event.sender.login!==owner||event?.inputs?.operation!==operation||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==operationApproval)fail('APPROVAL');
 let targetHash=null,target=null,input=null;
 const capture=(privateTarget,expectedTarget)=>{
  targetHash=verifyPrivateInputs({env,privateTarget,expectedTarget,ownerLineUserId,lineSecret,seed});
  target=Object.freeze({...expectedTarget});input=JSON.parse(JSON.stringify(privateTarget));
 };
 if(!confirmed)capture(privateTarget,expectedTarget);
 else{
  const status=require('./app-native-production-initialization-config.cjs').configurationStatus(env);
  // The former manifest Secret is not needed; every other existing
  // production input must pass its format check before external access.
  if(Object.entries(status).some(([k,v])=>k!=='ZS_APP_PROD_TARGET_MANIFEST'&&v!=='present')||ownerLineUserId!==env.ZS_APP_PROD_OWNER_LINE_USER_ID||lineSecret!==env.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET||seed!==env.ZS_APP_PROD_KEY_SEED)fail('CONFIRMED_CONFIG');
 }
 let attempted=false;
 return async()=>{
  if(attempted)fail('REPEAT_NO_RETRY');attempted=true;
  const guard=await createExecutionGuard({env,event,proveMain,fetcher:githubFetcher,clock});
  const rawFetch=fetcher;
  let managementCalls=0,lastRate=null,initialSqlCalls=0,initialSqlAuthorized=false,initialSqlBodies=null,initialSqlLocalProof=null;
  const initialRateStop=(calls,at)=>{
   if(!lastRate)return 'missing';
   if(lastRate.calls!==calls)return 'intervening_call';
   const age=at-lastRate.at;
   if(!Number.isFinite(age)||age<0||age>30000)return 'stale';
   if([...lastRate.limits.values()].some(v=>v.t*1000<=age))return 'reset_elapsed';
   if([...lastRate.limits.values()].some(v=>v.r-(managementCalls-lastRate.calls)<60-managementCalls+10))return 'insufficient';
   return null;
  };
  const bootstrap=env.ZS_APP_PROD_BOOTSTRAP_TOKEN;
  if(standard){
   const {parseLimits}=require('./app-native-production-version-reset.cjs');
   fetcher=async(url,o)=>{
    if(typeof url!=='string'||!url.startsWith('https://api.cloudflare.com/client/v4/'))return rawFetch(url,o);
    if(url.endsWith('/graphql'))return rawFetch(url,o);
    if(++managementCalls>60){if(standardInitialUpload&&o.method==='PUT')report('STANDARD_UPLOAD_PRECHECK_STOP',{reason:'management_budget'});fail('STANDARD_MANAGEMENT_BUDGET');}
    const credential=o.headers?.authorization;
    if(standardBounded&&o.method==='POST'||standardInitialRead&&o.method!=='GET'){
     // No Worker calls, deployment, or arbitrary SQL. A separately checked
     // two-batch reader below may make these two exact D1 requests only.
     if(!initialSqlAuthorized||o.method!=='POST'||url!=='https://api.cloudflare.com/client/v4/accounts/'+target?.accountId+'/d1/database/'+target?.databaseId+'/query'||credential!=='Bearer '+bootstrap||!initialSqlBodies||initialSqlCalls>=2||o.body!==initialSqlBodies[initialSqlCalls])fail('STANDARD_INITIAL_SQL_SCOPE');
     if(typeof initialSqlLocalProof!=='function'||initialSqlLocalProof()!==true)fail('STANDARD_INITIAL_READ_SCOPE');
     const reason=initialRateStop(managementCalls-1,clock());
     if(reason){
      report('STANDARD_INITIAL_SQL_PRECHECK_STOP',{batch:initialSqlCalls+1,reason});fail('STANDARD_MANAGEMENT_RESERVE');
     }
     initialSqlCalls++;lastRate=null;
     report('STANDARD_INITIAL_SQL_DISPATCH',{batch:initialSqlCalls});
    }else if(o.method==='PUT'){
     const age=clock()-(lastRate?.at??-Infinity);
     if(credential!=='Bearer '+bootstrap||!lastRate||standardInitialUpload&&lastRate.calls!==managementCalls-1||age<0||age>30000||[...lastRate.limits.values()].some(v=>v.t*1000<=age||v.r<60-managementCalls+11)){if(standardInitialUpload)report('STANDARD_UPLOAD_PRECHECK_STOP',{reason:'management_reserve'});fail('STANDARD_MANAGEMENT_RESERVE');}
     lastRate=null;
    }else if(credential==='Bearer '+bootstrap)lastRate=null;
    const at=clock(),upload=standardInitialUpload&&o.method==='PUT';let res;
    if(upload)report('STANDARD_UPLOAD_HTTP_DISPATCH');
    try{res=await rawFetch(url,o)}catch(e){if(upload)report('STANDARD_UPLOAD_TRANSPORT_FAILURE');throw e;}
    if(upload)report('STANDARD_UPLOAD_HTTP_RESULT',{status:res?.status});
    if(standardBounded&&o.method==='POST')report('STANDARD_INITIAL_SQL_HTTP_RESULT',{batch:initialSqlCalls,status:res?.status});
    const raw=res?.headers?.get('ratelimit');
    if(raw!=null){
     const limits=parseLimits(raw,['r','t']);
     if([...limits.values()].some(v=>v.r<60-managementCalls+10))fail('STANDARD_MANAGEMENT_RESERVE');
     if(standardBounded){
      const policyRaw=res.headers.get('ratelimit-policy');
      if(policyRaw!=null){
       const policies=parseLimits(policyRaw,['q','w']);
       if(policies.size!==limits.size||[...limits].some(([name,v])=>!policies.has(name)||policies.get(name).q<=0||policies.get(name).w<=0||v.r>policies.get(name).q||v.t>policies.get(name).w))fail('STANDARD_MANAGEMENT_RESERVE');
      }
     }
     if(credential==='Bearer '+bootstrap&&o.method==='GET'&&res?.ok===true&&res.redirected===false)lastRate={at,limits,calls:managementCalls};
    }
    return res;
   };
  }
  if(confirmed){
   const prepared=await require('./app-native-production-metadata.cjs').supplyVersionInputs({env,read,proveMain,fetcher,githubFetcher,
    verifyPreparation:()=>guard.verifyPreparation({operation,targetHash:confirmedInfrastructureHash})});
   if(prepared?.receiptMetadataVerified!==true||prepared.receiptHistoryVerified!==true||prepared.receiptLiveProbePerformed!==false||prepared.lineConsoleEvidenceVerified!==true||prepared.lineAuthenticationVerified!==false)fail('CONFIRMED_METADATA');
   capture(prepared.privateTarget,prepared.expectedTarget);
   if(targetHash!==confirmedInfrastructureHash)fail('CONFIRMED_TARGET');
   const same=t=>JSON.stringify(t)===JSON.stringify(input);
   const line=structuredClone(prepared.line);
   verifyLine=async({target:t})=>{if(!same(t))fail('CONFIRMED_TARGET');return structuredClone(line)};
   verifyReceipt=async({target:t})=>same(t);
   report('CONFIRMED_METADATA_VERIFIED',{lineAuthenticationVerified:false,receiptLiveProbePerformed:false});
  }
  const witness={operation,target};
  const verifyScope=()=>standardRead?guard.verifyInitialRead(witness):guard.verify(witness);
  await verifyScope();
  if(standard&&!standardRead)await guard.verifyStandardReadiness({target});
  const plan=buildPlan(),gate=createReadOnlyFetch(input.accountId,fetcher,plan,versionOnly||standard);
  gate.bindDatabase(target.databaseId);
  let authorized=false,putAttempted=false,versionAttempted=false,expectedVersionBody=null,acknowledgedId=null,versionRead=false,versionPack=null;
  const accountRoot='https://api.cloudflare.com/client/v4/accounts/'+target.accountId;
  const endpoint=accountRoot+'/workers/scripts/'+spec.worker;
  const versions=accountRoot+'/workers/workers/'+target.workerId+'/versions';
  let knownVersionIds=new Set(),standardPack=null,standardQuota=null,initialRetained=null;
  const quotaScope={operation,revision:env.GITHUB_SHA,targetHash};
  // Version POST and legacy PUT have disjoint transport scopes. Only the
  // exact bytes generated from the checked package are accepted for POST.
  // No deployment endpoint or fallback is admitted by the version executor.
  const scopedFetch=async(url,o)=>{
   if(o?.redirect!=='manual')fail('HTTP_SCOPE');
   if(o.method==='GET'){
    if(standard){
     if(o.body!==undefined)fail('HTTP_SCOPE');
     if(url===versions+'?page=1&per_page=100'){
      const response=await gate.read(url,o);
      if(response?.ok!==true||response.redirected!==false)fail('STANDARD_INVENTORY');
      const inv=verifyRetainedStandardInventory(await response.clone().json(),retainedPin.hash,putAttempted);
      knownVersionIds=new Set([inv.retained,...(inv.fresh?[inv.fresh]:[])]);
      return response;
     }
     if([...knownVersionIds].some(id=>url===versions+'/'+id+'?include=modules'||url===endpoint+'/versions/'+id))return fetcher(url,o);
    }
    if(!versionOnly&&url===endpoint+'/content/v2'&&putAttempted)return fetcher(url,o);
    if(versionOnly&&acknowledgedId!==null&&url===versions+'/'+acknowledgedId+'?include=modules'){
     if(versionRead||o.body!==undefined)fail('HTTP_SCOPE');versionRead=true;
     return fetcher(url,o);
    }
    return gate.read(url,o);
   }
   if(versionOnly&&url===versions+'?deploy=false'){
    if(o.method!=='POST'||!authorized||versionAttempted||expectedVersionBody===null||o.body!==expectedVersionBody)fail('HTTP_SCOPE');
    versionAttempted=true;expectedVersionBody=null;
    const response=await fetcher(url,o);
    return {ok:response.ok,redirected:response.redirected,json:async()=>{
     const body=await response.json(),id=body?.result?.id;
     if(body?.success===true&&typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))acknowledgedId=id;
     return body;
    }};
   }
   if(versionOnly||standardRead)return gate.read(url,o);
   if(o.method!=='PUT'||url!==endpoint||!authorized||putAttempted||!(o.body instanceof FormData))fail('HTTP_SCOPE');
   if(standard){
    if(!standardPack)fail('STANDARD_PACKAGE');
    const expected=require('./app-native-production-initialization-transport.cjs').uploadForm({...standardPack,metadata:{...standardPack.metadata,cache_options:{enabled:false},logpush:false}});
    const keys=[...expected.keys()],actual=[...o.body.keys()];
    if(JSON.stringify(keys)!==JSON.stringify(actual))fail('STANDARD_PACKAGE');
    for(const k of keys){
     const a=o.body.get(k),e=expected.get(k);
     if(!(a instanceof File)||!(e instanceof File)||a.name!==e.name||a.type!==e.type||a.size!==e.size||await a.text()!==await e.text())fail('STANDARD_PACKAGE');
    }
   }
   if(standardInitialUpload){
    let reason='rate_refresh';
    try{await refreshRate(false);reason='local_proof';guard.assertStandardLocal({...witness,mutation:true});
     reason='quota';verifyStandardInitialQuota(standardQuota,clock(),quotaScope);reason='window';assertInitializationWindow(standardPack,clock(),'create');
    }catch(e){report('STANDARD_UPLOAD_PRECHECK_STOP',{reason});throw e;}
   }
   putAttempted=true;
   return fetcher(url,o);
  };
  const transport=createTransport(env,standard?'standard':versionOnly?'version':'deploy',{fetcher:scopedFetch,proveMain,now:clock,report,authorizeMutation:async a=>{
   if(standardRead||a.operation!==operation||targetCommitment(a.target)!==targetHash)fail('MUTATION_SCOPE');
   if(standard)await guard.verifyStandardReadiness({target});
   await guard.consume(witness);authorized=true;return true;
  }});
  const retainedInspection=()=>transport.inspectRetainedClosed({expectedTarget:target,expectedRetainedVersionHash:retainedPin.hash,verifyRetainedVersion:(v,id,db)=>require('./app-native-production-version-reset.cjs').validateVersion(v,id,retainedPin,db,clock())});
  const checkedSurface=async()=>{
   const s=standardInitialUpload?(initialRetained=await retainedInspection()).before:await transport.surface();
   if(targetCommitment({accountId:target.accountId,workerId:s.workerId,databaseId:s.databaseId})!==targetHash)fail('TARGET_CHANGED');
   return s;
  };
  const refreshRate=async(deployed,batch)=>{
   const r=await gate.read(accountRoot+'/workers/workers?page=1&per_page=100',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+bootstrap,accept:'application/json'},signal:AbortSignal.timeout(15000)});
   if(r?.ok!==true||r.redirected!==false)fail('STANDARD_INITIAL_RATE_HTTP');
   let b;try{b=await r.json()}catch{fail('STANDARD_INITIAL_RATE_RESPONSE')}
   const w=b?.result?.[0],i=b?.result_info;
   if(b?.success!==true||b.errors!=null&&(!Array.isArray(b.errors)||b.errors.length)||!Array.isArray(b.result)||b.result.length!==1||i?.page!==1||i.count!==1||i.total_count!==1||i.total_pages!==undefined&&i.total_pages!==1||w?.id!==target.workerId||w.name!==spec.worker||(deployed?typeof w.deployed_on!=='string'||!Number.isFinite(Date.parse(w.deployed_on)):w.deployed_on!==null)||w.subdomain?.enabled!==false||w.subdomain?.previews_enabled!==false)fail('STANDARD_INITIAL_RATE_TARGET');
   const reason=initialRateStop(managementCalls,clock());
   if(reason){if(batch!==undefined)report('STANDARD_INITIAL_SQL_PRECHECK_STOP',{batch,reason});fail('STANDARD_MANAGEMENT_RESERVE');}
   return true;
  };
  const inspector=createSchemaInspector({env,fetcher:gate.read,proveMain,clock,report,plan});
  const standardInspect=async args=>{
   if(!confirmed)return inspector(args);
   if(args.databaseId!==target.databaseId||args.quota!==standardQuota?.d1)fail('SCHEMA_TARGET');
   const evidence=require('./app-native-production-initialization-evidence.cjs');
   const verifyQ=()=>standardInitialUpload?verifyStandardInitialQuota(standardQuota,clock(),quotaScope):verifyCombinedQuota(standardQuota,clock());
   const assertScope=async()=>{verifyQ();if(await (standardInitialUpload?guard.verifyStandardSql(witness):verifyScope())!==true||await proveMain(env.GITHUB_SHA)!==true)fail('STANDARD_INITIAL_SCOPE');verifyQ();return true};
   let result;
   if(standardInitialUpload){
    initialSqlLocalProof=()=>{verifyQ();return guard.assertStandardLocal(witness)};
    initialSqlBodies=evidence.boundedSchemaReadPlan(plan).map(batch=>JSON.stringify({batch}));
    initialSqlAuthorized=true;
    const beforeRead=async batch=>{
     if(batch!==initialSqlCalls+1||batch<1||batch>2)fail('STANDARD_INITIAL_SQL_SCOPE');
     await assertScope();await refreshRate(false,batch);if(initialSqlLocalProof()!==true)fail('STANDARD_INITIAL_SCOPE');
     report('STANDARD_INITIAL_SQL_RESERVE_VERIFIED',{batch});return true;
    };
    try{result=await evidence.createBoundedTargetInspector({plan,target,token:bootstrap,fetcher,clock,assertScope,beforeRead,onBatchVerified:data=>report('STANDARD_INITIAL_SQL_BATCH_VERIFIED',data)})()}
    finally{initialSqlAuthorized=false;initialSqlLocalProof=null;lastRate=null;}
    if(initialSqlCalls!==2)fail('STANDARD_INITIAL_SQL_SCOPE');
   }else result=await evidence.createBoundedTargetInspector({plan,target,token:bootstrap,fetcher,clock,assertScope})();
   if(result.currentSchemaVerified!==true||result.currentBusinessRowsVerified!==true||result.rowsWritten!==0||result.rowsRead>2048)fail('SCHEMA_TARGET_UNVERIFIED');
   report('READ_METRICS',{reads:result.rowsRead,writes:0});return {state:'verified'};
  };
  if(standard)await verifyEmptyPages({account:target.accountId,token:bootstrap,fetcher:gate.read});
  if(standardRead){
   // No mutation permit, owner readiness, publication record or deployed
   // initialization window. Same target/package/retained evidence, fresh
   // strict metrics; NO_DATA is reported but does not authorize even SQL.
   const retained=await transport.inspectRetainedClosed({expectedTarget:target,expectedRetainedVersionHash:retainedPin.hash,verifyRetainedVersion:(v,id,db)=>require('./app-native-production-version-reset.cjs').validateVersion(v,id,retainedPin,db,clock())});
   if(retained.before.workerId!==target.workerId||retained.before.databaseId!==target.databaseId)fail('STANDARD_TARGET');
   const line=await verifyLine({target:input});
   if(!line||await verifyReceipt({target:input})!==true)fail('DEPENDENCY_PROOF');
   const t=clock(),from=Math.floor(t/1000);
   // A disposable local package validation only; these dates are never
   // uploaded, retained as a permit, or reported as a runtime window.
   prepareInitializationPackage({input,line,ownerLineUserId,seed,lineSecret,mode:'active',from,until:from+1800,now:t,read});
   await verifyScope();
   const q=await require('./app-native-production-initialization-evidence.cjs').collectInitialQuotaEvidence({account:target.accountId,token:env.ZS_APP_PROD_ANALYTICS_TOKEN,fetcher:gate.read,clock});
   const common={targetHash,retainedVersionVerified:true,closedSurfaceVerified:true,day:q.day,d1State:q.d1.state,workerState:q.worker.state,accountQuotaVerified:q.accountQuotaVerified,publicationAllowed:false,deploymentAllowed:false,registrationVerified:false,windowStarted:false,rowsWritten:0};
   if(standardInitialRead){
    // GEN101: distinct owner-approved, run-bound read-only operation.
    // Do not convert missing account totals to zero or authorize any mutation.
    const {verifyQuota}=require('./app-native-production-initialization-package.cjs');
    const evidence=require('./app-native-production-initialization-evidence.cjs');
    const budget=require('./app-native-production-init-budget.cjs').plannedInitialBudget();
    if(plan.digest!==evidence.schemaDigest||budget.reads>=50000||budget.writes>=2000||budget.workerRequests>=1000||targetHash!==confirmedInfrastructureHash)fail('STANDARD_INITIAL_READ_SCOPE');
    const started=clock(),day=q.day;
    const verifyInitialQuota=()=>{
     const at=clock(),valid=x=>x?.day===day&&Number.isFinite(Date.parse(x.observedAt))&&Date.parse(x.observedAt)<=at&&at-Date.parse(x.observedAt)<=300000;
     if(at<started||at-started>300000||new Date(at).toISOString().slice(0,10)!==day||!valid(q.d1)||!valid(q.worker)||!['observed','NO_DATA'].includes(q.d1.state)||!['observed','NO_DATA'].includes(q.worker.state)||q.d1.state==='NO_DATA'&&('rowsRead'in q.d1||'rowsWritten'in q.d1)||q.worker.state==='NO_DATA'&&'requests'in q.worker)fail('STANDARD_INITIAL_QUOTA_SCOPE');
     if(q.d1.state==='observed')verifyQuota(q.d1,at);
     if(q.worker.state==='observed'&&(!Number.isSafeInteger(q.worker.requests)||q.worker.requests<0||q.worker.withinReserve!==true||q.worker.requests+1000>=70000))fail('STANDARD_INITIAL_QUOTA_SCOPE');
     if(q.accountQuotaVerified)verifyCombinedQuota({d1:q.d1,worker:q.worker},at);
     return true;
    };
    const assertScope=async()=>{verifyInitialQuota();if(await verifyScope()!==true||await proveMain(env.GITHUB_SHA)!==true)fail('STANDARD_INITIAL_READ_SCOPE');return verifyInitialQuota()};
    await assertScope();
    initialSqlLocalProof=()=>verifyInitialQuota()===true&&guard.assertInitialReadLocal(witness)===true;
    initialSqlBodies=evidence.boundedSchemaReadPlan(plan).map(batch=>JSON.stringify({batch}));
    // Refresh the same bootstrap credential's measured reserve from the
    // fixed Worker inventory GET immediately before each SQL batch. No
    // inferred rate sample from a headerless deployment list or D1 response.
    const beforeRead=async batch=>{
     if(batch!==initialSqlCalls+1||batch<1||batch>2)fail('STANDARD_INITIAL_SQL_SCOPE');
     await assertScope();
     await refreshRate(false,batch);
     if(initialSqlLocalProof()!==true)fail('STANDARD_INITIAL_READ_SCOPE');
     report('STANDARD_INITIAL_SQL_RESERVE_VERIFIED',{batch});
     return true;
    };
    initialSqlAuthorized=true;
    let inspected;
    try{inspected=await evidence.createBoundedTargetInspector({plan,target,token:bootstrap,fetcher,clock,assertScope,beforeRead,onBatchVerified:data=>report('STANDARD_INITIAL_SQL_BATCH_VERIFIED',data)})()}
    finally{initialSqlAuthorized=false;initialSqlLocalProof=null;lastRate=null;}
    if(initialSqlCalls!==2||inspected.rowsWritten!==0||inspected.rowsRead>2048||inspected.currentSchemaVerified!==true||inspected.currentBusinessRowsVerified!==true)fail('STANDARD_INITIAL_READ_UNVERIFIED');
    // Recheck the same retained artifact and isolation after the bounded SQL.
    const after=await transport.inspectRetainedClosed({expectedTarget:target,expectedRetainedVersionHash:retainedPin.hash,verifyRetainedVersion:(v,id,db)=>require('./app-native-production-version-reset.cjs').validateVersion(v,id,retainedPin,db,clock())});
    if(after.pre.retained!==retained.pre.retained||JSON.stringify(after.old)!==JSON.stringify(retained.old))fail('STANDARD_RETAINED_CHANGED');
    // This is the separately planned postcondition, not a retry of the
    // successful precondition. The original one-shot gate is unchanged.
    const postGate=createReadOnlyFetch(target.accountId,fetcher,plan);
    await verifyEmptyPages({account:target.accountId,token:bootstrap,fetcher:postGate.read});
    await assertScope();
    report('READ_METRICS',{reads:inspected.rowsRead,writes:0});
    return {...common,state:'standard-initial-read-evidence-verified',currentSchemaVerified:true,currentBusinessRowsVerified:true,rowsRead:inspected.rowsRead,schemaDigest:evidence.schemaDigest,plannedInitialBudget:{reads:budget.reads,writes:budget.writes,workerRequests:budget.workerRequests}};
   }
   if(!q.accountQuotaVerified){await verifyScope();return {...common,state:'standard-read-evidence-blocked',currentSchemaVerified:false,currentBusinessRowsVerified:false};}
   standardQuota={d1:q.d1,worker:q.worker};verifyCombinedQuota(standardQuota,clock());
   if((await standardInspect({quota:q.d1,databaseId:target.databaseId}))?.state!=='verified')fail('SCHEMA_TARGET_UNVERIFIED');
   await verifyScope();verifyCombinedQuota(standardQuota,clock());
   return {...common,state:'standard-read-evidence-verified',currentSchemaVerified:true,currentBusinessRowsVerified:true};
  }
  const result=await prepareClosedDeployment({operation,env,privateTarget:input,ownerLineUserId,lineSecret,seed,read,proveMain,clock,report,...(standard?{expectedTarget:target,expectedRetainedVersionHash:retainedPin.hash}:{}),
   transport:standard?{surface:checkedSurface,uploadRetainedClosed:args=>transport.uploadRetainedClosed({...args,beforeWindow:()=>guard.verifyStandardReadiness({target}),verifyRetainedVersion:(v,id,db)=>require('./app-native-production-version-reset.cjs').validateVersion(v,id,retainedPin,db,clock()),preparePackage:async time=>{standardPack=await args.preparePackage(time);return standardPack}})}:versionOnly?{surface:checkedSurface,createClosedVersion:async args=>{
    if(expectedVersionBody!==null||versionAttempted)fail('VERSION_REPEAT_NO_RETRY');
    versionPack=args.pack;
    expectedVersionBody=JSON.stringify(buildClosedVersionRequest(args.pack,target.workerId).body);
    return transport.createClosedVersion(args);
   }}:{surface:checkedSurface,uploadClosed:transport.uploadClosed},
   verifyExecution:async()=>guard.verify(witness),
   verifyLine:async({target:t})=>{
    const line=await verifyLine({target:t});
    prepareInitialIdentity(input,line,{ownerLineUserId});
    return line;
   },
   verifyReceipt:async({target:t})=>(await verifyReceipt({target:t}))===true,
   readQuota:async()=>{
    if(confirmed&&versionOnly)return collectInitialWorkerQuota({env,target,operation,guard,proveMain,readSurface:checkedSurface,fetcher:gate.read,clock});
    const q=standardInitialUpload?await collectStandardInitialQuota({env,target,operation,guard,proveMain,inspectIsolation:async()=>initialRetained?.before,fetcher:gate.read,clock,plan}):await collectQuota({account:target.accountId,token:env.ZS_APP_PROD_ANALYTICS_TOKEN,fetcher:gate.read,clock});
    if(standard)standardQuota=q;return q;
   },
   inspectSchema:args=>standard?standardInspect(args):args.initialQuota?createInitialWorkerSchemaInspector({env,target,operation,guard,proveMain,plan,fetcher,clock,report})(args):inspector(args)
  });
  if(standard){
   if(!putAttempted||!authorized||versionAttempted||!standardPack||result?.state!=='standard-closed-deployment-verified')fail('STANDARD_UNCONFIRMED');
   const standardWitness=buildStandardDeploymentWitness({pack:standardPack,result,seed,runId:Number(env.GITHUB_RUN_ID),publicationRecordId:Number(event.inputs.publication_record),closureRecordId:Number(event.inputs.closure_record)});
   return {...result,standardWitness,deploymentAllowed:false,publicationAllowed:false};
  }
  if(versionOnly){
   if(!versionAttempted||putAttempted||!authorized||acknowledgedId===null||!versionRead||result?.state!=='closed-version-verified')fail('VERSION_UNCONFIRMED');
   const witness=buildVersionWitness({pack:versionPack,revision:env.GITHUB_SHA,targetHash,versionId:acknowledgedId,seed,runId:Number(env.GITHUB_RUN_ID)});
   return {...result,targetHash,versionWitness:witness,deploymentAllowed:false,publicationAllowed:false};
  }else if(!putAttempted||!authorized||result?.state!=='closed-upload-verified')fail('UPLOAD_UNCONFIRMED');
  return {...result,targetHash,deploymentAllowed:false,publicationAllowed:false};
 };
}
function createClosedUploadExecutor(args){return createExecutor('closed-upload',args)}
function createClosedVersionExecutor(args){return createExecutor('closed-version-create',args)}
function createStandardClosedExecutor(args){return createExecutor('standard-closed-upload',args)}
function createStandardReadExecutor(args){return createExecutor('standard-read-evidence',args)}
function createConfirmedStandardInitialReadExecutor({env,event,read,proveMain,fetcher,githubFetcher,clock,report}={}){
 return createExecutor('standard-initial-read-evidence',{env,event,read,proveMain,fetcher,githubFetcher,clock,report,ownerLineUserId:env?.ZS_APP_PROD_OWNER_LINE_USER_ID,lineSecret:env?.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET,seed:env?.ZS_APP_PROD_KEY_SEED},true);
}
function createConfirmedStandardReadExecutor({env,event,read,proveMain,fetcher,githubFetcher,clock,report}={}){
 return createExecutor('standard-read-evidence',{env,event,read,proveMain,fetcher,githubFetcher,clock,report,ownerLineUserId:env?.ZS_APP_PROD_OWNER_LINE_USER_ID,lineSecret:env?.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET,seed:env?.ZS_APP_PROD_KEY_SEED},true);
}
// Confirmed standard operation: exact manual permit and readiness only.
function createConfirmedStandardClosedExecutor({env,event,read,proveMain,fetcher,githubFetcher,clock,report}={}){
 return createExecutor('standard-closed-upload',{env,event,read,proveMain,fetcher,githubFetcher,clock,report,ownerLineUserId:env?.ZS_APP_PROD_OWNER_LINE_USER_ID,lineSecret:env?.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET,seed:env?.ZS_APP_PROD_KEY_SEED},true);
}
// Production-only adapter: callers cannot inject target, LINE or receipt
// proof callbacks. A future reviewed workflow must provide its own exact
// run permit. No CLI and no workflow trigger are introduced in GEN16.
function createConfirmedClosedVersionExecutor({env,event,read,proveMain,fetcher,githubFetcher,clock,report}={}){
 return createExecutor('closed-version-create',{env,event,read,proveMain,fetcher,githubFetcher,clock,report,ownerLineUserId:env?.ZS_APP_PROD_OWNER_LINE_USER_ID,lineSecret:env?.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET,seed:env?.ZS_APP_PROD_KEY_SEED},true);
}

// Confirmed non-destructive recovery. Distinct permit and first-version
// witness; never make a second recovery, never activate the predecessor.
function createConfirmedRecoveryVersionExecutor({env,event,read,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{}}={}){
 const operation='recover-closed-version',approval='production-initialization-recover';
 if(env?.GITHUB_ACTOR_ID!==ownerId||env.GITHUB_ACTOR!==owner||event?.sender?.id!==Number(ownerId)||event.sender.login!==owner||event?.inputs?.operation!==operation||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==approval||[read,proveMain,fetcher,githubFetcher,clock,report].some(v=>typeof v!=='function'))fail('RECOVERY_SCOPE');
 const status=require('./app-native-production-initialization-config.cjs').configurationStatus(env);
 if(Object.entries(status).some(([k,v])=>k!=='ZS_APP_PROD_TARGET_MANIFEST'&&v!=='present'))fail('CONFIRMED_CONFIG');
 let attempted=false;
 return async()=>{
  if(attempted)fail('REPEAT_NO_RETRY');attempted=true;
  const guard=await createExecutionGuard({env,event,proveMain,fetcher:githubFetcher,clock});
  await guard.verifyPreparation({operation,targetHash:confirmedInfrastructureHash});
  const ack=require('./app-native-production-ack-reconcile.cjs');
  const ackEvidence=event.inputs.witness_record===String(ack.ackRecordId)?await ack.readAcknowledgedRecoveryEvidence({env,event,guard,proveMain,fetcher:githubFetcher,clock}):undefined;
  const oldWitness=ackEvidence?undefined:await readVersionWitnessRecord({env,event,targetHash:confirmedInfrastructureHash,fetcher:githubFetcher,clock,requireImmediateSuccessor:true,verifyRecoveryPredecessor:guard.verifyRecoveryPredecessor});
  const predecessor=ackEvidence??oldWitness;
  if(!ackEvidence&&(oldWitness.kind!=='zs-prod-closed-version-witness-v1'||oldWitness.predecessorVersionHash!==undefined)||clock()<predecessor.window.until*1000)fail('RECOVERY_WINDOW');
  const prepared=await require('./app-native-production-metadata.cjs').supplyVersionInputs({env,read,proveMain,fetcher,githubFetcher,verifyPreparation:()=>guard.verifyPreparation({operation,targetHash:confirmedInfrastructureHash})});
  if(prepared?.receiptMetadataVerified!==true||prepared.receiptHistoryVerified!==true||prepared.receiptLiveProbePerformed!==false||prepared.lineConsoleEvidenceVerified!==true||prepared.lineAuthenticationVerified!==false)fail('CONFIRMED_METADATA');
  const target=Object.freeze({...prepared.expectedTarget}),input=prepared.privateTarget,seed=env.ZS_APP_PROD_KEY_SEED,ownerLineUserId=env.ZS_APP_PROD_OWNER_LINE_USER_ID,lineSecret=env.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET;
  const targetHash=verifyPrivateInputs({env,privateTarget:input,expectedTarget:target,ownerLineUserId,lineSecret,seed});
  if(targetHash!==confirmedInfrastructureHash)fail('CONFIRMED_TARGET');
  const scope={operation,target};await guard.verify(scope);
  const plan=buildPlan(),gate=createReadOnlyFetch(target.accountId,fetcher,plan,true);
  const prefix='https://api.cloudflare.com/client/v4/accounts/'+target.accountId,versions=prefix+'/workers/workers/'+target.workerId+'/versions';
  let inventory;try{const resp=await gate.read(versions+'?page=1&per_page=100',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN,accept:'application/json'},signal:AbortSignal.timeout(15000)});if(!resp?.ok||resp.redirected!==false)fail('VERSION_INVENTORY');inventory=await resp.json()}catch{fail('VERSION_INVENTORY')}
  const oldVersionId=resolveInitialVersion(inventory,predecessor);
  const args={input,line:prepared.line,ownerLineUserId,seed,lineSecret,mode:'active',read},oldPack=prepareInitializationPackage({...args,...(ackEvidence?{input:{...input,revision:ackEvidence.revision}}:{}),from:predecessor.window.from,until:predecessor.window.until,now:predecessor.window.from*1000});
  if(ackEvidence){if(oldPack.digest!==ackEvidence.packageDigest)fail('ACK_RECOVERY_PACKAGE_CHANGED');}
  else verifyVersionWitness(oldWitness,{pack:oldPack,revision:env.GITHUB_SHA,targetHash,versionId:oldVersionId,seed,runId:oldWitness.runId});
  let authorized=false,posted=false,expectedBody=null,acknowledgedId=null,oldRead=false,newRead=false;
  const scopedFetch=async(url,o)=>{
   if(o?.redirect!=='manual')fail('HTTP_SCOPE');
   if(o.method==='GET'&&o.body===undefined){
    if(url===versions+'/'+oldVersionId+'?include=modules'){if(oldRead||posted)fail('HTTP_SCOPE');oldRead=true;return fetcher(url,o)}
    if(acknowledgedId!==null&&url===versions+'/'+acknowledgedId+'?include=modules'){if(newRead||!posted)fail('HTTP_SCOPE');newRead=true;return fetcher(url,o)}
    return gate.read(url,o);
   }
   if(o.method!=='POST'||url!==versions+'?deploy=false'||!authorized||!oldRead||posted||expectedBody===null||o.body!==expectedBody)fail('HTTP_SCOPE');
   posted=true;expectedBody=null;
   const response=await fetcher(url,o);
   return {ok:response.ok,redirected:response.redirected,json:async()=>{const b=await response.json(),id=b?.result?.id;if(b?.success===true&&typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id)&&id!==oldVersionId)acknowledgedId=id;return b}};
  };
  const transport=createTransport(env,'version',{fetcher:scopedFetch,proveMain,now:clock,report,authorizeMutation:async a=>{if(a.operation!==operation||targetCommitment(a.target)!==targetHash)fail('MUTATION_SCOPE');await guard.consume(scope);authorized=true;return true}});
  const checkSurface=async()=>{const s=await transport.surface(oldVersionId);if(s.workerId!==target.workerId||s.databaseId!==target.databaseId||s.publicEnabled!==false||s.previewEnabled!==false||s.routesEmpty!==true||s.cronEmpty!==true||s.evidence!=='closed-version-inventory')fail('RECOVERY_SURFACE');return s};
  await checkSurface();
  const q=await collectInitialWorkerQuota({env,target,operation,guard,proveMain,readSurface:checkSurface,fetcher:gate.read,clock});
  const quotaScope={operation,revision:env.GITHUB_SHA,targetHash};
  if(q.worker.state!=='NO_DATA')await require('./app-native-production-initialization-inspect.cjs').verifyEmptyPages({account:target.accountId,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher:gate.read});
  const assertScope=async()=>{verifyOperationQuota(q,clock(),quotaScope);if(await proveMain(env.GITHUB_SHA)!==true||await guard.verify(scope)!==true)fail('RECOVERY_SCOPE');verifyOperationQuota(q,clock(),quotaScope);return true};
  const inspect=require('./app-native-production-initialization-evidence.cjs').createBoundedTargetInspector({plan,target,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher,assertScope,clock});
  const schema=await inspect();
  if(schema.currentSchemaVerified!==true||schema.currentBusinessRowsVerified!==true||schema.rowsWritten!==0||schema.rowsRead>2048)fail('SCHEMA');
  report('READ_METRICS',{reads:schema.rowsRead,writes:0});
  await assertScope();
  const now=clock(),from=Math.floor(now/1000),pack=prepareInitializationPackage({...args,from,until:from+1800,now});
  if(!ackEvidence&&pack.digest!==oldPack.digest)fail('RECOVERY_PACKAGE_CHANGED');
  expectedBody=JSON.stringify(buildClosedVersionRequest(pack,target.workerId).body);
  const result=await transport.recoverClosedVersion({pack,oldPack,oldWitness,ackEvidence,oldVersionId,expectedTarget:target,quota:q,approval,seed});
  if(!posted||!authorized||!oldRead||!newRead||acknowledgedId===null||result?.state!=='closed-version-verified')fail('VERSION_UNCONFIRMED');
  return {...result,targetHash,window:pack.window,versionWitness:buildVersionWitness({pack,revision:env.GITHUB_SHA,targetHash,versionId:acknowledgedId,seed,runId:Number(env.GITHUB_RUN_ID),predecessorVersionHash:predecessor.versionHash}),deploymentAllowed:false,publicationAllowed:false};
 };
}

// Closed activation uses a different one-shot permit and only a previously
// verified first version. The production wrapper reconstructs its private
// manifest and authenticates the durable witness; injected inputs are offline.
function createLaterExecutor(operation,{env,event,read,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{},privateTarget,expectedTarget,line,witness,activationWitness,ownerLineUserId,lineSecret,seed}={},confirmed=false){
 const pub=operation==='publish-initialization',replace=operation==='replace-closed';
 if(!pub&&!replace&&operation!=='closed-version-deploy')fail('OPERATION');
 const operationApproval=pub?'production-initialization-publish':replace?'production-initialization-close':approval;
 const closureRecord=Number(event?.inputs?.closure_record);
 if(env?.GITHUB_ACTOR_ID!==ownerId||env.GITHUB_ACTOR!==owner||event?.sender?.id!==Number(ownerId)||event.sender.login!==owner||event?.inputs?.operation!==operation||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==operationApproval||pub&&(event.inputs.owner_ready!=='true'||!/^[1-9][0-9]*$/.test(event.inputs.closure_record||'')||!Number.isSafeInteger(closureRecord)))fail('APPROVAL');
 if([read,proveMain,fetcher,githubFetcher,clock,report].some(v=>typeof v!=='function'))fail('DEPENDENCIES');
 if(confirmed){
  if([privateTarget,expectedTarget,line,witness,activationWitness].some(v=>v!==undefined))fail('CONFIRMED_SCOPE');
  const status=require('./app-native-production-initialization-config.cjs').configurationStatus(env);
  if(Object.entries(status).some(([k,v])=>k!=='ZS_APP_PROD_TARGET_MANIFEST'&&v!=='present')||ownerLineUserId!==env.ZS_APP_PROD_OWNER_LINE_USER_ID||lineSecret!==env.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET||seed!==env.ZS_APP_PROD_KEY_SEED)fail('CONFIRMED_CONFIG');
 }else{
  verifyPrivateInputs({env,privateTarget,expectedTarget,ownerLineUserId,lineSecret,seed});
  privateTarget=structuredClone(privateTarget);expectedTarget=structuredClone(expectedTarget);line=structuredClone(line);witness=structuredClone(witness);activationWitness=structuredClone(activationWitness);
 }
 let attempted=false;
 return async()=>{
  if(attempted)fail('REPEAT_NO_RETRY');attempted=true;
  const guard=await createExecutionGuard({env,event,proveMain,fetcher:githubFetcher,clock});
  let standardManagement;
  if(confirmed){
   await guard.verifyPreparation({operation,targetHash:confirmedInfrastructureHash});
   const args={env,event,targetHash:confirmedInfrastructureHash,fetcher:githubFetcher,clock};
   if(pub||replace){activationWitness=await readActivationWitnessRecord(args);witness=activationWitness.kind==='zs-prod-standard-closed-deployment-witness-v1'?activationWitness:activationWitness.versionWitness}
   else witness=await readVersionWitnessRecord(args);
   if(pub&&activationWitness?.kind==='zs-prod-standard-closed-deployment-witness-v1'){standardManagement=createStandardPublicationManagement({fetcher,bootstrap:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,clock,report});fetcher=standardManagement.fetcher;}
   const remaining=witness.window.until-Math.floor(clock()/1000);
   if(!replace&&(remaining<(pub?900:1200)||Math.floor(clock()/1000)<witness.window.from))fail('WINDOW_TOO_SHORT');
   const prepared=await require('./app-native-production-metadata.cjs').supplyVersionInputs({env,read,proveMain,fetcher,githubFetcher,state:pub||replace?'closed-deployed':'undeployed',
    verifyPreparation:()=>guard.verifyPreparation({operation,targetHash:confirmedInfrastructureHash})});
   if(prepared?.receiptMetadataVerified!==true||prepared.receiptHistoryVerified!==true||prepared.receiptLiveProbePerformed!==false||prepared.lineConsoleEvidenceVerified!==true||prepared.lineAuthenticationVerified!==false)fail('CONFIRMED_METADATA');
   privateTarget=prepared.privateTarget;expectedTarget=prepared.expectedTarget;line=prepared.line;
  }
  const target=Object.freeze({...expectedTarget}),targetHash=verifyPrivateInputs({env,privateTarget,expectedTarget,ownerLineUserId,lineSecret,seed});
  if(confirmed&&targetHash!==confirmedInfrastructureHash)fail('CONFIRMED_TARGET');
  const scope={operation,target};await guard.verify(scope);
  const standard=(pub||replace)&&activationWitness?.kind==='zs-prod-standard-closed-deployment-witness-v1';
  if(standard){
   witness=activationWitness;
   if(confirmed&&witness.retainedVersionHash!==require('./app-native-production-version-reset.cjs').pins[1].hash||pub&&(Number(event.inputs.approval_record)!==witness.publicationRecordId||closureRecord!==witness.closureRecordId))fail('STANDARD_WITNESS_RECORD');
  }
  // Reconstruct the original binding window exactly; never restart it.
  const from=witness?.window?.from,until=witness?.window?.until;
  if(!Number.isSafeInteger(from)||!Number.isSafeInteger(until)||from>=until||until-from!==1800)fail('VERSION_RECORD');
  const pack=prepareInitializationPackage({input:privateTarget,line,ownerLineUserId,lineSecret,seed,mode:'active',from,until,now:from*1000,read});
  if(!replace)assertInitializationWindow(pack,clock(),pub?'publish':'activate');
  if(pub)await guard.verifyClosureReadiness({recordId:closureRecord,target,until});
  const plan=buildPlan(),gate=createReadOnlyFetch(target.accountId,fetcher,plan,!pub&&!replace);gate.bindDatabase(target.databaseId);
  const prefix='https://api.cloudflare.com/client/v4/accounts/'+target.accountId,versions=prefix+'/workers/workers/'+target.workerId+'/versions',script=prefix+'/workers/scripts/'+spec.worker;
  // Resolve the version only from the complete live inventory and match
  // the authenticated witness. Never accept a raw version ID from user input.
  let response,inventory;
  try{response=await gate.read(versions+'?page=1&per_page=100',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN,accept:'application/json'},signal:AbortSignal.timeout(15000)});
   if(!response?.ok||response.redirected!==false)fail('VERSION_INVENTORY');inventory=await response.json()}catch{fail('VERSION_INVENTORY')}
  const versionId=standard?verifyRetainedStandardInventory(inventory,witness.retainedVersionHash,true).fresh:resolveInitialVersion(inventory,witness);
  const standardProof=deploymentHash=>({pack,seed,revision:env.GITHUB_SHA,targetHash,versionHash:versionHash(versionId),retainedVersionHash:witness.retainedVersionHash,deploymentHash,runId:witness.runId,publicationRecordId:witness.publicationRecordId,closureRecordId:witness.closureRecordId});
  if(standard)verifyStandardDeploymentWitness(witness,standardProof(witness.deploymentHash));
  else verifyVersionWitness(witness,{pack,revision:env.GITHUB_SHA,targetHash,versionId,seed,runId:witness.runId});
  if(!await proveMain(env.GITHUB_SHA))fail('MAIN_CHANGED');
  let q;
  const quotaScope={operation:standard?'standard-publication':operation,revision:env.GITHUB_SHA,targetHash};
  const verifyQ=()=>standard?verifyStandardInitialQuota(q,clock(),quotaScope):verifyOperationQuota(q,clock(),quotaScope);
  if(!replace){
   if(standard)await verifyEmptyPages({account:target.accountId,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher:gate.read});
   q=confirmed&&!standard?await collectInitialWorkerQuota({env,target,operation,guard,proveMain,fetcher:gate.read,clock,readSurface:async()=>{
    // A separate GET-only instance checks the closed target before any
    // exception is minted; actual mutation uses its existing scoped transport.
    const probe=createTransport(env,pub?'publish':'activate',{fetcher:async(url,o)=>{if(o?.method!=='GET'||o.body!==undefined)fail('HTTP_SCOPE');return gate.read(url,o)},proveMain,now:clock,report,authorizeMutation:async()=>false});
    return probe.surface(pub?null:versionId,pub?undefined:witness.predecessorVersionHash);
   }}):standard&&confirmed?await collectStandardInitialQuota({env,target,operation:'standard-publication',guard,proveMain,fetcher:gate.read,clock,plan,inspectIsolation:async()=>{
    // Authenticate and read the deployed artifact, exact two-version
    // inventory and sole active deployment before any exceptional SQL.
    const readOptions={method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN,accept:'application/json'},signal:AbortSignal.timeout(15000)};
    const probe=createTransport(env,'publish',{fetcher:async(url,o)=>{
     if(o?.method!=='GET'||o.body!==undefined)fail('HTTP_SCOPE');
     if(url===script+'/content/v2')return fetcher(url,o);
     return gate.read(url,o);
    },proveMain,now:clock,report,authorizeMutation:async()=>false});
    const s=await probe.exactPackage(pack,true);
    const inv=await gate.read(versions+'?page=1&per_page=100',readOptions);
    if(inv?.ok!==true||inv.redirected!==false||verifyRetainedStandardInventory(await inv.json(),witness.retainedVersionHash,true).fresh!==versionId)fail('VERSION_INVENTORY');
    const resp=await fetcher(script+'/deployments',readOptions);
    if(resp?.ok!==true||resp.redirected!==false)fail('DEPLOYMENT_PROOF');
    const d=verifyStandardDeploymentList(await resp.json(),versionId);
    verifyStandardDeploymentWitness(witness,standardProof(deploymentCommitment(d.id)));
    return s;
   }}):await collectQuota({account:target.accountId,token:env.ZS_APP_PROD_ANALYTICS_TOKEN,fetcher:gate.read,clock});
   verifyQ();
   const publicationAuthorization=pub?await guard.verifyPublicationSchema({target}):undefined;
   const initial=confirmed&&!standard; // existing special operation remains unchanged
   if(standard&&confirmed){
    const local=()=>{verifyQ();assertInitializationWindow(pack,clock(),'publish');return guard.assertStandardLocal(scope)};
    const assertScope=async()=>{verifyQ();await guard.verifyStandardSql(scope);verifyQ();assertInitializationWindow(pack,clock(),'publish');return true};
    const evidence=require('./app-native-production-initialization-evidence.cjs');
    const beforeRead=async batch=>{
     await assertScope();
     await refreshStandardRateTarget({gate,target,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,deployed:true});
     if(local()!==true)fail('STANDARD_INITIAL_SCOPE');report('STANDARD_INITIAL_SQL_RESERVE_VERIFIED',{batch});return true;
    };
    standardManagement.arm(target,evidence.boundedSchemaReadPlan(plan).map(batch=>JSON.stringify({batch})),local);
    let r;
    try{r=await evidence.createBoundedTargetInspector({plan,target,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,fetcher,clock,assertScope,beforeRead,onBatchVerified:data=>report('STANDARD_INITIAL_SQL_BATCH_VERIFIED',data)})()}
    finally{standardManagement.disarm()}
    if(standardManagement.count()!==2)fail('STANDARD_INITIAL_SQL_SCOPE');
    if(r.currentSchemaVerified!==true||r.currentBusinessRowsVerified!==true||r.rowsWritten!==0||r.rowsRead>2048)fail('SCHEMA');
    report('READ_METRICS',{reads:r.rowsRead,writes:0});
   }else{
    const inspector=initial?createInitialWorkerSchemaInspector({env,target,operation,guard,proveMain,plan,fetcher,clock,report}):createSchemaInspector({env,fetcher:gate.read,proveMain,clock,report,plan,publicationAuthorization});
    if((await inspector({quota:q.d1,databaseId:target.databaseId,...(initial?{initialQuota:q}:{})}))?.state!=='verified')fail('SCHEMA');
   }
   report('PREFLIGHT_VERIFIED',{d1Reads:q.d1.rowsRead,d1Writes:q.d1.rowsWritten,workerRequests:q.worker.requests,workerState:q.worker.state||'observed',...(standard?{d1State:q.d1.state||'observed'}:{})});
  }
  let authorized=false,mutationAttempted=false,versionRead=false,contentReads=0,deploymentReads=0;
  const exactBody=JSON.stringify({strategy:'percentage',versions:[{version_id:versionId,percentage:100}]}),patchBody=JSON.stringify({subdomain:{enabled:true,previews_enabled:false}});
  const workerEndpoint=prefix+'/workers/workers/'+target.workerId;
  const scopedFetch=async(url,o)=>{
   if(o?.redirect!=='manual')fail('HTTP_SCOPE');
   if(o.method==='GET'&&url===versions+'/'+versionId+'?include=modules'){
    if(pub||replace||versionRead||mutationAttempted||o.body!==undefined)fail('HTTP_SCOPE');versionRead=true;return fetcher(url,o);
   }
   if(o.method==='GET'&&(url===script+'/content/v2'||url===script+'/deployments')){
    if(!pub&&!replace&&!mutationAttempted||o.body!==undefined)fail('HTTP_SCOPE');
    if(url.endsWith('/content/v2')){
     if(contentReads>=(pub||replace?2:1)||!mutationAttempted&&contentReads!==0)fail('HTTP_SCOPE');contentReads++;
    }else{
     if(deploymentReads>=(pub||standard&&replace?2:1)||!mutationAttempted&&deploymentReads!==0)fail('HTTP_SCOPE');deploymentReads++;
    }
    return fetcher(url,o);
   }
   if(!pub&&!replace&&url===script+'/deployments'&&o.method==='POST'){
    if(!authorized||mutationAttempted||!versionRead||o.body!==exactBody)fail('HTTP_SCOPE');
    mutationAttempted=true;return fetcher(url,o);
   }
   if(pub&&url===workerEndpoint&&o.method==='PATCH'){
    if(!authorized||mutationAttempted||contentReads!==1||deploymentReads!==1||o.body!==patchBody)fail('HTTP_SCOPE');
    if(standard&&confirmed){await refreshStandardRateTarget({gate,target,token:env.ZS_APP_PROD_BOOTSTRAP_TOKEN,deployed:true});guard.assertStandardLocal({...scope,mutation:true});verifyQ();assertInitializationWindow(pack,clock(),'publish');}
    mutationAttempted=true;return fetcher(url,o);
   }
   if(replace&&url===script&&o.method==='PUT'){
    if(!authorized||mutationAttempted||contentReads!==1||deploymentReads!==1||!(o.body instanceof FormData))fail('HTTP_SCOPE');
    const closed=closedPackage(),names=[...o.body.keys()];
    if(names.length!==2||new Set(names).size!==2||!names.includes('metadata')||!names.includes(closed.main)||JSON.stringify(JSON.parse(await o.body.get('metadata').text()))!==JSON.stringify(closed.metadata)||await o.body.get(closed.main).text()!==closed.modules[closed.main])fail('HTTP_SCOPE');
    mutationAttempted=true;return fetcher(url,o);
   }
   return gate.read(url,o);
  };
  const transport=createTransport(env,pub?'publish':replace?'close':'activate',{fetcher:scopedFetch,proveMain,now:clock,report,authorizeMutation:async a=>{
   if(a.operation!==operation||targetCommitment(a.target)!==targetHash)fail('MUTATION_SCOPE');
   if(pub)await guard.verifyClosureReadiness({recordId:closureRecord,target,until});
   await guard.consume(scope);authorized=true;return true;
  }});
  if(pub){
   const result=await transport.publishInitialization({pack,expectedTarget:target,versionId,...(standard?{standardWitness:witness}:{versionWitness:witness,activationWitness}),seed,quota:q,approval:operationApproval,observed:{schemaVerified:true,exclusive:true,revision:env.GITHUB_SHA,ownerReady:true,closureReady:true}});
   if(!mutationAttempted||!authorized||contentReads!==2||deploymentReads!==2||!['initialization-route-verified','initialization-route-verified-close-required'].includes(result?.state)||result.generalReleaseAllowed!==false||result.registrationVerified!==false)fail('PUBLICATION_UNCONFIRMED');
   return {...result,targetHash};
  }
  if(replace){
   // Only replace the exact, previously activated artifact. A failed
   // reconstruction leaves the already closed route unchanged.
   let deployments;
   try{
    const resp=await scopedFetch(script+'/deployments',{method:'GET',redirect:'manual',headers:{authorization:'Bearer '+env.ZS_APP_PROD_BOOTSTRAP_TOKEN,accept:'application/json'},signal:AbortSignal.timeout(15000)});
    if(resp?.ok!==true||resp.redirected!==false)fail('DEPLOYMENT_PROOF');const b=await resp.json();if(b?.success!==true)fail('DEPLOYMENT_PROOF');deployments=b.result?.deployments;
   }catch{fail('DEPLOYMENT_PROOF')}
   const d=deployments?.[0];
   if(!Array.isArray(deployments)||deployments.length!==1||d?.strategy!=='percentage'||!Array.isArray(d.versions)||d.versions.length!==1||d.versions[0]?.version_id!==versionId||d.versions[0].percentage!==100)fail('DEPLOYMENT_PROOF');
   if(standard)verifyStandardDeploymentWitness(witness,standardProof(deploymentCommitment(d.id)));
   else verifyActivationWitness(activationWitness,{versionWitness:witness,deploymentHash:deploymentCommitment(d.id),seed,runId:activationWitness?.runId});
   if(await transport.replaceClosed({approval:operationApproval,expectedPack:pack,...(standard?{standardWitness:witness}:{})})!==true||!mutationAttempted||!authorized||contentReads!==2||deploymentReads!==(standard?2:1))fail('CLOSURE_UNCONFIRMED');
   return {state:'closed-artifact-verified',targetHash,publicationAllowed:false};
  }
  const result=await transport.activateClosedVersion({pack,expectedTarget:target,versionId,witness,seed,quota:q,approval:operationApproval});
  if(!mutationAttempted||!authorized||!versionRead||contentReads!==1||deploymentReads!==1||result?.state!=='closed-deployment-verified'||result.publicationAllowed!==false)fail('ACTIVATION_UNCONFIRMED');
  const activeWitness=buildActivationWitness({versionWitness:witness,deploymentHash:result.deploymentHash,seed,runId:Number(env.GITHUB_RUN_ID)});
  return {...result,targetHash,versionWitness:witness,activationWitness:activeWitness,publicationAllowed:false};
 };
}
function createClosedActivationExecutor(args){return createLaterExecutor('closed-version-deploy',args)}
function createPublicationExecutor(args){return createLaterExecutor('publish-initialization',args)}
function createReplacementExecutor(args){return createLaterExecutor('replace-closed',args)}
function createConfirmedLaterExecutor(operation,{env,event,read,proveMain,fetcher,githubFetcher,clock,report}={}){
 return createLaterExecutor(operation,{env,event,read,proveMain,fetcher,githubFetcher,clock,report,ownerLineUserId:env?.ZS_APP_PROD_OWNER_LINE_USER_ID,lineSecret:env?.ZS_APP_PROD_LINE_LOGIN_CHANNEL_SECRET,seed:env?.ZS_APP_PROD_KEY_SEED},true);
}
function createConfirmedClosedActivationExecutor(args){return createConfirmedLaterExecutor('closed-version-deploy',args)}
function createConfirmedPublicationExecutor(args){return createConfirmedLaterExecutor('publish-initialization',args)}
function createConfirmedReplacementExecutor(args){return createConfirmedLaterExecutor('replace-closed',args)}
// Route closure is protective and independent of the private manifest,
// receipt service, LINE secret, schema rows, quota and initialization window.
function createRouteCloseExecutor({env,event,proveMain,fetcher=fetch,githubFetcher=fetch,clock=Date.now,report=()=>{},expectedTarget}={},confirmed=false){
 const operation='close-route',approval='production-initialization-close';
 if(env?.GITHUB_ACTOR_ID!==ownerId||env.GITHUB_ACTOR!==owner||event?.sender?.id!==Number(ownerId)||event.sender.login!==owner||event?.inputs?.operation!==operation||env.ZS_APP_PROD_INITIALIZATION_APPROVAL!==approval||[proveMain,fetcher,githubFetcher,clock,report].some(v=>typeof v!=='function')||confirmed&&expectedTarget!==undefined)fail('APPROVAL');
 let attempted=false;
 return async()=>{
  if(attempted)fail('REPEAT_NO_RETRY');attempted=true;
  const guard=await createExecutionGuard({env,event,proveMain,fetcher:githubFetcher,clock});
  if(confirmed){
   await guard.verifyPreparation({operation,targetHash:confirmedInfrastructureHash});
   expectedTarget=await require('./app-native-production-metadata.cjs').readProductionIdentityForClose({env,fetcher});
  }
  const target=Object.freeze({...expectedTarget}),targetHash=targetCommitment(target);
  if(confirmed&&targetHash!==confirmedInfrastructureHash)fail('CONFIRMED_TARGET');
  const scope={operation,target};await guard.verify(scope);
  const root='https://api.cloudflare.com/client/v4/accounts/'+target.accountId,endpoint=root+'/workers/workers/'+target.workerId;
  const reads=new Set([root+'/workers/workers?page=1&per_page=100',root+'/d1/database?page=1&per_page=100',endpoint,root+'/d1/database/'+target.databaseId,root+'/workers/subdomain',root+'/workers/scripts/'+spec.worker+'/subdomain']);
  let authorized=false,patchAttempted=false;
  const scopedFetch=async(url,o)=>{
   if(o?.redirect!=='manual')fail('HTTP_SCOPE');
   if(o.method==='GET'&&o.body===undefined&&reads.has(url))return fetcher(url,o);
   if(o.method!=='PATCH'||url!==endpoint||!authorized||patchAttempted||o.body!==JSON.stringify({subdomain:{enabled:false,previews_enabled:false}}))fail('HTTP_SCOPE');
   patchAttempted=true;return fetcher(url,o);
  };
  const transport=createTransport(env,'close',{fetcher:scopedFetch,proveMain,now:clock,report,authorizeMutation:async a=>{
   if(a.operation!==operation||targetCommitment(a.target)!==targetHash)fail('MUTATION_SCOPE');
   await guard.consume(scope);authorized=true;return true;
  }});
  const result=await transport.closePublicRouteOnly({approval,expectedTarget:target});
  if(result?.state!=='workers-dev-closed'||result.workerId!==target.workerId||result.databaseId!==target.databaseId||patchAttempted!==authorized)fail('CLOSURE_UNCONFIRMED');
  return {state:'workers-dev-closed',targetHash,publicationAllowed:false,routeMutationPerformed:patchAttempted};
 };
}
function createConfirmedRouteCloseExecutor({env,event,proveMain,fetcher,githubFetcher,clock,report}={}){
 return createRouteCloseExecutor({env,event,proveMain,fetcher,githubFetcher,clock,report},true);
}
module.exports={verifyPrivateInputs,createClosedUploadExecutor,createClosedVersionExecutor,createStandardClosedExecutor,createStandardReadExecutor,createConfirmedStandardInitialReadExecutor,createConfirmedStandardReadExecutor,createConfirmedStandardClosedExecutor,createConfirmedClosedVersionExecutor,createConfirmedRecoveryVersionExecutor,createClosedActivationExecutor,createConfirmedClosedActivationExecutor,createPublicationExecutor,createConfirmedPublicationExecutor,createReplacementExecutor,createConfirmedReplacementExecutor,createRouteCloseExecutor,createConfirmedRouteCloseExecutor,buildPrivateManifest,prepareConfirmedPrivateManifest,verifyReceiptSource,verifyRecordedEvidence,readRecordedEvidence};
