import assert from 'node:assert/strict';
import {
  P33_POLICY, HEADERS, serialToIsoDay, classifyLegacyLedgerRow,
  classifyLegacyScheduleRow, reviewLedgerBalanceChain
} from '../d1-staging/analysis/phase33-two-sheet-effective-rows-offline.mjs';
const msPerDay=86_400_000;
const serial=iso=>(Date.parse(iso+'T00:00:00Z')-Date.UTC(1899,11,30))/msPerDay;
const weekday=iso=>['日','月','火','水','木','金','土'][new Date(iso+'T00:00:00Z').getUTCDay()];
const ledger=(sourceRow, effective)=>classifyLegacyLedgerRow({rowNumber:sourceRow,effective});
const schedule=(sourceRow,effective)=>classifyLegacyScheduleRow({rowNumber:sourceRow,effective});

assert.deepEqual(P33_POLICY.approvedSourceTabs,['全体収支管理表','練習日程マスタ']);
assert.equal(P33_POLICY.sourceLedgerOpeningRow,2);
assert.equal(P33_POLICY.fullSnapshotConsistencyVerified,false);
assert.equal(P33_POLICY.targetFieldMappingApproved,false);
assert.equal(P33_POLICY.actualDataCopyAuthorized,false);
assert.equal(P33_POLICY.productionCutoverAuthorized,false);
assert.equal(P33_POLICY.autoDeleteEnabled,false);
assert.equal(HEADERS.ledger.length,9);
assert.equal(HEADERS.schedule.length,7);
assert.equal(serialToIsoDay(serial('2099-01-05')),'2099-01-05');
assert.equal(serialToIsoDay(serial('2024-02-29')),'2024-02-29');
for(const n of [0,-1,1.5,NaN,'45500',2_958_466])
  assert.throws(()=>serialToIsoDay(n),/INVALID_GOOGLE_DATE_SERIAL/);

const opening=ledger(2,['架空の繰越',null,null,null,null,900,'架空確認',true,null]);
assert.equal(opening.code,'OPENING_CANDIDATE');
assert.equal(opening.needsApprovedOpeningDate,true);
const first=ledger(3,[serial('2099-01-05'),3,'架空の開催',250,90,1060,'架空確認',true,null]);
assert.equal(first.code,'DATED_LEDGER_CANDIDATE');
assert.equal(first.dateIso,'2099-01-05');
assert.equal(first.confirmed,true);
assert.equal(first.extraFieldsNeedMapping,true);
const second=ledger(4,[serial('2099-01-06'),null,'架空の費用',0,180,880,'',false,'架空現金印']);
assert.equal(second.code,'DATED_LEDGER_CANDIDATE');
assert.equal(second.hasCashCheck,true);
assert.equal(second.confirmed,false);
const third=ledger(5,[serial('2099-01-07'),null,'架空の費用',0,1200,-320,'',false,null]);
assert.equal(third.code,'DATED_LEDGER_CANDIDATE'); // negative balance must be allowed
const emptyPreallocated=ledger(495,[null,null,null,null,null,null,null,false,null]);
assert.equal(emptyPreallocated.code,'UNUSED_FORMULA_OR_BLANK_ROW');
const blankFormulaTail=Array.from({length:484},(_,i)=>
  ledger(i+9,[null,null,null,null,null,null,null,false,null]));
assert(blankFormulaTail.every(r=>r.code==='UNUSED_FORMULA_OR_BLANK_ROW'));
const all=[opening,first,second,third];
const parity=reviewLedgerBalanceChain(all);
assert.equal(parity.code,'SOURCE_CHAIN_PARITY_ONLY');
assert.equal(parity.candidateLedgerRows,4);
assert.equal(parity.finalBalanceMatched,true);
assert.equal(parity.targetOrderAndKindStillUnapproved,true);
assert.equal(parity.actualTransferAuthorized,false);
assert.equal('finalBalanceYen' in parity,false); // never return financial info

const mismatched=ledger(4,[serial('2099-01-06'),null,'架空の費用',0,180,123,'',false,null]);
assert.equal(reviewLedgerBalanceChain([opening,first,mismatched]).code,'RUNNING_BALANCE_MISMATCH');
const backwardDate=ledger(4,[serial('2099-01-04'),0,'架空の先行費用',0,180,880,'',false,null]);
assert.equal(reviewLedgerBalanceChain([opening,first,backwardDate]).code,'SOURCE_DATE_ORDER_REVIEW_REQUIRED');
assert.equal(reviewLedgerBalanceChain([opening,first,first]).code,'DUPLICATE_SOURCE_ROW');
assert.equal(reviewLedgerBalanceChain([opening,first,emptyPreallocated]).code,'INVALID_OR_AMBIGUOUS_SOURCE_ROWS');
assert.equal(reviewLedgerBalanceChain([first]).code,'OPENING_UNRESOLVED');
assert.equal(reviewLedgerBalanceChain([]).code,'MISSING_SOURCE_LEDGER');
assert.equal(ledger(9,[null,null,null,100,null,null,null,false]).code,'UNDATED_CONTENT_REQUIRES_REVIEW');
assert.equal(ledger(9,[null,null,'説明だけ',null,null,null,null,false]).code,'UNDATED_CONTENT_REQUIRES_REVIEW');
assert.equal(ledger(3,['2099/01/05',3,'架空',100,0,100,'',true]).code,'UNRECOGNIZED_DATE_TYPE');
assert.equal(ledger(3,[serial('2099-01-05'),0,'架空',100,0,null,'',true]).code,'FINANCIAL_EFFECTIVE_VALUE_INVALID');
assert.equal(ledger(3,[serial('2099-01-05'),0,'架空',100.5,0,100,'',true]).code,'FINANCIAL_EFFECTIVE_VALUE_INVALID');
assert.equal(ledger(3,[serial('2099-01-05'),0,'架空',-1,0,100,'',true]).code,'FINANCIAL_EFFECTIVE_VALUE_INVALID');
assert.equal(ledger(3,[serial('2099-01-05'),0,'架空',100,0,100,'','confirmed']).code,'FINANCIAL_EFFECTIVE_VALUE_INVALID');
assert.equal(ledger(2,[null,null,null,null,null,1000,null,true,null]).code,'OPENING_ROW_REVIEW_REQUIRED');
assert.equal(ledger(1,[serial('2099-01-05')]).code,'INVALID_ROW_SHAPE');
assert.equal(ledger(8,new Array(10).fill(null)).code,'INVALID_ROW_SHAPE');

const date='2099-01-05';
const practice=schedule(3,[serial(date),weekday(date),'9:00-12:00',3,'架空体育館','架空備考',true]);
assert.equal(practice.code,'SCHEDULE_CANDIDATE');
assert.equal(practice.startTime,'09:00');
assert.equal(practice.endTime,'12:00');
assert.equal(practice.listCreationChecked,true);
assert.equal(practice.enabledMappingApproved,false);
assert.equal(practice.practiceIdMappingApproved,false);
assert.equal(practice.actualTransferAuthorized,false);
assert.equal(schedule(4,[null,null,null,null,null,null,null]).code,'UNUSED_SCHEDULE_ROW');
assert.equal(schedule(4,[null,null,null,null,'架空施設',null,null]).code,'UNDEFINED_SCHEDULE_DATE');
assert.equal(schedule(3,[serial(date),'水','09:00-12:00',3,'架空',null,true]).code,'SCHEDULE_WEEKDAY_MISMATCH');
assert.equal(schedule(3,[serial(date),weekday(date),'09:00-12:00',4,'架空',null,true]).code,'SCHEDULE_HOURS_MISMATCH');
assert.equal(schedule(3,[serial(date),weekday(date),'invalid time',3,'架空',null,true]).code,'SCHEDULE_TIME_BAND_INVALID');
assert.equal(schedule(3,[serial(date),weekday(date),'09:00-12:00',3,'架空',null,'yes']).code,'SCHEDULE_VALUE_INVALID');
assert.equal(schedule(3,[serial(date),weekday(date),'09:00-12:00',3,'架空',10,true]).code,'SCHEDULE_MEMO_REVIEW_REQUIRED');
assert.equal(schedule(3,[serial(date),weekday(date),'09:00-12:00',3,'架空',null,true,'extra']).code,'INVALID_ROW_SHAPE');

console.log('PHASE33_SOURCE_ROWS_PASS: opening separated, 484 populated-formula-looking empty rows ignored, strict date/JPY and running-balance, schedule weekday/time/flag unapproved, no production writes');
