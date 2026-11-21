import assert from 'node:assert/strict';
import {P34,draftInitialImportedSchedule as draft,
  reviewPublication as review} from '../d1-staging/analysis/phase34-manual-publish-gate-offline.mjs';

assert.equal(P34.importInitiallyEnabled,false);
assert.equal(P34.preserveOriginalG,true);
assert.equal(P34.originalGIsPublicationAuthorization,false);
assert.equal(P34.autoPublish,false);
assert.equal(P34.publishPastSchedules,false);
assert.equal(P34.noFixedRetentionPeriod,true);
for(const k of ['noAutoDelete'])assert.equal(P34[k],true);
for(const k of ['actualGoogleReadOrWriteAuthorized','actualCloudflareD1WriteAuthorized',
  'liveApiPublished','productionCutoverAuthorized'])assert.equal(P34[k],false);

for(const originalG of [true,false]) {
  const input={sourceTab:'練習日程マスタ',sourceRow:3,originalG,
    practiceId:'PR-FICTION-001',sourceApproved:true,
    existingTargetRowCount:0,targetEnabled:false};
  const r=draft(input);
  assert.equal(r.code,'OFFLINE_IMPORT_CANDIDATE_ONLY');
  assert.equal(r.originalG,originalG);
  assert.equal(r.initialEnabled,false);
  assert.equal(r.manualReviewRequired,true);
  assert.equal(r.canExecuteLive,false);
  assert.equal(draft({...input,targetEnabled:true}).code,
    'ALL_IMPORTED_PRACTICES_MUST_BEGIN_DISABLED');
  assert.equal(draft({...input,existingTargetRowCount:1}).code,
    'SOURCE_OR_MAPPING_NOT_VERIFIED');
  assert.equal(draft({...input,sourceApproved:false}).code,
    'SOURCE_OR_MAPPING_NOT_VERIFIED');
  assert.equal(draft({...input,sourceTab:'フォームの回答'}).code,
    'SOURCE_OR_MAPPING_NOT_VERIFIED');
  assert.equal(draft({...input,sourceRow:2}).code,
    'SOURCE_OR_MAPPING_NOT_VERIFIED');
  assert.equal(draft({...input,originalG:'TRUE'}).code,
    'SOURCE_OR_MAPPING_NOT_VERIFIED');
}

const serverActor={
  memberId:'M-FICTION-ADMIN',tokenVerified:true,
  currentAccountVerified:true,active:true,admin:true,withdrawn:false
};
const cutoverGate={
  separateProductionApproval:true,formalGoLiveWindowActive:true,
  sourceSnapshotReconciled:true,stagingUsersExcluded:true
};
const request={
  action:'publish',secondConfirmation:true,reviewedTargetByAdmin:true,
  operationId:'OP-FICTION-001',reviewTokenId:'RV-FICTION-001',
  practiceId:'PR-FICTION-001',expectedVersion:0,
  operationAlreadyUsed:false,reviewTokenAlreadyUsed:false,
};
const practice={
  practiceId:'PR-FICTION-001',
  exactlyOneSourceTrace:true,originalG:false,sourceGImmutable:true,
  enabled:false,version:0,practiceDate:'2099-03-12',
  archiveOrDeletionInProgress:false,participantOrMatchConflict:false
};
const ledger={
  finalBalancesReconciled:true,priorFinancialOrderSafe:true,
  noLaterConfirmedRowsAffected:true,matchingPracticeRowCount:1,
  ledgerPracticeId:practice.practiceId,ledgerDate:practice.practiceDate,
  kind:'practice',status:'open',rowId:'P-'+practice.practiceId
};
const input={serverActor,cutoverGate,request,practice,ledger,today:'2099-01-01'};
const eligible=review(input);
assert.equal(eligible.code,'OFFLINE_MANUAL_PUBLISH_ELIGIBLE_ONLY');
assert.equal(eligible.sourceGRetained,false,'G=false must not block manual publication after review');
assert.equal(eligible.canExecuteLive,false);
assert.equal(eligible.needsAtomicScheduleLedgerAndAuditCommit,true);
assert.equal(eligible.afterVersion,1);
assert.equal(review({...input,practice:{...practice,originalG:true}}).code,
 'OFFLINE_MANUAL_PUBLISH_ELIGIBLE_ONLY');
assert.equal(review({...input,practice:{...practice,originalG:true}}).sourceGRetained,true);

function blocked(overrides,expected) {
 const out=review({...input,...overrides});
 assert.equal(out.code,expected);
 assert.equal(out.canExecuteLive,false);
 assert.equal(out.canWriteRealD1,false);
}
for(const [field,val] of [
 ['tokenVerified',false],['currentAccountVerified',false],['active',false],
 ['admin',false],['withdrawn',true],['memberId','']
]){
 blocked({serverActor:{...serverActor,[field]:val}},'UNAUTHORIZED_OR_INACTIVE_ADMIN');
}
blocked({serverActor:{...serverActor,admin:false,role:'admin'}},
 'UNAUTHORIZED_OR_INACTIVE_ADMIN');
for(const field of Object.keys(cutoverGate))
 blocked({cutoverGate:{...cutoverGate,[field]:false}},'FORMAL_CUTOVER_NOT_AUTHORIZED');
for(const [field,value] of [
  ['action','auto'],['secondConfirmation',false],
  ['reviewedTargetByAdmin',false],['operationId',''],
  ['reviewTokenId',''],['practiceId','']
])blocked({request:{...request,[field]:value}},'EXPLICIT_ADMIN_REVIEW_REQUIRED');
for(const [field,value] of [
  ['enabled',true],['version',1],['sourceGImmutable',false],
  ['exactlyOneSourceTrace',false],['originalG','yes'],['practiceId','PR-OTHER-001'],
]){
 blocked({practice:{...practice,[field]:value}},'PRACTICE_CONFLICT_OR_STALE_VERSION');
}
blocked({request:{...request,expectedVersion:1}},'PRACTICE_CONFLICT_OR_STALE_VERSION');
blocked({today:'2099-03-13'},'PAST_OR_INVALID_DATE_CANNOT_PUBLISH');
blocked({practice:{...practice,practiceDate:'2099-02-31'}},'PAST_OR_INVALID_DATE_CANNOT_PUBLISH');
blocked({today:'2099-03-12'},'OFFLINE_MANUAL_PUBLISH_ELIGIBLE_ONLY');
blocked({practice:{...practice,archiveOrDeletionInProgress:true}},'PRACTICE_DEPENDENCY_LOCKED');
blocked({practice:{...practice,participantOrMatchConflict:true}},'PRACTICE_DEPENDENCY_LOCKED');
for(const field of ['finalBalancesReconciled','priorFinancialOrderSafe',
  'noLaterConfirmedRowsAffected'])
 blocked({ledger:{...ledger,[field]:false}},'LEDGER_INTEGRITY_NOT_VERIFIED');
blocked({ledger:{...ledger,matchingPracticeRowCount:0}},
 'LEDGER_CREATION_NEEDS_ATOMIC_APPROVED_IMPLEMENTATION');
blocked({ledger:{...ledger,matchingPracticeRowCount:2}},'LEDGER_INTEGRITY_NOT_VERIFIED');
blocked({ledger:{...ledger,rowId:'P-MISMATCH'}},'LINKED_LEDGER_ROW_CONFLICT');
blocked({ledger:{...ledger,kind:'other'}},'LINKED_LEDGER_ROW_CONFLICT');
blocked({ledger:{...ledger,status:'confirmed'}},'LINKED_LEDGER_ROW_CONFLICT');
blocked({request:{...request,operationAlreadyUsed:true}},'REPLAY_OR_DUPLICATE_REVIEW');
blocked({request:{...request,reviewTokenAlreadyUsed:true}},'REPLAY_OR_DUPLICATE_REVIEW');

console.log('PHASE34_MANUAL_PUBLISH_GATE_PASS: original G preserved, all imported disabled, active admin + distinct confirmation required, past/ledger/replay unsafe cases refused, no real writes');
