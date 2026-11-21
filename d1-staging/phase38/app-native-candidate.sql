-- Phase 38 APP-NATIVE CANDIDATE ONLY (2026-11-22).
-- Intentionally NOT in d1-staging/migrations/: no Cloudflare D1 auto-apply.
-- Run with 0001 + 0002 in a disposable SQLite :memory: database only.
-- NO Google source, historic opening-date inference or spreadsheet migration.
-- Existing 20-table skeleton is kept for comparison, not approved for cutover.
--
-- Bootstrap is a controlled lifecycle; presence of tables never grants admin.
-- A future Worker must validate real LINE identity + server-held one-time setup
-- authorization, audit atomically, and prevent final-admin removal.
CREATE TABLE IF NOT EXISTS app_setup_state (
  singleton_key TEXT PRIMARY KEY NOT NULL DEFAULT 'app'
    CHECK (singleton_key = 'app'),
  state TEXT NOT NULL CHECK (state IN ('admin_ready','ready')),
  bootstrap_admin_member_id TEXT NOT NULL,
  opening_row_id TEXT REFERENCES ledger_rows(row_id),
  generation INTEGER NOT NULL DEFAULT 1 CHECK (generation >= 1),
  operation_id TEXT NOT NULL UNIQUE,
  updated_at TEXT NOT NULL,
  CHECK (
    (state = 'admin_ready' AND opening_row_id IS NULL)
    OR (state = 'ready' AND opening_row_id IS NOT NULL)
  )
);
-- Historical original bootstrap member ID intentionally lacks a FK to members.
-- On withdrawal, current membership may be deleted while audit history remains.

-- New-app GAS scheduleRows_ rejects ANY repeated practice date.
CREATE UNIQUE INDEX IF NOT EXISTS ux_p38_practice_date
  ON practices(practice_date);

-- New-app balanceRecalc_ requires exactly one opening entry; the existence
-- requirement is enforced by the future initialization/ledger service.
CREATE UNIQUE INDEX IF NOT EXISTS ux_p38_one_opening
  ON ledger_rows(kind) WHERE kind = 'opening';

-- scheduleChange_ creates exactly one P-<practiceId> ledger entry on publication.
-- Worker must also check row_id, kind, date and practice_id agreement.
CREATE UNIQUE INDEX IF NOT EXISTS ux_p38_one_practice_ledger
  ON ledger_rows(practice_id)
  WHERE kind = 'practice' AND practice_id IS NOT NULL;

-- Explicit CASE order from GAS ledgerChronologyCompare_ (NOT alpha kind order).
CREATE INDEX IF NOT EXISTS ix_p38_ledger_business_order
  ON ledger_rows(
    ledger_date,
    CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1
              WHEN 'reimbursement' THEN 2 WHEN 'other' THEN 3 ELSE 5 END,
    row_id
  );

-- Specific access paths, not legacy sheet-column ordering.
CREATE INDEX IF NOT EXISTS ix_p38_registration_review
  ON registration_requests(status, requested_at_raw, request_id);
CREATE INDEX IF NOT EXISTS ix_p38_attendance_identity
  ON attendances(participant_id, practice_id);
CREATE INDEX IF NOT EXISTS ix_p38_visitor_own
  ON visitor_requests(requested_by_member_id, status, requested_at_raw);
CREATE INDEX IF NOT EXISTS ix_p38_match_ready_revision
  ON match_revision_chunks(practice_id, stage, revision_id, chunk_index);
