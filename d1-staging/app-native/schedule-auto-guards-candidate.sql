-- AUTO practice acceptance overlay for a NEW, EMPTY, ISOLATED D1 only.
-- Apply only AFTER 0002, phase38, phase39 and schedule-confirm guards.
-- Requires an approved dedicated scheduled() Worker and D1 native binding.
-- Not a migration against either existing D1. Never apply automatically.
--
-- A cron is a system actor (actor_member_id IS NULL) with a distinct operation
-- type, not a forged admin/LINE identity. Same P-ledger/enable/version/op/audit
-- atomic guarantee as manual schedule.confirm.
CREATE TRIGGER tr_app_native_auto_audit_guard
BEFORE INSERT ON operation_audit
WHEN NEW.operation='schedule.auto' AND (
  NEW.actor_member_id IS NOT NULL
  OR substr(NEW.operation_id,1,5)<>'AUTO-'
  OR length(NEW.operation_id)<>69
  OR json_valid(NEW.result_json)<>1
  OR NOT EXISTS (
    SELECT 1 FROM practices p
    JOIN ledger_rows l ON l.row_id='P-'||p.practice_id
      AND l.practice_id=p.practice_id AND l.ledger_date=p.practice_date
      AND l.kind='practice' AND l.status='open'
      AND l.income_yen=0 AND l.expense_yen=0
      AND l.created_by_member_id IS NULL
      AND l.publish_operation_id=NEW.operation_id
    JOIN app_setup_state s ON s.singleton_key='app' AND s.state='ready'
      AND s.generation>=2
    WHERE p.practice_id=NEW.target_id AND p.enabled=1
      AND p.confirm_operation_id=NEW.operation_id
      AND json_extract(NEW.result_json,'$.expectedVersion')=p.version-1
      AND json_extract(NEW.result_json,'$.response.version')=p.version
      AND json_extract(NEW.result_json,'$.response.practiceId')=p.practice_id
      AND json_extract(NEW.result_json,'$.response.action')='auto_confirm'
      AND json_extract(NEW.result_json,'$.response.ledgerCreated')=1
      AND length(json_extract(NEW.result_json,'$.requestHash'))=64
      AND p.practice_date>=json_extract(NEW.result_json,'$.windowStart')
      AND p.practice_date<=json_extract(NEW.result_json,'$.windowEnd')
  )
)
BEGIN SELECT RAISE(ABORT,'SCHEDULE_AUTO_AUDIT_ASSERTION'); END;

CREATE TRIGGER tr_app_native_auto_audit_no_update
BEFORE UPDATE ON operation_audit
WHEN OLD.operation='schedule.auto'
BEGIN SELECT RAISE(ABORT,'SCHEDULE_AUTO_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_app_native_auto_audit_no_delete
BEFORE DELETE ON operation_audit
WHEN OLD.operation='schedule.auto'
BEGIN SELECT RAISE(ABORT,'SCHEDULE_AUTO_AUDIT_IMMUTABLE'); END;
