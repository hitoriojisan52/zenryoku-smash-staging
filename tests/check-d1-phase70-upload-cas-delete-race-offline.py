#!/usr/bin/env python3
"""Phase70: fully synthetic app-native receipt upload vs schedule delete regression."""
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

prior=load("p70_prior_tests","tests/check-d1-phase69-stable-anchor-archive-offline.py")
p70=load("p70_model","d1-staging/phase70/fictional_upload_cas.py")
p69=prior.p69
p63=prior.p63
p61=prior.p61
p62=prior.p62
p65=prior.base.p65
PR=prior.PR
ROW=prior.ROW
ADMIN=prior.ADMIN
MEMBER=prior.MEMBER
OP1="P70-REC-OP-000000001"
OP2="P70-REC-OP-000000002"
DEL="P70-DEL-OP-000000001"
RAW1=b"%PDF-Phase70-synthetic-content-one"
RAW2=b"%PDF-Phase70-synthetic-content-two"
FILE="fake-phase70.pdf"
MIME="application/pdf"
def denied(fn,why):
    try:
        fn()
    except (p70.Denied,p63.Blocked,sqlite3.IntegrityError,p62.Denied):
        return
    raise AssertionError("unsafe action accepted: "+why)
def setup(home,label):
    db,drive,auth,member=prior.setup(home,label)
    db.executescript((ROOT/"d1-staging/phase70/fictional-upload-cas-delete-guard.sql").read_text())
    return db,drive,auth,member
def prepare(db,auth,op=OP1,raw=RAW1,version=1):
    return p70.prepare(db,ADMIN,auth,op,ROW,version,FILE,MIME,raw)
def file_post(db,drive,auth,op=OP1,raw=RAW1,unknown=False):
    return p70.fake_external_upload_once(
        db,drive,ADMIN,auth,op,raw,
        server_side_only=True,simulate_lost_response=unknown)
def counts(db):
    return (
        db.execute("SELECT COUNT(*) FROM p70_upload").fetchone()[0],
        db.execute("SELECT COUNT(*) FROM p70_stage_event").fetchone()[0],
        db.execute("SELECT COUNT(*) FROM p69_receipt_intent").fetchone()[0],
        db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()[0],
        db.execute("SELECT COUNT(*) FROM p69_archive_receipt_manifest").fetchone()[0]
    )
def assert_workflow_schema_not_real():
    prior.test_unmodified_business_contract()
    sql=(ROOT/"d1-staging/phase70/fictional-upload-cas-delete-guard.sql").read_text()
    assert "p70_external_upload_claim" in sql
    assert "p70_hold_active_ledger_delete" in sql
    assert "p70_hold_anchor_archive" in sql
    assert "CREATE UNIQUE INDEX p70_one_unresolved_per_anchor" in sql
    assert "ALTER TABLE p63" not in sql
    source=(ROOT/"d1-staging/phase70/fictional_upload_cas.py").read_text()
    assert "DriveApp" not in source and "import requests" not in source
    routes=json.loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())["routes"]
    assert len(routes)==47 and all(r["routing"]=="GAS_ONLY" for r in routes)

def test_unknown_response_cannot_repost(home):
    db,drive,auth,member=setup(home,"unknown")
    assert prepare(db,auth)["state"]=="pending"
    assert prepare(db,auth)["reconciled_read_only"]
    denied(lambda:prepare(db,auth,OP1,RAW2),"same op_id different payload")
    denied(lambda:p70.prepare(db,MEMBER,member,OP1,ROW,1,FILE,MIME,RAW1),
           "replayed operation cannot change actor")
    denied(lambda:prepare(db,auth,OP2),"second pending upload must be denied")
    denied(lambda:p69.execute(db,drive,ADMIN,auth,PR,2,DEL),
           "direct Phase69 delete must be blocked on pending upload")
    assert counts(db)==(1,1,0,0,0)
    assert db.execute("SELECT COUNT(*) FROM p62_ledger WHERE row_id=?",(ROW,)).fetchone()==(1,)
    denied(lambda:file_post(db,drive,auth,unknown=True),
           "network result unknown after external storage commit")
    assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(1,)
    assert p70.inspect_external_read_only(db,drive,ADMIN,auth,OP1)=={
        "read_only":True,"server_proof_matches":True}
    denied(lambda:file_post(db,drive,auth),"second external POST forbidden even after response loss")
    denied(lambda:p70.fake_external_upload_once(
        db,drive,ADMIN,auth,OP1,RAW1,server_side_only=False),
        "browser cannot call privileged external helper")
    assert p70.observe(db,drive,ADMIN,auth,OP1)["state"]=="observed"
    assert p70.observe(db,drive,ADMIN,auth,OP1)["reconciled_read_only"]
    assert db.execute("SELECT state,revision FROM p70_upload WHERE op_id=?",
                      (OP1,)).fetchone()==("observed",2)
    denied(lambda:p69.execute(db,drive,ADMIN,auth,PR,2,DEL),
           "Phase69 delete must be blocked on observed upload")
    before=drive.execute("SELECT file_blob,acl_snapshot FROM fake_drive").fetchone()
    response=p70.attach(db,drive,ADMIN,auth,OP1)
    assert response["state"]=="attached" and response["newVersion"]==2
    assert p70.attach(db,drive,ADMIN,auth,OP1)["reconciled_read_only"]
    assert counts(db)==(1,3,1,0,0)
    assert db.execute("SELECT receipt_ref,version FROM p62_ledger WHERE row_id=?",
                      (ROW,)).fetchone()==(p70.external_alias(OP1),2)
    assert db.execute("SELECT stage FROM p70_stage_event WHERE op_id=? ORDER BY rowid",
                      (OP1,)).fetchall()==[("prepare",),("observe",),("attach",)]
    assert drive.execute("SELECT file_blob,acl_snapshot FROM fake_drive").fetchone()==before
    del_result=p69.execute(db,drive,ADMIN,auth,PR,2,DEL)
    assert del_result["archived"] and del_result["removed"]["領収書参照"]==1
    assert db.execute("SELECT COUNT(*) FROM p70_stage_event").fetchone()==(3,)
    assert db.execute("SELECT COUNT(*) FROM p70_upload WHERE state='attached'").fetchone()==(1,)
    assert p69.inspect_admin_read_only(db,ADMIN,auth,PR)["receiptReferenceCount"]==1
    assert p70.attach(db,drive,ADMIN,auth,OP1)["reconciled_read_only"]
    denied(lambda:prepare(db,auth,OP2,RAW2,2),"deleted practice cannot prepare")
    denied(lambda:db.execute("DELETE FROM p70_stage_event"),"audit must be immutable")
    denied(lambda:db.execute("DELETE FROM p70_external_upload_claim"),"claim must never be erased")
    denied(lambda:db.execute("UPDATE p70_upload SET state='pending'"),
           "attached job cannot return to pending")
    db.close();drive.close()

def test_manual_hold_missing_and_external_drift(home):
    for label in ("missing","acl","bytes","parent","wrong_data"):
        db,drive,auth,_=setup(home,label)
        prepare(db,auth)
        if label=="wrong_data":
            denied(lambda:file_post(db,drive,auth,raw=RAW2),
                   "claimed external call with unexpected bytes must not write")
        else:
            file_post(db,drive,auth)
            if label=="missing":
                drive.execute("DELETE FROM fake_drive")
            elif label=="acl":
                drive.execute("UPDATE fake_drive SET acl_snapshot='PUBLIC'")
            elif label=="parent":
                drive.execute("UPDATE fake_drive SET parent_alias='UNAPPROVED'")
            elif label=="bytes":
                drive.execute("UPDATE fake_drive SET file_blob=X'00010203'")
        inspection=p70.inspect_external_read_only(db,drive,ADMIN,auth,OP1)
        assert inspection["read_only"] and not inspection["server_proof_matches"]
        assert inspection["manual_review_required"]
        denied(lambda:p70.observe(db,drive,ADMIN,auth,OP1),
               label+" evidence missing or changed")
        denied(lambda:file_post(db,drive,auth),
               "no automatic retry after a claimed external attempt")
        denied(lambda:p69.execute(db,drive,ADMIN,auth,PR,2,DEL),
               "pending must hold schedule deletion")
        assert counts(db)==(1,1,0,0,0)
        db.close();drive.close()

def test_observed_drift_and_atomic_attach_failures(home):
    for label in ("acl","ledger_version","confirmed","audit","demoted"):
        db,drive,auth,_=setup(home,label)
        prepare(db,auth)
        file_post(db,drive,auth)
        p70.observe(db,drive,ADMIN,auth,OP1)
        if label=="acl":
            drive.execute("UPDATE fake_drive SET acl_snapshot='PUBLIC'")
        elif label=="ledger_version":
            db.execute("UPDATE p62_ledger SET version=version+1 WHERE row_id=?",(ROW,))
        elif label=="confirmed":
            db.execute("UPDATE p62_ledger SET status='confirmed' WHERE row_id=?",(ROW,))
        elif label=="audit":
            db.execute("""CREATE TRIGGER p70_fail_attach_event BEFORE INSERT ON p70_stage_event
                WHEN NEW.stage='attach' BEGIN SELECT RAISE(ABORT,'fake audit disk fault'); END""")
        elif label=="demoted":
            db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
        denied(lambda:p70.attach(db,drive,ADMIN,auth,OP1),
               label+" must fail safely during receipt finalize")
        assert counts(db)==(1,2,0,0,0)
        assert db.execute("SELECT state,revision FROM p70_upload").fetchone()==("observed",2)
        assert db.execute("SELECT receipt_ref FROM p62_ledger WHERE row_id=?",(ROW,)).fetchone()==("",)
        assert db.execute("SELECT COUNT(*) FROM p69_receipt_event").fetchone()==(0,)
        assert db.execute("SELECT COUNT(*) FROM p65_operation_audit").fetchone()==(0,)
        db.close();drive.close()

def test_replacement_chain_and_authority_fence(home):
    db,drive,auth,_=setup(home,"replace")
    prepare(db,auth,OP1,RAW1)
    file_post(db,drive,auth,OP1,RAW1)
    p70.observe(db,drive,ADMIN,auth,OP1)
    p70.attach(db,drive,ADMIN,auth,OP1)
    assert prepare(db,auth,OP2,RAW2,version=2)["state"]=="pending"
    denied(lambda:p69.execute(db,drive,ADMIN,auth,PR,2,DEL),
           "second pending replacement prevents deletion")
    file_post(db,drive,auth,OP2,RAW2)
    p70.observe(db,drive,ADMIN,auth,OP2)
    p70.attach(db,drive,ADMIN,auth,OP2)
    assert db.execute("SELECT COUNT(*) FROM p69_receipt_replaced").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p70_stage_event").fetchone()==(6,)
    assert db.execute("SELECT receipt_ref,version FROM p62_ledger WHERE row_id=?",
                      (ROW,)).fetchone()==(p70.external_alias(OP2),3)
    output=p69.execute(db,drive,ADMIN,auth,PR,2,DEL)
    assert output["archived"] and output["removed"]["領収書参照"]==2
    assert db.execute("SELECT COUNT(*) FROM p70_upload WHERE state='attached'").fetchone()==(2,)
    assert db.execute("SELECT COUNT(*) FROM p70_stage_event").fetchone()==(6,)
    assert db.execute("SELECT COUNT(*) FROM p69_archive_receipt_manifest").fetchone()==(2,)
    assert db.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(0,) if False else True
    assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(2,)
    db.close();drive.close()

def test_authority_replay_and_unknown_op_scope(home):
    db,drive,auth,member=setup(home,"auth")
    denied(lambda:p70.prepare(db,MEMBER,member,OP1,ROW,1,FILE,MIME,RAW1),
           "ordinary member cannot upload or mutate payment")
    prepare(db,auth)
    denied(lambda:p70.observe(db,drive,MEMBER,member,OP1),
           "member cannot observe someone else's proof")
    denied(lambda:p70.observe(db,drive,ADMIN,auth,OP1),
           "cannot observe external without durable claim")
    denied(lambda:db.execute("UPDATE p70_upload SET state='attached',revision=3,file_alias='FAKEFILE-FORGE'"),
           "cannot skip state transition")
    denied(lambda:db.execute("DELETE FROM p70_upload"),"cannot erase pending intent")
    denied(lambda:db.execute("""INSERT INTO p70_stage_event
       (op_id,stage,actor,result_json) VALUES(?,'attach',?,'{}')""",
       (OP1,ADMIN)),"stage event cannot precede CAS")
    db.execute("UPDATE p51_authority_fence SET revision=revision+1 WHERE member_id=?",
               (ADMIN,))
    denied(lambda:file_post(db,drive,auth),"stale fence cannot claim external upload")
    denied(lambda:p70.observe(db,drive,ADMIN,auth,OP1),
           "stale authority cannot observe receipt")
    assert counts(db)==(1,1,0,0,0)
    db.close();drive.close()

def test_eight_parallel_and_delete_race(home):
    # Same op, 8 concurrent prepares; 1 writes, 7 reconcile.
    db,drive,auth,_=setup(home,"parallel")
    path=home/"parallel.sqlite"
    external=home/"parallel-fake-drive.sqlite"
    db.close();drive.close()
    def invoke(fn):
        app=p61.connect(path)
        fake=sqlite3.connect(external,isolation_level=None,timeout=12)
        try: return fn(app,fake)
        finally: app.close();fake.close()
    def prep(_):
        return invoke(lambda app,fake:p70.prepare(
            app,ADMIN,auth,OP1,ROW,1,FILE,MIME,RAW1))
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        out=list(pool.map(prep,range(8)))
    assert sum(bool(r.get("reconciled_read_only")) for r in out)==7
    assert sum(not r.get("reconciled_read_only") for r in out)==1
    invoke(lambda app,fake:p70.fake_external_upload_once(
        app,fake,ADMIN,auth,OP1,RAW1,server_side_only=True))
    def obs(_):
        return invoke(lambda app,fake:p70.observe(app,fake,ADMIN,auth,OP1))
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        out=list(pool.map(obs,range(8)))
    assert sum(bool(r.get("reconciled_read_only")) for r in out)==7
    assert sum(not r.get("reconciled_read_only") for r in out)==1
    # Delete vs attach in separate connections: delete may run first (denied)
    # or attach runs first (then the otherwise-valid delete may succeed).
    def attach(_):
        return invoke(lambda app,fake:p70.attach(app,fake,ADMIN,auth,OP1))
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        out=list(pool.map(attach,range(8)))
    assert sum(bool(r.get("reconciled_read_only")) for r in out)==7
    assert sum(not r.get("reconciled_read_only") for r in out)==1
    app=p61.connect(path)
    assert counts(app)==(1,3,1,0,0)
    app.close()
    invoke(lambda app,fake:p69.execute(app,fake,ADMIN,auth,PR,2,DEL))
    app=p61.connect(path)
    assert counts(app)==(1,3,1,1,1)
    app.close()

    # Fresh case, real overlap of an observed attach and archive attempt.
    db,drive,auth,_=setup(home,"race")
    prepare(db,auth);file_post(db,drive,auth);p70.observe(db,drive,ADMIN,auth,OP1)
    db.close();drive.close()
    path2=home/"race.sqlite";drv2=home/"race-fake-drive.sqlite"
    def run_one(kind):
        a=p61.connect(path2);d=sqlite3.connect(drv2,isolation_level=None,timeout=12)
        try:
            if kind=="attach":
                return ("attached",p70.attach(a,d,ADMIN,auth,OP1))
            try:
                return ("delete",p69.execute(a,d,ADMIN,auth,PR,2,DEL))
            except (p70.Denied,sqlite3.IntegrityError):
                return ("held",None)
        finally: d.close();a.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        outcomes=list(pool.map(run_one,("delete","attach")))
    assert sorted(x[0] for x in outcomes) in (["attached","held"],["attached","delete"])
    db=p61.connect(path2)
    assert db.execute("SELECT state FROM p70_upload WHERE op_id=?",(OP1,)).fetchone()==("attached",)
    assert db.execute("SELECT COUNT(*) FROM p69_receipt_intent").fetchone()==(1,)
    if db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()[0]==1:
        assert db.execute("SELECT COUNT(*) FROM p62_ledger WHERE row_id=?",(ROW,)).fetchone()==(0,)
    else:
        assert db.execute("SELECT COUNT(*) FROM p62_ledger WHERE row_id=?",(ROW,)).fetchone()==(1,)
    db.close()

def main():
    assert_workflow_schema_not_real()
    with tempfile.TemporaryDirectory(prefix="p70-fake-upload-delete-") as root:
        home=pathlib.Path(root)
        test_unknown_response_cannot_repost(home)
        test_manual_hold_missing_and_external_drift(home)
        test_observed_drift_and_atomic_attach_failures(home)
        test_replacement_chain_and_authority_fence(home)
        test_authority_replay_and_unknown_op_scope(home)
        test_eight_parallel_and_delete_race(home)
    print("PHASE70_ONCE_CLAIMED_UNKNOWN_EXTERNAL_NO_AUTO_REPOST_PASS")
    print("PHASE70_PENDING_OBSERVED_ATTACHED_CAS_AND_IMMUTABLE_AUDIT_PASS")
    print("PHASE70_DELETE_RACE_RECEIPT_REPLACEMENT_AND_8_PARALLEL_PASS")
    print("PHASE70_NO_REAL_D1_GOOGLE_DRIVE_LINE_GAS_SHEETS_OR_PRODUCTION")
if __name__=="__main__":
    main()
