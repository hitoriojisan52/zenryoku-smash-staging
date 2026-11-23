-- Phase109: UNAPPLIED SYNTHETIC SQLITE OVERLAY ONLY.
-- Apply after Phase108 p108_ schema exclusively in a Python tempfile DB.
-- NOT a Cloudflare D1 migration, NOT a deployable business ledger.
PRAGMA foreign_keys=ON;

-- Server-side HMAC over operation+expected generation+canonical submitted
-- fields. Prevents same operationId with another intent or owner.
CREATE TABLE p109_write_receipts (
  operation_id TEXT PRIMARY KEY NOT NULL
    REFERENCES p108_setup_operations(operation_id),
  owner_subject_hash TEXT NOT NULL,
  owner_actor_key TEXT NOT NULL,
  operation TEXT NOT NULL CHECK(operation IN ('setup.admin','setup.opening')),
  intent_hmac TEXT NOT NULL CHECK(length(intent_hmac)=64),
  expected_generation INTEGER NOT NULL CHECK(expected_generation IN (0,1)),
  resulting_generation INTEGER NOT NULL CHECK(resulting_generation IN (1,2)),
  CHECK(resulting_generation=expected_generation+1),
  UNIQUE(owner_subject_hash,owner_actor_key,operation),
  FOREIGN KEY(owner_subject_hash,owner_actor_key)
    REFERENCES p108_grants(subject_hash,actor_key)
);

-- Fictional admin-creation witness: no real name, PII or LINE ID.
CREATE TABLE p109_admin_witness (
  singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton=1),
  owner_subject_hash TEXT NOT NULL,
  owner_actor_key TEXT NOT NULL,
  operation_id TEXT NOT NULL UNIQUE REFERENCES p109_write_receipts(operation_id)
);

-- Fictional opening business row, never inserted into real ledger_rows.
-- Date and safe-integer JPY are validated in Python before this SQL.
CREATE TABLE p109_opening_witness (
  singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton=1),
  opening_date TEXT NOT NULL CHECK(
    length(opening_date)=10 AND
    opening_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  amount_yen INTEGER NOT NULL CHECK(amount_yen>=0),
  operation_id TEXT NOT NULL UNIQUE REFERENCES p109_write_receipts(operation_id)
);
