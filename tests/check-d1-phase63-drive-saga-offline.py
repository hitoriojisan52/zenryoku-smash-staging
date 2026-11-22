#!/usr/bin/env python3
"""Phase63: synthetic TWO independently committed local SQLite databases."""
import concurrent.futures
import importlib.util
import pathlib
import sqlite3
import tempfile

ROOT=pathlib.Path(__file__).resolve().parents[1]
def load(name,rel):
    spec=importlib.util.spec_from_file_location(name,ROOT/rel)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

p61=load("p63_p61","tests/check-d1-phase61-approved-fence-privacy-offline.py")
p62=load("p63_p62","d1-staging/phase62/fictional_schedule_receipt.py")
p63=load("p63_saga","d1-staging/phase63/fictional_drive_saga.py")
ADMIN=p61.ADMIN
MEMBER=p61.MEMBER
PR="PR-FAKE-63000001"
ROW="P-"+PR
PDF=b"%PDF-1.7\nFAKE DOCUMENT ONLY \n%%EOF"
PNG=b"\x89PNG\r\n\x1a\nFAKEPNG-ONLY"
OP="P63-FAKE-OP-000001"

def denied(fn,label):
    try:
        fn()
    except (p63.Blocked,p62.Denied,sqlite3.IntegrityError):
        return
    raise AssertionError("wrongly allowed: "+label)

def setup(home):
    home.mkdir(parents=True,exist_ok=True)
    path=home/"app.sqlite"
    drive_path=home/"fake-drive.sqlite"
    app=p61.fixture(path)
    app.executescript((ROOT/"d1-staging/phase62/fictional-schedule-receipt-schema.sql").read_text())
    app.executescript((ROOT/"d1-staging/phase63/fictional-drive-d1-saga.sql").read_text())
    app.execute("""INSERT INTO p62_ledger(row_id,kind,ledger_date,practice_id,label,
      income_yen,expense_yen,balance_yen,status,version)
      VALUES('OPEN-P63-FAKE','opening','2026-01-01',NULL,'架空残高',0,0,1000,'confirmed',1)""")
    auth=p61.login(app,ADMIN,"a")
    member_auth=p61.login(app,MEMBER,"b")
    p62.do_mutation(app,ADMIN,auth,"schedule.change",{
       "action":"add","practiceId":PR,"date":"2026-02-01",
       "place":"架空体育館","startTime":"09:00","endTime":"12:00",
       "hours":3,"remark":"完全架空日程"},"P63-SETUP-ADD-00001")
    p62.do_mutation(app,ADMIN,auth,"schedule.change",{
       "action":"confirm","practiceId":PR,"expectedVersion":1
       },"P63-SETUP-PUBLISH-00001")
    drive=p61.connect(drive_path)
    p63.drive_setup(drive)
    return app,drive,auth,member_auth,path,drive_path

def read_only_source_contract():
    gas=(ROOT/"gas-staging/コード.gs").read_text()
    worker=(ROOT/"cloudflare-worker/worker.js").read_text()
    api=__import__("json").loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())
    for x in ("function stageReceiptFolder_(","function stageReceiptGuard_(",
              "var oldId=target.receiptFileId","target.receiptFileId=file.getId()",
              "var saved=entries_(ss).find(","if(!allowed)fail_('FORBIDDEN'",
              "bytes.length>1500000","file.setTrashed(true)",
              "// Old receipts are kept private; do not risk removing evidence on replace."):
        assert x in gas, "re-review current GAS contract: "+x
    assert len(api["routes"])==47 and all(x["routing"]=="GAS_ONLY" for x in api["routes"])
    assert "fetchGasOnce(env.GAS_WEB_APP_URL" in worker
    assert "DriveApp." not in (ROOT/"d1-staging/phase63/fictional_drive_saga.py").read_text().split("\n",5)[5], \
           "Phase63 may not call real Google Drive"

def test_save_read_hold_replacement(home):
    app,drive,auth,member_auth,_,_=setup(home)
    denied(lambda:p63.prepare(app,MEMBER,member_auth,"P63-NO-MEMBER-00001",
            ROW,1,"fake.pdf","application/pdf",PDF),"member write")
    assert p63.prepare(app,ADMIN,auth,OP,ROW,1,"receipt.pdf","application/pdf",PDF)["state"]=="pending"
    assert p63.inspect_drive_read_only(drive,OP) is None
    denied(lambda:p63.finalize(app,drive,ADMIN,auth,OP),"external unknown cannot finalize")
    denied(lambda:p63.fake_drive_create(drive,app,OP,PDF,ADMIN,auth),"client cannot call Drive helper")
    alias=p63.fake_drive_create(drive,app,OP,PDF,ADMIN,auth,server_side_only=True)
    assert p63.inspect_drive_read_only(drive,OP)[0]==alias
    denied(lambda:p63.fake_drive_create(drive,app,OP,PDF,ADMIN,auth,server_side_only=True),
           "unknown result must not silently re-upload")
    assert p63.manual_inventory(app,drive,ADMIN,auth)==[(OP,"unreferenced_manual_hold","pending")]
    denied(lambda:p63.manual_inventory(app,drive,MEMBER,member_auth),"only admin can review")
    assert p63.observe(app,drive,ADMIN,auth,OP)["state"]=="observed"
    assert p63.finalize(app,drive,ADMIN,auth,OP)["newVersion"]==2
    assert p63.finalize(app,drive,ADMIN,auth,OP)["reconciled_read_only"]
    assert p63.prepare(app,ADMIN,auth,OP,ROW,1,"receipt.pdf","application/pdf",PDF)["reconciled_read_only"]
    denied(lambda:p63.prepare(app,ADMIN,auth,OP,ROW,1,
            "receipt.pdf","application/pdf",PDF+b"x"),"duplicate op altered")
    denied(lambda:p63.read_receipt(app,drive,MEMBER,member_auth,ROW),"member receipt download")
    got=p63.read_receipt(app,drive,ADMIN,auth,ROW)
    assert got["byteCount"]==len(PDF) and got["authenticated"]
    old_acl=drive.execute("SELECT acl_snapshot FROM fake_drive WHERE op_id=?",(OP,)).fetchone()[0]
    op2="P63-FAKE-OP-REPLACE-0002"
    p63.prepare(app,ADMIN,auth,op2,ROW,2,"replacement.png","image/png",PNG)
    alias2=p63.fake_drive_create(drive,app,op2,PNG,ADMIN,auth,server_side_only=True)
    p63.observe(app,drive,ADMIN,auth,op2)
    assert p63.finalize(app,drive,ADMIN,auth,op2)["replaced"]
    assert app.execute("SELECT receipt_ref,version FROM p62_ledger WHERE row_id=?",(ROW,)).fetchone()==(alias2,3)
    assert app.execute("SELECT old_file_alias FROM p63_receipt_replaced WHERE op_id=?",
                       (op2,)).fetchone()==(alias,)
    assert drive.execute("SELECT count(*) FROM fake_drive").fetchone()[0]==2
    assert drive.execute("SELECT acl_snapshot FROM fake_drive WHERE op_id=?",
                         (OP,)).fetchone()[0]==old_acl
    assert p63.manual_inventory(app,drive,ADMIN,auth)==[
      (OP,"unreferenced_manual_hold","attached"),
      (op2,"linked","attached")]
    assert not hasattr(p63,"delete_from_drive")
    denied(lambda:p63.prepare(app,ADMIN,auth,"P63-FAKE-OLDVERSION",
          ROW,2,"late.pdf","application/pdf",PDF),"stale version")
    drive.execute("UPDATE fake_drive SET parent_alias='FAKE-UNTRUSTED' WHERE op_id=?",(op2,))
    denied(lambda:p63.read_receipt(app,drive,ADMIN,auth,ROW),"untrusted Drive parent")
    app.close();drive.close()

def test_crashes_and_atomic_rollback(home):
    app,drive,auth,_,_,_=setup(home)
    op="P63-FAIL-AUDIT-000001"
    p63.prepare(app,ADMIN,auth,op,ROW,1,"x.pdf","application/pdf",PDF)
    alias=p63.fake_drive_create(drive,app,op,PDF,ADMIN,auth,server_side_only=True)
    assert alias
    # External upload committed; D1 did not: external orphan persists.
    assert app.execute("SELECT receipt_ref FROM p62_ledger WHERE row_id=?",(ROW,)).fetchone()==("",)
    assert p63.manual_inventory(app,drive,ADMIN,auth)==[(op,"unreferenced_manual_hold","pending")]
    p63.observe(app,drive,ADMIN,auth,op)
    app.execute("""CREATE TRIGGER p63_fail_event BEFORE INSERT ON p63_receipt_event
       WHEN NEW.event_kind='attach' BEGIN SELECT RAISE(ABORT,'simulated disk error'); END""")
    denied(lambda:p63.finalize(app,drive,ADMIN,auth,op),"audit failure atomic rollback")
    assert app.execute("SELECT receipt_ref,version FROM p62_ledger WHERE row_id=?",(ROW,)).fetchone()==("",1)
    assert app.execute("SELECT state FROM p63_receipt_intent WHERE op_id=?",(op,)).fetchone()==("observed",)
    assert app.execute("SELECT COUNT(*) FROM p63_receipt_event WHERE event_kind='attach'").fetchone()==(0,)
    app.execute("DROP TRIGGER p63_fail_event")
    assert p63.finalize(app,drive,ADMIN,auth,op)["newVersion"]==2
    stale="P63-FAIL-STALE-000001"
    p63.prepare(app,ADMIN,auth,stale,ROW,2,"stale.pdf","application/pdf",PDF)
    p63.fake_drive_create(drive,app,stale,PDF,ADMIN,auth,server_side_only=True)
    p63.observe(app,drive,ADMIN,auth,stale)
    app.execute("UPDATE p62_ledger SET version=version+1 WHERE row_id=?",(ROW,))
    denied(lambda:p63.finalize(app,drive,ADMIN,auth,stale),"CAS version change")
    assert p63.manual_inventory(app,drive,ADMIN,auth)[1][1]=="unreferenced_manual_hold"
    assert drive.execute("SELECT count(*) FROM fake_drive").fetchone()[0]==2
    app.close();drive.close()

def test_parallel_reconcile(home):
    app,drive,auth,_,app_path,drive_path=setup(home)
    op="P63-EIGHT-AGENTS-00001"
    p63.prepare(app,ADMIN,auth,op,ROW,1,"eight.pdf","application/pdf",PDF)
    p63.fake_drive_create(drive,app,op,PDF,ADMIN,auth,server_side_only=True)
    p63.observe(app,drive,ADMIN,auth,op)
    app.close();drive.close()
    def one(_):
        a=p61.connect(app_path);d=p61.connect(drive_path)
        try:
            return p63.finalize(a,d,ADMIN,auth,op)
        finally:
            a.close();d.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results=list(pool.map(one,range(8)))
    assert sum(x.get("reconciled_read_only",False) for x in results)==7,results
    assert sum(not x.get("reconciled_read_only",False) for x in results)==1,results
    a=p61.connect(app_path)
    assert a.execute("SELECT version FROM p62_ledger WHERE row_id=?",(ROW,)).fetchone()==(2,)
    assert a.execute("SELECT COUNT(*) FROM p63_receipt_event WHERE event_kind='attach'").fetchone()==(1,)
    a.close()

def main():
    read_only_source_contract()
    with tempfile.TemporaryDirectory(prefix="phase63-fake-drive-and-d1-") as d:
        root=pathlib.Path(d)
        test_save_read_hold_replacement(root/"normal")
        test_crashes_and_atomic_rollback(root/"failures")
        test_parallel_reconcile(root/"parallel")
    print("PHASE63_APPROVED_DRIVE_ACL_UNCHANGED_AND_TWO_STORE_SAGA_PASS")
    print("PHASE63_UNKNOWN_UPLOAD_HOLD_NO_AUTO_REPOST_AND_MANUAL_REVIEW_PASS")
    print("PHASE63_CAS_AUDIT_ROLLBACK_OLD_EVIDENCE_AND_EIGHT_PARALLEL_PASS")
    print("PHASE63_OFFLINE_TWO_SQLITE_ONLY_NO_REAL_DRIVE_D1_LINE_OR_MIGRATION")

if __name__=="__main__":
    main()
