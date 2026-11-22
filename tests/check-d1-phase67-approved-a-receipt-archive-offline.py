#!/usr/bin/env python3
"""Phase67 synthetic, approved A receipt-reference archive and rollback tests."""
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
base=load("phase67_test_base","tests/check-d1-phase65-schedule-delete-offline.py")
p67=load("phase67_model","d1-staging/phase67/fictional_approved_a_receipt_archive.py")
p63=base.p63
p61=base.p61
p65=base.p65
p62=base.p62
PR=base.PR
ADMIN=base.ADMIN
REF="FAKEFILE-P67-APPROVED-DATA-ONLY"
OP="P67-DELETE-OP-00000001"
DATA=b"%PDF-fictional-phase67-receipt-only"
FILE_HASH=hashlib.sha256(DATA).hexdigest()

def denied(call,why):
    try:
        call()
    except (p67.Denied,p63.Blocked,sqlite3.IntegrityError):
        return
    raise AssertionError("unsafe operation permitted: "+why)

def setup(path,drive_path,with_receipt=True):
    db,auth,member=base.setup(path)
    db.executescript((ROOT/"d1-staging/phase67/fictional-approved-a-receipt-archive.sql").read_text())
    drive=sqlite3.connect(drive_path,isolation_level=None,timeout=12)
    p63.drive_setup(drive)
    if with_receipt:
        drive.execute("""INSERT INTO fake_drive
          (file_alias,op_id,parent_alias,acl_snapshot,file_name,mime_type,
           file_sha,file_blob) VALUES(?,?,?,?,?,?,?,?)""",
          (REF,"P67-FAKE-FILE-OP",p63.APPROVED_PARENT,p63.APPROVED_ACL,
           "fake.pdf","application/pdf",FILE_HASH,DATA))
        db.execute("UPDATE p62_ledger SET receipt_ref=? WHERE row_id=?",
                   (REF,"P-"+PR))
    return db,drive,auth,member

def assert_unchanged(db):
    assert db.execute("SELECT COUNT(*) FROM p62_practice").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p62_ledger WHERE row_id=?",
                      ("P-"+PR,)).fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(0,)
    assert db.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(0,)
    assert db.execute("SELECT COUNT(*) FROM p67_archived_receipt_reference").fetchone()==(0,)

def test_approved_receipt_atomic(path,drive_path):
    db,drive,auth,member=setup(path,drive_path)
    denied(lambda:p67.preview(db,drive,ADMIN,auth,PR,2),
           "unknown reference custody must be held")
    assert_unchanged(db)
    assert p67.attest_reference(db,drive,ADMIN,auth,"P-"+PR,REF)["attested"]
    assert p67.attest_reference(db,drive,ADMIN,auth,"P-"+PR,REF)["reconciled_read_only"]
    denied(lambda:p67.preview(db,drive,base.MEMBER,member,PR,2),
           "general member cannot delete")
    good=p67.preview(db,drive,ADMIN,auth,PR,2)
    assert good["counts"]["領収書参照"]==1
    assert REF not in json.dumps(good)
    result=p67.execute(db,drive,ADMIN,auth,PR,2,OP)
    assert result["archived"] and result["removed"]["領収書参照"]==1
    assert REF not in json.dumps(result)
    assert db.execute("SELECT COUNT(*) FROM p62_practice").fetchone()==(0,)
    raw=db.execute("SELECT snapshot_json,snapshot_sha256 FROM p65_schedule_archive").fetchone()
    assert p65.digest(raw[0])==raw[1]
    snap=json.loads(raw[0])
    assert snap["approvedReceiptReferences"]==[["P-"+PR,REF,FILE_HASH]]
    assert snap["ledger"][0][12]==REF
    assert db.execute("SELECT file_alias,file_sha256 FROM p67_archived_receipt_reference").fetchone()==(REF,FILE_HASH)
    assert drive.execute("SELECT parent_alias,acl_snapshot,file_blob FROM fake_drive").fetchone()==(
        p63.APPROVED_PARENT,p63.APPROVED_ACL,DATA)
    read=p67.inspect_admin_read_only(db,ADMIN,auth,PR)
    assert read["hashVerified"] and read["receiptReferenceCount"]==1
    assert REF not in json.dumps(read)
    denied(lambda:p67.inspect_admin_read_only(db,base.MEMBER,member,PR),
           "general member cannot inspect archived references")
    assert p67.execute(db,drive,ADMIN,auth,PR,2,OP)["reconciled_read_only"]
    denied(lambda:p67.execute(db,drive,ADMIN,auth,PR,2,OP+"-collision"),
           "same archive cannot be deleted twice")
    denied(lambda:db.execute("DELETE FROM p67_archived_receipt_reference"),
           "immutable reference manifest must not be deleted")
    denied(lambda:db.execute("UPDATE p67_verified_receipt_custody SET evidence_state='server_checked'"),
           "cannot rewrite custody proof")
    db.close();drive.close()

def test_missing_changed_and_unknown_external(home):
    for reason in ("no_custody","missing","acl","parent","hash"):
        db,drive,auth,_=setup(home/(reason+".sqlite"),home/(reason+"-drive.sqlite"))
        if reason!="no_custody":
            p67.attest_reference(db,drive,ADMIN,auth,"P-"+PR,REF)
            if reason=="missing":
                drive.execute("DELETE FROM fake_drive WHERE file_alias=?",(REF,))
            elif reason=="acl":
                drive.execute("UPDATE fake_drive SET acl_snapshot='PUBLIC' WHERE file_alias=?",(REF,))
            elif reason=="parent":
                drive.execute("UPDATE fake_drive SET parent_alias='UNAPPROVED' WHERE file_alias=?",(REF,))
            elif reason=="hash":
                drive.execute("UPDATE fake_drive SET file_blob=X'00010203' WHERE file_alias=?",(REF,))
        denied(lambda:p67.execute(db,drive,ADMIN,auth,PR,2,OP),
               reason+" independent receipt proof must fail closed")
        assert_unchanged(db)
        db.close();drive.close()

def test_history_and_rollback(home):
    for label in ("pending_intent","prepared","retained","shadow","audit_failure","revoked"):
        db,drive,auth,_=setup(home/(label+".sqlite"),home/(label+"-drive.sqlite"))
        if label=="pending_intent":
            p63.prepare(db,ADMIN,auth,"P67-INTENT-00000001","P-"+PR,1,
                        "fake.pdf","application/pdf",DATA)
        elif label=="prepared":
            db.execute("""INSERT INTO p62_fake_prepared_receipt
               (receipt_ref,ledger_row_id,file_name,mime_type,byte_count,
                magic_kind,state) VALUES(?,?,?,?,?,'PDF','prepared')""",
                ("FAKE-PREP-P67","P-"+PR,"fake.pdf","application/pdf",len(DATA)))
        elif label=="retained":
            db.execute("""INSERT INTO p62_retained_receipt_history
                (ledger_row_id,old_receipt_ref,new_receipt_ref,operation_id)
                VALUES(?,?,?,?)""",
                ("P-"+PR,"FAKE-OLD-P67",REF,"P67-RETAIN-0000001"))
        elif label=="shadow":
            db.execute("""INSERT INTO p65_related
                (source_name,record_id,practice_id,info)
                VALUES('receipt_history_shadow','P67-SHADOW',?,'{}')""",(PR,))
        p67_attest = lambda:p67.attest_reference(db,drive,ADMIN,auth,"P-"+PR,REF)
        if label not in ("pending_intent",):
            p67_attest()
        if label=="audit_failure":
            db.execute("""CREATE TRIGGER p67_fail_audit BEFORE INSERT ON p65_operation_audit
               BEGIN SELECT RAISE(ABORT,'simulated audit failure'); END""")
        if label=="revoked":
            db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
        denied(lambda:p67.execute(db,drive,ADMIN,auth,PR,2,OP),
               label+" must not allow partial schedule deletion")
        assert_unchanged(db)
        assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(1,)
        db.close();drive.close()

def test_later_confirmed_balance(home):
    db,drive,auth,_=setup(home/"balance.sqlite",home/"balance-drive.sqlite")
    p67.attest_reference(db,drive,ADMIN,auth,"P-"+PR,REF)
    initial=p62.ledger_rows(db)
    db.execute("UPDATE p62_ledger SET income_yen=300 WHERE row_id=?",("P-"+PR,))
    p62.recalc(db,initial)
    db.execute("""INSERT INTO p62_ledger(row_id,kind,ledger_date,label,
        income_yen,expense_yen,balance_yen,status,version)
        VALUES('O-P67-LATE','other','2026-03-01','後続架空',
               100,0,1400,'confirmed',1)""")
    denied(lambda:p67.execute(db,drive,ADMIN,auth,PR,2,OP),
           "later confirmed balance would be changed")
    assert_unchanged(db)
    db.close();drive.close()

def test_eight_parallel(home):
    path=home/"parallel.sqlite"
    drive_path=home/"parallel-drive.sqlite"
    db,drive,auth,_=setup(path,drive_path)
    p67.attest_reference(db,drive,ADMIN,auth,"P-"+PR,REF)
    db.close();drive.close()
    def race(_):
        connection=p61.connect(path)
        external=sqlite3.connect(drive_path,isolation_level=None,timeout=12)
        try:
            return p67.execute(connection,external,ADMIN,auth,PR,2,"P67-PARALLEL-SAME-OP")
        finally:
            external.close();connection.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results=list(pool.map(race,range(8)))
    assert sum(bool(r.get("reconciled_read_only")) for r in results)==7
    assert sum(not r.get("reconciled_read_only") for r in results)==1
    db=p61.connect(path)
    assert db.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p67_archived_receipt_reference").fetchone()==(1,)
    db.close()

def test_sources_are_untouched():
    base.source_readonly()
    src=(ROOT/"d1-staging/phase67/fictional_approved_a_receipt_archive.py").read_text()
    assert "import requests" not in src and "DriveApp" not in src
    assert "cloudflare" not in src.lower()
    api=json.loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())
    assert len(api["routes"])==47 and all(x["routing"]=="GAS_ONLY" for x in api["routes"])

def main():
    test_sources_are_untouched()
    with tempfile.TemporaryDirectory(prefix="phase67-approved-a-fake-") as root:
        home=pathlib.Path(root)
        test_approved_receipt_atomic(home/"approved.sqlite",home/"approved-drive.sqlite")
        test_missing_changed_and_unknown_external(home)
        test_history_and_rollback(home)
        test_later_confirmed_balance(home)
        test_eight_parallel(home)
    print("PHASE67_A_APPROVED_SYNTHETIC_REFERENCE_PREIMAGE_MANIFEST_PASS")
    print("PHASE67_UNKNOWN_EXTERNAL_ACL_HASH_AND_PENDING_INTENT_FAIL_CLOSED_PASS")
    print("PHASE67_AUDIT_ROLLBACK_ROLE_FENCE_BALANCE_AND_8_PARALLEL_PASS")
    print("PHASE67_NO_REAL_DRIVE_D1_WORKER_LINE_SHEETS_OR_PRODUCTION")
if __name__=="__main__":
    main()
