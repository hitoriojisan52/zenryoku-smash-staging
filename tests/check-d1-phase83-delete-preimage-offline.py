#!/usr/bin/env python3
"""Phase83 OFFLINE only regression on actual candidate schema / GAS source."""
from pathlib import Path
import importlib.util
import json
import sqlite3

ROOT=Path(__file__).resolve().parents[1]
M=ROOT/"d1-staging/phase83/fictional_schedule_delete_preimage.py"
spec=importlib.util.spec_from_file_location("p83_offline",M)
mod=importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
SCHEMA=ROOT/"d1-staging/migrations/0002_business_skeleton.sql"
GAS=ROOT/"gas-staging/コード.gs"
ACTOR={"synthetic_only":True,"active":True,"role":"duty","member_id":"SYN-DUTY"}

def db(with_attendance=False):
    con=sqlite3.connect(":memory:")
    con.execute("PRAGMA foreign_keys=ON")
    con.executescript(SCHEMA.read_text())
    con.executemany("""INSERT INTO practices
      (practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version)
      VALUES(?,?,?,?,?,?,?,?,?)""",[
      ("SYN-P1","2026-11-22","架空体育館","18:00","21:00",3,1,"",2),
      ("SYN-P2","2026-12-01","架空第二体育館","18:00","21:00",3,1,"",1)])
    con.execute("""INSERT INTO visitor_requests
      (request_id,practice_id,participant_id,name,requested_by_member_id,status,version)
      VALUES('SYN-REQ','SYN-P1','SYN-PV','架空ビジター','SYN-MEMBER','approved',1)""")
    con.execute("""INSERT INTO ledger_rows
      (row_id,ledger_date,label,balance_yen,kind,practice_id,status,version)
      VALUES('P-SYN-P1','2026-11-22','架空会計',0,'practice','SYN-P1','open',1)""")
    if with_attendance:
      con.execute("""INSERT INTO attendances
        (practice_id,participant_id,display_name,category,attending)
        VALUES('SYN-P1','SYN-MEMBER','架空会員','member',1)""")
    con.commit()
    return con

def counts(con):
    return tuple(con.execute("SELECT COUNT(*) FROM "+name).fetchone()[0]
      for name in ["practices","visitor_requests","ledger_rows",
                   "practice_delete_archive_chunks","operation_audit","attendances"])

def expect_error(call,cls,needle):
    try:
        call()
    except cls as error:
        assert needle in str(error),(needle,str(error))
    else:
        raise AssertionError("unsafe call was not denied: "+needle)

def run():
    gas=GAS.read_text()
    for marker in [
      "function scheduleDeletePlan_(ss,existing)",
      "function scheduleArchivePrepare_(ss,member,operationId,existing,plan)",
      "function scheduleDeleteExecute_(ss,member,payload,existing)",
      "if(affected.some(function(r){return r.status==='confirmed';}))",
      "SpreadsheetApp.flush(); // ensure recovery archive is committed before deletion",
      "['ビジター申請',1,13]",
      "sheet_(ss,'練習日程').deleteRow(existing.rowNumber);",
      "archived.sheet.getRange(archived.firstRow,8).setValue('completed');"
    ]: assert marker in gas,"GAS delete contract needs re-review: "+marker
    assert "FOREIGN KEY (practice_id) REFERENCES practices(practice_id)" in SCHEMA.read_text()
    for at in ("archive","children","parent"):
      con=db()
      before=counts(con)
      expect_error(lambda:mod.try_synthetic_delete(
        con,"SYN-P1","SYN-OP",2,ACTOR,at),
        mod.SyntheticFault,"after ")
      assert counts(con)==before,"partial synthetic delete was committed: "+at
      con.close()

    con=db()
    expect_error(lambda:mod.try_synthetic_delete(
      con,"SYN-P1","SYN-OP",2,{**ACTOR,"role":"member"}),
      mod.NoGo,"synthetic role")
    expect_error(lambda:mod.try_synthetic_delete(
      con,"SYN-P1","SYN-OP",2,{**ACTOR,"synthetic_only":False}),
      mod.NoGo,"synthetic role")
    expect_error(lambda:mod.try_synthetic_delete(
      con,"SYN-P1","SYN-OP",99,ACTOR),
      mod.NoGo,"missing/stale")
    con.execute("UPDATE ledger_rows SET status='confirmed' WHERE row_id='P-SYN-P1'")
    con.commit()
    expect_error(lambda:mod.try_synthetic_delete(
      con,"SYN-P1","SYN-OP",2,ACTOR),
      mod.NoGo,"confirmed/opening")
    con.execute("UPDATE ledger_rows SET status='open' WHERE row_id='P-SYN-P1'")
    con.execute("""INSERT INTO ledger_rows
      (row_id,ledger_date,label,balance_yen,kind,practice_id,status,version)
      VALUES('SYN-LATER','2026-12-01','架空後続確定',0,'other','SYN-P2','confirmed',1)""")
    con.commit()
    expect_error(lambda:mod.try_synthetic_delete(
      con,"SYN-P1","SYN-OP",2,ACTOR),
      mod.NoGo,"later confirmed")
    assert counts(con)==(2,1,2,0,0,0)
    con.close()

    # Deliberately omitted other FK children must block partial data deletion
    # and roll back visitor/ledger/archive changes rather than silently purge.
    con=db(with_attendance=True)
    before=counts(con)
    expect_error(lambda:mod.try_synthetic_delete(
      con,"SYN-P1","SYN-OP",2,ACTOR),
      sqlite3.IntegrityError,"FOREIGN KEY")
    assert counts(con)==before
    con.close()

    con=db()
    result=mod.try_synthetic_delete(con,"SYN-P1","SYN-OP",2,ACTOR)
    assert result["synthetic_committed"] is True
    for field in ["real_go","real_recovery_go","pii_access","real_external_archive_verified"]:
      assert result[field] is False
    assert counts(con)==(1,0,0,1,1,0)
    snap=json.loads(con.execute(
      "SELECT snapshot_chunk FROM practice_delete_archive_chunks WHERE operation_id='SYN-OP'"
    ).fetchone()[0])
    assert snap["practice"]["practice_id"]=="SYN-P1"
    assert snap["visitor_requests"][0]["request_id"]=="SYN-REQ"
    assert snap["ledger_rows"][0]["row_id"]=="P-SYN-P1"
    assert con.execute("SELECT status FROM practice_delete_archive_chunks").fetchone()[0]=="completed"
    expect_error(lambda:mod.try_synthetic_delete(
      con,"SYN-P1","SYN-OP",2,ACTOR),
      mod.NoGo,"missing/stale")
    assert counts(con)==(1,0,0,1,1,0)
    con.close()
    print("PHASE83_SYNTHETIC_ARCHIVE_CHILD_PARENT_AUDIT_TRANSACTION_PASS")
    print("PHASE83_FK_EXTRA_CHILD_AND_INJECTED_FAILURE_ROLLBACK_PASS")
    print("PHASE83_CONFIRMED_FINANCE_STALE_VERSION_AND_REAL_GO_DENIED_PASS")
    print("PHASE83_NO_REAL_D1_GAS_LINE_DRIVE_OR_PRODUCTION")
if __name__=="__main__":
    run()
