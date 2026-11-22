-- Phase53 FRESH ephemeral Cloudflare D1 only. Not migrations, never existing D1.
-- Minimal members table shaped to approved new-app role/withdrawal contract.
-- This fixture is NOT a production schema or a Google Sheets migration.
CREATE TABLE members (
  member_id TEXT PRIMARY KEY NOT NULL,
  display_name TEXT NOT NULL,
  line_user_id TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL CHECK(active IN (0,1)),
  is_admin INTEGER NOT NULL CHECK(is_admin IN (0,1)),
  name_kana TEXT NOT NULL DEFAULT ''
);
CREATE TABLE p53_batch_probe (
  probe_id TEXT PRIMARY KEY NOT NULL,
  value INTEGER NOT NULL CHECK(value>=0)
);
