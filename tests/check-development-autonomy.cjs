'use strict';
const assert=require('node:assert/strict'),{decide,samePin}=require('../scripts/development-autonomy-policy.cjs');
const auth={approved:true,issue:'#fictional-1',scope:'fictional approved change',decisionRecord:'fictional PO decision',scopeMatches:true};
const pin={appSha:'a'.repeat(40),artifactDigest:'b'.repeat(64),version:'v-fictional',deployment:'d-fictional'};
const accepted={explicitProductionConsent:true,contextUnambiguous:true,pin,decisionRecord:'fictional fixed version acceptance'};
const base={authorization:auth,phase:'implement',aiRemaining:0,reviewCount:99,hours:99};
const ext={...base,phase:'stage-deploy',targetProof:true,exclusive:true,externalQuotaPass:true,existingGatePass:true,qualityPass:true,ciPass:true,requiredReviewPass:true};
const prod={...ext,phase:'prod-deploy',releasePin:pin,acceptance:accepted,backupProof:true};
const cases=[
 [base,'APPROVED_OFFLINE'],
 [{...base,phase:'review',aiRemaining:0},'APPROVED_OFFLINE'],
 [{...base,phase:'ci',ciFailed:true},'FIX_AND_RETEST'],
 [{...base,reviewFindings:true},'FIX_AND_RETEST'],
 [{...base,authorization:undefined},'SCOPE_NOT_APPROVED'],
 [{...base,authorization:{...auth,scopeMatches:false}},'SCOPE_NOT_APPROVED'],
 [{...base,stop:true},'PO_STOP'],
 [{...base,platformUnavailable:true},'ACTUAL_PLATFORM_LIMIT'],
 [{...base,importantSpecChange:true},'OUTSIDE_APPROVED_SCOPE'],
 [{...base,permissionExpansion:true},'OUTSIDE_APPROVED_SCOPE'],
 [{...base,additionalCost:true},'OUTSIDE_APPROVED_SCOPE'],
 [{...base,mandatoryHumanAction:true},'MANDATORY_PLATFORM_ACTION'],
 [{...base,seriousSafetyRisk:true},'SUBSTANTIVE_SAFETY'],
 [{...base,realDataOutsideScope:true},'OUTSIDE_APPROVED_SCOPE'],
 [{...base,previousOutcome:'unknown'},'UNKNOWN_RESULT_NO_REPLAY'],
 [{...base,previousOutcome:'possibly-mutated'},'UNKNOWN_RESULT_NO_REPLAY'],
 [{...base,conflictingWorker:true},'STALE_OR_CONFLICT'],
 [{...base,currentMainMatches:false},'STALE_OR_CONFLICT'],
 [{...base,phase:'resume'},'CHECKPOINT_NOT_VERIFIED'],
 [{...base,phase:'resume',checkpointVerified:true},'RESUME_REMAINING_ONLY'],
 [{...base,phase:'next'},'NEXT_NOT_APPROVED'],
 [{...base,phase:'next',nextAuthorization:auth},'APPROVED_OFFLINE'],
 [ext,'APPROVED_STAGE_SUBJECT_TO_EXISTING_GATES'],
 [{...ext,stageInUse:true,changesStage:true},'PRESERVE_USER_VERIFICATION_TARGET'],
 [{...ext,stageInUse:true,changesStage:false},'PRESERVE_USER_VERIFICATION_TARGET'],
 [{...ext,stageInUse:true,changesStage:false,phase:'stage-read'},'APPROVED_STAGE_SUBJECT_TO_EXISTING_GATES'],
 [{...ext,externalQuotaPass:false},'EXTERNAL_GATE_UNPROVEN'],
 [{...ext,exclusive:false},'EXTERNAL_GATE_UNPROVEN'],
 [{...ext,existingGatePass:false},'EXTERNAL_GATE_UNPROVEN'],
 [{...ext,targetProof:undefined},'EXTERNAL_GATE_UNPROVEN'],
 [{...ext,requiredReviewPass:false},'COMPLETE_QUALITY_GATES'],
 [{...ext,ciPass:false,ciFailed:true},'FIX_AND_RETEST'],
 [prod,'FIXED_RELEASE_APPROVED_SUBJECT_TO_EXISTING_GATES'],
 [{...prod,acceptance:undefined},'PRODUCTION_ACCEPTANCE_REQUIRED'],
 [{...prod,acceptance:{...accepted,contextUnambiguous:false}},'PRODUCTION_ACCEPTANCE_REQUIRED'],
 [{...prod,acceptance:{...accepted,explicitProductionConsent:false}},'PRODUCTION_ACCEPTANCE_REQUIRED'],
 [{...prod,releasePin:{...pin,version:'changed'}},'RELEASE_PIN_CHANGED'],
 [{...prod,releasePin:{...pin,appSha:'c'.repeat(40)}},'RELEASE_PIN_CHANGED'],
 [{...prod,releasePin:{...pin,artifactDigest:'d'.repeat(64)}},'RELEASE_PIN_CHANGED'],
 [{...prod,releasePin:{...pin,deployment:'changed'}},'RELEASE_PIN_CHANGED'],
 [{...prod,materialChange:true},'RELEASE_PIN_CHANGED'],
 [{...prod,backupProof:false},'COMPLETE_BACKUP_GATE'],
 [{...prod,phase:'prod-recovery',recoveryVerified:false},'RECOVERY_NOT_PROVEN'],
 [{...prod,phase:'prod-recovery',recoveryVerified:true},'FIXED_RELEASE_APPROVED_SUBJECT_TO_EXISTING_GATES'],
 [{...prod,mandatoryHumanAction:true},'MANDATORY_PLATFORM_ACTION'],
 [{...prod,previousOutcome:'unknown'},'UNKNOWN_RESULT_NO_REPLAY'],
 [{...base,phase:'arbitrary'},'UNKNOWN_PHASE']
];
for(const [s,reason] of cases){const r=decide(s);assert.equal(r.reason,reason);assert.equal(r.executionAuthorized,false);}
assert.equal(samePin(pin,{...pin}),true);
assert.equal(samePin(pin,{...pin,artifactDigest:'bad'}),false);
console.log('PASS: #1286 advisory autonomy decisions '+cases.length+' cases; no execution authority');
