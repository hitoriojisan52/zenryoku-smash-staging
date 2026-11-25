-- Candidate upgrade of the already deployed PIN schema. No secrets in DDL.
CREATE TABLE app_developer_master_credentials (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES app_developer_pin_state(member_id),
 master_hash TEXT NOT NULL CHECK(length(master_hash)=64 AND master_hash NOT GLOB '*[^0-9a-f]*'),
 pin_version INTEGER NOT NULL CHECK(pin_version>=1),
 pin_iv TEXT NOT NULL CHECK(length(pin_iv)=16),
 pin_ciphertext TEXT NOT NULL CHECK(length(pin_ciphertext)=32)
);
CREATE TRIGGER tr_developer_master_identity_immutable BEFORE UPDATE ON app_developer_master_credentials
WHEN NEW.member_id IS NOT OLD.member_id OR NEW.master_hash IS NOT OLD.master_hash OR NEW.pin_version<>OLD.pin_version+1
BEGIN SELECT RAISE(ABORT,'DEVELOPER_MASTER_IMMUTABLE'); END;
CREATE TRIGGER tr_developer_master_no_delete BEFORE DELETE ON app_developer_master_credentials
BEGIN SELECT RAISE(ABORT,'DEVELOPER_MASTER_IMMUTABLE'); END;
-- Install replacement before removing previous protection. Pre-master PIN
-- credentials cannot authorize the zero-admin exception.
CREATE TRIGGER tr_developer_master_last_admin_update
BEFORE UPDATE OF active,is_admin ON members
WHEN OLD.active=1 AND OLD.is_admin=1
 AND (NEW.active<>1 OR NEW.is_admin<>1)
 AND NOT EXISTS(SELECT 1 FROM members WHERE member_id<>OLD.member_id AND active=1 AND is_admin=1)
 AND NOT (NEW.active=1 AND NEW.is_admin=0 AND NEW.member_id=OLD.member_id AND NEW.line_user_id IS OLD.line_user_id
  AND EXISTS(SELECT 1 FROM app_developer_pin_state p
   JOIN app_developer_master_credentials k ON k.member_id=p.member_id AND k.pin_version=p.pin_version
   JOIN app_developer_accounts d ON d.member_id=p.member_id
   JOIN app_developer_switches x ON x.request_event=p.pending_event AND x.member_id=p.member_id
   JOIN app_developer_pin_events e ON e.event_hash=x.confirmation_event AND e.member_id=p.member_id
   WHERE p.member_id=OLD.member_id AND d.phrase_hash IS NOT NULL AND p.recovery_hash IS NULL
    AND x.state='processing' AND x.expected_version=d.role_version
    AND x.from_role IN ('admin','developer') AND x.to_role IN ('member','duty') AND e.kind='verified'))
BEGIN SELECT RAISE(ABORT,'P39_LAST_ADMIN_PROTECTED'); END;
DROP TRIGGER tr_developer_pin_last_admin_update;
-- An obsolete Worker must not restore or use recovery codes after migration.
CREATE TRIGGER tr_developer_master_no_recovery BEFORE UPDATE OF recovery_hash ON app_developer_pin_state
WHEN NEW.recovery_hash IS NOT NULL AND EXISTS(SELECT 1 FROM app_developer_master_credentials k WHERE k.member_id=OLD.member_id)
BEGIN SELECT RAISE(ABORT,'DEVELOPER_RECOVERY_RETIRED'); END;
CREATE TRIGGER tr_developer_master_no_recovery_event BEFORE INSERT ON app_developer_pin_events
WHEN NEW.kind='recovery'
BEGIN SELECT RAISE(ABORT,'DEVELOPER_RECOVERY_RETIRED'); END;
