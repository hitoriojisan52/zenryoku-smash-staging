#!/usr/bin/env python3
"""Phase69 fresh-app-only attached receipt anchor lifecycle laboratory."""
import concurrent.futures
import hashlib
import importlib.util
import json
import pathlib
import sqlite3
import tempfile

ROOT=pathlib.Path(__file__).resolve().parents[1]
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

base=load("p69_base","tests/check-d1-phase65-schedule-delete-offline.py")
p69=load("p69_model","d1-staging/phase69/fictional_stable_receipt_anchor.py")
p61=base.p61
p62=base.p62
p63=base.p63
PR=base.PR
ADMIN=base.ADMIN
MEMBER=base.MEMBER
ROW="P-"+PR
OP_DELETE="P69-DELETE-OP-0000001"
FILES=[
  ("P69-RECEIPT-OP-00001",b"%PDF-fake-p69-initial","fake-initial.pdf"),
  ("P69-RECEIPT-OP-00002",b"%PDF-fake-p69-replaced","fake-replaced.pdf")
]
def alias(op):
    return "FAKEFILE-"+hashlib.sha256(op.encode()).hexdigest()[:32]
def sha(raw):
    return hashlib.sha256(raw).hexdigest()
def denied(action,reason):
    try:
        action()
    except (p69.Denied,sqlite3.IntegrityError,p63.Blocked):
        return
    raise AssertionError("unsafe request accepted: "+reason)

def setup(home,name):
    db,auth,member=base.setup(home/(name+".sqlite"))
    db.executescript((ROOT/"d1-staging/phase69/fictional-stable-ledger-anchor-schema.sql").read_text())
    drive=sqlite3.connect(home/(name+"-fake-drive.sqlite"),isolation_level=None,timeout=12)
    p63.drive_setup(drive)
    db.execute("""INSERT INTO p69_ledger_anchor
       (row_id,practice_id,lifecycle) VALUES(?,?,'active')""",(ROW,PR))
    return db,drive,auth,member

def append_receipt(db,drive,entry,replace=None,event_complete=True,state="attached"):
    op,body,name=entry
    ref=alias(op)
    if state!="pending":
        drive.execute("""INSERT INTO fake_drive
           (file_alias,op_id,parent_alias,acl_snapshot,file_name,
            mime_type,file_sha,file_blob) VALUES(?,?,?,?,?,?,?,?)""",
            (ref,op,p63.APPROVED_PARENT,p63.APPROVED_ACL,name,
             "application/pdf",sha(body),body))
    db.execute("""INSERT INTO p69_receipt_intent
       (op_id,ledger_anchor_id,state,file_alias,file_sha256)
       VALUES(?,?,?,?,?)""",
       (op,ROW,state,ref if state!="pending" else None,sha(body)))
    kinds=["prepare","observe","attach"] if event_complete else ["prepare","observe"]
    if state=="pending": kinds=["prepare"]
    elif state=="observed": kinds=["prepare","observe"]
    for kind in kinds:
        db.execute("INSERT INTO p69_receipt_event(op_id,event_kind) VALUES(?,?)",(op,kind))
    if replace is not None:
        db.execute("""INSERT INTO p69_receipt_replaced(op_id,old_file_alias,new_file_alias)
                      VALUES(?,?,?)""",(op,replace,ref))
    if state=="attached":
        db.execute("UPDATE p62_ledger SET receipt_ref=? WHERE row_id=?",(ref,ROW))
    return ref

def populate(home,name="ok",count=2,with_relations=False):
    db,drive,auth,member=setup(home,name)
    prev=None
    for idx in range(count):
        prev=append_receipt(db,drive,FILES[idx],prev)
    if with_relations:
        base.seed_relations(db,auth,member)
    return db,drive,auth,member

def unchanged(db,expected_intents=1):
    assert db.execute("SELECT COUNT(*) FROM p62_practice WHERE practice_id=?",(PR,)).fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p62_ledger WHERE row_id=?",(ROW,)).fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(0,)
    assert db.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(0,)
    assert db.execute("SELECT COUNT(*) FROM p69_archive_receipt_manifest").fetchone()==(0,)
    assert db.execute("SELECT lifecycle FROM p69_ledger_anchor WHERE row_id=?",(ROW,)).fetchone()==("active",)
    assert db.execute("SELECT COUNT(*) FROM p69_receipt_intent").fetchone()==(expected_intents,)

def test_attached_replacements_and_archive(home):
    db,drive,auth,member=populate(home,"success",2,True)
    before_drive=drive.execute("""SELECT file_alias,parent_alias,acl_snapshot,file_sha,file_blob
                                  FROM fake_drive ORDER BY file_alias""").fetchall()
    denied(lambda:p69.preview(db,drive,MEMBER,member,PR,2),"general member cannot delete schedule")
    prev=p69.preview(db,drive,ADMIN,auth,PR,2)
    assert prev["read_only"] and prev["canDelete"]
    assert prev["counts"]["領収書参照"]==2
    assert prev["counts"]["領収書イベント"]==6
    assert prev["counts"]["領収書置換履歴"]==1
    assert prev["counts"]["出欠回答"]==2
    assert "FAKEFILE-" not in json.dumps(prev)
    denied(lambda:p69.execute(db,drive,ADMIN,auth,PR,700,OP_DELETE),"version CAS stale")
    result=p69.execute(db,drive,ADMIN,auth,PR,2,OP_DELETE)
    assert result["archived"] and result["removed"]["領収書参照"]==2
    assert "FAKEFILE-" not in json.dumps(result)
    assert db.execute("SELECT COUNT(*) FROM p69_active_practice_ledger").fetchone()==(0,)
    assert db.execute("SELECT COUNT(*) FROM p62_practice WHERE practice_id=?",(PR,)).fetchone()==(0,)
    assert db.execute("SELECT COUNT(*) FROM p62_ledger WHERE row_id=?",(ROW,)).fetchone()==(0,)
    assert db.execute("SELECT lifecycle,archive_operation_id FROM p69_ledger_anchor WHERE row_id=?",
                      (ROW,)).fetchone()==("archived",OP_DELETE)
    assert db.execute("SELECT COUNT(*) FROM p69_receipt_intent").fetchone()==(2,)
    assert db.execute("SELECT COUNT(*) FROM p69_receipt_event").fetchone()==(6,)
    assert db.execute("SELECT COUNT(*) FROM p69_receipt_replaced").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p69_archive_receipt_manifest").fetchone()==(2,)
    snap=db.execute("SELECT snapshot_json,snapshot_sha256 FROM p65_schedule_archive").fetchone()
    assert p69.digest(snap[0])==snap[1]
    data=json.loads(snap[0])
    assert len(data["approvedAStableReceipts"]["events"])==6
    assert len(data["approvedAStableReceipts"]["manifest"])==2
    assert len(data["approvedAStableReceipts"]["replacements"])==1
    assert data["ledger"][0][12]==alias(FILES[1][0])
    assert db.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(1,)
    assert drive.execute("""SELECT file_alias,parent_alias,acl_snapshot,file_sha,file_blob
                             FROM fake_drive ORDER BY file_alias""").fetchall()==before_drive
    meta=p69.inspect_admin_read_only(db,ADMIN,auth,PR)
    assert meta["hashVerified"] and meta["receiptReferenceCount"]==2
    assert meta["attendanceRows"]==2 and meta["receiptEventCount"]==6
    assert "FAKEFILE-" not in json.dumps(meta)
    denied(lambda:p69.inspect_admin_read_only(db,MEMBER,member,PR),
           "non-admin cannot see archive counts")
    again=p69.execute(db,drive,ADMIN,auth,PR,2,OP_DELETE)
    assert again["reconciled_read_only"]
    denied(lambda:p69.execute(db,drive,ADMIN,auth,PR,2,OP_DELETE+"DIFFERENT"),
           "new operation id cannot delete already archived practice")
    denied(lambda:p69.execute(db,drive,ADMIN,auth,"PR-OTHER",2,OP_DELETE),
           "operation ID replay with different target")
    denied(lambda:db.execute("DELETE FROM p69_receipt_event"),"cannot erase event chain")
    denied(lambda:db.execute("DELETE FROM p69_ledger_anchor"),"cannot erase anchor")
    denied(lambda:db.execute("UPDATE p69_ledger_anchor SET lifecycle='active'"),
           "cannot resurrect ledger anchor")
    denied(lambda:db.execute("UPDATE p69_archive_receipt_manifest SET file_alias='FAKE-WRONG'"),
           "cannot forge immutable archive manifest")
    denied(lambda:db.execute("UPDATE p69_receipt_intent SET state='pending'"),
           "cannot edit immutable receipt history")
    denied(lambda:db.execute("INSERT INTO p69_receipt_event(op_id,event_kind) VALUES(?,?)",
           (FILES[0][0],"attach")),"no archive event append")
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    denied(lambda:p69.inspect_admin_read_only(db,ADMIN,auth,PR),
           "demoted admin session must fail")
    db.close();drive.close()

def test_fail_closed_edges(home):
    cases=("pending","observed","missing_event","broken_replacement",
           "noncurrent_chain","acl","parent","bytes","missing_drive",
           "legacy_intent","prepared","retained","shadow","match_hold","unanchored")
    for label in cases:
        db,drive,auth,_=setup(home,label)
        if label=="unanchored":
            db.execute("INSERT INTO p69_ledger_anchor(row_id,practice_id,lifecycle) VALUES('P-UNLINKED',?,'active')",
                       (PR,))
        else:
            first=append_receipt(db,drive,FILES[0],
                  event_complete=label!="missing_event",
                  state="pending" if label=="pending" else
                        "observed" if label=="observed" else "attached")
            if label in ("broken_replacement","noncurrent_chain"):
                second=append_receipt(db,drive,FILES[1],
                  replace="FAKEFILE-WRONG" if label=="broken_replacement" else None)
            if label=="acl":
                drive.execute("UPDATE fake_drive SET acl_snapshot='PUBLIC'")
            elif label=="parent":
                drive.execute("UPDATE fake_drive SET parent_alias='FOREIGN'")
            elif label=="bytes":
                drive.execute("UPDATE fake_drive SET file_blob=X'00010203'")
            elif label=="missing_drive":
                drive.execute("DELETE FROM fake_drive")
            elif label=="legacy_intent":
                p63.prepare(db,ADMIN,auth,"P69-LEGACY-INTENT-001",ROW,1,
                            "legacy.pdf","application/pdf",b"%PDF-synthetic")
            elif label=="prepared":
                db.execute("""INSERT INTO p62_fake_prepared_receipt
                   (receipt_ref,ledger_row_id,file_name,mime_type,byte_count,
                    magic_kind,state) VALUES(?,?,?,?,?,'PDF','prepared')""",
                    ("FAKE-PREP-P69",ROW,"fake.pdf","application/pdf",10))
            elif label=="retained":
                db.execute("""INSERT INTO p62_retained_receipt_history
                  (ledger_row_id,old_receipt_ref,new_receipt_ref,operation_id)
                  VALUES(?,?,?,?)""",(ROW,"OLD-REF-P69",first,"P69-OLD-001"))
            elif label=="shadow":
                db.execute("""INSERT INTO p65_related
                  (source_name,record_id,practice_id)
                  VALUES('receipt_history_shadow','P69-SHADOW',?)""",(PR,))
            elif label=="match_hold":
                db.execute("INSERT INTO p64_match_lock VALUES(?,1,1)",(PR,))
        denied(lambda:p69.execute(db,drive,ADMIN,auth,PR,2,OP_DELETE),
               label+" must fail without dropping immutable evidence")
        unchanged(db,expected_intents=0 if label=="unanchored" else
                  2 if label in ("broken_replacement","noncurrent_chain") else 1)
        db.close();drive.close()

def test_confirmed_balance_and_audit_rollback(home):
    db,drive,auth,_=populate(home,"balance",1)
    before=p62.ledger_rows(db)
    db.execute("UPDATE p62_ledger SET income_yen=300 WHERE row_id=?",(ROW,))
    p62.recalc(db,before)
    db.execute("""INSERT INTO p62_ledger
       (row_id,kind,ledger_date,label,income_yen,expense_yen,
        balance_yen,status,version)
       VALUES('O-P69-LATE','other','2026-03-01','架空確定行',100,0,1400,'confirmed',1)""")
    denied(lambda:p69.execute(db,drive,ADMIN,auth,PR,2,OP_DELETE),
           "deletion would move later confirmed balance")
    unchanged(db)
    db.close();drive.close()
    db,drive,auth,_=populate(home,"audit_fail",2,True)
    db.execute("""CREATE TRIGGER p69_fail_audit BEFORE INSERT ON p65_operation_audit
       BEGIN SELECT RAISE(ABORT,'fake audit failed'); END""")
    denied(lambda:p69.execute(db,drive,ADMIN,auth,PR,2,OP_DELETE),
           "audit insert failure must roll back entire D1 transaction")
    unchanged(db,2)
    assert db.execute("SELECT COUNT(*) FROM p64_attendance WHERE practice_id=?",
                      (PR,)).fetchone()==(2,)
    assert db.execute("SELECT COUNT(*) FROM p69_receipt_event").fetchone()==(6,)
    assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(2,)
    db.close();drive.close()

def test_same_op_eight_parallel(home):
    db,drive,auth,_=populate(home,"parallel",2)
    dbpath=home/"parallel.sqlite"
    drivepath=home/"parallel-fake-drive.sqlite"
    db.close();drive.close()
    def worker(_):
        app=p61.connect(dbpath)
        fake=sqlite3.connect(drivepath,isolation_level=None,timeout=12)
        try:
            return p69.execute(app,fake,ADMIN,auth,PR,2,"P69-PARALLEL-SAME-OP")
        finally:
            fake.close();app.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as workers:
        outcome=list(workers.map(worker,range(8)))
    assert sum(bool(x.get("reconciled_read_only")) for x in outcome)==7
    assert sum(not x.get("reconciled_read_only") for x in outcome)==1
    db=p61.connect(dbpath)
    assert db.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p69_archive_receipt_manifest").fetchone()==(2,)
    db.close()

def test_unmodified_business_contract():
    base.source_readonly()
    schema=(ROOT/"d1-staging/phase69/fictional-stable-ledger-anchor-schema.sql").read_text()
    assert "REFERENCES p69_ledger_anchor(row_id)" in schema
    assert "REFERENCES p62_ledger(row_id)" not in schema
    assert "p69_active_practice_ledger" in schema
    code=(ROOT/"d1-staging/phase69/fictional_stable_receipt_anchor.py").read_text()
    assert "DriveApp" not in code and "import requests" not in code
    routes=json.loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())["routes"]
    assert len(routes)==47 and all(r["routing"]=="GAS_ONLY" for r in routes)

def main():
    test_unmodified_business_contract()
    with tempfile.TemporaryDirectory(prefix="phase69-synthetic-new-app-") as root:
        home=pathlib.Path(root)
        test_attached_replacements_and_archive(home)
        test_fail_closed_edges(home)
        test_confirmed_balance_and_audit_rollback(home)
        test_same_op_eight_parallel(home)
    print("PHASE69_NEW_APP_STABLE_ANCHOR_IMMUTABLE_ATTACHED_CHAIN_PASS")
    print("PHASE69_EXTERNAL_PROOF_FAIL_CLOSED_CONFIRMED_BALANCE_AUDIT_ROLLBACK_PASS")
    print("PHASE69_EIGHT_PARALLEL_ONE_DELETE_SEVEN_REPLAY_PASS")
    print("PHASE69_NO_REAL_D1_DRIVE_GAS_LINE_47_API_SWITCH_OR_PRODUCTION")
if __name__=="__main__":
    main()
