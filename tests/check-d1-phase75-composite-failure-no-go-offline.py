#!/usr/bin/env python3
"""Phase75 three fake DB composite faults, immutable claims and No-Go."""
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

t74=load("p75_t74","tests/check-d1-phase74-worm-restore-offline.py")
model=load("p75_gate","d1-staging/phase75/fictional_composite_recovery_no_go.py")
p74=model.p74
p73=model.p73
p72=model.p72
p61=t74.p61

def inspect(app,drive,worm,auth,admin=t74.ADMIN):
    a=model.offline_recovery_gate(app,drive,worm,admin,auth,t74.PR,t74.ROW,t74.OP,
        independent_auditor_attested=True,recovery_operator_attested=True)
    assert a["read_only"] and a["manual_review_required"]
    assert not any(a[k] for k in (
        "independent_auditor_verified","trusted_key_verified",
        "production_worm_verified","recovery_go_authorized",
        "restore_authorized","claim_reset_authorized",
        "upload_retry_authorized","witness_retry_authorized",
        "automatic_resume_authorized","deletion_authorized",
        "independent_attestation_accepted"))
    assert a["review_state"].startswith("HOLD_")
    assert all(k not in a for k in ("receipt_op_id","file_alias","evidence_sha256",
                                   "actor","line_user_id","session","url"))
    for sensitive in (t74.OP,t74.PR,t74.ROW,t74.ADMIN,"fake_drive","file_blob"):
        assert sensitive not in json.dumps(a)
    return a

def blocked(fn):
    try: fn()
    except Exception as exc:
        # Historical offline fixture modules are loaded under distinct names;
        # their independent Denied classes have different Python identities.
        if isinstance(exc,sqlite3.Error) or type(exc).__name__=="Denied":
            return
        raise
    raise AssertionError("forbidden operation accepted")

def make(home,name):
    app,drive,worm,auth,_=t74.setup(home,name)
    t74.prepare(app,drive,auth)
    return app,drive,worm,auth

def test_aligned_is_not_go(home):
    app,drive,worm,auth=make(home,"aligned")
    p=t74.peek(app,drive,auth)
    assert t74.append(app,drive,worm,auth,p)["recorded_new_review"]
    result=inspect(app,drive,worm,auth)
    assert result["witness_state"]=="ALIGNED_VERIFIED"
    assert result["receipt_state"]=="VERIFIED_PENDING"
    assert result["review_state"]=="HOLD_REAL_ATTESTATION_NOT_AVAILABLE"
    assert result["external_upload_claimed"] and result["witness_attempt_count"]==1
    before=(app.total_changes,drive.total_changes,worm.total_changes)
    for _ in range(8): inspect(app,drive,worm,auth)
    assert (app.total_changes,drive.total_changes,worm.total_changes)==before
    blocked(lambda:t74.t73.t72.t71.base.file_post(app,drive,auth))
    app.close();drive.close();worm.close()

def test_simultaneous_external_absence_and_lost_witness(home):
    app,drive,worm,auth=make(home,"missing")
    p=t74.peek(app,drive,auth)
    blocked(lambda:t74.append(app,drive,worm,auth,p,
                              simulate_no_external_write=True))
    drive.execute("DELETE FROM fake_drive")
    r=inspect(app,drive,worm,auth)
    assert r["witness_state"]=="HOLD_ANCHOR_OUTCOME_UNKNOWN"
    assert r["receipt_state"]=="HOLD_EXTERNAL_UNKNOWN"
    assert r["review_state"]=="HOLD_COMPOSITE_EVIDENCE_OR_RESTORE"
    blocked(lambda:p74.witness_unclaimed_tail_once(
        app,worm,t74.ADMIN,auth,t74.PR,t74.ROW,t74.OP))
    blocked(lambda:t74.t73.t72.t71.base.file_post(app,drive,auth))
    assert app.execute("SELECT COUNT(*) FROM p74_witness_attempt").fetchone()[0]==1
    assert worm.execute("SELECT COUNT(*) FROM p74_worm_anchor").fetchone()[0]==0
    app.close();drive.close();worm.close()

def test_restore_app_then_external_acl_change(home):
    app,drive,worm,auth=make(home,"apprestore")
    p=t74.peek(app,drive,auth)
    t74.append(app,drive,worm,auth,p)
    snap=home/"apprestore-old.sqlite"
    t74.restore_snapshot(app,snap)
    t74.append(app,drive,worm,auth,p,t74.REV2)
    app.close()
    app=p61.connect(home/"apprestore.sqlite")
    old=sqlite3.connect(snap);old.backup(app);old.close()
    drive.execute("UPDATE fake_drive SET acl_snapshot='FORGED'")
    r=inspect(app,drive,worm,auth)
    assert r["witness_state"]=="HOLD_RESTORED_APP"
    assert r["receipt_state"]=="HOLD_EXTERNAL_MISMATCH"
    assert r["review_state"]=="HOLD_COMPOSITE_EVIDENCE_OR_RESTORE"
    assert worm.execute("SELECT COUNT(*) FROM p74_worm_anchor").fetchone()[0]==2
    blocked(lambda:t74.append(app,drive,worm,auth,t74.peek(app,drive,auth),
                               "P75-NEW-AFTER-APP-ROLLBACK"))
    app.close();drive.close();worm.close()

def test_restore_worm_then_claimed_drive_absence(home):
    app,drive,worm,auth=make(home,"wormrestore")
    p=t74.peek(app,drive,auth)
    t74.append(app,drive,worm,auth,p)
    snap=home/"wormrestore-old.sqlite"
    t74.restore_snapshot(worm,snap)
    t74.append(app,drive,worm,auth,p,t74.REV2)
    worm.close()
    worm=sqlite3.connect(home/"wormrestore-fake-worm.sqlite",
                         isolation_level=None,timeout=12)
    old=sqlite3.connect(snap);old.backup(worm);old.close()
    drive.execute("DELETE FROM fake_drive")
    r=inspect(app,drive,worm,auth)
    assert r["witness_state"]=="HOLD_ANCHOR_OUTCOME_UNKNOWN"
    assert r["receipt_state"]=="HOLD_EXTERNAL_UNKNOWN"
    assert r["witness_attempt_count"]==2
    blocked(lambda:p74.witness_unclaimed_tail_once(
        app,worm,t74.ADMIN,auth,t74.PR,t74.ROW,t74.OP))
    app.close();drive.close();worm.close()

def test_corruption_admin_fence_and_missing_worm(home):
    app,drive,worm,auth=make(home,"fence")
    p=t74.peek(app,drive,auth)
    t74.append(app,drive,worm,auth,p)
    assert inspect(app,None,worm,auth)["receipt_state"]=="HOLD_EXTERNAL_UNAVAILABLE"
    assert inspect(app,drive,None,auth)["witness_state"]=="HOLD_WORM_UNAVAILABLE"
    worm.execute("DROP TRIGGER p74_worm_no_update")
    worm.execute("UPDATE p74_worm_anchor SET link_mac=?",("f"*64,))
    assert inspect(app,drive,worm,auth)["witness_state"]=="HOLD_WORM_INTEGRITY"
    app.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(t74.ADMIN,))
    blocked(lambda:inspect(app,drive,worm,auth))
    app.execute("UPDATE members SET is_admin=1 WHERE member_id=?",(t74.ADMIN,))
    app.execute("UPDATE p51_authority_fence SET revision=revision+1 WHERE member_id=?",
                (t74.ADMIN,))
    blocked(lambda:inspect(app,drive,worm,auth))
    app.close();drive.close();worm.close()

def test_double_restore_indistinguishable_is_no_go(home):
    app,drive,worm,auth=make(home,"bothrestore")
    p=t74.peek(app,drive,auth)
    t74.append(app,drive,worm,auth,p)
    snap_app=home/"bothrestore-app-snapshot.sqlite"
    snap_worm=home/"bothrestore-worm-snapshot.sqlite"
    t74.restore_snapshot(app,snap_app)
    t74.restore_snapshot(worm,snap_worm)
    t74.append(app,drive,worm,auth,p,t74.REV2)
    app.close();worm.close()
    app=p61.connect(home/"bothrestore.sqlite")
    worm=sqlite3.connect(home/"bothrestore-fake-worm.sqlite",
                         isolation_level=None,timeout=12)
    old=sqlite3.connect(snap_app);old.backup(app);old.close()
    old=sqlite3.connect(snap_worm);old.backup(worm);old.close()
    # Both fake systems agree on an older prefix. There is NO independent
    # nonrollbackable trusted root to prove that the later event existed.
    r=inspect(app,drive,worm,auth)
    assert r["witness_state"]=="ALIGNED_VERIFIED"
    assert r["review_state"]=="HOLD_REAL_ATTESTATION_NOT_AVAILABLE"
    assert r["review_count"]==1 and r["witness_count"]==1
    app.close();drive.close();worm.close()

def test_contract():
    t74.test_47_api_and_offline_only()
    source=(ROOT/"d1-staging/phase75/fictional_composite_recovery_no_go.py").read_text()
    assert "BEGIN" in source and "INSERT INTO" not in source
    assert "UPDATE " not in source and "DELETE FROM" not in source
    assert "import requests" not in source and "DriveApp" not in source
    assert "claim_external_once(" not in source
    routes=json.loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())["routes"]
    assert len(routes)==47 and all(x["routing"]=="GAS_ONLY" for x in routes)

def main():
    test_contract()
    with tempfile.TemporaryDirectory(prefix="p75-triple-offline-failure-") as d:
        home=pathlib.Path(d)
        test_aligned_is_not_go(home)
        test_simultaneous_external_absence_and_lost_witness(home)
        test_restore_app_then_external_acl_change(home)
        test_restore_worm_then_claimed_drive_absence(home)
        test_corruption_admin_fence_and_missing_worm(home)
        test_double_restore_indistinguishable_is_no_go(home)
    print("PHASE75_TRIPLE_COMPOSITE_FAULT_RESTORE_NO_GO_PASS")
    print("PHASE75_DOUBLE_RESTORE_INDETERMINATE_NO_TRUSTED_ROOT_PASS")
    print("PHASE75_READ_ONLY_ADMIN_FENCE_NO_REPOST_47_GAS_ONLY_PASS")
    print("PHASE75_NO_REAL_D1_WORKER_GAS_DRIVE_LINE_OR_PRODUCTION")
if __name__=="__main__": main()
