#!/usr/bin/env python3
"""Phase55: fresh-file synthetic application/withdrawal contract. NO real data or API."""
import pathlib
import sqlite3
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
FILES = [
    "d1-staging/migrations/0002_business_skeleton.sql",  # historical/unapproved
    "d1-staging/phase51/single-d1-authority-candidate.sql",
    "d1-staging/phase54/session-identity-guard-candidate.sql",
    "d1-staging/phase55/registration-withdrawal-candidate.sql",
]
GAS = (ROOT / "gas-staging/AccessAndGuestV160.gs").read_text()
WORKER = (ROOT / "cloudflare-worker/worker.js").read_text()
APPROVED = (ROOT / "docs/stage-v1653-withdraw-rejoin.md").read_text()
ADMIN, MEMBER, NEW = "M-FAKE-55-ADMIN", "M-FAKE-55-OLD", "M-FAKE-55-NEW"
SUB_ADMIN, SUB_MEMBER = "U" + "a" * 32, "U" + "b" * 32
REQUEST, NEW_REQUEST = "REQ-FAKE-55-01", "REQ-FAKE-55-02"
OP = "OP-FAKE-PHASE55-00001"
OLD_SESSION = "1" * 64
SCOPE, BIND = "a" * 64, "b" * 64
NOW = "2026-01-01T00:00:00Z"


def read_source_contract():
    # Cross-check against REAL repository sources without opening any Sheets.
    assert "registration_requests (" in (ROOT / FILES[0]).read_text()
    assert "withdrawal_history (" in (ROOT / FILES[0]).read_text()
    for text in ("'member.apply'", "'member.status'", "'member.manage.decide'",
                 "'member.manage.withdraw'", "withdrawal_processing",
                 "'pending'", "'approved'", "'rejected'"):
        assert text in GAS, "current GAS contract absent: " + text
    for endpoint in ("/api/member/apply", "/api/member/status",
                     "/api/member/manage/decide", "/api/member/manage/withdraw"):
        assert endpoint in WORKER
    assert "M-<UUID>" in APPROVED  # confirmed new memberId on rejoin
    assert "processing" in APPROVED and "completed" in APPROVED


def rejected(call, label):
    try:
        call()
    except sqlite3.IntegrityError:
        return
    raise AssertionError("unsafe SQL accepted: " + label)


def init_db(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=10)
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA busy_timeout=5000")
    for path in FILES:
        db.executescript((ROOT / path).read_text())
    return db


def add_member(db, mid, sub, admin=0):
    db.execute("""INSERT INTO members
         (member_id,display_name,line_user_id,active,is_admin,name_kana)
         VALUES (?,?,?,?,?,?)""",
         (mid, "架空会員", sub, 1, admin, "カクウカイイン"))


def add_fence(db, mid, scope, bind):
    db.execute("INSERT INTO p51_authority_fence VALUES(?,?,?,?,?)",
               (mid, scope, bind, 1, "active"))


def apply(db, request=REQUEST):
    db.execute("""INSERT INTO registration_requests
        (request_id,line_user_id,display_name,status,requested_at_raw,name_kana)
        VALUES(?,?,?,?,?,?)""",
        (request, SUB_MEMBER, "架空会員", "pending", NOW, "カクウカイイン"))


def approve(db, request=REQUEST, member=MEMBER, approved=True):
    db.execute("""UPDATE registration_requests
        SET status=?, decided_by_member_id=?, decided_at_raw=?, member_id=?
        WHERE request_id=?""",
        ("approved" if approved else "rejected", ADMIN, NOW,
         member if approved else None, request))


def setup(path):
    db = init_db(path)
    add_member(db, ADMIN, SUB_ADMIN, 1)
    add_fence(db, ADMIN, "c" * 64, "d" * 64)
    apply(db)
    rejected(lambda: apply(db, "REQ-FAKE-55-DUP"), "concurrent pending duplicate")
    rejected(lambda: db.execute(
        "UPDATE registration_requests SET status='approved',"
        "decided_by_member_id=?,decided_at_raw=?,member_id=? WHERE request_id=?",
        (ADMIN, NOW, MEMBER, REQUEST)), "approve before member exists")
    rejected(lambda: db.execute("""INSERT INTO registration_requests
        (request_id,line_user_id,display_name,status,requested_at_raw,name_kana)
        VALUES(?,?,?,?,?,?)""",
        ("REQ-ELEVATE", SUB_MEMBER, "架空会員", "approved", NOW, "カクウカイイン")),
        "client self-approved insert")
    add_member(db, MEMBER, SUB_MEMBER)
    add_fence(db, MEMBER, SCOPE, BIND)
    approve(db)
    assert db.execute("SELECT status,member_id FROM registration_requests WHERE request_id=?",
                      (REQUEST,)).fetchone() == ("approved", MEMBER)
    rejected(lambda: apply(db, "REQ-FAKE-55-REG-ACTIVE"), "active duplicate apply")
    rejected(lambda: db.execute(
        "UPDATE registration_requests SET status='pending' WHERE request_id=?",
        (REQUEST,)), "approved to pending replay")
    rejected(lambda: db.execute(
        "UPDATE registration_requests SET member_id=? WHERE request_id=?",
        (ADMIN, REQUEST)), "approved request memberId hijack")
    db.execute("""INSERT INTO duty_teams(team_id,team_name,active)
        VALUES ('T-FAKE-55','架空当番',1)""")
    db.execute("""INSERT INTO team_memberships(team_id,member_id,active)
        VALUES ('T-FAKE-55',?,1)""", (MEMBER,))
    db.execute("""INSERT INTO practices
        (practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version)
        VALUES ('P-FAKE-55','2026-01-02','架空会場','10:00','12:00',2,1,'',0)""")
    db.execute("""INSERT INTO guest_links
        (token_hash,practice_id,expires_at_raw,issued_by_member_id,created_at_raw)
        VALUES (?,'P-FAKE-55','2030-01-01T00:00:00Z',?,?)""",
        ("e" * 64, MEMBER, NOW))
    db.execute("""INSERT INTO p51_bff_session
       (session_hash,cookie_hash,member_id,owner_scope_hmac,browser_hash,csrf_hash,
        authority_revision,expires_at) VALUES(?,?,?,?,?,?,?,?)""",
        (OLD_SESSION, "2" * 64, MEMBER, SCOPE, "3" * 64, "4" * 64, 1, 9999999999))
    return db


def start_history(db, operation=OP):
    db.execute("""INSERT INTO withdrawal_history
        (member_id,display_name,withdrawn_at_raw,withdrawn_by_member_id,state,operation_id)
        VALUES(?,?,?,?,?,?)""", (MEMBER, "架空会員", NOW, ADMIN, "processing", operation))


def withdraw_in_one_atomic_operation(db, operation=OP):
    db.execute("BEGIN IMMEDIATE")
    try:
        start_history(db, operation)
        db.execute("UPDATE members SET active=0 WHERE member_id=?", (MEMBER,))
        db.execute("UPDATE guest_links SET revoked_at_raw=? WHERE issued_by_member_id=?",
                   (NOW, MEMBER))
        db.execute("DELETE FROM team_memberships WHERE member_id=?", (MEMBER,))
        db.execute("DELETE FROM registration_requests WHERE line_user_id=?", (SUB_MEMBER,))
        db.execute("UPDATE withdrawal_history SET state='completed' WHERE member_id=?",
                   (MEMBER,))
        db.execute("DELETE FROM members WHERE member_id=?", (MEMBER,))
        db.execute("""INSERT INTO operation_audit
          (operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json)
          VALUES(?,?,?,?,?,?)""",
          (operation, "member.manage.withdraw", ADMIN, NOW, MEMBER, '{"ok":true}'))
        db.execute("COMMIT")
    except Exception:
        db.execute("ROLLBACK")
        raise


def safety_and_unknown_result(path):
    db = setup(path)
    rejected(lambda: db.execute("DELETE FROM members WHERE member_id=?", (MEMBER,)),
             "member delete without completed case")
    rejected(lambda: db.execute("""INSERT INTO withdrawal_history
        (member_id,display_name,withdrawn_at_raw,withdrawn_by_member_id,state,operation_id)
        VALUES(?,?,?,?,?,?)""",
        (ADMIN, "架空会員", NOW, ADMIN, "processing", "OP-BAD-ADMIN")),
        "admin self-withdraw")
    start_history(db, "OP-FAKE-NOT-READY")
    rejected(lambda: db.execute("UPDATE withdrawal_history SET state='completed' WHERE member_id=?",
                                (MEMBER,)), "complete before role/links/teams/requests cleanup")
    db.execute("DELETE FROM withdrawal_history WHERE member_id='never_existing'")
    # A pending case represents an uncertain destructive attempt; do not replay
    # automatically. Resolve it as a synthetic aborted transaction for the test
    # by restoring a NEW clean DB rather than rewriting or deleting history.
    db.close()
    db = setup(path.parent / "recovery.sqlite")

    db.executescript("""CREATE TRIGGER p55_fixture_fail_operation_audit
       BEFORE INSERT ON operation_audit
       BEGIN SELECT RAISE(ABORT,'synthetic_audit_store_failed'); END;""")
    rejected(lambda: withdraw_in_one_atomic_operation(db), "failed audit must rollback all")
    assert db.execute("SELECT active FROM members WHERE member_id=?", (MEMBER,)).fetchone() == (1,)
    assert db.execute("SELECT status FROM registration_requests WHERE request_id=?",
                      (REQUEST,)).fetchone() == ("approved",)
    assert db.execute("SELECT revoked_at_raw FROM guest_links WHERE issued_by_member_id=?",
                      (MEMBER,)).fetchone() == (None,)
    assert db.execute("SELECT count(*) FROM withdrawal_history").fetchone()[0] == 0
    assert db.execute("SELECT revoked_at FROM p51_bff_session WHERE session_hash=?",
                      (OLD_SESSION,)).fetchone() == (None,)
    assert db.execute("SELECT count(*) FROM operation_audit").fetchone()[0] == 0
    db.execute("DROP TRIGGER p55_fixture_fail_operation_audit")
    withdraw_in_one_atomic_operation(db)
    assert db.execute("SELECT count(*) FROM members WHERE member_id=?", (MEMBER,)).fetchone()[0] == 0
    assert db.execute("SELECT state FROM withdrawal_history WHERE member_id=?",
                      (MEMBER,)).fetchone() == ("completed",)
    assert db.execute("SELECT count(*) FROM operation_audit WHERE operation_id=?", (OP,)).fetchone() == (1,)
    assert db.execute("SELECT count(*) FROM registration_requests WHERE line_user_id=?", (SUB_MEMBER,)).fetchone()[0] == 0
    assert db.execute("SELECT count(*) FROM team_memberships WHERE member_id=?", (MEMBER,)).fetchone()[0] == 0
    assert db.execute("SELECT count(*) FROM guest_links WHERE issued_by_member_id=? AND revoked_at_raw IS NULL",
                      (MEMBER,)).fetchone()[0] == 0
    assert db.execute("SELECT revision,status FROM p51_authority_fence WHERE member_id=?",
                      (MEMBER,)).fetchone() == (3, "revoked")
    assert db.execute("SELECT revoked_at FROM p51_bff_session WHERE session_hash=?",
                      (OLD_SESSION,)).fetchone()[0] is not None
    rejected(lambda: db.execute("DELETE FROM withdrawal_history WHERE member_id=?", (MEMBER,)),
             "immutable completed withdrawal history")
    rejected(lambda: db.execute("UPDATE withdrawal_history SET state='processing' WHERE member_id=?",
                                (MEMBER,)), "completed to processing")
    rejected(lambda: withdraw_in_one_atomic_operation(db), "no duplicate withdraw or accidental retry")
    rejected(lambda: add_member(db, MEMBER, SUB_MEMBER), "withdrawn memberId reuse")

    apply(db, NEW_REQUEST)
    add_member(db, NEW, SUB_MEMBER, 0)
    add_fence(db, NEW, "f" * 64, "9" * 64)
    approve(db, NEW_REQUEST, NEW)
    assert db.execute("SELECT member_id,is_admin FROM members WHERE line_user_id=?",
                      (SUB_MEMBER,)).fetchone() == (NEW, 0)
    assert db.execute("SELECT count(*) FROM p51_bff_session WHERE member_id=?", (NEW,)).fetchone()[0] == 0
    assert db.execute("SELECT count(*) FROM withdrawal_history WHERE member_id=?", (MEMBER,)).fetchone()[0] == 1
    assert db.execute("SELECT count(*) FROM operation_audit WHERE target_id=?", (MEMBER,)).fetchone()[0] == 1
    db.close()


if __name__ == "__main__":
    read_source_contract()
    with tempfile.TemporaryDirectory(prefix="p55-synthetic-no-network-") as temp:
        safety_and_unknown_result(pathlib.Path(temp) / "case.sqlite")
    print("PHASE55_ACTUAL_GAS_AND_D1_SCHEMA_CONTRACT_READONLY_MATCH_PASS")
    print("PHASE55_PENDING_APPROVAL_ROLE_WITHDRAW_OLD_HISTORY_NEW_ID_PASS")
    print("PHASE55_WITHDRAW_ATOMIC_AUDIT_ROLLBACK_SESSION_REVOCATION_PASS")
    print("PHASE55_SYNTHETIC_SQLITE_ONLY_GAS_ONLY_NO_REAL_DATA_OR_D1_DEPLOY")
