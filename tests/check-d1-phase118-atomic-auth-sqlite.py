#!/usr/bin/env python3
"""Phase118 100% disposable local SQLite: v2 admin/auth/session/audit single tx."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def load(name, path):
    spec = spec_from_file_location(name, path)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


base = load("synthetic_p118_base",
            ROOT / "d1-staging/phase116/privacy-intent-commitment-offline.py")
auth = load("synthetic_p118_auth",
            ROOT / "d1-staging/phase117/v2-restart-receipt-readonly-offline.py")
writer = load("synthetic_p118_atomic",
              ROOT / "d1-staging/phase118/atomic-authorized-v2-writer-offline.py")
OVERLAY = (ROOT / "d1-staging/phase117/isolated-restart-reauth-overlay.sql").read_text()

SUBJECT = "a" * 64
ACTOR = "SYN_P118_OWNER_ACTOR_001"
S0, S1 = "0" * 64, "1" * 64
B0, B1 = "b" * 64, "d" * 64
C0, C1 = "c" * 64, "e" * 64
E0, E1 = "SYN_P118_BOOTSTRAP_EPOCH_001", "SYN_P118_ADMIN_EPOCH_002"
OP_A, OP_O = "SYN_P118_ADMIN_OPERATION_001", "SYN_P118_OPENING_OPERATION_02"
K1, K2 = "SYN_P118_OLD_KEY_001", "SYN_P118_NEW_KEY_002"
ADMIN = {"displayName": "架空管理者と秘密の名前", "nameKana": "カクウヒミツ"}
OPENING = {"openingDate": "2028-02-29", "amountYen": 0}
REAUTH = b"PHASE118_REAUTH_FAKE_ONLY_NO_REAL_SECRETS" * 2
NEW = {"sessionHash": S1, "browserHash": B1, "csrfHash": C1,
       "expiresAt": 2400}


def ring(old, new=False, seed=1):
    return {
        **{K1: {"status": old, "key": bytes([seed]) * 32}},
        **({K2: {"status": "active", "key": bytes([seed+1]) * 32}} if new else {})
    }


def rings0():
    return {
        "commitment": ring("active", seed=1),
        "receipt": ring("active", seed=3),
        "audit": ring("active", seed=5),
    }


def rings1():
    return {
        "commitment": ring("verify_only", True, seed=1),
        "receipt": ring("verify_only", True, seed=3),
        "audit": ring("verify_only", True, seed=5),
    }


def connect(path):
    c = base._db(path)
    c.execute("PRAGMA foreign_keys=ON")
    return c


def fresh(path):
    base.init(path, SUBJECT, ACTOR)
    c = connect(path)
    c.executescript(OVERLAY)
    c.execute("INSERT INTO p117_auth_grants VALUES(?,?,?,?,1)",
              (SUBJECT, ACTOR, "bootstrap", E0))
    c.execute(
        "INSERT INTO p117_auth_sessions VALUES(?,?,?,?,?,?,NULL)",
        (S0, SUBJECT, ACTOR, B0, C0, 2100)
    )
    c.close()


def snap(path):
    c = connect(path)
    try:
        names = ("p116_state","p116_commitments","p116_audit",
                 "p117_auth_grants","p117_auth_sessions")
        return tuple(tuple(sorted(tuple(x) for x in c.execute(
            "SELECT * FROM " + name
        ))) for name in names)
    finally:
        c.close()


def proof(stage, at=1000, session=None, csrf=None, browser=None, epoch=None):
    return auth.reauth_fixture_proof(
        REAUTH,
        session_hash=session or (S0 if stage == 0 else S1),
        browser_hash=browser or (B0 if stage == 0 else B1),
        csrf_hash=csrf or (C0 if stage == 0 else C1),
        subject=SUBJECT, actor=ACTOR,
        role_epoch=epoch or (E0 if stage == 0 else E1),
        issued_at=at
    )


def params(stage):
    kw = {
        "operation": "setup.admin" if stage == 0 else "setup.opening",
        "operation_id": OP_A if stage == 0 else OP_O,
        "payload": ADMIN if stage == 0 else OPENING,
        "subject": SUBJECT, "actor": ACTOR,
        "rings": rings0() if stage == 0 else rings1(),
        "session_hash": S0 if stage == 0 else S1,
        "browser_hash": B0 if stage == 0 else B1,
        "csrf_hash": C0 if stage == 0 else C1,
        "now": 1000, "reauth_at": 1000,
        "proof": proof(stage), "reauth_key": REAUTH,
        "current_role_epoch": E0 if stage == 0 else E1
    }
    if stage == 0:
        kw.update(next_role_epoch=E1, next_admin_session=NEW.copy())
    return kw


def attempt(path, stage, **changes):
    return writer.atomic_attempt(path, **{**params(stage), **changes})


def rejected(fn):
    try:
        fn()
    except (writer.NoGo, base.NoGo):
        # Imported fixture modules may each own a distinct NoGo type. The
        # direct legacy writer guard must also reject partial hook pairs.
        return
    raise AssertionError("unsafe synthetic write was permitted")


def read_result(path, operation, opid, payload, stage):
    return auth.reconcile(
        path, operation=operation, operation_id=opid, payload=payload,
        session_hash=S1 if stage == 1 else S0,
        browser_hash=B1 if stage == 1 else B0,
        csrf_hash=C1 if stage == 1 else C0,
        now=1000, reauth_at=1000, proof=proof(stage),
        reauth_key=REAUTH, rings=rings1()
    )


with tempfile.TemporaryDirectory(prefix="SYN-p116-p118-") as work:
    path = Path(work) / "SYN-p116.sqlite"
    fresh(path)
    baseline = snap(path)

    # A single hook would bypass either auth validation or auth-state
    # transition. Neither is a valid mode, while both None is Phase116 legacy.
    for hook_override in (
        {"_preflight": lambda *args: None},
        {"_before_commit": lambda *args: None},
        {"_preflight": lambda *args: None, "_before_commit": 1},
    ):
        rejected(lambda kw=hook_override: base.attempt(
            path,operation="setup.admin",operation_id=OP_A,
            payload=ADMIN,subject=SUBJECT,actor=ACTOR,rings=rings0(),
            **kw
        ))
        assert snap(path) == baseline

    # Previous writer fault injection + new role/session atomic fault points.
    for fault in (
        "after_state", "after_commitment", "after_audit", "before_commit",
        "after_grant", "after_revoke", "after_new_session", "after_auth"
    ):
        rejected(lambda: attempt(path, 0, fault_at=fault))
        assert snap(path) == baseline, fault

    bad = [
        {"session_hash":"9"*64},
        {"browser_hash":"f"*64},
        {"csrf_hash":"8"*64},
        {"current_role_epoch":"SYN_P118_WRONG_EPOCH"},
        {"proof":"0"*64},
        {"reauth_at":699},
        {"reauth_at":1001},
        {"now":2101},
        {"next_role_epoch":E0},
        {"next_admin_session":{**NEW,"sessionHash":S0}},
        {"next_admin_session":{**NEW,"csrfHash":C0}},
        {"next_admin_session":{**NEW,"expiresAt":1000}},
        {"rings":{**rings0(),"audit":{K1:{"status":"revoked","key":b"x"*32}}}},
        {"payload":{"displayName":"", "nameKana":"カクウ"}},
        {"operation_id":"invalid"}
    ]
    for changes in bad:
        rejected(lambda: attempt(path, 0, **changes))
        assert snap(path) == baseline, changes

    # Entire v2 receipt+audit and bootstrap->admin role, revoke S0 and issue S1
    # must be one committed transaction, with no transient admin sans witness.
    assert attempt(path, 0)["generation"] == 1
    after_admin = snap(path)
    assert after_admin[0][0][1] == 1
    assert len(after_admin[1]) == len(after_admin[2]) == 1
    assert after_admin[3][0][2] == "admin"
    assert after_admin[3][0][3] == E1
    assert len(after_admin[4]) == 2
    sessions = {row[0]:row for row in after_admin[4]}
    assert sessions[S0][6] == 1000
    assert sessions[S1][6] is None
    assert ADMIN["displayName"] not in json.dumps(after_admin,ensure_ascii=False)
    assert ADMIN["nameKana"] not in json.dumps(after_admin,ensure_ascii=False)
    assert read_result(path,"setup.admin",OP_A,ADMIN,0) == auth.DENIED
    assert read_result(path,"setup.admin",OP_A,ADMIN,1) == auth.COMMITTED

    # No second admin/old bootstrap session reuse or arbitrary new operation.
    rejected(lambda:attempt(path,0,operation_id="SYN_P118_EXTRA_ADMIN_ID"))
    rejected(lambda:attempt(path,1,session_hash=S0,browser_hash=B0,
                             csrf_hash=C0,proof=proof(0),
                             current_role_epoch=E0))
    rejected(lambda:attempt(path,1,proof=proof(0)))
    rejected(lambda:attempt(path,1,proof="0"*64))
    assert snap(path)==after_admin

    for fault in ("after_state","after_commitment","after_audit",
                  "before_commit","after_auth"):
        rejected(lambda:attempt(path,1,fault_at=fault))
        assert snap(path)==after_admin,fault

    # Key generation moves to K2. Old K1 verify_only can validate the admin
    # witness, but cannot sign new operations; revoked K1 blocks all writes.
    wrong = rings1()
    wrong["commitment"][K1]["status"]="revoked"
    rejected(lambda:attempt(path,1,rings=wrong))
    wrong = rings1()
    wrong["receipt"][K1]["status"]="active"
    rejected(lambda:attempt(path,1,rings=wrong))
    assert snap(path)==after_admin

    c = connect(path)
    old = c.execute("SELECT receipt_mac FROM p116_commitments "
                    "WHERE operation_id=?",(OP_A,)).fetchone()[0]
    c.execute("UPDATE p116_commitments SET receipt_mac=? "
              "WHERE operation_id=?",("0"*64,OP_A))
    c.close()
    damaged = snap(path)
    rejected(lambda:attempt(path,1))
    assert snap(path)==damaged
    c=connect(path)
    c.execute("UPDATE p116_commitments SET receipt_mac=? "
              "WHERE operation_id=?",(old,OP_A))
    c.close()
    assert snap(path)==after_admin

    assert attempt(path,1)["generation"]==2
    after_open=snap(path)
    assert len(after_open[1])==len(after_open[2])==2
    assert len(after_open[4])==2
    assert read_result(path,"setup.opening",OP_O,OPENING,1)==auth.COMMITTED
    assert read_result(path,"setup.admin",OP_A,ADMIN,1)==auth.COMMITTED
    assert snap(path)==after_open

# Real SQLite BEGIN IMMEDIATE writer races must not create 2 admin receipts.
with tempfile.TemporaryDirectory(prefix="SYN-p116-p118-") as work:
    path=Path(work)/"SYN-p116.sqlite"
    fresh(path)
    def worker(i):
        try:
            attempt(path,0,operation_id=f"SYN_P118_PARALLEL_ADMIN_{i:03d}")
            return True
        except writer.NoGo:
            return False
    with ThreadPoolExecutor(max_workers=8) as pool:
        successes=list(pool.map(worker,range(8)))
    assert sum(successes)==1,successes
    rows=snap(path)
    assert rows[0][0][1]==1 and len(rows[1])==len(rows[2])==1
    assert rows[3][0][2]=="admin"
    sess={row[0]:row for row in rows[4]}
    assert sess[S0][6]==1000 and sess[S1][6] is None

print("SYN_PHASE118_PASS: atomic admin grant/old session revocation/new session/receipt/seal")
print("SYN_PHASE118_PASS: original p116 unchanged default, rollback + audit + key epoch")
print("SYN_PHASE118_PASS: lost response READ ONLY same operation ID, stale bootstrap denied")
print("SYN_PHASE118_PASS: 8 simultaneous writers 1 winner; Cloudflare/LINE untouched")
