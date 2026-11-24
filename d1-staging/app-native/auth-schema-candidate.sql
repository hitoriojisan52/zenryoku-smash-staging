-- Candidate for a separately approved NEW app-native business validation D1.
-- Derived from the verified Phase45 CAS schema; never apply to the #19 synthetic D1 or existing databases.
CREATE TABLE app_auth_auth_browsers (
  browser_hash TEXT PRIMARY KEY NOT NULL CHECK(length(browser_hash)=64),
  expires_at INTEGER NOT NULL CHECK(expires_at>0),
  revoked_at INTEGER,
  CHECK(revoked_at IS NULL OR revoked_at>0)
);
CREATE TABLE app_auth_auth_attempts (
  state_hash TEXT PRIMARY KEY NOT NULL CHECK(length(state_hash)=64),
  browser_hash TEXT NOT NULL REFERENCES app_auth_auth_browsers(browser_hash),
  nonce_hash TEXT NOT NULL CHECK(length(nonce_hash)=64),
  -- AES-GCM encrypted PKCE verifier and nonce, authenticated to state/browser.
  -- The plaintext verifier/nonce must not be stored or logged.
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
CREATE INDEX app_auth_attempt_browser ON app_auth_auth_attempts(browser_hash,expires_at);
CREATE TABLE app_auth_auth_sessions (
  session_hash TEXT PRIMARY KEY NOT NULL CHECK(length(session_hash)=64),
  state_hash TEXT NOT NULL UNIQUE REFERENCES app_auth_auth_attempts(state_hash),
  browser_hash TEXT NOT NULL REFERENCES app_auth_auth_browsers(browser_hash),
  -- AES-GCM encrypted LINE subject, bound to the session digest.
  subject_ciphertext TEXT NOT NULL,
  csrf_hash TEXT NOT NULL CHECK(length(csrf_hash)=64),
  expires_at INTEGER NOT NULL CHECK(expires_at>0),
  revoked_at INTEGER,
  CHECK(revoked_at IS NULL OR revoked_at>0)
);
CREATE TABLE app_auth_auth_audit (
  event_id TEXT PRIMARY KEY NOT NULL,
  state_hash TEXT NOT NULL REFERENCES app_auth_auth_attempts(state_hash),
  event TEXT NOT NULL CHECK(event IN ('claimed','completed')),
  created_at INTEGER NOT NULL CHECK(created_at>0),
  UNIQUE(state_hash,event)
);
