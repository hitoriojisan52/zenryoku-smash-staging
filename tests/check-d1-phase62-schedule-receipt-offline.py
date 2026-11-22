#!/usr/bin/env python3
"""Source-anchored Phase62 synthetic schedule/receipt single-D1 metadata tests."""
import concurrent.futures
import importlib.util
import pathlib
import sqlite3
import tempfile

ROOT=pathlib.Path(__file__).resolve().parents[1]
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
p61=load("p61fixture","tests/check-d1-phase61-approved-fence-privacy-offline.py")
p62=load("p62fake","d1-staging/phase62/fictional_schedule_receipt.py")
ADMIN,BACKUP,MEMBER,DUTY=p61.ADMIN,p61.BACKUP,p61.MEMBER,p61.DUTY
PR="PR-FAKE-62000001"
P2="PR-FAKE-62000002"
REIMB="R-FAKE-62000001"
OTHER="O-FAKE-62000001"

def db_init(path):
    db=p61.fixture(path)
    db.executescript((ROOT/"d1-staging/phase62/fictional-schedule-receipt-schema.sql").read_text())
    db.execute("""INSERT INTO p62_ledger
        (row_id,kind,ledger_date,practice_id,label,income_yen,expense_yen,
         balance_yen,status,version)
        VALUES('OPEN-FAKE-62','opening','2026-01-01',NULL,'架空開始残高',
               0,0,1000,'confirmed',1)""")
    return db

def invoke(db,who,auth,kind,payload,op):
    return p62.do_mutation(db,who,auth,kind,payload,op)

def rejected(fn,label):
    try:
        fn()
    except (p62.Denied,sqlite3.IntegrityError):
        return
    raise AssertionError("bad operation allowed: "+label)

def add_payload(id=PR,date="2026-02-01",hours=4):
    return {"action":"add","practiceId":id,"date":date,"place":"架空体育館",
            "startTime":"9:00","endTime":"12:00","hours":hours,
            "remark":"架空の試験日程"}

def confirm_payload(id=PR,version=1):
    return {"action":"confirm","practiceId":id,"expectedVersion":version}

def prepare(db,ref,row,ext="pdf",mime="application/pdf",magic="PDF",size=1500000):
    db.execute("""INSERT INTO p62_fake_prepared_receipt
       (receipt_ref,ledger_row_id,file_name,mime_type,byte_count,magic_kind,state)
       VALUES(?,?,?,?,?,?,'prepared')""",
       (ref,row,"架空領収書."+ext,mime,size,magic))

def source_readonly():
    gas=(ROOT/"gas-staging/コード.gs").read_text()
    worker=(ROOT/"cloudflare-worker/worker.js").read_text()
    mapping=__import__("json").loads(
       (ROOT/"d1-staging/phase38/api-domain-map.json").read_text())
    for pattern in ("function scheduleData_(", "function scheduleRows_(",
                    "function scheduleChange_(", "function scheduleDeletePlan_(",
                    "function receiptUpload_(", "function receiptDownload_(",
                    "stageReceiptGuard_()", "function ledgerChronologyCompare_(",
                    "function balanceRecalc_(","if(existing.enabled)",
                    "var SCHEDULE_DELETE_TABS_=", "bytes.length>1500000",
                    "target.receiptFileId=file.getId()"):
        assert pattern in gas,"GAS business contract must be re-reviewed: "+pattern
    assert "fetchGasOnce(env.GAS_WEB_APP_URL" in worker
    assert len(mapping["routes"])==47
    assert all(e["routing"]=="GAS_ONLY" for e in mapping["routes"])

def test_schedule_and_cash_immutability(path):
    db=db_init(path)
    admin=p61.login(db,ADMIN,"a")
    member=p61.login(db,MEMBER,"b")
    rejected(lambda:invoke(db,MEMBER,member,"schedule.change",
                           add_payload(),"OP-F62-DENIED-MEMBER"),
             "member unauthorized schedule edit")
    rejected(lambda:invoke(db,ADMIN,admin,"schedule.change",
                           dict(add_payload(),hours=5),"OP-F62-BAD-HOURS"),
             "hours not 2/3/4")
    rejected(lambda:invoke(db,ADMIN,admin,"schedule.change",
                           dict(add_payload(),endTime="08:00"),"OP-F62-BAD-TIME"),
             "end before start")
    rejected(lambda:invoke(db,ADMIN,admin,"schedule.change",
                           dict(add_payload(),date="2026-01-31"),"OP-F62-PAST-DATE"),
             "past schedule add")
    rejected(lambda:invoke(db,ADMIN,admin,"schedule.change",
                           dict(add_payload(),date="2026-02-30"),"OP-F62-INVALID-DATE"),
             "invalid calendar date")
    created=invoke(db,ADMIN,admin,"schedule.change",add_payload(),"OP-F62-ADD-PR1")
    assert created["enabled"] is False and created["version"]==1
    assert db.execute("SELECT count(*) FROM p62_ledger WHERE practice_id=?",(PR,)).fetchone()[0]==0
    rejected(lambda:invoke(db,ADMIN,admin,"schedule.change",
                           add_payload(P2),"OP-F62-DUPLICATE-DATE"),
             "unique date even if unpublished")
    rejected(lambda:invoke(db,ADMIN,admin,"schedule.change",
                           confirm_payload(version=999),"OP-F62-OLD-VERSION"),
             "stale version")
    published=invoke(db,ADMIN,admin,"schedule.change",
                     confirm_payload(),"OP-F62-PUBLISH-PR1")
    assert published["ledgerCreated"] and published["version"]==2
    assert db.execute("SELECT enabled,version,start_time,end_time,hours FROM p62_practice WHERE practice_id=?",
                      (PR,)).fetchone()==(1,2,"09:00","12:00",4)
    assert db.execute("""SELECT row_id,kind,ledger_date,income_yen,expense_yen,balance_yen,status,version
       FROM p62_ledger WHERE practice_id=?""",(PR,)).fetchone()==(
       "P-"+PR,"practice","2026-02-01",0,0,1000,"open",1)
    # Explicit operation-ID inspection is read only; never replay a POST automatically.
    again=invoke(db,ADMIN,admin,"schedule.change",
                 confirm_payload(),"OP-F62-PUBLISH-PR1")
    assert again["reconciled_read_only"] and again["ledgerCreated"]
    assert db.execute("SELECT count(*) FROM p62_ledger WHERE practice_id=?",
                      (PR,)).fetchone()==(1,)
    rejected(lambda:invoke(db,ADMIN,admin,"schedule.change",
                           dict(add_payload(),action="edit",expectedVersion=2),
                           "OP-F62-EDIT-PUBLISHED"),
             "published schedule cannot be edited")
    rejected(lambda:invoke(db,ADMIN,admin,"schedule.change",
                           {"action":"delete","practiceId":PR,"expectedVersion":2},
                           "OP-F62-DELETE-ARCHIVE-REQUIRED"),
             "delete requires cross-domain archive")
    # Schedule publication is one transaction, including ledger + append-only audit.
    add2=add_payload(P2,"2026-02-02")
    invoke(db,ADMIN,admin,"schedule.change",add2,"OP-F62-ADD-PR2")
    db.execute("""CREATE TRIGGER p62_fake_fail_audit BEFORE INSERT ON p62_operation_audit
       WHEN NEW.operation_id='OP-F62-FAIL-CONFIRM'
       BEGIN SELECT RAISE(ABORT,'synthetic_audit_failed'); END;""")
    rejected(lambda:invoke(db,ADMIN,admin,"schedule.change",confirm_payload(P2),
                           "OP-F62-FAIL-CONFIRM"),
             "publish and ledger rollback on audit failure")
    assert db.execute("SELECT enabled,version FROM p62_practice WHERE practice_id=?",
                      (P2,)).fetchone()==(0,1)
    assert db.execute("SELECT count(*) FROM p62_ledger WHERE practice_id=?",
                      (P2,)).fetchone()==(0,)
    db.execute("DROP TRIGGER p62_fake_fail_audit")
    invoke(db,ADMIN,admin,"schedule.change",confirm_payload(P2),
           "OP-F62-OK-CONFIRM-2")
    # Existing finalized later row forbids backdated schedule publication.
    db.execute("UPDATE p62_ledger SET status='confirmed' WHERE row_id=?",("P-"+P2,))
    third="PR-FAKE-62000003"
    invoke(db,ADMIN,admin,"schedule.change",add_payload(third,"2026-02-01"),
           "OP-F62-BACKDATE-ADD") if False else None
    # Prior practice already occupies 2026-02-01, choose an earlier date by
    # a separate initialized file below (not by changing a persisted schedule).
    db.close()

def test_ledger_item_payee_and_receipts(path):
    db=db_init(path)
    admin=p61.login(db,ADMIN,"c")
    duty_earlier=p61.login(db,DUTY,"d")
    db.execute("INSERT INTO duty_teams(team_id,team_name,active) VALUES('T-F62','架空当番',1)")
    db.execute("INSERT INTO team_memberships(team_id,member_id,active) VALUES('T-F62',?,1)",(DUTY,))
    assert not p61.eligible(db,DUTY,duty_earlier,"member")
    duty=p61.login(db,DUTY,"e")
    invoke(db,DUTY,duty,"schedule.change",add_payload(),"OP-F62-DUTY-ADD")
    invoke(db,DUTY,duty,"schedule.change",confirm_payload(),"OP-F62-DUTY-PUBLISH")
    reimb={"action":"add","kind":"reimbursement","rowId":REIMB,
           "date":"2026-02-01","item":"架空シャトル","payee":"架空立替者","amount":200}
    rejected(lambda:invoke(db,ADMIN,admin,"ledger.change",
                           dict(reimb,payee=""),"OP-F62-REIMB-NO-PAYEE"),
             "reimbursement requires payee")
    rejected(lambda:invoke(db,ADMIN,admin,"ledger.change",
                           dict(reimb,amount=0),"OP-F62-REIMB-ZERO"),
             "reimbursement requires positive amount")
    out=invoke(db,ADMIN,admin,"ledger.change",reimb,"OP-F62-REIMBURSEMENT")
    assert "架空シャトル" in out["label"] and "架空立替者" in out["label"]
    assert db.execute("SELECT income_yen,expense_yen,item,payee,balance_yen FROM p62_ledger WHERE row_id=?",
                      (REIMB,)).fetchone()==(0,200,"架空シャトル","架空立替者",800)
    oth={"action":"add","kind":"other","rowId":OTHER,"date":"2026-02-01",
         "label":"架空協賛","income":100,"expense":0}
    invoke(db,ADMIN,admin,"ledger.change",oth,"OP-F62-OTHER-ADD")
    assert db.execute("SELECT balance_yen FROM p62_ledger WHERE row_id=?",
                      (OTHER,)).fetchone()==(900,)
    # No binary file is uploaded or read. Receipt proof is fictional server-held metadata.
    prepare(db,"R-F62-PREP-A","P-"+PR)
    rejected(lambda:invoke(db,ADMIN,admin,"receipt.upload",
        {"rowId":OTHER,"expectedVersion":1,"preparedReceiptRef":"R-F62-PREP-A"},
        "OP-F62-OTHER-RECEIPT"),"receipt not for other row")
    prepare(db,"R-F62-BAD","P-"+PR,ext="exe",mime="image/png",magic="PDF",size=2)
    rejected(lambda:invoke(db,ADMIN,admin,"receipt.upload",
        {"rowId":"P-"+PR,"expectedVersion":1,"preparedReceiptRef":"R-F62-BAD"},
        "OP-F62-BAD-FILE"),"mime, size and magic checked by storage adapter")
    payload={"rowId":"P-"+PR,"expectedVersion":1,"preparedReceiptRef":"R-F62-PREP-A"}
    db.execute("""CREATE TRIGGER p62_fake_fail_receipt_audit BEFORE INSERT ON p62_operation_audit
       WHEN NEW.operation_id='OP-F62-RECEIPT-FAIL'
       BEGIN SELECT RAISE(ABORT,'synthetic_receipt_audit_failed'); END;""")
    rejected(lambda:invoke(db,ADMIN,admin,"receipt.upload",payload,"OP-F62-RECEIPT-FAIL"),
             "receipt ref/version and storage state must rollback with audit")
    assert db.execute("SELECT receipt_ref,version FROM p62_ledger WHERE row_id=?",
                      ("P-"+PR,)).fetchone()==("",1)
    assert db.execute("SELECT state FROM p62_fake_prepared_receipt WHERE receipt_ref='R-F62-PREP-A'").fetchone()==("prepared",)
    db.execute("DROP TRIGGER p62_fake_fail_receipt_audit")
    ok=invoke(db,ADMIN,admin,"receipt.upload",payload,"OP-F62-RECEIPT-ATTACH")
    assert ok["version"]==2 and not ok["replaced"]
    assert db.execute("SELECT balance_yen FROM p62_ledger WHERE row_id=?",
                      ("P-"+PR,)).fetchone()==(1000,)
    rejected(lambda:invoke(db,ADMIN,admin,"receipt.upload",payload,
                           "OP-F62-RECEIPT-STALE"),"receipt CAS stale")
    prepare(db,"R-F62-PREP-B","P-"+PR,ext="png",mime="image/png",magic="PNG",size=500)
    changed=invoke(db,ADMIN,admin,"receipt.upload",
                   {"rowId":"P-"+PR,"expectedVersion":2,"preparedReceiptRef":"R-F62-PREP-B"},
                   "OP-F62-RECEIPT-REPLACE")
    assert changed["replaced"] and changed["version"]==3
    assert db.execute("""SELECT old_receipt_ref,new_receipt_ref FROM p62_retained_receipt_history
       WHERE ledger_row_id=?""",("P-"+PR,)).fetchone()==("R-F62-PREP-A","R-F62-PREP-B")
    prepare(db,"R-F62-PREP-C",REIMB,ext="jpg",mime="image/jpeg",magic="JPEG",size=1000)
    assert invoke(db,ADMIN,admin,"receipt.upload",
                  {"rowId":REIMB,"expectedVersion":1,"preparedReceiptRef":"R-F62-PREP-C"},
                  "OP-F62-REIMB-RECEIPT")["receiptAttached"]
    db.execute("UPDATE p62_ledger SET status='confirmed' WHERE row_id=?",("P-"+PR,))
    prepare(db,"R-F62-PREP-D","P-"+PR)
    rejected(lambda:invoke(db,ADMIN,admin,"receipt.upload",
           {"rowId":"P-"+PR,"expectedVersion":3,"preparedReceiptRef":"R-F62-PREP-D"},
           "OP-F62-CONFIRMED-RECEIPT"),"confirmed row receipt locked")
    db.execute("UPDATE duty_teams SET active=0 WHERE team_id='T-F62'")
    rejected(lambda:invoke(db,DUTY,duty,"receipt.upload",
           {"rowId":REIMB,"expectedVersion":2,"preparedReceiptRef":"R-F62-PREP-C"},
           "OP-F62-DUTY-SUSPENDED"),"stale duty session rejected")
    db.close()

def test_backdated_and_parallel(path):
    db=db_init(path)
    admin=p61.login(db,ADMIN,"f")
    first=add_payload(PR,"2026-02-03")
    invoke(db,ADMIN,admin,"schedule.change",first,"OP-F62-LATE-ADD")
    invoke(db,ADMIN,admin,"schedule.change",confirm_payload(PR),"OP-F62-LATE-PUB")
    db.execute("UPDATE p62_ledger SET status='confirmed' WHERE row_id=?",("P-"+PR,))
    earlier=add_payload(P2,"2026-02-01")
    invoke(db,ADMIN,admin,"schedule.change",earlier,"OP-F62-EARLY-ADD")
    rejected(lambda:invoke(db,ADMIN,admin,"schedule.change",confirm_payload(P2),
                           "OP-F62-EARLY-PUBLISH"),
             "later confirmed protects backdated publication")
    reimb={"action":"add","kind":"reimbursement","rowId":REIMB,
           "date":"2026-02-01","item":"架空費目","payee":"架空立替者","amount":100}
    rejected(lambda:invoke(db,ADMIN,admin,"ledger.change",reimb,
                           "OP-F62-BACKDATED-REIMBURSE"),
             "later confirmed protects reimbursement")
    assert db.execute("SELECT enabled FROM p62_practice WHERE practice_id=?",
                      (P2,)).fetchone()==(0,)
    assert db.execute("SELECT count(*) FROM p62_ledger WHERE row_id=?",(REIMB,)).fetchone()==(0,)
    db.close()

    db=db_init(path.parent/"parallel.sqlite")
    admin=p61.login(db,ADMIN,"g")
    invoke(db,ADMIN,admin,"schedule.change",add_payload(),"OP-F62-PAR-ADD")
    db.close()
    def worker(i):
        d=p61.connect(path.parent/"parallel.sqlite")
        try:
            return invoke(d,ADMIN,admin,"schedule.change",
                          confirm_payload(),"OP-F62-PAR-PUBLISH")
        finally:d.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        results=list(ex.map(worker,range(8)))
    assert sum(1 for x in results if x.get("reconciled_read_only"))==7,results
    assert sum(1 for x in results if not x.get("reconciled_read_only"))==1,results
    d=p61.connect(path.parent/"parallel.sqlite")
    assert d.execute("SELECT count(*) FROM p62_ledger WHERE practice_id=?",(PR,)).fetchone()==(1,)
    assert d.execute("SELECT count(*) FROM p62_operation_audit WHERE operation_id='OP-F62-PAR-PUBLISH'").fetchone()==(1,)
    d.close()

def main():
    source_readonly()
    with tempfile.TemporaryDirectory(prefix="p62-synthetic-metadata-only-") as temp:
        root=pathlib.Path(temp)
        test_schedule_and_cash_immutability(root/"schedule.sqlite")
        test_ledger_item_payee_and_receipts(root/"receipts.sqlite")
        test_backdated_and_parallel(root/"chronology.sqlite")
    print("PHASE62_NEW_DATE_UNIQUE_UNPUBLISHED_EDIT_AND_ATOMIC_PUBLISH_PASS")
    print("PHASE62_BACKDATED_FINALIZED_BALANCE_AND_AUDIT_ROLLBACK_PASS")
    print("PHASE62_RECEIPT_ITEM_PAYEE_CAS_FAKE_METADATA_RETAIN_OLD_PASS")
    print("PHASE62_DUTY_EPOCH_AND_EIGHT_PARALLEL_SINGLE_CONFIRM_PASS")
    print("PHASE62_FAKE_SQLITE_ONLY_NO_ACTUAL_DRIVE_FILE_ACL_OR_D1_DEPLOY")

if __name__=="__main__":
    main()
