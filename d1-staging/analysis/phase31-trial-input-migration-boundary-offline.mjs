/**
 * Phase31 USER-APPROVED change of direction (2026-11-22).
 *
 * A purely OFFLINE eligibility planner. No D1, Google or GAS connection.
 * It is a migration DESIGN classifier, not migration authorization.
 * "GAS trial operational records" means only records whose provenance has
 * separately been VERIFIED. A fabricated 21-tab D1 test workbook is NEVER
 * equivalent to a real GAS trial operational source.
 */
export const PHASE31_MIGRATION_POLICY = Object.freeze({
  sourceOfRecordToVerify: 'GAS_TRIAL_OPERATIONAL_INPUT',
  excludedSources: Object.freeze([
    'LEGACY_GOOGLE_FORM_TRIAL', 'OLD_3TAB_SAMPLE', 'SYNTHETIC_21TAB_FIXTURE'
  ]),
  excludedCategory: 'HISTORICAL_ATTENDANCE_ANSWER',
  oldGoogleFormRouteForFutureOperation: 'DISCONTINUE_AT_FORMAL_GO_LIVE',
  legacyGoogleFormAnswerD1Archive: false,
  gasTrialOperationalInputDesignEligible: true,
  pastAttendanceImport: false,
  noFixedRetentionPeriodAllData: true,
  futureReassessment: 'WHEN_DATABASE_CAPACITY_OR_OTHER_NEED_REQUIRES',
  capacityThresholdApproved: null,
  scheduledRetentionReview: false,
  timeBasedAutomaticDelete: false,
  capacityTriggeredAutomaticDelete: false,
  piiErasureRequestsRemainSubjectToSeparateReview: true,
  actualGoogleChangesAuthorized: false,
  actualD1DataTransferAuthorized: false,
  apiPublicationAuthorized: false,
  productionAuthorized: false,
});

const designEligible = Object.freeze(new Set([
  'MEMBER_MASTER', 'REGISTRATION_REQUEST', 'TEAM_MASTER',
  'TEAM_MEMBERSHIP', 'PRACTICE_SCHEDULE', 'LEDGER_ROW',
  'CASH_AUDIT', 'RECEIPT_REFERENCE', 'OPERATION_AUDIT',
  'WITHDRAWAL_HISTORY', 'VISITOR_REQUEST',
  'VISITOR_DECISION_AUDIT', 'MATCH_OPERATION_AUDIT',
  'MATCH_SESSION', 'MATCH_REVISION',
  'PRACTICE_DELETE_AUDIT', 'PARTICIPANT_ACTION_AUDIT',
  'MATCH_DELETE_AUDIT',
]));

function result(code, reason) {
  return Object.freeze({
    code, reason,
    importAuthorized: false,
    deleteAuthorized: false,
    previewOnly: true,
  });
}

/**
 * Only source family, business category and proven provenance are accepted.
 * All inputs are fictional codes; no names, user IDs, emails, values, dates,
 * spreadsheets IDs or raw records. Fail closed on ambiguous origin.
 *
 * Attendance records on upcoming/current practice dates may be needed for
 * continuity, but selection of the exact cutover boundary has NOT been
 * approved. Never invent a date-based threshold.
 */
export function planMigrationCategory({source, category, verifiedSource,
  provenanceVerified, attendanceWindow, dependenciesVerified} = {}) {
  if (typeof source !== 'string' || typeof category !== 'string' ||
      !['GAS_TRIAL_OPERATIONAL_INPUT','LEGACY_GOOGLE_FORM_TRIAL',
        'OLD_3TAB_SAMPLE','SYNTHETIC_21TAB_FIXTURE'].includes(source)) {
    return result('BLOCKED_UNKNOWN_SOURCE', 'SOURCE_PROVENANCE_UNCONFIRMED');
  }
  if (source === 'LEGACY_GOOGLE_FORM_TRIAL')
    return result('EXCLUDED', 'UNUSED_GOOGLE_FORM_TRIAL_SUBMISSIONS');
  if (source === 'OLD_3TAB_SAMPLE' || source === 'SYNTHETIC_21TAB_FIXTURE')
    return result('EXCLUDED', 'NON_OPERATIONAL_SAMPLE');

  if (verifiedSource !== true || provenanceVerified !== true)
    return result('BLOCKED_UNVERIFIED_TRIAL', 'VERIFY_REAL_GAS_OPERATIONAL_DATA');

  if (category === 'HISTORICAL_ATTENDANCE_ANSWER' ||
      (category === 'ATTENDANCE_ANSWER' && attendanceWindow === 'PAST')) {
    return result('EXCLUDED', 'PAST_ATTENDANCE_NOT_REQUIRED');
  }
  if (category === 'ATTENDANCE_ANSWER') {
    // A current/future response cannot be committed until the formal-live
    // cutover window, permission and financial/participant dependencies are
    // reconciled. Do not promote it to active import.
    if (attendanceWindow === 'CURRENT_OR_UPCOMING' && dependenciesVerified === true)
      return result('REVIEW_REQUIRED', 'CUTOVER_BOUNDARY_NOT_APPROVED');
    return result('BLOCKED_ATTENDANCE_AMBIGUOUS',
      'DATE_AND_PARTICIPANT_FINANCE_DEPENDENCIES_UNRESOLVED');
  }
  if (category === 'PAYMENT_RECORD') {
    // payments is FK-linked to attendances in candidate 0002 schema.
    // Historical attendance exclusion must never silently orphan payments or
    // rewrite immutable accounting snapshots.
    return result('DEPENDENCY_REVIEW_REQUIRED',
      'PAYMENT_REFERENCES_ATTENDANCE_AND_LEDGER');
  }
  if (designEligible.has(category)) {
    return result('DESIGN_ELIGIBLE_NOT_APPROVED_TO_IMPORT',
      'PRESERVE_AUTHORITY_AUDIT_AND_FINANCIAL_PARITY');
  }
  return result('BLOCKED_UNKNOWN_CATEGORY', 'CLASSIFICATION_REQUIRED');
}

export function planRetentionReview({event} = {}) {
  if (!['DATABASE_CAPACITY_CONCERN', 'OTHER_BUSINESS_NEED'].includes(event))
    return Object.freeze({
      needsReview: false, canDelete: false,
      scheduleFixedExpiry: false, retentionPeriod: null,
      reviewDecision: 'NO_ACTION',
    });
  return Object.freeze({
    needsReview: true, canDelete: false,
    scheduleFixedExpiry: false, retentionPeriod: null,
    reviewDecision: 'USER_REVIEW_REQUIRED_BEFORE_POLICY_CHANGE',
  });
}
