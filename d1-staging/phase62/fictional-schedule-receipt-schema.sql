-- Phase62: synthetic-only app-native schedule/receipt metadata, never migrations/.
-- Requires a fresh empty local SQLite file; NOT a final schema, and does not
-- create/alter actual Cloudflare D1, Drive files, real LINE, GAS or Worker.
PRAGMA foreign_keys=ON;
CREATE TABLE p62_practice (
  practice_id TEXT PRIMARY KEY NOT NULL,
  practice_date TEXT NOT NULL UNIQUE,
  place TEXT NOT NULL CHECK(length(place) BETWEEN 1 AND 100),
  start_time TEXT NOT NULL CHECK(length(start_time)=5),
  end_time TEXT NOT NULL CHECK(length(end_time)=5 AND end_time>start_time),
  hours INTEGER NOT NULL CHECK(hours IN (2,3,4)),
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
  remark TEXT NOT NULL DEFAULT '' CHECK(length(remark)<=200),
  version INTEGER NOT NULL CHECK(version>=1)
);
CREATE TABLE p62_ledger (
  row_id TEXT PRIMARY KEY NOT NULL,
  ledger_date TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('opening','practice','reimbursement','other')),
  practice_id TEXT,
  label TEXT NOT NULL,
  income_yen INTEGER NOT NULL DEFAULT 0 CHECK(income_yen>=0),
  expense_yen INTEGER NOT NULL DEFAULT 0 CHECK(expense_yen>=0),
  balance_yen INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('open','confirmed')),
  version INTEGER NOT NULL CHECK(version>=1),
  item TEXT NOT NULL DEFAULT '',
  payee TEXT NOT NULL DEFAULT '',
  receipt_ref TEXT NOT NULL DEFAULT '',
  FOREIGN KEY(practice_id) REFERENCES p62_practice(practice_id)
);
CREATE UNIQUE INDEX p62_single_practice_ledger ON p62_ledger(practice_id)
  WHERE kind='practice';
CREATE TRIGGER p62_ledger_kind_insert_gate BEFORE INSERT ON p62_ledger
WHEN (NEW.kind='practice' AND NOT EXISTS(
   SELECT 1 FROM p62_practice p WHERE p.practice_id=NEW.practice_id
     AND NEW.row_id='P-'||p.practice_id AND NEW.ledger_date=p.practice_date
     AND NEW.label=p.place AND NEW.status='open'
     AND NEW.income_yen=0 AND NEW.expense_yen=0
     AND NEW.version=1 AND NEW.receipt_ref=''))
 OR (NEW.kind='reimbursement' AND (NEW.income_yen<>0 OR NEW.expense_yen<=0
     OR length(trim(NEW.item))=0 OR length(trim(NEW.payee))=0))
 OR (NEW.kind='other' AND (NEW.income_yen+NEW.expense_yen<=0
     OR length(trim(NEW.label))=0))
 OR (NEW.kind='opening' AND NEW.status<>'confirmed')
BEGIN SELECT RAISE(ABORT,'p62_invalid_new_ledger_metadata'); END;
CREATE TRIGGER p62_no_relink_practice AFTER UPDATE OF practice_date,place
ON p62_practice WHEN EXISTS(SELECT 1 FROM p62_ledger l
 WHERE l.kind='practice' AND l.practice_id=NEW.practice_id
   AND (l.ledger_date<>NEW.practice_date OR l.label<>NEW.place))
BEGIN SELECT RAISE(ABORT,'p62_practice_ledger_metadata_mismatch'); END;
CREATE TABLE p62_operation_audit (
  operation_id TEXT PRIMARY KEY NOT NULL,
  actor_member_id TEXT NOT NULL,
  operation TEXT NOT NULL,
  target_id TEXT NOT NULL,
  payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64),
  result_json TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TRIGGER p62_audit_no_update BEFORE UPDATE ON p62_operation_audit
BEGIN SELECT RAISE(ABORT,'p62_operation_audit_immutable'); END;
CREATE TRIGGER p62_audit_no_delete BEFORE DELETE ON p62_operation_audit
BEGIN SELECT RAISE(ABORT,'p62_operation_audit_immutable'); END;
-- This is a FAKE prepared storage adapter. It contains only synthetic metadata;
-- it cannot prove actual Google Drive/R2 security, permission, or atomic file I/O.
CREATE TABLE p62_fake_prepared_receipt (
  receipt_ref TEXT PRIMARY KEY NOT NULL,
  ledger_row_id TEXT NOT NULL REFERENCES p62_ledger(row_id),
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  byte_count INTEGER NOT NULL CHECK(byte_count>0),
  magic_kind TEXT NOT NULL CHECK(magic_kind IN ('PDF','PNG','JPEG','WEBP')),
  state TEXT NOT NULL DEFAULT 'prepared' CHECK(state IN ('prepared','attached'))
);
CREATE TABLE p62_retained_receipt_history (
  ledger_row_id TEXT NOT NULL,
  old_receipt_ref TEXT NOT NULL,
  new_receipt_ref TEXT NOT NULL,
  operation_id TEXT NOT NULL UNIQUE,
  PRIMARY KEY (ledger_row_id,old_receipt_ref,new_receipt_ref)
);
CREATE TRIGGER p62_retained_history_no_update BEFORE UPDATE ON p62_retained_receipt_history
BEGIN SELECT RAISE(ABORT,'p62_receipt_history_immutable'); END;
CREATE TRIGGER p62_retained_history_no_delete BEFORE DELETE ON p62_retained_receipt_history
BEGIN SELECT RAISE(ABORT,'p62_receipt_history_immutable'); END;
