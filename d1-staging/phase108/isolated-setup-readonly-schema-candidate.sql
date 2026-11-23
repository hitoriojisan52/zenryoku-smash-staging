-- Phase108 UNAPPLIED, FICTIONAL SQLite fixture. NOT A MIGRATION.
-- Never run against existing D1, existing business Worker, live LINE or Sheets.
-- This is a proposed read-side security model, not an authorization to write.
PRAGMA foreign_keys=ON;

CREATE TABLE p108_setup (
  singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton=1),
  state TEXT NOT NULL CHECK(state IN ('uninitialized','admin_ready','ready')),
  generation INTEGER NOT NULL CHECK(generation BETWEEN 0 AND 2),
  revision INTEGER NOT NULL CHECK(revision>=1),
  CHECK((state='uninitialized' AND generation=0) OR
        (state='admin_ready' AND generation=1) OR
        (state='ready' AND generation=2))
);

-- Current role is not accepted from a browser header or from old audit rows.
CREATE TABLE p108_grants (
  subject_hash TEXT NOT NULL CHECK(length(subject_hash)=64),
  actor_key TEXT NOT NULL CHECK(length(actor_key) BETWEEN 12 AND 80),
  role TEXT NOT NULL CHECK(role IN ('bootstrap','admin')),
  role_epoch TEXT NOT NULL CHECK(length(role_epoch) BETWEEN 12 AND 80),
  active INTEGER NOT NULL CHECK(active IN (0,1)),
  PRIMARY KEY(subject_hash,actor_key)
);

CREATE TABLE p108_sessions (
  session_hash TEXT PRIMARY KEY NOT NULL CHECK(length(session_hash)=64),
  subject_hash TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  browser_hash TEXT NOT NULL CHECK(length(browser_hash)=64),
  csrf_hash TEXT NOT NULL CHECK(length(csrf_hash)=64),
  expires_at INTEGER NOT NULL CHECK(expires_at>0),
  revoked_at INTEGER,
  FOREIGN KEY(subject_hash,actor_key)
    REFERENCES p108_grants(subject_hash,actor_key),
  CHECK(revoked_at IS NULL OR revoked_at>0)
);

-- A complete-history witness MUST exist even when there are no operations.
-- The writer must change state, registry, and witness revision atomically.
-- role_epoch is current grant epoch, not historic OIDC authorization epoch.
CREATE TABLE p108_registry_witness (
  owner_subject_hash TEXT NOT NULL,
  owner_actor_key TEXT NOT NULL,
  setup_revision INTEGER NOT NULL CHECK(setup_revision>=1),
  authority_epoch TEXT NOT NULL CHECK(length(authority_epoch) BETWEEN 12 AND 80),
  history_complete INTEGER NOT NULL CHECK(history_complete IN (0,1)),
  PRIMARY KEY(owner_subject_hash,owner_actor_key),
  FOREIGN KEY(owner_subject_hash,owner_actor_key)
    REFERENCES p108_grants(subject_hash,actor_key)
);

-- Stable owner identity survives rotating/revoking the short-lived session.
-- A historical session hash is NOT the permanent owner of the operation.
CREATE TABLE p108_setup_operations (
  operation_id TEXT PRIMARY KEY NOT NULL CHECK(length(operation_id) BETWEEN 12 AND 80),
  owner_subject_hash TEXT NOT NULL,
  owner_actor_key TEXT NOT NULL,
  operation TEXT NOT NULL CHECK(operation IN ('setup.admin','setup.opening')),
  expected_generation INTEGER NOT NULL CHECK(expected_generation IN (0,1)),
  result TEXT NOT NULL CHECK(result IN ('committed','pending','unknown','manual_review')),
  FOREIGN KEY(owner_subject_hash,owner_actor_key)
    REFERENCES p108_grants(subject_hash,actor_key),
  UNIQUE(owner_subject_hash,owner_actor_key,operation),
  CHECK((operation='setup.admin' AND expected_generation=0) OR
        (operation='setup.opening' AND expected_generation=1))
);
CREATE INDEX p108_registry_owner
  ON p108_setup_operations(owner_subject_hash,owner_actor_key,expected_generation);
