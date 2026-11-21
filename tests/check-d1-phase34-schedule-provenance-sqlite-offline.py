#!/usr/bin/env python3
"""Pure fictitious :memory: SQLite proof. NOT a D1 migration or admin API."""
import sqlite3
from pathlib import Path

root=Path(__file__).resolve().parent.parent
db=sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.executescript((root/"d1-staging/migrations/0002_business_skeleton.sql").read_text())
db.executescript((root/"d1-staging/analysis/phase34-original-g-and-manual-publish-offline.sql").read_text())

def reject(stmt,args=()):
    try:
        db.execute(stmt,args)
    except sqlite3.IntegrityError:
        return
    raise AssertionError("invalid operation wrongly accepted")

# All imported practices disabled, including source G=true. Original
# boolean is stored as separate immutable provenance, not enabled.
practices=[
 ("PR-FICTION-0001","2099-01-05","架空体育館A","09:00","12:00",3,0,"",0),
 ("PR-FICTION-0002","2099-01-12","架空体育館B","09:00","12:00",3,0,"",0),
]
db.executemany(
 "INSERT INTO practices(practice_id,practice_date,place,start_time,"
 "end_time,hours,enabled,remark,version) VALUES (?,?,?,?,?,?,?,?,?)", practices
)
source=[
 ("PR-FICTION-0001","練習日程マスタ",3,1,"BATCH-FICTION"),
 ("PR-FICTION-0002","練習日程マスタ",4,0,"BATCH-FICTION")
]
db.executemany(
 "INSERT INTO phase34_source_schedule_trace(practice_id,source_sheet,"
 "source_row,source_g_list_creation,import_batch_id) VALUES (?,?,?,?,?)",
 source
)
db.commit()
assert db.execute("SELECT enabled FROM practices ORDER BY practice_id").fetchall()==[(0,),(0,)]
assert db.execute("SELECT source_g_list_creation FROM phase34_source_schedule_trace "
  "ORDER BY practice_id").fetchall()==[(1,),(0,)]
assert db.execute("SELECT COUNT(*) FROM practices").fetchone()[0]==2
assert db.execute("SELECT COUNT(*) FROM ledger_rows").fetchone()[0]==0

# Immovable source evidence, independent of the current publishing flag.
reject("UPDATE phase34_source_schedule_trace SET source_g_list_creation=0 "
       "WHERE practice_id=?",("PR-FICTION-0001",))
reject("DELETE FROM phase34_source_schedule_trace WHERE practice_id=?",
       ("PR-FICTION-0002",))
reject("INSERT INTO phase34_source_schedule_trace VALUES (?,?,?,?,?)",
       ("PR-FICTION-0001","練習日程マスタ",5,1,"BATCH-FICTION"))
reject("INSERT INTO phase34_source_schedule_trace VALUES (?,?,?,?,?)",
       ("PR-OTHER-0001","練習日程マスタ",5,0,"BATCH-FICTION"))
reject("INSERT INTO phase34_source_schedule_trace VALUES (?,?,?,?,?)",
       ("PR-FICTION-0002","フォームの回答",4,0,"BATCH-FICTION"))
db.rollback()  # integrity errors left an implicit transaction open

# A fake server-controlled manual publication, simulated only after
# server-side review gates in the JS prototype were satisfied. This SQL
# alone does not establish real authorization, nor atomic production API.
db.execute("BEGIN")
before=db.execute("SELECT enabled,version FROM practices WHERE practice_id=?",
  ("PR-FICTION-0001",)).fetchone()
assert before==(0,0)
op="OP-FICTION-0001"
db.execute(
 "INSERT INTO phase34_publish_audit(operation_id,practice_id,"
 "reviewed_admin_member_id,review_token_id,confirmed_at,"
 "from_enabled,to_enabled,confirmed_for_go_live) VALUES (?,?,?,?,?,?,?,?)",
 (op,"PR-FICTION-0001","M-FICTION-ADMIN","RV-FICTION-0001",
  "2099-01-01T00:00:00+09:00",0,1,1)
)
n=db.execute("UPDATE practices SET enabled=1,version=version+1 "
  "WHERE practice_id=? AND enabled=0 AND version=0",
  ("PR-FICTION-0001",)).rowcount
assert n==1
db.commit()
assert db.execute("SELECT enabled,version FROM practices ORDER BY practice_id"
).fetchall()==[(1,1),(0,0)]
assert db.execute("SELECT source_g_list_creation FROM phase34_source_schedule_trace "
  "ORDER BY practice_id").fetchall()==[(1,),(0,)]
assert db.execute("SELECT COUNT(*) FROM phase34_publish_audit").fetchone()[0]==1

reject("UPDATE phase34_publish_audit SET reviewed_admin_member_id='FORGED'")
reject("DELETE FROM phase34_publish_audit")
reject("INSERT INTO phase34_publish_audit(operation_id,practice_id,"
       "reviewed_admin_member_id,review_token_id,confirmed_at,"
       "from_enabled,to_enabled,confirmed_for_go_live) VALUES (?,?,?,?,?,?,?,?)",
       (op,"PR-FICTION-0002","M-FICTION-ADMIN","RV-FICTION-0002",
        "2099-01-01T00:00:00+09:00",0,1,1))
reject("INSERT INTO phase34_publish_audit(operation_id,practice_id,"
       "reviewed_admin_member_id,review_token_id,confirmed_at,"
       "from_enabled,to_enabled,confirmed_for_go_live) VALUES (?,?,?,?,?,?,?,?)",
       ("OP-FICTION-0002","PR-FICTION-0001","M-FICTION-ADMIN",
        "RV-FICTION-0001","2099-01-01T00:00:00+09:00",0,1,1))
db.rollback()  # retain earlier committed publish but close the failed write tx

# Model a replay attempt in a transaction. An audit failure must mean
# NO publish and no mutation to any other practice (rollback).
db.execute("BEGIN")
try:
 db.execute(
  "INSERT INTO phase34_publish_audit(operation_id,practice_id,"
  "reviewed_admin_member_id,review_token_id,confirmed_at,"
  "from_enabled,to_enabled,confirmed_for_go_live) VALUES (?,?,?,?,?,?,?,?)",
  (op,"PR-FICTION-0002","M-FICTION-ADMIN","RV-FICTION-0002",
   "2099-01-01T00:00:00+09:00",0,1,1)
 )
 db.execute("UPDATE practices SET enabled=1 WHERE practice_id='PR-FICTION-0002'")
 raise AssertionError("replay should have failed")
except sqlite3.IntegrityError:
 db.rollback()
assert db.execute("SELECT enabled FROM practices WHERE practice_id='PR-FICTION-0002'").fetchone()[0]==0
assert db.execute("SELECT COUNT(*) FROM phase34_publish_audit").fetchone()[0]==1
assert db.execute("PRAGMA foreign_key_check").fetchall()==[]
assert db.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
for table in ("members","registration_requests","attendances","payments",
  "cash_audits","operation_audit","match_sessions","withdrawal_history"):
 assert db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]==0, table
print("PHASE34_IMMUTABLE_G_SQLITE_PASS: initial enabled=false even if G=true, G trace untouched after simulated publish, immutable audit, rollback on replay, no legacy users/attendance import")
