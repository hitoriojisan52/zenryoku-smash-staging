#!/usr/bin/env python3
"""Phase114 local-only D1 SQL batch shape, SQLite CAS barrier, clone attestation."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from importlib.util import spec_from_file_location, module_from_spec
import copy
import json
from pathlib import Path
import shutil
import sqlite3
import subprocess
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "d1-staging/phase114/d1-batch-contract-offline.mjs"
SCHEMA = [
    ROOT / "d1-staging/phase108/isolated-setup-readonly-schema-candidate.sql",
    ROOT / "d1-staging/phase109/isolated-setup-writer-overlay.sql",
    ROOT / "d1-staging/phase112/isolated-key-seal-overlay.sql",
    ROOT / "d1-staging/phase114/isolated-batch-barrier-overlay.sql",
]
TABLES = [
    "p108_setup", "p108_grants", "p108_sessions",
    "p108_registry_witness", "p108_setup_operations",
    "p109_write_receipts", "p109_admin_witness", "p109_opening_witness",
    "p112_receipt_seals", "p114_cas_barriers", "p114_fixture_identity"
]


def load(name, path):
    spec = spec_from_file_location(name, path)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


legacy = load("p114_old_writer", ROOT / "d1-staging/phase109/atomic-setup-writer-offline.py")
audit = load("p114_old_seal", ROOT / "d1-staging/phase112/key-epoch-restart-readonly-offline.py")
restore = load("p114_restore", ROOT / "d1-staging/phase114/disposable-backup-attest-offline.py")
SUBJECT = "a" * 64
ACTOR = "SYN_P114_ACTOR_OWNER_A"
S0, S1 = "0" * 64, "1" * 64
BROWSER, C0, C1 = "b" * 64, "c" * 64, "d" * 64
E0, E1 = "SYN_P114_BOOTSTRAP_EPOCH", "SYN_P114_ADMIN_EPOCH_NEW"
OP_A, OP_O = "SYN_P114_ADMIN_OPERATION_A", "SYN_P114_OPEN_OPERATION_B"
I1, I2 = "SYN_P114_INTENT_KEY_A", "SYN_P114_INTENT_KEY_B"
J1, J2 = "SYN_P114_AUDIT_KEY_A", "SYN_P114_AUDIT_KEY_B"
K1, K2 = b"P114_INTENT_KEY_A_FAKE_ONLY_32" * 2, b"P114_INTENT_KEY_B_FAKE_ONLY_32" * 2
A1, A2 = b"P114_AUDIT_KEY_A_FAKE_ONLY_32" * 2, b"P114_AUDIT_KEY_B_FAKE_ONLY_32" * 2
ADMIN = {"displayName": "架空 管理者", "nameKana": "カクウ"}
OPENING = {"openingDate": "2028-02-29", "amountYen": 0}
RUN_ID = "SYN_P114_RUN_20261123_ABCDEF"


def dbopen(path):
    c = sqlite3.connect(str(path), timeout=12, isolation_level=None)
    c.execute("PRAGMA foreign_keys=ON")
    return c


def fresh(path):
    c = dbopen(path)
    c.execute("PRAGMA journal_mode=WAL")
    for file in SCHEMA:
        c.executescript(file.read_text())
    c.execute("INSERT INTO p114_fixture_identity VALUES(1,?,?)",
              (restore.MARKER, RUN_ID))
    c.execute("INSERT INTO p108_setup VALUES(1,'uninitialized',0,1)")
    c.execute("INSERT INTO p108_grants VALUES(?,?,?,?,1)",
              (SUBJECT, ACTOR, "bootstrap", E0))
    c.execute("INSERT INTO p108_registry_witness VALUES(?,?,?,?,1)",
              (SUBJECT, ACTOR, 1, E0))
    c.execute("INSERT INTO p108_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at) "
              "VALUES(?,?,?,?,?,?)", (S0, SUBJECT, ACTOR, BROWSER, C0, 2000))
    c.close()


def snapshot(path):
    c = dbopen(path)
    rows = tuple(tuple(sorted(c.execute("SELECT * FROM "+t).fetchall()))
                 for t in TABLES)
    c.close()
    return rows


def read_plan(input_obj, success=True):
    cp = subprocess.run(
        ["node", str(PLAN)], text=True,
        input=json.dumps(input_obj, ensure_ascii=False),
        capture_output=True, check=False, timeout=8
    )
    if not success:
        assert cp.returncode != 0 and "SYN_P114_PLAN_REJECTED" in cp.stderr
        return None
    assert cp.returncode == 0, cp.stderr
    rows = json.loads(cp.stdout)["plan"]
    assert isinstance(rows, list) and rows
    expected = (
        ["state", "barrier_state", "operation", "receipt",
         "admin_witness", "grant", "barrier_grant", "session",
         "barrier_session", "registry", "barrier_registry", "seal"]
        if input_obj["operation"] == "setup.admin"
        else ["state", "barrier_state", "operation", "receipt",
              "opening_witness", "registry", "barrier_registry", "seal"]
    )
    assert [step["tag"] for step in rows] == expected
    assert all(set(step) == {"tag", "sql", "params"} for step in rows)
    for i, step in enumerate(rows):
        if step["tag"] in ("state", "grant", "session", "registry"):
            assert rows[i+1]["tag"] == "barrier_" + step["tag"]
            assert "changes()" in rows[i+1]["sql"]
    assert all("wrangler" not in step["sql"].lower() for step in rows)
    return rows


def synthetic_result(db, steps, *, failure=None):
    """LOCAL sqlite3 one-transaction interpretation of a D1-looking batch."""
    c = dbopen(db)
    try:
        c.execute("BEGIN IMMEDIATE")
        for step in steps:
            c.execute(step["sql"], step["params"])
            if failure == step["tag"]:
                raise sqlite3.IntegrityError("SYN_FAULT_AFTER_" + failure)
        c.commit()
        return True
    except sqlite3.DatabaseError:
        c.rollback()
        return False
    finally:
        c.close()


def seal_mac(kind, opid, stage, receipt_mac, intent_id, audit_id, audit_key):
    fields = [audit.SEAL_VERSION, opid, SUBJECT, ACTOR, kind, stage,
              "committed", stage+1, receipt_mac, intent_id, audit_id]
    return audit._mac(audit_key, fields)


MAC_A = legacy._intent_mac(K1, "setup.admin", OP_A, 0, ADMIN)
MAC_O = legacy._intent_mac(K2, "setup.opening", OP_O, 1, OPENING)
SEAL_A = seal_mac("setup.admin", OP_A, 0, MAC_A, I1, J1, A1)
SEAL_O = seal_mac("setup.opening", OP_O, 1, MAC_O, I2, J2, A2)

ADMIN_INPUT = {
    "operation": "setup.admin", "operationId": OP_A, "expectedGeneration": 0,
    "subjectHash": SUBJECT, "actorKey": ACTOR, "sessionHash": S0,
    "browserHash": BROWSER, "csrfHash": C0, "now": 1000,
    "roleEpoch": E0, "nextRoleEpoch": E1,
    "receiptMac": MAC_A, "sealMac": SEAL_A,
    "intentKeyId": I1, "auditKeyId": J1
}
OPEN_INPUT = {
    "operation": "setup.opening", "operationId": OP_O, "expectedGeneration": 1,
    "subjectHash": SUBJECT, "actorKey": ACTOR, "sessionHash": S1,
    "browserHash": BROWSER, "csrfHash": C1, "now": 1000,
    "roleEpoch": E1, "receiptMac": MAC_O, "sealMac": SEAL_O,
    "intentKeyId": I2, "auditKeyId": J2, **OPENING,
    "previousAdminOperationId": OP_A, "previousAdminReceiptMac": MAC_A,
    "previousAdminSealMac": SEAL_A,
    "previousAdminIntentKeyId": I1, "previousAdminAuditKeyId": J1
}
# Plan input deliberately uses schema keys rather than raw payload names.
OPEN_INPUT["openingDate"] = OPEN_INPUT.pop("openingDate")
OPEN_INPUT["amountYen"] = OPEN_INPUT.pop("amountYen")


with tempfile.TemporaryDirectory(prefix="SYN-p114-") as work:
    root = Path(work)
    db = root / restore.PRIMARY
    dst = root / restore.RESTORE
    fresh(db)
    admin_steps = read_plan(ADMIN_INPUT)
    opening_steps = read_plan(OPEN_INPUT)
    empty = snapshot(db)

    # CAS zero rows must cause an actual constraint error in the batch; mere
    # WHERE 0 on UPDATE is otherwise a SQL SUCCESS.
    c = dbopen(db)
    c.execute("CREATE TABLE p114_probe(change_count INTEGER CHECK(change_count=1))")
    c.execute("BEGIN")
    c.execute("UPDATE p108_setup SET revision=revision WHERE singleton=999")
    assert c.execute("SELECT changes()").fetchone()[0] == 0
    try:
        c.execute("INSERT INTO p114_probe VALUES(changes())")
    except sqlite3.IntegrityError:
        pass
    else:
        raise AssertionError("0-row CAS did not fail at SQL barrier")
    c.rollback()
    c.execute("DROP TABLE p114_probe")
    c.close()

    for tag in [s["tag"] for s in admin_steps]:
        assert not synthetic_result(db, admin_steps, failure=tag), tag
        assert snapshot(db) == empty, tag

    for mutation in (
        {"sessionHash": "9" * 64},
        {"csrfHash": "8" * 64},
        {"roleEpoch": "SYN_P114_WRONG_EPOCH"},
        {"now": 2001},
        {"expectedGeneration": 1},
        {"operationId": "broken"},
        {"unknownBrowserField": "untrusted"},
    ):
        inputs = {**ADMIN_INPUT, **mutation}
        steps = read_plan(inputs, success=mutation in (
            {"sessionHash": "9"*64},
            {"csrfHash": "8"*64},
            {"roleEpoch": "SYN_P114_WRONG_EPOCH"},
            {"now": 2001},
        ))
        if steps:
            assert not synthetic_result(db, steps), mutation
        assert snapshot(db) == empty
    assert synthetic_result(db, admin_steps)
    assert not synthetic_result(db, admin_steps)
    c = dbopen(db)
    assert c.execute("SELECT revoked_at FROM p108_sessions WHERE session_hash=?",
                     (S0,)).fetchone() == (1000,)
    c.execute("INSERT INTO p108_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at) "
              "VALUES(?,?,?,?,?,?)", (S1,SUBJECT,ACTOR,BROWSER,C1,2000))
    c.close()

    stage1 = snapshot(db)
    for tag in [s["tag"] for s in opening_steps]:
        assert not synthetic_result(db, opening_steps, failure=tag), tag
        assert snapshot(db) == stage1, tag
    for alteration in (
        {"previousAdminSealMac": "0"*64},
        {"previousAdminReceiptMac": "0"*64},
        {"previousAdminIntentKeyId": "SYN_P114_WRONG_KEY"},
        {"sessionHash": S0, "csrfHash": C0},
        {"csrfHash": C0},
    ):
        steps = read_plan({**OPEN_INPUT, **alteration})
        assert not synthetic_result(db, steps), alteration
        assert snapshot(db) == stage1

    # No-op grant/session/registry updates are also caught by CHECK barriers.
    triggers = (
        ("grant", "CREATE TRIGGER p114_drop_grant BEFORE UPDATE OF role ON p108_grants BEGIN SELECT RAISE(IGNORE); END"),
        ("session", "CREATE TRIGGER p114_drop_session BEFORE UPDATE OF revoked_at ON p108_sessions BEGIN SELECT RAISE(IGNORE); END"),
        ("registry", "CREATE TRIGGER p114_drop_registry BEFORE UPDATE OF setup_revision ON p108_registry_witness BEGIN SELECT RAISE(IGNORE); END"),
    )
    for name, sql in triggers:
        sandbox = root / ("SYN-p114-" + name + ".sqlite")
        c = dbopen(db)
        c.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        c.close()
        shutil.copyfile(db, sandbox)
        c = dbopen(sandbox)
        c.execute(sql)
        c.close()
        if name == "grant":
            # A state=0 snapshot, not the admin_ready snapshot, is required.
            alternate = root / "SYN-p114-grant-primary.sqlite"
            fresh(alternate)
            c = dbopen(alternate)
            c.execute(sql)
            c.close()
            old = snapshot(alternate)
            assert not synthetic_result(alternate, admin_steps)
            assert snapshot(alternate) == old
        if name == "session":
            alternate = root / "SYN-p114-session-primary.sqlite"
            fresh(alternate)
            c = dbopen(alternate)
            c.execute(sql)
            c.close()
            old = snapshot(alternate)
            assert not synthetic_result(alternate, admin_steps)
            assert snapshot(alternate) == old
        if name == "registry":
            old = snapshot(sandbox)
            assert not synthetic_result(sandbox, opening_steps)
            assert snapshot(sandbox) == old

    assert synthetic_result(db, opening_steps)
    committed = snapshot(db)
    assert not synthetic_result(db, opening_steps)
    assert snapshot(db) == committed
    c = dbopen(db)
    assert c.execute("SELECT generation,revision FROM p108_setup").fetchone() == (2,3)
    assert c.execute("SELECT count(*) FROM p109_write_receipts").fetchone()[0] == 2
    assert c.execute("SELECT count(*) FROM p112_receipt_seals").fetchone()[0] == 2
    assert c.execute("SELECT amount_yen FROM p109_opening_witness").fetchone()[0] == 0
    c.close()

    # Eight fresh parallel CAS attempts: exactly one full admin + seal wins.
    race = root / "SYN-p114-race.sqlite"
    fresh(race)
    gate = threading.Barrier(8)
    def contender(i):
        unique_opid = "SYN_P114_CONCURRENT_ADMIN_" + str(i).zfill(3)
        unique_receipt = legacy._intent_mac(
            K1, "setup.admin", unique_opid, 0, ADMIN
        )
        variant = read_plan({
            **ADMIN_INPUT,
            "operationId": unique_opid,
            "receiptMac": unique_receipt,
            "sealMac": seal_mac(
                "setup.admin", unique_opid, 0, unique_receipt, I1, J1, A1
            ),
        })
        gate.wait(timeout=12)
        return synthetic_result(race, variant)
    with ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(contender, range(8)))
    assert sum(outcomes) == 1
    c = dbopen(race)
    for table in ("p108_setup_operations","p109_write_receipts",
                  "p109_admin_witness","p112_receipt_seals"):
        assert c.execute("SELECT count(*) FROM "+table).fetchone()[0] == 1
    c.close()

    # Backup is LOCAL source read-only and target is a separate NEW file.
    report = restore.attest_copy(root, db, dst, RUN_ID)
    assert report["status"] == "synthetic_offline_verified"
    assert not report["writeAllowed"] and not report["liveD1Proven"]
    assert snapshot(db) == committed
    assert restore.attest_pair(root, db, dst, RUN_ID)["source"]["sha256"] == report["rowDigest"]

    def blocked(fn):
        try:
            fn()
        except restore.OfflineRestoreNoGo:
            return
        raise AssertionError("unsafe restore was allowed")

    blocked(lambda: restore.attest_copy(root, db, dst, RUN_ID)) # no overwrite
    blocked(lambda: restore.attest_pair(root, db, dst, "SYN_P114_OTHER_RUN_1234567"))
    blocked(lambda: restore.attest_copy(root, dst, db, RUN_ID)) # source name wrong
    outside = root / "other"
    outside.mkdir()
    blocked(lambda: restore.attest_copy(root, db, outside / "SYN-p114-restore.sqlite", RUN_ID))
    symlink = root / "SYN-p114-malicious-link.sqlite"
    symlink.symlink_to(db)
    blocked(lambda: restore.attest_copy(root, symlink, root/"SYN-p114-other.sqlite", RUN_ID))

    copied = root / "SYN-p114-uncorrupted.sqlite"
    shutil.copyfile(dst,copied)
    c = dbopen(dst)
    c.execute("UPDATE p109_opening_witness SET amount_yen=1")
    c.close()
    blocked(lambda: restore.attest_pair(root, db, dst, RUN_ID))
    assert snapshot(db) == committed
    shutil.copyfile(copied,dst)
    c = dbopen(dst)
    c.execute("UPDATE p114_fixture_identity SET run_id='SYN_P114_SPOOFED_RUN_ID'")
    c.close()
    blocked(lambda: restore.attest_pair(root, db, dst, RUN_ID))
    assert snapshot(db) == committed

    plan_source = PLAN.read_text()
    restore_source = (ROOT / "d1-staging/phase114/disposable-backup-attest-offline.py").read_text()
    for forbidden in ("wrangler d1 time-travel restore", "env.DB.batch(",
                      "GAS_WEB_APP_URL", "LINE_LOGIN_CHANNEL_ID",
                      "D1_STAGE_DATABASE_ID"):
        assert forbidden not in plan_source+restore_source

print("PHASE114_LOCAL_SQL_CHANGES_BARRIER_ZERO_ROW_FAIL_CLOSED_PASS")
print("PHASE114_SYNTHETIC_ADMIN_OPENING_FAULT_ROLLBACK_8_CAS_ONE_WIN_PASS")
print("PHASE114_DISPOSABLE_SQLITE_SEPARATE_RESTORE_DIGEST_AND_OWNER_PASS")
print("PHASE114_REAL_NATIVE_D1_OIDC_GAS_47_API_UNTOUCHED")
