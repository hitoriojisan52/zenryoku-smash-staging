/**
 * Phase35 user-approved A. PURE OFFLINE migration preflight.
 * Undated opening (source row 2) is given a TECHNICAL D1 ledger_date
 * equal to the FIRST actual dated source transaction. Never claim the
 * date was actually present in the source opening record.
 * D1 order remains date -> kind -> row ID, with opening kind before
 * every same-day practice/reimbursement/other kind.
 */
export const PHASE35=Object.freeze({
  workbook:'全力☆スマッシュ 運用管理ツール',
  approvedSourceTabs:Object.freeze(['全体収支管理表','練習日程マスタ']),
  openingSourceRow:2,
  anchorBasis:'FIRST_DATED_EFFECTIVE_LEDGER_ROW',
  openingAnchorIsActualTransactionDate:false,
  openingFirstWithinSameDay:true,
  kindAndStableIdMappingApproved:false,
  sourceExtraColumnsMappingApproved:false,
  noFixedRetention:true,automaticDelete:false,
  dataImportAuthorized:false,productionAuthorized:false
});
const kinds=Object.freeze({opening:0,practice:1,reimbursement:2,other:3});
const answer=(code,rest={})=>Object.freeze({code,previewOnly:true,canWriteRealD1:false,
  canModifySourceGoogle:false,productionAuthorized:false,...rest});
const goodDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
  Number.isFinite(Date.parse(s+'T00:00:00Z'))&&
  new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const yen=n=>typeof n==='number'&&Number.isSafeInteger(n);
const rowCheck=s=>s&&Number.isSafeInteger(s.sourceRow)&&s.sourceRow>=2;

/** Phase33 classifications only; never read raw Sheets or formulas. */
export function previewTechnicalOpeningDate(all=[]){
  if(!Array.isArray(all)||!all.every(rowCheck))
    return answer('INVALID_SOURCE_CLASSIFICATION');
  const rows=all.filter(x=>x.code!=='UNUSED_FORMULA_OR_BLANK_ROW')
    .slice().sort((a,b)=>a.sourceRow-b.sourceRow);
  if(!rows.length)return answer('MISSING_OPENING');
  if(new Set(rows.map(x=>x.sourceRow)).size!==rows.length)
    return answer('DUPLICATE_SOURCE_ROW');
  if(rows[0].code!=='OPENING_CANDIDATE'||rows[0].sourceRow!==2||
     rows.filter(x=>x.code==='OPENING_CANDIDATE').length!==1)
    return answer('SINGLE_UNDATED_OPENING_REQUIRED');
  const opening=rows[0],dated=rows.slice(1);
  if(!yen(opening.sourceBalanceYen)||opening.sourceBalanceYen<0||
     opening.needsApprovedOpeningDate!==true)
    return answer('INVALID_OPENING_BALANCE');
  if(!dated.length)return answer('MISSING_FIRST_DATED_TRANSACTION');
  if(dated.some(x=>x.code!=='DATED_LEDGER_CANDIDATE'))
    return answer('AMBIGUOUS_OR_UNDATED_SOURCE_ROW');
  let previous=opening.sourceBalanceYen,lastDate='';
  for(const x of dated){
    if(!goodDate(x.dateIso)||(lastDate&&x.dateIso<lastDate))
      return answer('NONCHRONOLOGICAL_OR_INVALID_DATE');
    if(!yen(x.incomeYen)||x.incomeYen<0||
       !yen(x.expenseYen)||x.expenseYen<0||!yen(x.balanceYen))
      return answer('INVALID_SOURCE_AMOUNT');
    const next=previous+x.incomeYen-x.expenseYen;
    if(!yen(next)||next!==x.balanceYen)
      return answer('SOURCE_BALANCE_MISMATCH');
    previous=next;lastDate=x.dateIso;
  }
  return answer('TECHNICAL_OPENING_DATE_APPROVED_PREVIEW',{
    technicalLedgerDate:dated[0].dateIso,
    openingSourceRow:2,
    firstDatedSourceRow:dated[0].sourceRow,
    originalOpeningHadNoDate:true,
    isHistoricalEventDate:false,
    openingKind:'opening',
    openingStatusRequiresReview:true,
    sourceBalanceMustBeKept:true,
    sourceRowCount:rows.length,
    liveKindIdMappingApproved:false
  });
}

/** Compare proposed D1 date/kind/rowId order to original source row order.
 * The proposed IDs/kinds are FICTIONAL. Never treat an offline success
 * as actual approval for business classification.
 */
export function checkCandidateD1Order({classifications,assignments,
  mappingReviewed=false,sourceSnapshotVerified=false}={}){
  const preview=previewTechnicalOpeningDate(classifications);
  if(preview.code!=='TECHNICAL_OPENING_DATE_APPROVED_PREVIEW')
    return answer('SOURCE_PREFLIGHT_REJECTED',{reason:preview.code});
  if(!mappingReviewed||!sourceSnapshotVerified)
    return answer('MAPPING_AND_SNAPSHOT_REVIEW_REQUIRED');
  const source=classifications.filter(x=>x.code!=='UNUSED_FORMULA_OR_BLANK_ROW')
    .slice().sort((a,b)=>a.sourceRow-b.sourceRow);
  if(!Array.isArray(assignments)||assignments.length!==source.length)
    return answer('MAPPING_COUNT_MISMATCH');
  const byRow=new Map(),ids=new Set();
  for(const m of assignments){
    if(!m||!Number.isSafeInteger(m.sourceRow)||!Object.hasOwn(kinds,m.kind)||
       typeof m.rowId!=='string'||!/^[A-Za-z0-9_-]{8,100}$/.test(m.rowId)||
       byRow.has(m.sourceRow)||ids.has(m.rowId))
      return answer('INVALID_OR_DUPLICATE_KIND_OR_ROW_ID');
    byRow.set(m.sourceRow,m);ids.add(m.rowId);
  }
  if(source.some(x=>!byRow.has(x.sourceRow)))return answer('UNMAPPED_SOURCE_ROW');
  const modeled=source.map(x=>({
    sourceRow:x.sourceRow,
    date:x.code==='OPENING_CANDIDATE'?preview.technicalLedgerDate:x.dateIso,
    kind:byRow.get(x.sourceRow).kind,rowId:byRow.get(x.sourceRow).rowId
  }));
  if(modeled[0].kind!=='opening'||modeled.slice(1).some(x=>x.kind==='opening'))
    return answer('UNIQUE_OPENING_KIND_REQUIRED');
  const sorted=modeled.slice().sort((a,b)=>a.date.localeCompare(b.date)||
    kinds[a.kind]-kinds[b.kind]||a.rowId.localeCompare(b.rowId));
  if(sorted.some((x,i)=>x.sourceRow!==modeled[i].sourceRow))
    return answer('D1_ORDER_WOULD_CHANGE_SOURCE_ROW_BALANCES',{
      originalOrderMustBePreserved:true,actualBusinessMappingsApproved:false
    });
  return answer('FICTIONAL_D1_ORDER_PARITY_ONLY',{
    reviewedRows:modeled.length,
    firstRowIsTechnicalOpening:true,
    perRowFinancialParityStillRequired:true,
    actualBusinessMappingsApproved:false
  });
}
