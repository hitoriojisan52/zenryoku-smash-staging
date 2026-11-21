-- Phase34, candidate design ONLY. Intended exclusively for :memory: SQLite
-- with 0002_business_skeleton.sql in CI. NOT a Cloudflare D1 migration.
-- User-approved A: preserve source 「練習日程マスタ」 column G separately,
-- insert ALL migrated practices with enabled=0, then separately review
-- publication by authenticated currently active admin at formal go-live.
-- No historic participant records, original Google Form, payment or member
-- rows may be imported in the process.
CREATE TABLE phase34_source_schedule_trace (
  practice_id TEXT PRIMARY KEY NOT NULL,
  source_sheet TEXT NOT NULL CHECK(source_sheet='練習日程マスタ'),
  source_row INTEGER NOT NULL CHECK(source_row >= 3),
  source_g_list_creation INTEGER NOT NULL CHECK(source_g_list_creation IN (0,1)),
  import_batch_id TEXT NOT NULL,
  UNIQUE(import_batch_id,source_row),
  FOREIGN KEY(practice_id) REFERENCES practices(practice_id)
);

-- The source G flag is evidence, NOT publication permission.
-- It must never change merely because a practice was published.
CREATE TRIGGER phase34_no_trace_update
BEFORE UPDATE ON phase34_source_schedule_trace
BEGIN SELECT RAISE(ABORT, 'SOURCE_G_IMMUTABLE'); END;

CREATE TRIGGER phase34_no_trace_delete
BEFORE DELETE ON phase34_source_schedule_trace
BEGIN SELECT RAISE(ABORT, 'SOURCE_G_IMMUTABLE'); END;

-- Metadata-only, immutable audit. Do not copy raw Google values, PII, or
-- external source IDs into the audit. Role and second confirmation MUST
-- be checked by the verified server-side publisher before the transaction.
CREATE TABLE phase34_publish_audit (
  operation_id TEXT PRIMARY KEY NOT NULL,
  practice_id TEXT NOT NULL,
  reviewed_admin_member_id TEXT NOT NULL,
  review_token_id TEXT NOT NULL,
  confirmed_at TEXT NOT NULL,
  from_enabled INTEGER NOT NULL CHECK(from_enabled=0),
  to_enabled INTEGER NOT NULL CHECK(to_enabled=1),
  confirmed_for_go_live INTEGER NOT NULL CHECK(confirmed_for_go_live=1),
  FOREIGN KEY(practice_id) REFERENCES practices(practice_id),
  FOREIGN KEY(practice_id) REFERENCES phase34_source_schedule_trace(practice_id),
  UNIQUE(practice_id,review_token_id)
);

CREATE TRIGGER phase34_no_audit_update
BEFORE UPDATE ON phase34_publish_audit
BEGIN SELECT RAISE(ABORT, 'PUBLISH_AUDIT_IMMUTABLE'); END;

CREATE TRIGGER phase34_no_audit_delete
BEFORE DELETE ON phase34_publish_audit
BEGIN SELECT RAISE(ABORT, 'PUBLISH_AUDIT_IMMUTABLE'); END;

-- This standalone design cannot authorize publishing a schedule.
-- It is not a direct production endpoint, nor a patch to real D1 schema.
