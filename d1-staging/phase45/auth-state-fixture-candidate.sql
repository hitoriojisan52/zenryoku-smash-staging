-- Phase45. Candidate ONLY. NEVER apply to original two D1 databases or any live database.
-- No legacy Sheets/Forms import, no admin/ledger data and no deployed route.
-- Must be applied ONLY to a disposable, independently-created fixture database.
CREATE TABLE p45_auth_browsers (
  browser_hash TEXT PRIMARY KEY NOT NULL CHECK(length(browser_hash)=64),
  expires_at INTEGER NOT NULL CHECK(expires_at>0),
  revoked_at INTEGER,
  CHECK(revoked_at IS NULL OR revoked_at>0)
);
CREATE TABLE p45_auth_attempts (
  state_hash TEXT PRIMARY KEY NOT NULL CHECK(length(state_hash)=64),
  browser_hash TEXT NOT NULL REFERENCES p45_auth_browsers(browser_hash),
  nonce_hash TEXT NOT NULL CHECK(length(nonce_hash)=64),
  -- AES-GCM ciphertext and unique IV are placeholders for a server-only key policy.
  -- A raw PKCE verifier MUST NOT be put in a D1 column or an audit event.
  verifier_ciphertext TEXT NOT NULL,
  verifier_iv TEXT NOT NULL,
  expires_at INTEGER NOT NULL CHECK(expires_at>0),
  phase TEXT NOT NULL DEFAULT 'pending' CHECK(phase IN ('pending','claimed','completed')),
  claim_id TEXT UNIQUE,
  claim_at INTEGER,
  completion_id TEXT UNIQUE,
  completed_at INTEGER,
  CHECK(
    (phase='pending' AND claim_id IS NULL AND claim_at IS NULL AND completion_id IS NULL AND completed_at IS NULL)
    OR (phase='claimed' AND claim_id IS NOT NULL AND claim_at IS NOT NULL AND completion_id IS NULL AND completed_at IS NULL)
    OR (phase='completed' AND claim_id IS NOT NULL AND claim_at IS NOT NULL AND completion_id IS NOT NULL AND completed_at IS NOT NULL)
  )
);
CREATE INDEX p45_attempt_browser ON p45_auth_attempts(browser_hash,expires_at);
CREATE TABLE p45_auth_sessions (
  session_hash TEXT PRIMARY KEY NOT NULL CHECK(length(session_hash)=64),
  state_hash TEXT NOT NULL UNIQUE REFERENCES p45_auth_attempts(state_hash),
  browser_hash TEXT NOT NULL REFERENCES p45_auth_browsers(browser_hash),
  -- The actual LINE subject is NOT plaintext in this candidate schema.
  subject_ciphertext TEXT NOT NULL,
  csrf_hash TEXT NOT NULL CHECK(length(csrf_hash)=64),
  expires_at INTEGER NOT NULL CHECK(expires_at>0),
  revoked_at INTEGER,
  CHECK(revoked_at IS NULL OR revoked_at>0)
);
CREATE TABLE p45_auth_audit (
  event_id TEXT PRIMARY KEY NOT NULL,
  state_hash TEXT NOT NULL REFERENCES p45_auth_attempts(state_hash),
  event TEXT NOT NULL CHECK(event IN ('claimed','completed')),
  created_at INTEGER NOT NULL CHECK(created_at>0),
  UNIQUE(state_hash,event)
);
