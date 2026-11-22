-- Phase51 / USER APPROVED DESIGN A ONLY / FICTIONAL / UNAPPLIED.
-- One NEW application D1 is the future sole source for members, authority, session,
-- and manual audit; no existing DB or migration is touched by this candidate.
-- In offline tests only, the preceding existing candidate 0002_business_skeleton.sql
-- provides members(member_id, line_user_id, active, is_admin, ...).
-- This is NOT a final approval of that legacy-derived 20-table skeleton.
-- NO old Sheets/Form data are sourced/copied. NO real LINE, admin, balance, dates.
PRAGMA foreign_keys=ON;

CREATE TABLE p51_authority_fence (
  member_id TEXT PRIMARY KEY NOT NULL,
  owner_scope_hmac TEXT NOT NULL UNIQUE CHECK(length(owner_scope_hmac)=64),
  actor_binding_hmac TEXT NOT NULL CHECK(length(actor_binding_hmac)=64),
  revision INTEGER NOT NULL CHECK(revision>=1),
  status TEXT NOT NULL CHECK(status IN ('active','revoked'))
);
-- No FK to members: withdrawal may physically delete the member but must retain
-- a permanently revoked authority tombstone and historical pseudonymous audits.
CREATE TABLE p51_bff_session (
  session_hash TEXT PRIMARY KEY CHECK(length(session_hash)=64),
  cookie_hash TEXT NOT NULL UNIQUE CHECK(length(cookie_hash)=64),
  member_id TEXT NOT NULL,
  owner_scope_hmac TEXT NOT NULL CHECK(length(owner_scope_hmac)=64),
  browser_hash TEXT NOT NULL CHECK(length(browser_hash)=64),
  csrf_hash TEXT NOT NULL CHECK(length(csrf_hash)=64),
  authority_revision INTEGER NOT NULL CHECK(authority_revision>=1),
  expires_at INTEGER NOT NULL CHECK(expires_at>0),
  revoked_at INTEGER
);
CREATE INDEX p51_member_sessions ON p51_bff_session(member_id,revoked_at);

CREATE TABLE p51_manual_case (
  case_ref TEXT PRIMARY KEY NOT NULL
    CHECK(length(case_ref) BETWEEN 17 AND 85 AND substr(case_ref,1,5)='CASE_'),
  owner_scope_hmac TEXT NOT NULL CHECK(length(owner_scope_hmac)=64),
  operation TEXT NOT NULL CHECK(operation='setup.opening'),
  original_binding_hmac TEXT NOT NULL CHECK(length(original_binding_hmac)=64),
  original_revision INTEGER NOT NULL CHECK(original_revision>=1),
  state TEXT NOT NULL CHECK(state IN ('pending','manual_review','committed')),
  recovery_until INTEGER NOT NULL,
  UNIQUE(case_ref,owner_scope_hmac,operation)
);

CREATE TABLE p51_inspection (
  inspection_ref TEXT PRIMARY KEY NOT NULL
    CHECK(length(inspection_ref) BETWEEN 20 AND 88 AND substr(inspection_ref,1,8)='INSPECT_'),
  case_ref TEXT NOT NULL REFERENCES p51_manual_case(case_ref),
  session_hash TEXT NOT NULL CHECK(length(session_hash)=64),
  actor_binding_hmac TEXT NOT NULL CHECK(length(actor_binding_hmac)=64),
  authority_revision INTEGER NOT NULL CHECK(authority_revision>=1),
  finding TEXT NOT NULL CHECK(finding IN ('audit_confirmed','unresolved')),
  created_at INTEGER NOT NULL,
  acknowledged_at INTEGER,
  CHECK(acknowledged_at IS NULL OR
    (acknowledged_at>=created_at AND acknowledged_at<=created_at+300))
);
CREATE TABLE p51_inspection_event (
  event_seq INTEGER PRIMARY KEY AUTOINCREMENT,
  inspection_ref TEXT NOT NULL UNIQUE REFERENCES p51_inspection(inspection_ref),
  event_kind TEXT NOT NULL DEFAULT 'manual_review_recorded'
    CHECK(event_kind='manual_review_recorded'),
  created_at INTEGER NOT NULL
);
CREATE TRIGGER p51_ack_event_atomic
AFTER UPDATE OF acknowledged_at ON p51_inspection
WHEN OLD.acknowledged_at IS NULL AND NEW.acknowledged_at IS NOT NULL
BEGIN
  INSERT INTO p51_inspection_event(inspection_ref,created_at)
  VALUES(NEW.inspection_ref,NEW.acknowledged_at);
END;

CREATE TABLE p51_authority_event (
  event_seq INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision>=1),
  kind TEXT NOT NULL CHECK(kind IN ('role_changed','withdrawal')),
  occurred_at INTEGER NOT NULL,
  UNIQUE(member_id,revision)
);
-- This guard is a CANDIDATE for the new app D1, not applied to GAS or real D1.
-- It prevents the last active administrator from being demoted, inactivated,
-- or physically withdrawn. Simultaneous writers serialize on one SQLite DB.
CREATE TRIGGER p51_guard_last_admin_update
BEFORE UPDATE OF active,is_admin ON members
WHEN OLD.active=1 AND OLD.is_admin=1
 AND NOT (NEW.active=1 AND NEW.is_admin=1)
 AND NOT EXISTS(
   SELECT 1 FROM members m
   WHERE m.member_id<>OLD.member_id AND m.active=1 AND m.is_admin=1
 )
BEGIN SELECT RAISE(ABORT,'p51_last_admin_protected'); END;
CREATE TRIGGER p51_guard_last_admin_delete
BEFORE DELETE ON members
WHEN OLD.active=1 AND OLD.is_admin=1 AND NOT EXISTS(
  SELECT 1 FROM members m
  WHERE m.member_id<>OLD.member_id AND m.active=1 AND m.is_admin=1
)
BEGIN SELECT RAISE(ABORT,'p51_last_admin_protected'); END;

-- SQLite INSERT OR REPLACE may delete a conflicted row without firing DELETE
-- triggers when recursive_triggers is OFF. Block such replacement explicitly at
-- BEFORE INSERT, regardless of the conflict resolution algorithm.
CREATE TRIGGER p51_guard_member_insert_replace
BEFORE INSERT ON members
WHEN EXISTS(SELECT 1 FROM members
            WHERE member_id=NEW.member_id OR line_user_id=NEW.line_user_id)
BEGIN SELECT RAISE(ABORT,'p51_member_replace_forbidden'); END;
CREATE TRIGGER p51_guard_fence_insert_replace
BEFORE INSERT ON p51_authority_fence
WHEN EXISTS(SELECT 1 FROM p51_authority_fence
            WHERE member_id=NEW.member_id OR owner_scope_hmac=NEW.owner_scope_hmac)
BEGIN SELECT RAISE(ABORT,'p51_fence_replace_forbidden'); END;
CREATE TRIGGER p51_guard_session_insert_replace
BEFORE INSERT ON p51_bff_session
WHEN EXISTS(SELECT 1 FROM p51_bff_session
            WHERE session_hash=NEW.session_hash)
BEGIN SELECT RAISE(ABORT,'p51_session_replace_forbidden'); END;

-- Audit rows remain immutable after append. This preserves historical evidence
-- of acknowledgements and physical withdrawals even if members are deleted.
CREATE TRIGGER p51_no_inspection_event_update
BEFORE UPDATE ON p51_inspection_event
BEGIN SELECT RAISE(ABORT,'p51_audit_immutable'); END;
CREATE TRIGGER p51_no_inspection_event_delete
BEFORE DELETE ON p51_inspection_event
BEGIN SELECT RAISE(ABORT,'p51_audit_immutable'); END;
CREATE TRIGGER p51_no_authority_event_update
BEFORE UPDATE ON p51_authority_event
BEGIN SELECT RAISE(ABORT,'p51_authz_audit_immutable'); END;
CREATE TRIGGER p51_no_authority_event_delete
BEFORE DELETE ON p51_authority_event
BEGIN SELECT RAISE(ABORT,'p51_authz_audit_immutable'); END;
CREATE TRIGGER p51_no_inspection_delete
BEFORE DELETE ON p51_inspection
BEGIN SELECT RAISE(ABORT,'p51_inspection_immutable'); END;
CREATE TRIGGER p51_no_inspection_rewrite
BEFORE UPDATE OF case_ref,session_hash,actor_binding_hmac,authority_revision,
                 finding,created_at ON p51_inspection
BEGIN SELECT RAISE(ABORT,'p51_inspection_immutable'); END;

-- Identity rebind is deliberately not authorized by design approval A.
-- It requires a separate reviewed workflow; mutating LINE subject or immutable
-- member IDs must not leave another subject able to reuse the same session.
CREATE TRIGGER p51_no_member_identity_rebind
BEFORE UPDATE OF member_id,line_user_id ON members
WHEN NEW.member_id<>OLD.member_id OR NEW.line_user_id<>OLD.line_user_id
BEGIN SELECT RAISE(ABORT,'p51_identity_rebind_not_approved'); END;
CREATE TRIGGER p51_no_fence_delete
BEFORE DELETE ON p51_authority_fence
BEGIN SELECT RAISE(ABORT,'p51_historical_fence_must_remain'); END;

-- Role changes/withdrawal are forbidden if a fence is missing. Never delete a
-- member while leaving an active session or audit permission behind.
CREATE TRIGGER p51_require_fence_update
BEFORE UPDATE OF active,is_admin ON members
WHEN (OLD.active<>NEW.active OR OLD.is_admin<>NEW.is_admin) AND
 NOT EXISTS(SELECT 1 FROM p51_authority_fence WHERE member_id=OLD.member_id)
BEGIN SELECT RAISE(ABORT,'p51_missing_authority_fence'); END;
CREATE TRIGGER p51_require_fence_delete
BEFORE DELETE ON members
WHEN NOT EXISTS(SELECT 1 FROM p51_authority_fence WHERE member_id=OLD.member_id)
BEGIN SELECT RAISE(ABORT,'p51_missing_authority_fence'); END;

-- Fence revision is monotonic; never rebind owner/member silently.
CREATE TRIGGER p51_guard_fence_revision
BEFORE UPDATE ON p51_authority_fence
WHEN NEW.revision<=OLD.revision OR NEW.member_id<>OLD.member_id OR
 NEW.owner_scope_hmac<>OLD.owner_scope_hmac
BEGIN SELECT RAISE(ABORT,'p51_fence_rebind_or_rollback'); END;

-- Any substantive role or active change atomically advances the authority
-- revision, revokes sessions and writes a non-PII audit. Any failure rolls back
-- the ORIGINAL members mutation too (SQLite trigger transaction semantics).
CREATE TRIGGER p51_member_role_atomic
AFTER UPDATE OF active,is_admin ON members
WHEN OLD.active<>NEW.active OR OLD.is_admin<>NEW.is_admin
BEGIN
  UPDATE p51_authority_fence
  SET revision=revision+1,
      status=CASE WHEN NEW.active=1 AND NEW.is_admin=1
             THEN 'active' ELSE 'revoked' END
  WHERE member_id=OLD.member_id;
  UPDATE p51_bff_session SET revoked_at=unixepoch()
  WHERE member_id=OLD.member_id AND revoked_at IS NULL;
  INSERT INTO p51_authority_event(member_id,revision,kind,occurred_at)
  SELECT f.member_id,f.revision,'role_changed',unixepoch()
  FROM p51_authority_fence f WHERE f.member_id=OLD.member_id;
END;
CREATE TRIGGER p51_member_withdraw_atomic
AFTER DELETE ON members
BEGIN
  UPDATE p51_authority_fence SET revision=revision+1,status='revoked'
  WHERE member_id=OLD.member_id;
  UPDATE p51_bff_session SET revoked_at=unixepoch()
  WHERE member_id=OLD.member_id AND revoked_at IS NULL;
  INSERT INTO p51_authority_event(member_id,revision,kind,occurred_at)
  SELECT f.member_id,f.revision,'withdrawal',unixepoch()
  FROM p51_authority_fence f WHERE f.member_id=OLD.member_id;
END;

-- Revoked sessions cannot be reactivated or re-bound to another member;
-- new login requires its own verified one-time OIDC auth and session INSERT.
CREATE TRIGGER p51_no_session_resurrection
BEFORE UPDATE ON p51_bff_session
WHEN (OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NULL)
  OR NEW.session_hash<>OLD.session_hash
  OR NEW.cookie_hash<>OLD.cookie_hash
  OR NEW.member_id<>OLD.member_id
  OR NEW.owner_scope_hmac<>OLD.owner_scope_hmac
  OR NEW.authority_revision<>OLD.authority_revision
BEGIN SELECT RAISE(ABORT,'p51_session_rebind_forbidden'); END;

-- Bootstrap setup.admin is OUT OF SCOPE: no self-elevation, first administrator
-- or approved LINE identity is established by this fixture.
-- Acknowledgement only records a metadata audit event; never unlocks setup
-- writes, changes a business balance or marks the original POST as failed.
