#!/usr/bin/env python3
"""Phase110 isolated read-only receipt/witness/audit reconciliation regression."""
from __future__ import annotations

import importlib.util
from pathlib import Path
import shutil
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


reader = load("phase110", ROOT / "d1-staging/phase110/restart-audit-reconcile-offline.py")
writer = load("phase109", ROOT / "d1-staging/phase109/atomic-setup-writer-offline.py")
S108 = (ROOT / "d1-staging/phase108/isolated-setup-readonly-schema-candidate.sql").read_text()
S109 = (ROOT / "d1-staging/phase109/isolated-setup-writer-overlay.sql").read_text()
SUBJECT, BROWSER = "a" * 64, "b" * 64
SESSION0, SESSION1 = "0" * 64, "1" * 64
CSRF0, CSRF1 = "c" * 64, "d" * 64
ACTOR = "SYN_P110_ACTOR_KEY_123"
EPOCH0, EPOCH1 = "SYN_P110_BOOTSTRAP_EPOCH", "SYN_P110_ADMIN_EPOCH_NEW"
KEY = b"SYN_PHASE110_ONLY_NOT_FOR_PRODUCTION_KEY" * 2
OP_ADMIN, OP_OPEN = "SYN_P110_ADMIN_OPERATION_01", "SYN_P110_OPEN_OPERATION_01"
ADMIN = {"displayName": "架空管理者", "nameKana": "カクウ"}
OPENING = {"openingDate": "2028-02-29", "amountYen": 0}


def dbopen(db):
    c = sqlite3.connect(str(db), isolation_level=None, timeout=10)
    c.execute("PRAGMA foreign_keys=ON")
    return c


def setup(db):
    c = dbopen(db)
    c.execute("PRAGMA journal_mode=WAL")
    c.executescript(S108)
    c.executescript(S109)
    c.execute("INSERT INTO p108_setup VALUES(1,'uninitialized',0,1)")
    c.execute("INSERT INTO p108_grants VALUES(?,?,?,?,1)",
              (SUBJECT, ACTOR, "bootstrap", EPOCH0))
    c.execute("INSERT INTO p108_registry_witness VALUES(?,?,?,?,1)",
              (SUBJECT, ACTOR, 1, EPOCH0))
    c.execute("INSERT INTO p108_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at)"
              " VALUES(?,?,?,?,?,?)",
              (SESSION0, SUBJECT, ACTOR, BROWSER, CSRF0, 2000))
    c.close()


def perform(db):
    writer.attempt(
        db, operation="setup.admin", operation_id=OP_ADMIN,
        expected_generation=0, payload=ADMIN, session_hash=SESSION0,
        browser_hash=BROWSER, csrf_hash=CSRF0, now=1000,
        fixture_hmac_key=KEY, next_role_epoch=EPOCH1
    )
    c = dbopen(db)
    c.execute("INSERT INTO p108_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at)"
              " VALUES(?,?,?,?,?,?)",
              (SESSION1, SUBJECT, ACTOR, BROWSER, CSRF1, 2000))
    c.close()
    writer.attempt(
        db, operation="setup.opening", operation_id=OP_OPEN,
        expected_generation=1, payload=OPENING, session_hash=SESSION1,
        browser_hash=BROWSER, csrf_hash=CSRF1, now=1000, fixture_hmac_key=KEY
    )


def result(db, operation="setup.opening", opid=OP_OPEN, payload=None,
           session=SESSION1, csrf=CSRF1, now=1000, browser=BROWSER, key=KEY):
    return reader.reconcile(
        db, operation=operation, operation_id=opid,
        expected_generation=0 if operation == "setup.admin" else 1,
        payload=(ADMIN if operation == "setup.admin" else OPENING)
        if payload is None else payload,
        session_hash=session, browser_hash=browser, csrf_hash=csrf,
        now=now, fixture_hmac_key=key
    )


COMMITTED = {"status": "committed", "writeAllowed": False,
             "retryAllowed": False}
DENIED = reader.DENIED


def fingerprint(db):
    c = dbopen(db)
    tables = ("p108_setup", "p108_grants", "p108_sessions",
              "p108_registry_witness", "p108_setup_operations",
              "p109_write_receipts", "p109_admin_witness", "p109_opening_witness")
    snap = tuple(tuple(c.execute(
        "SELECT * FROM " + table + " ORDER BY rowid"
    ).fetchall()) for table in tables)
    c.close()
    return snap


with tempfile.TemporaryDirectory(prefix="phase110-syn-only-") as temp:
    root = Path(temp)
    db = root / "source.sqlite"
    setup(db)
    assert result(db) == DENIED  # no inferred/committed opening
    before = fingerprint(db)
    assert result(db, operation="setup.admin", opid=OP_ADMIN) == DENIED
    assert fingerprint(db) == before

    # Commit synthetic admin and opening, then simulate lost HTTP reply and
    # total browser process restart; only original ID+intent may be queried.
    perform(db)
    stable = fingerprint(db)
    for _ in range(3):
        assert result(db) == COMMITTED
        assert result(db, operation="setup.admin", opid=OP_ADMIN) == COMMITTED
    assert fingerprint(db) == stable

    for bad in (
        dict(opid="SYN_P110_ANOTHER_OPERATION"),
        dict(opid=OP_ADMIN),
        dict(payload={"openingDate": "2028-02-29", "amountYen": 1}),
        dict(session=SESSION0, csrf=CSRF0),
        dict(session="9" * 64),
        dict(csrf=CSRF0),
        dict(browser="z" * 64),
        dict(now=2000),
        dict(now=True),
        dict(key=b"SYN_ANOTHER_KEY_NOT_FOR_PRODUCTION" * 2),
    ):
        assert result(db, **bad) == DENIED, bad
    assert fingerprint(db) == stable

    # Reconciliation must reject every torn or mismatched cross-table state.
    # Each corruption is tested against a fresh *disposable* copy, never live.
    corruptions = {
        "missing_receipt": "DELETE FROM p109_write_receipts WHERE operation='setup.opening'",
        "missing_admin": "DELETE FROM p109_admin_witness",
        "missing_opening": "DELETE FROM p109_opening_witness",
        "unknown_result": "UPDATE p108_setup_operations SET result='unknown' WHERE operation='setup.opening'",
        "wrong_subject": "UPDATE p109_admin_witness SET owner_subject_hash='f' || substr(owner_subject_hash,2)",
        "wrong_actor": "UPDATE p109_admin_witness SET owner_actor_key='SYN_CHANGED_ACTOR_KEY'",
        "wrong_receipt_intent": "UPDATE p109_write_receipts SET intent_hmac=lower(hex(zeroblob(32))) WHERE operation='setup.opening'",
        "wrong_opening_amount": "UPDATE p109_opening_witness SET amount_yen=1",
        "wrong_opening_date": "UPDATE p109_opening_witness SET opening_date='2027-02-29'",
        "wrong_op": "UPDATE p109_opening_witness SET operation_id='SYN_P110_ANOTHER_OPERATION'",
        "wrong_revision": "UPDATE p108_setup SET revision=100; UPDATE p108_registry_witness SET setup_revision=100",
        "missing_history": "UPDATE p108_registry_witness SET history_complete=0",
        "revoked_session": "UPDATE p108_sessions SET revoked_at=1001 WHERE session_hash='" + SESSION1 + "'",
        "role_downgrade": "UPDATE p108_grants SET role='bootstrap'",
        "epoch_mismatch": "UPDATE p108_grants SET role_epoch='SYN_CHANGED_EPOCH_LONG'",
    }
    # WAL checkpoint before shutil copies the single file, excluding -wal.
    c = dbopen(db)
    c.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    c.close()
    for label, sql in corruptions.items():
        clone = root / (label + ".sqlite")
        shutil.copyfile(db, clone)
        c = dbopen(clone)
        c.execute("PRAGMA foreign_keys=OFF")  # deliberately emulate torn/corrupt state
        c.executescript(sql)
        c.close()
        original = fingerprint(clone)
        assert result(clone) == DENIED, label
        assert fingerprint(clone) == original, label

    # The module must not import service connectors; reconciliation remains
    # read-only even when previous commits are already present.
    content = (ROOT / "d1-staging/phase110/restart-audit-reconcile-offline.py").read_text()
    for forbidden in ("wrangler", "D1Database", "GAS_WEB_APP_URL",
                      "LINE_LOGIN_CHANNEL_ID", "requests.post", "httpx"):
        assert forbidden not in content, forbidden

print("PHASE110_OFFLINE_RESTART_READONLY_RECEIPT_WITNESS_AUDIT_PASS")
print("PHASE110_LOST_REPLY_ORIGINAL_INTENT_AND_OWNER_ONLY_PASS")
print("PHASE110_TORN_HISTORY_ROLE_CSRF_DATE_AMOUNT_FAIL_CLOSED_PASS")
print("PHASE110_47_GAS_ONLY_AND_REAL_ENVIRONMENT_UNCHANGED_PASS")
