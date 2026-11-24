-- LIFF authentication provenance; additive candidate only, not applied.
-- Never create fake OIDC nonce/PKCE evidence for a LIFF SDK token exchange.
CREATE TABLE app_liff_challenges (
 challenge_hash TEXT PRIMARY KEY NOT NULL CHECK(length(challenge_hash)=64),
 browser_hash TEXT NOT NULL REFERENCES app_auth_browsers(browser_hash),
 expires_at INTEGER NOT NULL CHECK(expires_at>0),
 claimed_at INTEGER,
 completed_at INTEGER,
 CHECK(claimed_at IS NULL OR claimed_at>0),
 CHECK(completed_at IS NULL OR (claimed_at IS NOT NULL AND completed_at>=claimed_at))
);
CREATE TABLE app_liff_sessions (
 session_hash TEXT PRIMARY KEY NOT NULL CHECK(length(session_hash)=64),
 challenge_hash TEXT NOT NULL UNIQUE REFERENCES app_liff_challenges(challenge_hash),
 browser_hash TEXT NOT NULL REFERENCES app_auth_browsers(browser_hash),
 access_hash TEXT NOT NULL UNIQUE CHECK(length(access_hash)=64),
 subject_ciphertext TEXT NOT NULL,
 csrf_hash TEXT NOT NULL CHECK(length(csrf_hash)=64),
 expires_at INTEGER NOT NULL CHECK(expires_at>0),
 revoked_at INTEGER,
 CHECK(revoked_at IS NULL OR revoked_at>0)
);
