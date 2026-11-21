/**
 * Phase34 pure, offline-only safety proof; NOT a server implementation.
 * User-approved A: source G 「参加者一覧作成」 is preserved independently
 * of newly migrated D1 practices.enabled, which MUST always start false.
 * A real publish requires a new user-approved production cutover and
 * server-side verified administrator confirmation / ledger safety checks.
 * No direct Google, Cloudflare D1, GAS or LINE calls.
 */
export const P34 = Object.freeze({
  sourceWorkbookTitle:'全力☆スマッシュ 運用管理ツール',
  sourceTab:'練習日程マスタ',
  approvedImportTabCount:2,
  importInitiallyEnabled:false,
  preserveOriginalG:true,
  originalGIsPublicationAuthorization:false,
  reviewAtFormalGoLive:'ACTIVE_ADMIN_MANUAL_TARGET_BY_TARGET',
  autoPublish:false,
  publishPastSchedules:false,
  noFixedRetentionPeriod:true,
  noAutoDelete:true,
  actualGoogleReadOrWriteAuthorized:false,
  actualCloudflareD1WriteAuthorized:false,
  liveApiPublished:false,
  productionCutoverAuthorized:false,
});

const finish=(code,extra={})=>Object.freeze({
  code,
  canExecuteLive:false,
  canWriteRealD1:false,
  canChangeRealGoogle:false,
  ...extra
});
const iso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&
  !Number.isNaN(Date.parse(s+'T00:00:00Z'))&&
  new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
const token=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{8,96}$/.test(s);

/** Only an artificial candidate; the original schedule is never changed. */
export function draftInitialImportedSchedule({sourceTab, sourceRow,
  originalG, practiceId, sourceApproved, existingTargetRowCount=0,
  targetEnabled}={}) {
  if(sourceTab!==P34.sourceTab || !Number.isSafeInteger(sourceRow) ||
     sourceRow<3 || typeof originalG!=='boolean' || sourceApproved!==true ||
     !token(practiceId) || existingTargetRowCount!==0)
    return finish('SOURCE_OR_MAPPING_NOT_VERIFIED');
  if(targetEnabled!==false)
    return finish('ALL_IMPORTED_PRACTICES_MUST_BEGIN_DISABLED');
  return finish('OFFLINE_IMPORT_CANDIDATE_ONLY',{
    practiceId, sourceRow, originalG,
    initialEnabled:false,
    manualReviewRequired:true,
    publicationPlan:'NEVER_PUBLISH_DURING_IMPORT',
  });
}

/**
 * The request payload must NEVER supply role/verification booleans.
 * These represent only the result of a hypothetical TRUSTED SERVER's
 * fresh signed token check and current active member DB lookup.
 * Must run inside a transaction with version/operation replay protections
 * and ledger+audit commit before any real practice is published.
 */
export function reviewPublication({
  serverActor, cutoverGate, request, practice, ledger, today
}={}) {
  if(!serverActor || serverActor.tokenVerified!==true ||
     serverActor.currentAccountVerified!==true ||
     serverActor.active!==true || serverActor.admin!==true ||
     serverActor.withdrawn===true || !token(serverActor.memberId))
    return finish('UNAUTHORIZED_OR_INACTIVE_ADMIN');
  if(!cutoverGate || cutoverGate.separateProductionApproval!==true ||
     cutoverGate.formalGoLiveWindowActive!==true ||
     cutoverGate.sourceSnapshotReconciled!==true ||
     cutoverGate.stagingUsersExcluded!==true)
    return finish('FORMAL_CUTOVER_NOT_AUTHORIZED');
  if(!request || request.action!=='publish' ||
     request.secondConfirmation!==true ||
     request.reviewedTargetByAdmin!==true || !token(request.operationId) ||
     !token(request.reviewTokenId) || !token(request.practiceId))
    return finish('EXPLICIT_ADMIN_REVIEW_REQUIRED');
  if(!practice || practice.practiceId!==request.practiceId ||
     practice.exactlyOneSourceTrace!==true ||
     typeof practice.originalG!=='boolean' ||
     practice.sourceGImmutable!==true || practice.enabled!==false ||
     !Number.isSafeInteger(practice.version) || practice.version<0 ||
     !Number.isSafeInteger(request.expectedVersion) ||
     request.expectedVersion!==practice.version)
    return finish('PRACTICE_CONFLICT_OR_STALE_VERSION');
  if(!iso(today) || !iso(practice.practiceDate) ||
     practice.practiceDate<today)
    return finish('PAST_OR_INVALID_DATE_CANNOT_PUBLISH');
  if(practice.archiveOrDeletionInProgress===true ||
     practice.participantOrMatchConflict===true)
    return finish('PRACTICE_DEPENDENCY_LOCKED');
  if(!ledger || ledger.finalBalancesReconciled!==true ||
     ledger.priorFinancialOrderSafe!==true ||
     ledger.noLaterConfirmedRowsAffected!==true ||
     !Number.isSafeInteger(ledger.matchingPracticeRowCount) ||
     ledger.matchingPracticeRowCount<0 || ledger.matchingPracticeRowCount>1)
    return finish('LEDGER_INTEGRITY_NOT_VERIFIED');
  if(ledger.matchingPracticeRowCount===0)
    return finish('LEDGER_CREATION_NEEDS_ATOMIC_APPROVED_IMPLEMENTATION');
  if(ledger.matchingPracticeRowCount!==1 ||
     ledger.ledgerPracticeId!==practice.practiceId ||
     ledger.ledgerDate!==practice.practiceDate ||
     ledger.kind!=='practice' || ledger.status!=='open' ||
     ledger.rowId!=='P-'+practice.practiceId)
    return finish('LINKED_LEDGER_ROW_CONFLICT');
  if(request.operationAlreadyUsed===true ||
     request.reviewTokenAlreadyUsed===true)
    return finish('REPLAY_OR_DUPLICATE_REVIEW');
  return finish('OFFLINE_MANUAL_PUBLISH_ELIGIBLE_ONLY',{
    requiredInitialEnabled:false,
    wouldEnableOnlyTargetPracticeId:practice.practiceId,
    actorMemberId:serverActor.memberId,
    beforeVersion:practice.version,
    afterVersion:practice.version+1,
    sourceGRetained:practice.originalG,
    operationId:request.operationId,
    needsAtomicScheduleLedgerAndAuditCommit:true,
    // This output is NOT a live authorization; production remains no-go.
  });
}
