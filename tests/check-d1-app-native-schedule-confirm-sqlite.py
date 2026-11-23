"""Exercise the REAL app-native schedule.confirm SQL in a disposable SQLite memory DB.
No Worker/GAS/LINE/Cloudflare connection. No real data. Verify all-or-none
with candidate triggers, CAS, final audit assertion and protected balances.
"""
import json
import pathlib
import sqlite3
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
js = subprocess.check_output(
    ["node", "--input-type=module", "-e",
     "import {CONFIRM_LEDGER_SQL,CONFIRM_PRACTICE_SQL,CONFIRM_AUDIT_SQL} from "
     "'./d1-staging/app-native/schedule-confirm.mjs';"
     "console.log(JSON.stringify({ledger:CONFIRM_LEDGER_SQL,practice:CONFIRM_PRACTICE_SQL,audit:CONFIRM_AUDIT_SQL}));"],
    cwd=ROOT, text=True)
SQL = json.loads(js)
ADMIN = "M-SYN-admin"
SUB = "U" + "e"*32
ID = "PR-aaaaaaaa1234"
OP = "OP-confirm-000001"
TODAY = "2026-11-23"

def make_db(p_date="2026-11-24", other=False):
    db = sqlite3.connect(":memory:", isolation_level=None)
    db.execute("PRAGMA foreign_keys=ON")
    db.executescript((ROOT/"d1-staging/migrations/0002_business_skeleton.sql").read_text())
    db.executescript((ROOT/"d1-staging/phase38/app-native-candidate.sql").read_text())
    db.executescript((ROOT/"d1-staging/app-native/schedule-confirm-guards-candidate.sql").read_text())
    db.execute("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin)"
               "VALUES(?,?,?,1,1)", (ADMIN,"架空",SUB))
    db.execute("""INSERT INTO ledger_rows(row_id,ledger_date,label,
        income_yen,expense_yen,balance_yen,kind,status,version)
        VALUES('OPENING-SYN','2026-11-21','初期残高',0,0,1000,'opening','confirmed',1)""")
    db.execute("""INSERT INTO app_setup_state(singleton_key,state,
        bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at)
        VALUES('app','ready',?,'OPENING-SYN',2,'OP-bootstrap-0001','2026-11-21T00:00:00Z')""",(ADMIN,))
    if other:
        db.execute("""INSERT INTO ledger_rows(row_id,ledger_date,label,
        income_yen,expense_yen,balance_yen,kind,status,version)
        VALUES('R-SYN','2026-11-22','立替',0,200,800,'reimbursement','confirmed',1)""")
    db.execute("""INSERT INTO practices(practice_id,practice_date,place,
       start_time,end_time,hours,enabled,remark,version)
       VALUES(?,?,'架空体育館','09:00','12:00',3,0,'',1)""",(ID,p_date))
    return db

def snapshot(db):
    return (
        db.execute("SELECT practice_id,enabled,version,confirm_operation_id FROM practices ORDER BY practice_id").fetchall(),
        db.execute("SELECT row_id,ledger_date,balance_yen,kind,practice_id,publish_operation_id FROM ledger_rows ORDER BY row_id").fetchall(),
        db.execute("SELECT operation_id,operation,result_json FROM operation_audit ORDER BY operation_id").fetchall()
    )

def native_batch(db, pid=ID, op=OP, ver=1, actor=ADMIN, sub=SUB, today=TODAY,
                 fail_after=None):
    data = json.dumps({"requestHash":"a"*64, "expectedVersion":ver,
        "response":{"practiceId":pid,"action":"confirm","version":ver+1,"ledgerCreated":True}})
    db.execute("BEGIN IMMEDIATE")
    try:
        db.execute(SQL["ledger"],(actor,op,actor,sub,pid,ver,today))
        a = db.execute("SELECT changes()").fetchone()[0]
        if fail_after == 1: raise RuntimeError("synthetic interruption")
        db.execute(SQL["practice"],(op,pid,ver,actor,sub,op))
        b = db.execute("SELECT changes()").fetchone()[0]
        if fail_after == 2: raise RuntimeError("synthetic interruption")
        db.execute(SQL["audit"],(op,actor,"2026-11-23T15:00:00Z",pid,data))
        c = db.execute("SELECT changes()").fetchone()[0]
        if fail_after == 3: raise RuntimeError("synthetic interruption")
        db.commit()
        return a,b,c
    except BaseException:
        db.rollback()
        raise

def rejects_without_mutation(db, **kw):
    before=snapshot(db)
    try:
        native_batch(db,**kw)
    except (sqlite3.DatabaseError,RuntimeError):
        pass
    else:
        raise AssertionError("confirm must fail/rollback")
    assert snapshot(db)==before, "ledger/practice/audit must roll back together"

# Fully atomic, with a preceding confirmed expense; the publication is zero yen,
# so existing finalized balance 800 remains unchanged.
db = make_db(other=True)
result=native_batch(db)
assert result==(1,1,1), result
p = db.execute("SELECT enabled,version,confirm_operation_id FROM practices WHERE practice_id=?",(ID,)).fetchone()
assert p==(1,2,OP), p
l = db.execute("SELECT row_id,balance_yen,kind,status,publish_operation_id FROM ledger_rows WHERE practice_id=?",(ID,)).fetchone()
assert l==("P-"+ID,800,"practice","open",OP), l
assert db.execute("SELECT balance_yen FROM ledger_rows WHERE row_id='R-SYN'").fetchone()[0]==800
assert db.execute("SELECT COUNT(*) FROM operation_audit WHERE operation='schedule.confirm'").fetchone()[0]==1
rejects_without_mutation(db, op="OP-another-00002")
rejects_without_mutation(db)
# Immutable audit and direct bypass are rejected.
for statement in [
    "UPDATE operation_audit SET result_json='{}' WHERE operation='schedule.confirm'",
    "DELETE FROM operation_audit WHERE operation='schedule.confirm'",
]:
    try:
        db.execute(statement)
        raise AssertionError("immutable audit bypass")
    except sqlite3.IntegrityError:
        pass

# Directly setting enabled without a matching P-ledger/operation must fail.
db = make_db()
try:
    db.execute("UPDATE practices SET enabled=1,version=2,confirm_operation_id=? WHERE practice_id=?",(OP,ID))
    raise AssertionError("unbacked publish")
except sqlite3.IntegrityError:
    pass
try:
    db.execute("""INSERT INTO practices(practice_id,practice_date,place,
     start_time,end_time,hours,enabled,remark,version)
     VALUES('PR-new1234567','2026-11-27','架空体育館','09:00','12:00',3,1,'',1)""")
    raise AssertionError("publish-on-create")
except sqlite3.IntegrityError:
    pass

for n in (1,2,3):
    db=make_db(other=True)
    rejects_without_mutation(db,fail_after=n)
db=make_db(other=True)
rejects_without_mutation(db,ver=999)
rejects_without_mutation(db,actor="M-nonadmin")
rejects_without_mutation(db,sub="U"+"a"*32)
rejects_without_mutation(db,today="2026-11-25")
db=make_db(other=True)
db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
rejects_without_mutation(db)
db=make_db(other=True)
db.execute("UPDATE app_setup_state SET state='admin_ready',opening_row_id=NULL WHERE singleton_key='app'")
rejects_without_mutation(db)
db=make_db(other=True)
db.execute("UPDATE ledger_rows SET balance_yen=801 WHERE row_id='R-SYN'")
rejects_without_mutation(db)
db=make_db(other=True)
db.execute("""INSERT INTO ledger_rows(row_id,ledger_date,label,
 income_yen,expense_yen,balance_yen,kind,status,version)
 VALUES('LATER-SYN','2026-12-01','確定済',0,0,800,'other','confirmed',1)""")
rejects_without_mutation(db)
db=make_db(other=True)
db.execute("""INSERT INTO ledger_rows(row_id,ledger_date,label,
 income_yen,expense_yen,balance_yen,kind,practice_id,status,version)
 VALUES(?,?,'架空体育館',0,0,800,'practice',?,'open',1)""",
           ("P-"+ID,"2026-11-24",ID))
rejects_without_mutation(db)
print("APP_NATIVE schedule.confirm real SQL: atomic P-ledger/CAS/audit & rollback PASS (SQLite memory only)")
