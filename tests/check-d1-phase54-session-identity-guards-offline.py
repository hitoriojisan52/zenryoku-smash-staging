#!/usr/bin/env python3
"""Phase54 standalone SYNTHETIC SQLite FILE regression. No network/cloud/real identity."""
import concurrent.futures
import pathlib
import sqlite3
import tempfile
import threading

ROOT = pathlib.Path(__file__).resolve().parents[1]
MEMBERS = (ROOT / "d1-staging/phase53/minimal-new-app-fixture.sql").read_text()
BASE = (ROOT / "d1-staging/phase51/single-d1-authority-candidate.sql").read_text()
OVERLAY = (ROOT / "d1-staging/phase54/session-identity-guard-candidate.sql").read_text()
M1, M2 = "MEMBER_FAKE_54_01", "MEMBER_FAKE_54_02"
SUB1, SUB2 = "U" + "a" * 32, "U" + "b" * 32
SCOPE1, SCOPE2 = "a" * 64, "b" * 64
BIND1, BIND2 = "c" * 64, "d" * 64
SESSION1, COOKIE1 = "1" * 64, "2" * 64
BROWSER1, CSRF1 = "3" * 64, "4" * 64


def open_db(path):
    db = sqlite3.connect(path, timeout=10, isolation_level=None, check_same_thread=False)
    db.execute("PRAGMA busy_timeout=10000")
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA journal_mode=WAL")
    return db


def seed(path):
    db = open_db(path)
    for sql in (MEMBERS, BASE, OVERLAY):
        db.executescript(sql)
    for member, subject, scope, binding in (
        (M1, SUB1, SCOPE1, BIND1), (M2, SUB2, SCOPE2, BIND2)
    ):
        db.execute(
            "INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,?,?)",
            (member, "架空会員", subject, 1, 1),
        )
        db.execute(
            "INSERT INTO p51_authority_fence VALUES(?,?,?,?,?)",
            (member, scope, binding, 1, "active"),
        )
    add_session(db, SESSION1, COOKIE1, M1, SCOPE1, 1)
    return db


def add_session(db, session, cookie, member, scope, revision):
    db.execute("""INSERT OR REPLACE INTO p51_bff_session
        (session_hash,cookie_hash,member_id,owner_scope_hmac,browser_hash,csrf_hash,
         authority_revision,expires_at) VALUES(?,?,?,?,?,?,?,?)""",
        (session, cookie, member, scope, BROWSER1, CSRF1, revision, 2000))


def rejects(callback, label):
    try:
        callback()
    except sqlite3.IntegrityError:
        return
    raise AssertionError("unexpectedly accepted unsafe operation: " + label)


def unchanged_session(db, key=SESSION1):
    return db.execute("""SELECT session_hash,cookie_hash,member_id,owner_scope_hmac,
         browser_hash,csrf_hash,authority_revision,expires_at,revoked_at
         FROM p51_bff_session WHERE session_hash=?""", (key,)).fetchone()


def cookie_replace_and_binding_checks(path):
    db = seed(path)
    original = unchanged_session(db)
    # The old Phase51 before-INSERT guard only checks session_hash, not cookie_hash.
    rejects(lambda: add_session(db, "5" * 64, COOKIE1, M1, SCOPE1, 1),
            "OR REPLACE by cookie hash with a different session hash")
    assert unchanged_session(db) == original
    assert db.execute("SELECT count(*) FROM p51_bff_session").fetchone()[0] == 1

    rejects(lambda: db.execute(
        "UPDATE p51_bff_session SET browser_hash=? WHERE session_hash=?",
        ("e" * 64, SESSION1)), "browser rebind")
    rejects(lambda: db.execute(
        "UPDATE p51_bff_session SET csrf_hash=? WHERE session_hash=?",
        ("f" * 64, SESSION1)), "CSRF rebind")
    rejects(lambda: db.execute(
        "UPDATE p51_bff_session SET expires_at=2001 WHERE session_hash=?",
        (SESSION1,)), "extend existing session lifetime")
    assert unchanged_session(db) == original

    db.execute("UPDATE p51_bff_session SET expires_at=1999 WHERE session_hash=?",
               (SESSION1,))
    rejects(lambda: db.execute(
        "UPDATE p51_authority_fence SET revision=2,actor_binding_hmac=? WHERE member_id=?",
        ("e" * 64, M1)), "actor rebind masked by revision increment")
    assert db.execute("SELECT revision,actor_binding_hmac FROM p51_authority_fence WHERE member_id=?",
                      (M1,)).fetchone() == (1, BIND1)

    db.execute("UPDATE p51_bff_session SET revoked_at=100 WHERE session_hash=?",
               (SESSION1,))
    rejects(lambda: db.execute(
        "UPDATE p51_bff_session SET revoked_at=200 WHERE session_hash=?",
        (SESSION1,)), "rewrite historic revocation timestamp")
    rejects(lambda: db.execute(
        "UPDATE p51_bff_session SET revoked_at=NULL WHERE session_hash=?",
        (SESSION1,)), "resurrect revoked session")
    assert unchanged_session(db)[-1] == 100
    db.close()


def role_withdrawal_and_rejoin(path):
    db = seed(path)
    original_event_count = db.execute(
        "SELECT count(*) FROM p51_authority_event").fetchone()[0]
    db.executescript("""CREATE TRIGGER p54_fail_auth_event
        BEFORE INSERT ON p51_authority_event
        BEGIN SELECT RAISE(ABORT,'synthetic_audit_failure'); END;""")
    rejects(lambda: db.execute("UPDATE members SET is_admin=0 WHERE member_id=?", (M1,)),
            "audit failure must rollback role change")
    assert db.execute("SELECT is_admin FROM members WHERE member_id=?", (M1,)).fetchone()[0] == 1
    assert db.execute("SELECT revision FROM p51_authority_fence WHERE member_id=?", (M1,)).fetchone()[0] == 1
    assert unchanged_session(db)[-1] is None
    assert db.execute("SELECT count(*) FROM p51_authority_event").fetchone()[0] == original_event_count
    db.execute("DROP TRIGGER p54_fail_auth_event")

    # Current app permits role changes, but old issued sessions stay revoked.
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?", (M1,))
    assert db.execute("SELECT revision,status FROM p51_authority_fence WHERE member_id=?",
                      (M1,)).fetchone() == (2, "revoked")
    assert unchanged_session(db)[-1] is not None
    db.execute("UPDATE members SET is_admin=1 WHERE member_id=?", (M1,))
    assert db.execute("SELECT revision,status FROM p51_authority_fence WHERE member_id=?",
                      (M1,)).fetchone() == (3, "active")
    rejects(lambda: add_session(db, "7" * 64, COOKIE1, M1, SCOPE1, 3),
            "old revoked cookie cannot become a new session")
    add_session(db, "8" * 64, "9" * 64, M1, SCOPE1, 3)

    # Last administrator cannot be demoted, deactivated, or withdrawn.
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?", (M2,))
    rejects(lambda: db.execute("UPDATE members SET is_admin=0 WHERE member_id=?", (M1,)),
            "last administrator demotion")
    rejects(lambda: db.execute("DELETE FROM members WHERE member_id=?", (M1,)),
            "last administrator withdrawal")
    db.execute("UPDATE members SET is_admin=1 WHERE member_id=?", (M2,))

    db.execute("DELETE FROM members WHERE member_id=?", (M1,))
    assert db.execute("SELECT count(*) FROM members WHERE member_id=?", (M1,)).fetchone()[0] == 0
    fence = db.execute(
        "SELECT revision,status,actor_binding_hmac FROM p51_authority_fence WHERE member_id=?",
        (M1,)).fetchone()
    assert fence == (4, "revoked", BIND1)
    assert db.execute("SELECT count(*) FROM p51_authority_event WHERE member_id=? AND kind='withdrawal'",
                      (M1,)).fetchone()[0] == 1
    assert db.execute("SELECT count(*) FROM p51_bff_session WHERE member_id=? AND revoked_at IS NULL",
                      (M1,)).fetchone()[0] == 0

    # Rejoining the same LINE subject uses a NEW memberId and NEW approval.
    rejects(lambda: db.execute(
        "INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,?,?)",
        (M1, "悪意のある再利用", SUB1, 1, 1)), "reusing withdrawn memberId")
    rejects(lambda: db.execute(
        "INSERT OR REPLACE INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,?,?)",
        (M1, "再利用", SUB1, 1, 1)), "REPLACE memberId after withdrawal")
    fresh = "MEMBER_FAKE_54_REJOIN_NEW"
    db.execute(
        "INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) VALUES(?,?,?,?,?)",
        (fresh, "再入会架空一般会員", SUB1, 1, 0))
    assert db.execute("SELECT count(*) FROM members WHERE line_user_id=?", (SUB1,)).fetchone()[0] == 1
    assert db.execute("SELECT revision,status FROM p51_authority_fence WHERE member_id=?",
                      (M1,)).fetchone() == (4, "revoked")
    assert db.execute("SELECT count(*) FROM p51_bff_session WHERE member_id=?",
                      (fresh,)).fetchone()[0] == 0  # a fresh verified login is required
    db.close()


def eight_way_cookie_race(path):
    db = seed(path)
    db.close()
    barrier = threading.Barrier(8)
    cookie = "f" * 64

    def attempt(i):
        local = open_db(path)
        try:
            barrier.wait(timeout=10)
            try:
                add_session(local, (format(i, "x") * 64), cookie, M1, SCOPE1, 1)
                return 1
            except sqlite3.IntegrityError:
                return 0
        finally:
            local.close()

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(attempt, range(8)))
    assert sorted(outcomes) == [0] * 7 + [1], outcomes
    db = open_db(path)
    assert db.execute("SELECT count(*) FROM p51_bff_session WHERE cookie_hash=?",
                      (cookie,)).fetchone()[0] == 1
    assert db.execute("SELECT count(*) FROM p51_bff_session").fetchone()[0] == 2
    assert unchanged_session(db)[1] == COOKIE1  # original cookie was not replaced
    db.close()


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(prefix="p54-fake-offline-") as d:
        root = pathlib.Path(d)
        cookie_replace_and_binding_checks(root / "bindings.sqlite")
        role_withdrawal_and_rejoin(root / "lifecycle.sqlite")
        eight_way_cookie_race(root / "race.sqlite")
    print("PHASE54_COOKIE_COLLISION_OR_REPLACE_AND_EIGHT_PARALLEL_ONE_WIN_PASS")
    print("PHASE54_ACTOR_BROWSER_CSRF_EXPIRY_REBIND_REJECT_PASS")
    print("PHASE54_ROLE_AUDIT_ROLLBACK_LAST_ADMIN_REJOIN_NEW_ID_PASS")
    print("PHASE54_SYNTHETIC_SQLITE_ONLY_ZERO_REAL_D1_LINE_GAS_OR_PRODUCTION")
