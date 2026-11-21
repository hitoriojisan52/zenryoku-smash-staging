-- Phase35: candidate OFFLINE-ONLY DDL for SQLite :memory: tests.
-- NOT an executable Cloudflare D1 schema migration; no remote deployment.
-- The legacy source opening row 2 has NO source transaction date. The user
-- approved using the first real dated ledger transaction as the TECHNICAL
-- D1 ledger_date anchor, preserving the source label/balance and provenance.
-- Source column B hours and I cash confirmation remain UNMAPPED pending
-- a separate business decision; never silently discard them on a real import.
CREATE TABLE phase35_opening_source_trace (
  opening_row_id TEXT PRIMARY KEY NOT NULL,
  source_sheet TEXT NOT NULL CHECK(source_sheet='全体収支管理表'),
  source_row INTEGER NOT NULL CHECK(source_row=2),
  first_dated_source_row INTEGER NOT NULL CHECK(first_dated_source_row>=3),
  source_opening_date_observed INTEGER NOT NULL CHECK(source_opening_date_observed=0),
  derived_date_basis TEXT NOT NULL CHECK(derived_date_basis='FIRST_DATED_EFFECTIVE_LEDGER_ROW'),
  technical_ledger_date TEXT NOT NULL,
  import_batch_id TEXT NOT NULL,
  FOREIGN KEY(opening_row_id) REFERENCES ledger_rows(row_id),
  UNIQUE(import_batch_id,source_row)
);
CREATE TRIGGER phase35_no_opening_source_update
BEFORE UPDATE ON phase35_opening_source_trace
BEGIN SELECT RAISE(ABORT,'UNDATED_SOURCE_PROVENANCE_IMMUTABLE'); END;
CREATE TRIGGER phase35_no_opening_source_delete
BEFORE DELETE ON phase35_opening_source_trace
BEGIN SELECT RAISE(ABORT,'UNDATED_SOURCE_PROVENANCE_IMMUTABLE'); END;
-- Real migration must additionally verify technical_ledger_date equals the
-- first DATED source row, the source physical order, final confirmed balances,
-- approved kind/row IDs, and source B/I retention; SQL alone cannot do it.
