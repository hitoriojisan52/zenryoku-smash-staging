-- Phase61, approved 2026-11-22: #319 A (member fence + separate admin flag);
-- #318 B (no extra withdrawal subject HMAC). OFFLINE/FAKE ONLY, NOT migrations/.
-- Run only after historical minimal members or 0002, Phase51, Phase54, Phase55
-- in a NEW disposable local SQLite DB. Historical Phase51 is not changed.
-- No real LINE verification, initial admin/JPY, API route, or D1 deployment.
PRAGMA foreign_keys=ON;

-- A distinguishes temporary inactive from irreversible explicit/withdrawal
-- revocation. Admin demotion is NOT a loss of active member qualification.
ALTER TABLE p51_authority_fence ADD COLUMN p61_revocation_source TEXT NOT NULL
  DEFAULT 'none' CHECK(p61_revocation_source IN
    ('none','inactive','explicit','withdrawn'));

CREATE TRIGGER p61_initial_fence_qualification
BEFORE INSERT ON p51_authority_fence
WHEN NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=NEW.member_id)
 OR (NEW.status='active' AND
      (NEW.p61_revocation_source<>'none' OR NOT EXISTS(
        SELECT 1 FROM members m WHERE m.member_id=NEW.member_id AND m.active=1)))
 OR (NEW.status='revoked' AND NEW.p61_revocation_source='none')
 OR (NEW.status='revoked' AND NEW.p61_revocation_source='withdrawn')
BEGIN SELECT RAISE(ABORT,'p61_initial_fence_mismatch'); END;

-- An explicit revocation cannot be silently lifted by toggling admin/active.
-- A new identity/privileged reinstatement contract needs a separate review.
CREATE TRIGGER p61_guard_revocation_source
BEFORE UPDATE OF status,p61_revocation_source ON p51_authority_fence
WHEN (NEW.status='active' AND NEW.p61_revocation_source<>'none')
 OR (NEW.status='revoked' AND NEW.p61_revocation_source='none')
 OR (OLD.p61_revocation_source IN ('explicit','withdrawn')
      AND NEW.p61_revocation_source<>OLD.p61_revocation_source)
 OR (OLD.p61_revocation_source='inactive' AND
     NEW.p61_revocation_source='none' AND NOT EXISTS(
       SELECT 1 FROM members m WHERE m.member_id=NEW.member_id AND m.active=1))
BEGIN SELECT RAISE(ABORT,'p61_fence_revocation_not_authorized'); END;

DROP TRIGGER p51_member_role_atomic;
CREATE TRIGGER p61_member_role_atomic
AFTER UPDATE OF active,is_admin ON members
WHEN OLD.active<>NEW.active OR OLD.is_admin<>NEW.is_admin
BEGIN
  UPDATE p51_authority_fence
    SET revision=revision+1,
        p61_revocation_source=CASE
          WHEN p61_revocation_source IN ('explicit','withdrawn') THEN p61_revocation_source
          WHEN NEW.active=0 THEN 'inactive'
          ELSE 'none' END,
        status=CASE
          WHEN NEW.active=0 OR p61_revocation_source IN ('explicit','withdrawn')
            THEN 'revoked'
          ELSE 'active' END
  WHERE member_id=OLD.member_id;
  UPDATE p51_bff_session SET revoked_at=unixepoch()
    WHERE member_id=OLD.member_id AND revoked_at IS NULL;
  INSERT INTO p51_authority_event(member_id,revision,kind,occurred_at)
    SELECT member_id,revision,'role_changed',unixepoch()
      FROM p51_authority_fence WHERE member_id=OLD.member_id;
END;

DROP TRIGGER p51_member_withdraw_atomic;
CREATE TRIGGER p61_member_withdraw_atomic
AFTER DELETE ON members
BEGIN
  UPDATE p51_authority_fence SET revision=revision+1,
    status='revoked',p61_revocation_source=CASE
      WHEN p61_revocation_source='explicit' THEN 'explicit' ELSE 'withdrawn' END
    WHERE member_id=OLD.member_id;
  UPDATE p51_bff_session SET revoked_at=unixepoch()
    WHERE member_id=OLD.member_id AND revoked_at IS NULL;
  INSERT INTO p51_authority_event(member_id,revision,kind,occurred_at)
    SELECT member_id,revision,'withdrawal',unixepoch()
      FROM p51_authority_fence WHERE member_id=OLD.member_id;
END;

-- Newly issued BFF sessions are DB-consistent ONLY; this does not verify OIDC.
CREATE TRIGGER p61_session_qualification
BEFORE INSERT ON p51_bff_session
WHEN NOT EXISTS(
  SELECT 1 FROM members m
  JOIN p51_authority_fence f ON f.member_id=m.member_id
  WHERE m.member_id=NEW.member_id AND m.active=1 AND f.status='active'
    AND f.p61_revocation_source='none'
    AND NEW.authority_revision=f.revision
    AND NEW.owner_scope_hmac=f.owner_scope_hmac
)
BEGIN SELECT RAISE(ABORT,'p61_session_requires_active_current_member'); END;

CREATE TABLE p61_authority_event(
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK(revision>=1),
  event_kind TEXT NOT NULL CHECK(event_kind IN
    ('explicit_revoked','duty_membership_changed','duty_team_changed')),
  occurred_at INTEGER NOT NULL,
  UNIQUE(member_id,revision)
);
CREATE TRIGGER p61_authority_event_no_update BEFORE UPDATE ON p61_authority_event
BEGIN SELECT RAISE(ABORT,'p61_authority_event_immutable'); END;
CREATE TRIGGER p61_authority_event_no_delete BEFORE DELETE ON p61_authority_event
BEGIN SELECT RAISE(ABORT,'p61_authority_event_immutable'); END;

-- Explicit revocation MUST invalidate sessions and append evidence atomically.
-- Only an authenticated/authorized future server transaction may issue UPDATE.
CREATE TRIGGER p61_explicit_revocation_atomic
AFTER UPDATE OF status,p61_revocation_source ON p51_authority_fence
WHEN OLD.p61_revocation_source<>'explicit'
 AND NEW.p61_revocation_source='explicit' AND NEW.status='revoked'
BEGIN
  UPDATE p51_bff_session SET revoked_at=unixepoch()
    WHERE member_id=NEW.member_id AND revoked_at IS NULL;
  INSERT INTO p61_authority_event(member_id,revision,event_kind,occurred_at)
  VALUES(NEW.member_id,NEW.revision,'explicit_revoked',unixepoch());
END;

-- A: duty rights require BOTH enabled membership and enabled team, and all
-- changes to either invalidate existing BFF sessions (no stale duty privilege).
CREATE TRIGGER p61_duty_member_insert AFTER INSERT ON team_memberships
BEGIN
  UPDATE p51_authority_fence SET revision=revision+1
    WHERE member_id=NEW.member_id;
  UPDATE p51_bff_session SET revoked_at=unixepoch()
    WHERE member_id=NEW.member_id AND revoked_at IS NULL;
  INSERT INTO p61_authority_event(member_id,revision,event_kind,occurred_at)
    SELECT member_id,revision,'duty_membership_changed',unixepoch()
    FROM p51_authority_fence WHERE member_id=NEW.member_id;
END;
CREATE TRIGGER p61_duty_member_update AFTER UPDATE OF active ON team_memberships
WHEN OLD.active<>NEW.active
BEGIN
  UPDATE p51_authority_fence SET revision=revision+1
    WHERE member_id=NEW.member_id;
  UPDATE p51_bff_session SET revoked_at=unixepoch()
    WHERE member_id=NEW.member_id AND revoked_at IS NULL;
  INSERT INTO p61_authority_event(member_id,revision,event_kind,occurred_at)
    SELECT member_id,revision,'duty_membership_changed',unixepoch()
    FROM p51_authority_fence WHERE member_id=NEW.member_id;
END;
CREATE TRIGGER p61_duty_member_delete AFTER DELETE ON team_memberships
BEGIN
  UPDATE p51_authority_fence SET revision=revision+1
    WHERE member_id=OLD.member_id;
  UPDATE p51_bff_session SET revoked_at=unixepoch()
    WHERE member_id=OLD.member_id AND revoked_at IS NULL;
  INSERT INTO p61_authority_event(member_id,revision,event_kind,occurred_at)
    SELECT member_id,revision,'duty_membership_changed',unixepoch()
    FROM p51_authority_fence WHERE member_id=OLD.member_id;
END;
CREATE TRIGGER p61_duty_team_toggle AFTER UPDATE OF active ON duty_teams
WHEN OLD.active<>NEW.active
BEGIN
  UPDATE p51_authority_fence SET revision=revision+1
  WHERE member_id IN (SELECT member_id FROM team_memberships
                      WHERE team_id=NEW.team_id AND active=1);
  UPDATE p51_bff_session SET revoked_at=unixepoch()
  WHERE member_id IN (SELECT member_id FROM team_memberships
                      WHERE team_id=NEW.team_id AND active=1)
    AND revoked_at IS NULL;
  INSERT INTO p61_authority_event(member_id,revision,event_kind,occurred_at)
  SELECT f.member_id,f.revision,'duty_team_changed',unixepoch()
  FROM p51_authority_fence f
  JOIN team_memberships tm ON tm.member_id=f.member_id
  WHERE tm.team_id=NEW.team_id AND tm.active=1;
END;

-- B: only existing withdrawal_history operation/member/actor IDs are used.
-- No extra subject hash, keyed pseudonym, key version, recovered subject,
-- re-identification path, POST retry, automatic completion, or mutation of case.
CREATE TABLE p61_withdrawal_manual_review(
  operation_id TEXT PRIMARY KEY NOT NULL REFERENCES withdrawal_history(operation_id),
  reviewed_by_member_id TEXT NOT NULL,
  authority_revision INTEGER NOT NULL CHECK(authority_revision>=1),
  finding TEXT NOT NULL CHECK(finding='unresolved_manual_review_only'),
  checked_at INTEGER NOT NULL CHECK(checked_at>0)
);
CREATE TRIGGER p61_review_actor_epoch_gate
BEFORE INSERT ON p61_withdrawal_manual_review
WHEN NOT EXISTS(
 SELECT 1 FROM withdrawal_history h
 JOIN members admin ON admin.member_id=h.withdrawn_by_member_id
 JOIN p51_authority_fence f ON f.member_id=admin.member_id
 WHERE h.operation_id=NEW.operation_id AND h.state='processing'
   AND h.withdrawn_by_member_id=NEW.reviewed_by_member_id
   AND admin.active=1 AND admin.is_admin=1
   AND f.status='active' AND f.p61_revocation_source='none'
   AND f.revision=NEW.authority_revision
)
BEGIN SELECT RAISE(ABORT,'p61_review_requires_original_current_admin'); END;
CREATE TABLE p61_review_event(
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  operation_id TEXT NOT NULL UNIQUE REFERENCES p61_withdrawal_manual_review(operation_id),
  event_kind TEXT NOT NULL CHECK(event_kind='manual_review_unresolved'),
  occurred_at INTEGER NOT NULL
);
CREATE TRIGGER p61_review_audit_atomic AFTER INSERT ON p61_withdrawal_manual_review
BEGIN
  INSERT INTO p61_review_event(operation_id,event_kind,occurred_at)
  VALUES(NEW.operation_id,'manual_review_unresolved',NEW.checked_at);
END;
CREATE TRIGGER p61_review_no_update BEFORE UPDATE ON p61_withdrawal_manual_review
BEGIN SELECT RAISE(ABORT,'p61_review_immutable'); END;
CREATE TRIGGER p61_review_no_delete BEFORE DELETE ON p61_withdrawal_manual_review
BEGIN SELECT RAISE(ABORT,'p61_review_immutable'); END;
CREATE TRIGGER p61_review_event_no_update BEFORE UPDATE ON p61_review_event
BEGIN SELECT RAISE(ABORT,'p61_review_audit_immutable'); END;
CREATE TRIGGER p61_review_event_no_delete BEFORE DELETE ON p61_review_event
BEGIN SELECT RAISE(ABORT,'p61_review_audit_immutable'); END;
