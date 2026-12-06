-- Offline migration preparation only. Never apply this to a live DB yet.
-- Preserve the original legacy tables in place; do not copy credential values
-- or delete history. Neither the marker nor the projected state grants access.
-- The currently deployed old Worker MUST be retired/proven closed before a
-- future live transition: database write fences do not revoke stale reads.
CREATE TABLE app_shared_role_legacy_retirement (
 singleton_key TEXT PRIMARY KEY NOT NULL CHECK(singleton_key='legacy-retirement'),
 prepared_at INTEGER NOT NULL CHECK(typeof(prepared_at)='integer' AND prepared_at>0),
 account_count INTEGER NOT NULL CHECK(typeof(account_count)='integer' AND account_count>0)
);
CREATE TRIGGER tr_shared_legacy_marker_guard BEFORE INSERT ON app_shared_role_legacy_retirement
WHEN NEW.account_count<>(SELECT COUNT(*) FROM app_developer_accounts)
 OR NEW.prepared_at<>unixepoch()
 OR NOT EXISTS(SELECT 1 FROM app_setup_state z JOIN members m ON m.member_id=z.bootstrap_admin_member_id
   WHERE z.singleton_key='app' AND z.state='ready' AND z.generation>=2 AND m.active=1 AND m.is_admin=1)
 OR EXISTS(SELECT 1 FROM app_shared_role_config)
 OR EXISTS(SELECT 1 FROM app_shared_role_state)
 OR EXISTS(SELECT 1 FROM app_shared_role_demotion_witness)
 OR EXISTS(SELECT 1 FROM app_developer_switches WHERE state='processing' OR (state='pending' AND expires_at>NEW.prepared_at))
 -- Do not reset an outstanding attempt budget. Transfer/recovery is a
 -- separate gate, including partial failures without a current lock.
 OR EXISTS(SELECT 1 FROM app_developer_pin_state WHERE locked_until>NEW.prepared_at OR (failures>0 AND locked_until=0))
 OR EXISTS(SELECT 1 FROM app_developer_accounts d LEFT JOIN members m ON m.member_id=d.member_id
   WHERE m.member_id IS NULL OR m.active<>1 OR (d.elevated=1 AND (m.is_admin<>1 OR d.phrase_hash IS NULL))
   OR (d.phrase_hash IS NOT NULL AND (length(d.phrase_hash)<>64 OR d.phrase_hash GLOB '*[^0-9a-f]*'))
   OR typeof(d.role_version)<>'integer' OR d.role_version<0 OR d.role_version>=9007199254740990
   OR EXISTS(SELECT 1 FROM withdrawal_history h WHERE h.member_id=d.member_id))
 OR EXISTS(SELECT 1 FROM app_developer_pin_state p LEFT JOIN app_developer_accounts d USING(member_id)
   WHERE d.member_id IS NULL OR d.phrase_hash IS NULL
   OR (p.pending_event IS NOT NULL AND NOT EXISTS(SELECT 1 FROM app_developer_switches x
      WHERE x.request_event=p.pending_event AND x.member_id=p.member_id AND x.state='pending' AND x.expires_at<=NEW.prepared_at)))
 OR EXISTS(SELECT 1 FROM app_developer_master_credentials k LEFT JOIN app_developer_pin_state p USING(member_id)
   WHERE p.member_id IS NULL OR k.pin_version<>p.pin_version OR p.recovery_hash IS NOT NULL)
 OR EXISTS(SELECT 1 FROM app_smash_formal_developer_admin f LEFT JOIN app_developer_accounts d USING(member_id) WHERE d.member_id IS NULL)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_PREPARATION_BLOCKED'); END;
-- Project the current effective role and independent formal designation, not
-- a new grant. Old account reservation is preserved without cloning secrets.
-- Increment the version so an old request cannot be reused in a future mode.
CREATE TRIGGER tr_shared_legacy_project AFTER INSERT ON app_shared_role_legacy_retirement
BEGIN
 INSERT INTO app_shared_role_state(member_id,role_version,elevated,duty_override,formal_admin)
 SELECT d.member_id,d.role_version+1,d.elevated,CASE WHEN d.elevated=1 THEN NULL ELSE p.duty_override END,
 CASE WHEN f.member_id IS NOT NULL THEN 1 ELSE 0 END
 FROM app_developer_accounts d LEFT JOIN app_developer_pin_state p USING(member_id)
 LEFT JOIN app_smash_formal_developer_admin f USING(member_id);
 SELECT CASE WHEN changes()<>NEW.account_count THEN RAISE(ABORT,'SHARED_LEGACY_PROJECTION_INCOMPLETE') END;
END;
CREATE TRIGGER tr_shared_legacy_marker_update BEFORE UPDATE ON app_shared_role_legacy_retirement
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIREMENT_IMMUTABLE'); END;
CREATE TRIGGER tr_shared_legacy_marker_delete BEFORE DELETE ON app_shared_role_legacy_retirement
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIREMENT_IMMUTABLE'); END;
-- Once the preparation marker exists, stale enrollment, switches, PIN writes,
-- events and formal-designation writes must not mutate the retained evidence.
CREATE TRIGGER tr_shared_legacy_freeze_0_insert BEFORE INSERT ON app_developer_accounts
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_0_update BEFORE UPDATE ON app_developer_accounts
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_0_delete BEFORE DELETE ON app_developer_accounts
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_1_insert BEFORE INSERT ON app_developer_switches
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_1_update BEFORE UPDATE ON app_developer_switches
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_1_delete BEFORE DELETE ON app_developer_switches
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_2_insert BEFORE INSERT ON app_developer_pin_state
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_2_update BEFORE UPDATE ON app_developer_pin_state
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_2_delete BEFORE DELETE ON app_developer_pin_state
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_3_insert BEFORE INSERT ON app_developer_pin_events
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_3_update BEFORE UPDATE ON app_developer_pin_events
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_3_delete BEFORE DELETE ON app_developer_pin_events
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_4_insert BEFORE INSERT ON app_developer_master_credentials
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_4_update BEFORE UPDATE ON app_developer_master_credentials
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_4_delete BEFORE DELETE ON app_developer_master_credentials
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_5_insert BEFORE INSERT ON app_smash_formal_developer_admin
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_5_update BEFORE UPDATE ON app_smash_formal_developer_admin
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
CREATE TRIGGER tr_shared_legacy_freeze_5_delete BEFORE DELETE ON app_smash_formal_developer_admin
WHEN EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)
BEGIN SELECT RAISE(ABORT,'SHARED_LEGACY_RETIRED'); END;
