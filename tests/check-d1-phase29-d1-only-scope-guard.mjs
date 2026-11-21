import assert from 'node:assert/strict';
import {PHASE29_SCOPE_POLICY as policy,
  planD1OnlyPrivacyResult as plan, checkFullCompletionClaim as check}
  from '../d1-staging/analysis/phase29-d1-only-scope-guard.mjs';

assert.equal(policy.approvedScope,'D1_ONLY');
assert.deepEqual(policy.excludedStores,['GOOGLE_FORM_ORIGINAL','GOOGLE_OR_OTHER_BACKUP']);
assert.deepEqual(policy.approvedHistoryReaders,['admin']);
for(const k of ['originalGoogleChangeAllowed','backupChangeAllowed',
  'legacy3TabSampleInScope','automaticallyDeleteOnWithdrawal',
  'everClaimAllStoresErased','fullCompletionPermitted',
  'liveD1MutationAuthorized','externalDataTransferAuthorized',
  'historyApiPublished','productionAuthorized','retentionPeriodFinalized']){
  assert.equal(policy[k],false,k);
}
const caseRecord={
  caseId:'CASE-SYNTHETIC-ERASE01',
  serverVerified:true,currentAdminReverified:true,action:'erase',
  approvedSubjectAndRowScope:true,legalAndAccountingHoldCleared:true,
  caseScope:'D1_ONLY',selectedTargetCount:3,
  atomicAuditAndChangeCommitted:true,allSelectedRowsReadbackVerified:true,
  appliedTargetCount:3,verifiedAction:'erase',resultBodyContainsPII:false,
  caseIdempotencyVerified:true,
};
const scopeReview={
  planScope:'D1_ONLY',
  googleOriginalStatus:'UNRESOLVED',backupStatus:'UNRESOLVED',
  googleWritesPerformed:false,backupWritesPerformed:false
};
const baseline={caseRecord,scopeReview};
const done=plan(baseline);
assert.equal(done.canReportD1TargetsApplied,true);
assert.equal(done.code,'D1_SELECTED_ROWS_ERASED_OTHER_STORES_UNRESOLVED');
assert.equal(done.overallDeletionComplete,false);
assert.equal(done.realWritesAuthorized,false);
assert.equal(done.publicApiAuthorized,false);
assert.deepEqual(done.nonD1Stores,{googleFormOriginal:'UNRESOLVED',backups:'UNRESOLVED'});
assert.equal(check(done),true);
assert(!/メール|氏名|LINE|example.invalid/.test(done.label));
assert.equal(Object.isFrozen(done),true);
const masked=plan({...baseline,caseRecord:{...caseRecord,action:'mask',verifiedAction:'mask'}});
assert(masked.canReportD1TargetsApplied && masked.code.startsWith('D1_SELECTED_ROWS_MASKED'));
assert.equal(masked.overallDeletionComplete,false);
assert.equal(check(masked),true);

function reject(label,changes,expected='D1_ONLY_NOT_VERIFIED'){
  const r=plan({...baseline,...changes});
  assert.equal(r.canReportD1TargetsApplied,false,label);
  assert.equal(r.code,expected,label);
  assert.equal(r.overallDeletionComplete,false,label);
  assert.equal(check(r),true,label);
}
for(const item of [
  ['not admin',{currentAdminReverified:false}],
  ['spoofed admin',{serverVerified:false}],
  ['wrong scope',{caseScope:'ALL_STORES'}],
  ['zero targets',{selectedTargetCount:0}],
  ['partial D1 rows',{appliedTargetCount:2}],
  ['audit uncommitted',{atomicAuditAndChangeCommitted:false}],
  ['readback unverified',{allSelectedRowsReadbackVerified:false}],
  ['wrong action',{verifiedAction:'mask'}],
  ['PII output',{resultBodyContainsPII:true}],
  ['replay check absent',{caseIdempotencyVerified:false}],
  ['hold not cleared',{legalAndAccountingHoldCleared:false}],
  ['not reviewed',{approvedSubjectAndRowScope:false}],
  ['source id malformed',{caseId:'actual-source-id'}],
]){
  reject(item[0],{caseRecord:{...caseRecord,...item[1]}});
}
for(const item of [
  ['Google deletion claimed',{googleOriginalStatus:'ERASED'}],
  ['backup completed claimed',{backupStatus:'ERASED'}],
  ['Google write attempted',{googleWritesPerformed:true}],
  ['backup write attempted',{backupWritesPerformed:true}],
  ['all sources scope',{planScope:'ALL_STORES'}],
]){
  reject(item[0],{scopeReview:{...scopeReview,...item[1]}});
}
reject('missing review',{scopeReview:null});
reject('missing case',{caseRecord:null});
assert.equal(check({...done,overallDeletionComplete:true}),false);
assert.equal(check({...done,nonD1Stores:{googleFormOriginal:'ERASED',backups:'UNRESOLVED'}}),false);
assert.equal(check({...done,realWritesAuthorized:true}),false);
console.log('PHASE29_D1_ONLY_SCOPE_PASS: simulated D1 target-only statuses; Google/backup unresolved; false overall deletion, partial/invalid states rejected; no live write');
