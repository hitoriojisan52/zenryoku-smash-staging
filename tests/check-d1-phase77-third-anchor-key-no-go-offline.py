#!/usr/bin/env python3
"""Phase77 fifth synthetic anchor, dual restore and key lifecycle No-Go."""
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

t76=load("p77_t76","tests/check-d1-phase76-auditor-retention-no-go-offline.py")
model=load("p77_model","d1-staging/phase77/fictional_third_anchor_key_no_go.py")
t75=t76.t75
t74=t76.t74

def anchor():
    db=sqlite3.connect(":memory:",isolation_level=None)
    db.executescript((ROOT/"d1-staging/phase77/fictional-fifth-anchor.sql").read_text())
    db.executemany("INSERT INTO p77_key_epoch VALUES(?,?,?,?,?)",[
        (1,"retired",500,1500,0),
        (2,"active",1500,None,0)])
    return db

def capture(db,worm,seq,key_epoch,t):
    worm_mac=worm.execute(
       "SELECT anchor_mac FROM p74_worm_anchor WHERE receipt_op_id=? AND seq=?",
       (t74.OP,seq)).fetchone()[0]
    prev=(model.FAKE_GENESIS if seq==1 else db.execute(
        "SELECT link FROM p77_anchor_event WHERE receipt_scope=? AND seq=?",
        (t74.OP,seq-1)).fetchone()[0])
    link=model.fake_link(seq,worm_mac,key_epoch,t,prev)
    db.execute("INSERT INTO p77_anchor_event VALUES(?,?,?,?,?,?,?)",
               (t74.OP,seq,worm_mac,key_epoch,t,prev,link))

def view(app,drive,worm,auth,authority,external,**kw):
    return model.inspect_third_anchor_no_go(
        app,drive,worm,authority,external,
        t74.ADMIN,auth,t74.PR,t74.ROW,t74.OP,
        t76.AUDITOR,t76.AUD_TICKET,t76.OPERATOR,t76.OP_TICKET,**kw)

def safe(result):
    assert result["read_only"] and result["manual_review_required"]
    for key in ("independent_trusted_root_verified","real_signing_keys_verified",
                "key_rotation_approved","recovery_two_person_approval_verified",
                "recovery_go_authorized","restore_authorized","claim_reset_authorized",
                "external_claim_release_authorized","upload_retry_authorized",
                "witness_retry_authorized","automatic_resume_authorized",
                "deletion_authorized","evidence_purge_authorized",
                "pii_read_authorized","rpo_rto_approved","retention_policy_approved"):
        assert result[key] is False,key
    s=json.dumps(result)
    for private in (t74.OP,t74.PR,t74.ROW,t74.ADMIN,
                    t76.AUDITOR,t76.OPERATOR,t76.AUD_TICKET,t76.OP_TICKET,
                    "file_alias","worm_mac","person_key","fixture_digest"):
        assert private not in s
    return result

def blocked(fn):
    try: fn()
    except Exception as exc:
        if type(exc).__name__=="Denied" or isinstance(exc,sqlite3.Error):return
        raise
    raise AssertionError("invalid operation was allowed")

def append_second(app,drive,worm,auth):
    proof=t74.peek(app,drive,auth)
    t74.append(app,drive,worm,auth,proof,t74.REV2)

def test_aligned_and_revoked_key_no_go(home):
    app,drive,worm,auth=t75.make(home,"p77-aligned")
    authority=t76.authority();external=anchor()
    proof=t74.peek(app,drive,auth)
    t74.append(app,drive,worm,auth,proof)
    capture(external,worm,1,1,1000)
    append_second(app,drive,worm,auth)
    capture(external,worm,2,2,2000)
    before=tuple(c.total_changes for c in (app,drive,worm,authority,external))
    for i in range(8):
        r=safe(view(app,drive,worm,auth,authority,external,
                    self_claimed_approved=True,request_restore=True,
                    request_claim_reset=True))
        assert r["review_state"]=="HOLD_FAKE_ANCHOR_ALIGNED_BUT_NOT_TRUSTED"
        assert r["synthetic_anchor_count"]==2 and r["synthetic_worm_count_observed"]==2
    assert before==tuple(c.total_changes for c in (app,drive,worm,authority,external))
    external.execute("UPDATE p77_key_epoch SET compromised=1 WHERE epoch=2")
    assert safe(view(app,drive,worm,auth,authority,external))["review_state"]=="HOLD_FAKE_KEY_REVOKED_OR_REUSED"
    blocked(lambda:t74.t73.t72.t71.base.file_post(app,drive,auth))
    app.close();drive.close();worm.close();authority.close();external.close()

def test_double_restore_detected_by_fake_extra_anchor(home):
    name="p77-both"
    app,drive,worm,auth=t75.make(home,name)
    authority=t76.authority();external=anchor()
    proof=t74.peek(app,drive,auth)
    t74.append(app,drive,worm,auth,proof)
    capture(external,worm,1,1,1000)
    app_snapshot=home/"p77-app-old.sqlite"
    worm_snapshot=home/"p77-worm-old.sqlite"
    t74.restore_snapshot(app,app_snapshot)
    t74.restore_snapshot(worm,worm_snapshot)
    append_second(app,drive,worm,auth)
    capture(external,worm,2,2,2000)
    app.close();worm.close()
    app=t75.p61.connect(home/(name+".sqlite"))
    worm=sqlite3.connect(home/(name+"-fake-worm.sqlite"),
                         isolation_level=None,timeout=12)
    old=sqlite3.connect(app_snapshot);old.backup(app);old.close()
    old=sqlite3.connect(worm_snapshot);old.backup(worm);old.close()
    result=safe(view(app,drive,worm,auth,authority,external))
    assert result["witness_state"]=="ALIGNED_VERIFIED"
    assert result["synthetic_anchor_count"]==2
    assert result["synthetic_worm_count_observed"]==1
    assert result["review_state"]=="HOLD_APP_WORM_MAY_BOTH_BE_ROLLED_BACK"
    assert safe(view(app,drive,worm,auth,authority,None))["review_state"]=="HOLD_THIRD_ANCHOR_UNAVAILABLE"
    app.close();drive.close();worm.close();authority.close();external.close()

def test_anchor_tamper_key_reuse_and_admin_revocation(home):
    app,drive,worm,auth=t75.make(home,"p77-corrupt")
    authority=t76.authority();external=anchor()
    proof=t74.peek(app,drive,auth);t74.append(app,drive,worm,auth,proof)
    capture(external,worm,1,1,1000)
    append_second(app,drive,worm,auth)
    capture(external,worm,2,2,2000)
    blocked(lambda:external.execute("UPDATE p77_anchor_event SET worm_mac='FORGED' WHERE seq=2"))
    blocked(lambda:external.execute("DELETE FROM p77_anchor_event WHERE seq=2"))
    external.execute("DROP TRIGGER p77_no_update")
    external.execute("UPDATE p77_anchor_event SET worm_mac=? WHERE seq=2",("f"*64,))
    assert safe(view(app,drive,worm,auth,authority,external))["review_state"]=="HOLD_THIRD_ANCHOR_TAMPERED"
    # A privileged fixture operator can recompute public hashes; epoch rollback
    # is still rejected by the synthetic temporal policy (not real KMS).
    external.execute("UPDATE p77_anchor_event SET key_epoch=1,link=? WHERE seq=2",
       (model.fake_link(2,"f"*64,1,2000,external.execute(
          "SELECT link FROM p77_anchor_event WHERE seq=1").fetchone()[0]),))
    assert safe(view(app,drive,worm,auth,authority,external))["review_state"]=="HOLD_FAKE_KEY_REVOKED_OR_REUSED"
    authority.execute("UPDATE p76_principal SET active=0 WHERE subject_id=?",(t76.AUDITOR,))
    blocked(lambda:view(app,drive,worm,auth,authority,external,
                        self_claimed_approved=True,request_restore=True))
    app.close();drive.close();worm.close();authority.close();external.close()

def test_contract():
    t76.test_contract()
    source=(ROOT/"d1-staging/phase77/fictional_third_anchor_key_no_go.py").read_text()
    assert "INSERT INTO p77_" not in source and "UPDATE p77_" not in source
    assert "DELETE FROM p77_" not in source and "DriveApp" not in source
    routes=json.loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())["routes"]
    assert len(routes)==47 and all(r["routing"]=="GAS_ONLY" for r in routes)

def main():
    test_contract()
    with tempfile.TemporaryDirectory(prefix="p77-anchor-key-fixture-") as d:
        home=pathlib.Path(d)
        test_aligned_and_revoked_key_no_go(home)
        test_double_restore_detected_by_fake_extra_anchor(home)
        test_anchor_tamper_key_reuse_and_admin_revocation(home)
    print("PHASE77_FICTIONAL_THIRD_ANCHOR_DUAL_ROLLBACK_INDICATOR_PASS")
    print("PHASE77_KEY_EPOCH_COMPROMISE_AND_FAKE_IDENTITY_NO_GO_PASS")
    print("PHASE77_READ_ONLY_NO_POST_NO_RESTORE_NO_PURGE_47_GAS_ONLY_PASS")
    print("PHASE77_NO_REAL_D1_WORKER_GAS_DRIVE_LINE_OR_PRODUCTION")

if __name__=="__main__": main()
