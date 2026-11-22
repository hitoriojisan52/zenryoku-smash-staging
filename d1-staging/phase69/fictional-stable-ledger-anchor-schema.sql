-- Phase69 FRESH-APP synthetic design laboratory only. NEVER deploy to real D1.
-- Requires the existing Phase61-65 fictional tables. This is NOT a migration
-- of Phase63's ledger FK; old Phase63 intent/event records remain untouched.
CREATE TABLE p69_ledger_anchor(
 row_id TEXT PRIMARY KEY NOT NULL,
 practice_id TEXT NOT NULL,
 lifecycle TEXT NOT NULL CHECK(lifecycle IN ('active','archived')),
 archive_operation_id TEXT REFERENCES p65_schedule_archive(operation_id),
 CHECK ((lifecycle='active' AND archive_operation_id IS NULL)
     OR (lifecycle='archived' AND archive_operation_id IS NOT NULL))
);
CREATE INDEX p69_anchor_practice_lifecycle
 ON p69_ledger_anchor(practice_id,lifecycle);
CREATE TRIGGER p69_anchor_no_delete BEFORE DELETE ON p69_ledger_anchor
BEGIN SELECT RAISE(ABORT,'p69_anchor_immutable'); END;
CREATE TRIGGER p69_anchor_one_way BEFORE UPDATE ON p69_ledger_anchor
WHEN NOT (
 OLD.lifecycle='active' AND OLD.archive_operation_id IS NULL
 AND NEW.lifecycle='archived' AND NEW.archive_operation_id IS NOT NULL
 AND NEW.row_id=OLD.row_id AND NEW.practice_id=OLD.practice_id)
BEGIN SELECT RAISE(ABORT,'p69_anchor_repoint_denied'); END;
CREATE TABLE p69_receipt_intent(
 op_id TEXT PRIMARY KEY NOT NULL,
 ledger_anchor_id TEXT NOT NULL REFERENCES p69_ledger_anchor(row_id),
 state TEXT NOT NULL CHECK(state IN ('pending','observed','attached')),
 file_alias TEXT,
 file_sha256 TEXT NOT NULL CHECK(length(file_sha256)=64),
 CHECK ((state='pending' AND file_alias IS NULL)
     OR (state IN ('observed','attached') AND file_alias IS NOT NULL))
);
CREATE INDEX p69_intent_by_anchor ON p69_receipt_intent(ledger_anchor_id);
CREATE TRIGGER p69_intent_no_update BEFORE UPDATE ON p69_receipt_intent
BEGIN SELECT RAISE(ABORT,'p69_intent_evidence_immutable'); END;
CREATE TRIGGER p69_intent_no_delete BEFORE DELETE ON p69_receipt_intent
BEGIN SELECT RAISE(ABORT,'p69_intent_evidence_immutable'); END;
CREATE TRIGGER p69_intent_no_archived_insert BEFORE INSERT ON p69_receipt_intent
WHEN NOT EXISTS(
 SELECT 1 FROM p69_ledger_anchor
 WHERE row_id=NEW.ledger_anchor_id AND lifecycle='active')
BEGIN SELECT RAISE(ABORT,'p69_archived_anchor_no_new_receipt'); END;
CREATE TABLE p69_receipt_event(
 event_id INTEGER PRIMARY KEY AUTOINCREMENT,
 op_id TEXT NOT NULL REFERENCES p69_receipt_intent(op_id),
 event_kind TEXT NOT NULL CHECK(event_kind IN ('prepare','observe','attach')),
 UNIQUE(op_id,event_kind)
);
CREATE TRIGGER p69_event_no_update BEFORE UPDATE ON p69_receipt_event
BEGIN SELECT RAISE(ABORT,'p69_event_immutable'); END;
CREATE TRIGGER p69_event_no_delete BEFORE DELETE ON p69_receipt_event
BEGIN SELECT RAISE(ABORT,'p69_event_immutable'); END;
CREATE TRIGGER p69_event_no_archived_insert BEFORE INSERT ON p69_receipt_event
WHEN NOT EXISTS(
 SELECT 1 FROM p69_receipt_intent i JOIN p69_ledger_anchor a
 ON a.row_id=i.ledger_anchor_id
 WHERE i.op_id=NEW.op_id AND a.lifecycle='active')
BEGIN SELECT RAISE(ABORT,'p69_archived_anchor_no_event'); END;
CREATE TABLE p69_receipt_replaced(
 op_id TEXT PRIMARY KEY REFERENCES p69_receipt_intent(op_id),
 old_file_alias TEXT NOT NULL,
 new_file_alias TEXT NOT NULL
);
CREATE TRIGGER p69_replace_no_update BEFORE UPDATE ON p69_receipt_replaced
BEGIN SELECT RAISE(ABORT,'p69_replace_immutable'); END;
CREATE TRIGGER p69_replace_no_delete BEFORE DELETE ON p69_receipt_replaced
BEGIN SELECT RAISE(ABORT,'p69_replace_immutable'); END;
CREATE TRIGGER p69_replace_no_archived_insert BEFORE INSERT ON p69_receipt_replaced
WHEN NOT EXISTS(
 SELECT 1 FROM p69_receipt_intent i JOIN p69_ledger_anchor a
 ON a.row_id=i.ledger_anchor_id
 WHERE i.op_id=NEW.op_id AND a.lifecycle='active')
BEGIN SELECT RAISE(ABORT,'p69_archived_anchor_no_replacement'); END;
CREATE TABLE p69_archive_receipt_manifest(
 archive_operation_id TEXT NOT NULL REFERENCES p65_schedule_archive(operation_id),
 anchor_row_id TEXT NOT NULL REFERENCES p69_ledger_anchor(row_id),
 receipt_op_id TEXT NOT NULL REFERENCES p69_receipt_intent(op_id),
 file_alias TEXT NOT NULL,
 file_sha256 TEXT NOT NULL CHECK(length(file_sha256)=64),
 PRIMARY KEY(archive_operation_id,receipt_op_id)
);
CREATE TRIGGER p69_manifest_no_update BEFORE UPDATE ON p69_archive_receipt_manifest
BEGIN SELECT RAISE(ABORT,'p69_manifest_immutable'); END;
CREATE TRIGGER p69_manifest_no_delete BEFORE DELETE ON p69_archive_receipt_manifest
BEGIN SELECT RAISE(ABORT,'p69_manifest_immutable'); END;
CREATE VIEW p69_active_practice_ledger AS
 SELECT l.row_id,l.practice_id,l.ledger_date,l.status,l.balance_yen,l.receipt_ref
 FROM p62_ledger l JOIN p69_ledger_anchor a ON a.row_id=l.row_id
 WHERE a.lifecycle='active' AND l.kind='practice';
