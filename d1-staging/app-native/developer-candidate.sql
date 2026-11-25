-- Candidate only; real schema, identity enrollment and activation require approval.
CREATE TABLE app_developer_accounts (
 member_id TEXT PRIMARY KEY NOT NULL REFERENCES members(member_id),
 phrase_hash TEXT CHECK(phrase_hash IS NULL OR length(phrase_hash)=64),
 elevated INTEGER NOT NULL CHECK(elevated IN (0,1)),
 role_version INTEGER NOT NULL DEFAULT 0 CHECK(role_version>=0),
 CHECK(phrase_hash IS NOT NULL OR (elevated=0 AND role_version=0))
);
CREATE TABLE app_developer_switches (
 request_event TEXT PRIMARY KEY NOT NULL CHECK(length(request_event)=64),
 member_id TEXT NOT NULL REFERENCES app_developer_accounts(member_id),
 token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash)=64),
 from_role TEXT NOT NULL CHECK(from_role IN ('member','duty','admin','developer')),
 to_role TEXT NOT NULL CHECK(to_role IN ('member','duty','admin','developer') AND to_role<>from_role),
 expected_version INTEGER NOT NULL CHECK(expected_version>=0),
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL CHECK(expires_at=created_at+180),
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','processing','completed')),
 confirmation_event TEXT UNIQUE CHECK(confirmation_event IS NULL OR length(confirmation_event)=64),
 CHECK((state='pending' AND confirmation_event IS NULL) OR (state<>'pending' AND confirmation_event IS NOT NULL))
);
CREATE TRIGGER tr_developer_member_identity BEFORE UPDATE OF member_id,line_user_id,active ON members
WHEN EXISTS(SELECT 1 FROM app_developer_accounts WHERE member_id=OLD.member_id)
 AND (NEW.member_id<>OLD.member_id OR NEW.line_user_id IS NOT OLD.line_user_id OR NEW.active<>1)
BEGIN SELECT RAISE(ABORT,'DEVELOPER_IDENTITY_PROTECTED'); END;
CREATE TRIGGER tr_developer_member_delete BEFORE DELETE ON members
WHEN EXISTS(SELECT 1 FROM app_developer_accounts WHERE member_id=OLD.member_id)
BEGIN SELECT RAISE(ABORT,'DEVELOPER_IDENTITY_PROTECTED'); END;
CREATE TRIGGER tr_developer_member_role BEFORE UPDATE OF is_admin ON members
WHEN EXISTS(SELECT 1 FROM app_developer_accounts WHERE member_id=OLD.member_id)
 AND NOT EXISTS(SELECT 1 FROM app_developer_switches x JOIN app_developer_accounts d ON d.member_id=x.member_id
 WHERE x.member_id=OLD.member_id AND x.state='processing' AND x.expected_version=d.role_version
 AND NEW.is_admin=CASE WHEN x.to_role IN ('admin','developer') THEN 1 ELSE 0 END)
BEGIN SELECT RAISE(ABORT,'DEVELOPER_ROLE_PROTECTED'); END;
CREATE TRIGGER tr_developer_audit_update BEFORE UPDATE ON operation_audit
WHEN OLD.operation IN ('developer.self_role','developer.enroll')
BEGIN SELECT RAISE(ABORT,'DEVELOPER_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_developer_audit_delete BEFORE DELETE ON operation_audit
WHEN OLD.operation IN ('developer.self_role','developer.enroll')
BEGIN SELECT RAISE(ABORT,'DEVELOPER_AUDIT_IMMUTABLE'); END;
