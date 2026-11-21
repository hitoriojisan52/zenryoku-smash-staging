#!/usr/bin/env python3
"""Phase29: fully fictional SQLite memory test; NO real D1 or Google access."""
import json
import sqlite3
from pathlib import Path

root=Path(__file__).resolve().parent.parent
db=sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.execute("PRAGMA recursive_triggers=OFF")
for path in [
  "d1-staging/migrations/0002_business_skeleton.sql",
  "d1-staging/analysis/phase28-exception-pii-vault-offline.sql",
  "d1-staging/analysis/phase29-d1-only-case-status-offline.sql"
]:
    db.executescript((root/path).read_text(encoding="utf-8"))

# Explicitly separate two fictional people sharing the same contact address.
rows=[
  (2,["2099/01/01 09:00","shared@example.invalid","2099/02/04","架空A","参加","メンバー","備考A"]),
  (3,["2099/01/01 09:10","shared@example.invalid","2099/02/04","架空B","参加","ビジター","備考B"])
]
for number,original in rows:
    db.execute(
      "INSERT INTO phase28_synthetic_source_index "
      "(snapshot_id,source_row_number,source_role,captured_at_utc,column_count) "
      "VALUES ('SYNTHETIC-TEST01',?,'management-13-tabs','2099-01-01T00:00:00Z',7)",
      (number,)
    )
    db.execute(
      "INSERT INTO phase28_synthetic_private_vault "
      "(snapshot_id,source_row_number,displayed_cells_json) VALUES ('SYNTHETIC-TEST01',?,?)",
      (number,json.dumps(original,ensure_ascii=False,separators=(',',':')))
    )
db.commit()

def denied(sql,args=()):
    try: db.execute(sql,args)
    except sqlite3.IntegrityError: return
    raise AssertionError("Unexpected accepted operation: "+sql[:120])

def progress():
    return db.execute(
      "SELECT d1_target_status,google_original_status,backup_status,version "
      "FROM phase29_synthetic_d1_only_case_progress "
      "WHERE case_id='CASE-SYNTHETIC-SCOPE01'"
    ).fetchone()

db.execute("BEGIN IMMEDIATE")
db.execute(
  "INSERT INTO phase28_synthetic_exception_cases "
  "(case_id,action,requested_by_identity_verified,subject_scope_verified,"
  "retention_hold_reviewed,legal_or_accounting_hold,admin_member_id,approved) "
  "VALUES('CASE-SYNTHETIC-SCOPE01','erase',1,1,1,0,'MEMBER-FICTIONAL-ADMIN1',1)"
)
db.execute(
  "INSERT INTO phase28_synthetic_case_targets "
  "(case_id,snapshot_id,source_row_number) "
  "VALUES('CASE-SYNTHETIC-SCOPE01','SYNTHETIC-TEST01',2)"
)
db.execute(
  "INSERT INTO phase29_synthetic_d1_only_case_progress "
  "(case_id,operation,selected_rows) "
  "VALUES('CASE-SYNTHETIC-SCOPE01','erase',1)"
)
db.commit()
assert progress()==('planned','unresolved','unresolved',0)

# No audit or mutation: attempting to claim successful D1 processing fails.
denied("UPDATE phase29_synthetic_d1_only_case_progress "
       "SET d1_target_status='applied_selected_rows',version=1")
assert progress()==('planned','unresolved','unresolved',0)
db.rollback()

# An audit without matching vault readback also cannot claim completion.
db.execute("BEGIN IMMEDIATE")
db.execute(
  "INSERT INTO phase28_synthetic_exception_audit "
  "(event_id,case_id,event_kind,admin_member_id,authorized_at_utc) "
  "VALUES('AUDIT-SYNTHETIC-SCOPE01','CASE-SYNTHETIC-SCOPE01',"
  "'history.exception.authorized','MEMBER-FICTIONAL-ADMIN1','2099-02-01T00:00:00Z')"
)
denied("UPDATE phase29_synthetic_d1_only_case_progress "
       "SET d1_target_status='applied_selected_rows',version=1")
db.rollback()
assert progress()==('planned','unresolved','unresolved',0)

# Simulate one transaction committing the private audit, vault action and
# D1-scoped status together. This is NOT a native remote D1 transaction test.
db.execute("BEGIN IMMEDIATE")
db.execute(
  "INSERT INTO phase28_synthetic_exception_audit "
  "(event_id,case_id,event_kind,admin_member_id,authorized_at_utc) "
  "VALUES('AUDIT-SYNTHETIC-SCOPE01','CASE-SYNTHETIC-SCOPE01',"
  "'history.exception.authorized','MEMBER-FICTIONAL-ADMIN1','2099-02-01T00:00:00Z')"
)
db.execute(
  "UPDATE phase28_synthetic_private_vault "
  "SET privacy_state='erased',displayed_cells_json=NULL,"
  "last_case_id='CASE-SYNTHETIC-SCOPE01',version=version+1 "
  "WHERE snapshot_id='SYNTHETIC-TEST01' AND source_row_number=2"
)
db.execute(
  "UPDATE phase29_synthetic_d1_only_case_progress "
  "SET d1_target_status='applied_selected_rows',version=1 "
  "WHERE case_id='CASE-SYNTHETIC-SCOPE01'"
)
db.commit()

assert progress()==('applied_selected_rows','unresolved','unresolved',1)
assert db.execute(
  "SELECT report_code,google_original_status,backup_status "
  "FROM phase29_synthetic_d1_only_status_readonly "
  "WHERE case_id='CASE-SYNTHETIC-SCOPE01'"
).fetchone()==(
  'D1_SELECTED_ROWS_APPLIED_OTHER_STORES_UNRESOLVED','unresolved','unresolved')
p=db.execute(
 "SELECT privacy_state,displayed_cells_json FROM phase28_synthetic_private_vault "
 "WHERE snapshot_id='SYNTHETIC-TEST01' AND source_row_number=2"
).fetchone()
assert p==('erased',None)
untargeted=json.loads(db.execute(
 "SELECT displayed_cells_json FROM phase28_synthetic_private_vault "
 "WHERE snapshot_id='SYNTHETIC-TEST01' AND source_row_number=3"
).fetchone()[0])
assert untargeted==rows[1][1]  # same email; other human must remain.

# Cross-storage modification claims are denied, including a superficially
# successful D1 case with no Google or backup evidence.
denied("UPDATE phase29_synthetic_d1_only_case_progress "
       "SET google_original_status='erased'")
denied("UPDATE phase29_synthetic_d1_only_case_progress "
       "SET backup_status='erased'")
denied("UPDATE phase29_synthetic_d1_only_case_progress "
       "SET scope='ALL_STORES'")
denied("UPDATE phase29_synthetic_d1_only_case_progress "
       "SET d1_target_status='applied_selected_rows'")
denied("DELETE FROM phase29_synthetic_d1_only_case_progress")
denied("INSERT OR REPLACE INTO phase29_synthetic_d1_only_case_progress "
       "(case_id,scope,operation,d1_target_status,google_original_status,"
       "backup_status,selected_rows,version) "
       "VALUES('CASE-SYNTHETIC-SCOPE01','D1_ONLY','erase','planned',"
       "'unresolved','unresolved',1,0)")
denied("INSERT OR IGNORE INTO phase29_synthetic_d1_only_case_progress "
       "(case_id,scope,operation,d1_target_status,google_original_status,"
       "backup_status,selected_rows,version) "
       "VALUES('CASE-SYNTHETIC-SCOPE01','D1_ONLY','erase','planned',"
       "'unresolved','unresolved',1,0)")
db.rollback()
assert progress()==('applied_selected_rows','unresolved','unresolved',1)

# A second fabricated case cannot claim more targets than actually reviewed.
db.execute("BEGIN IMMEDIATE")
db.execute(
  "INSERT INTO phase28_synthetic_exception_cases "
  "(case_id,action,requested_by_identity_verified,subject_scope_verified,"
  "retention_hold_reviewed,legal_or_accounting_hold,admin_member_id,approved) "
  "VALUES('CASE-SYNTHETIC-OTHER','mask',1,1,1,0,'MEMBER-FICTIONAL-ADMIN1',1)"
)
db.execute(
  "INSERT INTO phase28_synthetic_case_targets(case_id,snapshot_id,source_row_number)"
  " VALUES('CASE-SYNTHETIC-OTHER','SYNTHETIC-TEST01',3)"
)
denied(
  "INSERT INTO phase29_synthetic_d1_only_case_progress "
  "(case_id,operation,selected_rows) VALUES('CASE-SYNTHETIC-OTHER','mask',2)"
)
db.rollback()
assert db.execute(
  "SELECT COUNT(*) FROM phase29_synthetic_d1_only_case_progress"
).fetchone()[0]==1

# This scope ledger contains no original personal columns.
names={x[1] for x in db.execute(
  "PRAGMA table_info(phase29_synthetic_d1_only_case_progress)"
)}
assert names.isdisjoint({'email','displayed_cells_json','name','memo','line_user_id','token'})
assert db.execute("SELECT COUNT(*) FROM practices").fetchone()[0]==0
assert db.execute("SELECT COUNT(*) FROM attendances").fetchone()[0]==0
assert db.execute("SELECT COUNT(*) FROM payments").fetchone()[0]==0
assert db.execute("SELECT COUNT(*) FROM ledger_rows").fetchone()[0]==0
assert db.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
print("PHASE29_D1_ONLY_STATUS_PASS: fictional per-case D1 selected rows, private audit/readback gate, immutable Google+backup unresolved, no false full erasure, no active business mutation")
