'use strict';
const assert=require('node:assert/strict'),{decide,samePin}=require('../scripts/development-autonomy-policy.cjs');
const auth={approved:true,issue:'#fictional-1',scope:'fictional approved change',decisionRecord:'fictional PO decision',scopeMatches:true};
const pin={appSha:'a'.repeat(40),artifactDigest:'b'.repeat(64),version:'v-fictional',deployment:'d-fictional'};
const accepted={explicitProductionConsent:true,contextUnambiguous:true,pin,decisionRecord:'fictional fixed version acceptance'};
const base={authorization:auth,phase:'implement',aiRemaining:0,reviewCount:99,hours:99};
const ext={...base,phase:'stage-deploy',targetProof:true,exclusive:true,externalQuotaPass:true,existingGatePass:true,qualityPass:true,ciPass:true,requiredReviewPass:true};
const prod={...ext,phase:'prod-deploy',releasePin:pin,acceptance:accepted,backupProof:true};
const cases=[
 [base,'APPROVED_OFFLINE','CONTINUE',true],
 [{...base,phase:'review',aiRemaining:0},'APPROVED_OFFLINE','CONTINUE',true],
 [{...base,phase:'ci',ciFailed:true},'FIX_AND_RETEST','CORRECT',true],
 [{...base,reviewFindings:true},'FIX_AND_RETEST','CORRECT',true],
 [{...base,authorization:undefined},'SCOPE_NOT_APPROVED','WAIT_USER',true],
 [{...base,authorization:{...auth,scopeMatches:false}},'SCOPE_NOT_APPROVED','WAIT_USER',true],
 [{...base,stop:true},'PO_STOP','STOP',false],
 [{...base,platformUnavailable:true},'ACTUAL_PLATFORM_LIMIT','PAUSE',true],
 [{...base,importantSpecChange:true},'OUTSIDE_APPROVED_SCOPE','WAIT_USER',true],
 [{...base,permissionExpansion:true},'OUTSIDE_APPROVED_SCOPE','WAIT_USER',true],
 [{...base,additionalCost:true},'OUTSIDE_APPROVED_SCOPE','WAIT_USER',true],
 [{...base,mandatoryHumanAction:true},'MANDATORY_PLATFORM_ACTION','WAIT_USER',true],
 [{...base,seriousSafetyRisk:true},'SUBSTANTIVE_SAFETY','BLOCK',true],
 [{...base,realDataOutsideScope:true},'OUTSIDE_APPROVED_SCOPE','WAIT_USER',true],
 [{...base,previousOutcome:'unknown'},'UNKNOWN_RESULT_NO_REPLAY','RECONCILE',true],
 [{...base,previousOutcome:'possibly-mutated'},'UNKNOWN_RESULT_NO_REPLAY','RECONCILE',true],
 [{...base,conflictingWorker:true},'STALE_OR_CONFLICT','RECONCILE',true],
 [{...base,currentMainMatches:false},'STALE_OR_CONFLICT','RECONCILE',true],
 [{...base,phase:'resume'},'CHECKPOINT_NOT_VERIFIED','RECONCILE',true],
 [{...base,phase:'resume',checkpointVerified:true},'RESUME_REMAINING_ONLY','CONTINUE',true],
 [{...base,phase:'next'},'NEXT_NOT_APPROVED','BACKLOG',true],
 [{...base,phase:'next',nextAuthorization:auth},'APPROVED_OFFLINE','CONTINUE',true],
 [ext,'APPROVED_STAGE_SUBJECT_TO_EXISTING_GATES','CONTINUE',true],
 [{...ext,stageInUse:true,changesStage:true},'PRESERVE_USER_VERIFICATION_TARGET','HOLD_STAGE',true],
 [{...ext,stageInUse:true,changesStage:false},'PRESERVE_USER_VERIFICATION_TARGET','HOLD_STAGE',true],
 [{...ext,stageInUse:true,changesStage:false,phase:'stage-read'},'APPROVED_STAGE_SUBJECT_TO_EXISTING_GATES','CONTINUE',true],
 [{...ext,externalQuotaPass:false},'EXTERNAL_GATE_UNPROVEN','BLOCK',true],
 [{...ext,exclusive:false},'EXTERNAL_GATE_UNPROVEN','BLOCK',true],
 [{...ext,existingGatePass:false},'EXTERNAL_GATE_UNPROVEN','BLOCK',true],
 [{...ext,targetProof:undefined},'EXTERNAL_GATE_UNPROVEN','BLOCK',true],
 [{...ext,requiredReviewPass:false},'COMPLETE_QUALITY_GATES','CONTINUE',true],
 [{...ext,ciPass:false,ciFailed:true},'FIX_AND_RETEST','CORRECT',true],
 [prod,'FIXED_RELEASE_APPROVED_SUBJECT_TO_EXISTING_GATES','CONTINUE',true],
 [{...prod,acceptance:undefined},'PRODUCTION_ACCEPTANCE_REQUIRED','WAIT_USER',true],
 [{...prod,acceptance:{...accepted,contextUnambiguous:false}},'PRODUCTION_ACCEPTANCE_REQUIRED','WAIT_USER',true],
 [{...prod,acceptance:{...accepted,explicitProductionConsent:false}},'PRODUCTION_ACCEPTANCE_REQUIRED','WAIT_USER',true],
 [{...prod,releasePin:{...pin,version:'changed'}},'RELEASE_PIN_CHANGED','REVALIDATE',true],
 [{...prod,releasePin:{...pin,appSha:'c'.repeat(40)}},'RELEASE_PIN_CHANGED','REVALIDATE',true],
 [{...prod,releasePin:{...pin,artifactDigest:'d'.repeat(64)}},'RELEASE_PIN_CHANGED','REVALIDATE',true],
 [{...prod,releasePin:{...pin,deployment:'changed'}},'RELEASE_PIN_CHANGED','REVALIDATE',true],
 [{...prod,materialChange:true},'RELEASE_PIN_CHANGED','REVALIDATE',true],
 [{...prod,backupProof:false},'COMPLETE_BACKUP_GATE','CONTINUE',true],
 [{...prod,phase:'prod-recovery',recoveryVerified:false},'RECOVERY_NOT_PROVEN','BLOCK',true],
 [{...prod,phase:'prod-recovery',recoveryVerified:true},'FIXED_RELEASE_APPROVED_SUBJECT_TO_EXISTING_GATES','CONTINUE',true],
 [{...prod,mandatoryHumanAction:true},'MANDATORY_PLATFORM_ACTION','WAIT_USER',true],
 [{...prod,previousOutcome:'unknown'},'UNKNOWN_RESULT_NO_REPLAY','RECONCILE',true],
 [{...base,phase:'arbitrary'},'UNKNOWN_PHASE','BLOCK',true]
];
for(const [s,reason,decision,independent] of cases){const r=decide(s);assert.deepEqual(r,{reason,decision,independent,executionAuthorized:false});}
assert.equal(samePin(pin,{...pin}),true);
assert.equal(samePin(pin,{...pin,artifactDigest:'bad'}),false);
console.log('PASS: #1286 advisory autonomy decisions '+cases.length+' cases; no execution authority');
