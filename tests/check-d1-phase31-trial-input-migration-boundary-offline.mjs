import assert from 'node:assert/strict';
import {PHASE31_MIGRATION_POLICY as policy,
  planMigrationCategory as oldClassifier,planRetentionReview as review}
  from '../d1-staging/analysis/phase31-trial-input-migration-boundary-offline.mjs';
assert.equal(policy.supersededBy,'PHASE32_TWO_SHEET_ONLY');
assert.equal(policy.noFixedRetentionPeriodAllData,true);
for(const k of ['historicalClassifierImportAllowed','legacyGoogleFormAnswerD1Archive',
 'timeBasedAutomaticDelete','capacityTriggeredAutomaticDelete',
 'actualD1DataTransferAuthorized','productionAuthorized']) assert.equal(policy[k],false);
for(const source of ['GAS_TRIAL_OPERATIONAL_INPUT','LEGACY_GOOGLE_FORM_TRIAL',
 'OLD_3TAB_SAMPLE','SYNTHETIC_21TAB_FIXTURE','CANONICAL_TWO_SHEET_WORKBOOK']){
 for(const category of ['MEMBER_MASTER','REGISTRATION_REQUEST','LEDGER_ROW',
   'PRACTICE_SCHEDULE','PAYMENT_RECORD','ATTENDANCE_ANSWER']){
   const r=oldClassifier({source,category,verifiedSource:true,provenanceVerified:true});
   assert.equal(r.code,'BLOCKED_SUPERSEDED_PHASE32_SCOPE');
   assert.equal(r.importAuthorized,false);
   assert.equal(r.deleteAuthorized,false);
 }
}
for(const [event,needed] of [['DATABASE_CAPACITY_CONCERN',true],
 ['OTHER_BUSINESS_NEED',true],['MONTH_END',false],['RECORD_EXPIRED',false],
 [null,false]]){
 const r=review({event});
 assert.equal(r.needsReview,needed);
 assert.equal(r.canDelete,false);
 assert.equal(r.retentionPeriod,null);
 assert.equal(r.scheduleFixedExpiry,false);
}
console.log('PHASE31_SUPERSEDED_PASS: old broad GAS inputs blocked, only Phase32 exact two tabs can be design-assessed; no automatic retention expiry');
