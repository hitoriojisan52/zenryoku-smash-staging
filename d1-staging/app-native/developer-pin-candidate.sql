-- Offline candidate only. Apply atomically to the exact existing developer schema,
-- then enable the dedicated flag only after read-back. No real data migration.
CREATE TABLE app_developer_pin_state (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES app_developer_accounts(member_id),
 pin_version INTEGER NOT NULL CHECK(pin_version>=1),
 revision INTEGER NOT NULL CHECK(revision>=0),
 failures INTEGER NOT NULL DEFAULT 0 CHECK(failures BETWEEN 0 AND 5),
 locked_until INTEGER NOT NULL DEFAULT 0 CHECK(locked_until>=0),
 pending_event TEXT REFERENCES app_developer_switches(request_event),
 recovery_hash TEXT CHECK(recovery_hash IS NULL OR length(recovery_hash)=64),
 duty_override INTEGER NOT NULL CHECK(duty_override IN (0,1)),
 CHECK((failures=5 AND locked_until>0 AND pending_event IS NULL) OR (failures<5 AND locked_until=0))
);
CREATE TABLE app_developer_pin_events (
 event_hash TEXT PRIMARY KEY NOT NULL CHECK(length(event_hash)=64),
 member_id TEXT NOT NULL REFERENCES app_developer_accounts(member_id),
 kind TEXT NOT NULL CHECK(kind IN ('start','incorrect','verified','recovery')),
 created_at INTEGER NOT NULL CHECK(created_at>=0)
);
CREATE TRIGGER tr_developer_pin_audit_update BEFORE UPDATE ON operation_audit
WHEN OLD.operation='developer.pin_change'
BEGIN SELECT RAISE(ABORT,'DEVELOPER_PIN_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_developer_pin_audit_delete BEFORE DELETE ON operation_audit
WHEN OLD.operation='developer.pin_change'
BEGIN SELECT RAISE(ABORT,'DEVELOPER_PIN_AUDIT_IMMUTABLE'); END;
-- Once configured, a legacy or stale confirmation must not enter processing
-- even if an old Worker is accidentally invoked. The verified event and
-- current pending pointer must belong to the same member and switch.
CREATE TRIGGER tr_developer_pin_switch_processing BEFORE UPDATE OF state ON app_developer_switches
WHEN NEW.state='processing' AND EXISTS(SELECT 1 FROM app_developer_pin_state WHERE member_id=OLD.member_id)
 AND NOT EXISTS(SELECT 1 FROM app_developer_pin_state p JOIN app_developer_pin_events e ON e.event_hash=NEW.confirmation_event AND e.member_id=p.member_id
 WHERE p.member_id=OLD.member_id AND p.pending_event=OLD.request_event AND p.locked_until=0 AND e.kind='verified')
BEGIN SELECT RAISE(ABORT,'DEVELOPER_PIN_SWITCH_PROTECTED'); END;
-- Replace only the update guard; the physical-delete and protected-identity
-- guards stay intact. Only a verified, in-flight, self-switch to lower role
-- may leave no active admin. The pending pointer is consumed in that batch.
-- Install the replacement first. If execution stops before DROP, both
-- protections remain, so there is no unprotected intermediate state.
CREATE TRIGGER tr_developer_pin_last_admin_update
BEFORE UPDATE OF active,is_admin ON members
WHEN OLD.active=1 AND OLD.is_admin=1
 AND (NEW.active<>1 OR NEW.is_admin<>1)
 AND NOT EXISTS(SELECT 1 FROM members WHERE member_id<>OLD.member_id AND active=1 AND is_admin=1)
 AND NOT (NEW.active=1 AND NEW.is_admin=0 AND NEW.member_id=OLD.member_id AND NEW.line_user_id IS OLD.line_user_id
  AND EXISTS(SELECT 1 FROM app_developer_pin_state p
   JOIN app_developer_accounts d ON d.member_id=p.member_id
   JOIN app_developer_switches x ON x.request_event=p.pending_event AND x.member_id=p.member_id
   JOIN app_developer_pin_events e ON e.event_hash=x.confirmation_event AND e.member_id=p.member_id
   WHERE p.member_id=OLD.member_id AND d.phrase_hash IS NOT NULL AND p.recovery_hash IS NOT NULL
    AND x.state='processing' AND x.expected_version=d.role_version
    AND x.from_role IN ('admin','developer') AND x.to_role IN ('member','duty') AND e.kind='verified'))
BEGIN SELECT RAISE(ABORT,'P39_LAST_ADMIN_PROTECTED'); END;

DROP TRIGGER tr_p39_last_admin_update;
