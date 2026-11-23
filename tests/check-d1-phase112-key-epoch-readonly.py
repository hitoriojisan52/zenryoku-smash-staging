#!/usr/bin/env python3
"""Phase112 fictitious key rotation / reauth / seal read-only regressions."""
from __future__ import annotations

from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
import copy
import shutil
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def load(name, path):
    spec = spec_from_file_location(name, path)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


writer = load("phase112_base_writer",
              ROOT / "d1-staging/phase109/atomic-setup-writer-offline.py")
verify = load("phase112_verifier",
              ROOT / "d1-staging/phase112/key-epoch-restart-readonly-offline.py")
SCHEMAS = [
    (ROOT / "d1-staging/phase108/isolated-setup-readonly-schema-candidate.sql").read_text(),
    (ROOT / "d1-staging/phase109/isolated-setup-writer-overlay.sql").read_text(),
    (ROOT / "d1-staging/phase112/isolated-key-seal-overlay.sql").read_text(),
]
S0, S1, BROWSER, C0, C1, SUBJECT = (
    "0" * 64, "1" * 64, "b" * 64, "c" * 64, "d" * 64, "a" * 64
)
ACTOR, E0, E1 = (
    "SYN_P112_ACTOR_OWNER_01", "SYN_P112_ROLE_BOOTSTRAP", "SYN_P112_ROLE_ADMIN_NEW"
)
OP_A, OP_O = "SYN_P112_OPERATION_ADMIN_01", "SYN_P112_OPERATION_OPEN_01"
ADMIN = {"displayName": "架空 管理者", "nameKana": "カクウ"}
OPENING = {"openingDate": "2028-02-29", "amountYen": 0}
K1, K2 = b"SYN_RECEIPT_K1_TEST_KEY_NONPRODUCTION" * 2, b"SYN_RECEIPT_K2_TEST_KEY_NONPRODUCTION" * 2
A1, A2 = b"SYN_AUDIT_A1_TEST_KEY_NONPRODUCTION" * 2, b"SYN_AUDIT_A2_TEST_KEY_NONPRODUCTION" * 2
AUTH = b"SYN_REAUTH_TEST_ONLY_NOT_A_REAL_AUTH_KEY" * 2
I1, I2, J1, J2 = "SYN_P112_INTENT_K1", "SYN_P112_INTENT_K2", "SYN_P112_AUDIT_A1", "SYN_P112_AUDIT_A2"
INTENT_RING = {
    I1: {"key": K1, "status": "verify_only"},
    I2: {"key": K2, "status": "active"},
}
AUDIT_RING = {
    J1: {"key": A1, "status": "verify_only"},
    J2: {"key": A2, "status": "active"},
}


def conn(db):
    c = sqlite3.connect(str(db), isolation_level=None, timeout=12)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    return c


def fresh(db):
    c = conn(db)
    c.execute("PRAGMA journal_mode=WAL")
    for schema in SCHEMAS:
        c.executescript(schema)
    c.execute("INSERT INTO p108_setup VALUES(1,'uninitialized',0,1)")
    c.execute("INSERT INTO p108_grants VALUES(?,?,?,?,1)",
              (SUBJECT, ACTOR, "bootstrap", E0))
    c.execute("INSERT INTO p108_registry_witness VALUES(?,?,?,?,1)",
              (SUBJECT, ACTOR, 1, E0))
    c.execute("INSERT INTO p108_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at)"
              " VALUES(?,?,?,?,?,?)",
              (S0, SUBJECT, ACTOR, BROWSER, C0, 2000))
    c.close()


def original_writer(db, opening=False, *, session=None, csrf=None, key=None):
    return writer.attempt(
        db, operation="setup.opening" if opening else "setup.admin",
        operation_id=OP_O if opening else OP_A,
        expected_generation=1 if opening else 0,
        payload=OPENING if opening else ADMIN,
        session_hash=session or (S1 if opening else S0),
        browser_hash=BROWSER, csrf_hash=csrf or (C1 if opening else C0),
        now=1000, fixture_hmac_key=key or (K2 if opening else K1),
        next_role_epoch=E1
    )


def fixture_seal(db, operation_id, intent_kid, audit_kid, audit_key):
    """Fixture-only NON-ATOMIC seeding; NOT a production writer or backfill."""
    c = conn(db)
    op = c.execute(
        "SELECT * FROM p108_setup_operations WHERE operation_id=?", (operation_id,)
    ).fetchone()
    receipt = c.execute(
        "SELECT * FROM p109_write_receipts WHERE operation_id=?", (operation_id,)
    ).fetchone()
    mac = verify._mac(
        audit_key, verify._seal_fields(op, receipt, intent_kid, audit_kid)
    )
    c.execute(
        "INSERT INTO p112_receipt_seals VALUES(?,?,?,?)",
        (operation_id, intent_kid, audit_kid, mac)
    )
    c.close()


def proof(db, session=S1, csrf=C1, issued_at=1000):
    c = conn(db)
    grant = c.execute(
        "SELECT subject_hash,actor_key,role_epoch FROM p108_grants"
    ).fetchone()
    c.close()
    return verify._mac(
        AUTH, verify._reauth_fields(session, BROWSER, csrf,
                                    grant["subject_hash"], grant["actor_key"],
                                    grant["role_epoch"], issued_at)
    )


def inspect(db, operation="setup.opening", opid=None, payload=None,
            session=S1, csrf=C1, now=1000, reauth_at=1000,
            reauth_proof=None, key=AUTH, intent_ring=None, audit_ring=None,
            browser=BROWSER):
    return verify.reconcile(
        db, operation=operation, operation_id=opid or (
            OP_A if operation == "setup.admin" else OP_O
        ), expected_generation=0 if operation == "setup.admin" else 1,
        payload=payload if payload is not None else (
            ADMIN if operation == "setup.admin" else OPENING
        ), session_hash=session, browser_hash=browser,
        csrf_hash=csrf, now=now, reauth_at=reauth_at,
        reauth_proof=reauth_proof if reauth_proof is not None else
        proof(db, session=session, csrf=csrf, issued_at=reauth_at),
        reauth_key=key,
        intent_keys=intent_ring if intent_ring is not None else INTENT_RING,
        audit_keys=audit_ring if audit_ring is not None else AUDIT_RING
    )


def snapshot(db):
    c = conn(db)
    tables = ("p108_setup", "p108_grants", "p108_sessions",
              "p108_registry_witness", "p108_setup_operations",
              "p109_write_receipts", "p109_admin_witness",
              "p109_opening_witness", "p112_receipt_seals")
    rows = tuple(tuple(tuple(x) for x in c.execute(
        "SELECT * FROM " + name + " ORDER BY rowid"
    ).fetchall()) for name in tables)
    c.close()
    return rows


with tempfile.TemporaryDirectory(prefix="phase112-SYN-only-") as temporary:
    root = Path(temporary)
    db = root / "fixture.sqlite"
    fresh(db)
    assert inspect(db) == verify.DENIED

    # Underlying older writer's synthetic CAS is used unchanged. Signing keys
    # differ between admin and opening. Every seal is added by TEST SCaffolding
    # AFTER its commit -- this is an explicit integration No-Go, not a migration.
    assert original_writer(db)["generation"] == 1
    fixture_seal(db, OP_A, I1, J1, A1)
    c = conn(db)
    c.execute("INSERT INTO p108_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at)"
              " VALUES(?,?,?,?,?,?)",
              (S1, SUBJECT, ACTOR, BROWSER, C1, 2000))
    c.close()
    assert original_writer(db, opening=True)["generation"] == 2
    fixture_seal(db, OP_O, I2, J2, A2)
    previous = snapshot(db)

    # Old K1 is verify-only, while new K2 is active. Historical receipts
    # remain immutable; the current session is admin, not revoked bootstrap.
    assert inspect(db) == verify.ACCEPTED
    assert inspect(db, operation="setup.admin") == verify.ACCEPTED
    assert inspect(db) == verify.ACCEPTED
    assert snapshot(db) == previous
    # Existing Phase111 writer still assumes one HMAC key for all history,
    # and cannot safely do an old-admin replay after mid-setup key rotation.
    # This is a documented STOP gate, not silently treated as a fix.
    try:
        original_writer(db, session=S1, csrf=C1, key=K1)
    except writer.OfflineNoGo:
        pass
    else:
        raise AssertionError("old writer unexpectedly supports mixed-key history")
    assert snapshot(db) == previous

    rejected = [
        dict(opid="SYN_P112_NEW_OPERATION_ID"),
        dict(payload={"openingDate": "2028-02-29", "amountYen": 1}),
        dict(operation="setup.admin", payload={"displayName": "別人",
                                              "nameKana": "カクウ"}),
        dict(session=S0, csrf=C0),
        dict(session="9" * 64, csrf=C1),
        dict(csrf=C0, reauth_proof=proof(db)),
        dict(browser="a" * 64),
        dict(now=1301, reauth_at=1000),
        dict(now=2000, reauth_at=1999),
        dict(reauth_proof="0" * 64),
        dict(key=b"SYN_WRONG_REAUTH_KEY" * 3),
    ]
    for args in rejected:
        assert inspect(db, **args) == verify.DENIED, args
    for kid, ringname in [(I1, "intent"), (I2, "intent"),
                          (J1, "audit"), (J2, "audit")]:
        ring = copy.deepcopy(INTENT_RING if ringname == "intent" else AUDIT_RING)
        ring[kid]["status"] = "revoked"
        args = {"intent_ring": ring} if ringname == "intent" else {"audit_ring": ring}
        assert inspect(db, **args) == verify.DENIED, kid
    twin_active = copy.deepcopy(INTENT_RING)
    twin_active[I1]["status"] = "active"
    assert inspect(db, intent_ring=twin_active) == verify.DENIED
    unknown_ring = copy.deepcopy(AUDIT_RING)
    del unknown_ring[J1]
    assert inspect(db, audit_ring=unknown_ring) == verify.DENIED
    assert snapshot(db) == previous

    c = conn(db)
    c.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    c.close()
    tampering = {
        "missing_seal": "DELETE FROM p112_receipt_seals WHERE operation_id='" + OP_A + "'",
        "unknown_kid": "UPDATE p112_receipt_seals SET intent_key_id='SYN_UNKNOWN_KEY' WHERE operation_id='" + OP_O + "'",
        "downgrade_kid": "UPDATE p112_receipt_seals SET intent_key_id='" + I1 + "' WHERE operation_id='" + OP_O + "'",
        "reassign_audit_kid": "UPDATE p112_receipt_seals SET audit_key_id='" + J1 + "' WHERE operation_id='" + OP_O + "'",
        "forged_seal": "UPDATE p112_receipt_seals SET seal_hmac=lower(hex(zeroblob(32))) WHERE operation_id='" + OP_O + "'",
        "wrong_receipt_mac": "UPDATE p109_write_receipts SET intent_hmac=lower(hex(zeroblob(32))) WHERE operation_id='" + OP_A + "'",
        "alter_opening": "UPDATE p109_opening_witness SET amount_yen=1",
        "missing_witness": "DELETE FROM p109_admin_witness",
        "audit_unknown": "UPDATE p108_setup_operations SET result='unknown' WHERE operation_id='" + OP_A + "'",
        "wrong_owner": "UPDATE p108_setup_operations SET owner_actor_key='SYN_CHANGED_OWNER' WHERE operation_id='" + OP_A + "'",
        "rev_mismatch": "UPDATE p108_setup SET revision=44; UPDATE p108_registry_witness SET setup_revision=44",
        "role_epoch_changed": "UPDATE p108_grants SET role_epoch='SYN_CHANGED_EPOCH'",
        "history_incomplete": "UPDATE p108_registry_witness SET history_complete=0",
    }
    for label, sql in tampering.items():
        clone = root / (label + ".sqlite")
        shutil.copyfile(db, clone)
        c = conn(clone)
        c.execute("PRAGMA foreign_keys=OFF")  # synthetic corruption injection
        c.executescript(sql)
        c.close()
        original = snapshot(clone)
        assert inspect(clone) == verify.DENIED, label
        assert inspect(clone, operation="setup.admin") == verify.DENIED, label
        assert snapshot(clone) == original, label
    content = (ROOT / "d1-staging/phase112/key-epoch-restart-readonly-offline.py").read_text()
    for forbidden in ("wrangler", "D1Database", "GAS_WEB_APP_URL",
                      "LINE_LOGIN_CHANNEL_ID", "SPREADSHEET_ID", "requests.post"):
        assert forbidden not in content

print("PHASE112_SYNTHETIC_K1_VERIFY_ONLY_K2_ACTIVE_RESTART_PASS")
print("PHASE112_SERVER_BOUND_REAUTH_CSRF_ROLE_EPOCH_PASS")
print("PHASE112_AUDIT_SEAL_TAMPER_REVOKED_KEY_NO_REPLAY_PASS")
print("PHASE112_LEGACY_WRITER_MIXED_KEY_NO_GO_CONFIRMED")
print("PHASE112_47_GAS_ONLY_AND_REAL_ENV_UNCHANGED")
