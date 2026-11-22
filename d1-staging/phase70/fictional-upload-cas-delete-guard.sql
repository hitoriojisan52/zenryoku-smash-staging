-- Phase70 new-app-only OFFLINE candidate; not a Cloudflare D1 migration.
-- Phase69 immutable terminal evidence stays immutable. This separate mutable CAS
-- state machine stores no file bytes, tokens, public URLs or real user data.
CREATE TABLE p70_upload(
 op_id TEXT PRIMARY KEY NOT NULL,
 anchor_row_id TEXT NOT NULL REFERENCES p69_ledger_anchor(row_id),
 actor TEXT NOT NULL REFERENCES members(member_id),
 expected_ledger_version INTEGER NOT NULL CHECK(expected_ledger_version>=1),
 payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64),
 file_sha256 TEXT NOT NULL CHECK(length(file_sha256)=64),
 file_name TEXT NOT NULL,
 mime_type TEXT NOT NULL,
 byte_count INTEGER NOT NULL CHECK(byte_count BETWEEN 5 AND 1500000),
 state TEXT NOT NULL CHECK(state IN ('pending','observed','attached')),
 file_alias TEXT,
 revision INTEGER NOT NULL,
 CHECK (
  (state='pending' AND file_alias IS NULL AND revision=1) OR
  (state='observed' AND file_alias IS NOT NULL AND revision=2) OR
  (state='attached' AND file_alias IS NOT NULL AND revision=3)
 )
);
CREATE UNIQUE INDEX p70_one_unresolved_per_anchor
 ON p70_upload(anchor_row_id) WHERE state IN ('pending','observed');
CREATE INDEX p70_upload_by_anchor ON p70_upload(anchor_row_id);
CREATE TRIGGER p70_upload_no_delete BEFORE DELETE ON p70_upload
BEGIN SELECT RAISE(ABORT,'p70_upload_evidence_immutable'); END;
CREATE TRIGGER p70_upload_legal_cas BEFORE UPDATE ON p70_upload
WHEN NOT (
 NEW.op_id=OLD.op_id AND NEW.anchor_row_id=OLD.anchor_row_id
 AND NEW.actor=OLD.actor AND NEW.expected_ledger_version=OLD.expected_ledger_version
 AND NEW.payload_sha256=OLD.payload_sha256 AND NEW.file_sha256=OLD.file_sha256
 AND NEW.file_name=OLD.file_name AND NEW.mime_type=OLD.mime_type
 AND NEW.byte_count=OLD.byte_count
 AND ((OLD.state='pending' AND NEW.state='observed' AND OLD.revision=1
       AND NEW.revision=2 AND NEW.file_alias IS NOT NULL)
   OR (OLD.state='observed' AND NEW.state='attached' AND OLD.revision=2
       AND NEW.revision=3 AND NEW.file_alias=OLD.file_alias))
 AND EXISTS(SELECT 1 FROM p69_ledger_anchor a
            WHERE a.row_id=OLD.anchor_row_id AND a.lifecycle='active')
)
BEGIN SELECT RAISE(ABORT,'p70_illegal_upload_transition'); END;
CREATE TRIGGER p70_upload_active_only BEFORE INSERT ON p70_upload
WHEN NOT EXISTS(
 SELECT 1 FROM p69_ledger_anchor a JOIN p62_ledger l
 ON l.row_id=a.row_id
 WHERE a.row_id=NEW.anchor_row_id AND a.lifecycle='active'
 AND l.status='open' AND l.kind IN ('practice','reimbursement')
 AND l.version=NEW.expected_ledger_version
)
BEGIN SELECT RAISE(ABORT,'p70_invalid_anchor_or_ledger'); END;

-- The claim is committed BEFORE external upload; never retry after ambiguity.
CREATE TABLE p70_external_upload_claim(
 op_id TEXT PRIMARY KEY NOT NULL REFERENCES p70_upload(op_id),
 actor TEXT NOT NULL REFERENCES members(member_id),
 claimed_at INTEGER NOT NULL DEFAULT 1000
);
CREATE TRIGGER p70_claim_no_update BEFORE UPDATE ON p70_external_upload_claim
BEGIN SELECT RAISE(ABORT,'p70_claim_immutable'); END;
CREATE TRIGGER p70_claim_no_delete BEFORE DELETE ON p70_external_upload_claim
BEGIN SELECT RAISE(ABORT,'p70_claim_immutable'); END;
CREATE TRIGGER p70_claim_pending_only BEFORE INSERT ON p70_external_upload_claim
WHEN NOT EXISTS(
 SELECT 1 FROM p70_upload u JOIN p69_ledger_anchor a
 ON a.row_id=u.anchor_row_id
 WHERE u.op_id=NEW.op_id AND u.actor=NEW.actor
 AND u.state='pending' AND a.lifecycle='active'
)
BEGIN SELECT RAISE(ABORT,'p70_external_claim_not_authorized'); END;

-- Stage events and result audit are independently immutable.
CREATE TABLE p70_stage_event(
 op_id TEXT NOT NULL REFERENCES p70_upload(op_id),
 stage TEXT NOT NULL CHECK(stage IN ('prepare','observe','attach')),
 actor TEXT NOT NULL REFERENCES members(member_id),
 result_json TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT 1000,
 PRIMARY KEY(op_id,stage)
);
CREATE TRIGGER p70_stage_no_update BEFORE UPDATE ON p70_stage_event
BEGIN SELECT RAISE(ABORT,'p70_event_immutable'); END;
CREATE TRIGGER p70_stage_no_delete BEFORE DELETE ON p70_stage_event
BEGIN SELECT RAISE(ABORT,'p70_event_immutable'); END;
CREATE TRIGGER p70_stage_state_gate BEFORE INSERT ON p70_stage_event
WHEN NOT EXISTS(
 SELECT 1 FROM p70_upload u WHERE u.op_id=NEW.op_id
 AND u.actor=NEW.actor
 AND (
  (NEW.stage='prepare' AND u.state='pending' AND u.revision=1)
  OR (NEW.stage='observe' AND u.state='observed' AND u.revision=2
      AND EXISTS(SELECT 1 FROM p70_stage_event p
       WHERE p.op_id=NEW.op_id AND p.stage='prepare'))
  OR (NEW.stage='attach' AND u.state='attached' AND u.revision=3
      AND EXISTS(SELECT 1 FROM p70_stage_event p
       WHERE p.op_id=NEW.op_id AND p.stage='observe'))
 )
)
BEGIN SELECT RAISE(ABORT,'p70_stage_audit_invalid'); END;

-- Enforce deletion hold even when a legacy Phase69 delete entrypoint is called
-- directly, rather than only from a Phase70 wrapper.
CREATE TRIGGER p70_hold_active_ledger_delete BEFORE DELETE ON p62_ledger
WHEN EXISTS(SELECT 1 FROM p70_upload
 WHERE anchor_row_id=OLD.row_id AND state IN ('pending','observed'))
BEGIN SELECT RAISE(ABORT,'p70_inflight_upload_prevents_ledger_delete'); END;
CREATE TRIGGER p70_hold_anchor_archive BEFORE UPDATE OF lifecycle ON p69_ledger_anchor
WHEN NEW.lifecycle='archived' AND EXISTS(
 SELECT 1 FROM p70_upload
 WHERE anchor_row_id=OLD.row_id AND state IN ('pending','observed'))
BEGIN SELECT RAISE(ABORT,'p70_inflight_upload_prevents_schedule_archive'); END;
CREATE VIEW p70_pending_receipt_work AS
 SELECT anchor_row_id,COUNT(*) AS pending_count FROM p70_upload
 WHERE state IN ('pending','observed') GROUP BY anchor_row_id;
