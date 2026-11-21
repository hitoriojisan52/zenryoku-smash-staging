#!/usr/bin/env python3
"""Phase39 real SQLite/transaction proof, fictional data only; NO D1/LINE I/O."""
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
db = sqlite3.connect(":memory:", isolation_level=None)
db.execute("PRAGMA foreign_keys=ON")
for path in (
    "d1-staging/migrations/0001_bootstrap_probe.sql",
    "d1-staging/migrations/0002_business_skeleton.sql",
    "d1-staging/phase38/app-native-candidate.sql",
    "d1-staging/phase39/initialization-guards-candidate.sql",
):
    db.executescript((ROOT / path).read_text(encoding="utf8"))
assert db.execute("SELECT count(*) FROM members").fetchone()[0] == 0
assert db.execute("SELECT count(*) FROM app_setup_state").fetchone()[0] == 0
assert db.execute("SELECT count(*) FROM ledger_rows").fetchone()[0] == 0

def tx(actions, should_fail=False):
    db.execute("BEGIN")
    error = None
    try:
        for stmt, args in actions:
            db.execute(stmt, args)
        db.execute("COMMIT")
    except sqlite3.IntegrityError as exc:
        error = str(exc)
        db.execute("ROLLBACK")
    assert bool(error) == should_fail, (error, actions)
    return error

admin_insert = """INSERT INTO members
 (member_id,display_name,line_user_id,active,is_admin,name_kana)
 VALUES(?,?,?,1,1,?)"""
state_insert = """INSERT INTO app_setup_state
 (singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at)
 VALUES('app','admin_ready',?,1,?,?)"""
audit_insert = """INSERT INTO operation_audit
 (operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json)
 VALUES(?,?,?,?,?,?)"""
opening_insert = """INSERT INTO ledger_rows
 (row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version,created_by_member_id)
 VALUES(?,?,'初期残高',0,0,?,'opening','confirmed',1,?)"""
ready_update = """UPDATE app_setup_state SET state='ready',
 opening_row_id=?,generation=generation+1,operation_id=?,updated_at=?
 WHERE singleton_key='app' AND state='admin_ready'
   AND generation=? AND EXISTS (SELECT 1 FROM members
   WHERE member_id=? AND active=1 AND is_admin=1)"""
ts = "2027-04-01T00:00:00.000Z"
actor = "M-FICTIONAL-ONLY"
op_admin = "OP-FICTIONAL-ADMIN"
op_open = "OP-FICTIONAL-OPENING"

def audit(op, member, op_id, target):
    return (audit_insert,(op_id,op,member,ts,target,'{"requestHash":"fictional","response":{"state":"ok"}}'))

def first_admin(member=actor, op=op_admin):
    return [
        (admin_insert,(member,"架空管理者","U"+"a"*32,"カクウ")),
        (state_insert,(member,op,ts)),
        audit("setup.admin",member,op,"app"),
    ]

# A forged direct setup record cannot mint an admin without members/audit checks.
tx([(state_insert,(actor,op_admin,ts))],should_fail=True)
# A single unrelated record in any business domain makes initial setup unsafe.
tx([("INSERT INTO duty_teams(team_id,team_name,active) VALUES('T-OLD','fixture',1)",())])
tx(first_admin(),should_fail=True)
assert db.execute("SELECT count(*) FROM members").fetchone()[0] == 0
tx([("DELETE FROM duty_teams WHERE team_id='T-OLD'",())])
tx(first_admin())
assert db.execute("SELECT state,generation FROM app_setup_state").fetchone() == ("admin_ready",1)
assert db.execute("SELECT count(*) FROM operation_audit").fetchone()[0] == 1

# A second bootstrap, even using a different operation ID, is atomic rollback.
tx([(admin_insert,("M-INJECTED","偽","U"+"b"*32,"")),
    (state_insert,("M-INJECTED","OP-SECOND-BOOTSTRAP",ts)),
    audit("setup.admin","M-INJECTED","OP-SECOND-BOOTSTRAP","app")],should_fail=True)
assert db.execute("SELECT count(*) FROM members").fetchone()[0] == 1
assert db.execute("SELECT count(*) FROM operation_audit").fetchone()[0] == 1

# Last active admin protection applies to demotion, suspension, physical delete.
for sql in (
    "UPDATE members SET is_admin=0 WHERE member_id=?",
    "UPDATE members SET active=0 WHERE member_id=?",
    "DELETE FROM members WHERE member_id=?",
):
    tx([(sql,(actor,))],should_fail=True)
assert db.execute("SELECT active,is_admin FROM members").fetchone() == (1,1)

# CAS failure 409 must not leak an opening row or create a false-success audit.
def opening(row, amount, expected, op):
    return [
        (opening_insert,(row,"2027-04-01",amount,actor)),
        (ready_update,(row,op,ts,expected,actor)),
        audit("setup.opening",actor,op,row),
    ]

tx(opening("OPENING-STALE",12000,999,"OP-STALE-GENERATION"),should_fail=True)
assert db.execute("SELECT count(*) FROM ledger_rows").fetchone()[0] == 0
assert db.execute("SELECT state,generation FROM app_setup_state").fetchone() == ("admin_ready",1)

# Fail at the LAST audit statement: DB.batch/SQLite transaction rolls back all.
tx(opening("OPENING-ROLLBACK",12000,1,op_admin),should_fail=True)
assert db.execute("SELECT count(*) FROM ledger_rows").fetchone()[0] == 0
assert db.execute("SELECT state,generation FROM app_setup_state").fetchone() == ("admin_ready",1)

# Initial zero requires explicit input, valid database value; no auto INSERT.
tx(opening("OPENING-EXPLICIT-ZERO",0,1,op_open))
assert db.execute("SELECT state,generation,opening_row_id FROM app_setup_state").fetchone() == (
    "ready",2,"OPENING-EXPLICIT-ZERO"
)
assert db.execute("SELECT balance_yen FROM ledger_rows").fetchone()[0] == 0
assert db.execute("SELECT count(*) FROM operation_audit").fetchone()[0] == 2

# No second opening, no rollback to admin_ready, no reusing operationId.
tx(opening("OPENING-SECOND",500,2,"OP-SECOND-OPENING"),should_fail=True)
tx([("UPDATE app_setup_state SET state='admin_ready',opening_row_id=NULL WHERE singleton_key='app'",())],
   should_fail=True)
tx([("DELETE FROM app_setup_state",())],should_fail=True)
assert db.execute("SELECT count(*) FROM ledger_rows WHERE kind='opening'").fetchone()[0] == 1
assert db.execute("SELECT count(*) FROM operation_audit").fetchone()[0] == 2
tx([("UPDATE ledger_rows SET balance_yen=999 WHERE kind='opening'",())],should_fail=True)
tx([("DELETE FROM ledger_rows WHERE kind='opening'",())],should_fail=True)
tx([("DELETE FROM operation_audit WHERE operation='setup.admin'",())],should_fail=True)
tx([("UPDATE operation_audit SET result_json='{}' WHERE operation='setup.opening'",())],
   should_fail=True)

# Another authorized admin can be deleted, but never the final active admin.
tx([(admin_insert,("M-FICTIONAL-SECOND","架空2","U"+"c"*32,""))])
tx([("DELETE FROM members WHERE member_id=?",("M-FICTIONAL-SECOND",))])
tx([("DELETE FROM members WHERE member_id=?",(actor,))],should_fail=True)

# Business chronology remains independent and negative ongoing balances possible.
tx([("""INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,
 balance_yen,kind,status,version) VALUES('R-TEST','2027-04-02','架空支出',0,400,-400,
 'reimbursement','open',1)""",())])
rows = list(db.execute("""SELECT row_id FROM ledger_rows ORDER BY ledger_date,
 CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1
 WHEN 'reimbursement' THEN 2 WHEN 'other' THEN 3 ELSE 5 END,row_id"""))
assert rows == [("OPENING-EXPLICIT-ZERO",),("R-TEST",)]
assert db.execute("SELECT balance_yen FROM ledger_rows WHERE row_id='R-TEST'").fetchone()[0] == -400

# Check forbidden production deployment paths and no inherited import parser.
assert not (ROOT / "d1-staging/migrations/0003_app_native.sql").exists()
for path in ("d1-staging/phase39/initialization-api.mjs",
             "d1-staging/phase39/initialization-guards-candidate.sql"):
    text = (ROOT / path).read_text()
    assert "sheets.googleapis" not in text and "SPREADSHEET_ID" not in text
    assert "fetchGasOnce" not in text
print("PASS phase39 SQLite: empty bootstrap, atomic admin/opening, CAS rollback, "
      "audit failure rollback, last-admin guard, explicit 0, chronology, no live migration")
