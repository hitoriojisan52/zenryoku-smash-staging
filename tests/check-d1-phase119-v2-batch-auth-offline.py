#!/usr/bin/env python3
"""Phase119 100% synthetic disposable SQLite, no Cloudflare/LINE/data access."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import hmac
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def load(name, relative):
    spec = spec_from_file_location(name, ROOT / relative)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


base = load("SYN_p119_base", "d1-staging/phase116/privacy-intent-commitment-offline.py")
reader = load("SYN_p119_reader", "d1-staging/phase117/v2-restart-receipt-readonly-offline.py")
maker = load("SYN_p119_plan", "d1-staging/phase119/v2-batch-auth-audit-plan-offline.py")

P117_SQL = (ROOT / "d1-staging/phase117/isolated-restart-reauth-overlay.sql").read_text()
P119_SQL = (ROOT / "d1-staging/phase119/isolated-v2-batch-barrier-overlay.sql").read_text()

SUBJECT, ACTOR = "a"*64, "SYN_P119_OWNER_ACTOR_001"
S0, S1 = "0"*64, "1"*64
B0, B1, C0, C1 = "b"*64, "d"*64, "c"*64, "e"*64
E0, E1 = "SYN_P119_BOOTSTRAP_EPOCH_001", "SYN_P119_ADMIN_EPOCH_002"
O0, O1 = "SYN_P119_ADMIN_OPERATION_001", "SYN_P119_OPENING_OPERATION_02"
K1, K2 = "SYN_P119_KEY_EPOCH_OLD_001", "SYN_P119_KEY_EPOCH_NEW_002"
ADMIN = {"displayName": "架空の管理者名", "nameKana": "カクウ"}
OPENING = {"openingDate": "2028-02-29", "amountYen": 0}
REAUTH = b"SYN_P119_FAKE_OFFLINE_ONLY_AUTH_KEY" * 2

KEYS = {
    "commitment": (bytes([1])*32, bytes([2])*32),
    "receipt": (bytes([3])*32, bytes([4])*32),
    "audit": (bytes([5])*32, bytes([6])*32)
}


def rings(stage):
    return {
        typ: {
            K1: {"status":"active" if stage == 0 else "verify_only",
                 "key": keys[0]},
            **({K2: {"status":"active","key":keys[1]}} if stage else {})
        }
        for typ, keys in KEYS.items()
    }


def db(path):
    return base._db(path)


def fresh(path):
    base.init(path,SUBJECT,ACTOR)
    c = db(path)
    try:
        c.executescript(P117_SQL)
        c.executescript(P119_SQL)
        c.execute("INSERT INTO p117_auth_grants VALUES(?,?,?,?,1)",
                  (SUBJECT,ACTOR,"bootstrap",E0))
        c.execute(
            "INSERT INTO p117_auth_sessions VALUES(?,?,?,?,?,?,NULL)",
            (S0,SUBJECT,ACTOR,B0,C0,2100)
        )
    finally:
        c.close()


TABLES = ("p116_state","p116_commitments","p116_audit",
          "p117_auth_grants","p117_auth_sessions","p119_barriers")


def snap(path):
    c = db(path)
    try:
        return tuple(tuple(sorted(tuple(row) for row in c.execute(
            "SELECT * FROM " + table
        ))) for table in TABLES)
    finally:
        c.close()


def signed(stage, opid_override=None):
    op = "setup.admin" if stage == 0 else "setup.opening"
    opid = opid_override or (O0 if stage == 0 else O1)
    payload = ADMIN if stage == 0 else OPENING
    which = 0 if stage == 0 else 1
    kid = K1 if stage == 0 else K2
    commitment = base.sign(KEYS["commitment"][which], [
        base.VERSION,"payload-commitment",op,opid,stage,payload
    ])
    receipt = base.sign(KEYS["receipt"][which], [
        base.VERSION,"receipt",op,opid,stage,commitment,kid
    ])
    seal = base.sign(KEYS["audit"][which], [
        base.VERSION,"audit",opid,SUBJECT,ACTOR,op,stage,receipt,kid,kid
    ])
    return commitment,receipt,seal


def context(stage, opid_override=None):
    commitment,receipt,seal = signed(stage, opid_override)
    c = {
        "operation":"setup.admin" if stage == 0 else "setup.opening",
        "operationId":opid_override or (O0 if stage == 0 else O1),
        "expectedGeneration":stage,"subjectHash":SUBJECT,
        "actorKey":ACTOR,"sessionHash":S0 if stage == 0 else S1,
        "browserHash":B0 if stage == 0 else B1,
        "csrfHash":C0 if stage == 0 else C1,
        "roleEpoch":E0 if stage == 0 else E1,"now":1000,
        "commitmentMac":commitment,"commitmentKeyId":K1 if stage == 0 else K2,
        "receiptMac":receipt,"receiptKeyId":K1 if stage == 0 else K2,
        "sealMac":seal,"auditKeyId":K1 if stage == 0 else K2
    }
    if stage == 0:
        c.update({
            "nextRoleEpoch":E1,"nextSessionHash":S1,
            "nextBrowserHash":B1,"nextCsrfHash":C1,"nextExpiresAt":2400
        })
    else:
        prev_comm,prev_receipt,prev_seal = signed(0)
        c.update({
            "previousOperationId":O0,
            "previousCommitmentMac":prev_comm,
            "previousReceiptMac":prev_receipt,
            "previousSealMac":prev_seal
        })
    return c


def execute(path, steps, fail_at=None):
    """Model all steps in one SQLite tx; NOT a native Cloudflare D1 test."""
    c = db(path)
    try:
        c.execute("BEGIN IMMEDIATE")
        for step in steps:
            assert set(step)=={"tag","sql","params"}
            c.execute(step["sql"],step["params"])
            if step["tag"]==fail_at:
                raise sqlite3.IntegrityError("SYN_P119_INJECTED_FAULT")
        c.commit()
        return True
    except sqlite3.DatabaseError:
        c.rollback()
        return False
    finally:
        c.close()


def verify_v2(path, stage):
    c = db(path)
    try:
        assert base.history_check(c,rings(stage),SUBJECT,ACTOR)["generation"] == stage+1
    finally:
        c.close()


def read_result(path, operation, opid, payload, *, old=False):
    session,browser,csrf,epoch = (
        (S0,B0,C0,E0) if old else (S1,B1,C1,E1)
    )
    proof = reader.reauth_fixture_proof(
        REAUTH,session_hash=session,browser_hash=browser,
        csrf_hash=csrf,subject=SUBJECT,actor=ACTOR,role_epoch=epoch,
        issued_at=1000
    )
    return reader.reconcile(
        path,operation=operation,operation_id=opid,payload=payload,
        session_hash=session,browser_hash=browser,csrf_hash=csrf,
        now=1000,reauth_at=1000,proof=proof,reauth_key=REAUTH,
        rings=rings(1)
    )


def p119_overlay_readonly(path, operation, opid, payload, *, old=False):
    """Synthetic READ ONLY view of the EXACT six-table Phase119 overlay.

    Existing Phase117's strict five-table allowlist MUST remain unchanged.
    This is not a production or fully authenticated reauth implementation.
    """
    c = sqlite3.connect(Path(path).resolve().as_uri()+"?mode=ro",
                        uri=True, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA query_only=ON")
    try:
        c.execute("BEGIN")
        tables = {r["name"] for r in c.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        )}
        if tables != set(TABLES) or (
            c.execute("PRAGMA quick_check").fetchone()[0] != "ok"
        ) or c.execute("PRAGMA foreign_key_check").fetchone():
            return dict(reader.DENIED)
        state = base.history_check(c,rings(1),SUBJECT,ACTOR)
        stage = 0 if operation == "setup.admin" else 1
        if base._validate(operation,opid,payload) != stage or (
            state["generation"] < stage+1
        ):
            return dict(reader.DENIED)
        grants = c.execute("SELECT * FROM p117_auth_grants").fetchall()
        sessions = c.execute("SELECT * FROM p117_auth_sessions").fetchall()
        requested = S0 if old else S1
        expected_browser = B0 if old else B1
        expected_csrf = C0 if old else C1
        expected_epoch = E0 if old else E1
        if len(grants) != 1 or grants[0]["role"] != "admin" or (
            grants[0]["subject_hash"] != SUBJECT or grants[0]["actor_key"] != ACTOR
            or grants[0]["active"] != 1 or grants[0]["role_epoch"] != E1
        ) or len(sessions) != 2 or sum(
            s["revoked_at"] is None for s in sessions
        ) != 1:
            return dict(reader.DENIED)
        current = [s for s in sessions if s["session_hash"] == requested]
        if len(current) != 1 or current[0]["revoked_at"] is not None or (
            current[0]["browser_hash"] != expected_browser or
            current[0]["csrf_hash"] != expected_csrf or
            current[0]["subject_hash"] != SUBJECT or
            current[0]["actor_key"] != ACTOR or
            current[0]["expires_at"] <= 1000 or expected_epoch != E1
        ):
            return dict(reader.DENIED)
        proof = reader.reauth_fixture_proof(
            REAUTH, session_hash=requested,browser_hash=expected_browser,
            csrf_hash=expected_csrf,subject=SUBJECT,actor=ACTOR,
            role_epoch=expected_epoch,issued_at=1000
        )
        live_proof = reader.reauth_fixture_proof(
            REAUTH,session_hash=current[0]["session_hash"],
            browser_hash=current[0]["browser_hash"],
            csrf_hash=current[0]["csrf_hash"],subject=SUBJECT,actor=ACTOR,
            role_epoch=grants[0]["role_epoch"],issued_at=1000
        )
        if not hmac.compare_digest(proof,live_proof):
            return dict(reader.DENIED)
        record = c.execute(
            "SELECT * FROM p116_commitments WHERE operation_id=?", (opid,)
        ).fetchone()
        audit = c.execute(
            "SELECT result FROM p116_audit WHERE operation_id=?", (opid,)
        ).fetchone()
        if record is None or audit is None or audit["result"]!="committed" or (
            record["operation"] != operation or
            record["expected_generation"] != stage or
            record["subject_hash"] != SUBJECT or record["actor_key"] != ACTOR
        ):
            return dict(reader.DENIED)
        _, key = base._ring(rings(1)["commitment"],
                            kid=record["commitment_key_id"])
        expected = base.sign(key,[
            base.VERSION,"payload-commitment",operation,opid,stage,payload
        ])
        if not hmac.compare_digest(expected,record["commitment_mac"]):
            return dict(reader.DENIED)
        actual = {r["step"] for r in c.execute(
            "SELECT step FROM p119_barriers WHERE operation_id=? "
            "AND changed=1", (opid,)
        )}
        required = {"preflight","final"}
        for tag in (("state","commitment","audit","grant",
                     "revoke_session","new_session") if stage==0 else
                    ("state","commitment","audit")):
            # p119_barriers stores the DML tag as the CHECK witness,
            # NOT an additional row named barrier_<tag>.
            required.add(tag)
        if actual != required or c.execute(
            "SELECT COUNT(*) FROM p119_barriers WHERE operation_id=?",
            (opid,)
        ).fetchone()[0] != len(required):
            return dict(reader.DENIED)
        c.rollback()
        return dict(reader.COMMITTED)
    except (sqlite3.Error, base.NoGo, ValueError, KeyError, TypeError):
        return dict(reader.DENIED)
    finally:
        c.close()


def rejected_plan(c):
    try:
        maker.build_plan(c)
    except maker.NoGo:
        return
    raise AssertionError("unsafe plan context allowed")


def assert_tags(plan, stage):
    tags = [s["tag"] for s in plan]
    mutated = ("state","commitment","audit") + (
        ("grant","revoke_session","new_session") if stage == 0 else ()
    )
    expected = ["preflight"]
    for tag in mutated:
        expected += [tag,"barrier_"+tag]
    expected += ["final"]
    assert tags == expected,(tags,expected)
    for index,tag in enumerate(tags):
        if tag in mutated:
            assert tags[index+1] == "barrier_"+tag
            assert "changes()" in plan[index+1]["sql"]
    assert not any("wrangler" in s["sql"].lower() for s in plan)


with tempfile.TemporaryDirectory(prefix="SYN-p116-p119-") as tmp:
    path = Path(tmp) / "SYN-p116.sqlite"
    fresh(path)
    baseline = snap(path)
    admin = maker.build_plan(context(0))
    assert_tags(admin,0)

    for k,v in (
        ("sessionHash","9"*64),("browserHash","f"*64),
        ("csrfHash","8"*64),("roleEpoch","SYN_P119_WRONG_EPOCH"),
        ("now",2101),("expectedGeneration",1)
    ):
        changed = {**context(0), k:v}
        if k=="expectedGeneration":
            rejected_plan(changed)
        else:
            assert not execute(path,maker.build_plan(changed)),k
        assert snap(path)==baseline,k

    for change in (
        {"nextRoleEpoch":E0},
        {"nextSessionHash":S0}, {"nextCsrfHash":C0},
        {"nextExpiresAt":1000}, {"operationId":"broken"},
        {"rawDisplayName":"DO_NOT_LOG"}, {"sealMac":"not-a-mac"}
    ):
        rejected_plan({**context(0),**change})
        assert snap(path)==baseline

    for step in admin:
        assert not execute(path,admin,fail_at=step["tag"]),step["tag"]
        assert snap(path)==baseline,step["tag"]

    # Explicit SQLite RAISE(IGNORE) turns a write into a silent 0-row success.
    # The immediate changes() CHECK barrier must abort the ENTIRE transaction.
    for table, action, name in (
        ("p116_state","UPDATE","state"),
        ("p116_commitments","INSERT","commitment"),
        ("p116_audit","INSERT","audit"),
        ("p117_auth_grants","UPDATE","grant"),
        ("p117_auth_sessions","UPDATE","revoke_session"),
        ("p117_auth_sessions","INSERT","new_session")
    ):
        c=db(path)
        tr="p119_ignore_"+name
        c.execute(
            f"CREATE TRIGGER {tr} BEFORE {action} ON {table} "
            "BEGIN SELECT RAISE(IGNORE); END"
        )
        c.close()
        assert not execute(path,admin),name
        assert snap(path)==baseline,name
        c=db(path)
        c.execute(f"DROP TRIGGER {tr}")
        c.close()

    assert execute(path,admin)
    verify_v2(path,0)
    committed_admin=snap(path)
    assert len(committed_admin[1])==len(committed_admin[2])==1
    assert committed_admin[3][0][2]=="admin"
    sessions={x[0]:x for x in committed_admin[4]}
    assert sessions[S0][6]==1000 and sessions[S1][6] is None
    assert not execute(path,admin)  # Never replay POST after lost response.
    assert snap(path)==committed_admin
    # Existing Phase117 must fail-closed on the new six-table schema.
    assert read_result(path,"setup.admin",O0,ADMIN)==reader.DENIED
    assert p119_overlay_readonly(path,"setup.admin",O0,ADMIN,old=True)==reader.DENIED
    assert p119_overlay_readonly(path,"setup.admin",O0,ADMIN)==reader.COMMITTED
    # The exact overlay witness is mandatory: no permissive reader fallback.
    c=db(path)
    c.execute("DELETE FROM p119_barriers WHERE operation_id=? AND step='grant'",
              (O0,))
    c.close()
    assert p119_overlay_readonly(path,"setup.admin",O0,ADMIN)==reader.DENIED
    c=db(path)
    c.execute("INSERT INTO p119_barriers VALUES(?, 'grant', 1)",(O0,))
    c.close()
    assert p119_overlay_readonly(path,"setup.admin",O0,ADMIN)==reader.COMMITTED
    assert ADMIN["displayName"] not in json.dumps(committed_admin,ensure_ascii=False)
    assert ADMIN["nameKana"] not in json.dumps(committed_admin,ensure_ascii=False)

    opening=maker.build_plan(context(1))
    assert_tags(opening,1)
    for step in opening:
        assert not execute(path,opening,fail_at=step["tag"]),step["tag"]
        assert snap(path)==committed_admin

    for change in (
        {"previousCommitmentMac":"0"*64},
        {"previousReceiptMac":"0"*64},
        {"previousSealMac":"0"*64},
        {"previousOperationId":"SYN_P119_WRONG_OPERATION"},
        {"sessionHash":S0},
        {"csrfHash":C0},
        {"roleEpoch":E0},
        {"now":2401},
    ):
        assert not execute(path,maker.build_plan({**context(1),**change})),change
        assert snap(path)==committed_admin,change

    assert execute(path,opening)
    verify_v2(path,1)
    committed_opening=snap(path)
    assert len(committed_opening[1])==len(committed_opening[2])==2
    assert len(committed_opening[4])==2
    assert not execute(path,opening)
    assert read_result(path,"setup.opening",O1,OPENING)==reader.DENIED
    assert p119_overlay_readonly(path,"setup.opening",O1,OPENING)==reader.COMMITTED
    assert p119_overlay_readonly(
        path,"setup.opening",O1,{"openingDate":"2028-03-01","amountYen":0}
    )==reader.DENIED
    assert p119_overlay_readonly(path,"setup.admin",O0,ADMIN)==reader.COMMITTED
    assert snap(path)==committed_opening

# CAS race: all workers must use one db file, BEGIN IMMEDIATE and distinct IDs.
with tempfile.TemporaryDirectory(prefix="SYN-p116-p119-") as tmp:
    path=Path(tmp)/"SYN-p116.sqlite"
    fresh(path)
    def race(i):
        args=context(0, opid_override=f"SYN_P119_RACE_ADMIN_{i:03d}")
        return execute(path,maker.build_plan(args))
    with ThreadPoolExecutor(max_workers=8) as pool:
        winners=list(pool.map(race,range(8)))
    assert sum(winners)==1,winners
    s=snap(path)
    assert s[0][0][1]==1 and len(s[1])==len(s[2])==1
    assert s[3][0][2]=="admin"
    assert len(s[4])==2

print("SYN_PHASE119_PASS: v2 state/auth/session/receipt/audit SQL batch-shaped plan")
print("SYN_PHASE119_PASS: all fault boundaries rolled back; silent 0-row DML rejected")
print("SYN_PHASE119_PASS: original operation READ ONLY and 8 concurrent local CAS one winner")
print("SYN_PHASE119_NO_GO: untrusted signer, real Cloudflare D1 batch/LINE/OIDC untested")
