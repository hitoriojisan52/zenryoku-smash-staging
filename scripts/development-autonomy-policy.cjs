'use strict';
// #1286: pure advisory continuation decisions. NEVER authorizes execution,
// grants access, replaces actual provider gates, or proves a human's consent.
// Callers must independently verify all evidence and existing workflow checks.
const SHA=/^[a-f0-9]{40}$/, DIGEST=/^[a-f0-9]{64}$/;
const offline=new Set(['investigate','design','implement','offline-test','ci','review','fix','document','prepare-release','resume','next']);
const stage=new Set(['merge-stage','stage-deploy','stage-migrate','stage-read']);
const production=new Set(['prod-backup','prod-migrate','prod-deploy','prod-readback','prod-recovery']);
const phases=new Set([...offline,...stage,...production]);
const result=(decision,reason,independent=true)=>Object.freeze({decision,reason,independent,executionAuthorized:false});
const nonempty=x=>typeof x==='string'&&x.trim().length>0;
const approvalRecord=x=>x&&x.approved===true&&nonempty(x.issue)&&nonempty(x.scope)&&nonempty(x.decisionRecord)&&x.scopeMatches===true;
function pin(x){return !!x&&SHA.test(x.appSha||'')&&DIGEST.test(x.artifactDigest||'')&&nonempty(x.version)&&nonempty(x.deployment);}
function samePin(a,b){return pin(a)&&pin(b)&&['appSha','artifactDigest','version','deployment'].every(k=>a[k]===b[k]);}
function decide(s){
 if(!s||!phases.has(s.phase))return result('BLOCK','UNKNOWN_PHASE');
 if(s.stop===true)return result('STOP','PO_STOP',false);
 if(!approvalRecord(s.authorization))return result('WAIT_USER','SCOPE_NOT_APPROVED');
 // A/B are never overridden by a general development approval.
 if(s.additionalCost===true||s.permissionExpansion===true||s.importantSpecChange===true||s.realDataOutsideScope===true)return result('WAIT_USER','OUTSIDE_APPROVED_SCOPE');
 if(s.platformUnavailable===true)return result('PAUSE','ACTUAL_PLATFORM_LIMIT');
 if(s.mandatoryHumanAction===true)return result('WAIT_USER','MANDATORY_PLATFORM_ACTION');
 if(s.seriousSafetyRisk===true)return result('BLOCK','SUBSTANTIVE_SAFETY');
 if(s.stateUnknown===true||s.previousOutcome==='unknown'||s.previousOutcome==='possibly-mutated')return result('RECONCILE','UNKNOWN_RESULT_NO_REPLAY');
 if(s.conflictingWorker===true||s.targetChanged===true||s.currentMainMatches===false)return result('RECONCILE','STALE_OR_CONFLICT');
 if(s.phase==='next'&&!approvalRecord(s.nextAuthorization))return result('BACKLOG','NEXT_NOT_APPROVED');
 // Low anticipated remaining AI quota, elapsed time, number of reviews or
 // diagnostics are intentionally absent from stop decisions (D).
 if(offline.has(s.phase)){
  if(s.ciFailed===true||s.reviewFindings===true)return result('CORRECT','FIX_AND_RETEST');
  if(s.phase==='resume'){
   if(s.checkpointVerified!==true)return result('RECONCILE','CHECKPOINT_NOT_VERIFIED');
   return result('CONTINUE','RESUME_REMAINING_ONLY');
  }
  return result('CONTINUE','APPROVED_OFFLINE');
 }
 // External operation safeguards are not inferred from absence of red flags.
 if(s.targetProof!==true||s.exclusive!==true||s.externalQuotaPass!==true||s.existingGatePass!==true)return result('BLOCK','EXTERNAL_GATE_UNPROVEN');
 if(s.ciFailed===true||s.reviewFindings===true)return result('CORRECT','FIX_AND_RETEST');
 if(s.qualityPass!==true||s.ciPass!==true||s.requiredReviewPass!==true)return result('CONTINUE','COMPLETE_QUALITY_GATES');
 if(stage.has(s.phase)){
  if(s.stageInUse===true&&(s.phase!=='stage-read'||s.changesStage!==false))return result('HOLD_STAGE','PRESERVE_USER_VERIFICATION_TARGET');
  return result('CONTINUE','APPROVED_STAGE_SUBJECT_TO_EXISTING_GATES');
 }
 // Strict fixed candidate acceptance: same release AND verified recorded
 // PO decision. "問題なし" about a spec or an older pin is not sufficient.
 if(!s.acceptance||s.acceptance.explicitProductionConsent!==true||!nonempty(s.acceptance.decisionRecord)||s.acceptance.contextUnambiguous!==true||!pin(s.releasePin))return result('WAIT_USER','PRODUCTION_ACCEPTANCE_REQUIRED');
 if(!samePin(s.releasePin,s.acceptance.pin)||s.materialChange===true)return result('REVALIDATE','RELEASE_PIN_CHANGED');
 if(s.phase!=='prod-backup'&&s.phase!=='prod-readback'&&s.backupProof!==true)return result('CONTINUE','COMPLETE_BACKUP_GATE');
 if(s.phase==='prod-recovery'&&s.recoveryVerified!==true)return result('BLOCK','RECOVERY_NOT_PROVEN');
 return result('CONTINUE','FIXED_RELEASE_APPROVED_SUBJECT_TO_EXISTING_GATES');
}
module.exports={decide,samePin};
if(require.main===module){
 try{
  const fs=require('node:fs'),f=process.argv[2];if(!f)throw Error();
  const data=JSON.parse(fs.readFileSync(f,'utf8'));
  // Output fixed decisions only, never approval text, tokens or record values.
  console.log(JSON.stringify(decide(data)));
 }catch{console.error('AUTONOMY_DECISION_INPUT_INVALID');process.exitCode=1;}
}
