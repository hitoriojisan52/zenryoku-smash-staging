-- Offline candidate; no live application or migration route.
CREATE TABLE app_shared_role_config (
 singleton_key TEXT PRIMARY KEY NOT NULL CHECK(singleton_key='shared-role'),
 pin_version INTEGER NOT NULL CHECK(typeof(pin_version)='integer' AND pin_version>=1),
 pin_record TEXT NOT NULL CHECK(json_valid(pin_record) AND json_extract(pin_record,'$.kind')='pin' AND json_extract(pin_record,'$.version')=pin_version),
 master_record TEXT NOT NULL CHECK(json_valid(master_record) AND json_extract(master_record,'$.kind')='master' AND json_extract(master_record,'$.version')=1),
 pin_iv TEXT NOT NULL CHECK(length(pin_iv)=16),
 pin_ciphertext TEXT NOT NULL CHECK(length(pin_ciphertext)=32),
 created_at INTEGER NOT NULL CHECK(created_at>0)
);
CREATE TRIGGER tr_shared_role_config_immutable BEFORE UPDATE ON app_shared_role_config
WHEN NEW.singleton_key<>OLD.singleton_key OR NEW.created_at<>OLD.created_at OR NEW.master_record<>OLD.master_record OR NEW.pin_version<>OLD.pin_version+1
BEGIN SELECT RAISE(ABORT,'SHARED_ROLE_CONFIG_IMMUTABLE'); END;
CREATE TRIGGER tr_shared_role_config_no_delete BEFORE DELETE ON app_shared_role_config
BEGIN SELECT RAISE(ABORT,'SHARED_ROLE_CONFIG_IMMUTABLE'); END;
CREATE TRIGGER tr_shared_role_audit_update BEFORE UPDATE ON operation_audit
WHEN OLD.operation IN ('developer.shared_setup','developer.shared_role','developer.shared_pin_change','developer.shared_denied','developer.shared_pin_prepare','developer.shared_pin_claim','developer.shared_pin_cancel')
BEGIN SELECT RAISE(ABORT,'SHARED_ROLE_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_shared_role_audit_delete BEFORE DELETE ON operation_audit
WHEN OLD.operation IN ('developer.shared_setup','developer.shared_role','developer.shared_pin_change','developer.shared_denied','developer.shared_pin_prepare','developer.shared_pin_claim','developer.shared_pin_cancel')
BEGIN SELECT RAISE(ABORT,'SHARED_ROLE_AUDIT_IMMUTABLE'); END;

-- Lookup by verified actor; the rowid tie-break is supplied by SQLite's index.
CREATE INDEX app_shared_role_pin_prepare_idx ON operation_audit(actor_member_id,operation);
