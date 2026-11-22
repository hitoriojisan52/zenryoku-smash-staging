#!/usr/bin/env python3
"""Phase76 independent fictional auditor/operator, immutable evidence, No-Go."""
import hashlib
import importlib.util
import json
import pathlib
import sqlite3
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
def load(name, relative):
    spec = importlib.util.spec_from_file_location(name, ROOT / relative)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

t75 = load("p76_test_parent", "tests/check-d1-phase75-composite-failure-no-go-offline.py")
model = load("p76_model", "d1-staging/phase76/fictional_independent_authority_no_go.py")
t74 = t75.t74

AUDITOR = "FAKE-AUDITOR-01"
OPERATOR = "FAKE-RESTORER-02"
AUD_TICKET = "synthetic-auditor-ticket"
OP_TICKET = "synthetic-operator-ticket"

def authority():
    db = sqlite3.connect(":memory:", isolation_level=None)
    db.executescript((ROOT/"d1-staging/phase76/fictional-separate-authority.sql").read_text())
    rows = [
        (t74.ADMIN,"PERSON-ADMIN","admin_binding",1,1),
        (AUDITOR,"PERSON-AUDITOR","auditor",1,2),
        (OPERATOR,"PERSON-RESTORER","operator",1,3),
    ]
    db.executemany(
        "INSERT INTO p76_principal VALUES (?,?,?,?,?,?)",
        [(*row,model.PUBLIC_FAKE_ISSUER) for row in rows])
    db.executemany("INSERT INTO p76_session VALUES (?,?,?,?,?)",[
        (AUD_TICKET,AUDITOR,2,2000,0),
        (OP_TICKET,OPERATOR,3,2000,0)])
    prev = "FICTIONAL_GENESIS"
    for seq,kind in enumerate(model.EXPECTED_KINDS,1):
        digest = hashlib.sha256(("fake-p76-"+kind).encode()).hexdigest()
        link = hashlib.sha256(f"{seq}|{kind}|{digest}|{prev}".encode("ascii")).hexdigest()
        db.execute("INSERT INTO p76_evidence VALUES (?,?,?,?,?,?,?,?)",
                   (seq,kind,digest,prev,link,"UNDECIDED",None,"DENY_PENDING_APPROVAL"))
        prev = link
    return db

def view(app,drive,worm,auth,db,**kwargs):
    return model.inspect_separation_no_go(
        app,drive,worm,db,t74.ADMIN,auth,t74.PR,t74.ROW,t74.OP,
        kwargs.pop("auditor_id",AUDITOR),kwargs.pop("auditor_ticket",AUD_TICKET),
        kwargs.pop("operator_id",OPERATOR),kwargs.pop("operator_ticket",OP_TICKET),
        **kwargs)

def reject(callback):
    try: callback()
    except Exception as exc:
        if type(exc).__name__ == "Denied" or isinstance(exc,sqlite3.Error):
            return
        raise
    raise AssertionError("synthetic unauthorized attempt incorrectly accepted")

def assert_safe(result):
    assert result["read_only"] and result["manual_review_required"]
    assert result["synthetic_role_separation_checked"]
    assert result["synthetic_evidence_class_count"] == 3
    assert result["review_state"] == "HOLD_INDEPENDENT_TRUST_AND_RETENTION_UNAPPROVED"
    for key in ("recovery_go_authorized","restore_authorized","claim_reset_authorized",
                "upload_retry_authorized","witness_retry_authorized",
                "automatic_resume_authorized","deletion_authorized",
                "external_claim_release_authorized","evidence_purge_authorized",
                "pii_read_authorized","independent_auditor_verified",
                "independent_operator_verified","independent_attestation_accepted",
                "trusted_key_verified","production_worm_verified",
                "rpo_rto_approved","retention_policy_approved"):
        assert result[key] is False, key
    payload=json.dumps(result)
    for secret in (AUDITOR,OPERATOR,AUD_TICKET,OP_TICKET,
                   t74.ADMIN,t74.PR,t74.ROW,t74.OP,"fake_drive",
                   "file_blob","file_alias","fixture_digest","person_key"):
        assert secret not in payload
    return result

def test_valid_separation_is_still_no_go(home):
    app,drive,worm,auth=t75.make(home,"p76-valid")
    proof=t74.peek(app,drive,auth)
    t74.append(app,drive,worm,auth,proof)
    db=authority()
    before=tuple(c.total_changes for c in (app,drive,worm,db))
    for i in range(8):
        assert_safe(view(app,drive,worm,auth,db,
                         self_claimed_auditor=True,
                         self_claimed_operator=True,
                         request_restore=True,request_pii=True,request_purge=True))
    assert before == tuple(c.total_changes for c in (app,drive,worm,db))
    assert db.execute("SELECT COUNT(*) FROM p76_evidence").fetchone()[0] == 3
    reject(lambda:t74.t73.t72.t71.base.file_post(app,drive,auth))
    app.close();drive.close();worm.close();db.close()

def test_self_claims_stale_roles_and_impersonation(home):
    app,drive,worm,auth=t75.make(home,"p76-auth")
    cases=[
        ("missing-role",lambda d:d.execute("DELETE FROM p76_principal WHERE subject_id=?",(AUDITOR,))),
        ("withdrawn-auditor",lambda d:d.execute("UPDATE p76_principal SET active=0 WHERE subject_id=?",(AUDITOR,))),
        ("demoted-restorer",lambda d:d.execute("UPDATE p76_principal SET role='auditor' WHERE subject_id=?",(OPERATOR,))),
        ("old-fence",lambda d:d.execute("UPDATE p76_principal SET epoch=epoch+1 WHERE subject_id=?",(AUDITOR,))),
        ("revoked-ticket",lambda d:d.execute("UPDATE p76_session SET revoked=1 WHERE subject_id=?",(AUDITOR,))),
        ("expired-ticket",lambda d:d.execute("UPDATE p76_session SET expires_at=500 WHERE subject_id=?",(OPERATOR,))),
        ("same-person",lambda d:d.execute("UPDATE p76_principal SET person_key='PERSON-AUDITOR' WHERE subject_id=?",(OPERATOR,))),
        ("same-as-admin",lambda d:d.execute("UPDATE p76_principal SET person_key='PERSON-ADMIN' WHERE subject_id=?",(AUDITOR,))),
        ("wrong-issuer",lambda d:d.execute("UPDATE p76_principal SET issuer='SELF' WHERE subject_id=?",(AUDITOR,))),
        ("disabled-admin-binding",lambda d:d.execute("UPDATE p76_principal SET active=0 WHERE subject_id=?",(t74.ADMIN,))),
    ]
    for name,modify in cases:
        db=authority();modify(db)
        reject(lambda:view(app,drive,worm,auth,db,
                           self_claimed_auditor=True,self_claimed_operator=True,
                           request_restore=True))
        db.close()
    db=authority()
    reject(lambda:view(app,drive,worm,auth,db,auditor_ticket=OP_TICKET))
    reject(lambda:view(app,drive,worm,auth,db,auditor_id=OPERATOR))
    reject(lambda:view(app,drive,worm,auth,db,operator_id=AUDITOR))
    reject(lambda:view(app,drive,worm,auth,db,now=2000))
    reject(lambda:view(app,drive,worm,auth,db,now=-1))
    reject(lambda:view(app,drive,worm,auth,None))
    db.close()
    db=authority()
    app.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(t74.ADMIN,))
    reject(lambda:view(app,drive,worm,auth,db))
    app.execute("UPDATE members SET is_admin=1 WHERE member_id=?",(t74.ADMIN,))
    app.execute("UPDATE p51_authority_fence SET revision=revision+1 WHERE member_id=?",(t74.ADMIN,))
    reject(lambda:view(app,drive,worm,auth,db))
    db.close()
    app.close();drive.close();worm.close()

def test_evidence_tamper_and_retention_no_go(home):
    app,drive,worm,auth=t75.make(home,"p76-evidence")
    for change in (
        lambda d:d.execute("DELETE FROM p76_evidence WHERE seq=2"),
        lambda d:d.execute("UPDATE p76_evidence SET fixture_digest='changed' WHERE seq=2"),
    ):
        db=authority()
        reject(lambda:change(db))  # immutable SQL trigger
        assert_safe(view(app,drive,worm,auth,db))
        db.close()
    cases=[
        "UPDATE p76_evidence SET fixture_digest='changed' WHERE seq=2",
        "UPDATE p76_evidence SET delete_after=1234 WHERE seq=2",
        "UPDATE p76_evidence SET retention_policy='APPROVED' WHERE seq=2",
        "UPDATE p76_evidence SET pii_view_policy='ALLOW' WHERE seq=3",
    ]
    for query in cases:
        db=authority()
        db.execute("DROP TRIGGER p76_immutable_update")
        db.execute("DROP TRIGGER p76_immutable_delete")
        # Simulate a privileged adversary bypassing the fixture's SQL guards.
        # CHECK constraints themselves may still reject a disallowed mutation.
        try:
            db.execute(query)
        except sqlite3.IntegrityError:
            pass
        else:
            reject(lambda:view(app,drive,worm,auth,db))
        db.close()
    # Lost historic evidence is rejected even if remaining sequence is aligned.
    db=authority();db.execute("DROP TRIGGER p76_immutable_delete")
    db.execute("DELETE FROM p76_evidence WHERE seq=2")
    reject(lambda:view(app,drive,worm,auth,db))
    db.close()
    app.close();drive.close();worm.close()

def test_contract():
    t75.test_contract()
    src=(ROOT/"d1-staging/phase76/fictional_independent_authority_no_go.py").read_text()
    assert "UPDATE p76_" not in src and "DELETE FROM p76_" not in src
    assert "INSERT INTO p76_" not in src and "requests" not in src
    assert "DriveApp" not in src and "cloudflare" not in src.lower()
    assert "p75.offline_recovery_gate" in src
    routes=json.loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())["routes"]
    assert len(routes)==47 and all(x["routing"]=="GAS_ONLY" for x in routes)

def main():
    test_contract()
    with tempfile.TemporaryDirectory(prefix="p76-offline-separate-role-") as d:
        home=pathlib.Path(d)
        test_valid_separation_is_still_no_go(home)
        test_self_claims_stale_roles_and_impersonation(home)
        test_evidence_tamper_and_retention_no_go(home)
    print("PHASE76_INDEPENDENT_FICTIONAL_ROLE_AND_SESSION_SEPARATION_PASS")
    print("PHASE76_EVIDENCE_IMMUTABILITY_RETENTION_AND_PII_NO_GO_PASS")
    print("PHASE76_NO_REAL_RESTORE_POST_CLAIM_RESET_OR_PURGE_47_GAS_ONLY_PASS")
    print("PHASE76_NO_REAL_D1_WORKER_GAS_DRIVE_LINE_OR_PRODUCTION")

if __name__ == "__main__": main()
