#!/usr/bin/env python3
"""Phase111 SYNTHETIC SQLite writer-side torn audit safety regression."""
from __future__ import annotations

from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
import shutil
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]
path = ROOT / "d1-staging/phase109/atomic-setup-writer-offline.py"
spec = spec_from_file_location("phase111_writer", path)
w = module_from_spec(spec)
spec.loader.exec_module(w)
S108 = (ROOT / "d1-staging/phase108/isolated-setup-readonly-schema-candidate.sql").read_text()
S109 = (ROOT / "d1-staging/phase109/isolated-setup-writer-overlay.sql").read_text()
SUB, ACTOR = "a" * 64, "SYN_P111_ACTOR_OWNER"
BROWSER, S0, S1 = "b" * 64, "0" * 64, "1" * 64
CSRF0, CSRF1 = "c" * 64, "d" * 64
E0, E1 = "SYN_P111_BOOTSTRAP_EPOCH", "SYN_P111_ADMIN_EPOCH_NEW"
KEY = b"SYN_PHASE111_TEST_HMAC_KEY_ONLY_NOT_PRODUCTION" * 2
ADM_ID, OPEN_ID = "SYN_P111_ADMIN_OPERATION_01", "SYN_P111_OPEN_OPERATION_01"
ADM = {"displayName": "架空管理者", "nameKana": "カクウ"}
OPEN = {"openingDate": "2028-02-29", "amountYen": 0}


def dbopen(path):
    c = sqlite3.connect(str(path), isolation_level=None, timeout=10)
    c.execute("PRAGMA foreign_keys=ON")
    return c


def newdb(path):
    c = dbopen(path)
    c.execute("PRAGMA journal_mode=WAL")
    c.executescript(S108)
    c.executescript(S109)
    c.execute("INSERT INTO p108_setup VALUES(1,'uninitialized',0,1)")
    c.execute("INSERT INTO p108_grants VALUES(?,?,?,?,1)", (SUB, ACTOR, "bootstrap", E0))
    c.execute("INSERT INTO p108_registry_witness VALUES(?,?,?,?,1)", (SUB, ACTOR, 1, E0))
    c.execute("INSERT INTO p108_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at) "
              "VALUES(?,?,?,?,?,?)", (S0, SUB, ACTOR, BROWSER, CSRF0, 2000))
    c.close()


def run(path, opening=False, **extras):
    args = dict(operation="setup.opening" if opening else "setup.admin",
                operation_id=OPEN_ID if opening else ADM_ID,
                expected_generation=1 if opening else 0,
                payload=OPEN if opening else ADM,
                session_hash=S1 if opening else S0,
                browser_hash=BROWSER, csrf_hash=CSRF1 if opening else CSRF0,
                now=1000, fixture_hmac_key=KEY, next_role_epoch=E1)
    args.update(extras)
    return w.attempt(path, **args)


def newadmin(path):
    assert run(path)["generation"] == 1
    c = dbopen(path)
    c.execute("INSERT INTO p108_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at) "
              "VALUES(?,?,?,?,?,?)", (S1, SUB, ACTOR, BROWSER, CSRF1, 2000))
    c.close()


def snap(path):
    c = dbopen(path)
    tables = ("p108_setup", "p108_grants", "p108_sessions", "p108_registry_witness",
              "p108_setup_operations", "p109_write_receipts",
              "p109_admin_witness", "p109_opening_witness")
    data = tuple(tuple(c.execute("SELECT * FROM " + table + " ORDER BY rowid").fetchall())
                 for table in tables)
    c.close()
    return data


def must_stop(path, *, opening=False, **kwargs):
    before = snap(path)
    try:
        run(path, opening=opening, **kwargs)
    except w.OfflineNoGo:
        assert snap(path) == before, "denied write must leave DB untouched"
    else:
        raise AssertionError("torn history incorrectly accepted")


with tempfile.TemporaryDirectory(prefix="phase111-syn-only-") as root:
    root = Path(root)
    stage0 = root / "stage0.sqlite"
    newdb(stage0)
    newadmin(stage0)
    stage1 = root / "stage1.sqlite"
    c = dbopen(stage0)
    c.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    c.close()
    shutil.copyfile(stage0, stage1)
    assert run(stage0, opening=True)["generation"] == 2
    stable = snap(stage0)
    # Identical old operation ID/intent may be replayed under current admin
    # session, and 0 yen must remain an explicit valid opening.
    result = run(stage0, opening=False, session_hash=S1, csrf_hash=CSRF1)
    assert result["replayed"] and not result["writeAllowed"]
    assert run(stage0, opening=True)["replayed"]
    assert snap(stage0) == stable

    c = dbopen(stage0)
    c.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    c.close()
    corruptions = {
        "missing_receipt": "DELETE FROM p109_write_receipts WHERE operation='setup.opening'",
        "missing_admin_receipt": "DELETE FROM p109_write_receipts WHERE operation='setup.admin'",
        "missing_admin_witness": "DELETE FROM p109_admin_witness",
        "missing_opening_witness": "DELETE FROM p109_opening_witness",
        "opening_amount_changed": "UPDATE p109_opening_witness SET amount_yen=1",
        "opening_date_changed": "UPDATE p109_opening_witness SET opening_date='2027-02-29'",
        "opening_opid_changed": "UPDATE p109_opening_witness SET operation_id='SYN_DIFFERENT_OPEN_ID'",
        "audit_unknown": "UPDATE p108_setup_operations SET result='unknown' WHERE operation='setup.opening'",
        "audit_owner_changed": "UPDATE p108_setup_operations SET owner_actor_key='SYN_DIFFERENT_OWNER'",
        "receipt_hmac_changed": "UPDATE p109_write_receipts SET intent_hmac=lower(hex(zeroblob(32)))",
        "admin_owner_changed": "UPDATE p109_admin_witness SET owner_actor_key='SYN_DIFFERENT_OWNER'",
        "revision_changed": "UPDATE p108_setup SET revision=99; UPDATE p108_registry_witness SET setup_revision=99",
        "history_incomplete": "UPDATE p108_registry_witness SET history_complete=0",
    }
    for name, sql in corruptions.items():
        clone = root / (name + ".sqlite")
        shutil.copyfile(stage0, clone)
        c = dbopen(clone)
        c.execute("PRAGMA foreign_keys=OFF")  # synthetic corruption injection only
        c.executescript(sql)
        c.close()
        must_stop(clone, opening=True)
        must_stop(clone, opening=False, session_hash=S1, csrf_hash=CSRF1)
    # Corrupt intermediate admin state must not permit the first opening.
    bad = root / "bad_admin.sqlite"
    shutil.copyfile(stage1, bad)
    c = dbopen(bad)
    c.execute("PRAGMA foreign_keys=OFF")
    c.execute("DELETE FROM p109_admin_witness")
    c.close()
    must_stop(bad, opening=True)
    # Ordinary Phase109 CAS/rollback/8-writer winner tests run in companion CI.
    content = path.read_text()
    for forbidden in ("wrangler", "D1Database", "GAS_WEB_APP_URL",
                      "LINE_LOGIN_CHANNEL_ID", "SPREADSHEET_ID"):
        assert forbidden not in content

print("PHASE111_OFFLINE_WRITER_TORN_AUDIT_PREWRITE_FAIL_CLOSED_PASS")
print("PHASE111_ORIGINAL_OPERATION_ID_REPLAY_STILL_IDEMPOTENT_PASS")
print("PHASE111_ADMIN_OPENING_WITNESS_HMAC_CORRUPTION_DENIED_PASS")
print("PHASE111_47_GAS_ONLY_AND_REAL_ENVIRONMENT_UNTOUCHED_PASS")
