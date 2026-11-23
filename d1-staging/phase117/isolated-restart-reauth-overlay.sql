-- Phase117: UNAPPLIED, entirely synthetic authorization fixture for
-- privacy-commitment v2. NOT current app authority, LINE session or D1 schema.
-- Admin/role/session transitions are not coupled to Phase116 writer commits.
PRAGMA foreign_keys=ON;
CREATE TABLE p117_auth_grants (
  subject_hash TEXT NOT NULL CHECK(length(subject_hash)=64),
  actor_key TEXT NOT NULL CHECK(length(actor_key) BETWEEN 12 AND 80),
  role TEXT NOT NULL CHECK(role IN ('bootstrap','admin')),
  role_epoch TEXT NOT NULL CHECK(length(role_epoch) BETWEEN 12 AND 80),
  active INTEGER NOT NULL CHECK(active IN (0,1)),
  PRIMARY KEY(subject_hash,actor_key)
);
CREATE TABLE p117_auth_sessions (
  session_hash TEXT PRIMARY KEY NOT NULL CHECK(length(session_hash)=64),
  subject_hash TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  browser_hash TEXT NOT NULL CHECK(length(browser_hash)=64),
  csrf_hash TEXT NOT NULL CHECK(length(csrf_hash)=64),
  expires_at INTEGER NOT NULL CHECK(expires_at>0),
  revoked_at INTEGER,
  FOREIGN KEY(subject_hash,actor_key)
    REFERENCES p117_auth_grants(subject_hash,actor_key),
  CHECK(revoked_at IS NULL OR revoked_at>0)
);
