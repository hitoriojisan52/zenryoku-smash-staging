-- Phase93 exclusively SYN synthetic records in freshly created run-ID D1s.
-- NOT 0002 business migration; no copied old Google/Sheets/form data.
CREATE TABLE p93_practices (
 practice_id TEXT PRIMARY KEY NOT NULL,
 practice_date TEXT NOT NULL,
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=0)
);
CREATE TABLE p93_ledger (
 row_id TEXT PRIMARY KEY NOT NULL,
 practice_id TEXT UNIQUE,
 ledger_date TEXT NOT NULL,
 balance_yen INTEGER NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('opening','practice','other')),
 status TEXT NOT NULL CHECK(status IN ('open','confirmed'))
);
CREATE TABLE p93_audit (
 operation_id TEXT PRIMARY KEY NOT NULL,
 practice_id TEXT NOT NULL,
 mode TEXT NOT NULL CHECK(mode IN ('manual','auto')),
 actor TEXT NOT NULL
);
CREATE TABLE p93_guard (
 operation_id TEXT PRIMARY KEY NOT NULL,
 changed INTEGER NOT NULL CHECK(changed=1)
);
