'use strict';
// Advisory only: inputs are normalized results of the environment-specific
// verifiers. Does not read or write external services, authorize mutations,
// grant permits, or replace any execution gate.
const hex=(x,n)=>typeof x==='string'&&new RegExp('^[0-9a-f]{'+n+'}$').test(x);
const pos=x=>Number.isSafeInteger(x)&&x>0;
const stages=['package-verified','upload-intent','upload-ack','deploy-intent','deploy-ack','verified'];
const validScope=s=>s&&['stage','production'].includes(s.environment)&&hex(s.revision,40)&&
 hex(s.packageDigest,64)&&hex(s.assetDigest,64)&&hex(s.priorVersionHash,64)&&
 hex(s.priorDeploymentHash,64)&&pos(s.runId)&&pos(s.jobId)&&s.attempt===1&&
 pos(s.approvalId)&&pos(s.permitId)&&s.approvalId!==s.permitId;
const sameScope=(a,b)=>validScope(a)&&validScope(b)&&Object.keys(a).every(k=>a[k]===b[k])&&Object.keys(b).every(k=>a[k]===b[k]);
const result=(state,...missing)=>Object.freeze({state,missing:Object.freeze(missing),mutationAuthorized:false});
function classifyDeploymentStop({scope,events,observed,stop,offlineProof}={}){
 const unknown=(...why)=>result('unknown-hold',...why);
 if(!validScope(scope)||!Array.isArray(events)||events.length>7)return unknown('scope-or-events');
 if(!stop||!sameScope(stop.scope,scope)||!Number.isSafeInteger(stop.at)||stop.retryAllowed!==false)return unknown('terminal-stop');
 let last=-1,at=-1,created,deployHash;
 const seen=new Set();
 for(const e of events){
  const n=stages.indexOf(e?.phase);
  if(n<0||seen.has(n)||n<=last||!sameScope(e.scope,scope)||!Number.isSafeInteger(e.at)||e.at<at||e.at>stop.at)return unknown('event-order-or-scope');
  if(n===0&&last!==-1||n===1&&last!==0||n===2&&last!==1||n===3&&last!==2||n>=4&&last!==n-1)return unknown('missing-predecessor');
  if(n===2){if(!hex(e.versionHash,64)||e.versionHash===scope.priorVersionHash)return unknown('upload-ack');created=e.versionHash;}
  if(n>=3&&e.versionHash!==created)return unknown('target-version');
  if(n===4){if(!hex(e.deploymentHash,64)||e.deploymentHash===scope.priorDeploymentHash)return unknown('deploy-ack');deployHash=e.deploymentHash;}
  if(n===5&&e.deploymentHash!==deployHash)return unknown('deployment-hash');
  seen.add(n);last=n;at=e.at;
 }
 // No mutation may be inferred just from absent logs.
 if(last<=0){
  if(offlineProof?.noExternalMutation===true&&sameScope(offlineProof.scope,scope)&&offlineProof.terminal===true)
   return result('pre-mutation','offline-correction-only');
  return unknown('proof-of-no-mutation');
 }
 // Authorization and environment-specific readbacks remain outside classification.
 if(!observed||!sameScope(observed.scope,scope)||observed.verifier!==scope.environment||
    observed.complete!==true||!Number.isSafeInteger(observed.at)||observed.at<stop.at||
    !hex(observed.activeVersionHash,64)||!hex(observed.activeDeploymentHash,64)||
    observed.packageDigest!==scope.packageDigest||observed.assetDigest!==scope.assetDigest)
  return unknown('authorized-environment-readback');
 if(observed.activeVersionHash===created&&observed.activeDeploymentHash===deployHash&&last>=4&&
    observed.configurationVerified===true&&observed.runtimeVerified===true)
  return result('active-confirmed','device-acceptance-if-required');
 if(last===2&&observed.activeVersionHash===scope.priorVersionHash&&observed.activeDeploymentHash===scope.priorDeploymentHash&&
    observed.retainedVersionHash===created&&observed.retainedPackageVerified===true&&observed.retainedConfigurationVerified===true&&
    observed.noDeploymentIntentVerified===true&&stop.completeLogVerified===true){
  if(['403','429','no_data','quota','conflict','permit_reused','unknown'].includes(stop.reason))
   return result('retained-hold','fresh-quota-permission-exclusion-and-single-use-approval');
  return result('retained-candidate','fresh-quota-permission-exclusion-and-single-use-approval');
 }
 return unknown(last>=3?'deployment-result-unknown':'upload-result-unknown');
}
module.exports={classifyDeploymentStop};

// The existing production and stage verifiers use different mutation
// boundaries. Normalize only their recorded, already authenticated evidence;
// no network reads, permit creation, or execution entry point is exposed.
const logLine=x=>x.replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /,'');
function productionRecordedStop({scope,log,window,observed,offlineProof,retainedUploadScope,reason='unknown'}={}){
 const hold=why=>result('unknown-hold',why);
 if(scope?.environment!=='production'||!validScope(scope)||typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024||
    !Number.isSafeInteger(window?.start)||!Number.isSafeInteger(window?.end)||window.end<window.start)return hold('production-record');
 // Exact retained-upload logs (including the existing masked #72/#74
 // representations) are normalized only through their original strict
 // verifier, not by a new blanket masking/parser exception.
 if(retainedUploadScope){
  try{
   const v=require('./app-native-production-normal-execution.cjs').verifyRetainResumeUploadLog(log,retainedUploadScope,window);
   if(v.revision!==scope.revision||v.packageDigest!==scope.packageDigest||v.assetDigest!==scope.assetDigest||v.sourceVersionHash!==scope.priorVersionHash||v.sourceDeploymentHash!==scope.priorDeploymentHash||
      retainedUploadScope.uploadRunId!==scope.runId||retainedUploadScope.uploadJobId!==scope.jobId||retainedUploadScope.uploadApprovalId!==scope.approvalId||retainedUploadScope.uploadPermitId!==scope.permitId)return hold('retained-upload-scope');
   return classifyDeploymentStop({scope,events:[{scope,phase:'package-verified',at:window.start},{scope,phase:'upload-intent',at:v.uploadIntentAt},{scope,phase:'upload-ack',at:v.uploadIntentAt,versionHash:v.createdVersionHash}],observed,stop:{scope,at:window.end,retryAllowed:false,completeLogVerified:true,reason}});
  }catch{return hold('retained-upload-verifier');}
 }
 const prefix='PRODUCTION_NORMAL_EXECUTION_PHASE ',names={PUBLIC_PACKAGE_VERIFIED:'package-verified',PUBLIC_UPLOAD_INTENT:'upload-intent',PUBLIC_UPLOAD_ACK_NOT_FINAL:'upload-ack',PUBLIC_DEPLOY_INTENT:'deploy-intent',V16_ORDINARY_DEPLOY_AUTHORIZED:'deploy-intent',V16_MATCH_DEPLOY_AUTHORIZED:'deploy-intent',PUBLIC_DEPLOY_ACK_NOT_FINAL:'deploy-ack'};
 const events=[];let stop=null,created=null,lastAt=window.start,seen=new Set();
 const digestMatches=v=>v?.packageDigest===scope.packageDigest&&v?.assetDigest===scope.assetDigest;
 const priorMatches=v=>v?.sourceVersionHash===scope.priorVersionHash&&v?.sourceDeploymentHash===scope.priorDeploymentHash&&digestMatches(v);
 try{
  for(const source of log.split(/\r?\n/)){
   const line=logLine(source);
   if(line.startsWith('PRODUCTION_1121_V16_RESULT ')){
    const v=JSON.parse(line.slice('PRODUCTION_1121_V16_RESULT '.length));
    if(seen.has('verified')||stop||!digestMatches(v)||v.revision!==scope.revision||v.versionHash!==created||v.deploymentHash!==events.at(-1)?.deploymentHash||
       v.healthVerified!==true||v.schemaPreserved!==true||v.surfaceConfigurationVerified!==true||v.unauthenticatedRefused!==true)return hold('production-final-record');
    seen.add('verified');events.push({phase:'verified',scope,at:window.end,versionHash:created,deploymentHash:v.deploymentHash});continue;
   }
   if(!line.startsWith(prefix))continue;
   const space=line.indexOf(' ',prefix.length),name=line.slice(prefix.length,space);
   if(/^(ENTRY_CRON_|PUBLIC_EXISTING_VERSION_)/.test(name))return hold('separate-mutation-or-retained-only-record');
   if(!names[name]&&name!=='PUBLIC_STOP_NO_RETRY')continue;
   const v=JSON.parse(line.slice(space+1));
   if(name==='PUBLIC_STOP_NO_RETRY'){
    if(stop||v.retryAllowed!==false||!Number.isSafeInteger(v.mutationAttempts)||v.mutationAttempts<0)return hold('production-stop');
    stop={scope,at:window.end,retryAllowed:false,completeLogVerified:false,reason};continue;
   }
   if(stop||seen.has(name))return hold('duplicate-or-late-record');
   seen.add(name);
   const phase=names[name];
   // Some retained-mode receipts include both deploy intent and its
   // immediately following authorization. Treat them as one only when
   // all fixed inputs and intent timestamp match exactly.
   if(phase==='deploy-intent'&&events.at(-1)?.phase==='deploy-intent'){
    if(!name.startsWith('V16_')||!priorMatches(v)||v.createdVersionHash!==created||v.intentAt!==events.at(-1).at||
       v.runId!==scope.runId||v.applicationRevision!==scope.revision)return hold('deployment-auth-mismatch');
    continue;
   }
   if(phase==='package-verified'&&(!digestMatches(v)||v.revision!==scope.revision||!pos(v.bytes)))return hold('package-mismatch');
   if(phase==='upload-intent'||phase==='deploy-intent'){
    if(!priorMatches(v)||!Number.isSafeInteger(v.intentAt)||v.intentAt<lastAt||v.intentAt>window.end)return hold('mutation-intent-mismatch');
    if(name.startsWith('V16_')&&(v.createdVersionHash!==created||v.runId!==scope.runId||v.applicationRevision!==scope.revision))return hold('deployment-auth-mismatch');
    lastAt=v.intentAt;
   }
   if(phase==='upload-ack'){if(!hex(v.digest,64))return hold('upload-ack-shape');created=v.digest;}
   if(phase==='deploy-ack'&&!hex(v.digest,64))return hold('deployment-ack-shape');
   events.push({phase,scope,at:lastAt,...(phase==='upload-ack'||phase==='deploy-intent'||phase==='deploy-ack'?{versionHash:created}:{}),...(phase==='deploy-ack'?{deploymentHash:v.digest}:{})});
  }
 }catch{return hold('malformed-record');}
 if(!stop&&seen.has('verified'))stop={scope,at:window.end,retryAllowed:false,completeLogVerified:true,reason:'completed'};
 if(!stop&&offlineProof?.terminal===true)stop={scope,at:window.end,retryAllowed:false,completeLogVerified:false,reason};
 return classifyDeploymentStop({scope,events,observed,stop,offlineProof});
}
function stagingRecordedStop({scope,log,terminal,observed,offlineProof}={}){
 const hold=why=>result('unknown-hold',why);
 if(scope?.environment!=='stage'||!validScope(scope)||typeof log!=='string'||Buffer.byteLength(log)>2*1024*1024||
    terminal?.complete!==true||!sameScope(terminal.scope,scope)||!Number.isSafeInteger(terminal.at))return hold('stage-record');
 const phases=log.split(/\r?\n/).map(logLine).filter(l=>l==='ZS_APP_STAGE_WORKER_WITNESS_PHASE: UPLOAD_REQUESTED'||l==='ZS_APP_STAGE_WORKER_UPLOAD_ACK'||l==='ZS_APP_STAGE_WORKER_WITNESS_COMPLETE');
 const expected=['ZS_APP_STAGE_WORKER_WITNESS_PHASE: UPLOAD_REQUESTED','ZS_APP_STAGE_WORKER_UPLOAD_ACK','ZS_APP_STAGE_WORKER_WITNESS_COMPLETE'];
 if(phases.some((p,i)=>p!==expected[i]))return hold('stage-event-order');
 if(!phases.length)return offlineProof?.noExternalMutation===true&&offlineProof.terminal===true&&sameScope(offlineProof.scope,scope)?result('pre-mutation','offline-correction-only'):hold('proof-of-no-mutation');
 if(phases.length===1)return hold('stage-upload-result-unknown');
 // Stage upload can also change the serving version. Never classify it as
 // a retained production upload or recommend re-upload.
 if(!observed||!sameScope(observed.scope,scope)||observed.verifier!=='stage'||observed.complete!==true||
    !Number.isSafeInteger(observed.at)||observed.at<terminal.at||observed.packageDigest!==scope.packageDigest||observed.assetDigest!==scope.assetDigest||
    observed.configurationVerified!==true||observed.runtimeVerified!==true||!hex(observed.activeVersionHash,64)||!hex(observed.activeDeploymentHash,64)||
    observed.targetVersionVerified!==true)return hold('stage-authorized-readback');
 return result('active-confirmed','device-acceptance-if-required');
}
module.exports.productionRecordedStop=productionRecordedStop;
module.exports.stagingRecordedStop=stagingRecordedStop;
