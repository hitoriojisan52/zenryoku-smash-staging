import assert from 'node:assert/strict';
import {
  PHASE30_RETENTION_POLICY as p, candidateReviewDate, evaluateHistoryReview,
} from '../d1-staging/analysis/phase30-retention-review-offline.mjs';

assert.equal(p.approved,'FIXED_PERIOD_WITH_ADMIN_REVIEW');
assert.equal(p.yearsApproved,null);
assert.equal(p.startBasisApproved,null);
assert.equal(p.expiryAction,'ADMIN_REVIEW_REQUIRED_ONLY');
assert.deepEqual(p.readers,['admin']);
assert.equal(p.crossStoreDeletionScope,'D1_ONLY');
assert.equal(p.googleOriginalStatus,'UNRESOLVED');
assert.equal(p.backupStatus,'UNRESOLVED');
for(const key of ['autoDelete','autoMask','autoExcludeHistoricalImport',
  'liveD1WriteAuthorized','liveGoogleChangeAuthorized',
  'liveApiPublicationAuthorized','productionAuthorized']) assert.equal(p[key],false,key);
const today='2099-04-10';
const rowDates={
  practice_date:'2097-03-20',
  response_date:'2097-04-09',
  first_d1_import_date:'2098-09-01'
};
const defaultDecision=evaluateHistoryReview({rowDates,today});
assert.equal(defaultDecision.status,'CONFIGURATION_REQUIRED');
assert.equal(defaultDecision.reviewDueDate,null);
assert.equal(defaultDecision.adminReviewRequired,false);

function checkResult(result){
  assert.equal(result.anyDeletionAuthorized,false);
  assert.equal(result.anyMaskingAuthorized,false);
  assert.equal(result.autoArchiveExcluded,false);
  assert.equal(result.liveActionAuthorized,false);
  assert.equal(result.googleOriginalStatus,'UNRESOLVED');
  assert.equal(result.backupStatus,'UNRESOLVED');
}
// Numbers in these tests are FICTIONAL test inputs, NOT approved durations.
const mock={...p, yearsApproved:2,startBasisApproved:'practice_date'};
const due=evaluateHistoryReview({policy:mock,rowDates,today});
assert.equal(due.status,'ADMIN_REVIEW_DUE');
assert.equal(due.reviewDueDate,'2099-03-20');
assert.equal(due.adminReviewRequired,true);
checkResult(due);
const stillActive=evaluateHistoryReview({
  policy:{...mock,startBasisApproved:'first_d1_import_date'},rowDates,today
});
assert.equal(stillActive.status,'RETENTION_PERIOD_ACTIVE');
assert.equal(stillActive.reviewDueDate,'2100-09-01');
assert.equal(stillActive.adminReviewRequired,false);
checkResult(stillActive);
const responseBased=evaluateHistoryReview({
  policy:{...mock,startBasisApproved:'response_date'},rowDates,today
});
assert.equal(responseBased.status,'ADMIN_REVIEW_DUE');
assert.equal(responseBased.reviewDueDate,'2099-04-09');
checkResult(responseBased);
assert.equal(candidateReviewDate('2024-02-29',1),'2025-02-28');
assert.equal(candidateReviewDate('2024-02-29',4),'2028-02-29');
assert.equal(candidateReviewDate('2024-12-31',1),'2025-12-31');
assert.equal(candidateReviewDate('2024-01-01',1),'2025-01-01');
assert.equal(evaluateHistoryReview({
  policy:{...mock,yearsApproved:1},
  rowDates:{practice_date:'2098-04-10'},today
}).status,'ADMIN_REVIEW_DUE');
assert.equal(evaluateHistoryReview({
  policy:{...mock,yearsApproved:1},
  rowDates:{practice_date:'2098-04-11'},today
}).status,'RETENTION_PERIOD_ACTIVE');
for(const bad of [0,-1,1.5,'3',null,undefined,51]){
  assert.throws(()=>candidateReviewDate('2024-01-01',bad),/RETENTION_YEARS_NOT_APPROVED/);
  checkResult(evaluateHistoryReview({policy:{...mock,yearsApproved:bad},rowDates,today}));
  assert.equal(evaluateHistoryReview({policy:{...mock,yearsApproved:bad},rowDates,today}).status,'CONFIGURATION_REQUIRED');
}
for(const bad of ['2023-02-29','2024-13-01','2024-02-30','2024-1-01',null,'hello']){
  assert.throws(()=>candidateReviewDate(bad,1),/RETENTION_DATE_INVALID/);
}
assert.equal(evaluateHistoryReview({
  policy:{...mock,autoDelete:true},rowDates,today
}).status,'CONFIGURATION_REQUIRED');
assert.equal(evaluateHistoryReview({
  policy:{...mock,startBasisApproved:'EMAIL'},rowDates,today
}).status,'CONFIGURATION_REQUIRED');
assert.equal(evaluateHistoryReview({
  policy:mock,rowDates:{},today
}).status,'SOURCE_DATE_REQUIRED');
assert.equal(evaluateHistoryReview({
  policy:mock,rowDates:{practice_date:'2099-02-30'},today
}).status,'SOURCE_DATE_INVALID');
console.log('PHASE30_RETENTION_REVIEW_OFFLINE_PASS: unconfigured stays blocked, basis-specific calendar deadlines, leap day, administrator review only, no deletion/masking/GAS/D1 writes');
