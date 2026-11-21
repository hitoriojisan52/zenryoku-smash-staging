/**
 * Phase28: USER-APPROVED design-only exceptional personal data masking/erasure.
 * No token validation, D1 connection, Worker route or live mutation.
 * Any "verified" inputs are EXPLICITLY TEST-SIMULATED server facts.
 * Browser may reference an opaque case ID only; row targets/actions are never
 * read from a browser payload. No email-based participant matching.
 */
export const PHASE28_EXCEPTION_POLICY = Object.freeze({
  defaultHistoryReadOnly: true,
  adminApprovalRequired: true,
  independentSubjectIdentificationRequired: true,
  exactRowTargetVerificationRequired: true,
  legalAndRetentionHoldMustBeCleared: true,
  privateAuditBeforeMutationRequired: true,
  noEmailOnlySubjectMatch: true,
  noAutomaticWithdrawalPurge: true,
  backupAndGoogleErasureScopeUnapproved: true,
  liveHistoryApiAuthorized: false,
  liveD1WritesAuthorized: false,
  productionAuthorized: false,
});

export function planReviewedHistoryException({ request, verifiedCaller, currentMembers, serverCase } = {}) {
  const malformed = !request || Array.isArray(request) ||
    typeof request !== 'object' ||
    Object.keys(request).length !== 2 ||
    request.operation !== 'plan-history-privacy-exception' ||
    typeof request.caseId !== 'string' ||
    !/^CASE-SYNTHETIC-[A-Z0-9_-]{2,60}$/.test(request.caseId);
  if (malformed) return Object.freeze({ allowed: false, reasonCode: 'REQUEST_REJECTED', liveWriteAuthorized: false });

  const identityOk = verifiedCaller && verifiedCaller.serverTokenVerified === true &&
    verifiedCaller.serverResolved === true &&
    typeof verifiedCaller.memberId === 'string' &&
    /^MEMBER-FICTIONAL-[A-Z0-9_-]{2,45}$/.test(verifiedCaller.memberId);
  const matches = identityOk && Array.isArray(currentMembers)
    ? currentMembers.filter(m => m?.memberId === verifiedCaller.memberId) : [];
  const activeAdmin = matches.length === 1 && matches[0].active === true &&
    matches[0].isAdmin === true && matches[0].serverSource === 'live-member-master';
  if (!identityOk || !activeAdmin) {
    return Object.freeze({ allowed: false, reasonCode: 'NOT_CURRENT_ADMIN', liveWriteAuthorized: false });
  }

  const targets = serverCase?.verifiedTargets;
  const validTargets = Array.isArray(targets) && targets.length >= 1 && targets.length <= 100 &&
    targets.every(t => typeof t === 'string' && /^SYNTHETIC-[A-Z0-9_-]{4,50}:[2-9][0-9]{0,5}$/.test(t)) &&
    new Set(targets).size === targets.length;
  const reviewed = serverCase &&
    serverCase.caseId === request.caseId &&
    serverCase.status === 'approved' &&
    ['mask','erase'].includes(serverCase.action) &&
    serverCase.adminReviewerMemberId === verifiedCaller.memberId &&
    serverCase.subjectIdentityVerifiedByIndependentEvidence === true &&
    serverCase.targetScopeIndividuallyVerified === true &&
    serverCase.targetSelectionMethod === 'server-reviewed-row-ids' &&
    serverCase.retentionAndAccountingHoldReviewed === true &&
    serverCase.legalOrAccountingHold === false &&
    serverCase.confirmedExceptionalAction === true &&
    serverCase.executed !== true && validTargets;
  if (!reviewed) {
    return Object.freeze({ allowed: false, reasonCode: 'REVIEW_OR_TARGET_NOT_VERIFIED', liveWriteAuthorized: false });
  }
  // This plan remains inert even if all synthetic conditions are fulfilled.
  return Object.freeze({
    allowed: true,
    reasonCode: 'OFFLINE_APPROVED_DESIGN',
    action: serverCase.action,
    caseId: request.caseId,
    reviewedTargets: Object.freeze([...targets]),
    expectedPrivateAudit: Object.freeze({
      eventKind: 'history.exception.authorized',
      caseId: request.caseId,
      reviewerMemberId: verifiedCaller.memberId,
      action: serverCase.action,
      targetCount: targets.length,
      // No email/name/memo/token/LINE ID/original Form cell values.
    }),
    liveWriteAuthorized: false,
  });
}
