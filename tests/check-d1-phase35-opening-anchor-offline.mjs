import assert from 'node:assert/strict';
import {PHASE35,previewTechnicalOpeningDate as anchor,
  checkCandidateD1Order as order}
  from '../d1-staging/analysis/phase35-opening-anchor-offline.mjs';
import {classifyLegacyLedgerRow as classify}
  from '../d1-staging/analysis/phase33-two-sheet-effective-rows-offline.mjs';

const serial=d=>(Date.parse(d+'T00:00:00Z')-Date.UTC(1899,11,30))/86400000;
const a=(rowNumber,effective)=>classify({rowNumber,effective});
const opening=a(2,['架空繰越',null,null,null,null,900,'架空担当',true,null]);
const first=a(3,[serial('2099-01-05'),3,'架空体育館',250,90,1060,'架空担当',true,null]);
const sameDay=a(4,[serial('2099-01-05'),0,'架空立替',0,180,880,'',false,null]);
const otherDay=a(5,[serial('2099-01-07'),0,'架空その他',0,1200,-320,'',false,'架空確認印']);
const unused=a(400,[null,null,null,null,null,null,null,false,null]);
assert.equal(PHASE35.openingAnchorIsActualTransactionDate,false);
assert.equal(PHASE35.openingFirstWithinSameDay,true);
assert.equal(PHASE35.dataImportAuthorized,false);
assert.equal(PHASE35.productionAuthorized,false);
assert.equal(PHASE35.noFixedRetention,true);
assert.equal(PHASE35.automaticDelete,false);

const base=[otherDay,unused,opening,sameDay,first];
const approved=anchor(base);
assert.equal(approved.code,'TECHNICAL_OPENING_DATE_APPROVED_PREVIEW');
assert.equal(approved.technicalLedgerDate,'2099-01-05');
assert.equal(approved.openingSourceRow,2);
assert.equal(approved.firstDatedSourceRow,3);
assert.equal(approved.originalOpeningHadNoDate,true);
assert.equal(approved.isHistoricalEventDate,false);
assert.equal(approved.openingKind,'opening');
assert.equal(approved.sourceRowCount,4);
assert.equal(approved.canWriteRealD1,false);
assert.equal('sourceBalanceYen' in approved,false);
assert.equal('openingDate' in approved,false);

const mapping=[
 {sourceRow:2,kind:'opening',rowId:'O-FICTION-001'},
 {sourceRow:3,kind:'practice',rowId:'P-FICTION-001'},
 {sourceRow:4,kind:'reimbursement',rowId:'R-FICTION-001'},
 {sourceRow:5,kind:'other',rowId:'S-FICTION-001'}
];
const passed=order({classifications:base,assignments:mapping,
  mappingReviewed:true,sourceSnapshotVerified:true});
assert.equal(passed.code,'FICTIONAL_D1_ORDER_PARITY_ONLY');
assert.equal(passed.reviewedRows,4);
assert.equal(passed.actualBusinessMappingsApproved,false);
assert.equal(passed.canWriteRealD1,false);

const edit=(c,overrides)=>({...c,...overrides});
const mismatch=order({classifications:base,
 assignments:[mapping[0],edit(mapping[1],{kind:'other'}),edit(mapping[2],{kind:'practice'}),mapping[3]],
 mappingReviewed:true,sourceSnapshotVerified:true});
assert.equal(mismatch.code,'D1_ORDER_WOULD_CHANGE_SOURCE_ROW_BALANCES');
assert.equal(mismatch.canWriteRealD1,false);
assert.equal(order({classifications:base,assignments:mapping}).code,
 'MAPPING_AND_SNAPSHOT_REVIEW_REQUIRED');
assert.equal(order({classifications:base,assignments:mapping,
 sourceSnapshotVerified:true}).code,'MAPPING_AND_SNAPSHOT_REVIEW_REQUIRED');
assert.equal(order({classifications:base,assignments:mapping.slice(0,3),
 mappingReviewed:true,sourceSnapshotVerified:true}).code,'MAPPING_COUNT_MISMATCH');
assert.equal(order({classifications:base,assignments:[mapping[0],mapping[1],mapping[1],mapping[3]],
 mappingReviewed:true,sourceSnapshotVerified:true}).code,'INVALID_OR_DUPLICATE_KIND_OR_ROW_ID');
assert.equal(order({classifications:base,assignments:mapping.map(x=>x.sourceRow===4?
 edit(x,{kind:'opening'}):x),mappingReviewed:true,sourceSnapshotVerified:true}).code,
 'UNIQUE_OPENING_KIND_REQUIRED');

assert.equal(anchor([]).code,'MISSING_OPENING');
assert.equal(anchor([opening]).code,'MISSING_FIRST_DATED_TRANSACTION');
assert.equal(anchor([first,otherDay]).code,'SINGLE_UNDATED_OPENING_REQUIRED');
assert.equal(anchor([opening,opening,first]).code,'DUPLICATE_SOURCE_ROW');
assert.equal(anchor([opening,first,a(6,[null,1,'架空説明',null,null,null,null,false,null])]).code,
 'AMBIGUOUS_OR_UNDATED_SOURCE_ROW');
assert.equal(anchor([opening,a(3,[serial('2099-01-05'),3,'架空',100,0,999,'',true,null])]).code,
 'SOURCE_BALANCE_MISMATCH');
assert.equal(anchor([opening,a(3,[serial('2099-01-05'),3,'架空',100.5,0,1000,'',true,null])]).code,
 'AMBIGUOUS_OR_UNDATED_SOURCE_ROW');
const wrongOrder=a(4,[serial('2099-01-04'),0,'架空',0,180,880,'',false,null]);
assert.equal(anchor([opening,first,wrongOrder]).code,'NONCHRONOLOGICAL_OR_INVALID_DATE');

const leapOpening=a(2,['架空繰越',null,null,null,null,0,'架空担当',true,null]);
const leapRow=a(3,[serial('2024-02-29'),3,'架空練習',0,0,0,'',true,null]);
assert.equal(anchor([leapOpening,leapRow]).technicalLedgerDate,'2024-02-29');

console.log('PHASE35_ANCHOR_PASS: opening date derived only from first dated source, same-day opening first, duplicate/invalid/misordered balances blocked, no live authorization');
