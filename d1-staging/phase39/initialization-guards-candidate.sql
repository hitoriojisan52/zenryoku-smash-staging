-- Phase39 candidate trigger guards, DISPOSABLE OFFLINE DATABASES ONLY.
-- Requires 0001 + 0002 + phase38 candidate; not in migrations.
-- Workers must call db.batch([admin,setup,audit]) or
-- db.batch([opening,CAS setup,audit]) as ONE D1 binding transaction.
-- No INSERT seed data, no Sheet/Form imports, no legacy provenance.
CREATE TRIGGER tr_p39_first_admin_guard
BEFORE INSERT ON app_setup_state
WHEN NEW.state <> 'admin_ready'
  OR NEW.generation <> 1 OR NEW.opening_row_id IS NOT NULL
  OR (SELECT COUNT(*) FROM members) <> 1
  OR NOT EXISTS(SELECT 1 FROM members
    WHERE member_id=NEW.bootstrap_admin_member_id AND active=1 AND is_admin=1)
  OR (SELECT COUNT(*) FROM practices) <> 0
  OR (SELECT COUNT(*) FROM ledger_rows) <> 0
  OR (SELECT COUNT(*) FROM registration_requests) <> 0
  OR (SELECT COUNT(*) FROM operation_audit) <> 0
  OR EXISTS(SELECT 1 FROM duty_teams)
  OR EXISTS(SELECT 1 FROM team_memberships)
  OR EXISTS(SELECT 1 FROM attendances)
  OR EXISTS(SELECT 1 FROM payments)
  OR EXISTS(SELECT 1 FROM match_sessions)
  OR EXISTS(SELECT 1 FROM match_revision_chunks)
  OR EXISTS(SELECT 1 FROM match_operation_audit)
  OR EXISTS(SELECT 1 FROM guest_links)
  OR EXISTS(SELECT 1 FROM withdrawal_history)
  OR EXISTS(SELECT 1 FROM cash_audits)
  OR EXISTS(SELECT 1 FROM practice_delete_archive_chunks)
  OR EXISTS(SELECT 1 FROM participant_action_archive)
  OR EXISTS(SELECT 1 FROM match_delete_archive_chunks)
  OR EXISTS(SELECT 1 FROM visitor_requests)
  OR EXISTS(SELECT 1 FROM visitor_decision_archive)
BEGIN SELECT RAISE(ABORT,'P39_UNSAFE_INITIAL_ADMIN'); END;

-- Only one-way admin_ready -> ready, with an exact generation increment.
-- If the UPDATE matched zero rows, the following audit INSERT is rejected
-- by tr_p39_opening_audit, rolling back the entire D1 batch.
CREATE TRIGGER tr_p39_ready_guard
BEFORE UPDATE ON app_setup_state
WHEN OLD.state <> 'admin_ready' OR NEW.state <> 'ready'
  OR NEW.generation <> OLD.generation + 1
  OR NEW.bootstrap_admin_member_id <> OLD.bootstrap_admin_member_id
  OR NEW.operation_id = OLD.operation_id
  OR NOT EXISTS(SELECT 1 FROM members WHERE active=1 AND is_admin=1)
BEGIN SELECT RAISE(ABORT,'P39_INVALID_SETUP_TRANSITION'); END;
CREATE TRIGGER tr_p39_setup_no_delete
BEFORE DELETE ON app_setup_state
BEGIN SELECT RAISE(ABORT,'P39_SETUP_IMMUTABLE'); END;

-- Prevent any unverified later API from accidentally resetting the opening.
CREATE TRIGGER tr_p39_opening_insert_guard
BEFORE INSERT ON ledger_rows
WHEN NEW.kind='opening' AND (
  (SELECT COUNT(*) FROM ledger_rows) <> 0
  OR NOT EXISTS(SELECT 1 FROM app_setup_state
    WHERE singleton_key='app' AND state='admin_ready')
)
BEGIN SELECT RAISE(ABORT,'P39_UNSAFE_OPENING'); END;

-- This last statement of each batch is deliberately a commit assertion.
-- A failed CAS cannot be silently recorded as a successful operation.
CREATE TRIGGER tr_p39_admin_audit_guard
BEFORE INSERT ON operation_audit
WHEN NEW.operation='setup.admin' AND NOT EXISTS(
  SELECT 1 FROM app_setup_state s JOIN members m
    ON m.member_id=s.bootstrap_admin_member_id
  WHERE s.singleton_key='app' AND s.state='admin_ready'
    AND s.operation_id=NEW.operation_id AND NEW.actor_member_id=m.member_id
    AND m.active=1 AND m.is_admin=1 AND NEW.target_id='app'
)
BEGIN SELECT RAISE(ABORT,'P39_ADMIN_AUDIT_MISMATCH'); END;
CREATE TRIGGER tr_p39_opening_audit_guard
BEFORE INSERT ON operation_audit
WHEN NEW.operation='setup.opening' AND NOT EXISTS(
  SELECT 1 FROM app_setup_state s JOIN ledger_rows l
    ON l.row_id=s.opening_row_id JOIN members m
    ON m.member_id=NEW.actor_member_id
  WHERE s.singleton_key='app' AND s.state='ready'
    AND s.operation_id=NEW.operation_id AND NEW.target_id=l.row_id
    AND l.kind='opening' AND l.status='confirmed'
    AND m.active=1 AND m.is_admin=1
)
BEGIN SELECT RAISE(ABORT,'P39_OPENING_AUDIT_MISMATCH'); END;

-- Direct DB-level final-admin protection, including physical withdrawal.
-- Extra administrators can still be demoted/deleted under future authorized
-- application flows; a last active admin can never be made inactive.
CREATE TRIGGER tr_p39_last_admin_update
BEFORE UPDATE OF active,is_admin ON members
WHEN OLD.active=1 AND OLD.is_admin=1
  AND (NEW.active<>1 OR NEW.is_admin<>1)
  AND NOT EXISTS(SELECT 1 FROM members
    WHERE member_id<>OLD.member_id AND active=1 AND is_admin=1)
BEGIN SELECT RAISE(ABORT,'P39_LAST_ADMIN_PROTECTED'); END;
CREATE TRIGGER tr_p39_last_admin_delete
BEFORE DELETE ON members
WHEN OLD.active=1 AND OLD.is_admin=1
  AND NOT EXISTS(SELECT 1 FROM members
    WHERE member_id<>OLD.member_id AND active=1 AND is_admin=1)
BEGIN SELECT RAISE(ABORT,'P39_LAST_ADMIN_PROTECTED'); END;

-- Once ready, initial opening is an immutable accounting anchor. Future
-- correction must be a separately reviewed authorized ledger operation.
CREATE TRIGGER tr_p39_opening_no_update
BEFORE UPDATE ON ledger_rows
WHEN OLD.kind='opening' AND EXISTS(SELECT 1 FROM app_setup_state WHERE state='ready')
BEGIN SELECT RAISE(ABORT,'P39_OPENING_IMMUTABLE'); END;
CREATE TRIGGER tr_p39_opening_no_delete
BEFORE DELETE ON ledger_rows
WHEN OLD.kind='opening' AND EXISTS(SELECT 1 FROM app_setup_state WHERE state='ready')
BEGIN SELECT RAISE(ABORT,'P39_OPENING_IMMUTABLE'); END;

-- Initialization operations remain durable audit evidence after the bootstrap.
CREATE TRIGGER tr_p39_setup_audit_no_update
BEFORE UPDATE ON operation_audit
WHEN OLD.operation IN ('setup.admin','setup.opening')
BEGIN SELECT RAISE(ABORT,'P39_SETUP_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_p39_setup_audit_no_delete
BEFORE DELETE ON operation_audit
WHEN OLD.operation IN ('setup.admin','setup.opening')
BEGIN SELECT RAISE(ABORT,'P39_SETUP_AUDIT_IMMUTABLE'); END;
