-- Offline candidate. No route imports this file; do not apply to live D1.
-- Common credentials are intentionally NOT defined here until their storage
-- scheme and budget are verified. This state must never grant authority alone.
CREATE TABLE app_shared_role_state (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
 role_version INTEGER NOT NULL DEFAULT 0 CHECK(typeof(role_version)='integer' AND role_version>=0),
 elevated INTEGER NOT NULL DEFAULT 0 CHECK(elevated IN (0,1)),
 formal_admin INTEGER NOT NULL DEFAULT 0 CHECK(formal_admin IN (0,1)),
 duty_override INTEGER CHECK(duty_override IS NULL OR duty_override IN (0,1)),
 CHECK(elevated=0 OR duty_override IS NULL)
);
CREATE TRIGGER tr_shared_role_state_active_insert
BEFORE INSERT ON app_shared_role_state
WHEN NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=NEW.member_id AND m.active=1 AND (NEW.elevated=0 OR m.is_admin=1))
BEGIN SELECT RAISE(ABORT,'SHARED_ROLE_STATE_INCONSISTENT'); END;
CREATE TRIGGER tr_shared_role_state_active_update
BEFORE UPDATE ON app_shared_role_state
WHEN NEW.member_id IS NOT OLD.member_id OR NEW.role_version<>OLD.role_version+1 OR NOT EXISTS(
 SELECT 1 FROM members m WHERE m.member_id=NEW.member_id AND m.active=1 AND (NEW.elevated=0 OR m.is_admin=1)
)
BEGIN SELECT RAISE(ABORT,'SHARED_ROLE_STATE_INCONSISTENT'); END;
-- An ordinary membership update must not leave an inconsistent grant.
-- The eventual authority transaction must clear/adjust this row atomically
-- before a demotion. Existing legacy identity/last-admin guards remain.
CREATE TRIGGER tr_shared_role_state_member_update
BEFORE UPDATE OF active,is_admin ON members
WHEN (NEW.active<>1 OR NEW.is_admin<>1) AND EXISTS(
 SELECT 1 FROM app_shared_role_state s WHERE s.member_id=OLD.member_id AND s.elevated=1
)
BEGIN SELECT RAISE(ABORT,'SHARED_ROLE_STATE_INCONSISTENT'); END;
