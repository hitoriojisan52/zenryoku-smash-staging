'use strict';
// GEN17 candidate. Only the reviewed manual Environment workflow may use
// this entrypoint. Every external mutation has its own exact, run-bound permit.
const fs=require('node:fs'),{execFileSync}=require('node:child_process');
const {createMainProof}=require('./app-native-production-initialization-inspect.cjs');
const r=require('./app-native-production-initialization-runner.cjs');
const {ordinaryQuotaFailureCode}=require('./d1-quota-preflight.cjs');
const operations=Object.freeze({
 'initial-read-evidence':require('./app-native-production-initialization-evidence.cjs').createConfirmedInitialReadEvidenceExecutor,
 'closed-version-create':r.createConfirmedClosedVersionExecutor,
 'standard-closed-upload':r.createConfirmedStandardClosedExecutor,
 'standard-read-evidence':r.createConfirmedStandardReadExecutor,
 'standard-initial-read-evidence':r.createConfirmedStandardInitialReadExecutor,
 'recover-closed-version':r.createConfirmedRecoveryVersionExecutor,
 'closed-version-deploy':r.createConfirmedClosedActivationExecutor,
 'publish-initialization':r.createConfirmedPublicationExecutor,
 'close-route':r.createConfirmedRouteCloseExecutor,
 'replace-closed':r.createConfirmedReplacementExecutor
});
const fail=()=>{throw Error('PRODUCTION_INIT_WORKFLOW_NO_GO_SCOPE')};
function choose(env,event){
 if(!env||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||env.GITHUB_REPOSITORY!=='hitoriojisan52/zenryoku-smash-staging'||env.GITHUB_REF!=='refs/heads/main'||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_JOB!=='execute'||env.GITHUB_RUN_ATTEMPT!=='1'||env.GITHUB_SHA!==env.ZS_APP_PROD_EXPECTED_SHA||!Object.hasOwn(operations,event?.inputs?.operation)||event.inputs.approval!==env.ZS_APP_PROD_INITIALIZATION_APPROVAL)fail();
 const op=event.inputs.operation;
 const approval=['initial-read-evidence','standard-read-evidence','standard-initial-read-evidence'].includes(op)?'production-initialization-read-evidence':op==='recover-closed-version'?'production-initialization-recover':op==='publish-initialization'?'production-initialization-publish':(['close-route','replace-closed'].includes(op)?'production-initialization-close':'production-initialization-deploy');
 if(!/^[0-9a-f]{40}$/.test(env.GITHUB_SHA||'')||event.inputs.expected_sha!==env.GITHUB_SHA||event.inputs.approval!==approval||env.GITHUB_ACTOR_ID!=='357278270'||env.GITHUB_ACTOR!=='hitoriojisan52'||event.sender?.id!==357278270||event.sender?.login!=='hitoriojisan52'||event.repository?.id!==1459765623||event.repository?.full_name!==env.GITHUB_REPOSITORY||!['main','refs/heads/main'].includes(event.ref))fail();
 if(!/^[1-9][0-9]*$/.test(event.inputs.approval_record||'')||['recover-closed-version','closed-version-deploy','publish-initialization','replace-closed'].includes(op)&&!/^[1-9][0-9]*$/.test(event.inputs.witness_record||'')||op==='publish-initialization'&&(event.inputs.owner_ready!=='true'||!/^[1-9][0-9]*$/.test(event.inputs.closure_record||'')))fail();
 if(['initial-read-evidence','standard-read-evidence','standard-initial-read-evidence'].includes(op)&&(event.inputs.witness_record||event.inputs.closure_record||event.inputs.owner_ready==='true'))fail();
 if(op==='recover-closed-version'&&(event.inputs.closure_record||event.inputs.owner_ready==='true'))fail();
 if(op==='standard-closed-upload'){
  const records=[event.inputs.approval_record,event.inputs.publication_record,event.inputs.closure_record];
  if(event.inputs.owner_ready!=='true'||event.inputs.witness_record||!records.every(v=>typeof v==='string'&&/^[1-9][0-9]*$/.test(v)&&Number.isSafeInteger(Number(v)))||new Set(records).size!==3)fail();
 }else if(event.inputs.publication_record)fail();
 return operations[op];
}
const allowed=new Set(['PLAN','TARGET','QUOTA','QUOTA_STOP','READ_METRICS','VERIFIED','PREFLIGHT_VERIFIED','VERSION_INVENTORY_STATUS','NEVER_DEPLOYED_SURFACE_VERIFIED','VERSION_ONLY_INTENT','VERSION_ONLY_ACK','CLOSED_VERSION_VERIFIED','STANDARD_UPLOAD_INTENT','STANDARD_UPLOAD_PRECHECK_STOP','STANDARD_UPLOAD_HTTP_DISPATCH','STANDARD_UPLOAD_HTTP_RESULT','STANDARD_UPLOAD_API_ENVELOPE','STANDARD_UPLOAD_API_RESPONSE_INVALID','STANDARD_UPLOAD_TRANSPORT_FAILURE','STANDARD_UPLOAD_ACK','STANDARD_CLOSED_DEPLOYMENT_VERIFIED','CONFIRMED_METADATA_VERIFIED','STANDARD_INITIAL_SQL_RESERVE_VERIFIED','STANDARD_INITIAL_SQL_PRECHECK_STOP','STANDARD_INITIAL_SQL_DISPATCH','STANDARD_INITIAL_SQL_HTTP_RESULT','STANDARD_INITIAL_SQL_BATCH_VERIFIED','CLOSED_ACTIVATION_INTENT','CLOSED_ACTIVATION_ACK','CLOSED_ACTIVATION_VERIFIED','INITIALIZATION_PUBLICATION_INTENT','INITIALIZATION_PUBLICATION_ACK','INITIALIZATION_PUBLICATION_VERIFIED','INITIALIZATION_PUBLICATION_VERIFIED_CLOSE_REQUIRED','CLOSE_ROUTE_INTENT','WORKERS_DEV_ROUTE_CLOSED','CLOSED_REPLACEMENT_INTENT','CLOSED_REPLACEMENT_VERIFIED']);
function safePhase(name,data){
 if(!allowed.has(name))return null;
 const fields={PLAN:['tables','objects','statements'],TARGET:['numTables'],QUOTA:['rowsRead','rowsWritten'],READ_METRICS:['reads','writes'],VERIFIED:['tables','objects','businessRows','seedRows'],PREFLIGHT_VERIFIED:['d1Reads','d1Writes','workerRequests']};
 const safe={};
 if(name==='STANDARD_UPLOAD_PRECHECK_STOP'&&['rate_refresh','local_proof','quota','window','management_budget','management_reserve'].includes(data?.reason))safe.reason=data.reason;
 if(name==='STANDARD_UPLOAD_HTTP_RESULT'&&Number.isSafeInteger(data?.status)&&data.status>=100&&data.status<=599)safe.status=data.status;
 if(name==='STANDARD_UPLOAD_API_ENVELOPE'){
  if(['true','false','invalid'].includes(data?.success))safe.success=data.success;
  if(Array.isArray(data?.errorCodes))safe.errorCodes=data.errorCodes.slice(0,8).filter(n=>Number.isSafeInteger(n)&&n>=1&&n<=9999999);
 }
 if(['STANDARD_INITIAL_SQL_RESERVE_VERIFIED','STANDARD_INITIAL_SQL_PRECHECK_STOP','STANDARD_INITIAL_SQL_DISPATCH','STANDARD_INITIAL_SQL_HTTP_RESULT','STANDARD_INITIAL_SQL_BATCH_VERIFIED'].includes(name)){
  if([1,2].includes(data?.batch))safe.batch=data.batch;
  if(name==='STANDARD_INITIAL_SQL_HTTP_RESULT'&&Number.isSafeInteger(data?.status)&&data.status>=100&&data.status<=599)safe.status=data.status;
  if(name==='STANDARD_INITIAL_SQL_PRECHECK_STOP'&&['missing','intervening_call','stale','reset_elapsed','insufficient'].includes(data?.reason))safe.reason=data.reason;
  if(name==='STANDARD_INITIAL_SQL_BATCH_VERIFIED'&&Number.isSafeInteger(data?.rowsRead)&&data.rowsRead>=0&&data.rowsRead<=2048&&data.rowsWritten===0){safe.rowsRead=data.rowsRead;safe.rowsWritten=0;}
 }
 for(const k of fields[name]||[])if(Number.isSafeInteger(data?.[k])&&data[k]>=0)safe[k]=data[k];
 if(name==='PREFLIGHT_VERIFIED'&&['NO_DATA','observed'].includes(data?.workerState)){
  safe.workerState=data.workerState;
  if(data.workerState==='NO_DATA')delete safe.workerRequests; // do not log a fabricated zero
 }
 if(name==='PREFLIGHT_VERIFIED'&&['NO_DATA','observed'].includes(data?.d1State)){
  safe.d1State=data.d1State;if(data.d1State==='NO_DATA'){delete safe.d1Reads;delete safe.d1Writes;}
 }
 if(name==='READ_METRICS')for(const k of ['reads','writes'])if(Number.isSafeInteger(data?.cumulative?.[k])&&data.cumulative[k]>=0)safe['cumulative_'+k]=data.cumulative[k];
 return 'PRODUCTION_INIT_PHASE '+name+(Object.keys(safe).length?' '+JSON.stringify(safe):'');
}
// The runner creates the HMAC from the verified package; downstream verifies it.
function safeStandardResult(result,env,event){
 const witness=result?.standardWitness, window=witness?.window;
 const keys=['kind','revision','targetHash','runId','publicationRecordId','closureRecordId','versionHash','retainedVersionHash','deploymentHash','packageDigest','window','commitment'];
 const exact=(obj,ks)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===ks.length&&ks.every(k=>Object.hasOwn(obj,k));
 const hex=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
 if(result?.state!=='standard-closed-deployment-verified'||result.deploymentAllowed!==false||result.publicationAllowed!==false||result.registrationVerified!==false||!exact(witness,keys)||witness.kind!=='zs-prod-standard-closed-deployment-witness-v1'||witness.revision!==env.GITHUB_SHA||result.revision!==witness.revision||!Number.isSafeInteger(witness.runId)||witness.runId<1||witness.runId!==Number(env.GITHUB_RUN_ID)||witness.publicationRecordId!==Number(event.inputs.publication_record)||witness.closureRecordId!==Number(event.inputs.closure_record)||![witness.publicationRecordId,witness.closureRecordId].every(v=>Number.isSafeInteger(v)&&v>0)||witness.publicationRecordId===witness.closureRecordId||!['targetHash','versionHash','retainedVersionHash','deploymentHash','packageDigest'].every(k=>hex(witness[k])&&witness[k]===result[k])||!hex(witness.commitment)||witness.versionHash===witness.retainedVersionHash||!exact(window,['from','until'])||!exact(result.window,['from','until'])||!Number.isSafeInteger(window.from)||!Number.isSafeInteger(window.until)||window.from<1000000000||window.until>9999999999||window.until-window.from!==1800||window.from!==result.window.from||window.until!==result.window.until)fail();
 const standardWitness=Object.fromEntries(keys.map(k=>[k,k==='window'?{from:window.from,until:window.until}:witness[k]]));
 return {state:result.state,targetHash:witness.targetHash,window:{from:window.from,until:window.until},standardWitness,deploymentAllowed:false,publicationAllowed:false,generalReleaseAllowed:false,registrationVerified:false};
}
async function main(){
 const env=process.env,p=env.GITHUB_EVENT_PATH;
 if(!p||fs.statSync(p).size>1024*1024)fail();
 const event=JSON.parse(fs.readFileSync(p,'utf8')),factory=choose(env,event);
 // Diagnostics contain fixed phase names and aggregate counters only.
 // Never print exceptions from upstream HTTP, credentials, private manifest,
 // content, binding values or raw resource IDs.
 const report=(name,data)=>{const line=safePhase(name,data);if(line)console.log(line)};
 const result=await factory({env,event,read:p=>fs.readFileSync(p,'utf8'),proveMain:createMainProof(execFileSync),report})();
 // All runner returns are deliberately non-secret commitments or fixed
 // state flags. Only creation/activation outputs are needed as witnesses.
 const safe=event.inputs.operation==='standard-closed-upload'?safeStandardResult(result,env,event):{state:result.state,targetHash:result.targetHash,window:result.window,versionWitness:result.versionWitness,activationWitness:result.activationWitness,standardWitness:result.standardWitness,publicationAllowed:result.publicationAllowed,generalReleaseAllowed:result.generalReleaseAllowed,registrationVerified:result.registrationVerified,routeMutationPerformed:result.routeMutationPerformed};
 if(event.inputs.operation==='standard-initial-read-evidence'){
  if(result.state!=='standard-initial-read-evidence-verified'||result.deploymentAllowed!==false||result.publicationAllowed!==false||result.windowStarted!==false||result.rowsWritten!==0||!Number.isSafeInteger(result.rowsRead)||result.rowsRead<0||result.rowsRead>2048||result.retainedVersionVerified!==true||result.closedSurfaceVerified!==true||result.currentSchemaVerified!==true||result.currentBusinessRowsVerified!==true||!['observed','NO_DATA'].includes(result.d1State)||!['observed','NO_DATA'].includes(result.workerState)||result.accountQuotaVerified!==(result.d1State==='observed'&&result.workerState==='observed')||!/^([0-9a-f]{64})$/.test(result.schemaDigest||''))fail();
  const budget=result.plannedInitialBudget;
  if(!budget||!['reads','writes','workerRequests'].every(k=>Number.isSafeInteger(budget[k])&&budget[k]>0)||budget.reads>=50000||budget.writes>=2000||budget.workerRequests>=1000)fail();
  Object.assign(safe,{schemaDigest:result.schemaDigest,day:result.day,d1State:result.d1State,workerState:result.workerState,accountQuotaVerified:result.accountQuotaVerified,currentSchemaVerified:true,currentBusinessRowsVerified:true,retainedVersionVerified:true,closedSurfaceVerified:true,deploymentAllowed:false,windowStarted:false,rowsRead:result.rowsRead,rowsWritten:0,plannedInitialBudget:{reads:budget.reads,writes:budget.writes,workerRequests:budget.workerRequests}});
 }
 if(event.inputs.operation==='standard-read-evidence'){
  const verified=result.state==='standard-read-evidence-verified';
  if(!verified&&result.state!=='standard-read-evidence-blocked'||result.deploymentAllowed!==false||result.publicationAllowed!==false||result.windowStarted!==false||result.rowsWritten!==0||result.retainedVersionVerified!==true||result.closedSurfaceVerified!==true||result.currentSchemaVerified!==verified||result.currentBusinessRowsVerified!==verified||result.accountQuotaVerified!==verified||!['observed','NO_DATA'].includes(result.d1State)||!['observed','NO_DATA'].includes(result.workerState)||verified!==(result.d1State==='observed'&&result.workerState==='observed'))fail();
  Object.assign(safe,{day:result.day,d1State:result.d1State,workerState:result.workerState,accountQuotaVerified:verified,currentSchemaVerified:verified,currentBusinessRowsVerified:verified,retainedVersionVerified:true,closedSurfaceVerified:true,deploymentAllowed:false,windowStarted:false,rowsWritten:0});
 }
 if(event.inputs.operation==='initial-read-evidence'){
  if(result.state!=='initial-only-read-evidence'||result.deploymentAllowed!==false||result.rowsWritten!==0||!Number.isSafeInteger(result.rowsRead)||result.rowsRead<0||result.rowsRead>2048||!['NO_DATA','observed'].includes(result.d1State)||!['NO_DATA','observed'].includes(result.workerState)||result.d1State==='observed'&&result.workerState==='observed')fail();
  Object.assign(safe,{schemaDigest:result.schemaDigest,day:result.day,rowsRead:result.rowsRead,rowsWritten:0,d1State:result.d1State,workerState:result.workerState,currentSchemaVerified:true,currentBusinessRowsVerified:true,accountQuotaVerified:false,deploymentAllowed:false});
 }
 console.log('PRODUCTION_INITIALIZATION_RESULT '+JSON.stringify(safe));
}
// Preserve the shared quota reader's exact fixed codes, never raw upstream
// messages. Classification is diagnostic only; all failures still stop.
function safeFailure(error){
 const code=error?.message;
 if(typeof code!=='string')return 'PRODUCTION_INIT_WORKFLOW_NO_GO_UNKNOWN';
 if(/^PRODUCTION_[A-Z_]+_NO_GO_[A-Z_]+$/.test(code))return code;
 if(code.startsWith('ZS_APP_STAGE_QUOTA_PREFLIGHT_')&&ordinaryQuotaFailureCode(error)===code)return code;
 return 'PRODUCTION_INIT_WORKFLOW_NO_GO_UNKNOWN';
}
if(require.main===module)main().catch(e=>{console.error(safeFailure(e));process.exitCode=1});
module.exports={choose,safePhase,safeFailure,safeStandardResult};
