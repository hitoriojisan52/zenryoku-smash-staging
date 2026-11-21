#!/usr/bin/env python3
"""Phase32: fictional A:I ledger + A:G schedule -> EMPTY D1 candidate schema.
NEVER reads Google, deploys Worker or writes Cloudflare.
The classification manifest is fictional and NOT a final production rule.
"""
from datetime import date
from pathlib import Path
import sqlite3

root=Path(__file__).resolve().parent.parent
db=sqlite3.connect(":memory:")
db.execute("PRAGMA foreign_keys=ON")
db.executescript((root/"d1-staging/migrations/0002_business_skeleton.sql").read_text())

# Samples have the EXACT column order of the two verified original tabs.
# No actual source data or identities. The timetable title row is skipped;
# source schedule headers are on spreadsheet row 2.
SCHEDULE_HEADER=("開催日","曜日","時間帯","時間","開催場所","備考","参加者一覧作成")
LEDGER_HEADER=("日付","開催時間（h）","開催場所・消費名","集金額","支出",
               "残金","確認者","確認済","現金確認")
schedules=[("2099-01-05","月","09:00-12:00",3,"架空施設","架空備考",False)]
ledger=[
    ("2099-01-01",0,"架空繰越",5000,0,5000,"架空確認者",True,""),
    ("2099-01-05",3,"架空開催",800,300,5500,"架空確認者",True,""),
    ("2099-01-05",0,"架空追加支出",0,6000,-500,"架空確認者",False,"")
]
# In reality, practice_id, enabled, row_id, kind, status, versions,
# adjustment / item / receipt bindings are NOT in these two source tabs.
# Test-only business classifications are independently supplied.
# Production CANNOT fill these fields until approved mapping and parity.
synthetic_schedule_mapping={"2099-01-05":{"practice_id":"SYNTHETIC-P-001","enabled":0,"version":0}}
synthetic_ledger_mapping=[
 {"row_id":"SYNTHETIC-L-001","kind":"opening","practice_id":None,"status":"confirmed",
  "version":0,"adjustment_yen":0},
 {"row_id":"SYNTHETIC-L-002","kind":"practice","practice_id":"SYNTHETIC-P-001",
  "status":"confirmed","version":0,"adjustment_yen":0},
 {"row_id":"SYNTHETIC-L-003","kind":"other","practice_id":None,
  "status":"open","version":0,"adjustment_yen":0},
]

def date_only(text):
    assert isinstance(text,str) and len(text)==10
    assert date.fromisoformat(text).isoformat()==text
    return text

def schedule_to_candidate(row, mapping):
    assert len(row)==len(SCHEDULE_HEADER)
    when,weekday,band,hours,place,remark,list_enabled=row
    assert date_only(when)
    assert isinstance(weekday,str) and len(weekday)>0
    assert isinstance(list_enabled,bool)
    assert isinstance(hours,int) and 1<=hours<=24
    assert isinstance(band,str) and band.count("-")==1
    start,end=band.split("-")
    for time in (start,end):
        assert len(time)==5 and time[2]==":" and time[:2].isdigit() and time[3:].isdigit()
        assert 0<=int(time[:2])<24 and 0<=int(time[3:])<60
    sh,sm=map(int,start.split(":"))
    eh,em=map(int,end.split(":"))
    assert (eh*60+em)-(sh*60+sm)==hours*60
    assert isinstance(place,str) and place
    assert set(mapping)=={"practice_id","enabled","version"}
    assert mapping["enabled"] in (0,1) and mapping["version"]==0
    # Never map source G "participant list creation" directly to enabled.
    return (mapping["practice_id"],when,place,start,end,hours,
            mapping["enabled"],remark,mapping["version"])

def ledger_to_candidate(row,mapping,previous_balance):
    assert len(row)==len(LEDGER_HEADER)
    when,hours,label,income,expense,balance,confirmed_by,confirmed,cash=row
    assert date_only(when)
    assert isinstance(hours,int) and hours>=0
    assert isinstance(label,str) and label
    assert all(isinstance(x,int) and not isinstance(x,bool)
               for x in (income,expense,balance))
    assert income>=0 and expense>=0
    assert previous_balance+income-expense==balance, "balance parity failure"
    assert isinstance(confirmed,bool)
    assert isinstance(cash,str) and isinstance(confirmed_by,str)
    assert set(mapping)=={"row_id","kind","practice_id","status","version","adjustment_yen"}
    assert mapping["kind"] in ("opening","practice","reimbursement","other")
    assert mapping["status"]==("confirmed" if confirmed else "open")
    assert mapping["version"]==0
    assert mapping["adjustment_yen"]==0
    # Unknown payee/item/receipt are deliberately not manufactured in this
    # FICTIONAL test. Real transformation must explicitly decide suitability.
    return (mapping["row_id"],when,label,income,expense,balance,
            confirmed_by,mapping["kind"],mapping["practice_id"],
            mapping["status"],mapping["version"],mapping["adjustment_yen"],
            "","","",None)

# Ledger chronological parity and same-date business order must be explicit.
assert [x[0] for x in ledger]==sorted(x[0] for x in ledger)
converted_schedules=[]
for row in schedules:
    converted_schedules.append(schedule_to_candidate(row,synthetic_schedule_mapping[row[0]]))
converted_ledgers=[]
previous=0
for row,mapping in zip(ledger,synthetic_ledger_mapping):
    candidate=ledger_to_candidate(row,mapping,previous)
    converted_ledgers.append(candidate)
    previous=row[5]

db.executemany(
    "INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,"
    "enabled,remark,version) VALUES (?,?,?,?,?,?,?,?,?)",converted_schedules
)
db.executemany(
    "INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,"
    "balance_yen,confirmed_by,kind,practice_id,status,version,adjustment_yen,"
    "item,payee,receipt_file_id,created_by_member_id)"
    " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",converted_ledgers
)
db.commit()
assert db.execute("SELECT COUNT(*) FROM practices").fetchone()[0]==1
assert db.execute("SELECT COUNT(*) FROM ledger_rows").fetchone()[0]==3
assert db.execute("SELECT balance_yen FROM ledger_rows WHERE row_id='SYNTHETIC-L-003'").fetchone()[0]==-500
assert db.execute("SELECT enabled FROM practices").fetchone()[0]==0
# No other source sheets, users, attendance or participant-payment imports.
for table in ("members","registration_requests","attendances","payments",
              "visitor_requests","match_sessions","operation_audit",
              "cash_audits","withdrawal_history"):
    assert db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]==0,table

def reject_db(sql,params):
    try:db.execute(sql,params)
    except sqlite3.IntegrityError:return
    raise AssertionError("Unexpected SQLite acceptance")
reject_db(
 "INSERT INTO ledger_rows(row_id,ledger_date,label,kind,practice_id,status,version)"
 " VALUES (?,?,?,?,?,?,?)",
 ("SYNTHETIC-L-004","2099-01-05","架空FK失敗","practice","MISSING-P","open",0)
)
db.rollback()
try:
    ledger_to_candidate(ledger[1][0:5]+(9999,)+ledger[1][6:],
                        synthetic_ledger_mapping[1],5000)
except AssertionError:
    pass
else:
    raise AssertionError("Must reject incompatible source running balance")
try:
    ledger_to_candidate(ledger[1],{**synthetic_ledger_mapping[1],"status":"open"},5000)
except AssertionError:
    pass
else:
    raise AssertionError("Must reject changed confirmation status")
try:
    schedule_to_candidate(("2099-01-05","月","9:00",3,"架空施設","",False),
                          synthetic_schedule_mapping["2099-01-05"])
except AssertionError:
    pass
else:
    raise AssertionError("Must reject incorrect schedule time band")
assert db.execute("PRAGMA foreign_key_check").fetchall()==[]
assert db.execute("PRAGMA integrity_check").fetchone()[0]=="ok"
print("PHASE32_TWO_SHEET_SQLITE_PASS: fictional schedules+ledger only, FK/confirmed/negative balance parity, rejected unclassified/invalid rows, no members/attendance/payments migrated")
