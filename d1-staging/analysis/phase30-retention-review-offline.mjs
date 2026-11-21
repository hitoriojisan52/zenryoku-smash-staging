/**
 * Phase30: D1 Form history retention REVIEW ONLY, offline design PoC.
 * User approved explicit retention period and admin review at expiry.
 * User HAS NOT specified years or starting-date basis.
 * No real source reads, D1 operation, deletion/masking, API or production.
 */
export const PHASE30_RETENTION_POLICY = Object.freeze({
  approved: 'FIXED_PERIOD_WITH_ADMIN_REVIEW',
  yearsApproved: null,
  startBasisApproved: null,
  possibleStartBasesForUserDecision: Object.freeze([
    'practice_date',
    'response_date',
    'first_d1_import_date'
  ]),
  expiryAction: 'ADMIN_REVIEW_REQUIRED_ONLY',
  autoDelete: false,
  autoMask: false,
  autoExcludeHistoricalImport: false,
  readers: Object.freeze(['admin']),
  crossStoreDeletionScope: 'D1_ONLY',
  googleOriginalStatus: 'UNRESOLVED',
  backupStatus: 'UNRESOLVED',
  liveD1WriteAuthorized: false,
  liveGoogleChangeAuthorized: false,
  liveApiPublicationAuthorized: false,
  productionAuthorized: false,
});

function requireDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day))
    throw new Error('RETENTION_DATE_INVALID');
  const [year,month,date]=day.split('-').map(Number);
  const parsed=new Date(Date.UTC(year,month-1,date));
  if (year<1900 || year>9998 || parsed.getUTCFullYear()!==year ||
      parsed.getUTCMonth()+1!==month || parsed.getUTCDate()!==date)
    throw new Error('RETENTION_DATE_INVALID');
  return {year,month,date};
}

function dateText(year,month,date) {
  return `${String(year).padStart(4,'0')}-${String(month).padStart(2,'0')}-${String(date).padStart(2,'0')}`;
}

/** Gregorian calendar anniversary, Feb-29 becomes Feb-28 in non-leap years. */
export function candidateReviewDate(startDay,years) {
  const {year,month,date}=requireDay(startDay);
  if (!Number.isSafeInteger(years) || years<1 || years>50 || year+years>9998)
    throw new Error('RETENTION_YEARS_NOT_APPROVED');
  const lastDay=new Date(Date.UTC(year+years,month,0)).getUTCDate();
  return dateText(year+years,month,Math.min(date,lastDay));
}

/**
 * Offline-only, pure policy evaluation. Both years and basis must be
 * confirmed by the user in a future turn: no default period or origin.
 * Dates are synthetic "YYYY-MM-DD" calendar days, not parsed raw Google cells.
 * Review requirement is NOT permission to purge or alter any value.
 */
export function evaluateHistoryReview({
  policy = PHASE30_RETENTION_POLICY,
  rowDates = {},
  today,
} = {}) {
  requireDay(today);
  const result = {
    status:'CONFIGURATION_REQUIRED',
    reviewDueDate:null,
    adminReviewRequired:false,
    anyDeletionAuthorized:false,
    anyMaskingAuthorized:false,
    autoArchiveExcluded:false,
    liveActionAuthorized:false,
    googleOriginalStatus:'UNRESOLVED',
    backupStatus:'UNRESOLVED',
  };
  if (policy?.approved !== 'FIXED_PERIOD_WITH_ADMIN_REVIEW' ||
      policy.autoDelete !== false || policy.autoMask !== false ||
      policy.autoExcludeHistoricalImport !== false ||
      (!Number.isSafeInteger(policy.yearsApproved) ||
       policy.yearsApproved < 1 || policy.yearsApproved > 50) ||
      !['practice_date','response_date','first_d1_import_date'].includes(policy.startBasisApproved)) {
    return Object.freeze(result);
  }
  const start = rowDates[policy.startBasisApproved];
  if (!start) return Object.freeze({...result,status:'SOURCE_DATE_REQUIRED'});
  let reviewDueDate;
  try { reviewDueDate=candidateReviewDate(start,policy.yearsApproved); }
  catch { return Object.freeze({...result,status:'SOURCE_DATE_INVALID'}); }
  const due=today>=reviewDueDate;
  return Object.freeze({
    ...result,
    status:due?'ADMIN_REVIEW_DUE':'RETENTION_PERIOD_ACTIVE',
    reviewDueDate,
    adminReviewRequired:due,
  });
}
