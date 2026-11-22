-- Phase55 / SYNTHETIC SQLite ONLY / UNAPPLIED candidate overlay.
-- Load fresh 0002_business_skeleton, Phase51, Phase54 into a new ephemeral DB.
-- 0002 is a HISTORICAL schema candidate, NOT approved as final application schema.
-- This file does NOT establish real LINE identity or authorize any API route.
-- It adds fail-closed DB checks for existing GAS registration/withdrawal semantics.
CREATE UNIQUE INDEX p55_one_pending_request_per_subject
ON registration_requests(line_user_id) WHERE status='pending';
CREATE UNIQUE INDEX p55_one_withdrawal_history_per_member
ON withdrawal_history(member_id);

-- New applicants may only create a pending request with no privileged linkage.
-- Identity/katakana normalization is validated by the authenticated server;
-- SQLite alone cannot prove a real LINE token or canonical name form.
CREATE TRIGGER p55_registration_new_pending_only
BEFORE INSERT ON registration_requests
WHEN NEW.status<>'pending' OR NEW.member_id IS NOT NULL
 OR NEW.decided_by_member_id IS NOT NULL OR NEW.decided_at_raw IS NOT NULL
 OR length(trim(NEW.display_name)) NOT BETWEEN 1 AND 30
 OR length(NEW.name_kana) NOT BETWEEN 1 AND 60
 OR EXISTS(SELECT 1 FROM members m WHERE m.line_user_id=NEW.line_user_id)
BEGIN SELECT RAISE(ABORT,'p55_new_registration_not_eligible'); END;

-- The server must recheck actor and pending ownership in one transaction.
-- Approval requires a separately-created NEW memberId, never a self-admin.
-- Existing approved request names may be edited as in the current member UI,
-- but must retain member/LINE/decision identity and status.
CREATE TRIGGER p55_registration_update_gate
BEFORE UPDATE ON registration_requests
WHEN NEW.request_id<>OLD.request_id OR NEW.line_user_id<>OLD.line_user_id
 OR NEW.requested_at_raw IS NOT OLD.requested_at_raw
 OR length(trim(NEW.display_name)) NOT BETWEEN 1 AND 30
 OR length(NEW.name_kana) NOT BETWEEN 1 AND 60
 OR (
   OLD.status='pending' AND NOT (
     NEW.status IN ('approved','rejected')
     AND NEW.decided_by_member_id IS NOT NULL AND NEW.decided_at_raw IS NOT NULL
     AND EXISTS(SELECT 1 FROM members admin
       WHERE admin.member_id=NEW.decided_by_member_id AND admin.active=1 AND admin.is_admin=1)
     AND (
       (NEW.status='rejected' AND NEW.member_id IS NULL) OR
       (NEW.status='approved' AND NEW.member_id IS NOT NULL
        AND EXISTS(SELECT 1 FROM members approved
          WHERE approved.member_id=NEW.member_id
            AND approved.line_user_id=OLD.line_user_id
            AND approved.active=1 AND approved.is_admin=0
            AND approved.display_name=NEW.display_name
            AND approved.name_kana=NEW.name_kana))
     )
   )
 ) OR (
   OLD.status IN ('approved','rejected') AND NOT (
     NEW.status=OLD.status AND NEW.member_id IS OLD.member_id
     AND NEW.decided_by_member_id IS OLD.decided_by_member_id
     AND NEW.decided_at_raw IS OLD.decided_at_raw
     AND (OLD.status='approved' OR
       (NEW.display_name=OLD.display_name AND NEW.name_kana=OLD.name_kana))
   )
 ) OR OLD.status NOT IN ('pending','approved','rejected')
BEGIN SELECT RAISE(ABORT,'p55_registration_illegal_transition'); END;

-- Withdrawal history has no raw LINE subject (current approved privacy rule).
-- Only server-verified active nonadmin target and separate active administrator.
-- One operationId and one historical memberId must remain globally unique.
CREATE TRIGGER p55_withdraw_history_initial_guard
BEFORE INSERT ON withdrawal_history
WHEN NEW.state<>'processing' OR NEW.withdrawn_at_raw IS NULL
 OR NEW.operation_id IS NULL OR NEW.withdrawn_by_member_id IS NULL
 OR NOT EXISTS(SELECT 1 FROM members target
     JOIN members actor ON actor.member_id=NEW.withdrawn_by_member_id
     WHERE target.member_id=NEW.member_id AND target.active=1
       AND target.is_admin=0 AND target.display_name=NEW.display_name
       AND actor.active=1 AND actor.is_admin=1
       AND actor.member_id<>target.member_id)
BEGIN SELECT RAISE(ABORT,'p55_withdraw_history_not_authorized'); END;

-- Only processing -> completed; no revision/deletion of historical evidence.
-- This candidate requires all dependent current records cleaned in the SAME
-- transaction, so a completed history cannot conceal a partly withdrawn user.
CREATE TRIGGER p55_withdraw_completion_gate
BEFORE UPDATE ON withdrawal_history
WHEN OLD.state<>'processing' OR NEW.state<>'completed'
 OR NEW.member_id<>OLD.member_id OR NEW.display_name<>OLD.display_name
 OR NEW.withdrawn_at_raw IS NOT OLD.withdrawn_at_raw
 OR NEW.withdrawn_by_member_id IS NOT OLD.withdrawn_by_member_id
 OR NEW.operation_id<>OLD.operation_id
 OR NOT EXISTS(SELECT 1 FROM members m
    WHERE m.member_id=OLD.member_id AND m.active=0 AND m.is_admin=0)
 OR EXISTS(SELECT 1 FROM team_memberships t WHERE t.member_id=OLD.member_id)
 OR EXISTS(SELECT 1 FROM registration_requests req
    JOIN members m ON m.line_user_id=req.line_user_id
    WHERE m.member_id=OLD.member_id)
 OR EXISTS(SELECT 1 FROM guest_links gl
    WHERE gl.issued_by_member_id=OLD.member_id AND gl.revoked_at_raw IS NULL)
BEGIN SELECT RAISE(ABORT,'p55_withdraw_not_fully_cleaned'); END;

CREATE TRIGGER p55_no_withdraw_history_delete
BEFORE DELETE ON withdrawal_history
BEGIN SELECT RAISE(ABORT,'p55_withdraw_history_immutable'); END;

-- A member can be physically withdrawn only after the historical case is
-- completed. Current GAS also leaves previous attendance/financial/match
-- history unchanged. SQLite FKs require team memberships to be cleaned first.
CREATE TRIGGER p55_require_completed_case_before_member_delete
BEFORE DELETE ON members
WHEN NOT EXISTS(SELECT 1 FROM withdrawal_history h
 WHERE h.member_id=OLD.member_id AND h.state='completed')
BEGIN SELECT RAISE(ABORT,'p55_member_delete_requires_completed_withdrawal'); END;
