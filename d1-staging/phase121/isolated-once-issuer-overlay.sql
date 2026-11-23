-- SYNTHETIC Phase121 issuer ticket overlay, local disposable SQLite ONLY.
-- Not a D1 migration, not for existing D1 databases/production/real identities.
-- The raw token and real names are NEVER persisted.
CREATE TABLE p121_issuer_tickets (
  token_hash TEXT PRIMARY KEY NOT NULL CHECK(length(token_hash)=64),
  operation_id TEXT NOT NULL UNIQUE CHECK(length(operation_id) BETWEEN 12 AND 80),
  operation TEXT NOT NULL CHECK(operation IN ('setup.admin','setup.opening')),
  intent_mac TEXT NOT NULL CHECK(length(intent_mac)=64),
  subject_hash TEXT NOT NULL CHECK(length(subject_hash)=64),
  actor_key TEXT NOT NULL,
  session_hash TEXT NOT NULL CHECK(length(session_hash)=64),
  browser_hash TEXT NOT NULL CHECK(length(browser_hash)=64),
  csrf_hash TEXT NOT NULL CHECK(length(csrf_hash)=64),
  role_epoch TEXT NOT NULL,
  audience TEXT NOT NULL,
  origin TEXT NOT NULL,
  issued_at INTEGER NOT NULL CHECK(issued_at>0),
  expires_at INTEGER NOT NULL CHECK(expires_at>issued_at),
  issuer_key_id TEXT NOT NULL,
  binding_mac TEXT NOT NULL CHECK(length(binding_mac)=64),
  consumed_at INTEGER,
  consumed_operation_id TEXT,
  CHECK (
    (consumed_at IS NULL AND consumed_operation_id IS NULL) OR
    (consumed_at IS NOT NULL AND consumed_operation_id=operation_id
      AND consumed_at>=issued_at AND consumed_at<=expires_at)
  ),
  FOREIGN KEY(consumed_operation_id) REFERENCES p116_commitments(operation_id)
    DEFERRABLE INITIALLY DEFERRED
);
