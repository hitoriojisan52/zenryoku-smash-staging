import assert from 'node:assert/strict';
import {
  PHASE31_MIGRATION_POLICY as p,
  planMigrationCategory as classify,
  planRetentionReview as retention,
} from '../d1-staging/analysis/phase31-trial-input-migration-boundary-offline.mjs';

assert.equal(p.sourceOfRecordToVerify,'GAS_TRIAL_OPERATIONAL_INPUT');
assert.deepEqual(p.excludedSources,
  ['LEGACY_GOOGLE_FORM_TRIAL','OLD_3TAB_SAMPLE','SYNTHETIC_21TAB_FIXTURE']);
assert.equal(p.excludedCategory,'HISTORICAL_ATTENDANCE_ANSWER');
assert.equal(p.oldGoogleFormRouteForFutureOperation,'DISCONTINUE_AT_FORMAL_GO_LIVE');
assert.equal(p.legacyGoogleFormAnswerD1Archive,false);
assert.equal(p.pastAttendanceImport,false);
assert.equal(p.noFixedRetentionPeriodAllData,true);
assert.equal(p.capacityThresholdApproved,null);
for (const k of ['scheduledRetentionReview','timeBasedAutomaticDelete',
    'capacityTriggeredAutomaticDelete','actualGoogleChangesAuthorized',
    'actualD1DataTransferAuthorized','apiPublicationAuthorized',
    'productionAuthorized']) assert.equal(p[k],false,k);

const verified = {
  source:'GAS_TRIAL_OPERATIONAL_INPUT',
  verifiedSource:true,provenanceVerified:true,
};
const classes = ['MEMBER_MASTER','REGISTRATION_REQUEST','TEAM_MASTER',
  'TEAM_MEMBERSHIP','PRACTICE_SCHEDULE','LEDGER_ROW','CASH_AUDIT',
  'RECEIPT_REFERENCE','OPERATION_AUDIT','WITHDRAWAL_HISTORY',
  'VISITOR_REQUEST','VISITOR_DECISION_AUDIT','MATCH_OPERATION_AUDIT',
  'MATCH_SESSION','MATCH_REVISION','PRACTICE_DELETE_AUDIT',
  'PARTICIPANT_ACTION_AUDIT','MATCH_DELETE_AUDIT'];
for (const category of classes) {
  const r=classify({...verified,category});
  assert.equal(r.code,'DESIGN_ELIGIBLE_NOT_APPROVED_TO_IMPORT',category);
  assert.equal(r.importAuthorized,false);
  assert.equal(r.deleteAuthorized,false);
}

const oldFormLegacy=classify({
  source:'LEGACY_GOOGLE_FORM_TRIAL', category:'REGISTRATION_REQUEST',
  verifiedSource:true,provenanceVerified:true
});
assert.equal(oldFormLegacy.code,'EXCLUDED'); // even if source metadata lies
assert.equal(classify({...verified,source:'OLD_3TAB_SAMPLE',
  category:'LEDGER_ROW'}).code,'EXCLUDED');
assert.equal(classify({...verified,source:'SYNTHETIC_21TAB_FIXTURE',
  category:'MEMBER_MASTER'}).code,'EXCLUDED');
assert.equal(classify({...verified,category:'HISTORICAL_ATTENDANCE_ANSWER'}).code,'EXCLUDED');
assert.equal(classify({...verified,category:'ATTENDANCE_ANSWER',
  attendanceWindow:'PAST'}).code,'EXCLUDED');
assert.equal(classify({...verified,category:'ATTENDANCE_ANSWER',
  attendanceWindow:'CURRENT_OR_UPCOMING',dependenciesVerified:true}).code,'REVIEW_REQUIRED');
assert.equal(classify({...verified,category:'ATTENDANCE_ANSWER',
  attendanceWindow:'CURRENT_OR_UPCOMING',dependenciesVerified:false}).code,'BLOCKED_ATTENDANCE_AMBIGUOUS');
assert.equal(classify({...verified,category:'ATTENDANCE_ANSWER'}).code,'BLOCKED_ATTENDANCE_AMBIGUOUS');
assert.equal(classify({...verified,category:'PAYMENT_RECORD'}).code,'DEPENDENCY_REVIEW_REQUIRED');
assert.equal(classify({...verified,category:'MEMBER_MASTER',
  verifiedSource:false}).code,'BLOCKED_UNVERIFIED_TRIAL');
assert.equal(classify({...verified,category:'LEDGER_ROW',
  provenanceVerified:false}).code,'BLOCKED_UNVERIFIED_TRIAL');
assert.equal(classify({...verified,source:'UNRELATED_TABLE',
  category:'MEMBER_MASTER'}).code,'BLOCKED_UNKNOWN_SOURCE');
assert.equal(classify({...verified,category:'UNKNOWN_CATEGORY'}).code,'BLOCKED_UNKNOWN_CATEGORY');

const scenarios = [
  {event:'DATABASE_CAPACITY_CONCERN',review:true},
  {event:'OTHER_BUSINESS_NEED',review:true},
  {event:'MONTH_END',review:false},
  {event:'RECORD_EXPIRED',review:false},
  {event:'FORMAL_GO_LIVE',review:false},
  {event:undefined,review:false},
];
for (const {event,review} of scenarios) {
  const r=retention({event});
  assert.equal(r.needsReview,review);
  assert.equal(r.retentionPeriod,null);
  assert.equal(r.scheduleFixedExpiry,false);
  assert.equal(r.canDelete,false);
  assert.equal(r.reviewDecision,review?
    'USER_REVIEW_REQUIRED_BEFORE_POLICY_CHANGE':'NO_ACTION');
}
for (const source of p.excludedSources) {
  for (const category of classes) {
    const r=classify({...verified,source,category});
    assert.equal(r.code,'EXCLUDED');
    assert.equal(r.importAuthorized,false);
  }
}
console.log('PHASE31_SCOPE_RETENTION_PASS: legacy Google Form and samples excluded, real GAS inputs design-only, historical attendance excluded, payment FK guarded, no time/capacity auto-delete');
