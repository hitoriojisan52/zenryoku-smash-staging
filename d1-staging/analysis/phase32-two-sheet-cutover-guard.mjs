/**
 * Phase32 user-approved TWO SHEETS ONLY; offline policy guard, not a
 * production migrator. The original 13-tab workbook contains formulas
 * that reference excluded tabs; its displayed results must be reconciled
 * before any real cutover. No live writes, copy or public API.
 */
export const PHASE32_TWO_SHEET_POLICY = Object.freeze({
  canonicalWorkbookTitle: '全力☆スマッシュ 運用管理ツール',
  onlyTransferSheets: Object.freeze(['全体収支管理表','練習日程マスタ']),
  sourceRecordTypes: Object.freeze(['LEDGER','PRACTICE']),
  noOtherSheets: true,
  googleFormArchiveApproved: false,
  legacyAttendanceImportApproved: false,
  legacyPaymentDetailImportApproved: false,
  legacyMemberImportApproved: false,
  legacyTestUserImportApproved: false,
  allRecordsNoFixedExpiry: true,
  automaticDeleteAllowed: false,
  stageSyntheticUsersAllowed: true,
  productionTestUserImportAllowed: false,
  actualSourceValuesReadOnlyUntilApproval: true,
  dataCopyOrLiveD1WriteAuthorized: false,
  googleFormLinkDisableAuthorizedNow: false,
  productionCutoverAuthorized: false
});

export const PHASE32_SOURCE_HEADERS = Object.freeze({
  '全体収支管理表': Object.freeze({
    headerRow:1,
    headers:Object.freeze(['日付','開催時間（h）','開催場所・消費名','集金額','支出','残金','確認者','確認済','現金確認'])
  }),
  '練習日程マスタ': Object.freeze({
    headerRow:2,
    headers:Object.freeze(['開催日','曜日','時間帯','時間','開催場所','備考','参加者一覧作成'])
  })
});
function decision(code) {
  return Object.freeze({
    code,realImportAuthorized:false,sourceModificationAuthorized:false,
    productionAuthorized:false,syntheticOnly:true
  });
}
/** Never trust a browser-supplied "sheet name" or raw record as migration approval. */
export function planSourceTab({workbookTitle,sheetName,sourceVerified,headers,headerRow}={}) {
  if(workbookTitle!==PHASE32_TWO_SHEET_POLICY.canonicalWorkbookTitle)
    return decision('NOT_CANONICAL_WORKBOOK');
  if(!PHASE32_TWO_SHEET_POLICY.onlyTransferSheets.includes(sheetName))
    return decision('EXCLUDED_SOURCE_TAB');
  if(sourceVerified!==true)
    return decision('SOURCE_PROVENANCE_UNVERIFIED');
  const contract=PHASE32_SOURCE_HEADERS[sheetName];
  if(headerRow!==contract.headerRow ||
      !Array.isArray(headers) || headers.length!==contract.headers.length ||
      headers.some((h,i)=>h!==contract.headers[i]))
    return decision('SOURCE_HEADER_MISMATCH');
  return decision('DESIGN_ELIGIBLE_NEEDS_TRANSFORM_PARITY_AND_CUTOVER_APPROVAL');
}

/** Do NOT map G "参加者一覧作成" to practices.enabled. */
export function assessMigrationPlan({sourceTabs,otherTabDataCount,sourceFormulaValuesVerified,
  balanceChronologyVerified,kindAndStableIdMappingApproved,
  scheduleFlagMappingApproved,testFixtureSeparated,rollbackReady}={}) {
  const fail=(code)=>Object.freeze({code,canCopyRealData:false,canGoLive:false});
  if (!Array.isArray(sourceTabs) || sourceTabs.length!==2 ||
      new Set(sourceTabs).size!==2 ||
      PHASE32_TWO_SHEET_POLICY.onlyTransferSheets.some(t=>!sourceTabs.includes(t)) ||
      otherTabDataCount!==0)
    return fail('TWO_SHEET_SCOPE_VIOLATION');
  if(sourceFormulaValuesVerified!==true || balanceChronologyVerified!==true)
    return fail('SOURCE_EFFECTIVE_VALUE_PARITY_REQUIRED');
  if(kindAndStableIdMappingApproved!==true || scheduleFlagMappingApproved!==true)
    return fail('TRANSFORM_CONTRACT_UNRESOLVED');
  if(testFixtureSeparated!==true || rollbackReady!==true)
    return fail('TEST_ISOLATION_AND_RECOVERY_REQUIRED');
  // Even a logically sound test plan is NOT user authorization for actual move.
  return fail('OFFLINE_PREPARED_REAL_MIGRATION_NOT_APPROVED');
}
