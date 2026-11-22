#!/usr/bin/env python3
"""Phase71: independent fake-D1/fake-Drive CURRENT ADMIN read-only audit tests."""
import concurrent.futures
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

base=load("p71_base_p70","tests/check-d1-phase70-upload-cas-delete-race-offline.py")
model=load("p71_readonly","d1-staging/phase71/fictional_admin_receipt_audit_readonly.py")
p69=base.p69
p70=base.p70
p61=base.p61
PR=base.PR
ROW=base.ROW
ADMIN=base.ADMIN
MEMBER=base.MEMBER
OP=base.OP1
RAW=base.RAW1
DELETE=base.DEL

def rejected(func,reason):
    try:
        func()
    except (model.Denied,p69.Denied,p70.Denied,base.p65.Denied,
            sqlite3.IntegrityError,sqlite3.OperationalError):
        return
    raise AssertionError("unexpected authorization: "+reason)

def setup(home,label):
    return base.setup(home,label)

def audit(db,drive,auth,actor=ADMIN,practice=PR,row_id=ROW,op=OP):
    old_db=db.total_changes
    old_drive=drive.total_changes if drive is not None else 0
    result=model.inspect_unknown_receipt_read_only(
        db,drive,actor,auth,practice,row_id,op)
    assert db.total_changes==old_db,"readonly audit wrote fake D1"
    if drive is not None:
        assert drive.total_changes==old_drive,"readonly audit wrote fake Drive"
    encoded=json.dumps(result,ensure_ascii=False,sort_keys=True)
    assert "FAKEFILE" not in encoded and "fake-" not in encoded
    assert "file_alias" not in encoded and "file_name" not in encoded
    assert "actor" not in encoded and "line_user_id" not in encoded
    assert "file_blob" not in encoded and "public_url" not in encoded
    assert result["read_only"] and not result["deletion_authorized"]
    assert not result["upload_retry_authorized"]
    assert not result["automatic_resume_authorized"]
    return result

def test_no_claim_unknown_and_evidence_recovery(home):
    db,drive,auth,_=setup(home,"outcome")
    assert base.prepare(db,auth)["state"]=="pending"
    state=audit(db,drive,auth)
    assert state["review_state"]=="HOLD_NO_EXTERNAL_CLAIM"
    assert not state["server_proof_matches"] and state["external_claim_count"]==0
    rejected(lambda:base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE),
             "pending upload prevents direct schedule delete")
    assert p70.claim_external_once(db,ADMIN,auth,OP)
    state=audit(db,drive,auth)
    assert state["review_state"]=="HOLD_EXTERNAL_UNKNOWN"
    assert state["external_claim_count"]==1 and not state["server_proof_matches"]
    rejected(lambda:p70.claim_external_once(db,ADMIN,auth,OP),
             "cannot re-claim when external result ambiguous")
    rejected(lambda:base.file_post(db,drive,auth),
             "cannot issue second external upload after claim")
    assert db.execute("SELECT state FROM p70_upload WHERE op_id=?",(OP,)).fetchone()==("pending",)
    assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(0,)
    # A claim with no external object MUST NOT grant automatic retry or delete.
    rejected(lambda:base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE),
             "absent external blob is not permission for delete")
    assert audit(db,None,auth)["review_state"]=="HOLD_EXTERNAL_UNAVAILABLE"
    db.close();drive.close()

def test_lost_response_manual_observe_then_archive(home):
    db,drive,auth,_=setup(home,"verified")
    base.prepare(db,auth)
    rejected(lambda:base.file_post(db,drive,auth,unknown=True),
             "external write succeeded but response was lost")
    before=drive.execute("""SELECT file_alias,op_id,parent_alias,acl_snapshot,
                                    file_name,mime_type,file_sha,file_blob
                             FROM fake_drive""").fetchall()
    state=audit(db,drive,auth)
    assert state["review_state"]=="VERIFIED_PENDING"
    assert state["server_proof_matches"] and state["stage_count"]==1
    rejected(lambda:base.file_post(db,drive,auth),
             "never retry POST even after read-only proof")
    assert p70.observe(db,drive,ADMIN,auth,OP)["state"]=="observed"
    state=audit(db,drive,auth)
    assert state["review_state"]=="VERIFIED_OBSERVED" and state["stage_count"]==2
    assert p70.attach(db,drive,ADMIN,auth,OP)["state"]=="attached"
    state=audit(db,drive,auth)
    assert state["review_state"]=="VERIFIED_ATTACHED" and state["stage_count"]==3
    assert state["external_claim_count"]==1 and state["server_proof_matches"]
    assert base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE)["archived"]
    state=audit(db,drive,auth)
    assert state["review_state"]=="VERIFIED_ARCHIVED"
    assert state["archive_verified"] and state["server_proof_matches"]
    assert drive.execute("""SELECT file_alias,op_id,parent_alias,acl_snapshot,
                                    file_name,mime_type,file_sha,file_blob
                             FROM fake_drive""").fetchall()==before
    assert db.execute("SELECT COUNT(*) FROM p70_external_upload_claim").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p70_stage_event").fetchone()==(3,)
    assert db.execute("SELECT COUNT(*) FROM p69_archive_receipt_manifest").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(1,)
    db.close();drive.close()

def test_external_mismatch_and_immutable_hold(home):
    labels=("missing","parent","acl","bytes","file_hash","mime","missing_alias")
    for label in labels:
        db,drive,auth,_=setup(home,"drift_"+label)
        base.prepare(db,auth)
        base.file_post(db,drive,auth)
        if label=="missing":
            drive.execute("DELETE FROM fake_drive")
        elif label=="missing_alias":
            drive.execute("UPDATE fake_drive SET file_alias='FAKEFILE-other'")
        elif label=="parent":
            drive.execute("UPDATE fake_drive SET parent_alias='WRONG'")
        elif label=="acl":
            drive.execute("UPDATE fake_drive SET acl_snapshot='PUBLIC'")
        elif label=="bytes":
            drive.execute("UPDATE fake_drive SET file_blob=X'0001020304'")
        elif label=="file_hash":
            drive.execute("UPDATE fake_drive SET file_sha=?",( "1"*64,))
        elif label=="mime":
            drive.execute("UPDATE fake_drive SET mime_type='text/plain'")
        result=audit(db,drive,auth)
        expected="HOLD_EXTERNAL_UNKNOWN" if label in ("missing","missing_alias") else "HOLD_EXTERNAL_MISMATCH"
        assert result["review_state"]==expected,(label,result)
        assert not result["server_proof_matches"]
        assert db.execute("SELECT state,revision FROM p70_upload WHERE op_id=?",
                          (OP,)).fetchone()==("pending",1)
        assert db.execute("SELECT COUNT(*) FROM p70_stage_event").fetchone()==(1,)
        rejected(lambda:base.file_post(db,drive,auth),
                 "tampered/missing external proof cannot trigger second upload")
        rejected(lambda:base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE),
                 "tampered/missing upload must retain schedule")
        rejected(lambda:db.execute("DELETE FROM p70_external_upload_claim"),
                 "claim is immutable")
        rejected(lambda:db.execute("DELETE FROM p70_stage_event"),
                 "stage audit is immutable")
        db.close();drive.close()

def test_observed_or_terminal_drift(home):
    for label in ("observed","attached"):
        db,drive,auth,_=setup(home,"stage_"+label)
        base.prepare(db,auth)
        base.file_post(db,drive,auth)
        p70.observe(db,drive,ADMIN,auth,OP)
        if label=="attached":
            p70.attach(db,drive,ADMIN,auth,OP)
        assert audit(db,drive,auth)["review_state"]=="VERIFIED_"+label.upper()
        drive.execute("UPDATE fake_drive SET acl_snapshot='EXTERNAL-CHANGED'")
        result=audit(db,drive,auth)
        assert result["review_state"]=="HOLD_EXTERNAL_MISMATCH"
        assert not result["deletion_authorized"]
        if label=="observed":
            rejected(lambda:p70.attach(db,drive,ADMIN,auth,OP),
                     "observed cannot attach after ACL drift")
            rejected(lambda:base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE),
                     "observed state blocks deletion")
        else:
            rejected(lambda:base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE),
                     "terminal refs require valid external proof at delete")
        db.close();drive.close()

def test_admin_scope_and_fence(home):
    db,drive,auth,member=setup(home,"auth")
    base.prepare(db,auth)
    base.file_post(db,drive,auth)
    backup_auth=p61.login(db,p61.BACKUP,"z")
    assert audit(db,drive,backup_auth,actor=p61.BACKUP)["review_state"]=="VERIFIED_PENDING"
    rejected(lambda:audit(db,drive,member,actor=MEMBER),
             "ordinary member must never see admin audit even as counts")
    rejected(lambda:audit(db,drive,auth,practice="PR-DIFFERENT"),
             "wrong practice cannot enumerate upload")
    rejected(lambda:audit(db,drive,auth,row_id="P-WRONG"),
             "wrong ledger anchor must not enumerate upload")
    rejected(lambda:audit(db,drive,auth,op="NONEXISTENT-OP"),
             "wrong operation id must not enumerate upload")
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    rejected(lambda:audit(db,drive,auth),
             "demoted old administrator must lose audit access")
    assert audit(db,drive,backup_auth,actor=p61.BACKUP)["review_state"]=="VERIFIED_PENDING"
    db.execute("""UPDATE p51_authority_fence SET revision=revision+1
                  WHERE member_id=?""",(p61.BACKUP,))
    rejected(lambda:audit(db,drive,backup_auth,actor=p61.BACKUP),
             "stale administrator fence must fail")
    db.close();drive.close()

def test_after_claim_ledger_cas_and_evidence_errors(home):
    db,drive,auth,_=setup(home,"cas")
    base.prepare(db,auth);base.file_post(db,drive,auth)
    db.execute("UPDATE p62_ledger SET version=version+1 WHERE row_id=?",(ROW,))
    result=audit(db,drive,auth)
    assert result["review_state"]=="HOLD_LEDGER_CAS_OR_ARCHIVE"
    assert result["server_proof_matches"]
    rejected(lambda:p70.observe(db,drive,ADMIN,auth,OP) if False else p70.attach(db,drive,ADMIN,auth,OP),
             "no attach without observed stage")
    rejected(lambda:base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE),
             "pending still blocks delete")
    db.close();drive.close()

def test_parallel_readonly_audit(home):
    db,drive,auth,_=setup(home,"parallel")
    base.prepare(db,auth);base.file_post(db,drive,auth)
    db.close();drive.close()
    app_path=home/"parallel.sqlite"
    drv_path=home/"parallel-fake-drive.sqlite"
    def one(_):
        db=p61.connect(app_path)
        ext=sqlite3.connect(drv_path,isolation_level=None,timeout=12)
        try: return audit(db,ext,auth)
        finally: db.close();ext.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        responses=list(pool.map(one,range(8)))
    assert all(x==responses[0] for x in responses)
    assert responses[0]["review_state"]=="VERIFIED_PENDING"
    db=p61.connect(app_path)
    ext=sqlite3.connect(drv_path,isolation_level=None,timeout=12)
    assert db.execute("SELECT COUNT(*) FROM p70_stage_event").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p70_external_upload_claim").fetchone()==(1,)
    rejected(lambda:base.p69.execute(db,ext,ADMIN,auth,PR,2,DELETE),
             "eight readonly reviews are never deletion authorization")
    assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(0,)
    db.close();ext.close()

def test_no_real_workflows():
    base.assert_workflow_schema_not_real()
    src=(ROOT/"d1-staging/phase71/fictional_admin_receipt_audit_readonly.py").read_text()
    assert "fake_drive" in src and "app.execute(\"BEGIN\")" in src
    assert "fake_external_upload_once(" not in src
    assert "claim_external_once(" not in src
    assert "DriveApp" not in src and "import requests" not in src
    routes=json.loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())["routes"]
    assert len(routes)==47 and all(x["routing"]=="GAS_ONLY" for x in routes)

def main():
    test_no_real_workflows()
    with tempfile.TemporaryDirectory(prefix="phase71-synthetic-admin-review-") as folder:
        home=pathlib.Path(folder)
        test_no_claim_unknown_and_evidence_recovery(home)
        test_lost_response_manual_observe_then_archive(home)
        test_external_mismatch_and_immutable_hold(home)
        test_observed_or_terminal_drift(home)
        test_admin_scope_and_fence(home)
        test_after_claim_ledger_cas_and_evidence_errors(home)
        test_parallel_readonly_audit(home)
    print("PHASE71_CURRENT_ADMIN_ONLY_READ_ONLY_UNKNOWN_OUTCOME_PASS")
    print("PHASE71_NO_DOUBLE_POST_OR_DELETE_ON_MISSING_MISMATCHED_EXTERNAL_PROOF_PASS")
    print("PHASE71_EIGHT_PARALLEL_READ_AUDITS_AND_IMMUTABLE_CLAIM_PASS")
    print("PHASE71_NO_REAL_DRIVE_D1_GAS_LINE_47_API_SWITCH_OR_PRODUCTION")
if __name__=="__main__":
    main()
