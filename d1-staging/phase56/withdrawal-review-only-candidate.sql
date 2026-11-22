-- Phase56: UNAPPLIED, SYNTHETIC SQLITE FILE ONLY.
-- Load historical 0002 skeleton + Phase51 + Phase54 + Phase55 ONLY in a fresh
-- temporary offline database. These tables MUST NOT enter migrations/.
-- No LINE subject, raw token, name or HMAC key is stored by this overlay.
-- An operation-scoped, server-computed HMAC is STILL pseudonymous personal data:
-- retention/re-identification policy has NOT been approved for the new app.
CREATE TABLE p56_withdrawal_probe (
  operation_id TEXT PRIMARY KEY NOT NULL
    REFERENCES withdrawal_history(operation_id),
  original_member_id TEXT NOT NULL UNIQUE,
  subject_binding_hmac TEXT NOT NULL
    CHECK(length(subject_binding_hmac)=64 AND
          subject_binding_hmac NOT GLOB '*[^0-9a-f]*'),
  hmac_key_version TEXT NOT NULL CHECK(hmac_key_version='fixture-v1'),
  original_actor_id TEXT NOT NULL,
  original_actor_revision INTEGER NOT NULL CHECK(original_actor_revision>=1),
  created_at INTEGER NOT NULL CHECK(created_at>0)
);

CREATE TRIGGER p56_probe_insert_guard
BEFORE INSERT ON p56_withdrawal_probe
WHEN NOT EXISTS (
  SELECT 1 FROM withdrawal_history h
  JOIN members victim ON victim.member_id=h.member_id
  JOIN members actor ON actor.member_id=h.withdrawn_by_member_id
  JOIN p51_authority_fence f ON f.member_id=actor.member_id
  WHERE h.operation_id=NEW.operation_id
    AND h.member_id=NEW.original_member_id AND h.state='processing'
    AND h.withdrawn_by_member_id=NEW.original_actor_id
    AND victim.active=1 AND victim.is_admin=0 AND victim.member_id<>actor.member_id
    AND actor.active=1 AND actor.is_admin=1
    AND f.status='active' AND f.revision=NEW.original_actor_revision
)
BEGIN SELECT RAISE(ABORT,'p56_probe_not_bound_to_original_current_actor'); END;

-- Tombstones are immutable and remain after the member row is physically
-- removed. Their operation-scoped HMAC cannot be reused as new-member proof.
CREATE TRIGGER p56_probe_no_update
BEFORE UPDATE ON p56_withdrawal_probe
BEGIN SELECT RAISE(ABORT,'p56_probe_immutable'); END;
CREATE TRIGGER p56_probe_no_delete
BEFORE DELETE ON p56_withdrawal_probe
BEGIN SELECT RAISE(ABORT,'p56_probe_immutable'); END;

CREATE TABLE p56_review_receipt (
  operation_id TEXT PRIMARY KEY NOT NULL
    REFERENCES p56_withdrawal_probe(operation_id),
  reviewed_by_member_id TEXT NOT NULL,
  original_actor_revision INTEGER NOT NULL CHECK(original_actor_revision>=1),
  result TEXT NOT NULL CHECK(result='unresolved_manual_review_only'),
  checked_at INTEGER NOT NULL CHECK(checked_at>0)
);

-- Recheck the SAME original current administrator and original authority
-- epoch in THIS atomic database write. No other administrator is delegated.
-- The historical withdrawal remains processing; this receipt does not unlock
-- member recreation, setup writes, link reuse or operation-ID retry.
CREATE TRIGGER p56_review_same_actor_epoch_only
BEFORE INSERT ON p56_review_receipt
WHEN NOT EXISTS (
  SELECT 1 FROM p56_withdrawal_probe p
  JOIN withdrawal_history h ON h.operation_id=p.operation_id
  JOIN members actor ON actor.member_id=p.original_actor_id
  JOIN p51_authority_fence f ON f.member_id=actor.member_id
  WHERE p.operation_id=NEW.operation_id
    AND h.state='processing'
    AND h.member_id=p.original_member_id
    AND h.withdrawn_by_member_id=p.original_actor_id
    AND NEW.reviewed_by_member_id=p.original_actor_id
    AND NEW.original_actor_revision=p.original_actor_revision
    AND actor.active=1 AND actor.is_admin=1
    AND f.status='active' AND f.revision=p.original_actor_revision
)
BEGIN SELECT RAISE(ABORT,'p56_manual_review_not_current_original_actor'); END;

CREATE TABLE p56_review_event (
  event_seq INTEGER PRIMARY KEY AUTOINCREMENT,
  operation_id TEXT NOT NULL UNIQUE REFERENCES p56_review_receipt(operation_id),
  event_kind TEXT NOT NULL CHECK(event_kind='manual_review_unresolved'),
  occurred_at INTEGER NOT NULL CHECK(occurred_at>0)
);

CREATE TRIGGER p56_review_audit_atomic
AFTER INSERT ON p56_review_receipt
BEGIN
  INSERT INTO p56_review_event(operation_id,event_kind,occurred_at)
  VALUES(NEW.operation_id,'manual_review_unresolved',NEW.checked_at);
END;

CREATE TRIGGER p56_review_no_update
BEFORE UPDATE ON p56_review_receipt
BEGIN SELECT RAISE(ABORT,'p56_review_immutable'); END;
CREATE TRIGGER p56_review_no_delete
BEFORE DELETE ON p56_review_receipt
BEGIN SELECT RAISE(ABORT,'p56_review_immutable'); END;
CREATE TRIGGER p56_review_event_no_update
BEFORE UPDATE ON p56_review_event
BEGIN SELECT RAISE(ABORT,'p56_review_audit_immutable'); END;
CREATE TRIGGER p56_review_event_no_delete
BEFORE DELETE ON p56_review_event
BEGIN SELECT RAISE(ABORT,'p56_review_audit_immutable'); END;

-- No route, no business-write table, and deliberately NO automatic repair SQL.
-- HMAC is computed and compared with a server-side key, NEVER in client JSON.
