/**
 * Phase31 historical compatibility shim.
 * Phase31's former broad "GAS trial forms" source categorization was
 * superseded BEFORE merger by the user's exact two-source-tabs requirement.
 * Fail closed regardless of category. Use Phase32's explicit two-tab offline
 * preflight for all future migration design.
 */
export const PHASE31_MIGRATION_POLICY = Object.freeze({
  supersededBy:'PHASE32_TWO_SHEET_ONLY',
  historicalClassifierImportAllowed:false,
  legacyGoogleFormAnswerD1Archive:false,
  noFixedRetentionPeriodAllData:true,
  timeBasedAutomaticDelete:false,
  capacityTriggeredAutomaticDelete:false,
  actualD1DataTransferAuthorized:false,
  productionAuthorized:false,
});
export function planMigrationCategory() {
  return Object.freeze({
    code:'BLOCKED_SUPERSEDED_PHASE32_SCOPE',
    reason:'USE_EXACT_TWO_SOURCE_SHEETS_ONLY',
    importAuthorized:false,
    deleteAuthorized:false,
    previewOnly:true,
  });
}
export function planRetentionReview({event}={}) {
  const needsReview=['DATABASE_CAPACITY_CONCERN','OTHER_BUSINESS_NEED'].includes(event);
  return Object.freeze({
    needsReview,canDelete:false,scheduleFixedExpiry:false,retentionPeriod:null,
    reviewDecision:needsReview?
      'USER_REVIEW_REQUIRED_BEFORE_POLICY_CHANGE':'NO_ACTION'
  });
}
