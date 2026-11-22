#!/usr/bin/env python3
"""Phase72: current admin immutable review evidence and No-Go laboratory."""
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

t71=load("p72_t71","tests/check-d1-phase71-admin-receipt-audit-offline.py")
mod=load("p72_mod","d1-staging/phase72/fictional_admin_review_audit.py")
p70=t71.p70
p69=t71.p69
p61=t71.p61
p65=t71.base.p65
ADMIN=t71.ADMIN
PR=t71.PR
ROW=t71.ROW
OP=t71.OP
DELETE=t71.DELETE
REV="P72-SYNTHETIC-REVIEW-00000001"
REV2="P72-SYNTHETIC-REVIEW-00000002"
RAW=t71.RAW

def rejected(fn,why):
    try:
        fn()
    except (mod.Denied,mod.p69.Denied,t71.model.Denied,p70.Denied,
            p69.Denied,p65.Denied,sqlite3.IntegrityError,sqlite3.OperationalError):
        return
    raise AssertionError("unsafe review accepted: "+why)

def setup(home,name):
    db,drive,auth,member=t71.setup(home,name)
    sql=(ROOT/"d1-staging/phase72/fictional-admin-review-ledger.sql").read_text()
    db.executescript(sql)
    return db,drive,auth,member

def preview(db,drive,auth,actor=ADMIN):
    return mod.review_preview(db,drive,actor,auth,PR,ROW,OP)

def write(db,drive,auth,prior,review=REV,actor=ADMIN):
    return mod.record_review(db,drive,actor,auth,review,PR,ROW,OP,
                             prior["evidence_sha256"],prior["review_state"])

def counters(db):
    return {
       "review":db.execute("SELECT COUNT(*) FROM p72_admin_review_event").fetchone()[0],
       "claim":db.execute("SELECT COUNT(*) FROM p70_external_upload_claim").fetchone()[0],
       "stages":db.execute("SELECT COUNT(*) FROM p70_stage_event").fetchone()[0],
       "intent":db.execute("SELECT state FROM p70_upload WHERE op_id=?",(OP,)).fetchone()[0],
       "archive":db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()[0]
    }

def assert_no_private_response(result):
    plain=json.dumps(result,ensure_ascii=False)
    for term in ("FAKEFILE-","file_name","file_alias","file_blob",
                 "line_user_id","public_url",ADMIN,OP,PR,ROW):
        assert term not in plain,term
    assert result["upload_retry_authorized"] is False
    assert result["deletion_authorized"] is False
    if "automatic_resume_authorized" in result:
        assert result["automatic_resume_authorized"] is False

def test_absent_claim_no_retry(home):
    db,drive,auth,_=setup(home,"absent")
    t71.base.prepare(db,auth)
    p=preview(db,drive,auth)
    assert p["review_state"]=="HOLD_NO_EXTERNAL_CLAIM"
    assert_no_private_response(p)
    d_before=drive.total_changes
    outcome=write(db,drive,auth,p)
    assert outcome["recorded_new_event"] and outcome["review_state"]=="HOLD_NO_EXTERNAL_CLAIM"
    assert_no_private_response(outcome)
    assert drive.total_changes==d_before
    assert counters(db)=={"review":1,"claim":0,"stages":1,"intent":"pending","archive":0}
    assert mod.read_review_count(db,ADMIN,auth,PR,ROW,OP)["review_count"]==1
    assert write(db,drive,auth,p)["reconciled_read_only"]
    assert counters(db)["review"]==1
    rejected(lambda:t71.base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE),
             "recording read-only audit does not enable schedule delete")
    assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(0,)
    db.close();drive.close()

def test_claimed_unknown_and_distinct_admin_audits(home):
    db,drive,auth,_=setup(home,"unknown")
    t71.base.prepare(db,auth)
    p70.claim_external_once(db,ADMIN,auth,OP)
    p=preview(db,drive,auth)
    assert p["review_state"]=="HOLD_EXTERNAL_UNKNOWN"
    assert_no_private_response(p)
    assert write(db,drive,auth,p)["recorded_new_event"]
    backup_auth=p61.login(db,p61.BACKUP,"v")
    p_backup=preview(db,drive,backup_auth,p61.BACKUP)
    assert p_backup["review_state"]=="HOLD_EXTERNAL_UNKNOWN"
    assert write(db,drive,backup_auth,p_backup,REV2,p61.BACKUP)["recorded_new_event"]
    assert mod.read_review_count(db,p61.BACKUP,backup_auth,PR,ROW,OP)["review_count"]==2
    assert counters(db)=={"review":2,"claim":1,"stages":1,"intent":"pending","archive":0}
    rejected(lambda:write(db,drive,backup_auth,p_backup,REV,p61.BACKUP),
             "review ID cannot change administrator scope")
    rejected(lambda:p70.claim_external_once(db,ADMIN,auth,OP),
             "past claim never cleared by administrative investigation")
    rejected(lambda:t71.base.file_post(db,drive,auth),
             "cannot re-POST missing external file after claimed transaction")
    rejected(lambda:t71.base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE),
             "in-flight receipt always blocks deletion")
    assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(0,)
    db.close();drive.close()

def test_stale_external_proof_and_scope(home):
    db,drive,auth,_=setup(home,"stale")
    t71.base.prepare(db,auth)
    t71.base.file_post(db,drive,auth)
    fresh=preview(db,drive,auth)
    assert fresh["review_state"]=="VERIFIED_PENDING"
    drive.execute("UPDATE fake_drive SET acl_snapshot='PUBLIC'")
    rejected(lambda:write(db,drive,auth,fresh),
             "external ACL drift invalidates preview before audit write")
    assert counters(db)["review"]==0
    changed=preview(db,drive,auth)
    assert changed["review_state"]=="HOLD_EXTERNAL_MISMATCH"
    assert changed["evidence_sha256"]!=fresh["evidence_sha256"]
    assert write(db,drive,auth,changed)["recorded_new_event"]
    rejected(lambda:write(db,drive,auth,fresh,REV2),
             "stale verified evidence cannot be re-recorded")
    assert mod.read_review_count(db,ADMIN,auth,PR,ROW,OP)["review_count"]==1
    assert_no_private_response(write(db,drive,auth,changed))
    assert counters(db)["claim"]==1 and counters(db)["stages"]==1
    rejected(lambda:t71.base.file_post(db,drive,auth),
             "tampered evidence remains no-repeat-POST")
    rejected(lambda:t71.base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE),
             "review of tampered file never permits delete")
    db.close();drive.close()

def test_demoted_revoked_fence_and_wrong_scope(home):
    db,drive,auth,member=setup(home,"roles")
    t71.base.prepare(db,auth);t71.base.file_post(db,drive,auth)
    p=preview(db,drive,auth)
    rejected(lambda:mod.review_preview(db,drive,t71.MEMBER,member,PR,ROW,OP),
             "non-admin cannot preview review evidence")
    rejected(lambda:mod.record_review(db,drive,t71.MEMBER,member,REV,
                                     PR,ROW,OP,p["evidence_sha256"],p["review_state"]),
             "non-admin cannot write audit")
    rejected(lambda:mod.record_review(db,drive,ADMIN,auth,REV,"PR-OTHER",ROW,OP,
                                     p["evidence_sha256"],p["review_state"]),
             "wrong target schedule")
    rejected(lambda:mod.record_review(db,drive,ADMIN,auth,REV,PR,"ROW-OTHER",OP,
                                     p["evidence_sha256"],p["review_state"]),
             "wrong anchor")
    rejected(lambda:mod.record_review(db,drive,ADMIN,auth,REV,PR,ROW,"OP-OTHER",
                                     p["evidence_sha256"],p["review_state"]),
             "wrong upload operation")
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    rejected(lambda:write(db,drive,auth,p),"demoted current administrator blocked")
    assert counters(db)["review"]==0
    db.execute("UPDATE members SET is_admin=1 WHERE member_id=?",(ADMIN,))
    db.execute("UPDATE p51_authority_fence SET revision=revision+1 WHERE member_id=?",
               (ADMIN,))
    rejected(lambda:write(db,drive,auth,p),"revoked session/fence blocked")
    assert counters(db)["review"]==0
    db.close();drive.close()

def test_immutable_and_rollback(home):
    db,drive,auth,_=setup(home,"immutable")
    t71.base.prepare(db,auth);t71.base.file_post(db,drive,auth)
    p=preview(db,drive,auth)
    db.execute("""CREATE TRIGGER p72_fail_review BEFORE INSERT
        ON p72_admin_review_event BEGIN
        SELECT RAISE(ABORT,'simulated audit write failure'); END""")
    before=counters(db)
    rejected(lambda:write(db,drive,auth,p),
             "audit failure must rollback only review transaction")
    assert counters(db)==before
    assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(1,)
    db.execute("DROP TRIGGER p72_fail_review")
    assert write(db,drive,auth,p)["recorded_new_event"]
    assert mod.read_review_count(db,ADMIN,auth,PR,ROW,OP)["integrity_verified"]
    rejected(lambda:db.execute("UPDATE p72_admin_review_event SET observation_state='VERIFIED_ARCHIVED'"),
             "review event UPDATE must be impossible")
    rejected(lambda:db.execute("DELETE FROM p72_admin_review_event"),
             "review event DELETE must be impossible")
    rejected(lambda:db.execute("DELETE FROM p70_external_upload_claim"),
             "review cannot reset existing external claim")
    rejected(lambda:db.execute("""INSERT INTO p72_admin_review_event
         (review_op_id,receipt_op_id,practice_id,anchor_row_id,
          reviewer_member_id,reviewer_fence_revision,session_binding_sha256,
          evidence_sha256,observation_state,observation_json,event_sha256)
          VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
          (REV2,OP,PR,ROW,t71.MEMBER,1,"a"*64,"b"*64,"HOLD_EXTERNAL_UNKNOWN",
           '{"deletion_authorized":false}','c'*64)),
             "direct review insert for non-admin rejected by DB trigger")
    db.close();drive.close()

def test_8_parallel_same_review_and_stale_replay(home):
    db,drive,auth,_=setup(home,"parallel")
    t71.base.prepare(db,auth);t71.base.file_post(db,drive,auth)
    p=preview(db,drive,auth)
    db.close();drive.close()
    file=home/"parallel.sqlite";ext_file=home/"parallel-fake-drive.sqlite"
    def runner(_):
        db=p61.connect(file)
        ext=sqlite3.connect(ext_file,isolation_level=None,timeout=12)
        try: return write(db,ext,auth,p)
        finally: ext.close();db.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        responses=list(pool.map(runner,range(8)))
    assert sum(r["recorded_new_event"] for r in responses)==1
    assert sum(r["reconciled_read_only"] for r in responses)==7
    assert all(r["event_hash_verified"] for r in responses)
    db=p61.connect(file);drive=sqlite3.connect(ext_file,isolation_level=None,timeout=12)
    assert mod.read_review_count(db,ADMIN,auth,PR,ROW,OP)["review_count"]==1
    assert counters(db)=={"review":1,"claim":1,"stages":1,"intent":"pending","archive":0}
    drive.execute("UPDATE fake_drive SET parent_alias='WRONG'")
    rejected(lambda:write(db,drive,auth,p),
             "same review ID stale replay must be rejected after evidence drift")
    assert counters(db)["review"]==1
    db.close();drive.close()

def test_review_of_completed_archive(home):
    db,drive,auth,_=setup(home,"archived")
    t71.base.prepare(db,auth);t71.base.file_post(db,drive,auth)
    p70.observe(db,drive,ADMIN,auth,OP)
    p70.attach(db,drive,ADMIN,auth,OP)
    t71.base.p69.execute(db,drive,ADMIN,auth,PR,2,DELETE)
    p=preview(db,drive,auth)
    assert p["review_state"]=="VERIFIED_ARCHIVED"
    d=drive.total_changes
    assert write(db,drive,auth,p)["recorded_new_event"]
    assert drive.total_changes==d
    assert mod.read_review_count(db,ADMIN,auth,PR,ROW,OP)["review_count"]==1
    assert db.execute("SELECT COUNT(*) FROM p69_archive_receipt_manifest").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p70_stage_event").fetchone()==(3,)
    db.close();drive.close()

def test_contract():
    t71.test_no_real_workflows()
    schema=(ROOT/"d1-staging/phase72/fictional-admin-review-ledger.sql").read_text()
    assert "REFERENCES p70_upload(op_id)" in schema and "p72_admin_review_no_delete" in schema
    assert "ALTER TABLE p63" not in schema
    source=(ROOT/"d1-staging/phase72/fictional_admin_review_audit.py").read_text()
    assert "fake_external_upload_once(" not in source
    assert "claim_external_once(" not in source
    assert "DriveApp" not in source and "import requests" not in source
    routes=json.loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())["routes"]
    assert len(routes)==47 and all(x["routing"]=="GAS_ONLY" for x in routes)

def main():
    test_contract()
    with tempfile.TemporaryDirectory(prefix="phase72-fake-administration-") as folder:
        home=pathlib.Path(folder)
        test_absent_claim_no_retry(home)
        test_claimed_unknown_and_distinct_admin_audits(home)
        test_stale_external_proof_and_scope(home)
        test_demoted_revoked_fence_and_wrong_scope(home)
        test_immutable_and_rollback(home)
        test_8_parallel_same_review_and_stale_replay(home)
        test_review_of_completed_archive(home)
    print("PHASE72_IMMUTABLE_ADMIN_AUDIT_OPERATION_ID_SESSION_FENCE_PASS")
    print("PHASE72_EXTERNAL_SHA_CAS_NO_RETRY_MISSING_OR_TAMPERED_PASS")
    print("PHASE72_PARALLEL_1_COMMIT_7_RECONCILE_AUDIT_ROLLBACK_PASS")
    print("PHASE72_NO_REAL_D1_DRIVE_GAS_LINE_SHEETS_OR_PRODUCTION")
if __name__=="__main__":
    main()
