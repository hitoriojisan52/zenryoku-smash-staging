#!/usr/bin/env python3
"""Phase49: FICTIONAL SQLite FILE test only. NEVER applies to Cloudflare D1."""
import concurrent.futures
import pathlib
import sqlite3
import tempfile
import threading

SCHEMA = pathlib.Path(__file__).resolve().parents[1] / "d1-staging/phase49/manual-audit-atomic-candidate.sql"
SCOPE = "a" * 64
OTHER = "b" * 64
BINDING = "c" * 64
SESSION = "d" * 64
WRONG_SESSION = "e" * 64
CASE = "CASE_FAKE_OPENING_PHASE49"
OP = "setup.opening"

INSERT = """
INSERT INTO phase49_inspection_receipt
(inspection_ref,case_ref,owner_scope_hmac,operation,actor_binding_hmac,
 authority_revision,session_hmac,finding,created_at)
SELECT :inspection,c.case_ref,c.owner_scope_hmac,c.operation,a.actor_binding_hmac,
       a.revision,:session,:finding,:now
FROM phase49_review_case c JOIN phase49_authority a
 ON a.owner_scope_hmac=c.owner_scope_hmac AND a.operation=c.operation
WHERE c.owner_scope_hmac=:scope AND c.operation=:operation
 AND c.original_actor_binding_hmac=:binding
 AND c.original_authority_revision=:revision
 AND a.actor_binding_hmac=:binding AND a.revision=:revision
 AND a.status='active'
 AND ((c.state='manual_review') OR
      (c.state='pending' AND c.recovery_until<=:now))
"""

ACK = """
UPDATE phase49_inspection_receipt SET acknowledged_at=:now
WHERE inspection_ref=:inspection AND case_ref=:case
 AND owner_scope_hmac=:scope AND operation=:operation
 AND actor_binding_hmac=:binding AND authority_revision=:revision
 AND session_hmac=:session AND acknowledged_at IS NULL
 AND created_at<=:now AND created_at>=:now-300
 AND EXISTS (
  SELECT 1 FROM phase49_authority a
  WHERE a.owner_scope_hmac=phase49_inspection_receipt.owner_scope_hmac
   AND a.operation=phase49_inspection_receipt.operation
   AND a.actor_binding_hmac=:binding AND a.revision=:revision
   AND a.role='admin' AND a.status='active'
 )
 AND EXISTS (
  SELECT 1 FROM phase49_review_case c
  WHERE c.case_ref=phase49_inspection_receipt.case_ref
   AND c.owner_scope_hmac=:scope AND c.operation=:operation
   AND c.original_actor_binding_hmac=:binding
   AND c.original_authority_revision=:revision
   AND (c.state='manual_review' OR
        (c.state='pending' AND c.recovery_until<=:now))
 )
"""

def connection(path):
    db = sqlite3.connect(path, timeout=10, isolation_level=None)
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA busy_timeout=10000")
    db.execute("PRAGMA journal_mode=WAL")
    return db

def inputs(ref, **changes):
    args = dict(inspection=ref, case=CASE, scope=SCOPE, operation=OP,
                binding=BINDING, revision=1, session=SESSION,
                finding="unresolved", now=1000)
    args.update(changes)
    return args

def insert(db, ref, **overrides):
    return db.execute(INSERT, inputs(ref, **overrides)).rowcount

def acknowledge(db, ref, **overrides):
    return db.execute(ACK, inputs(ref, **overrides)).rowcount

def receipt(db, ref):
    return db.execute(
        "SELECT acknowledged_at FROM phase49_inspection_receipt WHERE inspection_ref=?",
        (ref,)).fetchone()

def events(db, ref):
    return db.execute(
        "SELECT COUNT(*) FROM phase49_ack_event WHERE inspection_ref=?",
        (ref,)).fetchone()[0]

def revoke(db):
    return db.execute("""
        UPDATE phase49_authority SET status='revoked',revision=revision+1
        WHERE owner_scope_hmac=? AND operation=? AND status='active' AND revision=1
    """, (SCOPE, OP)).rowcount

def fixture(db):
    db.executescript(SCHEMA.read_text(encoding="utf-8"))
    db.execute("""
        INSERT INTO phase49_authority VALUES(?,?,?,?,?,?)
    """, (SCOPE, OP, BINDING, "admin", 1, "active"))
    db.execute("""
        INSERT INTO phase49_review_case VALUES(?,?,?,?,?,?,?)
    """, (CASE, SCOPE, OP, BINDING, 1, "manual_review", 900))

def test_atomic_and_failclosed(db):
    assert insert(db, "INSPECT_FAKE_0000001", scope=OTHER) == 0
    assert insert(db, "INSPECT_FAKE_0000002", binding=OTHER) == 0
    assert insert(db, "INSPECT_FAKE_0000003", revision=2) == 0
    assert insert(db, "INSPECT_FAKE_0000004", operation="setup.admin") == 0

    db.execute("UPDATE phase49_review_case SET state='pending',recovery_until=1200")
    assert insert(db, "INSPECT_FAKE_0000005") == 0
    db.execute("UPDATE phase49_review_case SET state='manual_review',recovery_until=900")

    r1 = "INSPECT_FAKE_0000006"
    assert insert(db, r1) == 1
    try:
        insert(db, r1)
        raise AssertionError("duplicate inspectionRef was accepted")
    except sqlite3.IntegrityError:
        pass
    assert acknowledge(db, r1, session=WRONG_SESSION) == 0
    assert acknowledge(db, r1, binding=OTHER) == 0
    assert acknowledge(db, r1, now=1301) == 0
    assert events(db, r1) == 0
    assert acknowledge(db, r1) == 1
    assert acknowledge(db, r1) == 0
    assert receipt(db, r1) == (1000,) and events(db, r1) == 1

    r2 = "INSPECT_FAKE_0000007"
    assert insert(db, r2, finding="audit_confirmed") == 1
    assert acknowledge(db, r2, session=WRONG_SESSION) == 0
    assert receipt(db, r2) == (None,)

    # Inject a failing audit write: the receipt acknowledgement MUST roll back.
    db.execute("""
        CREATE TRIGGER phase49_fixture_fail_audit
        BEFORE INSERT ON phase49_ack_event
        BEGIN SELECT RAISE(ABORT,'fictional_audit_failure'); END
    """)
    try:
        acknowledge(db, r2)
        raise AssertionError("audit failure did not abort acknowledgement")
    except sqlite3.IntegrityError:
        pass
    assert receipt(db, r2) == (None,) and events(db, r2) == 0
    db.execute("DROP TRIGGER phase49_fixture_fail_audit")
    assert acknowledge(db, r2) == 1 and events(db, r2) == 1

    r3 = "INSPECT_FAKE_0000008"
    assert insert(db, r3) == 1
    assert revoke(db) == 1
    assert acknowledge(db, r3) == 0
    assert insert(db, "INSPECT_FAKE_0000009") == 0
    # Merely re-enabling with a NEW revision cannot resurrect original case.
    db.execute("UPDATE phase49_authority SET status='active' WHERE owner_scope_hmac=?",
               (SCOPE,))
    assert acknowledge(db, r3) == 0
    assert insert(db, "INSPECT_FAKE_000010") == 0
    assert receipt(db, r3) == (None,) and events(db, r3) == 0

def test_concurrent_duplicate(path):
    db = connection(path)
    fixture(db)
    ref = "INSPECT_FAKE_RACE_0001"
    assert insert(db, ref) == 1
    db.close()
    barrier = threading.Barrier(8)

    def worker(_):
        local = connection(path)
        try:
            barrier.wait(timeout=10)
            return acknowledge(local, ref)
        finally:
            local.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(worker, range(8)))
    db = connection(path)
    assert sorted(results) == [0] * 7 + [1], results
    assert events(db, ref) == 1 and receipt(db, ref) == (1000,)
    db.close()

def test_revoke_race(path):
    db = connection(path)
    fixture(db)
    ref = "INSPECT_FAKE_REVOKE_001"
    assert insert(db, ref) == 1
    db.close()
    barrier = threading.Barrier(2)

    def worker(kind):
        local = connection(path)
        try:
            barrier.wait(timeout=10)
            if kind == "ack":
                return ("ack", acknowledge(local, ref))
            return ("revoke", revoke(local))
        finally:
            local.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        result = dict(pool.map(worker, ["ack", "revoke"]))
    db = connection(path)
    assert result["revoke"] == 1
    assert result["ack"] in (0, 1)
    assert events(db, ref) == result["ack"]
    assert receipt(db, ref) == ((1000,) if result["ack"] else (None,))
    assert acknowledge(db, ref) == 0  # revoked after race, no second ack
    assert db.execute(
        "SELECT status,revision FROM phase49_authority"
    ).fetchone() == ("revoked", 2)
    db.close()

def test_no_unauthorized_regrant(path):
    db = connection(path)
    fixture(db)
    ref = "INSPECT_FAKE_ROLE_00001"
    assert insert(db, ref) == 1
    db.execute("""
        UPDATE phase49_authority SET actor_binding_hmac=?,revision=revision+1
        WHERE owner_scope_hmac=? AND operation=?
    """, (OTHER, SCOPE, OP))
    assert acknowledge(db, ref) == 0 and events(db, ref) == 0
    assert insert(db, "INSPECT_FAKE_ROLE_00002", binding=OTHER, revision=2) == 0
    db.close()

with tempfile.TemporaryDirectory(prefix="phase49-offline-") as tmp:
    root = pathlib.Path(tmp)
    db = connection(root / "basic.sqlite")
    fixture(db)
    test_atomic_and_failclosed(db)
    db.close()
    test_concurrent_duplicate(root / "duplicate.sqlite")
    test_revoke_race(root / "revoke.sqlite")
    test_no_unauthorized_regrant(root / "role.sqlite")

print("PHASE49_SQLITE_FILE_ATOMIC_ACK_AUDIT_ROLLBACK_PASS")
print("PHASE49_SQLITE_CONCURRENT_DUPLICATE_1_OF_8_PASS")
print("PHASE49_SQLITE_REVOCATION_RACE_AND_EPOCH_FENCE_PASS")
print("PHASE49_NO_REAL_D1_LINE_BFF_OR_BUSINESS_WRITES")
