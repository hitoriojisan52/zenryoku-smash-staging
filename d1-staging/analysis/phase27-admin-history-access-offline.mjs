/**
 * D1 Phase27: OFFLINE design fixture for USER-APPROVED admin-only Form history.
 * NO routes, D1 bindings, tokens, network, Google access or live API.
 * A future server must verify LINE authentication itself, read fresh member
 * records on each request, enforce its own authorization and write a durable
 * private audit BEFORE disclosing any data. This helper CANNOT prove trust.
 */
export const PHASE27_HISTORY_POLICY = Object.freeze({
  storageRole: 'management-13-tabs',
  historyClass: 'original-seven-column-form-answers',
  approvedReaders: Object.freeze(['admin']),
  blockDutyAndMember: true,
  readPermissionFromCurrentServerMemberOnly: true,
  recheckOnEveryRead: true,
  snapshotViewMayNotMutateActiveData: true,
  auditMetadataOnly: true,
  historyContainsPersonalData: true,
  realGoogleCopyAllowed: false,
  realD1WriteAllowed: false,
  historyApiPublicationAllowed: false,
  productionDeploymentAllowed: false,
  retentionAndErasurePolicyApproved: false,
});

/** Pure fail-closed auth simulation with *fictional* ids, no real identity data. */
export function planAdminHistoryRead({request, verifiedCaller, freshMembers} = {}) {
  // Do not accept arbitrary query params; in particular ignore no client role.
  const keys = request && typeof request === 'object' && !Array.isArray(request)
    ? Object.keys(request) : [];
  const wellFormed =
    keys.length === 3 &&
    keys.every(k => ['operation','snapshotId','page'].includes(k)) &&
    request.operation === 'preview-history-read' &&
    typeof request.snapshotId === 'string' &&
    /^SYNTHETIC-[A-Z0-9_-]{4,70}$/.test(request.snapshotId) &&
    Number.isSafeInteger(request.page) && request.page >= 1 && request.page <= 50;

  const verified = verifiedCaller &&
    verifiedCaller.providerTokenVerified === true &&
    verifiedCaller.serverResolved === true &&
    typeof verifiedCaller.memberId === 'string' &&
    /^MEMBER-FICTIONAL-[A-Z0-9_-]{2,40}$/.test(verifiedCaller.memberId);

  const memberMatches = verified && Array.isArray(freshMembers)
    ? freshMembers.filter(m => m && m.memberId === verifiedCaller.memberId)
    : [];
  // Never rely on a role supplied in request, an old session role, or a
  // membership returned before a recent demotion/withdrawal.
  const currentlyAdmin = memberMatches.length === 1 &&
    memberMatches[0].active === true &&
    memberMatches[0].isAdmin === true &&
    memberMatches[0].serverSource === 'live-member-master';

  const allowed = wellFormed && !!verified && currentlyAdmin;
  return Object.freeze({
    granted: !!allowed,
    // Public-facing outcome intentionally does NOT distinguish a nonexistent
    // snapshot, disabled member, missing member or a role downgrade.
    responseCode: allowed ? 'OFFLINE_READ_PLAN_ALLOWED' : 'HISTORY_READ_FORBIDDEN',
    mustWritePrivateAuditBeforeReturningData: true,
    auditEvent: Object.freeze({
      action: 'history.read',
      result: allowed ? 'allowed' : 'denied',
      // No name, email, LINE user ID, search, IP, memo, raw payload or row data.
      // Snapshot IDs are synthetic in this offline-only model.
      snapshotId: wellFormed ? request.snapshotId : null,
      actorMemberId: verified ? verifiedCaller.memberId : null,
      reasonCode: allowed ? 'ADMIN_CURRENT' : 'NOT_AUTHORIZED',
    }),
    // No data or read capability is returned in this offline plan.
    data: null,
    liveApiEnabled: false,
  });
}
