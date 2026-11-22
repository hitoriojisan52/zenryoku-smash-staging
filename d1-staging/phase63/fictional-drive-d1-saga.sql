-- Phase63 offline synthetic contract ONLY. No migration, external Drive or real D1.
CREATE TABLE p63_receipt_intent(
 op_id TEXT PRIMARY KEY,
 actor_member_id TEXT NOT NULL,
 ledger_row_id TEXT NOT NULL REFERENCES p62_ledger(row_id),
 expected_version INTEGER NOT NULL,
 payload_hash TEXT NOT NULL CHECK(length(payload_hash)=64),
 file_hash TEXT NOT NULL CHECK(length(file_hash)=64),
 file_name TEXT NOT NULL,
 mime_type TEXT NOT NULL,
 byte_count INTEGER NOT NULL CHECK(byte_count BETWEEN 5 AND 1500000),
 state TEXT NOT NULL CHECK(state IN ('pending','observed','attached')),
 file_alias TEXT UNIQUE,
 approved_parent TEXT NOT NULL
);
CREATE TABLE p63_receipt_event(
 event_id INTEGER PRIMARY KEY AUTOINCREMENT,
 op_id TEXT NOT NULL REFERENCES p63_receipt_intent(op_id),
 event_kind TEXT NOT NULL CHECK(event_kind IN ('prepare','observe','attach','download')),
 actor_member_id TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT 1000
);
CREATE TRIGGER p63_no_event_update BEFORE UPDATE ON p63_receipt_event
BEGIN SELECT RAISE(ABORT,'p63_event_immutable'); END;
CREATE TRIGGER p63_no_event_delete BEFORE DELETE ON p63_receipt_event
BEGIN SELECT RAISE(ABORT,'p63_event_immutable'); END;
CREATE TABLE p63_receipt_replaced(
 op_id TEXT PRIMARY KEY REFERENCES p63_receipt_intent(op_id),
 old_file_alias TEXT NOT NULL,
 new_file_alias TEXT NOT NULL
);
CREATE TRIGGER p63_no_replace_delete BEFORE DELETE ON p63_receipt_replaced
BEGIN SELECT RAISE(ABORT,'p63_replace_immutable'); END;