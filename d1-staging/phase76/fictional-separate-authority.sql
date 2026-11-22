-- Phase76: FOURTH SEPARATE, SYNTHETIC authority / evidence store only.
-- NOT a D1 migration. Do not bind this to any real Worker or business DB.
CREATE TABLE p76_principal (
  subject_id TEXT PRIMARY KEY,
  person_key TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin_binding','auditor','operator')),
  active INTEGER NOT NULL CHECK (active IN (0,1)),
  epoch INTEGER NOT NULL CHECK (epoch >= 1),
  issuer TEXT NOT NULL
);
CREATE TABLE p76_session (
  opaque_ticket TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL REFERENCES p76_principal(subject_id),
  epoch INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  revoked INTEGER NOT NULL CHECK (revoked IN (0,1))
);
CREATE TABLE p76_evidence (
  seq INTEGER PRIMARY KEY,
  kind TEXT NOT NULL UNIQUE CHECK (kind IN
    ('review_event','receipt_reference','schedule_preimage')),
  fixture_digest TEXT NOT NULL,
  previous_link TEXT NOT NULL,
  chain_link TEXT NOT NULL,
  retention_policy TEXT NOT NULL CHECK (retention_policy='UNDECIDED'),
  delete_after INTEGER,
  pii_view_policy TEXT NOT NULL CHECK (pii_view_policy='DENY_PENDING_APPROVAL')
);
CREATE TRIGGER p76_immutable_update BEFORE UPDATE ON p76_evidence
BEGIN SELECT RAISE(ABORT, 'synthetic audit immutable'); END;
CREATE TRIGGER p76_immutable_delete BEFORE DELETE ON p76_evidence
BEGIN SELECT RAISE(ABORT, 'synthetic audit immutable'); END;
