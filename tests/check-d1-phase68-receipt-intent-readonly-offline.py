#!/usr/bin/env python3
"""Phase68 synthetic immutable Phase63 receipt dependencies and safe hold."""
import importlib.util
import json
import pathlib
import sqlite3
import tempfile

ROOT=pathlib.Path(__file__).resolve().parents[1]
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    obj=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj
base=load("p68_p65tests","tests/check-d1-phase65-schedule-delete-offline.py")
p68=load("p68_model","d1-staging/phase68/fictional_receipt_dependency_preflight.py")
p67=load("p68_p67","d1-staging/phase67/fictional_approved_a_receipt_archive.py")
p63=base.p63
p61=base.p61
p65=base.p65
PR=base.PR
ADMIN=base.ADMIN
DATA=b"%PDF-fake-phase68-new-file"
OP="P68-ATTACH-OP-0000001"

def denied(cb,why):
    try:
        cb()
    except (p68.Denied,p67.Denied,sqlite3.IntegrityError,p63.Blocked):
        return
    raise AssertionError("incorrectly allowed: "+why)

def setup(home,label):
    db,auth,member=base.setup(home/(label+".sqlite"))
    db.executescript((ROOT/"d1-staging/phase67/fictional-approved-a-receipt-archive.sql").read_text())
    drive=sqlite3.connect(home/(label+"-drive.sqlite"),isolation_level=None)
    p63.drive_setup(drive)
    return db,drive,auth,member

def seeded(home,label,state):
    db,drive,auth,member=setup(home,label)
    p63.prepare(db,ADMIN,auth,OP,"P-"+PR,1,"fake.pdf","application/pdf",DATA)
    if state in ("observed","attached"):
        p63.fake_drive_create(drive,db,OP,DATA,ADMIN,auth,server_side_only=True)
        p63.observe(db,drive,ADMIN,auth,OP)
    if state=="attached":
        p63.finalize(db,drive,ADMIN,auth,OP)
    return db,drive,auth,member

def verify_metadata_only(db,drive,auth,expected):
    before=db.execute("SELECT op_id,state,file_alias FROM p63_receipt_intent").fetchall()
    before_events=db.execute("SELECT event_id,op_id,event_kind FROM p63_receipt_event").fetchall()
    result=p68.inspect_immutable_receipt_chain_read_only(db,drive,ADMIN,auth,PR)
    assert result["reviewState"]==expected
    assert result["read_only"] and result["deletion_authorized"] is False
    assert db.execute("SELECT op_id,state,file_alias FROM p63_receipt_intent").fetchall()==before
    assert db.execute("SELECT event_id,op_id,event_kind FROM p63_receipt_event").fetchall()==before_events
    encoded=json.dumps(result)
    assert "FAKEFILE-" not in encoded and "fake.pdf" not in encoded
    return result

def test_pending_and_observed(home):
    for state in ("pending","observed"):
        db,drive,auth,member=seeded(home,state,state)
        result=verify_metadata_only(db,drive,auth,"HOLD_UNKNOWN_EXTERNAL")
        assert result["intentCount"]==1 and result["externalProofUnresolved"]==1
        denied(lambda:p67.execute(db,drive,ADMIN,auth,PR,2,"P68-DELETE-000001"),
               "pending/observed external file must not delete original ledger")
        assert db.execute("SELECT COUNT(*) FROM p62_ledger WHERE row_id=?",
                          ("P-"+PR,)).fetchone()==(1,)
        assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(0,)
        denied(lambda:p68.inspect_immutable_receipt_chain_read_only(db,drive,base.MEMBER,member,PR),
               "general member cannot inspect possible PII receipt history")
        db.close();drive.close()

def test_attached_immutable_fk_and_uncertain_drive(home):
    db,drive,auth,member=seeded(home,"attached","attached")
    result=verify_metadata_only(db,drive,auth,"HOLD_IMMUTABLE_DEPENDENCIES")
    assert result["externalProofConfirmed"]==1 and result["eventCount"]==3
    assert result["currentReferenceCount"]==1
    denied(lambda:db.execute("DELETE FROM p63_receipt_event"),
           "immutable receipt events cannot be erased")
    denied(lambda:db.execute("DELETE FROM p62_ledger WHERE row_id=?",("P-"+PR,)),
           "immutable intent foreign key blocks financial record deletion")
    denied(lambda:p67.execute(db,drive,ADMIN,auth,PR,2,"P68-DELETE-000001"),
           "approved A must not bypass existing Phase63 immutable FK")
    assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(0,)
    file_alias=db.execute("SELECT file_alias FROM p63_receipt_intent").fetchone()[0]
    drive.execute("UPDATE fake_drive SET acl_snapshot='UNAPPROVED' WHERE file_alias=?",
                  (file_alias,))
    degraded=verify_metadata_only(db,drive,auth,"HOLD_UNKNOWN_EXTERNAL")
    assert degraded["externalProofUnresolved"]==1
    denied(lambda:p67.attest_reference(db,drive,ADMIN,auth,"P-"+PR,file_alias),
           "Phase63 intent is never silently re-attested by Phase67")
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    denied(lambda:p68.inspect_immutable_receipt_chain_read_only(db,drive,ADMIN,auth,PR),
           "demoted administrator session revoked")
    db.close();drive.close()

def test_replacement_and_other_immutable_proof(home):
    db,drive,auth,_=seeded(home,"replaced","attached")
    # Replaced source reference has its own immutable event chain. The next
    # storage schema must not simply drop rows to satisfy a FK.
    db.execute("""INSERT INTO p63_receipt_replaced
      (op_id,old_file_alias,new_file_alias)
      SELECT op_id,'FAKE-OLD-P68',file_alias FROM p63_receipt_intent""")
    result=verify_metadata_only(db,drive,auth,"HOLD_IMMUTABLE_DEPENDENCIES")
    assert result["replacementCount"]==1
    denied(lambda:db.execute("DELETE FROM p63_receipt_replaced"),
           "replaced evidence immutable")
    assert db.execute("SELECT COUNT(*) FROM p62_practice").fetchone()==(1,)
    db.close();drive.close()

def test_direct_reference_is_not_auto_approved(home):
    db,drive,auth,_=setup(home,"direct")
    db.execute("UPDATE p62_ledger SET receipt_ref='FAKEFILE-UNKNOWN-P68' WHERE row_id=?",
               ("P-"+PR,))
    result=verify_metadata_only(db,drive,auth,"REVIEW_SIMPLE_REFERENCE_SEPARATELY")
    assert result["currentReferenceCount"]==1
    assert result["deletion_authorized"] is False
    denied(lambda:p67.execute(db,drive,ADMIN,auth,PR,2,"P68-DELETE-000001"),
           "Phase68 read-only result is never a replacement for Phase67 custody proof")
    db.close();drive.close()

def main():
    base.source_readonly()
    with tempfile.TemporaryDirectory(prefix="p68-synthetic-intent-fk-") as folder:
        home=pathlib.Path(folder)
        test_pending_and_observed(home)
        test_attached_immutable_fk_and_uncertain_drive(home)
        test_replacement_and_other_immutable_proof(home)
        test_direct_reference_is_not_auto_approved(home)
    print("PHASE68_PENDING_OBSERVED_ATTACHED_INTENTS_HOLD_READ_ONLY_PASS")
    print("PHASE68_FK_IMMUTABLE_EVENTS_REPLACED_ACL_CHANGE_FAIL_CLOSED_PASS")
    print("PHASE68_NO_AUTO_DELETE_NO_REAL_DRIVE_D1_LINE_GAS_OR_PRODUCTION")
if __name__=="__main__":
    main()
