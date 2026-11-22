-- Phase93 synthetic-only ephemeral D1 schema. NEVER run on either original D1.
-- All tables are prefixed z_p93_; no original data, no LINE, no real finances.
CREATE TABLE z_p93_practice (
 practice_id TEXT PRIMARY KEY NOT NULL CHECK(practice_id LIKE 'SYN-P93-%'),
 day TEXT NOT NULL,
 place TEXT NOT NULL CHECK(place LIKE 'SYN-%'),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1),
 release_operation TEXT,
 release_actor TEXT
);
CREATE TABLE z_p93_ledger (
 row_id TEXT PRIMARY KEY NOT NULL CHECK(row_id LIKE 'SYN-%' OR row_id LIKE 'P-SYN-%'),
 day TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('opening','practice','other')),
 income_yen INTEGER NOT NULL DEFAULT 0 CHECK(income_yen>=0),
 expense_yen INTEGER NOT NULL DEFAULT 0 CHECK(expense_yen>=0),
 balance_yen INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('open','confirmed')),
 practice_id TEXT UNIQUE
);
CREATE TABLE z_p93_audit (
 operation_id TEXT PRIMARY KEY NOT NULL CHECK(operation_id LIKE 'SYN-P93-%'),
 practice_id TEXT NOT NULL,
 actor TEXT NOT NULL CHECK(actor IN ('SYN-SCHEDULER','SYN-ADMIN')),
 action TEXT NOT NULL CHECK(action='publish')
);
CREATE TABLE z_p93_tick (
 tick_id TEXT PRIMARY KEY NOT NULL CHECK(tick_id LIKE 'SYN-P93-%'),
 day TEXT NOT NULL,
 applied INTEGER NOT NULL,
 blocked INTEGER NOT NULL,
 source TEXT NOT NULL CHECK(source='scheduled')
);
CREATE TRIGGER z_p93_block_later_confirmed BEFORE UPDATE OF enabled
ON z_p93_practice WHEN NEW.enabled=1 AND OLD.enabled=0
BEGIN
 SELECT CASE WHEN EXISTS(
  SELECT 1 FROM z_p93_ledger WHERE kind!='opening'
    AND status='confirmed' AND day>NEW.day
 ) THEN RAISE(ABORT,'SYN_LATER_FINANCE_CONFIRMED') END;
END;
CREATE TRIGGER z_p93_after_publish AFTER UPDATE OF enabled
ON z_p93_practice WHEN NEW.enabled=1 AND OLD.enabled=0
BEGIN
 INSERT INTO z_p93_ledger(
   row_id,day,kind,income_yen,expense_yen,balance_yen,status,practice_id
 ) VALUES('P-'||NEW.practice_id,NEW.day,'practice',0,0,
   (SELECT balance_yen FROM z_p93_ledger WHERE kind='opening'), 'open',NEW.practice_id);
 INSERT INTO z_p93_audit(operation_id,practice_id,actor,action)
 VALUES(NEW.release_operation,NEW.practice_id,NEW.release_actor,'publish');
END;
CREATE TRIGGER z_p93_reject_audit BEFORE INSERT ON z_p93_audit
WHEN NEW.operation_id LIKE '%-FAIL'
BEGIN SELECT RAISE(ABORT,'SYN_AUDIT_ABORT'); END;
