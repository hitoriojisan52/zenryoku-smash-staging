#!/usr/bin/env python3
"""Phase61: approved #319 A and #318 B. Ephemeral SQLite, NOT D1 or LINE."""
import concurrent.futures
import pathlib
import sqlite3
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
SOURCES = [
    "d1-staging/migrations/0002_business_skeleton.sql",  # historical UNAPPROVED schema fixture
    "d1-staging/phase51/single-d1-authority-candidate.sql",
    "d1-staging/phase54/session-identity-guard-candidate.sql",
    "d1-staging/phase55/registration-withdrawal-candidate.sql",
    "d1-staging/phase61/approved-member-fence-minimal-review-offline.sql",
]
ADMIN, BACKUP, MEMBER, DUTY, VICTIM = (
    "M-F61-ADMIN", "M-F61-BACKUP", "M-F61-MEMBER", "M-F61-DUTY", "M-F61-VICTIM"
)
SUBS = {ADMIN: "U" + "a" * 32, BACKUP: "U" + "b" * 32,
        MEMBER: "U" + "c" * 32, DUTY: "U" + "d" * 32, VICTIM: "U" + "e" * 32}
SCOPES = {ADMIN: "a" * 64, BACKUP: "b" * 64, MEMBER: "c" * 64,
          DUTY: "d" * 64, VICTIM: "e" * 64}
OP = "OP-FAKE-P61-REVIEW-0001"
NOW = 1000

def rejects(callback, reason):
    try:
        callback()
    except sqlite3.IntegrityError:
        return
    raise AssertionError("unsafe SQL unexpectedly allowed: " + reason)

def connect(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=12)
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA busy_timeout=12000")
    db.execute("PRAGMA journal_mode=WAL")
    return db

def fixture(path):
    db = connect(path)
    for f in SOURCES:
        db.executescript((ROOT / f).read_text(encoding="utf-8"))
    for mid, admin in ((ADMIN, 1), (BACKUP, 1), (MEMBER, 0),
                       (DUTY, 0), (VICTIM, 0)):
        add_person(db, mid, SUBS[mid], admin)
    return db

def add_person(db, mid, subject, admin=0, scope=None):
    db.execute("INSERT INTO members (member_id,display_name,line_user_id,active,is_admin,name_kana) VALUES(?,?,?,?,?,?)",
               (mid, "架空会員", subject, 1, admin, "カクウ"))
    scope = scope or SCOPES[mid]
    db.execute("""INSERT INTO p51_authority_fence
       (member_id,owner_scope_hmac,actor_binding_hmac,revision,status,p61_revocation_source)
       VALUES(?,?,?,?,?,?)""", (mid, scope, ("f" if mid == VICTIM else "1") * 64,
                                 1, "active", "none"))

def revision(db, member):
    return db.execute("SELECT revision FROM p51_authority_fence WHERE member_id=?",
                      (member,)).fetchone()[0]

def login(db, mid, marker):
    rev = revision(db, mid)
    session_hash, cookie = marker.lower() * 64, marker.upper() * 64
    db.execute("""INSERT INTO p51_bff_session
       (session_hash,cookie_hash,member_id,owner_scope_hmac,browser_hash,csrf_hash,
       authority_revision,expires_at) VALUES(?,?,?,?,?,?,?,?)""",
       (session_hash,cookie,mid,SCOPES[mid],"8"*64,"9"*64,rev,100000))
    return session_hash,cookie

def eligible(db, mid, token, level="member", now=NOW):
    session_hash,cookie = token
    extra = " AND m.is_admin=1" if level=="admin" else ""
    if level=="duty":
        extra = """ AND EXISTS(SELECT 1 FROM team_memberships tm
          JOIN duty_teams t ON t.team_id=tm.team_id
          WHERE tm.member_id=m.member_id AND tm.active=1 AND t.active=1)"""
    return bool(db.execute("""SELECT 1 FROM members m
      JOIN p51_authority_fence f ON f.member_id=m.member_id
      JOIN p51_bff_session s ON s.member_id=m.member_id
      WHERE m.member_id=? AND m.active=1 AND f.status='active'
        AND f.p61_revocation_source='none'
        AND s.session_hash=? AND s.cookie_hash=?
        AND s.owner_scope_hmac=f.owner_scope_hmac
        AND s.browser_hash=? AND s.csrf_hash=?
        AND s.authority_revision=f.revision
        AND s.revoked_at IS NULL AND s.expires_at>? """ + extra,
        (mid,session_hash,cookie,"8"*64,"9"*64,now)).fetchone())

def test_role_epoch_and_explicit_revocation(db):
    member_old = login(db,MEMBER,"a")
    assert eligible(db,MEMBER,member_old,"member")
    assert not eligible(db,MEMBER,member_old,"admin")
    assert not eligible(db,MEMBER,(member_old[0],"x"*64),"member")
    assert not eligible(db,MEMBER,member_old,"member",100000)
    rejects(lambda: db.execute("""INSERT INTO p51_authority_fence
        (member_id,owner_scope_hmac,actor_binding_hmac,revision,status,p61_revocation_source)
        VALUES('M-UNKNOWN',?,?,1,'active','none')""",
        ("0"*64,"1"*64)), "orphan current member fence")
    a_old = login(db,ADMIN,"b")
    assert eligible(db,ADMIN,a_old,"admin")
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    assert db.execute("""SELECT status,p61_revocation_source,revision FROM
       p51_authority_fence WHERE member_id=?""",(ADMIN,)).fetchone()==("active","none",2)
    assert not eligible(db,ADMIN,a_old,"member")
    assert not eligible(db,ADMIN,a_old,"admin")
    a_general = login(db,ADMIN,"c")
    assert eligible(db,ADMIN,a_general,"member")
    assert not eligible(db,ADMIN,a_general,"admin")
    rejects(lambda: db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",
                               (BACKUP,)), "last admin cannot be demoted")
    db.execute("UPDATE members SET is_admin=1 WHERE member_id=?",(ADMIN,))
    assert not eligible(db,ADMIN,a_general,"member")
    a_new = login(db,ADMIN,"d")
    assert eligible(db,ADMIN,a_new,"admin")
    assert db.execute("SELECT COUNT(*) FROM p51_authority_event WHERE member_id=?",
                      (ADMIN,)).fetchone()[0]==2

    db.execute("""UPDATE p51_authority_fence
        SET revision=revision+1,status='revoked',p61_revocation_source='explicit'
        WHERE member_id=?""",(MEMBER,))
    assert not eligible(db,MEMBER,member_old,"member")
    assert db.execute("SELECT revoked_at FROM p51_bff_session WHERE session_hash=?",
                      (member_old[0],)).fetchone()[0] is not None
    rejects(lambda: login(db,MEMBER,"e"), "new session cannot bypass explicit revoke")
    rejects(lambda: db.execute("""UPDATE p51_authority_fence
       SET revision=revision+1,status='active',p61_revocation_source='none'
       WHERE member_id=?""",(MEMBER,)), "explicit revoke cannot be reset")
    db.execute("UPDATE members SET is_admin=1 WHERE member_id=?",(MEMBER,))
    assert db.execute("""SELECT status,p61_revocation_source FROM p51_authority_fence
        WHERE member_id=?""",(MEMBER,)).fetchone()==("revoked","explicit")
    rejects(lambda: login(db,MEMBER,"f"),"promotion must not bypass explicit revoke")
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(MEMBER,))
    assert not eligible(db,MEMBER,member_old,"member")
    assert db.execute("SELECT event_kind FROM p61_authority_event WHERE member_id=?",
                      (MEMBER,)).fetchall()==[("explicit_revoked",)]

def test_duty_revocation_and_inactive(db):
    original=login(db,DUTY,"g")
    assert eligible(db,DUTY,original,"member")
    assert not eligible(db,DUTY,original,"duty")
    db.execute("INSERT INTO duty_teams(team_id,team_name,active) VALUES('T-F61','架空当番',1)")
    db.execute("INSERT INTO team_memberships(team_id,member_id,active) VALUES('T-F61',?,1)",
               (DUTY,))
    assert not eligible(db,DUTY,original,"member")
    rev=revision(db,DUTY)
    assert rev==2
    on=login(db,DUTY,"h")
    assert eligible(db,DUTY,on,"duty")
    # Audit failure must rollback the membership mutation and revision together.
    db.execute("""CREATE TRIGGER p61_fail_duty_audit
       BEFORE INSERT ON p61_authority_event
       WHEN NEW.event_kind='duty_team_changed'
       BEGIN SELECT RAISE(ABORT,'synthetic_p61_audit_error'); END;""")
    rejects(lambda: db.execute("UPDATE duty_teams SET active=0 WHERE team_id='T-F61'"),
            "duty audit failure must rollback")
    assert db.execute("SELECT active FROM duty_teams WHERE team_id='T-F61'").fetchone()==(1,)
    assert revision(db,DUTY)==rev
    assert eligible(db,DUTY,on,"duty")
    db.execute("DROP TRIGGER p61_fail_duty_audit")
    db.execute("UPDATE duty_teams SET active=0 WHERE team_id='T-F61'")
    assert not eligible(db,DUTY,on,"member")
    off=login(db,DUTY,"i")
    assert eligible(db,DUTY,off,"member")
    assert not eligible(db,DUTY,off,"duty")
    db.execute("UPDATE duty_teams SET active=1 WHERE team_id='T-F61'")
    assert not eligible(db,DUTY,off,"member")
    back=login(db,DUTY,"j")
    assert eligible(db,DUTY,back,"duty")
    db.execute("UPDATE team_memberships SET active=0 WHERE member_id=?",(DUTY,))
    assert not eligible(db,DUTY,back,"member")
    off_member=login(db,DUTY,"k")
    assert not eligible(db,DUTY,off_member,"duty")
    db.execute("DELETE FROM team_memberships WHERE member_id=?",(DUTY,))
    assert not eligible(db,DUTY,off_member,"member")
    db.execute("UPDATE members SET active=0 WHERE member_id=?",(DUTY,))
    assert db.execute("""SELECT status,p61_revocation_source
         FROM p51_authority_fence WHERE member_id=?""",(DUTY,)).fetchone()==("revoked","inactive")
    rejects(lambda: login(db,DUTY,"l"),"inactive member cannot issue session")
    db.execute("UPDATE members SET active=1 WHERE member_id=?",(DUTY,))
    assert db.execute("""SELECT status,p61_revocation_source
         FROM p51_authority_fence WHERE member_id=?""",(DUTY,)).fetchone()==("active","none")
    fresh=login(db,DUTY,"m")
    assert eligible(db,DUTY,fresh,"member")
    assert not eligible(db,DUTY,fresh,"duty")

def start_case(db,op=OP):
    db.execute("""INSERT INTO withdrawal_history
       (member_id,display_name,withdrawn_at_raw,withdrawn_by_member_id,state,operation_id)
       VALUES(?,?,?,?,?,?)""",
       (VICTIM,"架空会員","2026-01-01T00:00:00Z",ADMIN,"processing",op))

def review(db, actor=ADMIN, rev=None, op=OP):
    db.execute("""INSERT INTO p61_withdrawal_manual_review
       (operation_id,reviewed_by_member_id,authority_revision,finding,checked_at)
       VALUES(?,?,?,'unresolved_manual_review_only',?)""",
       (op,actor,revision(db,actor) if rev is None else rev,NOW))

def test_minimal_privacy_manual_review(db):
    start_case(db)
    assert db.execute("SELECT state FROM withdrawal_history WHERE operation_id=?",
                      (OP,)).fetchone()==("processing",)
    rejects(lambda: review(db,BACKUP), "different admin cannot take over uncertain withdrawal")
    rejects(lambda: review(db,ADMIN,1), "stale actor epoch must fail")
    # Triggered audit failure must leave no receipt and no automatic completion.
    db.execute("""CREATE TRIGGER p61_fixture_fail_review_audit
      BEFORE INSERT ON p61_review_event
      BEGIN SELECT RAISE(ABORT,'synthetic_review_audit_failed'); END;""")
    rejects(lambda: review(db), "audit insert failure must rollback review")
    assert db.execute("SELECT count(*) FROM p61_withdrawal_manual_review").fetchone()[0]==0
    assert db.execute("SELECT count(*) FROM p61_review_event").fetchone()[0]==0
    assert db.execute("SELECT state FROM withdrawal_history WHERE operation_id=?",
                      (OP,)).fetchone()==("processing",)
    db.execute("DROP TRIGGER p61_fixture_fail_review_audit")
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    rejects(lambda: review(db), "demoted original actor cannot review")
    db.execute("UPDATE members SET is_admin=1 WHERE member_id=?",(ADMIN,))
    review(db)
    assert db.execute("SELECT finding FROM p61_withdrawal_manual_review").fetchone()==(
           "unresolved_manual_review_only",)
    assert db.execute("SELECT event_kind FROM p61_review_event").fetchone()==(
           "manual_review_unresolved",)
    assert db.execute("SELECT state FROM withdrawal_history WHERE operation_id=?",
                      (OP,)).fetchone()==("processing",)
    assert db.execute("SELECT active FROM members WHERE member_id=?",
                      (VICTIM,)).fetchone()==(1,)
    rejects(lambda: review(db),"manual review is single-use and not a POST replay")
    rejects(lambda: db.execute("DELETE FROM p61_withdrawal_manual_review"),
            "manual evidence immutable")
    rejects(lambda: db.execute("""UPDATE p61_withdrawal_manual_review
        SET finding='completed'"""),"cannot manually mark completed")

    # No new stored operation-scoped subject HMAC or recovery binding.
    tabs=[name for (name,) in db.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'p61_%'")]
    cols=[row[1] for tab in tabs for row in db.execute("PRAGMA table_info("+tab+")")]
    assert not {"subject_binding_hmac","hmac_key_version","line_user_id",
                "recovered_subject","subject_fingerprint"}.intersection(cols)
    assert not db.execute("SELECT 1 FROM sqlite_master WHERE name='p56_withdrawal_probe'").fetchone()
    assert "p56_withdrawal_probe" not in (ROOT / SOURCES[-1]).read_text().split("CREATE TABLE")[0]

def test_parallel_single_review(path):
    db=fixture(path)
    start_case(db)
    db.close()
    def attempt(_):
        d=connect(path)
        try:
            d.execute("BEGIN IMMEDIATE")
            try:
                review(d)
                d.execute("COMMIT")
                return "created"
            except sqlite3.IntegrityError:
                d.execute("ROLLBACK")
                return "rejected_no_replay"
        finally:d.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results=list(pool.map(attempt,range(8)))
    assert results.count("created")==1,results
    assert results.count("rejected_no_replay")==7,results
    d=connect(path)
    assert d.execute("SELECT count(*) FROM p61_withdrawal_manual_review").fetchone()==(1,)
    assert d.execute("SELECT count(*) FROM p61_review_event").fetchone()==(1,)
    assert d.execute("SELECT state FROM withdrawal_history WHERE operation_id=?",
                     (OP,)).fetchone()==("processing",)
    d.close()

def test_completed_withdraw_and_new_id(path):
    db=fixture(path)
    old=login(db,VICTIM,"n")
    db.execute("BEGIN IMMEDIATE")
    try:
        start_case(db)
        db.execute("UPDATE members SET active=0 WHERE member_id=?",(VICTIM,))
        db.execute("UPDATE withdrawal_history SET state='completed' WHERE member_id=?",
                   (VICTIM,))
        db.execute("DELETE FROM members WHERE member_id=?",(VICTIM,))
        db.execute("""INSERT INTO operation_audit
            (operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json)
            VALUES(?,?,?,?,?,?)""",
           (OP,"member.manage.withdraw",ADMIN,"2026-01-01T00:00:00Z",VICTIM,'{"ok":true}'))
        db.execute("COMMIT")
    except Exception:
        db.execute("ROLLBACK")
        raise
    assert not eligible(db,VICTIM,old,"member")
    assert db.execute("""SELECT status,p61_revocation_source FROM p51_authority_fence
        WHERE member_id=?""",(VICTIM,)).fetchone()==("revoked","withdrawn")
    rejects(lambda: add_person(db,VICTIM,SUBS[VICTIM],0,SCOPES[VICTIM]),
            "historical ID cannot be reused")
    new_id="M-F61-NEW"
    add_person(db,new_id,SUBS[VICTIM],0,"a"*64)
    new_session_hash="q"*64
    db.execute("""INSERT INTO p51_bff_session(session_hash,cookie_hash,member_id,owner_scope_hmac,
        browser_hash,csrf_hash,authority_revision,expires_at) VALUES(?,?,?,?,?,?,?,?)""",
       (new_session_hash,"Q"*64,new_id,"a"*64,"8"*64,"9"*64,1,100000))
    assert eligible(db,new_id,(new_session_hash,"Q"*64),"member")
    assert not eligible(db,VICTIM,old,"member")
    assert db.execute("SELECT count(*) FROM withdrawal_history WHERE member_id=?",
                      (VICTIM,)).fetchone()==(1,)
    db.close()

def read_source_contract():
    worker=(ROOT/"cloudflare-worker/worker.js").read_text()
    gas=(ROOT/"gas-staging/AccessAndGuestV160.gs").read_text()
    schema=(ROOT/SOURCES[-1]).read_text()
    approved=(ROOT/"docs/D1_PHASE60_APPROVAL_GATE_AND_ROADMAP.md").read_text()
    assert "fetchGasOnce(env.GAS_WEB_APP_URL" in worker
    routes=__import__("json").loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())
    assert len(routes["routes"])==47
    assert all(x["routing"]=="GAS_ONLY" and not x["cutoverApproved"] for x in routes["routes"])
    assert "'member.manage.withdraw'" in gas and "'member.manage.role'" in gas
    assert "Issue #319" in approved and "Issue #318" in approved
    assert "p61_member_role_atomic" in schema and "p61_review_actor_epoch_gate" in schema
    assert "p56_withdrawal_probe" not in schema[0:schema.find("CREATE TABLE p61_authority_event")]
    assert all("phase56" not in f for f in SOURCES)

def main():
    read_source_contract()
    with tempfile.TemporaryDirectory(prefix="p61-approved-offline-fake-") as temp:
        folder=pathlib.Path(temp)
        db=fixture(folder/"role.sqlite")
        test_role_epoch_and_explicit_revocation(db)
        test_duty_revocation_and_inactive(db)
        test_minimal_privacy_manual_review(db)
        db.close()
        test_parallel_single_review(folder/"parallel.sqlite")
        test_completed_withdraw_and_new_id(folder/"withdraw.sqlite")
    print("PHASE61_USER_APPROVED_MEMBER_FENCE_A_ADMIN_SEPARATE_EPOCH_PASS")
    print("PHASE61_DUTY_MEMBERSHIP_TEAM_EPOCH_ATOMIC_ROLLBACK_PASS")
    print("PHASE61_USER_APPROVED_WITHDRAWAL_B_NO_EXTRA_HMAC_MANUAL_REVIEW_PASS")
    print("PHASE61_PARALLEL_SINGLE_REVIEW_AUDIT_ROLLBACK_NEW_MEMBER_ID_PASS")
    print("PHASE61_OFFLINE_ONLY_NOT_REAL_OIDC_D1_MIGRATION_GAS_OR_PRODUCTION")

if __name__=="__main__":
    main()
