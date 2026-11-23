#!/usr/bin/env python3
"""Phase108. Synthetic SQLite-only, never connects to real Cloudflare D1."""
from __future__ import annotations
import pathlib
import sqlite3
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
FOLDER = ROOT / "d1-staging" / "phase108"
DDL = (FOLDER / "isolated-setup-readonly-schema-candidate.sql").read_text()
QUERY = (FOLDER / "setup-session-registry-readonly-candidate.sql").read_text()
assert "SELECT" in QUERY.upper() and "UPDATE " not in QUERY.upper()
assert "DELETE " not in QUERY.upper() and "INSERT " not in QUERY.upper()

H_SUBJECT = "1" * 64
H_BROWSER = "2" * 64
H_CSRF = "3" * 64
H_CSRF_NEW = "4" * 64
H_SESSION_OLD = "5" * 64
H_SESSION_ADMIN = "6" * 64
H_SESSION_ROTATED = "7" * 64
H_OTHER = "8" * 64
ACTOR = "ACTOR_SYN_PHASE108_001"
EPOCH_BOOTSTRAP = "EPOCH_SYN_PHASE108_INITIAL"
EPOCH_ADMIN = "EPOCH_SYN_PHASE108_ADMIN"
ADMIN_OP = "SYN_PHASE108_OP_ADMIN01"
OPENING_OP = "SYN_PHASE108_OP_OPEN01"
ALLOWED = {"preview_admin_only", "preview_opening_only", "completed_read_only"}


def evidence(c, session, csrf=H_CSRF, now=1000):
    c.row_factory = sqlite3.Row
    return [dict(row) for row in c.execute(QUERY, dict(
        session_hash=session, browser_hash=H_BROWSER, csrf_hash=csrf, now=now
    ))]


def classify(rows):
    # Purely READ ONLY. It cannot manufacture or authorize a setup POST.
    if not rows:
        return {"mode": "manual_review", "writeAllowed": False}
    first = rows[0]
    required = ("state", "generation", "revision", "bound_session_hash",
                "owner_actor_key", "authority_epoch", "history_complete")
    if first["history_complete"] != 1:
        return {"mode": "manual_review", "writeAllowed": False}
    if any(tuple(r[x] for x in required) !=
           tuple(first[x] for x in required) for r in rows):
        return {"mode": "manual_review", "writeAllowed": False}
    if first["generation"] not in (0, 1, 2):
        return {"mode": "manual_review", "writeAllowed": False}
    records = [r for r in rows if r["operation_id"] is not None]
    names = [r["operation"] for r in records]
    if any(r["result"] != "committed" for r in records):
        return {"mode": "manual_review", "writeAllowed": False}
    if any(r["expected_generation"] != (0 if r["operation"] == "setup.admin" else 1)
           for r in records):
        return {"mode": "manual_review", "writeAllowed": False}
    if first["generation"] == 0 and not records:
        mode = "preview_admin_only"
    elif first["generation"] == 1 and names == ["setup.admin"]:
        mode = "preview_opening_only"
    elif first["generation"] == 2 and names == ["setup.admin", "setup.opening"]:
        mode = "completed_read_only"
    else:
        mode = "manual_review"
    # Names, hashes, operation IDs, actual amount and dates MUST NOT leave.
    result = {"mode": mode, "writeAllowed": False,
              "requiresServerWriteAuthorization": True}
    if mode in ALLOWED:
        result.update(state=first["state"], generation=first["generation"])
    return result


def batch(c, statements):
    c.execute("BEGIN IMMEDIATE")
    try:
        for query, params in statements:
            c.execute(query, params)
        c.execute("COMMIT")
    except Exception:
        c.execute("ROLLBACK")
        raise


def insert_session(c, token, csrf, expires=2000):
    c.execute(
        "INSERT INTO p108_sessions "
        "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at) "
        "VALUES (?,?,?,?,?,?)",
        (token, H_SUBJECT, ACTOR, H_BROWSER, csrf, expires))


with tempfile.TemporaryDirectory(prefix="zs-p108-fictional-") as tmp:
    db = str(pathlib.Path(tmp) / "isolated.sqlite3")
    a = sqlite3.connect(db, isolation_level=None, timeout=3)
    b = sqlite3.connect(db, isolation_level=None, timeout=3)
    a.execute("PRAGMA journal_mode=WAL")
    b.execute("PRAGMA journal_mode=WAL")
    a.execute("PRAGMA foreign_keys=ON")
    b.execute("PRAGMA foreign_keys=ON")
    a.executescript(DDL)

    a.execute("INSERT INTO p108_setup VALUES(1,'uninitialized',0,1)")
    a.execute("INSERT INTO p108_grants VALUES(?,?,?,?,1)",
              (H_SUBJECT, ACTOR, "bootstrap", EPOCH_BOOTSTRAP))
    a.execute("INSERT INTO p108_registry_witness VALUES(?,?,?,?,1)",
              (H_SUBJECT, ACTOR, 1, EPOCH_BOOTSTRAP))
    insert_session(a, H_SESSION_OLD, H_CSRF)
    rows = evidence(a, H_SESSION_OLD)
    assert len(rows) == 1 and rows[0]["operation_id"] is None
    assert classify(rows)["mode"] == "preview_admin_only"
    assert not classify(rows)["writeAllowed"]

    # 0->1 admin transaction: role change, audit, witness and generation.
    batch(a, [
        ("UPDATE p108_setup SET state='admin_ready',generation=1,revision=2", ()),
        ("UPDATE p108_grants SET role='admin',role_epoch=? WHERE subject_hash=?",
         (EPOCH_ADMIN, H_SUBJECT)),
        ("INSERT INTO p108_setup_operations VALUES(?,?,?,?,?,?)",
         (ADMIN_OP, H_SUBJECT, ACTOR, "setup.admin", 0, "committed")),
        ("UPDATE p108_registry_witness SET setup_revision=2,authority_epoch=?",
         (EPOCH_ADMIN,)),
        ("UPDATE p108_sessions SET revoked_at=1100 WHERE session_hash=?",
         (H_SESSION_OLD,)),
    ])
    insert_session(a, H_SESSION_ADMIN, H_CSRF_NEW)
    assert not evidence(a, H_SESSION_OLD)
    assert not evidence(a, H_SESSION_ADMIN, H_CSRF)
    assert not evidence(a, H_SESSION_ADMIN, H_CSRF_NEW, now=2000)
    rows = evidence(a, H_SESSION_ADMIN, H_CSRF_NEW)
    assert classify(rows)["mode"] == "preview_opening_only"

    # A failed/incomplete metadata witness must never be equivalent to an
    # empty history. No new operationId may be invented from this absence.
    a.execute("UPDATE p108_registry_witness SET history_complete=0")
    assert classify(evidence(a, H_SESSION_ADMIN, H_CSRF_NEW))["mode"] == "manual_review"
    a.execute("UPDATE p108_registry_witness SET history_complete=1")
    a.execute("UPDATE p108_registry_witness SET setup_revision=999")
    assert not evidence(a, H_SESSION_ADMIN, H_CSRF_NEW)
    a.execute("UPDATE p108_registry_witness SET setup_revision=2")

    # Partial transition alone fails closed even if another writer committed
    # only setup state but has NOT atomically written the audit witness.
    a.execute("UPDATE p108_setup SET state='ready',generation=2,revision=3")
    assert not evidence(a, H_SESSION_ADMIN, H_CSRF_NEW)
    a.execute("UPDATE p108_setup SET state='admin_ready',generation=1,revision=2")

    # Unknown result must stay manual review, even if state looks advanced.
    a.execute("UPDATE p108_setup_operations SET result='unknown' "
              "WHERE operation_id=?", (ADMIN_OP,))
    assert classify(evidence(a, H_SESSION_ADMIN, H_CSRF_NEW))["mode"] == "manual_review"
    a.execute("UPDATE p108_setup_operations SET result='committed' "
              "WHERE operation_id=?", (ADMIN_OP,))

    # Opening transaction must change all durable evidence together.
    batch(a, [
        ("UPDATE p108_setup SET state='ready',generation=2,revision=3", ()),
        ("INSERT INTO p108_setup_operations VALUES(?,?,?,?,?,?)",
         (OPENING_OP, H_SUBJECT, ACTOR, "setup.opening", 1, "committed")),
        ("UPDATE p108_registry_witness SET setup_revision=3", ()),
    ])
    ready_rows = evidence(a, H_SESSION_ADMIN, H_CSRF_NEW)
    assert len(ready_rows) == 2
    assert classify(ready_rows)["mode"] == "completed_read_only"
    assert len({r["bound_session_hash"] for r in ready_rows}) == 1

    # Old session may expire; new same-actor session still discovers exactly
    # the ORIGINAL operation IDs, never tied to the historical cookie.
    a.execute("UPDATE p108_sessions SET revoked_at=1200 WHERE session_hash=?",
              (H_SESSION_ADMIN,))
    insert_session(a, H_SESSION_ROTATED, H_CSRF_NEW)
    assert not evidence(a, H_SESSION_ADMIN, H_CSRF_NEW)
    rotated = evidence(a, H_SESSION_ROTATED, H_CSRF_NEW)
    assert classify(rotated)["mode"] == "completed_read_only"
    assert {r["operation_id"] for r in rotated} == {ADMIN_OP, OPENING_OP}
    assert {r["bound_session_hash"] for r in rotated} == {H_SESSION_ROTATED}

    # A transaction that fails at a UNIQUE operation must roll back status
    # AND witness; no partial generation advancement is allowed.
    before = a.execute("SELECT state,generation,revision FROM p108_setup").fetchone()
    try:
        batch(a, [
            ("UPDATE p108_setup SET revision=4", ()),
            ("UPDATE p108_registry_witness SET setup_revision=4", ()),
            ("INSERT INTO p108_setup_operations VALUES(?,?,?,?,?,?)",
             (ADMIN_OP, H_SUBJECT, ACTOR, "setup.opening", 1, "committed"))
        ])
        raise AssertionError("expected duplicate operation_id failure")
    except sqlite3.IntegrityError:
        pass
    after = a.execute("SELECT state,generation,revision FROM p108_setup").fetchone()
    assert tuple(before) == tuple(after)
    assert classify(evidence(a, H_SESSION_ROTATED, H_CSRF_NEW))["mode"] == "completed_read_only"

    # Single-statement WAL snapshot: the writer may commit a new generation
    # after first row but before the remaining rows are consumed. The original
    # SELECT must not splice different revisions into one response.
    cursor = a.execute(QUERY, dict(session_hash=H_SESSION_ROTATED,
                                  browser_hash=H_BROWSER,
                                  csrf_hash=H_CSRF_NEW,now=1000))
    first = dict(cursor.fetchone())
    b.execute("BEGIN IMMEDIATE")
    b.execute("DELETE FROM p108_setup_operations WHERE operation_id=?", (OPENING_OP,))
    b.execute("UPDATE p108_setup SET state='admin_ready',generation=1,revision=4")
    b.execute("UPDATE p108_registry_witness SET setup_revision=4")
    b.execute("COMMIT")
    remaining = [dict(row) for row in cursor.fetchall()]
    assert len(remaining) == 1
    assert all(r["generation"] == 2 and r["revision"] == 3
               for r in [first, *remaining])
    assert classify([first, *remaining])["mode"] == "completed_read_only"
    # A subsequent statement observes a new self-consistent generation.
    latest = evidence(a, H_SESSION_ROTATED, H_CSRF_NEW)
    assert classify(latest)["mode"] == "preview_opening_only"
    assert latest[0]["revision"] == 4

    # A role downgrade, bad CSRF, expired session, or missing witness refuses
    # ALL state and operation records rather than a partial unguarded result.
    a.execute("UPDATE p108_grants SET active=0 WHERE subject_hash=?", (H_SUBJECT,))
    assert not evidence(a, H_SESSION_ROTATED, H_CSRF_NEW)
    a.execute("UPDATE p108_grants SET active=1,role='bootstrap' WHERE subject_hash=?",
              (H_SUBJECT,))
    assert not evidence(a, H_SESSION_ROTATED, H_CSRF_NEW)
    a.execute("UPDATE p108_grants SET role='admin' WHERE subject_hash=?", (H_SUBJECT,))
    assert not evidence(a, H_SESSION_ROTATED, H_CSRF)
    a.execute("DELETE FROM p108_registry_witness")
    assert not evidence(a, H_SESSION_ROTATED, H_CSRF_NEW)
    a.close(); b.close()

print("PHASE108_SINGLE_READ_SQLITE_WAL_CONSISTENCY_PASS")
print("PHASE108_STABLE_OWNER_NEW_SESSION_OLD_OPERATION_IDS_PASS")
print("PHASE108_UNCERTAIN_AUDIT_CSRF_ROLE_AND_ROLLBACK_FAIL_CLOSED_PASS")
print("PHASE108_OFFLINE_NO_D1_OR_LEGACY_DATA_ACCESS_PASS")
