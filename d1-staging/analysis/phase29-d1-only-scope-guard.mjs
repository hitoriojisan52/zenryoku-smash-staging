/**
 * Phase29 USER-APPROVED B: D1 ONLY exceptional Form-PII masking/erasure.
 *
 * OFFLINE / fictional planning helper, not a Worker route or D1 adapter.
 * A successful D1 target-row change MUST NEVER be described as an entire
 * subject's data erased: other snapshots, Google originals and backups may
 * retain the same data; retention and consent are still unsettled.
 */
export const PHASE29_SCOPE_POLICY = Object.freeze({
  approvedScope: 'D1_ONLY',
  excludedStores: Object.freeze(['GOOGLE_FORM_ORIGINAL','GOOGLE_OR_OTHER_BACKUP']),
  nonD1Handling: 'UNRESOLVED_NO_WRITE',
  originalGoogleChangeAllowed: false,
  backupChangeAllowed: false,
  legacy3TabSampleInScope: false,
  approvedHistoryReaders: Object.freeze(['admin']),
  automaticallyDeleteOnWithdrawal: false,
  everClaimAllStoresErased: false,
  fullCompletionPermitted: false,
  liveD1MutationAuthorized: false,
  externalDataTransferAuthorized: false,
  historyApiPublished: false,
  productionAuthorized: false,
  retentionPeriodFinalized: false,
});

const caseIdPattern = /^CASE-SYNTHETIC-[A-Z0-9_-]{2,60}$/;

/**
 * Take ONLY simulated server-trusted status. No raw Form fields, email,
 * subject name or LINE ID are returned. No real user can trigger any action.
 * `d1TargetRowsReadbackVerified` means only independently selected rows,
 * not all possible snapshots for a subject.
 */
export function planD1OnlyPrivacyResult({caseRecord, scopeReview} = {}) {
  const base = {
    canReportD1TargetsApplied: false,
    code: 'D1_ONLY_NOT_VERIFIED',
    label: 'D1内の指定対象について未完了／要確認',
    overallDeletionComplete: false,
    nonD1Stores: Object.freeze({
      googleFormOriginal: 'UNRESOLVED',
      backups: 'UNRESOLVED'
    }),
    realWritesAuthorized: false,
    publicApiAuthorized: false,
    auditedStatusOnly: true,
  };
  if (!caseRecord || typeof caseRecord !== 'object' ||
      !caseIdPattern.test(caseRecord.caseId || '') ||
      caseRecord.serverVerified !== true ||
      caseRecord.currentAdminReverified !== true ||
      !['mask','erase'].includes(caseRecord.action) ||
      caseRecord.approvedSubjectAndRowScope !== true ||
      caseRecord.legalAndAccountingHoldCleared !== true ||
      caseRecord.caseScope !== 'D1_ONLY' ||
      !Number.isSafeInteger(caseRecord.selectedTargetCount) ||
      caseRecord.selectedTargetCount < 1 ||
      !scopeReview || scopeReview.planScope !== 'D1_ONLY' ||
      scopeReview.googleOriginalStatus !== 'UNRESOLVED' ||
      scopeReview.backupStatus !== 'UNRESOLVED' ||
      scopeReview.googleWritesPerformed !== false ||
      scopeReview.backupWritesPerformed !== false) {
    return Object.freeze(base);
  }
  const applied =
      caseRecord.atomicAuditAndChangeCommitted === true &&
      caseRecord.allSelectedRowsReadbackVerified === true &&
      caseRecord.appliedTargetCount === caseRecord.selectedTargetCount &&
      caseRecord.verifiedAction === caseRecord.action &&
      caseRecord.resultBodyContainsPII === false &&
      caseRecord.caseIdempotencyVerified === true;

  if (!applied) return Object.freeze(base);
  return Object.freeze({
    ...base,
    canReportD1TargetsApplied: true,
    code: caseRecord.action === 'erase'
      ? 'D1_SELECTED_ROWS_ERASED_OTHER_STORES_UNRESOLVED'
      : 'D1_SELECTED_ROWS_MASKED_OTHER_STORES_UNRESOLVED',
    label: caseRecord.action === 'erase'
      ? 'D1内の指定対象行を削除済み（Google原本・バックアップは未対応）'
      : 'D1内の指定対象行をマスキング済み（Google原本・バックアップは未対応）',
  });
}

/** Reject any business UI claiming a successful full erasure based on D1 alone. */
export function checkFullCompletionClaim(status) {
  return status?.overallDeletionComplete === false &&
    status?.nonD1Stores?.googleFormOriginal === 'UNRESOLVED' &&
    status?.nonD1Stores?.backups === 'UNRESOLVED' &&
    status?.realWritesAuthorized === false &&
    status?.publicApiAuthorized === false;
}
