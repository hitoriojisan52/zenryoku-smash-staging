#!/usr/bin/env python3
"""Phase91 in-memory-only monthly 25 auto-open + manual admin publish with atomic ledger."""
import importlib.util
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
P=ROOT/"d1-staging/phase91/fictional_auto_publish_ledger.py"
spec=importlib.util.spec_from_file_location("p91",P)
p91=importlib.util.module_from_spec(spec)
spec.loader.exec_module(p91)


def assert_unpublished(db,pid):
    assert all(row[2]==0 for row in db.snapshot()["practices"] if row[0]==pid)
    assert not any(row[0]=="P-"+pid for row in db.ledger_rows())


def run():
    db=p91.FictionalSchedule()
    assert db.cutoff("2026-11-24").isoformat()=="2026-11-30"
    assert db.cutoff("2026-11-25").isoformat()=="2026-12-31"
    assert db.cutoff("2026-12-25").isoformat()=="2027-01-31"
    assert db.cutoff("2028-01-25").isoformat()=="2028-02-29"
    db.register("SYN-NOV","2026-11-30")
    db.register("SYN-DEC","2026-12-04")
    db.register("SYN-JAN","2027-01-05")
    assert_unpublished(db,"SYN-NOV")
    assert_unpublished(db,"SYN-DEC")
    assert_unpublished(db,"SYN-JAN")
    # LINE inquiry is ALL unheld dates even before confirmed/open.
    assert [v[0] for v in db.line_dates("2026-11-24")]==[
        "SYN-NOV","SYN-DEC","SYN-JAN"]
    assert not db.business_dates("attendance","2026-11-24")
    result=db.reconcile("2026-11-24")
    assert list(result)==["SYN-NOV"]
    assert result["SYN-NOV"]["ok"] and result["SYN-NOV"]["ledgerCreated"]
    assert_unpublished(db,"SYN-DEC")
    assert_unpublished(db,"SYN-JAN")
    assert [x[0] for x in db.business_dates("finance","2026-11-24")]==["SYN-NOV"]
    assert db.reconcile("2026-11-24")=={}
    before=db.snapshot()
    assert db.publish("SYN-NOV","2026-11-24",
             mode="auto",role="system")["replayed"]
    assert db.publish("SYN-NOV","2026-11-24",mode="auto",role="system",
             operation_id="SYN-P91-OTHER-SAFELY-ID")["already_published"]
    assert db.snapshot()==before

    # On 25th automatically open registered, still-unconfirmed next-month.
    released=db.reconcile("2026-11-25")
    assert list(released)==["SYN-DEC"]
    assert released["SYN-DEC"]["ok"]
    assert_unpublished(db,"SYN-JAN")
    for domain in ("attendance","participants","visitor",
                   "finance","collection","cash","matches"):
        ids=[row[0] for row in db.business_dates(domain,"2026-11-25")]
        assert ids==["SYN-NOV","SYN-DEC"],(domain,ids)
    assert len([x for x in db.ledger_rows() if x[0] in
                ("P-SYN-NOV","P-SYN-DEC")])==2
    assert len(db.snapshot()["audit"])==2
    # Repeated daily runs never duplicate P rows, balance or audit.
    unchanged=db.snapshot()
    for _ in range(3):
        assert db.reconcile("2026-11-25")=={}
    assert db.snapshot()==unchanged
    db.db.close()

    # Manual confirmation (admin only) releases even after next month.
    db=p91.FictionalSchedule()
    db.register("SYN-LATE","2027-02-07")
    assert db.publish("SYN-LATE","2026-11-23",mode="manual",
                      role="member")["code"]=="FORBIDDEN"
    assert db.publish("SYN-LATE","2026-11-23",mode="auto",
                      role="system")["code"]=="OUTSIDE_ACCEPTANCE_WINDOW"
    assert_unpublished(db,"SYN-LATE")
    manual=db.publish("SYN-LATE","2026-11-23",mode="manual",
                      role="admin",operation_id="SYN-MANUAL-RELEASE")
    assert manual["ok"] and manual["ledgerCreated"]
    assert db.business_dates("attendance","2026-11-23")[0][0]=="SYN-LATE"
    snap=db.snapshot()
    retry=db.publish("SYN-LATE","2026-11-23",mode="manual",
                     role="admin",operation_id="SYN-MANUAL-RELEASE")
    assert retry["ok"] and retry["replayed"] and db.snapshot()==snap
    # Reusing same operation ID for another target is a conflict, not success.
    db.register("SYN-OTHER","2027-02-08")
    prev=db.snapshot()
    wrong=db.publish("SYN-OTHER","2026-11-23",mode="manual",
                     role="admin",operation_id="SYN-MANUAL-RELEASE")
    assert wrong["code"]=="OP_ID_REUSE" and db.snapshot()==prev
    db.db.close()

    # 25th window includes dates registered only *after* the 25th:
    # post-add catchup must run before the UI claims "reception open".
    db=p91.FictionalSchedule()
    db.register("SYN-ADDED-LATE","2026-12-28")
    assert_unpublished(db,"SYN-ADDED-LATE")
    assert db.reconcile("2026-11-27")["SYN-ADDED-LATE"]["ok"]
    assert db.business_dates("attendance","2026-11-27")[0][0]=="SYN-ADDED-LATE"
    db.db.close()

    # Atomic failure at each stage preserves practices+ledger+audit preimage.
    for fault in ("after_ledger","after_balance","after_enabled","after_audit"):
        db=p91.FictionalSchedule()
        db.register("SYN-FAIL","2026-12-06")
        before=db.snapshot()
        failed=db.publish("SYN-FAIL","2026-11-25",
                           mode="auto",role="system",fault=fault)
        assert failed["code"]=="ATOMIC_ABORT",(fault,failed)
        assert db.snapshot()==before,("partial write after failed step",fault)
        assert_unpublished(db,"SYN-FAIL")
        assert db.reconcile("2026-11-25")["SYN-FAIL"]["ok"]
        db.db.close()

    # A later *confirmed* account row forbids retroactive schedule insertion,
    # regardless of whether net practice income/expense is zero.
    db=p91.FictionalSchedule()
    db.register("SYN-LOCKED","2026-11-29")
    db.db.execute(
        """INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,
        expense_yen,balance_yen,kind,status,version)
        VALUES('SYN-LATER','2026-12-05','SYN-LATER',0,0,1000,'other','confirmed',1)"""
    )
    old=db.snapshot()
    assert db.reconcile("2026-11-25")["SYN-LOCKED"]["code"]=="LATER_CONFIRMED_LEDGER_LOCKED"
    assert db.snapshot()==old
    assert not db.business_dates("finance","2026-11-25")
    db.db.close()

    # An orphan/mismatching P-row must not be silently overwritten or published.
    db=p91.FictionalSchedule()
    db.register("SYN-BROKEN","2026-11-29")
    db.db.execute(
        """INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,
        expense_yen,balance_yen,kind,practice_id,status,version)
        VALUES('P-SYN-BROKEN','2026-11-28','SYN-BROKEN',0,0,1000,
               'practice','SYN-BROKEN','open',1)"""
    )
    old=db.snapshot()
    assert db.reconcile("2026-11-25")["SYN-BROKEN"]["code"]=="EXISTING_LEDGER_MISMATCH"
    assert db.snapshot()==old
    db.db.close()

    # Malformed user/role/date never enables a pending date.
    db=p91.FictionalSchedule()
    db.register("SYN-PENDING","2026-12-04")
    before=db.snapshot()
    assert db.publish("SYN-PENDING","2026-11-24",mode="auto",
                      role="member")["code"]=="FORBIDDEN"
    assert db.publish("SYN-PENDING","2026-11-24",mode="manual",
                      role="admin",expected_version=9)["code"]=="VERSION_CONFLICT"
    assert db.snapshot()==before
    for bad in ("2026-02-30","2026-11-31","2026-11-24Z"):
        try:
            db.reconcile(bad)
        except ValueError:
            pass
        else:
            raise AssertionError("bad calendar accepted "+bad)
    assert db.snapshot()==before
    db.db.close()
    print("PHASE91_MONTHLY_25TH_CATCHUP_MANUAL_AND_YEAR_END_PASS")
    print("PHASE91_CROSS_DOMAIN_ONLY_COMMITTED_PRACTICES_LINE_ALL_FUTURE_PASS")
    print("PHASE91_LEDGER_CONFIRMED_BALANCE_CAS_AUDIT_IDEMPOTENCE_PASS")
    print("PHASE91_FAILURE_ALL_STAGES_ATOMIC_ROLLBACK_NO_LEAK_PASS")
    print("PHASE91_MEMORY_ONLY_NO_REAL_D1_GAS_LINE_OR_DATA_MIGRATION")


if __name__=="__main__":
    run()
