import assert from 'node:assert/strict';
import {PHASE32_TWO_SHEET_POLICY as policy, PHASE32_SOURCE_HEADERS as headers,
 planSourceTab,assessMigrationPlan} from
 '../d1-staging/analysis/phase32-two-sheet-cutover-guard.mjs';
assert.deepEqual(policy.onlyTransferSheets,['全体収支管理表','練習日程マスタ']);
assert.equal(policy.canonicalWorkbookTitle,'全力☆スマッシュ 運用管理ツール');
assert.equal(policy.allRecordsNoFixedExpiry,true);
assert.equal(policy.stageSyntheticUsersAllowed,true);
for(const key of ['googleFormArchiveApproved','legacyAttendanceImportApproved',
 'legacyPaymentDetailImportApproved','legacyMemberImportApproved',
 'legacyTestUserImportApproved','automaticDeleteAllowed','productionTestUserImportAllowed',
 'dataCopyOrLiveD1WriteAuthorized','googleFormLinkDisableAuthorizedNow',
 'productionCutoverAuthorized']) assert.equal(policy[key],false,key);
assert.equal(headers['全体収支管理表'].headerRow,1);
assert.equal(headers['全体収支管理表'].headers.length,9);
assert.equal(headers['練習日程マスタ'].headerRow,2);
assert.equal(headers['練習日程マスタ'].headers.length,7);
for(const sheetName of policy.onlyTransferSheets){
 const h=headers[sheetName];
 const r=planSourceTab({workbookTitle:policy.canonicalWorkbookTitle,
   sheetName,sourceVerified:true,headers:[...h.headers],headerRow:h.headerRow});
 assert.equal(r.code,'DESIGN_ELIGIBLE_NEEDS_TRANSFORM_PARITY_AND_CUTOVER_APPROVAL');
 assert.equal(r.realImportAuthorized,false);
 assert.equal(r.productionAuthorized,false);
 assert.equal(planSourceTab({workbookTitle:policy.canonicalWorkbookTitle,
   sheetName,sourceVerified:false,headers:[...h.headers],headerRow:h.headerRow
 }).code,'SOURCE_PROVENANCE_UNVERIFIED');
 assert.equal(planSourceTab({workbookTitle:policy.canonicalWorkbookTitle,
   sheetName,sourceVerified:true,headers:[...h.headers,'余計な列'],headerRow:h.headerRow
 }).code,'SOURCE_HEADER_MISMATCH');
 assert.equal(planSourceTab({workbookTitle:policy.canonicalWorkbookTitle,
   sheetName,sourceVerified:true,headers:[...h.headers],headerRow:1+h.headerRow
 }).code,'SOURCE_HEADER_MISMATCH');
}
for(const sheetName of ['フォームの回答','フォームの回答_領収書',
 '参加者一覧','参加者集計','領収書一覧','テンプレート',
 '2026/11/28','メンバー','登録申請','出欠回答','集金記録']){
 assert.equal(planSourceTab({workbookTitle:policy.canonicalWorkbookTitle,
    sheetName,sourceVerified:true,headers:[],headerRow:1
 }).code,'EXCLUDED_SOURCE_TAB',sheetName);
}
assert.equal(planSourceTab({workbookTitle:'別のテスト台帳',sheetName:'全体収支管理表',
    sourceVerified:true,headers:headers['全体収支管理表'].headers,headerRow:1
}).code,'NOT_CANONICAL_WORKBOOK');
const good={
 sourceTabs:[...policy.onlyTransferSheets],
 otherTabDataCount:0,sourceFormulaValuesVerified:true,
 balanceChronologyVerified:true,kindAndStableIdMappingApproved:true,
 scheduleFlagMappingApproved:true,testFixtureSeparated:true,rollbackReady:true
};
const ok=assessMigrationPlan(good);
assert.equal(ok.code,'OFFLINE_PREPARED_REAL_MIGRATION_NOT_APPROVED');
assert.equal(ok.canCopyRealData,false);
assert.equal(ok.canGoLive,false);
const bad=[
 {sourceTabs:['全体収支管理表','フォームの回答']},
 {sourceTabs:['全体収支管理表','全体収支管理表']},
 {sourceTabs:['練習日程マスタ']},
 {otherTabDataCount:1},
 {sourceFormulaValuesVerified:false},
 {balanceChronologyVerified:false},
 {kindAndStableIdMappingApproved:false},
 {scheduleFlagMappingApproved:false},
 {testFixtureSeparated:false},
 {rollbackReady:false}
];
for(const item of bad){
 const r=assessMigrationPlan({...good,...item});
 assert.notEqual(r.code,'OFFLINE_PREPARED_REAL_MIGRATION_NOT_APPROVED');
 assert.equal(r.canCopyRealData,false);
 assert.equal(r.canGoLive,false);
}
console.log('PHASE32_TWO_SHEET_POLICY_PASS: exact headers, two source tabs only, formula/balance and mapping gates, synthetic users allowed only in staging, no live move');
