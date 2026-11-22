-- Phase72: entirely fictional new-app-only standalone immutable admin review.
-- Do not apply to actual Cloudflare D1 or old GAS/Sheets/Drive. An observation
-- NEVER permits retry/claim reset, attach, archive, delete or public access.
CREATE TABLE p72_admin_review_event (
 review_op_id TEXT PRIMARY KEY NOT NULL CHECK(length(review_op_id)>10),
 receipt_op_id TEXT NOT NULL REFERENCES p70_upload(op_id),
 practice_id TEXT NOT NULL,
 anchor_row_id TEXT NOT NULL REFERENCES p69_ledger_anchor(row_id),
 reviewer_member_id TEXT NOT NULL REFERENCES members(member_id),
 reviewer_fence_revision INTEGER NOT NULL CHECK(reviewer_fence_revision>=1),
 session_binding_sha256 TEXT NOT NULL CHECK(length(session_binding_sha256)=64),
 evidence_sha256 TEXT NOT NULL CHECK(length(evidence_sha256)=64),
 observation_state TEXT NOT NULL CHECK(observation_state IN (
  'HOLD_NO_EXTERNAL_CLAIM','HOLD_EXTERNAL_UNKNOWN',
  'HOLD_EXTERNAL_UNAVAILABLE','HOLD_EXTERNAL_MISMATCH',
  'HOLD_INTERNAL_INTEGRITY','HOLD_LEDGER_CAS_OR_ARCHIVE',
  'VERIFIED_PENDING','VERIFIED_OBSERVED',
  'VERIFIED_ATTACHED','VERIFIED_ARCHIVED'
 )),
 observation_json TEXT NOT NULL CHECK(json_valid(observation_json)),
 event_sha256 TEXT NOT NULL CHECK(length(event_sha256)=64),
 recorded_at INTEGER NOT NULL DEFAULT 1000
);
CREATE INDEX p72_audit_receipt_op ON p72_admin_review_event(receipt_op_id);
CREATE TRIGGER p72_admin_review_no_update
BEFORE UPDATE ON p72_admin_review_event
BEGIN SELECT RAISE(ABORT,'p72_review_event_immutable'); END;
CREATE TRIGGER p72_admin_review_no_delete
BEFORE DELETE ON p72_admin_review_event
BEGIN SELECT RAISE(ABORT,'p72_review_event_immutable'); END;
CREATE TRIGGER p72_admin_review_current_role
BEFORE INSERT ON p72_admin_review_event
WHEN NOT EXISTS (
 SELECT 1 FROM members m
 JOIN p51_authority_fence f ON f.member_id=m.member_id
 JOIN p70_upload u ON u.op_id=NEW.receipt_op_id
 JOIN p69_ledger_anchor a ON a.row_id=u.anchor_row_id
 WHERE m.member_id=NEW.reviewer_member_id
 AND m.active=1 AND m.is_admin=1 AND f.status='active'
 AND f.p61_revocation_source='none'
 AND f.revision=NEW.reviewer_fence_revision
 AND u.anchor_row_id=NEW.anchor_row_id
 AND a.practice_id=NEW.practice_id
)
BEGIN SELECT RAISE(ABORT,'p72_invalid_current_admin_or_scope'); END;
