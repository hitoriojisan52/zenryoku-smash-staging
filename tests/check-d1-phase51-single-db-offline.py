#!/usr/bin/env python3
"""Phase51 UNAPPLIED / OFFLINE ONLY: single fictitious new-app SQLite FILE.
No external network, existing Cloudflare D1, Google, real LINE, or real money.
"""
import concurrent.futures
import json
import pathlib
import sqlite3
import tempfile
import threading

ROOT = pathlib.Path(__file__).resolve().parents[1]
APP = ROOT / "d1-staging/migrations/0002_business_skeleton.sql"
SCHEMA = ROOT / "d1-staging/phase51/single-d1-authority-candidate.sql"
QUERIES = json.loads(
    (ROOT / "d1-staging/phase51/single-d1-review-queries.json").read_text()
)
SCOPE = "a" * 64
OTHER_SCOPE = "b" * 64
BINDING = "c" * 64
OTHER_BINDING = "9" * 64
SESSION = "d" * 64
COOKIE = "1" * 64
BROWSER = "e" * 64
CSRF = "f" * 64
CASE = "CASE_FAKE_OPENING_PHASE51"
OP = "setup.opening"
M1 = "FAKE_MEMBER_1"
M2 = "FAKE_MEMBER_2"


def connect(path):
    db = sqlite3.connect(path, timeout=10, isolation_level=None)
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA busy_timeout=10000")
    db.execute("PRAGMA journal_mode=WAL")
    return db


def inputs(ref="INSPECT_FAKE_PHASE51_000001", **changes):
    params = dict(inspection_ref=ref, case_ref=CASE, scope=SCOPE,
                  operation=OP, binding=BINDING, revision=1,
                  session_hash=SESSION, cookie_hash=COOKIE,
                  browser_hash=BROWSER, csrf_hash=CSRF,
                  finding="unresolved", now=1000)
    params.update(changes)
    return params


def insert(db, ref="INSPECT_FAKE_PHASE51_000001", **changes):
    return db.execute(QUERIES["insertInspection"], inputs(ref, **changes)).rowcount


def ack(db, ref="INSPECT_FAKE_PHASE51_000001", **changes):
    return db.execute(QUERIES["acknowledgeInspection"], inputs(ref, **changes)).rowcount


def receipt(db, ref):
    return db.execute(
        "SELECT acknowledged_at FROM p51_inspection WHERE inspection_ref=?", (ref,)
    ).fetchone()


def event_count(db, ref):
    return db.execute(
        "SELECT count(*) FROM p51_inspection_event WHERE inspection_ref=?", (ref,)
    ).fetchone()[0]


def authority(db, member=M1):
    return db.execute(
        "SELECT revision,status FROM p51_authority_fence WHERE member_id=?",
        (member,)
    ).fetchone()


def fixture(db):
    # Original 20-table DDL is ONLY an offline candidate, not a final new-D1
    # schema approval or a source for any existing Sheets/form values.
    db.executescript(APP.read_text())
    db.executescript(SCHEMA.read_text())
    db.execute(
        """INSERT INTO members(member_id,display_name,line_user_id,active,is_admin)
           VALUES(?,?,?,?,?)""", (M1, "架空会員甲", "U" + "a" * 32, 1, 1)
    )
    db.execute(
        """INSERT INTO members(member_id,display_name,line_user_id,active,is_admin)
           VALUES(?,?,?,?,?)""", (M2, "架空会員乙", "U" + "b" * 32, 1, 1)
    )
    for member, scope, binding in (
        (M1, SCOPE, BINDING), (M2, OTHER_SCOPE, OTHER_BINDING)
    ):
        db.execute("INSERT INTO p51_authority_fence VALUES(?,?,?,?,?)",
                   (member, scope, binding, 1, "active"))
    db.execute(
        """INSERT INTO p51_bff_session
           (session_hash,cookie_hash,member_id,owner_scope_hmac,browser_hash,csrf_hash,
            authority_revision,expires_at)
           VALUES(?,?,?,?,?,?,?,?)""",
        (SESSION, COOKIE, M1, SCOPE, BROWSER, CSRF, 1, 2000)
    )
    db.execute("INSERT INTO p51_manual_case VALUES(?,?,?,?,?,?,?)",
               (CASE, SCOPE, OP, BINDING, 1, "manual_review", 900))


def rejects(call, label):
    try:
        call()
    except sqlite3.IntegrityError:
        return
    raise AssertionError("must rollback and reject " + label)


def safe_checks(path):
    db = connect(path)
    fixture(db)
    base = "INSPECT_FAKE_PHASE51_000001"
    for kw in (
        {"scope": OTHER_SCOPE}, {"binding": OTHER_BINDING},
        {"revision": 2}, {"operation": "setup.admin"},
        {"session_hash": "8" * 64}, {"cookie_hash": "5" * 64},
        {"csrf_hash": "7" * 64},
        {"browser_hash": "6" * 64}, {"now": 2000},
        {"case_ref": "CASE_OTHER_FAKE_PHASE51"}
    ):
        assert insert(db, **kw) == 0, kw
    db.execute("UPDATE p51_manual_case SET state='pending',recovery_until=1200")
    assert insert(db) == 0
    db.execute("UPDATE p51_manual_case SET state='committed'")
    assert insert(db) == 0
    db.execute("UPDATE p51_manual_case SET state='manual_review'")
    assert insert(db) == 1
    rejects(lambda: insert(db), "duplicate inspection ID")
    for kw in (
        {"scope": OTHER_SCOPE}, {"binding": OTHER_BINDING},
        {"revision": 2}, {"operation": "setup.admin"},
        {"session_hash": "8" * 64}, {"cookie_hash": "5" * 64},
        {"csrf_hash": "7" * 64},
        {"browser_hash": "6" * 64}, {"now": 1301},
        {"case_ref": "CASE_OTHER_FAKE_PHASE51"}
    ):
        assert ack(db, **kw) == 0, kw
    assert receipt(db, base) == (None,)
    assert ack(db) == 1
    assert ack(db) == 0
    assert receipt(db, base) == (1000,) and event_count(db, base) == 1
    rejects(lambda: db.execute(
        "DELETE FROM p51_inspection_event WHERE inspection_ref=?", (base,)
    ), "immutable acknowledgement event delete")
    rejects(lambda: db.execute(
        "UPDATE p51_inspection_event SET created_at=123 WHERE inspection_ref=?",
        (base,)
    ), "immutable acknowledgement event rewrite")
    rejects(lambda: db.execute(
        "UPDATE p51_inspection SET finding='unresolved' WHERE inspection_ref=?",
        (base,)
    ), "immutable receipt evidence rewrite")
    rejects(lambda: db.execute(
        "DELETE FROM p51_inspection WHERE inspection_ref=?", (base,)
    ), "immutable inspection record delete")
    # There must be no business mutation, operationId issuance, or value copy.
    assert db.execute("SELECT count(*) FROM ledger_rows").fetchone()[0] == 0
    assert db.execute("SELECT count(*) FROM operation_audit").fetchone()[0] == 0

    r2 = "INSPECT_FAKE_PHASE51_000002"
    assert insert(db, r2, finding="audit_confirmed") == 1
    db.execute("""
      CREATE TRIGGER p51_fixture_fail_ack_audit
      BEFORE INSERT ON p51_inspection_event
      BEGIN SELECT RAISE(ABORT,'synthetic_event_failure'); END
    """)
    rejects(lambda: ack(db, r2), "audit event failure")
    assert receipt(db, r2) == (None,) and event_count(db, r2) == 0
    db.execute("DROP TRIGGER p51_fixture_fail_ack_audit")
    assert ack(db, r2) == 1 and event_count(db, r2) == 1

    # SQL metadata ACK is a one-time action. A lost HTTP reply MUST NOT
    # cause a retry of Phase39 original business POST or a second event.
    r3 = "INSPECT_FAKE_PHASE51_000003"
    assert insert(db, r3) == 1
    assert ack(db, r3) == 1
    assert ack(db, r3) == 0 and event_count(db, r3) == 1
    db.close()


def revoke_and_role_checks(path):
    db = connect(path)
    fixture(db)
    ref = "INSPECT_FAKE_PHASE51_000004"
    assert insert(db, ref) == 1
    rejects(lambda: db.execute(
        """INSERT OR REPLACE INTO members
        (member_id,display_name,line_user_id,active,is_admin)
        VALUES(?,?,?,?,?)""", (M1, "架空上書き", "U" + "a" * 32, 0, 0)
    ), "OR REPLACE bypass of last-admin/epoch triggers")
    rejects(lambda: db.execute(
        "INSERT OR REPLACE INTO p51_authority_fence VALUES(?,?,?,?,?)",
        (M1, SCOPE, OTHER_BINDING, 1, "active")
    ), "OR REPLACE fence tombstone reset")
    rejects(lambda: db.execute(
        """INSERT OR REPLACE INTO p51_bff_session
        (session_hash,cookie_hash,member_id,owner_scope_hmac,browser_hash,csrf_hash,
         authority_revision,expires_at) VALUES(?,?,?,?,?,?,?,?)""",
        (SESSION, COOKIE, M2, OTHER_SCOPE, BROWSER, CSRF, 1, 2000)
    ), "OR REPLACE session rebind")
    db.execute("UPDATE members SET display_name=? WHERE member_id=?",
               ("架空修正", M1))
    assert authority(db) == (1, "active")  # non-privilege UI edit
    rejects(
        lambda: db.execute("UPDATE members SET line_user_id=? WHERE member_id=?",
                           ("U" + "9" * 32, M1)), "LINE identity relink"
    )
    rejects(
        lambda: db.execute("UPDATE members SET member_id=? WHERE member_id=?",
                           ("DIFFERENT_FAKE_MEMBER", M1)), "member identity relink"
    )
    rejects(lambda: db.execute(
        "DELETE FROM p51_authority_fence WHERE member_id=?", (M1,)
    ), "fence tombstone deletion")
    rejects(
        lambda: db.execute(
            "UPDATE p51_authority_fence SET revision=0 WHERE member_id=?", (M1,)
        ), "fence revision rollback"
    )
    db.execute("""
       CREATE TRIGGER p51_fixture_fail_role_audit
       BEFORE INSERT ON p51_authority_event
       BEGIN SELECT RAISE(ABORT,'synthetic_role_audit_failure'); END
    """)
    rejects(lambda: db.execute(
        "UPDATE members SET is_admin=0 WHERE member_id=?", (M1,)
    ), "role audit failure")
    assert db.execute(
        "SELECT is_admin FROM members WHERE member_id=?", (M1,)
    ).fetchone()[0] == 1
    assert authority(db) == (1, "active")
    assert db.execute(
        "SELECT revoked_at FROM p51_bff_session WHERE session_hash=?", (SESSION,)
    ).fetchone() == (None,)
    db.execute("DROP TRIGGER p51_fixture_fail_role_audit")
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?", (M1,))
    assert authority(db) == (2, "revoked")
    assert db.execute(
        "SELECT revoked_at FROM p51_bff_session WHERE session_hash=?", (SESSION,)
    ).fetchone()[0] is not None
    assert ack(db, ref) == 0
    assert insert(db, "INSPECT_FAKE_PHASE51_000005") == 0
    assert db.execute(
        "SELECT count(*) FROM p51_authority_event WHERE member_id=?", (M1,)
    ).fetchone()[0] == 1
    rejects(lambda: db.execute(
        "DELETE FROM p51_authority_event WHERE member_id=?", (M1,)
    ), "immutable authority event deletion")
    rejects(lambda: db.execute(
        "UPDATE p51_bff_session SET revoked_at=NULL WHERE session_hash=?",
        (SESSION,)
    ), "revoked session resurrection")
    db.execute("UPDATE members SET is_admin=1 WHERE member_id=?", (M1,))
    assert authority(db) == (3, "active")
    # A prior-case original epoch and revoked session never reactivate.
    assert ack(db, ref) == 0
    assert insert(db, "INSPECT_FAKE_PHASE51_000006", revision=3) == 0
    db.close()


def withdrawal_checks(path):
    db = connect(path)
    fixture(db)
    ref = "INSPECT_FAKE_PHASE51_000007"
    assert insert(db, ref) == 1
    db.execute("""
        CREATE TRIGGER p51_fixture_fail_withdraw_audit
        BEFORE INSERT ON p51_authority_event
        BEGIN SELECT RAISE(ABORT,'fake_withdraw_audit_failure'); END
    """)
    rejects(lambda: db.execute(
        "DELETE FROM members WHERE member_id=?", (M1,)
    ), "withdrawal audit failure")
    assert db.execute(
        "SELECT count(*) FROM members WHERE member_id=?", (M1,)
    ).fetchone()[0] == 1
    assert authority(db) == (1, "active")
    assert db.execute(
        "SELECT revoked_at FROM p51_bff_session WHERE session_hash=?", (SESSION,)
    ).fetchone() == (None,)
    db.execute("DROP TRIGGER p51_fixture_fail_withdraw_audit")
    db.execute("DELETE FROM members WHERE member_id=?", (M1,))
    assert db.execute(
        "SELECT count(*) FROM members WHERE member_id=?", (M1,)
    ).fetchone()[0] == 0
    assert authority(db) == (2, "revoked")
    assert db.execute(
        "SELECT revoked_at FROM p51_bff_session WHERE session_hash=?", (SESSION,)
    ).fetchone()[0] is not None
    assert db.execute(
        "SELECT kind FROM p51_authority_event WHERE member_id=?", (M1,)
    ).fetchone()[0] == "withdrawal"
    assert ack(db, ref) == 0
    assert db.execute(
        "SELECT count(*) FROM p51_inspection WHERE inspection_ref=?", (ref,)
    ).fetchone()[0] == 1  # history survives physical withdrawal
    # Re-registering a different member at the same ID must NOT restore the
    # original epoch or the original session/case.
    db.execute(
        """INSERT INTO members(member_id,display_name,line_user_id,active,is_admin)
           VALUES(?,?,?,?,?)""",
        (M1, "別架空会員", "U" + "c" * 32, 1, 1)
    )
    assert ack(db, ref) == 0
    db.close()


def last_admin_checks(path):
    db = connect(path)
    fixture(db)
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?", (M2,))
    rejects(lambda: db.execute(
        "UPDATE members SET is_admin=0 WHERE member_id=?", (M1,)
    ), "last-admin demotion")
    rejects(lambda: db.execute(
        "UPDATE members SET active=0 WHERE member_id=?", (M1,)
    ), "last-admin deactivation")
    rejects(lambda: db.execute(
        "DELETE FROM members WHERE member_id=?", (M1,)
    ), "last-admin withdrawal")
    assert db.execute(
        "SELECT active,is_admin FROM members WHERE member_id=?", (M1,)
    ).fetchone() == (1, 1)
    db.execute(
        """INSERT INTO members(member_id,display_name,line_user_id,active,is_admin)
           VALUES(?,?,?,?,?)""",
        ("FAKE_UNSEEDED", "未登録の架空会員", "U" + "e" * 32, 1, 0)
    )
    rejects(lambda: db.execute(
        "UPDATE members SET is_admin=1 WHERE member_id='FAKE_UNSEEDED'"
    ), "missing authority fence on privilege change")
    rejects(lambda: db.execute(
        "DELETE FROM members WHERE member_id='FAKE_UNSEEDED'"
    ), "missing authority fence on withdrawal")
    db.close()


def concurrent_ack(path):
    db = connect(path)
    fixture(db)
    ref = "INSPECT_FAKE_PHASE51_000008"
    assert insert(db, ref) == 1
    db.close()
    barrier = threading.Barrier(8)

    def attempt(_):
        local = connect(path)
        try:
            barrier.wait(timeout=10)
            return ack(local, ref)
        finally:
            local.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(attempt, range(8)))
    db = connect(path)
    assert sorted(results) == [0]*7+[1], results
    assert receipt(db, ref) == (1000,)
    assert event_count(db, ref) == 1
    db.close()


def concurrent_revoke(path, rounds=6):
    for n in range(rounds):
        name = path.parent / ("race_" + str(n) + ".sqlite")
        db = connect(name)
        fixture(db)
        ref = "INSPECT_FAKE_PHASE51_RACE_" + str(n).zfill(6)
        assert insert(db, ref) == 1
        db.close()
        barrier = threading.Barrier(2)

        def attempt(kind):
            local = connect(name)
            try:
                barrier.wait(timeout=10)
                if kind == "ack":
                    return ("ack", ack(local, ref))
                local.execute(
                    "UPDATE members SET is_admin=0 WHERE member_id=?", (M1,)
                )
                return ("revoke", 1)
            finally:
                local.close()
        with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = dict(pool.map(attempt, ("ack", "revoke")))
        db = connect(name)
        assert outcomes["revoke"] == 1
        assert outcomes["ack"] in (0, 1)
        assert event_count(db, ref) == outcomes["ack"]
        assert receipt(db, ref) == ((1000,) if outcomes["ack"] else (None,))
        assert authority(db) == (2, "revoked")
        assert ack(db, ref) == 0
        db.close()


with tempfile.TemporaryDirectory(prefix="p51-new-app-offline-") as temp:
    root = pathlib.Path(temp)
    safe_checks(root / "safe.sqlite")
    revoke_and_role_checks(root / "role.sqlite")
    withdrawal_checks(root / "withdraw.sqlite")
    last_admin_checks(root / "last_admin.sqlite")
    concurrent_ack(root / "concurrent.sqlite")
    concurrent_revoke(root / "races.sqlite")

print("PHASE51_SINGLE_D1_MEMBERS_EPOCH_SESSION_AUDIT_ATOMIC_PASS")
print("PHASE51_ROLE_WITHDRAWAL_AND_LAST_ADMIN_GATES_PASS")
print("PHASE51_ACK_8_WAY_ONE_WINNER_AND_REVOKE_RACE_PASS")
print("PHASE51_SYNTHETIC_ONLY_NO_REAL_D1_LINE_ADMIN_BALANCE_OR_GAS_CUTOVER")
