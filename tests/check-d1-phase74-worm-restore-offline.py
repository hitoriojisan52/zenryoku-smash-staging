#!/usr/bin/env python3
"""Phase74 three isolated synthetic DBs: fake WORM, restore and no-repost."""
import concurrent.futures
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

t73=load("p74_t73","tests/check-d1-phase73-review-hmac-chain-offline.py")
model=load("p74_worm_model","d1-staging/phase74/fictional_worm_restore_guard.py")
p73=model.p73
p72=model.p72
p70=t73.p70
p61=t73.p61
ADMIN=t73.ADMIN
ROW=t73.ROW
PR=t73.PR
OP=t73.OP
REV=t73.REV
REV2=t73.REV2
DEL=t73.DEL

def blocked(fn,reason):
    try:
        fn()
    except (model.Denied,p73.Denied,p72.Denied,t73.t72.mod.Denied,
            t73.p69.Denied,t73.p70.Denied,sqlite3.Error):
        return
    raise AssertionError("No-Go wrongly allowed: "+reason)

def setup(home,name):
    app,drive,auth,member=t73.setup(home,name)
    app.executescript((ROOT/"d1-staging/phase74/fictional-app-witness-claims.sql").read_text())
    worm=sqlite3.connect(home/(name+"-fake-worm.sqlite"),
                         isolation_level=None,timeout=12)
    worm.executescript((ROOT/"d1-staging/phase74/fictional-independent-worm.sql").read_text())
    return app,drive,worm,auth,member

def prepare(app,drive,auth):
    t73.prepare_claimed(app,drive,auth)

def peek(app,drive,auth,actor=ADMIN):
    return t73.preview(app,drive,auth,actor)

def status(app,worm,auth,actor=ADMIN):
    result=model.inspect_read_only(app,worm,actor,auth,PR,ROW,OP)
    assert result["read_only"] and result["upload_retry_authorized"] is False
    assert result["deletion_authorized"] is False
    assert result["automatic_resume_authorized"] is False
    assert result["witness_retry_authorized"] is False
    text=json.dumps(result)
    for priv in ("FAKEFILE","file_alias","file_blob","file_name",
                 "member_id","line_user_id","public_url",OP,ADMIN,PR,ROW):
        assert priv not in text
    return result

def append(app,drive,worm,auth,proof,review=REV,actor=ADMIN,**kwargs):
    result=model.append_review_and_first_witness(
       app,drive,worm,actor,auth,review,PR,ROW,OP,
       proof["evidence_sha256"],proof["review_state"],**kwargs)
    assert result["deletion_authorized"] is False
    assert result["upload_retry_authorized"] is False
    return result

def count(app,worm):
    return (app.execute("SELECT COUNT(*) FROM p72_admin_review_event").fetchone()[0],
            app.execute("SELECT COUNT(*) FROM p73_review_link").fetchone()[0],
            app.execute("SELECT COUNT(*) FROM p74_enrollment").fetchone()[0],
            app.execute("SELECT COUNT(*) FROM p74_witness_attempt").fetchone()[0],
            worm.execute("SELECT COUNT(*) FROM p74_worm_anchor").fetchone()[0])

def restore_snapshot(source,where):
    backup=sqlite3.connect(where)
    try: source.backup(backup)
    finally: backup.close()

def test_aligned_two_admins_and_immutable_worm(home):
    app,drive,worm,auth,_=setup(home,"aligned")
    prepare(app,drive,auth)
    proof=peek(app,drive,auth)
    assert status(app,worm,auth)["review_state"]=="EMPTY_VERIFIED"
    assert append(app,drive,worm,auth,proof)["recorded_new_review"]
    assert status(app,worm,auth)["review_state"]=="ALIGNED_VERIFIED"
    backup_auth=p61.login(app,p61.BACKUP,"z")
    pb=peek(app,drive,backup_auth,p61.BACKUP)
    assert append(app,drive,worm,backup_auth,pb,REV2,p61.BACKUP)["recorded_new_review"]
    assert status(app,worm,backup_auth,p61.BACKUP)["review_count"]==2
    assert count(app,worm)==(2,2,1,2,2)
    assert not append(app,drive,worm,auth,proof)["recorded_new_review"]
    assert count(app,worm)==(2,2,1,2,2)
    blocked(lambda:worm.execute("UPDATE p74_worm_anchor SET link_mac='FORGE'"),
            "fake WORM SQL update must be rejected")
    blocked(lambda:worm.execute("DELETE FROM p74_worm_anchor"),
            "fake WORM SQL delete must be rejected")
    blocked(lambda:app.execute("DELETE FROM p74_witness_attempt"),
            "durable attempt must be immutable")
    blocked(lambda:app.execute("DELETE FROM p74_enrollment"),
            "enrollment cannot be reset")
    assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(1,)
    assert app.execute("SELECT COUNT(*) FROM p70_external_upload_claim").fetchone()==(1,)
    blocked(lambda:t73.t72.t71.base.file_post(app,drive,auth),
            "receipt storage claimed once remains no-retry")
    blocked(lambda:t73.t72.t71.base.p69.execute(app,drive,ADMIN,auth,PR,2,DEL),
            "pending receipt cannot be deleted on review success")
    app.close();drive.close();worm.close()

def test_lost_witness_response_and_ambiguous_absence(home):
    for label in ("lost","no_external","insert_failure"):
        app,drive,worm,auth,_=setup(home,label)
        prepare(app,drive,auth)
        proof=peek(app,drive,auth)
        if label=="lost":
            blocked(lambda:append(app,drive,worm,auth,proof,
                     simulate_response_lost=True),"response lost after WORM commit")
            assert status(app,worm,auth)["review_state"]=="ALIGNED_VERIFIED"
            assert not append(app,drive,worm,auth,proof)["recorded_new_review"]
            assert count(app,worm)==(1,1,1,1,1)
        else:
            if label=="insert_failure":
                worm.execute("""CREATE TRIGGER fake_worm_disk_full
                  BEFORE INSERT ON p74_worm_anchor
                  BEGIN SELECT RAISE(ABORT,'fake external disk failure'); END""")
            blocked(lambda:append(app,drive,worm,auth,proof,
                    simulate_no_external_write=(label=="no_external")),
                    "claim committed but fake external outcome missing")
            assert status(app,worm,auth)["review_state"]=="HOLD_ANCHOR_OUTCOME_UNKNOWN"
            assert count(app,worm)==(1,1,1,1,0)
            blocked(lambda:append(app,drive,worm,auth,proof),
                    "cannot append or repeat witness after ambiguous claim")
            blocked(lambda:model.witness_unclaimed_tail_once(
                app,worm,ADMIN,auth,PR,ROW,OP),
                "witness repeat forbidden even if external appears absent")
            assert count(app,worm)==(1,1,1,1,0)
        blocked(lambda:t73.t72.t71.base.file_post(app,drive,auth),
                "receipt POST retry always forbidden")
        app.close();drive.close();worm.close()

def test_first_time_witness_after_local_commit(home):
    app,drive,worm,auth,_=setup(home,"first")
    prepare(app,drive,auth)
    model.enroll_new_receipt_only(app,worm,ADMIN,auth,PR,ROW,OP)
    proof=peek(app,drive,auth)
    p73.record_chained_review(app,drive,ADMIN,auth,REV,PR,ROW,OP,
                              proof["evidence_sha256"],proof["review_state"])
    assert status(app,worm,auth)["review_state"]=="HOLD_UNCLAIMED_TAIL"
    assert model.witness_unclaimed_tail_once(
        app,worm,ADMIN,auth,PR,ROW,OP)["review_state"]=="ALIGNED_VERIFIED"
    assert status(app,worm,auth)["review_state"]=="ALIGNED_VERIFIED"
    blocked(lambda:model.witness_unclaimed_tail_once(app,worm,ADMIN,auth,PR,ROW,OP),
            "second external witness POST after first claim")
    assert count(app,worm)==(1,1,1,1,1)
    app.close();drive.close();worm.close()

def test_restore_application_behind_independent_worm(home):
    app,drive,worm,auth,_=setup(home,"app_restore")
    prepare(app,drive,auth)
    p=peek(app,drive,auth)
    append(app,drive,worm,auth,p)
    snap=home/"app_restore-snapshot.sqlite"
    restore_snapshot(app,snap)
    append(app,drive,worm,auth,p,REV2)
    assert status(app,worm,auth)["review_count"]==2
    app.close()
    restored=p61.connect(home/"app_restore.sqlite")
    old=sqlite3.connect(snap)
    old.backup(restored);old.close()
    assert status(restored,worm,auth)["review_state"]=="HOLD_RESTORED_APP"
    proof=peek(restored,drive,auth)
    blocked(lambda:append(restored,drive,worm,auth,proof,"P74-NEW-AFTER-RESTORE"),
            "restored old app cannot write fresh audit against later witness")
    assert restored.execute("SELECT COUNT(*) FROM p72_admin_review_event").fetchone()==(1,)
    assert worm.execute("SELECT COUNT(*) FROM p74_worm_anchor").fetchone()==(2,)
    restored.close();drive.close();worm.close()

def test_restore_worm_behind_claim_and_no_double_anchor(home):
    app,drive,worm,auth,_=setup(home,"worm_restore")
    prepare(app,drive,auth)
    p=peek(app,drive,auth)
    append(app,drive,worm,auth,p)
    snap=home/"worm-older-snapshot.sqlite"
    restore_snapshot(worm,snap)
    append(app,drive,worm,auth,p,REV2)
    assert count(app,worm)==(2,2,1,2,2)
    worm.close()
    worm=sqlite3.connect(home/"worm_restore-fake-worm.sqlite",isolation_level=None,timeout=12)
    old=sqlite3.connect(snap)
    old.backup(worm);old.close()
    assert status(app,worm,auth)["review_state"]=="HOLD_ANCHOR_OUTCOME_UNKNOWN"
    blocked(lambda:model.witness_unclaimed_tail_once(app,worm,ADMIN,auth,PR,ROW,OP),
            "truncated WORM cannot be silently refilled from app after claim")
    blocked(lambda:append(app,drive,worm,auth,p,"P74-WRONG-POST-RESTORE"),
            "restored WORM cannot restart app review chain")
    assert count(app,worm)==(2,2,1,2,1)
    app.close();drive.close();worm.close()

def test_corrupt_worm_and_legacy_not_backdated(home):
    for label in ("forged_anchor","forged_head","legacy"):
        app,drive,worm,auth,_=setup(home,label)
        prepare(app,drive,auth)
        p=peek(app,drive,auth)
        if label=="legacy":
            p73.record_chained_review(app,drive,ADMIN,auth,REV,PR,ROW,OP,
                                      p["evidence_sha256"],p["review_state"])
            assert status(app,worm,auth)["review_state"]=="HOLD_LEGACY_OR_RESTORED_APP"
            blocked(lambda:model.enroll_new_receipt_only(
                app,worm,ADMIN,auth,PR,ROW,OP),
                "no retroactive witness of pre-Phase74 review event")
        else:
            append(app,drive,worm,auth,p)
            if label=="forged_anchor":
                worm.execute("DROP TRIGGER p74_worm_no_update")
                worm.execute("UPDATE p74_worm_anchor SET link_mac=?",
                             ("f"*64,))
                assert status(app,worm,auth)["review_state"]=="HOLD_WORM_INTEGRITY"
            else:
                app.execute("DROP TRIGGER p73_head_forward_cas")
                app.execute("UPDATE p73_review_head SET last_mac=?",
                            ("f"*64,))
                assert status(app,worm,auth)["review_state"]=="HOLD_APP_CHAIN_INTEGRITY"
            blocked(lambda:append(app,drive,worm,auth,p,REV2),
                    "any mismatched original history prevents new append")
        assert worm.execute("SELECT COUNT(*) FROM p74_worm_anchor").fetchone()[0] in (0,1)
        app.close();drive.close();worm.close()

def test_current_admin_fence_and_concurrent_append(home):
    app,drive,worm,auth,member=setup(home,"parallel")
    prepare(app,drive,auth)
    p=peek(app,drive,auth)
    app.close();drive.close();worm.close()
    path=home/"parallel.sqlite"
    drive_path=home/"parallel-fake-drive.sqlite"
    worm_path=home/"parallel-fake-worm.sqlite"
    def invoke(i):
        app=p61.connect(path)
        drive=sqlite3.connect(drive_path,isolation_level=None,timeout=12)
        worm=sqlite3.connect(worm_path,isolation_level=None,timeout=12)
        try:
            try:
                return ("ok",append(app,drive,worm,auth,p))
            except (model.Denied,p73.Denied,t73.t72.mod.Denied,sqlite3.OperationalError):
                return ("held",None)
        finally: app.close();drive.close();worm.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results=list(pool.map(invoke,range(8)))
    assert sum(x[0]=="ok" and x[1]["recorded_new_review"] for x in results)==1,results
    app=p61.connect(path)
    drive=sqlite3.connect(drive_path,isolation_level=None,timeout=12)
    worm=sqlite3.connect(worm_path,isolation_level=None,timeout=12)
    assert status(app,worm,auth)["review_state"]=="ALIGNED_VERIFIED"
    assert count(app,worm)==(1,1,1,1,1)
    assert status(app,worm,auth)["review_count"]==1
    blocked(lambda:status(app,worm,member,t73.t72.t71.MEMBER),
            "wrong ordinary member cannot inspect")
    app.execute("UPDATE p51_authority_fence SET revision=revision+1 WHERE member_id=?",(ADMIN,))
    blocked(lambda:status(app,worm,auth),"old fence cannot read witness")
    blocked(lambda:append(app,drive,worm,auth,p,REV2),
            "old fence cannot append new receipt review")
    assert count(app,worm)==(1,1,1,1,1)
    app.close();drive.close();worm.close()

def test_archived_receipt_evidence_still_witnessed(home):
    app,drive,worm,auth,_=setup(home,"archived")
    prepare(app,drive,auth)
    p=peek(app,drive,auth)
    append(app,drive,worm,auth,p)
    p70.observe(app,drive,ADMIN,auth,OP)
    p70.attach(app,drive,ADMIN,auth,OP)
    t73.t72.t71.base.p69.execute(app,drive,ADMIN,auth,PR,2,DEL)
    again=peek(app,drive,auth)
    assert again["review_state"]=="VERIFIED_ARCHIVED"
    append(app,drive,worm,auth,again,REV2)
    assert status(app,worm,auth)["review_count"]==2
    assert app.execute("SELECT COUNT(*) FROM p69_archive_receipt_manifest").fetchone()==(1,)
    assert app.execute("SELECT COUNT(*) FROM p70_external_upload_claim").fetchone()==(1,)
    assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(1,)
    app.close();drive.close();worm.close()

def test_47_api_and_offline_only():
    t73.test_contract()
    source=(ROOT/"d1-staging/phase74/fictional_worm_restore_guard.py").read_text()
    assert "fake_external_upload_once(" not in source
    assert "claim_external_once(" not in source
    assert "DriveApp" not in source and "import requests" not in source
    schemas=[(ROOT/x).read_text() for x in (
        "d1-staging/phase74/fictional-app-witness-claims.sql",
        "d1-staging/phase74/fictional-independent-worm.sql")]
    assert "ALTER TABLE p73" not in "".join(schemas)
    assert "CREATE TABLE p74_witness_attempt" in schemas[0]
    assert "p74_worm_no_delete" in schemas[1]
    routes=json.loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())["routes"]
    assert len(routes)==47 and all(x["routing"]=="GAS_ONLY" for x in routes)

def main():
    test_47_api_and_offline_only()
    with tempfile.TemporaryDirectory(prefix="p74-three-fake-independent-dbs-") as folder:
        home=pathlib.Path(folder)
        test_aligned_two_admins_and_immutable_worm(home)
        test_lost_witness_response_and_ambiguous_absence(home)
        test_first_time_witness_after_local_commit(home)
        test_restore_application_behind_independent_worm(home)
        test_restore_worm_behind_claim_and_no_double_anchor(home)
        test_corrupt_worm_and_legacy_not_backdated(home)
        test_current_admin_fence_and_concurrent_append(home)
        test_archived_receipt_evidence_still_witnessed(home)
    print("PHASE74_THREE_INDEPENDENT_SQLITE_WORM_RESTORE_AND_NO_DOUBLE_WITNESS_PASS")
    print("PHASE74_LOST_RESPONSE_CLAIM_PERSISTS_APP_OR_WORM_RESTORE_FAIL_CLOSED_PASS")
    print("PHASE74_EIGHT_PARALLEL_CURRENT_ADMIN_AND_47_GAS_ONLY_PASS")
    print("PHASE74_NO_REAL_D1_DRIVE_WORKER_GAS_LINE_SHEETS_OR_PRODUCTION")
if __name__=="__main__":
    main()
