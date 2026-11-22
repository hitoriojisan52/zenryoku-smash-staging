#!/usr/bin/env python3
"""Phase56 fictional local-only withdrawal investigation, not actual identity recovery."""
import concurrent.futures
import hashlib
import hmac
import pathlib
import sqlite3
import tempfile
import threading

ROOT = pathlib.Path(__file__).resolve().parents[1]
FILES = (
    "d1-staging/migrations/0002_business_skeleton.sql",
    "d1-staging/phase51/single-d1-authority-candidate.sql",
    "d1-staging/phase54/session-identity-guard-candidate.sql",
    "d1-staging/phase55/registration-withdrawal-candidate.sql",
    "d1-staging/phase56/withdrawal-review-only-candidate.sql",
)
ACTOR = "M-FAKE-P56-ADMIN"
BACKUP = "M-FAKE-P56-BACKUP"
VICTIM = "M-FAKE-P56-VICTIM"
SUBJECT = "U" + "b" * 32
OP_ID = "OP-FAKE-P56-WITHDRAWAL-1"
FAKE_KEY = b"PHASE56_FIXTURE_KEY_NOT_DEPLOYABLE_DO_NOT_SAVE"
CREATED = 1000


def open_db(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=12)
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA busy_timeout=12000")
    db.execute("PRAGMA journal_mode=WAL")
    return db


def hmac_scope(operation_id, subject, key=FAKE_KEY):
    if not key or not subject:
        return None
    return hmac.new(key,
        ("withdraw-review-v1\n" + operation_id + "\n" + subject).encode(),
        hashlib.sha256).hexdigest()


def server_verified_subject_lookup(db, op, verified_subject=None, key=None):
    """Synthetic server trust boundary: NEVER take 'verified_subject' from client JSON."""
    if not verified_subject or not key:
        return False
    row = db.execute(
        "SELECT subject_binding_hmac FROM p56_withdrawal_probe WHERE operation_id=?",
        (op,)).fetchone()
    return bool(row and hmac.compare_digest(
        hmac_scope(op, verified_subject, key), row[0]))


def rejects(call, label):
    try:
        call()
    except sqlite3.IntegrityError:
        return
    raise AssertionError("unsafe operation unexpectedly accepted: " + label)


def initialize(path):
    db = open_db(path)
    for file in FILES:
        db.executescript((ROOT / file).read_text())
    for mid,sub,admin in (
        (ACTOR, "U" + "a" * 32, 1),
        (BACKUP, "U" + "c" * 32, 1),
        (VICTIM, SUBJECT, 0),
    ):
        db.execute("""INSERT INTO members
             (member_id,display_name,line_user_id,active,is_admin,name_kana)
             VALUES(?,?,?,?,?,?)""", (mid, "架空会員", sub, 1, admin, "カクウ"))
    for mid,scope,binding,status in (
        (ACTOR, "a" * 64, "b" * 64, "active"),
        (BACKUP, "c" * 64, "d" * 64, "active"),
        (VICTIM, "e" * 64, "f" * 64, "revoked"),
    ):
        db.execute("INSERT INTO p51_authority_fence VALUES(?,?,?,?,?)",
                   (mid,scope,binding,1,status))
    # A historical case begins while the verified target is still a member.
    db.execute("""INSERT INTO withdrawal_history
      (member_id,display_name,withdrawn_at_raw,withdrawn_by_member_id,state,operation_id)
      VALUES(?,?,?,?,?,?)""",
      (VICTIM,"架空会員","2026-01-01T00:00:00Z",ACTOR,"processing",OP_ID))
    insert_probe(db)
    return db


def insert_probe(db, operation=OP_ID, subject=SUBJECT, actor=ACTOR, revision=1):
    db.execute("""INSERT INTO p56_withdrawal_probe
      (operation_id,original_member_id,subject_binding_hmac,hmac_key_version,
       original_actor_id,original_actor_revision,created_at)
       VALUES(?,?,?,?,?,?,?)""",
       (operation, VICTIM, hmac_scope(operation, subject), "fixture-v1",
        actor, revision, CREATED))


def ack(db, actor=ACTOR, revision=1, op=OP_ID):
    db.execute("""INSERT INTO p56_review_receipt
      (operation_id,reviewed_by_member_id,original_actor_revision,result,checked_at)
      VALUES(?,?,?,'unresolved_manual_review_only',?)""",
      (op,actor,revision,CREATED+100))


def counts(db):
    return (
      db.execute("SELECT count(*) FROM p56_review_receipt").fetchone()[0],
      db.execute("SELECT count(*) FROM p56_review_event").fetchone()[0],
    )


def approval_contract_guard():
    contract=(ROOT/"docs/stage-v1653-withdraw-rejoin.md").read_text()
    stage=(ROOT/"gas-staging/AccessAndGuestV160.gs").read_text()
    sql=(ROOT/FILES[-1]).read_text()
    assert "LINE IDは記録しない" in contract
    assert "自動再送せず" in contract
    assert "退会処理中" in stage and "withdrawal_processing" in stage
    assert "REFERENCES withdrawal_history(operation_id)" in sql
    for forbidden in ("LINE_ACCESS_TOKEN", "LINE_CHANNEL_SECRET", "real.user",
                      "CREATE TRIGGER p56_restore_member"):
        assert forbidden not in sql


def identity_and_immutability(path):
    db=initialize(path)
    assert server_verified_subject_lookup(db, OP_ID, SUBJECT, FAKE_KEY)
    assert not server_verified_subject_lookup(db, OP_ID, "U" + "d" * 32, FAKE_KEY)
    assert not server_verified_subject_lookup(db, OP_ID, SUBJECT, b"WRONG_FIXTURE_KEY")
    assert not server_verified_subject_lookup(db, OP_ID, SUBJECT, None)
    assert not server_verified_subject_lookup(db, OP_ID, None, FAKE_KEY)
    assert not server_verified_subject_lookup(db, "other-operation", SUBJECT, FAKE_KEY)
    assert hmac_scope(OP_ID,SUBJECT)!=hmac_scope(OP_ID+"x",SUBJECT)
    assert hmac_scope(OP_ID,SUBJECT)!=SUBJECT
    rejects(lambda: insert_probe(db), "duplicate case")
    rejects(lambda: db.execute(
        "UPDATE p56_withdrawal_probe SET subject_binding_hmac=? WHERE operation_id=?",
        ("1"*64,OP_ID)), "rebind HMAC")
    rejects(lambda: db.execute("DELETE FROM p56_withdrawal_probe"),
            "delete pseudonymous audit tombstone")
    rejects(lambda: ack(db,actor=BACKUP), "different admin cannot take case")
    rejects(lambda: ack(db,revision=2), "forged authority epoch")
    assert counts(db)==(0,0)
    db.close()


def atomic_audit_and_concurrent_ack(path):
    db=initialize(path)
    # A suspension remains blocked; audit inspection must NOT change member state.
    db.execute("UPDATE members SET active=0 WHERE member_id=?", (VICTIM,))
    assert db.execute("SELECT state FROM withdrawal_history WHERE operation_id=?",
                      (OP_ID,)).fetchone()==("processing",)
    db.executescript("""CREATE TRIGGER p56_fixture_fail_event
      BEFORE INSERT ON p56_review_event
      BEGIN SELECT RAISE(ABORT,'fixture_review_event_storage_failure'); END;""")
    rejects(lambda: ack(db), "audit append failure rolls back review receipt")
    assert counts(db)==(0,0)
    db.execute("DROP TRIGGER p56_fixture_fail_event")
    db.close()
    barrier=threading.Barrier(8)

    def try_ack(_):
        local=open_db(path)
        try:
            barrier.wait(timeout=10)
            try:
                ack(local)
                return 1
            except sqlite3.IntegrityError:
                return 0
        finally:
            local.close()

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        outcomes=list(pool.map(try_ack,range(8)))
    assert sorted(outcomes)==[0]*7+[1],outcomes
    db=open_db(path)
    assert counts(db)==(1,1)
    assert db.execute("SELECT result FROM p56_review_receipt").fetchone()==(
        "unresolved_manual_review_only",)
    assert db.execute("SELECT state FROM withdrawal_history WHERE operation_id=?",
                      (OP_ID,)).fetchone()==("processing",)
    assert db.execute("SELECT active FROM members WHERE member_id=?",
                      (VICTIM,)).fetchone()==(0,)
    rejects(lambda: ack(db), "lost HTTP response must not create second review")
    rejects(lambda: db.execute("UPDATE p56_review_receipt SET checked_at=2000"),
            "review receipt audit immutable")
    rejects(lambda: db.execute("DELETE FROM p56_review_event"),
            "review event must not disappear")
    db.close()


def role_expiry_and_unknown_member(path):
    db=initialize(path)
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?", (ACTOR,))
    rejects(lambda: ack(db), "demoted original administrator")
    db.execute("UPDATE members SET is_admin=1 WHERE member_id=?", (ACTOR,))
    rejects(lambda: ack(db), "re-promoted actor retains different revision")
    assert db.execute("SELECT revision FROM p51_authority_fence WHERE member_id=?",
                      (ACTOR,)).fetchone()==(3,)
    assert counts(db)==(0,0)
    db.close()

    # Corrupted legacy GAS snapshot simulation ONLY: Phase55 prohibits this
    # deletion on the candidate DB. This deliberately injects a bad state
    # into a brand-new offline FILE to prove inspect-only behavior.
    db=initialize(path.parent/"legacy_corruption.sqlite")
    db.execute("DROP TRIGGER p55_require_completed_case_before_member_delete")
    db.execute("DELETE FROM members WHERE member_id=?", (VICTIM,))
    assert db.execute("SELECT count(*) FROM members WHERE member_id=?",
                      (VICTIM,)).fetchone()==(0,)
    assert db.execute("SELECT state FROM withdrawal_history WHERE operation_id=?",
                      (OP_ID,)).fetchone()==("processing",)
    ack(db)
    assert counts(db)==(1,1)
    assert db.execute("SELECT count(*) FROM members WHERE member_id=?",
                      (VICTIM,)).fetchone()==(0,)
    assert db.execute("SELECT count(*) FROM registration_requests").fetchone()[0]==0
    assert db.execute("SELECT count(*) FROM operation_audit").fetchone()[0]==0
    db.close()


if __name__=="__main__":
    approval_contract_guard()
    with tempfile.TemporaryDirectory(prefix="phase56-fake-review-no-cloud-") as temp:
        p=pathlib.Path(temp)
        identity_and_immutability(p/"ident.sqlite")
        atomic_audit_and_concurrent_ack(p/"race.sqlite")
        role_expiry_and_unknown_member(p/"roles.sqlite")
    print("PHASE56_OPERATION_SCOPED_HMAC_DENY_WRONG_SUBJECT_KEY_AND_IMMUTABLE_PASS")
    print("PHASE56_SAME_ADMIN_REVISION_AND_AUDIT_8_WAY_ONE_WIN_ROLLBACK_PASS")
    print("PHASE56_MISSING_MEMBER_UNRESOLVED_ONLY_NO_AUTO_REJOIN_OR_ROLE_PASS")
    print("PHASE56_SYNTHETIC_SQLITE_ONLY_NO_REAL_SUBJECT_D1_OR_PRODUCTION")
