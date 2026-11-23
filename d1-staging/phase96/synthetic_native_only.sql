-- Phase96: exclusively SYN records in NEW run-ID D1s, never business schema.
-- Every D1 DDL executed ONLY with the newly created D1's exact UUID.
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
CREATE TABLE p96_race_probe (
 probe_id TEXT PRIMARY KEY NOT NULL CHECK(probe_id='SYN-P96-RACE'),
 winners INTEGER NOT NULL CHECK(winners=1),
 attempts INTEGER NOT NULL CHECK(attempts=8)
);
CREATE TRIGGER p96_reject_fault_audit BEFORE INSERT ON p93_audit
WHEN NEW.practice_id='SYN-P93-P96-FAULT'
BEGIN
 SELECT RAISE(ABORT,'SYN_P96_AUDIT_FAULT');
END;
