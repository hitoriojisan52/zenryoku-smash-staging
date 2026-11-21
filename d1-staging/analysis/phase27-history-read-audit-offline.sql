-- Phase27: OFFLINE FICTIONAL audit proposal; NOT in migrations/.
-- To avoid PII leakage, NO email, original name, memo, original response body,
-- LINE ID, IP, token or full request are stored here.
-- Append-only audit remains separate from Form history and all live tables.
CREATE TABLE phase27_synthetic_history_read_audit (
  event_id TEXT PRIMARY KEY NOT NULL CHECK(length(event_id) BETWEEN 8 AND 90),
  actor_member_id TEXT,
  snapshot_ref TEXT,
  operation TEXT NOT NULL CHECK(operation='history.read'),
  outcome TEXT NOT NULL CHECK(outcome IN ('allowed','denied')),
  reason_code TEXT NOT NULL CHECK(reason_code IN ('ADMIN_CURRENT','NOT_AUTHORIZED')),
  occurred_at_utc TEXT NOT NULL CHECK(length(occurred_at_utc)>=20),
  CHECK((outcome='allowed' AND reason_code='ADMIN_CURRENT') OR
        (outcome='denied' AND reason_code='NOT_AUTHORIZED'))
);

CREATE TRIGGER phase27_synthetic_history_audit_prevent_update
BEFORE UPDATE ON phase27_synthetic_history_read_audit
BEGIN SELECT RAISE(ABORT,'HISTORY_AUDIT_IMMUTABLE'); END;

CREATE TRIGGER phase27_synthetic_history_audit_prevent_delete
BEFORE DELETE ON phase27_synthetic_history_read_audit
BEGIN SELECT RAISE(ABORT,'HISTORY_AUDIT_IMMUTABLE'); END;

CREATE TRIGGER phase27_synthetic_history_audit_prevent_duplicate
BEFORE INSERT ON phase27_synthetic_history_read_audit
WHEN EXISTS(SELECT 1 FROM phase27_synthetic_history_read_audit
            WHERE event_id=NEW.event_id)
BEGIN SELECT RAISE(ABORT,'HISTORY_AUDIT_DUPLICATE'); END;
