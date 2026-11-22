-- Phase49 CANDIDATE / UNAPPLIED / FICTIONAL / OFFLINE ONLY.
-- Never put this file in migrations/ or apply to any existing D1.
-- A future BFF must freshly authenticate/authorize and supply server-side parameters;
-- these tables cannot verify LINE tokens, CSRF, Origin or the true membership source.
PRAGMA foreign_keys=ON;

CREATE TABLE phase49_authority (
  owner_scope_hmac TEXT NOT NULL CHECK(length(owner_scope_hmac)=64),
  operation TEXT NOT NULL CHECK(operation IN ('setup.admin','setup.opening')),
  actor_binding_hmac TEXT NOT NULL CHECK(length(actor_binding_hmac)=64),
  role TEXT NOT NULL CHECK(role IN ('bootstrap','admin')),
  revision INTEGER NOT NULL CHECK(revision>=1),
  status TEXT NOT NULL CHECK(status IN ('active','revoked')),
  PRIMARY KEY(owner_scope_hmac,operation),
  CHECK((operation='setup.admin' AND role='bootstrap') OR
        (operation='setup.opening' AND role='admin'))
);
-- Revocation/role rotation MUST update this SAME atomic DB, advance revision,
-- and never restore a revoked binding without a separately approved procedure.

CREATE TABLE phase49_review_case (
  case_ref TEXT PRIMARY KEY CHECK(length(case_ref) BETWEEN 17 AND 85 AND substr(case_ref,1,5)='CASE_'),
  owner_scope_hmac TEXT NOT NULL,
  operation TEXT NOT NULL,
  original_actor_binding_hmac TEXT NOT NULL CHECK(length(original_actor_binding_hmac)=64),
  original_authority_revision INTEGER NOT NULL CHECK(original_authority_revision>=1),
  state TEXT NOT NULL CHECK(state IN ('pending','manual_review','committed')),
  recovery_until INTEGER NOT NULL,
  UNIQUE(case_ref,owner_scope_hmac,operation),
  FOREIGN KEY(owner_scope_hmac,operation)
    REFERENCES phase49_authority(owner_scope_hmac,operation)
);
-- No raw LINE ID, operationId, token, opening amount/date or business payload.

CREATE TABLE phase49_inspection_receipt (
  inspection_ref TEXT PRIMARY KEY
    CHECK(length(inspection_ref) BETWEEN 20 AND 88 AND substr(inspection_ref,1,8)='INSPECT_'),
  case_ref TEXT NOT NULL,
  owner_scope_hmac TEXT NOT NULL,
  operation TEXT NOT NULL,
  actor_binding_hmac TEXT NOT NULL CHECK(length(actor_binding_hmac)=64),
  authority_revision INTEGER NOT NULL,
  session_hmac TEXT NOT NULL CHECK(length(session_hmac)=64),
  finding TEXT NOT NULL CHECK(finding IN ('audit_confirmed','unresolved')),
  created_at INTEGER NOT NULL,
  acknowledged_at INTEGER,
  FOREIGN KEY(case_ref,owner_scope_hmac,operation)
    REFERENCES phase49_review_case(case_ref,owner_scope_hmac,operation),
  CHECK(acknowledged_at IS NULL OR
    (acknowledged_at>=created_at AND acknowledged_at<=created_at+300))
);

CREATE TABLE phase49_ack_event (
  event_seq INTEGER PRIMARY KEY AUTOINCREMENT,
  inspection_ref TEXT NOT NULL UNIQUE REFERENCES phase49_inspection_receipt(inspection_ref),
  case_ref TEXT NOT NULL,
  event_kind TEXT NOT NULL DEFAULT 'manual_review_recorded'
    CHECK(event_kind='manual_review_recorded'),
  authority_revision INTEGER NOT NULL,
  recorded_at INTEGER NOT NULL
);
-- A failed audit event INSERT aborts the ENTIRE acknowledgement UPDATE.
-- Do NOT add any trigger that unlocks setup writes or marks the operation failed.
CREATE TRIGGER phase49_ack_is_atomic
AFTER UPDATE OF acknowledged_at ON phase49_inspection_receipt
WHEN OLD.acknowledged_at IS NULL AND NEW.acknowledged_at IS NOT NULL
BEGIN
  INSERT INTO phase49_ack_event(inspection_ref,case_ref,authority_revision,recorded_at)
  VALUES(NEW.inspection_ref,NEW.case_ref,NEW.authority_revision,NEW.acknowledged_at);
END;

-- CANDIDATE 1: one INSERT...SELECT (one atomic statement). Bind all ? from
-- verified server session, fresh role+epoch projection and Phase46 strict
-- lookup result. If changes()!=1, HALT; never permit a business write.
-- ? = inspection_ref, owner_scope, operation, actor_binding, revision,
--     session_hmac, finding, now, now
-- Role/actor/revision are checked in the SAME database snapshot as insertion.
-- A matching record remains historical if later revoked; acknowledgement
-- requires a fresh recheck. Separate DB authority changes are NOT protected.
-- INSERT INTO phase49_inspection_receipt
--   (inspection_ref,case_ref,owner_scope_hmac,operation,actor_binding_hmac,
--    authority_revision,session_hmac,finding,created_at)
-- SELECT ?,c.case_ref,c.owner_scope_hmac,c.operation,a.actor_binding_hmac,
--        a.revision,?,?,?
--   FROM phase49_review_case c JOIN phase49_authority a
--     ON a.owner_scope_hmac=c.owner_scope_hmac AND a.operation=c.operation
--  WHERE c.owner_scope_hmac=? AND c.operation=?
--    AND c.original_actor_binding_hmac=? AND c.original_authority_revision=?
--    AND a.actor_binding_hmac=? AND a.revision=? AND a.status='active'
--    AND ((c.state='manual_review') OR (c.state='pending' AND c.recovery_until<=?));

-- CANDIDATE 2: a SINGLE UPDATE with the above audit event trigger provides
-- atomic ack+audit. Require one updated row. Existing inspection is not a
-- grant to retry, delegate, reset a role, or unlock a pending operation.
-- Use matching scope, operation, case, session, binding and revision, fresh
-- same-DB active authority and a server-issued <=300 s time window.
