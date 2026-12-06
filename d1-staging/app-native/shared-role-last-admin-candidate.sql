-- OFFLINE CANDIDATE ONLY. Requires exact previous schema and explicit
-- application activation. The authorization service must insert, consume,
-- and verify absence of the transient witness in ONE atomic batch.
-- The witness is not an independent security boundary against arbitrary SQL
-- access. It protects ordinary membership operations and stale app paths.
CREATE TABLE app_shared_role_demotion_witness (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES members(member_id),
 role_version INTEGER NOT NULL CHECK(role_version>=1),
 pin_version INTEGER NOT NULL CHECK(pin_version>=1),
 nonce TEXT UNIQUE NOT NULL CHECK(length(nonce)=64 AND nonce NOT GLOB '*[^0-9a-f]*'),
 session_hash TEXT NOT NULL CHECK(length(session_hash)=64),
 browser_hash TEXT NOT NULL CHECK(length(browser_hash)=64),
 expires_at INTEGER NOT NULL CHECK(expires_at>0),
 target_role TEXT NOT NULL CHECK(target_role IN ('member','duty')),
 proof_kind TEXT NOT NULL CHECK(proof_kind='master')
);
-- Install the replacement before dropping the old trigger. Preserve the
-- existing legacy exception exactly when the shared configuration is absent.
CREATE TRIGGER tr_shared_role_last_admin_update
BEFORE UPDATE OF active,is_admin ON members
WHEN OLD.active=1 AND OLD.is_admin=1
 AND (NEW.active<>1 OR NEW.is_admin<>1)
 AND NOT EXISTS(SELECT 1 FROM members WHERE member_id<>OLD.member_id AND active=1 AND is_admin=1)
 AND NOT (
  (NOT EXISTS(SELECT 1 FROM app_shared_role_config) AND NOT EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement) AND (NEW.active=1 AND NEW.is_admin=0 AND NEW.member_id=OLD.member_id AND NEW.line_user_id IS OLD.line_user_id
  AND EXISTS(SELECT 1 FROM app_developer_pin_state p
   JOIN app_developer_master_credentials k ON k.member_id=p.member_id AND k.pin_version=p.pin_version
   JOIN app_developer_accounts d ON d.member_id=p.member_id
   JOIN app_developer_switches x ON x.request_event=p.pending_event AND x.member_id=p.member_id
   JOIN app_developer_pin_events e ON e.event_hash=x.confirmation_event AND e.member_id=p.member_id
   WHERE p.member_id=OLD.member_id AND d.phrase_hash IS NOT NULL AND p.recovery_hash IS NULL
    AND x.state='processing' AND x.expected_version=d.role_version
    AND x.from_role IN ('admin','developer') AND x.to_role IN ('member','duty') AND e.kind='verified')))
  OR (NEW.active=1 AND NEW.is_admin=0 AND NEW.member_id=OLD.member_id AND NEW.line_user_id IS OLD.line_user_id
   AND ((NOT EXISTS(SELECT 1 FROM app_developer_accounts) AND NOT EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement)) OR EXISTS(SELECT 1 FROM app_shared_role_legacy_retirement z WHERE z.singleton_key='legacy-retirement' AND z.account_count=(SELECT COUNT(*) FROM app_developer_accounts) AND NOT EXISTS(SELECT 1 FROM app_developer_accounts d LEFT JOIN app_shared_role_state r USING(member_id) WHERE r.member_id IS NULL OR r.role_version<=d.role_version)))
   AND EXISTS(SELECT 1 FROM app_shared_role_demotion_witness x
    JOIN app_shared_role_state r ON r.member_id=x.member_id AND r.role_version=x.role_version
    JOIN app_shared_role_config c ON c.singleton_key='shared-role' AND c.pin_version=x.pin_version
    JOIN app_liff_sessions s ON s.session_hash=x.session_hash AND s.browser_hash=x.browser_hash AND s.member_binding=x.member_id
    JOIN app_liff_challenges h ON h.challenge_hash=s.challenge_hash AND h.browser_hash=s.browser_hash
    JOIN app_auth_browsers b ON b.browser_hash=s.browser_hash
    WHERE x.member_id=OLD.member_id AND x.proof_kind='master'
     AND x.expires_at>unixepoch() AND x.expires_at<=unixepoch()+180
     AND s.revoked_at IS NULL AND s.expires_at>unixepoch() AND b.revoked_at IS NULL AND b.expires_at>unixepoch()
     AND h.completed_at BETWEEN unixepoch()-300 AND unixepoch()
     AND r.elevated=0 AND r.duty_override=CASE WHEN x.target_role='duty' THEN 1 ELSE 0 END
     AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id='DS-ROLE-'||x.nonce)))
 )
BEGIN SELECT RAISE(ABORT,'P39_LAST_ADMIN_PROTECTED'); END;
CREATE TRIGGER tr_shared_role_demotion_consume
AFTER UPDATE OF is_admin ON members
WHEN OLD.is_admin=1 AND NEW.is_admin=0
BEGIN DELETE FROM app_shared_role_demotion_witness WHERE member_id=OLD.member_id; END;
DROP TRIGGER tr_developer_master_last_admin_update;
