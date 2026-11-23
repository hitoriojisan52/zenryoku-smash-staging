#!/usr/bin/env python3
"""Phase113 synthetic atomic receipt-seal writer and rolled key audit regression."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
import copy
import shutil
import sqlite3
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[1]


def load(name, path):
    spec = spec_from_file_location(name, path)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


writer = load("p113", ROOT / "d1-staging/phase113/atomic-sealed-setup-writer-offline.py")
legacy = load("p109", ROOT / "d1-staging/phase109/atomic-setup-writer-offline.py")
reader = load("p112", ROOT / "d1-staging/phase112/key-epoch-restart-readonly-offline.py")
SCHEMAS = (
    (ROOT / "d1-staging/phase108/isolated-setup-readonly-schema-candidate.sql").read_text(),
    (ROOT / "d1-staging/phase109/isolated-setup-writer-overlay.sql").read_text(),
    (ROOT / "d1-staging/phase112/isolated-key-seal-overlay.sql").read_text(),
)
SUBJECT, ACTOR, BROWSER = "a" * 64, "SYN_P113_ACTOR_OWNER_01", "b" * 64
S0, S1, C0, C1 = "0" * 64, "1" * 64, "c" * 64, "d" * 64
E0, E1 = "SYN_P113_BOOTSTRAP_EPOCH", "SYN_P113_ADMIN_EPOCH_NEW"
I1, I2, I3 = "SYN_P113_INTENT_K1", "SYN_P113_INTENT_K2", "SYN_P113_INTENT_K3"
J1, J2, J3 = "SYN_P113_AUDIT_A1", "SYN_P113_AUDIT_A2", "SYN_P113_AUDIT_A3"
K1, K2, K3 = (
    b"PHASE113_INTENT_KEY_1_FAKE_ONLY_32" * 2,
    b"PHASE113_INTENT_KEY_2_FAKE_ONLY_32" * 2,
    b"PHASE113_INTENT_KEY_3_FAKE_ONLY_32" * 2,
)
A1, A2, A3 = (
    b"PHASE113_AUDIT_KEY_1_FAKE_ONLY_32" * 2,
    b"PHASE113_AUDIT_KEY_2_FAKE_ONLY_32" * 2,
    b"PHASE113_AUDIT_KEY_3_FAKE_ONLY_32" * 2,
)
AUTH = b"PHASE113_REAUTH_KEY_IS_PURE_SYNTHETIC" * 2
OP_A, OP_O = "SYN_P113_ADMIN_OPERATION_01", "SYN_P113_OPEN_OPERATION_01"
ADMIN = {"displayName": "架空 管理者", "nameKana": "カクウ"}
OPENING = {"openingDate": "2028-02-29", "amountYen": 0}
RING_1 = {I1: {"key": K1, "status": "active"}}
AUDIT_1 = {J1: {"key": A1, "status": "active"}}
RING_2 = {I1: {"key": K1, "status": "verify_only"},
          I2: {"key": K2, "status": "active"}}
AUDIT_2 = {J1: {"key": A1, "status": "verify_only"},
           J2: {"key": A2, "status": "active"}}


def conn(db):
    c = sqlite3.connect(str(db), timeout=10, isolation_level=None)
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
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at) "
              "VALUES(?,?,?,?,?,?)",
              (S0, SUBJECT, ACTOR, BROWSER, C0, 2000))
    c.close()


def session_admin(db):
    c = conn(db)
    c.execute("INSERT INTO p108_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at) "
              "VALUES(?,?,?,?,?,?)",
              (S1, SUBJECT, ACTOR, BROWSER, C1, 2000))
    c.close()


def evidence(db, *, session, csrf, reauth_at=1000):
    c = conn(db)
    row = c.execute("SELECT subject_hash,actor_key,role_epoch FROM p108_grants").fetchone()
    c.close()
    return reader._mac(
        AUTH, reader._reauth_fields(
            session, BROWSER, csrf, row["subject_hash"],
            row["actor_key"], row["role_epoch"], reauth_at
        )
    )


def invoke(db, *, opening=False, opid=None, session=None, csrf=None,
           fault_at=None, intent_id=None, audit_id=None,
           iring=None, aring=None, reauth_proof=None, payload=None):
    sess = session or (S1 if opening else S0)
    csrf = csrf or (C1 if opening else C0)
    keyring = iring if iring is not None else (RING_2 if opening else RING_1)
    audit = aring if aring is not None else (AUDIT_2 if opening else AUDIT_1)
    return writer.atomic_attempt(
        db, operation="setup.opening" if opening else "setup.admin",
        operation_id=opid or (OP_O if opening else OP_A),
        expected_generation=1 if opening else 0,
        payload=payload if payload is not None else (OPENING if opening else ADMIN),
        session_hash=sess, browser_hash=BROWSER, csrf_hash=csrf, now=1000,
        reauth_at=1000, reauth_proof=reauth_proof or evidence(db, session=sess, csrf=csrf),
        reauth_key=AUTH, intent_key_id=intent_id or (I2 if opening else I1),
        audit_key_id=audit_id or (J2 if opening else J1),
        intent_keys=keyring, audit_keys=audit,
        next_role_epoch=E1, fault_at=fault_at
    )


def snapshot(db):
    c = conn(db)
    tables = (
        "p108_setup", "p108_grants", "p108_sessions",
        "p108_registry_witness", "p108_setup_operations",
        "p109_write_receipts", "p109_admin_witness", "p109_opening_witness",
        "p112_receipt_seals"
    )
    value = tuple(tuple(tuple(x) for x in c.execute(
        "SELECT * FROM " + name + " ORDER BY rowid"
    ).fetchall()) for name in tables)
    c.close()
    return value


def denied(fn):
    try:
        fn()
    except legacy.OfflineNoGo:
        return
    raise AssertionError("expected synthetic fail closed")


with tempfile.TemporaryDirectory(prefix="SYN-phase113-only-") as tmp:
    root = Path(tmp)
    db = root / "all.sqlite"
    fresh(db)
    original = snapshot(db)
    for stage in ("after_state", "after_receipt", "after_business",
                  "after_witness", "after_seal"):
        denied(lambda fault=stage: invoke(db, fault_at=fault))
        assert snapshot(db) == original, stage
    assert invoke(db)["generation"] == 1
    c = conn(db)
    assert c.execute("SELECT count(*) FROM p112_receipt_seals").fetchone()[0] == 1
    c.close()
    session_admin(db)
    stage1 = snapshot(db)

    for stage in ("after_state", "after_receipt", "after_business",
                  "after_witness", "after_seal"):
        denied(lambda fault=stage: invoke(db, opening=True, fault_at=fault))
        assert snapshot(db) == stage1, stage
    assert invoke(db, opening=True)["generation"] == 2
    stable = snapshot(db)
    # Two distinct historical key epochs are valid for reauth-bound read and
    # ORIGINAL ID replay. Prior K1 MUST NOT sign another new operation.
    assert invoke(db, opening=True)["replayed"]
    assert invoke(db, opening=False, session=S1, csrf=C1, iring=RING_2,
                  aring=AUDIT_2)["replayed"]
    assert snapshot(db) == stable
    for operation, opid, payload in (
        ("setup.admin", OP_A, ADMIN), ("setup.opening", OP_O, OPENING)
    ):
        assert reader.reconcile(
            db, operation=operation, operation_id=opid,
            expected_generation=0 if operation == "setup.admin" else 1,
            payload=payload, session_hash=S1, browser_hash=BROWSER,
            csrf_hash=C1, now=1000, reauth_at=1000,
            reauth_proof=evidence(db, session=S1, csrf=C1),
            reauth_key=AUTH, intent_keys=RING_2, audit_keys=AUDIT_2
        ) == reader.ACCEPTED

    for fn in (
        lambda: invoke(db, opening=True, opid="SYN_P113_DIFFERENT_OPERATION"),
        lambda: invoke(db, opening=True, payload={"openingDate": "2028-02-29", "amountYen": 1}),
        lambda: invoke(db, opening=False, session=S0, csrf=C0, iring=RING_2, aring=AUDIT_2),
        lambda: invoke(db, opening=True, intent_id=I1),
        lambda: invoke(db, opening=True, reauth_proof="0" * 64),
    ):
        denied(fn)
    assert snapshot(db) == stable

    c = conn(db)
    c.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    c.close()
    corruptions = {
        "missing_seal": "DELETE FROM p112_receipt_seals WHERE operation_id='" + OP_A + "'",
        "bad_seal_mac": "UPDATE p112_receipt_seals SET seal_hmac=lower(hex(zeroblob(32))) WHERE operation_id='" + OP_O + "'",
        "changed_old_kid": "UPDATE p112_receipt_seals SET intent_key_id='" + I2 + "' WHERE operation_id='" + OP_A + "'",
        "bad_amount": "UPDATE p109_opening_witness SET amount_yen=1",
        "bad_owner": "UPDATE p109_write_receipts SET owner_actor_key='SYN_BAD_OWNER' WHERE operation_id='" + OP_A + "'",
        "unknown_audit": "UPDATE p108_setup_operations SET result='unknown' WHERE operation_id='" + OP_O + "'",
        "missing_admin": "DELETE FROM p109_admin_witness",
    }
    for name, sql in corruptions.items():
        clone = root / (name + ".sqlite")
        shutil.copyfile(db, clone)
        c = conn(clone)
        c.execute("PRAGMA foreign_keys=OFF")  # corruption injection only
        c.executescript(sql)
        c.close()
        baseline = snapshot(clone)
        denied(lambda file=clone: invoke(file, opening=True))
        denied(lambda file=clone: invoke(file, opening=False, session=S1,
                                       csrf=C1, iring=RING_2, aring=AUDIT_2))
        assert snapshot(clone) == baseline, name

    revoked = copy.deepcopy(RING_2)
    revoked[I1]["status"] = "revoked"
    denied(lambda: invoke(db, opening=True, iring=revoked))
    assert snapshot(db) == stable

    # Eight competing initial writers: only one atomic receipt+seal wins.
    race = root / "race.sqlite"
    fresh(race)
    gate = threading.Barrier(8)
    def contender(i):
        gate.wait(timeout=10)
        try:
            return invoke(race, opid=f"SYN_P113_RACE_{i:04d}_ADMIN")
        except legacy.OfflineNoGo:
            return None
    with ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(contender, range(8)))
    assert sum(x is not None for x in outcomes) == 1
    c = conn(race)
    assert c.execute("SELECT count(*) FROM p108_setup_operations").fetchone()[0] == 1
    assert c.execute("SELECT count(*) FROM p109_write_receipts").fetchone()[0] == 1
    assert c.execute("SELECT count(*) FROM p109_admin_witness").fetchone()[0] == 1
    assert c.execute("SELECT count(*) FROM p112_receipt_seals").fetchone()[0] == 1
    assert c.execute("SELECT generation FROM p108_setup").fetchone()[0] == 1
    c.close()

    # Remaining real-world boundaries must stay absent from test-only adapter.
    text = (ROOT / "d1-staging/phase113/atomic-sealed-setup-writer-offline.py").read_text()
    for token in ("wrangler", "D1Database", "GAS_WEB_APP_URL",
                  "LINE_LOGIN_CHANNEL_ID", "SPREADSHEET_ID"):
        assert token not in text

print("PHASE113_SYNTHETIC_SAME_TRANSACTION_SEAL_RECEIPT_WITNESS_PASS")
print("PHASE113_AFTER_SEAL_FAULT_FULL_ROLLBACK_PASS")
print("PHASE113_KEY_ROTATION_OLD_OPERATION_REPLAY_AND_REAUTH_PASS")
print("PHASE113_EIGHT_CONCURRENT_BOOTSTRAP_WRITERS_ONE_WIN_PASS")
print("PHASE113_REAL_D1_LINE_GAS_AND_47_API_UNTOUCHED_PASS")
