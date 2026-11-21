import assert from 'node:assert/strict';
import { PHASE28_EXCEPTION_POLICY as policy, planReviewedHistoryException as plan }
  from '../d1-staging/analysis/phase28-exception-decision-offline.mjs';

for (const prop of ['defaultHistoryReadOnly', 'adminApprovalRequired',
  'independentSubjectIdentificationRequired', 'exactRowTargetVerificationRequired',
  'legalAndRetentionHoldMustBeCleared', 'privateAuditBeforeMutationRequired',
  'noEmailOnlySubjectMatch', 'noAutomaticWithdrawalPurge',
  'backupAndGoogleErasureScopeUnapproved']) assert.equal(policy[prop], true);
for(const prop of ['liveHistoryApiAuthorized','liveD1WritesAuthorized','productionAuthorized'])
  assert.equal(policy[prop], false);

const request = {operation:'plan-history-privacy-exception',caseId:'CASE-SYNTHETIC-EXCEPTION1'};
const verifiedCaller = {serverTokenVerified:true,serverResolved:true,memberId:'MEMBER-FICTIONAL-ADMIN01'};
const admin = {memberId:verifiedCaller.memberId,active:true,isAdmin:true,serverSource:'live-member-master'};
const currentMembers = [admin];
const serverCase = {
  caseId:request.caseId,
  status:'approved',
  action:'erase',
  adminReviewerMemberId:verifiedCaller.memberId,
  subjectIdentityVerifiedByIndependentEvidence:true,
  targetScopeIndividuallyVerified:true,
  targetSelectionMethod:'server-reviewed-row-ids',
  retentionAndAccountingHoldReviewed:true,
  legalOrAccountingHold:false,
  confirmedExceptionalAction:true,
  executed:false,
  verifiedTargets:['SYNTHETIC-SNAPSHOT01:2','SYNTHETIC-SNAPSHOT02:2'],
};
const ok=plan({request,verifiedCaller,currentMembers,serverCase});
assert.equal(ok.allowed,true);
assert.equal(ok.liveWriteAuthorized,false);
assert.deepEqual(ok.reviewedTargets,serverCase.verifiedTargets);
assert.deepEqual(Object.keys(ok.expectedPrivateAudit).sort(),
  ['action','caseId','eventKind','reviewerMemberId','targetCount']);
assert.equal(ok.expectedPrivateAudit.targetCount,2);
assert(Object.isFrozen(ok.reviewedTargets));
const baseline = {request,verifiedCaller,currentMembers,serverCase};
function reject(label, overrides, reason) {
  const r=plan({...baseline,...overrides});
  assert.equal(r.allowed,false,label);
  assert.equal(r.liveWriteAuthorized,false,label);
  if(reason) assert.equal(r.reasonCode,reason,label);
}
reject('not verified',{verifiedCaller:{...verifiedCaller,serverTokenVerified:false}},'NOT_CURRENT_ADMIN');
reject('client claims admin in request',{request:{...request,role:'admin'}},'REQUEST_REJECTED');
reject('client controls targets',{request:{...request,targets:serverCase.verifiedTargets}},'REQUEST_REJECTED');
reject('client controls action',{request:{...request,action:'erase'}},'REQUEST_REJECTED');
reject('caller downgraded',{currentMembers:[{...admin,isAdmin:false}]},'NOT_CURRENT_ADMIN');
reject('caller withdrawn',{currentMembers:[{...admin,active:false}]},'NOT_CURRENT_ADMIN');
reject('duplicate membership',{currentMembers:[admin,admin]},'NOT_CURRENT_ADMIN');
reject('untrusted role source',{currentMembers:[{...admin,serverSource:'browser'}]},'NOT_CURRENT_ADMIN');
reject('wrong reviewer',{serverCase:{...serverCase,adminReviewerMemberId:'MEMBER-FICTIONAL-WRONG'}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('unverified subject',{serverCase:{...serverCase,subjectIdentityVerifiedByIndependentEvidence:false}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('subject by email only',{serverCase:{...serverCase,targetSelectionMethod:'email-match'}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('wrong row identity',{serverCase:{...serverCase,targetScopeIndividuallyVerified:false}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('hold on',{serverCase:{...serverCase,legalOrAccountingHold:true}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('hold not reviewed',{serverCase:{...serverCase,retentionAndAccountingHoldReviewed:false}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('not approved',{serverCase:{...serverCase,status:'pending'}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('confirmed flag missing',{serverCase:{...serverCase,confirmedExceptionalAction:false}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('already executed',{serverCase:{...serverCase,executed:true}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('wildcard target',{serverCase:{...serverCase,verifiedTargets:['SYNTHETIC-*']}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('duplicate target',{serverCase:{...serverCase,verifiedTargets:[serverCase.verifiedTargets[0],serverCase.verifiedTargets[0]]}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('empty target',{serverCase:{...serverCase,verifiedTargets:[]}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('real row keys',{serverCase:{...serverCase,verifiedTargets:['REAL-SPREADSHEET-ID:2']}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('unknown action',{serverCase:{...serverCase,action:'rewrite'}},'REVIEW_OR_TARGET_NOT_VERIFIED');
reject('case mismatch',{serverCase:{...serverCase,caseId:'CASE-SYNTHETIC-OTHER'}},'REVIEW_OR_TARGET_NOT_VERIFIED');
const mask=plan({...baseline,serverCase:{...serverCase,action:'mask'}});
assert(mask.allowed && mask.action==='mask' && mask.liveWriteAuthorized===false);
assert(!/example.invalid|memo|line_user_id|email|name/.test(JSON.stringify(ok.expectedPrivateAudit)));
console.log('PHASE28_EXCEPTION_DECISION_PASS: fake current admin, verified target scope, independent subject check, legal hold, spoofing and replay refusal; no live write approval');
