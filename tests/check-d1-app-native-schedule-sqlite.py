"""App-native SQL against actual candidate 20-table + fresh-start schema.
In-memory SQLite only. No remote D1, old Sheets, GAS, LINE, or real user data.
"""
import json
import pathlib
import re
import sqlite3
import subprocess

root = pathlib.Path(__file__).resolve().parent.parent
module = (root / "d1-staging/app-native/schedule-read.mjs").read_text()
m = re.search(r"const SCHEDULE_SQL = \x60([\s\S]*?)\x60;", module)
assert m, "read SQL must remain a fixed prepared statement"
read_sql = m.group(1)
exports = subprocess.check_output(
    ["node", "--input-type=module", "-e",
     "import {SCHEDULE_ADD_SQL,SCHEDULE_ADD_AUDIT_SQL} from "
     "'./d1-staging/app-native/schedule-add.mjs';"
     "console.log(JSON.stringify({add:SCHEDULE_ADD_SQL,audit:SCHEDULE_ADD_AUDIT_SQL}));"],
    cwd=root, text=True)
sql = json.loads(exports)
db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.executescript((root / "d1-staging/migrations/0002_business_skeleton.sql").read_text())
db.executescript((root / "d1-staging/phase38/app-native-candidate.sql").read_text())
subject = "U" + "b" * 32
db.execute("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana)"
           "VALUES(?,?,?,1,1,?)", ("M-admin", "架空", subject, "カクウ"))
db.execute("""INSERT INTO ledger_rows
(row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version)
VALUES('OPENING-SYN','2026-11-24','初期残高',0,0,0,'opening','confirmed',1)""")
db.execute("""INSERT INTO app_setup_state
(singleton_key,state,bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at)
VALUES('app','ready','M-admin','OPENING-SYN',2,'OP-bootstrapped','2026-11-24T00:00:00Z')""")
db.commit()

def add_row(pid, date, opid):
    return (
        (pid, date, "架空体育館", "09:00", "12:00", 3, "", "M-admin", subject),
        (opid, "M-admin", "2026-11-24T00:00:00Z", pid,
         json.dumps({"requestHash":"a"*64,"response":{"practiceId":pid,"action":"add","version":1}}),
         pid, date, "M-admin"),
    )

def batch_test(pid, date, opid):
    insert, audit = add_row(pid, date, opid)
    db.execute("BEGIN")
    try:
        first = db.execute(sql["add"], insert)
        second = db.execute(sql["audit"], audit)
        result = (first.rowcount, second.rowcount)
        db.commit()
        return result
    except BaseException:
        db.rollback()
        raise

assert batch_test("PR-aaaaaaaa001", "2026-11-24", "OP-created-001") == (1, 1)
assert db.execute("SELECT enabled,version FROM practices WHERE practice_id='PR-aaaaaaaa001'").fetchone() == (0, 1)
assert db.execute("SELECT COUNT(*) FROM operation_audit WHERE operation='schedule.add'").fetchone()[0] == 1
try:
    batch_test("PR-aaaaaaaa002", "2026-11-24", "OP-created-002")
    raise AssertionError("same-day duplicate must reject")
except sqlite3.IntegrityError:
    pass
assert db.execute("SELECT COUNT(*) FROM practices").fetchone()[0] == 1
assert db.execute("SELECT COUNT(*) FROM operation_audit WHERE operation='schedule.add'").fetchone()[0] == 1
try:
    batch_test("PR-aaaaaaaa003", "2026-11-25", "OP-created-001")
    raise AssertionError("duplicate operationId must rollback practice insertion")
except sqlite3.IntegrityError:
    pass
assert db.execute("SELECT COUNT(*) FROM practices").fetchone()[0] == 1

# Missing/invalid admin authority inserts neither row nor audit, even if caller
# passes an apparently valid ID. This is rechecked inside EACH SQL statement.
db.execute("UPDATE members SET is_admin=0 WHERE member_id='M-admin'")
db.commit()
assert batch_test("PR-aaaaaaaa004", "2026-11-26", "OP-created-004") == (0, 0)
assert db.execute("SELECT COUNT(*) FROM practices").fetchone()[0] == 1
db.execute("UPDATE members SET is_admin=1 WHERE member_id='M-admin'")
db.commit()
db.execute("UPDATE app_setup_state SET state='admin_ready',opening_row_id=NULL WHERE singleton_key='app'")
db.commit()
assert batch_test("PR-aaaaaaaa005", "2026-11-27", "OP-created-005") == (0, 0)
db.execute("UPDATE app_setup_state SET state='ready',opening_row_id='OPENING-SYN' WHERE singleton_key='app'")
db.commit()

# Read route: authenticated active member sees both eligible and unpublished
# upcoming schedules; it never accepts a client-supplied role or date.
db.execute("""INSERT INTO practices
(practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version)
VALUES('PR-aaaaaaaa006','2026-12-01','架空体育館','09:00','12:00',3,1,'',1)""")
db.commit()
rows = db.execute(read_sql, ("2026-11-24", subject)).fetchall()
assert [(r[0], r[6]) for r in rows] == [
    ("PR-aaaaaaaa001", 0), ("PR-aaaaaaaa006", 1)]
assert not db.execute(read_sql, ("2026-11-24", "U" + "d"*32)).fetchall()
db.execute("UPDATE members SET active=0 WHERE member_id='M-admin'")
assert not db.execute(read_sql, ("2026-11-24", subject)).fetchall()
assert db.execute(read_sql, ("2027-01-01", subject)).fetchall() == []
print("APP_NATIVE schedule D1 native-shaped SQL on in-memory SQLite PASS; no remote D1")
