-- App-native schedule CONFIRM atomic contract. FRESH/ISOLATED DATABASE ONLY.
-- Requires 0002 skeleton + phase38 fresh-start + phase39 setup guards.
-- NOT a production migration; do not apply to the existing two D1s.
-- One-time candidate DDL (ALTER TABLE must not be rerun).
ALTER TABLE practices ADD COLUMN confirm_operation_id TEXT;
ALTER TABLE ledger_rows ADD COLUMN publish_operation_id TEXT;
CREATE UNIQUE INDEX ux_app_native_confirm_op ON practices(confirm_operation_id)
  WHERE confirm_operation_id IS NOT NULL;
CREATE UNIQUE INDEX ux_app_native_publish_op ON ledger_rows(publish_operation_id)
  WHERE publish_operation_id IS NOT NULL;

-- A new schedule must never arrive already accepting participation.
CREATE TRIGGER tr_app_native_schedule_add_disabled
BEFORE INSERT ON practices
WHEN NEW.enabled <> 0 OR NEW.confirm_operation_id IS NOT NULL
BEGIN SELECT RAISE(ABORT,'SCHEDULE_CREATE_MUST_BE_PENDING'); END;

-- No direct enabling of a practice without a matching P- ledger and shared
-- operation ID.  All three mutation statements must be one D1.batch().
CREATE TRIGGER tr_app_native_schedule_confirm_guard
BEFORE UPDATE OF enabled,version,confirm_operation_id ON practices
WHEN OLD.enabled=0 AND NEW.enabled=1 AND (
  NEW.version<>OLD.version+1
  OR NEW.confirm_operation_id IS NULL
  OR NOT EXISTS (
    SELECT 1 FROM ledger_rows l
    WHERE l.row_id='P-'||OLD.practice_id AND l.practice_id=OLD.practice_id
      AND l.ledger_date=OLD.practice_date AND l.kind='practice'
      AND l.status='open' AND l.income_yen=0 AND l.expense_yen=0
      AND l.publish_operation_id=NEW.confirm_operation_id
  )
)
BEGIN SELECT RAISE(ABORT,'SCHEDULE_CONFIRM_LEDGER_REQUIRED'); END;

-- Last D1.batch() statement is an audit insertion.  If the preceding
-- version CAS changed zero rows, the audit MUST abort the whole batch.
CREATE TRIGGER tr_app_native_schedule_confirm_audit_guard
BEFORE INSERT ON operation_audit
WHEN NEW.operation='schedule.confirm' AND (
  json_valid(NEW.result_json)<>1
  OR NOT EXISTS(
    SELECT 1 FROM practices p
    JOIN ledger_rows l ON l.row_id='P-'||p.practice_id
      AND l.practice_id=p.practice_id AND l.ledger_date=p.practice_date
      AND l.kind='practice' AND l.status='open'
      AND l.publish_operation_id=NEW.operation_id
    JOIN members m ON m.member_id=NEW.actor_member_id
      AND m.active=1 AND m.is_admin=1
    JOIN app_setup_state s ON s.singleton_key='app' AND s.state='ready'
    WHERE p.practice_id=NEW.target_id AND p.enabled=1
      AND p.confirm_operation_id=NEW.operation_id
      AND json_extract(NEW.result_json,'$.expectedVersion')=p.version-1
      AND json_extract(NEW.result_json,'$.response.version')=p.version
      AND json_extract(NEW.result_json,'$.response.practiceId')=p.practice_id
      AND json_extract(NEW.result_json,'$.response.action')='confirm'
  )
)
BEGIN SELECT RAISE(ABORT,'SCHEDULE_CONFIRM_AUDIT_ASSERTION'); END;

-- Keep confirmed schedule audit evidence immutable; separate admin archive/
-- deletion workflow retains its own approved retention policy.
CREATE TRIGGER tr_app_native_confirm_audit_no_update
BEFORE UPDATE ON operation_audit
WHEN OLD.operation='schedule.confirm'
BEGIN SELECT RAISE(ABORT,'SCHEDULE_CONFIRM_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_app_native_confirm_audit_no_delete
BEFORE DELETE ON operation_audit
WHEN OLD.operation='schedule.confirm'
BEGIN SELECT RAISE(ABORT,'SCHEDULE_CONFIRM_AUDIT_IMMUTABLE'); END;
