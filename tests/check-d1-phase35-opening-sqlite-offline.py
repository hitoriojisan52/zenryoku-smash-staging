#!/usr/bin/env python3
"""Phase35 fictional SQLite :memory: only. Does not reach Cloudflare or Google."""
from pathlib import Path
import sqlite3
repo = Path(__file__).resolve().parent.parent
db = sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.executescript((repo/"d1-staging/migrations/0002_business_skeleton.sql").read_text())
db.executescript((repo/"d1-staging/analysis/phase35-opening-anchor-provenance-offline.sql").read_text())

# The first actual dated transaction is 2099-01-05 in these FICTIONAL rows.
# The opening's source row originally has NO DATE. Both use the same
# TARGET ledger_date, while source_date_observed=0 prevents false history.
rows=[
 ("O-FICTION-01","2099-01-05","架空繰越",0,0,900,"","opening",
  None,"confirmed",0,0,"","","",None),
 ("P-FICTION-01","2099-01-05","架空練習",250,90,1060,"架空担当","practice",
  None,"confirmed",1,0,"","","",None),
 ("R-FICTION-01","2099-01-05","架空精算",0,180,880,"","reimbursement",
  None,"open",1,0,"","","",None),
 ("S-FICTION-01","2099-01-07","架空その他",0,1200,-320,"","other",
  None,"open",1,0,"","","",None),
]
db.executemany(
 "INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,"
 "balance_yen,confirmed_by,kind,practice_id,status,version,adjustment_yen,"
 "item,payee,receipt_file_id,created_by_member_id)"
 " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",rows)
db.execute(
 "INSERT INTO phase35_opening_source_trace(opening_row_id,source_sheet,"
 "source_row,first_dated_source_row,source_opening_date_observed,"
 "derived_date_basis,technical_ledger_date,import_batch_id)"
 " VALUES (?,?,?,?,?,?,?,?)",
 ("O-FICTION-01","全体収支管理表",2,3,0,
  "FIRST_DATED_EFFECTIVE_LEDGER_ROW","2099-01-05","BATCH-FICTION")
)
db.commit()

# Real current GAS comparator date -> kind(opening/practice/...)
# -> rowId must recreate original physical source order exactly.
q="""SELECT row_id,kind,balance_yen,income_yen,expense_yen
  FROM ledger_rows ORDER BY ledger_date,
    CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1
              WHEN 'reimbursement' THEN 2 WHEN 'other' THEN 3 ELSE 5 END,
    row_id"""
ordered=db.execute(q).fetchall()
assert [r[0] for r in ordered]==[
 "O-FICTION-01","P-FICTION-01","R-FICTION-01","S-FICTION-01"]
assert [r[2] for r in ordered]==[900,1060,880,-320]
balance=ordered[0][2]
for row in ordered[1:]:
 balance+=row[3]-row[4]
 assert balance==row[2]
assert db.execute(
 "SELECT DISTINCT ledger_date FROM ledger_rows WHERE ledger_date='2099-01-05'"
).fetchone()==("2099-01-05",)
assert db.execute(
 "SELECT source_opening_date_observed,source_row,first_dated_source_row,"
 "technical_ledger_date FROM phase35_opening_source_trace"
).fetchone()==(0,2,3,"2099-01-05")

def reject(sql,args=()):
 try:db.execute(sql,args)
 except sqlite3.IntegrityError:return
 raise AssertionError("must reject invalid provenance")
reject("UPDATE phase35_opening_source_trace SET source_opening_date_observed=1")
reject("DELETE FROM phase35_opening_source_trace")
reject("INSERT INTO phase35_opening_source_trace VALUES (?,?,?,?,?,?,?,?)",
 ("O-FICTION-01","全体収支管理表",2,3,0,
  "FIRST_DATED_EFFECTIVE_LEDGER_ROW","2099-01-05","BATCH-FICTION"))
reject("INSERT INTO phase35_opening_source_trace VALUES (?,?,?,?,?,?,?,?)",
 ("O-FICTION-02","フォームの回答",2,3,0,
  "FIRST_DATED_EFFECTIVE_LEDGER_ROW","2099-01-05","BATCH-FICTION"))
db.rollback()
assert db.execute("PRAGMA foreign_key_check").fetchall()==[]
assert db.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
for table in ("members","attendances","payments","operation_audit",
              "registration_requests","cash_audits","visitor_requests"):
 assert db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]==0,table
print("PHASE35_OPENING_SQLITE_PASS: opening first on first dated day, row by row negative balance parity, undated-source trace immutable, no other migrated data")
