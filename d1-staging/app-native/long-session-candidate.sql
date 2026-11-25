-- Candidate only. Do not apply to any real database without separate approval.
-- Browser binding alone conveys no authenticated authority.
CREATE TABLE app_session_windows (
 browser_hash TEXT PRIMARY KEY NOT NULL REFERENCES app_auth_browsers(browser_hash) CHECK(length(browser_hash)=64),
 session_hash TEXT NOT NULL UNIQUE CHECK(length(session_hash)=64),
 source TEXT NOT NULL CHECK(source IN ('oidc','liff')),
 subject_fingerprint TEXT NOT NULL CHECK(length(subject_fingerprint)=64),
 started_at INTEGER NOT NULL CHECK(started_at>0),
 last_used_at INTEGER NOT NULL CHECK(last_used_at>=started_at AND last_used_at<started_at+2592000)
);
