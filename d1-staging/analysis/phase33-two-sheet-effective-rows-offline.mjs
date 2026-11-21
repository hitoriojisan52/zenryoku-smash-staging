/**
 * Phase33 offline-only, synthetic source-ROW SELECTION and balance preflight.
 * This is NOT a production migrator and MUST NOT use live Google/Cloudflare
 * values. Only two approved tabs may ever provide source record rows.
 *
 * Critical: the real 9-column ledger contains hundreds of preset formulas
 * without a transaction date; copying filled-looking formula rows would
 * fabricate transactions. Opening is a different row type, not a date row.
 */

export const P33_POLICY = Object.freeze({
  approvedSourceTabs: Object.freeze(['全体収支管理表','練習日程マスタ']),
  sourceLedgerHeaderRow: 1,
  sourceLedgerOpeningRow: 2,
  sourceScheduleHeaderRow: 2,
  ledgerDataStarts: 2,
  scheduleDataStarts: 3,
  timeBasedRetentionEnabled: false,
  autoDeleteEnabled: false,
  readOnlySnapshotRequired: true,
  fullSnapshotConsistencyVerified: false,
  targetFieldMappingApproved: false,
  actualDataCopyAuthorized: false,
  productionCutoverAuthorized: false,
});

/**
 * Google UNFORMATTED_VALUE serial days; civil date UTC rules only.
 * Formula text and display-formatted values are not permitted as dates.
 * No local timezone interpretation and no day/month guessing.
 */
export function serialToIsoDay(serial) {
  if (!Number.isInteger(serial) || serial < 1 || serial > 2958465)
    throw new Error('INVALID_GOOGLE_DATE_SERIAL');
  const milliseconds = Date.UTC(1899, 11, 30) + serial * 86_400_000;
  const date = new Date(milliseconds);
  if (!Number.isFinite(milliseconds) || Number.isNaN(date.getTime()))
    throw new Error('INVALID_GOOGLE_DATE_SERIAL');
  return date.toISOString().slice(0, 10);
}

function blank(x) { return x === '' || x === null || x === undefined; }
function integer(x) { return typeof x === 'number' && Number.isSafeInteger(x); }
function nonBlank(x) { return !blank(x); }
function result(code, extra = {}) {
  return Object.freeze({
    code,
    actualTransferAuthorized: false,
    targetWritesAuthorized: false,
    ...extra,
  });
}

const ledgerHeaders = Object.freeze([
  '日付','開催時間（h）','開催場所・消費名','集金額','支出',
  '残金','確認者','確認済','現金確認',
]);
const practiceHeaders = Object.freeze([
  '開催日','曜日','時間帯','時間','開催場所','備考','参加者一覧作成',
]);

/**
 * Read-only valuation of A:I for a single row, with physical 1-indexed row.
 * Opening row A2 has a textual carryover label, not a date serial.
 * Never classify an undated future formula row as a transaction merely
 * because the formula exists or because a preallocated checkbox is false.
 */
export function classifyLegacyLedgerRow({rowNumber, effective} = {}) {
  if (!Number.isInteger(rowNumber) || rowNumber < 2 ||
      !Array.isArray(effective) || effective.length > 9)
    return result('INVALID_ROW_SHAPE');
  const v = Array.from({length: 9}, (_, i) => effective[i]);
  const [when, hours, label, income, expense, balance, confirmer, checked, cash] = v;
  const data = [hours, label, income, expense, balance, confirmer, cash];
  if (rowNumber === 2) {
    if (typeof when !== 'string' || !when.trim() ||
        !integer(balance) || checked !== true)
      return result('OPENING_ROW_REVIEW_REQUIRED');
    return result('OPENING_CANDIDATE', {
      sourceRow: rowNumber,
      sourceBalanceYen: balance,
      sourceLabelPresent: true,
      needsApprovedOpeningDate: true,
      hoursValuePresent: nonBlank(hours),
      cashFieldPresent: nonBlank(cash),
      needsMapping: true,
    });
  }
  if (blank(when)) {
    if (data.some(nonBlank) || (checked !== false && !blank(checked)))
      return result('UNDATED_CONTENT_REQUIRES_REVIEW', {sourceRow:rowNumber});
    return result('UNUSED_FORMULA_OR_BLANK_ROW', {sourceRow:rowNumber});
  }
  if (typeof when !== 'number') return result('UNRECOGNIZED_DATE_TYPE', {sourceRow: rowNumber});
  let dateIso;
  try { dateIso = serialToIsoDay(when); }
  catch { return result('INVALID_GOOGLE_DATE_SERIAL', {sourceRow:rowNumber}); }
  if (!integer(income) || !integer(expense) || !integer(balance) ||
      income < 0 || expense < 0 || typeof label !== 'string' ||
      !label.trim() || (checked !== true && checked !== false))
    return result('FINANCIAL_EFFECTIVE_VALUE_INVALID', {sourceRow:rowNumber});
  if (nonBlank(hours) && (!integer(hours) || hours < 0))
    return result('SESSION_HOURS_REQUIRES_REVIEW', {sourceRow:rowNumber});
  return result('DATED_LEDGER_CANDIDATE', {
    sourceRow: rowNumber,
    dateIso,
    incomeYen: income,
    expenseYen: expense,
    balanceYen: balance,
    confirmed: checked,
    hasHours: nonBlank(hours),
    hasCashCheck: nonBlank(cash),
    // Cash check and activity hours are missing from ledger_rows schema.
    extraFieldsNeedMapping: nonBlank(hours) || nonBlank(cash),
    sourceOrderPreserved: true,
    categoryKnown: false,
  });
}

/**
 * Schedule G "参加者一覧作成" is not equivalent to D1 enabled.
 * Only validate source values and the exact 7-column source contract.
 */
export function classifyLegacyScheduleRow({rowNumber,effective} = {}) {
  if (!Number.isInteger(rowNumber) || rowNumber < 3 ||
      !Array.isArray(effective) || effective.length > 7)
    return result('INVALID_ROW_SHAPE');
  const v = Array.from({length:7},(_,i)=>effective[i]);
  const [when, weekday, timeBand, hours, place, note, listCreation] = v;
  if (blank(when)) {
    return (v.slice(0,6).every(blank) && (blank(v[6]) || v[6]===false))
      ? result('UNUSED_SCHEDULE_ROW', {sourceRow:rowNumber})
      : result('UNDEFINED_SCHEDULE_DATE', {sourceRow:rowNumber});
  }
  let dateIso;
  try { dateIso = serialToIsoDay(when); }
  catch { return result('INVALID_GOOGLE_DATE_SERIAL', {sourceRow:rowNumber}); }
  if (!integer(hours) || hours <= 0 || hours > 24 ||
      typeof timeBand !== 'string' || typeof place !== 'string' || !place.trim() ||
      typeof weekday !== 'string' ||
      !['日','月','火','水','木','金','土'].includes(weekday) ||
      typeof listCreation !== 'boolean')
    return result('SCHEDULE_VALUE_INVALID', {sourceRow:rowNumber});
  const m=/^(\d{1,2}):(\d{2})\s*[-–〜～]\s*(\d{1,2}):(\d{2})$/.exec(timeBand);
  if (!m) return result('SCHEDULE_TIME_BAND_INVALID', {sourceRow:rowNumber});
  const [sh,sm,eh,em]=m.slice(1).map(Number);
  if (sh>23 || eh>23 || sm>59 || em>59)
    return result('SCHEDULE_TIME_BAND_INVALID',{sourceRow:rowNumber});
  const minutes=(eh*60+em)-(sh*60+sm);
  if (minutes!==hours*60 || minutes<=0)
    return result('SCHEDULE_HOURS_MISMATCH', {sourceRow:rowNumber});
  const wd=['日','月','火','水','木','金','土'][new Date(dateIso+'T00:00:00Z').getUTCDay()];
  if (weekday!==wd)
    return result('SCHEDULE_WEEKDAY_MISMATCH', {sourceRow:rowNumber});
  if (nonBlank(note) && typeof note!=='string')
    return result('SCHEDULE_MEMO_REVIEW_REQUIRED',{sourceRow:rowNumber});
  return result('SCHEDULE_CANDIDATE', {
    sourceRow: rowNumber, dateIso,
    startTime: String(sh).padStart(2,'0')+':'+String(sm).padStart(2,'0'),
    endTime: String(eh).padStart(2,'0')+':'+String(em).padStart(2,'0'),
    hours, listCreationChecked: listCreation,
    // No source ID or enabled flag; never claim both are mapped.
    practiceIdMappingApproved: false,
    enabledMappingApproved: false,
  });
}

/**
 * Imported ledger ordered as source physical rows, NOT re-sorted by target
 * kind. Review if account balance differs from the prior committed source.
 * Strict opening line and duplicate/missing candidate detection.
 */
export function reviewLedgerBalanceChain(classifications = []) {
  if (!Array.isArray(classifications) || !classifications.length)
    return result('MISSING_SOURCE_LEDGER');
  const ordered = [...classifications].sort((a,b)=>(a.sourceRow??0)-(b.sourceRow??0));
  const opening=ordered.filter(x=>x.code==='OPENING_CANDIDATE');
  if (opening.length!==1 || ordered[0]?.code!=='OPENING_CANDIDATE' ||
      ordered[0]?.sourceRow!==2)
    return result('OPENING_UNRESOLVED');
  if (ordered.some(x=>!['OPENING_CANDIDATE','DATED_LEDGER_CANDIDATE'].includes(x.code)))
    return result('INVALID_OR_AMBIGUOUS_SOURCE_ROWS');
  if (new Set(ordered.map(x=>x.sourceRow)).size!==ordered.length)
    return result('DUPLICATE_SOURCE_ROW');
  let prev=opening[0].sourceBalanceYen;
  let lastDate='';
  for (const item of ordered.slice(1)) {
    if (item.dateIso < lastDate)
      return result('SOURCE_DATE_ORDER_REVIEW_REQUIRED',{sourceRow:item.sourceRow});
    if (!Number.isSafeInteger(prev + item.incomeYen - item.expenseYen) ||
        prev + item.incomeYen - item.expenseYen !== item.balanceYen)
      return result('RUNNING_BALANCE_MISMATCH',{sourceRow:item.sourceRow});
    prev=item.balanceYen;
    lastDate=item.dateIso;
  }
  return result('SOURCE_CHAIN_PARITY_ONLY',{
    candidateLedgerRows:ordered.length,
    // Never return source raw amount/name/id in audit or planning metadata.
    finalBalanceMatched:true,
    targetOrderAndKindStillUnapproved:true,
    cashAndHoursMappingStillUnapproved:true,
    sourceTotalsHidden:true,
  });
}

export const HEADERS = Object.freeze({
  ledger: ledgerHeaders,
  schedule: practiceHeaders,
});
