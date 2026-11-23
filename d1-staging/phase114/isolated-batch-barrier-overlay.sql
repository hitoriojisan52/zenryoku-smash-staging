-- Phase114: UNAPPLIED SYNTHETIC SQLite/D1-looking batch fixture only.
-- NEVER execute on Cloudflare D1, an existing business DB, Google Sheets,
-- or a production/LINE-connected Worker.
PRAGMA foreign_keys=ON;
CREATE TABLE p114_fixture_identity (
  singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton=1),
  marker TEXT NOT NULL CHECK(marker='SYN_PHASE114_DISPOSABLE'),
  run_id TEXT NOT NULL UNIQUE CHECK(length(run_id) BETWEEN 12 AND 80)
);
-- Each SQL batch must INSERT ... changes() immediately after its own
-- conditional UPDATE; CHECK(1) aborts and rolls back the whole sequence.
-- Existing Phase113's Python callbacks are NOT a Cloudflare D1 transaction.
CREATE TABLE p114_cas_barriers (
  operation_id TEXT NOT NULL CHECK(length(operation_id) BETWEEN 12 AND 80),
  step TEXT NOT NULL CHECK(step IN ('state','grant','session','registry')),
  changed_count INTEGER NOT NULL CHECK(changed_count=1),
  PRIMARY KEY(operation_id,step)
);
