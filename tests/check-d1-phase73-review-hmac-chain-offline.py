#!/usr/bin/env python3
"""Phase73: synthetic app-only ordered audit chain, tamper and CAS tests."""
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

t72=load("phase73_t72","tests/check-d1-phase72-admin-review-audit-offline.py")
model=load("phase73_model","d1-staging/phase73/fictional_review_hmac_chain.py")
p72=model.p72
p69=t72.p69
p70=t72.p70
p61=t72.p61
ADMIN=t72.ADMIN
ROW=t72.ROW
PR=t72.PR
OP=t72.OP
RAW=t72.RAW
REV=t72.REV
REV2=t72.REV2
DEL=t72.DELETE

def fail(fn,reason):
    try:
        fn()
    except (model.Denied,model.p72.Denied,model.p72.p69.Denied,
            t72.mod.Denied,t72.p69.Denied,t72.p70.Denied,
            sqlite3.IntegrityError,sqlite3.OperationalError):
        return
    raise AssertionError("invalid action unexpectedly accepted: "+reason)

def setup(home,label):
    db,drive,auth,member=t72.setup(home,label)
    db.executescript((ROOT/"d1-staging/phase73/fictional-review-hmac-chain.sql").read_text())
    return db,drive,auth,member

def prepare_claimed(db,drive,auth):
    t72.t71.base.prepare(db,auth)
    t72.t71.base.file_post(db,drive,auth)
    assert db.execute("SELECT COUNT(*) FROM p70_external_upload_claim").fetchone()==(1,)

def preview(db,drive,auth,reviewer=ADMIN):
    return t72.mod.review_preview(db,drive,reviewer,auth,PR,ROW,OP)

def add(db,drive,auth,p,review=REV,reviewer=ADMIN):
    response=model.record_chained_review(db,drive,reviewer,auth,
         review,PR,ROW,OP,p["evidence_sha256"],p["review_state"])
    assert response["upload_retry_authorized"] is False
    assert response["deletion_authorized"] is False
    assert response["automatic_resume_authorized"] is False
    public=json.dumps(response,sort_keys=True)
    for sensitive in ("FAKEFILE-","file_blob","line_user_id",
                      "file_name",reviewer,OP,ROW,PR):
        assert sensitive not in public
    return response

def verify(db,auth,reviewer=ADMIN):
    response=model.verify_current_admin_read_only(db,reviewer,auth,PR,ROW,OP)
    assert response["read_only"] and response["integrity_verified"]
    assert response["upload_retry_authorized"] is False
    assert response["deletion_authorized"] is False
    assert "head" not in response and "reviewer" not in response
    return response

def counts(db):
    return {tab:db.execute("SELECT COUNT(*) FROM "+tab).fetchone()[0]
      for tab in ("p72_admin_review_event","p73_review_link","p73_review_head",
          "p70_external_upload_claim","p70_stage_event","p69_receipt_intent",
          "p65_schedule_archive")}

def test_two_admins_and_unknown_external(home):
    db,drive,auth,_=setup(home,"two_admins")
    prepare_claimed(db,drive,auth)
    # Independent external fake object removed after successful claim; ambiguous
    drive.execute("DELETE FROM fake_drive")
    p=preview(db,drive,auth)
    assert p["review_state"]=="HOLD_EXTERNAL_UNKNOWN"
    assert verify(db,auth)=={
       "review_count":0,"initialized":False,"read_only":True,
       "integrity_verified":True,"upload_retry_authorized":False,
       "deletion_authorized":False}
    assert add(db,drive,auth,p)["recorded_new_review"]
    assert verify(db,auth)["review_count"]==1
    other=p61.login(db,p61.BACKUP,"v")
    pb=preview(db,drive,other,p61.BACKUP)
    assert add(db,drive,other,pb,REV2,p61.BACKUP)["recorded_new_review"]
    assert verify(db,other,p61.BACKUP)["review_count"]==2
    assert model.verify_chain_tx(db,OP)["review_count"]==2
    assert counts(db)=={"p72_admin_review_event":2,"p73_review_link":2,
         "p73_review_head":1,"p70_external_upload_claim":1,
         "p70_stage_event":1,"p69_receipt_intent":0,
         "p65_schedule_archive":0}
    assert not add(db,drive,auth,p)["recorded_new_review"]
    assert verify(db,auth)["review_count"]==2
    fail(lambda:t72.t71.base.file_post(db,drive,auth),
         "chain review does not allow second external POST")
    fail(lambda:t72.t71.base.p69.execute(db,drive,ADMIN,auth,PR,2,DEL),
         "pending receipt prevents schedule delete")
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    fail(lambda:verify(db,auth),"old admin must lose inspection")
    assert verify(db,other,p61.BACKUP)["review_count"]==2
    db.close();drive.close()

def test_eight_parallel_same_and_distinct(home):
    db,drive,auth,_=setup(home,"parallel")
    prepare_claimed(db,drive,auth)
    p=preview(db,drive,auth)
    db.close();drive.close()
    dbpath=home/"parallel.sqlite"
    drvpath=home/"parallel-fake-drive.sqlite"
    def do(_n,review):
        app=p61.connect(dbpath)
        ext=sqlite3.connect(drvpath,isolation_level=None,timeout=12)
        try: return add(app,ext,auth,p,review)
        finally: ext.close();app.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        result=list(pool.map(lambda n:do(n,REV),range(8)))
    assert sum(x["recorded_new_review"] for x in result)==1
    assert sum(x["reconciled_read_only"] for x in result)==7
    db=p61.connect(dbpath);ext=sqlite3.connect(drvpath,isolation_level=None,timeout=12)
    assert verify(db,auth)["review_count"]==1
    db.close();ext.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        extra=list(pool.map(lambda n:do(n,"P73-REVIEW-UNIQUE-"+str(n).zfill(5)),range(8)))
    assert all(x["recorded_new_review"] for x in extra)
    db=p61.connect(dbpath);ext=sqlite3.connect(drvpath,isolation_level=None,timeout=12)
    assert verify(db,auth)["review_count"]==9
    assert counts(db)["p72_admin_review_event"]==9
    assert counts(db)["p73_review_link"]==9
    assert ext.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(1,)
    db.close();ext.close()

def test_stale_external_and_reviewer_scope(home):
    db,drive,auth,member=setup(home,"stale")
    prepare_claimed(db,drive,auth)
    p=preview(db,drive,auth)
    drive.execute("UPDATE fake_drive SET acl_snapshot='UNAPPROVED'")
    fail(lambda:add(db,drive,auth,p),"stale evidence must not create p72 or p73 row")
    assert counts(db)["p72_admin_review_event"]==0
    assert counts(db)["p73_review_head"]==0
    changed=preview(db,drive,auth)
    assert changed["review_state"]=="HOLD_EXTERNAL_MISMATCH"
    assert add(db,drive,auth,changed)["recorded_new_review"]
    fail(lambda:add(db,drive,auth,p,REV2),"stale earlier snapshot rejected")
    fail(lambda:model.verify_current_admin_read_only(
        db,t72.t71.MEMBER,member,PR,ROW,OP),"normal member cannot inspect")
    fail(lambda:model.record_chained_review(
        db,drive,ADMIN,auth,REV2,"WRONG-PRACTICE",ROW,OP,
        changed["evidence_sha256"],changed["review_state"]),"wrong target")
    fail(lambda:model.record_chained_review(
        db,drive,ADMIN,auth,REV2,PR,"WRONG-ROW",OP,
        changed["evidence_sha256"],changed["review_state"]),"wrong anchor")
    db.execute("UPDATE p51_authority_fence SET revision=revision+1 WHERE member_id=?",(ADMIN,))
    fail(lambda:add(db,drive,auth,changed,REV2),"revoked fence stops append")
    assert verify_counts_unsafe(db,OP)==(1,1,1)
    db.close();drive.close()

def verify_counts_unsafe(db,op):
    return tuple(db.execute("SELECT COUNT(*) FROM "+tab+" WHERE receipt_op_id=?",(op,)).fetchone()[0]
                 for tab in ("p72_admin_review_event","p73_review_link","p73_review_head"))

def test_missing_modified_reordered_unlinked(home):
    types=("payload","head","link","missing","unlinked","sequence")
    for kind in types:
        db,drive,auth,_=setup(home,"tamper_"+kind)
        prepare_claimed(db,drive,auth)
        p=preview(db,drive,auth)
        add(db,drive,auth,p)
        add(db,drive,auth,p,REV2)
        assert verify(db,auth)["review_count"]==2
        if kind=="payload":
            db.execute("DROP TRIGGER p72_admin_review_no_update")
            db.execute("""UPDATE p72_admin_review_event
                SET observation_json='{"review_state":"VERIFIED_ARCHIVED"}'
                WHERE review_op_id=?""",(REV,))
        elif kind=="head":
            db.execute("DROP TRIGGER p73_head_forward_cas")
            db.execute("UPDATE p73_review_head SET last_seq=1")
        elif kind=="link":
            db.execute("DROP TRIGGER p73_link_no_update")
            db.execute("UPDATE p73_review_link SET previous_mac=? WHERE seq=2",
                       ("a"*64,))
        elif kind=="missing":
            db.execute("DROP TRIGGER p73_link_no_delete")
            db.execute("DELETE FROM p73_review_link WHERE seq=1")
        elif kind=="sequence":
            db.execute("DROP TRIGGER p73_link_no_update")
            db.execute("UPDATE p73_review_link SET event_rowid=event_rowid+500 WHERE seq=1")
        elif kind=="unlinked":
            # A legacy direct p72 write cannot silently skip this chain.
            t72.mod.record_review(db,drive,ADMIN,auth,
                                  "P73-UNLINKED-P72-EVENT",PR,ROW,OP,
                                  p["evidence_sha256"],p["review_state"])
        fail(lambda:verify(db,auth),kind+" chain tampering must fail closed")
        fail(lambda:add(db,drive,auth,p,"P73-POST-CORRUPTION-REVIEW"),
             "no append allowed after chain integrity failure")
        assert db.execute("SELECT COUNT(*) FROM p70_external_upload_claim").fetchone()==(1,)
        db.close();drive.close()

def test_prior_unchained_p72_is_not_backdated(home):
    db,drive,auth,_=setup(home,"preexisting")
    prepare_claimed(db,drive,auth)
    p=preview(db,drive,auth)
    assert t72.mod.record_review(db,drive,ADMIN,auth,REV,PR,ROW,OP,
                                 p["evidence_sha256"],p["review_state"])["recorded_new_event"]
    fail(lambda:add(db,drive,auth,p,REV2),
         "historic unsigned event cannot be silently rewritten or adopted")
    assert db.execute("SELECT COUNT(*) FROM p72_admin_review_event").fetchone()==(1,)
    assert db.execute("SELECT COUNT(*) FROM p73_review_head").fetchone()==(0,)
    assert db.execute("SELECT COUNT(*) FROM p73_review_link").fetchone()==(0,)
    db.close();drive.close()

def test_rollback_on_any_append_fault(home):
    for kind in ("p72_audit","link","head"):
        db,drive,auth,_=setup(home,"rollback_"+kind)
        prepare_claimed(db,drive,auth)
        p=preview(db,drive,auth)
        if kind=="p72_audit":
            db.execute("""CREATE TRIGGER p73_fail_p72 BEFORE INSERT ON p72_admin_review_event
                BEGIN SELECT RAISE(ABORT,'synthetic event insert failed'); END""")
        elif kind=="link":
            db.execute("""CREATE TRIGGER p73_fail_link BEFORE INSERT ON p73_review_link
                BEGIN SELECT RAISE(ABORT,'synthetic link insert failed'); END""")
        elif kind=="head":
            db.execute("""CREATE TRIGGER p73_fail_head BEFORE UPDATE ON p73_review_head
                BEGIN SELECT RAISE(ABORT,'synthetic head CAS failed'); END""")
        before=counts(db)
        fail(lambda:add(db,drive,auth,p),kind+" must atomically rollback both p72 and p73")
        assert counts(db)==before
        assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(1,)
        assert verify(db,auth)["review_count"]==0
        db.close();drive.close()

def test_sql_guards_and_archived_history(home):
    db,drive,auth,_=setup(home,"archived")
    prepare_claimed(db,drive,auth)
    p=preview(db,drive,auth)
    add(db,drive,auth,p)
    p70.observe(db,drive,ADMIN,auth,OP)
    p70.attach(db,drive,ADMIN,auth,OP)
    t72.t71.base.p69.execute(db,drive,ADMIN,auth,PR,2,DEL)
    assert verify(db,auth)["review_count"]==1
    snap=preview(db,drive,auth)
    assert snap["review_state"]=="VERIFIED_ARCHIVED"
    add(db,drive,auth,snap,REV2)
    assert verify(db,auth)["review_count"]==2
    fail(lambda:db.execute("DELETE FROM p73_review_link"),"link deletion blocked")
    fail(lambda:db.execute("UPDATE p73_review_link SET seq=9"),"link update blocked")
    fail(lambda:db.execute("DELETE FROM p73_review_head"),"head delete blocked")
    fail(lambda:db.execute("UPDATE p73_review_head SET last_seq=9"),"head CAS guard")
    fail(lambda:db.execute("DELETE FROM p72_admin_review_event"),"old event protected")
    assert db.execute("SELECT COUNT(*) FROM p65_schedule_archive").fetchone()==(1,)
    assert drive.execute("SELECT COUNT(*) FROM fake_drive").fetchone()==(1,)
    db.close();drive.close()

def test_contract():
    t72.test_contract()
    schema=(ROOT/"d1-staging/phase73/fictional-review-hmac-chain.sql").read_text()
    code=(ROOT/"d1-staging/phase73/fictional_review_hmac_chain.py").read_text()
    assert "REFERENCES p72_admin_review_event(review_op_id)" in schema
    assert "p73_link_no_delete" in schema and "p73_head_forward_cas" in schema
    assert "ALTER TABLE p72_admin_review_event" not in schema
    assert "PUBLIC-TEST-KEY-NOT-DEPLOYABLE" in code and "hmac.new" in code
    assert "fake_external_upload_once(" not in code and "claim_external_once(" not in code
    assert "DriveApp" not in code and "import requests" not in code
    routes=json.loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())["routes"]
    assert len(routes)==47 and all(r["routing"]=="GAS_ONLY" for r in routes)

def main():
    test_contract()
    with tempfile.TemporaryDirectory(prefix="p73-ordered-admin-review-hmac-") as path:
        home=pathlib.Path(path)
        test_two_admins_and_unknown_external(home)
        test_eight_parallel_same_and_distinct(home)
        test_stale_external_and_reviewer_scope(home)
        test_missing_modified_reordered_unlinked(home)
        test_prior_unchained_p72_is_not_backdated(home)
        test_rollback_on_any_append_fault(home)
        test_sql_guards_and_archived_history(home)
    print("PHASE73_SYNTHETIC_HMAC_CHAIN_MISSING_REORDER_TAMPER_FAIL_CLOSED_PASS")
    print("PHASE73_8_PARALLEL_SAME_AND_DISTINCT_REVIEW_CAS_PASS")
    print("PHASE73_PREEXISTING_P72_NOT_BACKDATED_NO_REPOST_47_GAS_ONLY_PASS")
    print("PHASE73_NO_REAL_D1_DRIVE_WORKER_LINE_GAS_SHEETS_OR_PRODUCTION")
if __name__=="__main__":
    main()
