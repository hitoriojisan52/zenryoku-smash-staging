#!/usr/bin/env python3
"""Phase28 entirely fictional SQLite :memory: exception masking/erasure tests.

Never open/read actual Google files, Cloudflare D1, credentials or original PII.
The real business-side verified administrator/subject approval isn't implemented:
we only simulate the CASE rows admitted by a later backend authorization layer.
"""
import json
import sqlite3
from pathlib import Path

ROOT=Path(__file__).resolve().parent.parent
db=sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.execute("PRAGMA recursive_triggers=OFF")
db.executescript((ROOT/"d1-staging/migrations/0002_business_skeleton.sql").read_text())
db.executescript((ROOT/"d1-staging/analysis/phase28-exception-pii-vault-offline.sql").read_text())

db.execute(
    "INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled)"
    " VALUES('PR-FICTIONAL','2099-11-22','Made Up Gym','12:00','13:00',1,1)"
)
db.execute(
    "INSERT INTO attendances(practice_id,participant_id,display_name,category,attending)"
    " VALUES('PR-FICTIONAL','PARTICIPANT-FICTIONAL-01','Fictional Athlete','member',1)"
)
# Same mail address is shared by separate fictional people; it is never a
# safe identifier for selecting who should be erased.
records=[
    ("SYNTHETIC-A001",2,["2099/11/22 09:00","shared@example.invalid","2099/11/23",
        "Fictional Alpha","参加","メンバー","fictional memo A"]),
    ("SYNTHETIC-A001",3,["2099/11/22 09:01","shared@example.invalid","2099/11/23",
        "Fictional Beta","参加","ビジター","fictional memo B"]),
    ("SYNTHETIC-A001",4,["2099/11/22 09:02","shared@example.invalid","2099/11/23",
        "Fictional Alpha","欠席","メンバー","fictional correction"]),
    ("SYNTHETIC-A002",2,["2099/11/22 09:00","shared@example.invalid","2099/11/23",
        "Fictional Alpha","参加","メンバー","fictional memo A"]),
    ("SYNTHETIC-A002",3,["2099/11/22 09:01","shared@example.invalid","2099/11/23",
        "Fictional Beta","参加","ビジター","fictional memo B"]),
]
for snapshot,row,cells in records:
    db.execute(
        "INSERT INTO phase28_synthetic_source_index "
        "(snapshot_id,source_row_number,source_role,captured_at_utc,column_count) "
        "VALUES (?,?,'management-13-tabs','2099-11-22T01:00:00Z',7)",(snapshot,row)
    )
    db.execute(
        "INSERT INTO phase28_synthetic_private_vault "
        "(snapshot_id,source_row_number,displayed_cells_json) VALUES(?,?,?)",
        (snapshot,row,json.dumps(cells,ensure_ascii=False,separators=(',',':')))
    )
db.commit()

def payload(snapshot,row):
    result=db.execute(
        "SELECT privacy_state,displayed_cells_json,last_case_id,version "
        "FROM phase28_synthetic_private_vault "
        "WHERE snapshot_id=? AND source_row_number=?",(snapshot,row)
    ).fetchone()
    assert result
    return (result[0],json.loads(result[1]) if result[1] else None,result[2],result[3])

def forbidden(sql,args=()):
    try:
        db.execute(sql,args)
    except sqlite3.IntegrityError:
        return
    raise AssertionError("Unexpected SQL mutation accepted: "+sql[:95])

# A direct UPDATE/DELETE/REPLACE or a fabricated unattested case must fail.
forbidden(
    "UPDATE phase28_synthetic_private_vault SET privacy_state='erased',"
    "displayed_cells_json=NULL,version=version+1 WHERE source_row_number=2"
)
forbidden("DELETE FROM phase28_synthetic_private_vault")
forbidden(
    "INSERT OR REPLACE INTO phase28_synthetic_private_vault "
    "(snapshot_id,source_row_number,displayed_cells_json) VALUES (?,?,?)",
    ("SYNTHETIC-A001",2,json.dumps(records[0][2]))
)
forbidden(
    "INSERT OR IGNORE INTO phase28_synthetic_private_vault "
    "(snapshot_id,source_row_number,displayed_cells_json) VALUES (?,?,?)",
    ("SYNTHETIC-A001",2,json.dumps(records[0][2]))
)
forbidden("DELETE FROM phase28_synthetic_source_index")
forbidden(
    "INSERT INTO phase28_synthetic_source_index "
    "(snapshot_id,source_row_number,source_role,captured_at_utc,column_count) "
    "VALUES ('SYNTHETIC-INVALID',2,'historical-3-tabs-readonly','2099',7)"
)
assert payload("SYNTHETIC-A001",2)[0]=="original"
db.rollback()  # failed DML may still open a sqlite3 implicit transaction

def approve_case(case_id,action,targets,audit_id,actor="MEMBER-FICTIONAL-ADMIN1"):
    db.execute(
        "INSERT INTO phase28_synthetic_exception_cases "
        "(case_id,action,requested_by_identity_verified,subject_scope_verified,"
        "retention_hold_reviewed,legal_or_accounting_hold,admin_member_id,approved) "
        "VALUES(?,?,1,1,1,0,?,1)",(case_id,action,actor)
    )
    for snapshot,row in targets:
        db.execute(
            "INSERT INTO phase28_synthetic_case_targets "
            "(case_id,snapshot_id,source_row_number) VALUES(?,?,?)",
            (case_id,snapshot,row)
        )
    db.execute(
        "INSERT INTO phase28_synthetic_exception_audit "
        "(event_id,case_id,event_kind,admin_member_id,authorized_at_utc)"
        " VALUES(?,?,'history.exception.authorized',?,'2099-11-22T02:00:00Z')",
        (audit_id,case_id,actor)
    )

def change(snapshot,row,action,case):
    state,old,_,version=payload(snapshot,row)
    if action=="mask":
        assert state=="original"
        newcells=[None,None,old[2],None,old[4],old[5],None]
    else:
        newcells=None
    db.execute(
        "UPDATE phase28_synthetic_private_vault "
        "SET privacy_state=?,displayed_cells_json=?,last_case_id=?,version=? "
        "WHERE snapshot_id=? AND source_row_number=?",
        (("masked" if action=="mask" else "erased"),
         json.dumps(newcells,ensure_ascii=False,separators=(',',':')) if newcells is not None else None,
         case,version+1,snapshot,row)
    )

# A mask selectively destroys direct identity from a specific physical
# source row while preserving only date, attendance and category. It is NOT
# asserted to achieve full anonymization (combinations can still identify).
db.execute("BEGIN IMMEDIATE")
approve_case("CASE-SYNTHETIC-MASK1","mask",[("SYNTHETIC-A001",2)],
             "AUDIT-SYNTHETIC-MASK1")
change("SYNTHETIC-A001",2,"mask","CASE-SYNTHETIC-MASK1")
db.commit()
mask=payload("SYNTHETIC-A001",2)
assert mask[0]=="masked"
assert mask[1]==[None,None,"2099/11/23",None,"参加","メンバー",None]
assert mask[2]=="CASE-SYNTHETIC-MASK1" and mask[3]==1
assert payload("SYNTHETIC-A001",3)[1][3]=="Fictional Beta"

# Erase 2 specified Alpha rows in snapshot A001, and one in A002,
# but *never* the Beta record with the same shared email. No email search.
approved=[
    ("SYNTHETIC-A001",2),("SYNTHETIC-A001",4),("SYNTHETIC-A002",2)
]
db.execute("BEGIN IMMEDIATE")
approve_case("CASE-SYNTHETIC-ERASE1","erase",approved,"AUDIT-SYNTHETIC-ERASE1")
for target in approved:
    change(*target,"erase","CASE-SYNTHETIC-ERASE1")
db.commit()
for target in approved:
    item=payload(*target)
    assert item[0]=="erased" and item[1] is None
assert payload("SYNTHETIC-A001",3)[1][3]=="Fictional Beta"
assert payload("SYNTHETIC-A002",3)[1][3]=="Fictional Beta"
assert db.execute("SELECT COUNT(*) FROM phase28_synthetic_source_index").fetchone()[0]==5
assert db.execute("SELECT COUNT(*) FROM phase28_synthetic_private_vault").fetchone()[0]==5

# Once erased, repeated application with even the already-approved case is
# rejected, and an attacker cannot recover source payload through UPDATE.
forbidden(
    "UPDATE phase28_synthetic_private_vault "
    "SET privacy_state='original',displayed_cells_json=?,last_case_id=NULL,version=0 "
    "WHERE snapshot_id='SYNTHETIC-A001' AND source_row_number=2",
    (json.dumps(records[0][2]),)
)

forbidden(
    "UPDATE phase28_synthetic_private_vault "
    "SET last_case_id='CASE-SYNTHETIC-ERASE1',version=version+1 "
    "WHERE snapshot_id='SYNTHETIC-A001' AND source_row_number=2"
)
db.rollback()

# A case that names a *different* target can't modify a non-target record,
# even if that record has the same email.
db.execute("BEGIN IMMEDIATE")
approve_case("CASE-SYNTHETIC-MASK2","mask",[("SYNTHETIC-A002",3)],
             "AUDIT-SYNTHETIC-MASK2")
forbidden(
    "UPDATE phase28_synthetic_private_vault "
    "SET privacy_state='erased',displayed_cells_json=NULL,"
    "last_case_id='CASE-SYNTHETIC-MASK2',version=version+1 "
    "WHERE snapshot_id='SYNTHETIC-A001' AND source_row_number=3"
)
db.rollback()

# Simulate a duplicate audit-ID causing a crash. Entire transaction, including
# approved case/targets and any other vault updates, MUST roll back.
before=payload("SYNTHETIC-A001",3)
db.execute("BEGIN IMMEDIATE")
try:
    approve_case("CASE-SYNTHETIC-FAIL1","erase",[("SYNTHETIC-A001",3)],
                 "AUDIT-SYNTHETIC-MASK1")  # already taken
except sqlite3.IntegrityError:
    db.rollback()
else:
    raise AssertionError("duplicate audit ID unexpectedly accepted")
assert payload("SYNTHETIC-A001",3)==before
assert db.execute(
    "SELECT COUNT(*) FROM phase28_synthetic_exception_cases "
    "WHERE case_id='CASE-SYNTHETIC-FAIL1'"
).fetchone()[0]==0

# Approved case plus audit may not modify a different row outside targets.
# Malformed short-circuit UPDATEs must not succeed.
forbidden("UPDATE phase28_synthetic_exception_cases SET approved=0")
forbidden("DELETE FROM phase28_synthetic_exception_cases")
forbidden("UPDATE phase28_synthetic_exception_audit SET admin_member_id='TEST'")
forbidden("DELETE FROM phase28_synthetic_exception_audit")
assert db.execute("SELECT COUNT(*) FROM phase28_synthetic_exception_audit").fetchone()[0]==2
assert db.execute("SELECT COUNT(*) FROM practices").fetchone()[0]==1
assert db.execute("SELECT COUNT(*) FROM attendances").fetchone()[0]==1
assert db.execute("SELECT COUNT(*) FROM payments").fetchone()[0]==0
assert db.execute("SELECT COUNT(*) FROM ledger_rows").fetchone()[0]==0
cols={x[1] for x in db.execute("PRAGMA table_info(phase28_synthetic_exception_audit)")}
assert all(s not in cols for s in ("email","name","memo","line_user_id","payload","token"))
assert db.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
print("PHASE28_EXCEPTION_PRIVACY_VAULT_PASS: fictional reviewed mask+erase, no raw payload after erase, immutable source index, target-specific across snapshots, rollback on audit failure, same-email other person retained, active finance untouched")
