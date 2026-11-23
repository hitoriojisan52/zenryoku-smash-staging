-- Phase116: SYNTHETIC, UNAPPLIED SQLite candidate. Never migrate to Cloudflare.
-- This v2 signature format is NOT compatible with the Phase109/112/115 receipt.
PRAGMA foreign_keys=ON;
CREATE TABLE p116_state (
  singleton INTEGER PRIMARY KEY CHECK(singleton=1),
  generation INTEGER NOT NULL DEFAULT 0 CHECK(generation BETWEEN 0 AND 2),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(revision BETWEEN 1 AND 3),
  owner_subject_hash TEXT NOT NULL,
  owner_actor_key TEXT NOT NULL
);
CREATE TABLE p116_commitments (
  operation_id TEXT PRIMARY KEY,
  operation TEXT NOT NULL CHECK(operation IN ('setup.admin','setup.opening')),
  expected_generation INTEGER NOT NULL UNIQUE CHECK(expected_generation IN (0,1)),
  subject_hash TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  commitment_mac TEXT NOT NULL CHECK(length(commitment_mac)=64),
  commitment_key_id TEXT NOT NULL,
  receipt_mac TEXT NOT NULL CHECK(length(receipt_mac)=64),
  receipt_key_id TEXT NOT NULL,
  seal_mac TEXT NOT NULL CHECK(length(seal_mac)=64),
  audit_key_id TEXT NOT NULL
);
CREATE TABLE p116_audit (
  operation_id TEXT PRIMARY KEY REFERENCES p116_commitments(operation_id),
  result TEXT NOT NULL CHECK(result='committed')
);
