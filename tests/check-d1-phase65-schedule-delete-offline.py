#!/usr/bin/env python3
"""Phase65 fake-D1 schedule delete recovery and linked-data regressions."""
import concurrent.futures
import importlib.util
import pathlib
import sqlite3
import tempfile

ROOT=pathlib.Path(__file__).resolve().parents[1]
def load(name,rel):
    spec=importlib.util.spec_from_file_location(name,ROOT/rel)
    obj=importlib.util.module_from_spec(spec);spec.loader.exec_module(obj);return obj
p61=load("p65_p61","tests/check-d1-phase61-approved-fence-privacy-offline.py")
p62=load("p65_p62","d1-staging/phase62/fictional_schedule_receipt.py")
p63=load("p65_p63","d1-staging/phase63/fictional_drive_saga.py")
p64=load("p65_p64","d1-staging/phase64/fictional_participation_visitor.py")
p65=load("p65_model","d1-staging/phase65/fictional_schedule_delete.py")
ADMIN, MEMBER=p61.ADMIN,p61.MEMBER
PR="PR-FAKE-65000001"
VR="VR-FAKE-65000001"
PV="PV-FAKE-65000001"
OP="P65-DELETE-OP-000001"

def denied(fn,why):
    try:
        fn()
    except (p65.Denied,p62.Denied,p63.Blocked,p64.Denied,sqlite3.IntegrityError):
        return
    raise AssertionError("wrongly allowed: "+why)

def setup(path):
    db=p61.fixture(path)
    for f in ("d1-staging/phase62/fictional-schedule-receipt-schema.sql",
              "d1-staging/phase63/fictional-drive-d1-saga.sql",
              "d1-staging/phase64/fictional-participation-visitor-schema.sql",
              "d1-staging/phase65/fictional-schedule-delete-schema.sql"):
        db.executescript((ROOT/f).read_text())
    db.execute("""INSERT INTO p62_ledger
        (row_id,kind,ledger_date,label,income_yen,expense_yen,balance_yen,status,version)
        VALUES('OPEN-P65','opening','2026-01-01','架空残高',0,0,1000,'confirmed',1)""")
    auth=p61.login(db,ADMIN,"a")
    member=p61.login(db,MEMBER,"b")
    p62.do_mutation(db,ADMIN,auth,"schedule.change",{
      "action":"add","practiceId":PR,"date":"2026-02-01",
      "place":"架空体育館","hours":3,"startTime":"09:00",
      "endTime":"12:00","remark":"架空"},"P65-ADD-000000000001")
    p62.do_mutation(db,ADMIN,auth,"schedule.change",{
      "action":"confirm","practiceId":PR,"expectedVersion":1},
      "P65-CONFIRM-00000001")
    return db,auth,member

def source_readonly():
    s=(ROOT/"gas-staging/コード.gs").read_text()
    a=__import__("json").loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())
    for marker in ("var SCHEDULE_DELETE_TABS_=","function scheduleDeleteTargets_(",
        "function scheduleArchiveHas_(","function scheduleDeletePlan_(",
        "function scheduleArchivePrepare_(","function scheduleDeleteExecute_(",
        "function scheduleDeletePreview_(","SpreadsheetApp.flush();",
        "if(affected.some(function(r){return r.status==='confirmed';}))",
        "counts['全体収支管理表']=affected.length",
        "function balanceRecalc_("):
        assert marker in s,"GAS deletion contract changed: "+marker
    assert len(a["routes"])==47 and all(x["routing"]=="GAS_ONLY" for x in a["routes"])

def seed_relations(db,auth,member):
    p64.mutate(db,MEMBER,member,"attendance.submit",
        {"practiceId":PR,"attending":True,"memo":"自分の参加連絡",
         "expectedVersion":None},"P65-ATTEND-000000001")
    p64.mutate(db,MEMBER,member,"visitor.request",
        {"practiceId":PR,"requestId":VR,"participantId":PV,
         "name":"架空ビジター","nameKana":"カクウ","memo":""},
        "P65-VR-000000000001")
    p64.mutate(db,ADMIN,auth,"visitor.decide",
        {"practiceId":PR,"requestId":VR,"action":"approve",
         "expectedVersion":0},"P65-APPROVE-00000001")
    db.execute("INSERT INTO p64_payment VALUES(?,?,0)",(PR,PV))
    db.execute("INSERT INTO p64_match_lock VALUES(?,1,0)",(PR,))
    # Synthetic names mimic exactly the existing 8 tab families.
    for kind,name in [("cash","C-1"),("match_session","S-1"),
                     ("match_revision","REV-1"),("match_history","H-1"),
                     ("share_link","L-1")]:
        db.execute("""INSERT INTO p65_related (source_name,record_id,practice_id)
                      VALUES(?,?,?)""",(kind,name,PR))

def test_archive_atomic_and_history(path):
    db,auth,member=setup(path)
    denied(lambda:p65.preview(db,MEMBER,member,PR,2),"general member cannot admin-delete")
    seed_relations(db,auth,member)
    prev=p65.preview(db,ADMIN,auth,PR,2)
    assert prev["read_only"] and prev["counts"]["全体収支管理表"]==1
    assert prev["counts"]["出欠回答"]==2
    assert prev["counts"]["ビジター申請"]==1
    assert prev["counts"]["試合版管理"]==1
    assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(0,)
    denied(lambda:p65.execute(db,ADMIN,auth,PR,900,OP),"stale version")
    result=p65.execute(db,ADMIN,auth,PR,2,OP)
    assert result["archived"] and result["removed"]["出欠回答"]==2
    assert db.execute("SELECT COUNT(*) FROM p62_practice WHERE practice_id=?",(PR,)).fetchone()==(0,)
    for name in ("p62_ledger","p64_attendance","p64_payment","p64_visitor",
                 "p64_match_lock","p65_related"):
        col="row_id" if name=="p62_ledger" else "practice_id"
        assert db.execute(f"SELECT COUNT(*) FROM {name} WHERE {col}=?",
              ("P-"+PR if name=="p62_ledger" else PR,)).fetchone()==(0,)
    arch=p65.inspect_archive_read_only(db,ADMIN,auth,PR)
    assert arch["hashVerified"] and arch["attendanceRows"]==2
    assert p65.execute(db,ADMIN,auth,PR,2,OP)["reconciled_read_only"]
    denied(lambda:p65.execute(db,ADMIN,auth,PR,2,OP+"-other"),
           "cannot delete archived date again")
    denied(lambda:p65.execute(db,MEMBER,member,PR,2,OP),
           "same operation ID different actor")
    denied(lambda:db.execute("DELETE FROM p65_schedule_archive WHERE practice_id=?",(PR,)),
           "archive immutable")
    db.close()

def test_hold_pending_receipt_and_audit_failure(path):
    db,auth,member=setup(path)
    original=p63.prepare(db,ADMIN,auth,"P65-PREPARED-DRIVE-001",
         "P-"+PR,1,"p65.pdf","application/pdf",b"%PDF-fake-p65")
    assert original["state"]=="pending"
    denied(lambda:p65.execute(db,ADMIN,auth,PR,2,OP),
           "cannot orphan pending new Drive receipt intent")
    assert db.execute("SELECT COUNT(*) FROM p62_practice").fetchone()==(1,)
    # A new independent fixture, not deletion of an actual/old receipt.
    db.close()
    path=path.parent/"rollback.sqlite"
    db,auth,member=setup(path)
    db.execute("""CREATE TRIGGER p65_fail_audit BEFORE INSERT ON p65_operation_audit
        BEGIN SELECT RAISE(ABORT,'simulated audit failure'); END""")
    denied(lambda:p65.execute(db,ADMIN,auth,PR,2,OP),
           "a failed audit must rollback archive and ALL child deletions")
    assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(0,)
    assert db.execute("SELECT COUNT(*) FROM p62_practice WHERE practice_id=?",(PR,)).fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p62_ledger WHERE row_id=?",("P-"+PR,)).fetchone()==(1,)
    db.execute("DROP TRIGGER p65_fail_audit")
    db.execute("UPDATE p62_ledger SET status='confirmed' WHERE row_id=?",("P-"+PR,))
    denied(lambda:p65.preview(db,ADMIN,auth,PR,2),"confirmed row cannot be deleted")
    db.execute("UPDATE p62_ledger SET status='open' WHERE row_id=?",("P-"+PR,))
    db.execute("INSERT INTO p64_match_lock VALUES(?,0,1)",(PR,))
    denied(lambda:p65.execute(db,ADMIN,auth,PR,2,OP),
           "unfinished match deletion archive block")
    db.close()

def test_later_confirmed_balance(path):
    db,auth,_=setup(path)
    original=p62.ledger_rows(db)
    db.execute("UPDATE p62_ledger SET income_yen=300 WHERE row_id=?",("P-"+PR,))
    p62.recalc(db,original)
    db.execute("""INSERT INTO p62_ledger(row_id,kind,ledger_date,label,
        income_yen,expense_yen,balance_yen,status,version)
        VALUES('O-FAKE-65000001','other','2026-03-01','架空後行',
          100,0,1400,'confirmed',1)""")
    denied(lambda:p65.preview(db,ADMIN,auth,PR,2),
           "later confirmed row balance must not change")
    assert db.execute("SELECT income_yen FROM p62_ledger WHERE row_id=?",("P-"+PR,)).fetchone()==(300,)
    db.close()

def test_parallel(path):
    db,auth,member=setup(path)
    db.close()
    def one(_):
        d=p61.connect(path)
        try:
            return p65.execute(d,ADMIN,auth,PR,2,"P65-8-SAME-OP-00001")
        finally:d.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results=list(pool.map(one,range(8)))
    assert sum(x.get("reconciled_read_only",False) for x in results)==7
    assert sum(not x.get("reconciled_read_only",False) for x in results)==1
    d=p61.connect(path)
    assert d.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(1,)
    assert d.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(1,)
    d.close()

def test_phase66_admin_only_archive_read(path):
    db,auth,member=setup(path)
    p65.execute(db,ADMIN,auth,PR,2,"P66-ADMIN-ARCH-000001")
    # A duty person may operate under the existing business permission, but
    # must never read archive contents or even private archive row counts.
    db.execute("INSERT INTO duty_teams(team_id,team_name,active) VALUES('T-P66','架空当番',1)")
    db.execute("INSERT INTO team_memberships(team_id,member_id,active) VALUES('T-P66',?,1)",
               (p61.DUTY,))
    duty_auth=p61.login(db,p61.DUTY,"d")
    assert p61.eligible(db,p61.DUTY,duty_auth,"duty")
    denied(lambda:p65.inspect_archive_read_only(db,p61.DUTY,duty_auth,PR),
           "current duty is not an archive reader")
    denied(lambda:p65.inspect_archive_read_only(db,MEMBER,member,PR),
           "general member is not an archive reader")
    assert p65.inspect_archive_read_only(db,ADMIN,auth,PR)["hashVerified"]
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    denied(lambda:p65.inspect_archive_read_only(db,ADMIN,auth,PR),
           "revoked former administrator session cannot read archive")
    backup=p61.login(db,p61.BACKUP,"q")
    assert p65.inspect_archive_read_only(db,p61.BACKUP,backup,PR)["hashVerified"]
    assert db.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(1,)
    db.close()


def test_phase66_all_receipt_reference_forms_fail_closed(home):
    # Independently seed each synthetic pointer: p63 intent alone is not an
    # exhaustive proof that a linked Drive receipt does not exist.
    def seed_direct(db):
        db.execute("UPDATE p62_ledger SET receipt_ref='FAKE-REF-P66' WHERE row_id=?",
                   ("P-"+PR,))
    def seed_history(db):
        db.execute("""INSERT INTO p62_retained_receipt_history
             (ledger_row_id,old_receipt_ref,new_receipt_ref,operation_id)
             VALUES(?,?,?,?)""",
             ("P-"+PR,"FAKE-OLD-P66","FAKE-NEW-P66","P66-HISTORY-000001"))
    def seed_prepared(db):
        db.execute("""INSERT INTO p62_fake_prepared_receipt
             (receipt_ref,ledger_row_id,file_name,mime_type,byte_count,magic_kind)
             VALUES(?,?,?,?,?,?)""",
             ("FAKE-PREPARED-P66","P-"+PR,"test.pdf","application/pdf",12,"PDF"))
    def seed_shadow(db):
        db.execute("""INSERT INTO p65_related
             (source_name,record_id,practice_id,info)
             VALUES('receipt_history_shadow','R-FAKE-P66',?,'{}')""",(PR,))
    home.mkdir(parents=True,exist_ok=True)
    for label,seed in [("direct",seed_direct),("retained",seed_history),
                       ("prepared",seed_prepared),("shadow",seed_shadow)]:
        db,auth,_=setup(home/(label+".sqlite"))
        seed(db)
        original_ledger=db.execute("SELECT * FROM p62_ledger ORDER BY row_id").fetchall()
        original_related=db.execute("SELECT * FROM p65_related").fetchall()
        denied(lambda:p65.preview(db,ADMIN,auth,PR,2),
               label+" receipt must block preview")
        denied(lambda:p65.execute(db,ADMIN,auth,PR,2,"P66-RECEIPT-OP-000001"),
               label+" receipt must block atomic deletion")
        assert db.execute("SELECT * FROM p62_ledger ORDER BY row_id").fetchall()==original_ledger
        assert db.execute("SELECT * FROM p65_related").fetchall()==original_related
        assert db.execute("SELECT COUNT(*) FROM p62_practice").fetchone()==(1,)
        assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(0,)
        assert db.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(0,)
        db.close()


def main():
    source_readonly()
    with tempfile.TemporaryDirectory(prefix="phase65-fake-delete-") as tmp:
        home=pathlib.Path(tmp)
        test_archive_atomic_and_history(home/"archive.sqlite")
        test_hold_pending_receipt_and_audit_failure(home/"intent.sqlite")
        test_later_confirmed_balance(home/"later.sqlite")
        test_parallel(home/"parallel.sqlite")
        test_phase66_admin_only_archive_read(home/"admin.sqlite")
        test_phase66_all_receipt_reference_forms_fail_closed(home/"receipts")
    print("PHASE66_ADMIN_ONLY_ARCHIVE_READ_AND_REVOKED_ROLE_DENIED_PASS")
    print("PHASE66_ALL_FOUR_LINKED_RECEIPT_FORMS_BLOCK_DELETE_ATOMIC_PASS")
    print("PHASE65_SCHEDULE_DELETE_PREVIEW_DEPENDENT_SNAPSHOT_ATOMIC_PASS")
    print("PHASE65_IMMUTABLE_ARCHIVE_AUDIT_ROLLBACK_AND_8_PARALLEL_PASS")
    print("PHASE65_PROTECTED_CONFIRMED_BALANCE_AND_UNRESOLVED_DRIVE_HOLD_PASS")
    print("PHASE65_OFFLINE_ONLY_NO_REAL_SHEETS_DRIVE_D1_OR_PRODUCTION")

if __name__=="__main__":
    main()
