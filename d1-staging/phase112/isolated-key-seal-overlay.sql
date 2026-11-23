-- Phase112: UNUSED SYNTHETIC SQLITE ONLY; never migrate to real Cloudflare D1.
-- A production-equivalent writer would have to commit receipt + key-id + seal
-- within the SAME transaction as the audit and business witness. This isolated
-- overlay has no production writer and grants no permission to backfill history.
PRAGMA foreign_keys=ON;
CREATE TABLE p112_receipt_seals (
  operation_id TEXT PRIMARY KEY NOT NULL
    REFERENCES p109_write_receipts(operation_id),
  intent_key_id TEXT NOT NULL CHECK(length(intent_key_id) BETWEEN 12 AND 80),
  audit_key_id TEXT NOT NULL CHECK(length(audit_key_id) BETWEEN 12 AND 80),
  seal_hmac TEXT NOT NULL CHECK(length(seal_hmac)=64)
);
