-- Dedicated D1 candidate. Apply only after explicit approval; never rerun ALTER.
-- Empty binding means authenticated applicant; !legacy means pre-activation
-- session which must reauthenticate. No raw LINE subject in session binding.
ALTER TABLE app_auth_sessions ADD COLUMN member_binding TEXT NOT NULL DEFAULT '!legacy';
ALTER TABLE app_liff_sessions ADD COLUMN member_binding TEXT NOT NULL DEFAULT '!legacy';
CREATE UNIQUE INDEX ux_native_member_pending ON registration_requests(line_user_id) WHERE status='pending';
CREATE UNIQUE INDEX ux_native_member_withdrawal ON withdrawal_history(member_id);
CREATE TRIGGER tr_native_member_no_reuse BEFORE INSERT ON members
WHEN EXISTS(SELECT 1 FROM withdrawal_history WHERE member_id=NEW.member_id)
BEGIN SELECT RAISE(ABORT,'MEMBER_HISTORICAL_ID'); END;
CREATE TRIGGER tr_native_member_withdraw_no_admin BEFORE INSERT ON withdrawal_history
WHEN NEW.state<>'processing' OR NOT EXISTS(SELECT 1 FROM members t JOIN members a ON a.member_id=NEW.withdrawn_by_member_id WHERE t.member_id=NEW.member_id AND t.active=1 AND t.is_admin=0 AND t.display_name=NEW.display_name AND a.active=1 AND a.is_admin=1 AND a.member_id<>t.member_id)
BEGIN SELECT RAISE(ABORT,'MEMBER_WITHDRAW_AUTHORITY'); END;
CREATE TRIGGER tr_native_member_withdraw_complete BEFORE UPDATE ON withdrawal_history
WHEN OLD.state<>'processing' OR NEW.state<>'completed' OR NEW.member_id<>OLD.member_id OR NEW.display_name<>OLD.display_name OR NEW.withdrawn_at_raw IS NOT OLD.withdrawn_at_raw OR NEW.withdrawn_by_member_id IS NOT OLD.withdrawn_by_member_id OR NEW.operation_id<>OLD.operation_id
 OR NOT EXISTS(SELECT 1 FROM members WHERE member_id=OLD.member_id AND active=0 AND is_admin=0)
 OR EXISTS(SELECT 1 FROM team_memberships WHERE member_id=OLD.member_id)
 OR EXISTS(SELECT 1 FROM registration_requests r JOIN members m ON m.line_user_id=r.line_user_id WHERE m.member_id=OLD.member_id)
 OR EXISTS(SELECT 1 FROM guest_links WHERE issued_by_member_id=OLD.member_id AND revoked_at_raw IS NULL)
 OR EXISTS(SELECT 1 FROM app_auth_sessions WHERE member_binding=OLD.member_id AND revoked_at IS NULL)
 OR EXISTS(SELECT 1 FROM app_liff_sessions WHERE member_binding=OLD.member_id AND revoked_at IS NULL)
BEGIN SELECT RAISE(ABORT,'MEMBER_WITHDRAW_INCOMPLETE'); END;
CREATE TRIGGER tr_native_member_withdraw_immutable BEFORE DELETE ON withdrawal_history
BEGIN SELECT RAISE(ABORT,'MEMBER_WITHDRAW_IMMUTABLE'); END;
CREATE TRIGGER tr_native_member_delete_guard BEFORE DELETE ON members
WHEN OLD.active<>0 OR OLD.is_admin<>0 OR NOT EXISTS(SELECT 1 FROM withdrawal_history WHERE member_id=OLD.member_id AND state='completed')
BEGIN SELECT RAISE(ABORT,'MEMBER_DELETE_GUARD'); END;
CREATE TRIGGER tr_native_member_audit_immutable_update BEFORE UPDATE ON operation_audit
WHEN OLD.operation='member.apply' OR OLD.operation LIKE 'member.manage.%'
BEGIN SELECT RAISE(ABORT,'MEMBER_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_native_member_audit_immutable_delete BEFORE DELETE ON operation_audit
WHEN OLD.operation='member.apply' OR OLD.operation LIKE 'member.manage.%'
BEGIN SELECT RAISE(ABORT,'MEMBER_AUDIT_IMMUTABLE'); END;
