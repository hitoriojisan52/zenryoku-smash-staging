#!/usr/bin/env python3
"""Phase120 completely fictional SQLite authority/HMAC/snapshot/CAS regression.

No real person, secret, Cloudflare, LINE, Worker, receipt or business data.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]


def load(name, path):
    spec = spec_from_file_location(name, ROOT / path)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


auth = load("SYN_p120_auth","d1-staging/phase120/trusted-v2-snapshot-offline.py")
old_reader = load("SYN_p120_p117","d1-staging/phase117/v2-restart-receipt-readonly-offline.py")
base = auth.base

S, A = "a"*64, "SYN_P120_ACTOR_OWNER_001"
S0,S1,B0,B1,C0,C1 = "0"*64,"1"*64,"b"*64,"d"*64,"c"*64,"e"*64
E0,E1 = "SYN_P120_BOOTSTRAP_EPOCH","SYN_P120_ADMIN_EPOCH"
O0,O1 = "SYN_P120_ADMIN_OP_0001","SYN_P120_OPENING_OP_02"
K1,K2 = "SYN_P120_KEY_EPOCH_001","SYN_P120_KEY_EPOCH_002"
ADMIN = {"displayName":"架空のお名前 非公開","nameKana":"カクウ"}
OPEN = {"openingDate":"2028-02-29","amountYen":0}
FAKE_REAUTH_KEY = b"FICTIONAL_P120_NOT_FOR_LIVE_KEYS" * 2
FAKE_RINGS = {
    "commitment": (bytes([11])*32,bytes([12])*32),
    "receipt": (bytes([13])*32,bytes([14])*32),
    "audit": (bytes([15])*32,bytes([16])*32),
}


def rings(stage=0):
    return {
        kind: {
            K1: {"status":"active" if stage==0 else "verify_only",
                 "key":values[0]},
            **({K2:{"status":"active","key":values[1]}} if stage else {})
        }
        for kind,values in FAKE_RINGS.items()
    }


def client(stage=0, opid=None, payload=None):
    return {
        "operation":"setup.admin" if stage==0 else "setup.opening",
        "operationId":opid or (O0 if stage==0 else O1),
        "payload":payload if payload is not None else
        (ADMIN.copy() if stage==0 else OPEN.copy()),
    }


def trusted(stage=0, at=1000, reauth_at=1000):
    session, browser, csrf, epoch = (
        (S0,B0,C0,E0) if stage==0 else (S1,B1,C1,E1)
    )
    d = {
        "subjectHash":S,"actorKey":A,"sessionHash":session,
        "browserHash":browser,"csrfHash":csrf,"roleEpoch":epoch,
        "now":at,"reauthAt":reauth_at,
        "reauthProof":old_reader.reauth_fixture_proof(
            FAKE_REAUTH_KEY, session_hash=session,browser_hash=browser,
            csrf_hash=csrf,subject=S,actor=A,role_epoch=epoch,
            issued_at=reauth_at
        ),
    }
    if stage==0:
        d.update({
            "nextRoleEpoch":E1,"nextSessionHash":S1,
            "nextBrowserHash":B1,"nextCsrfHash":C1,"nextExpiresAt":2400
        })
    return d


P117 = (ROOT / "d1-staging/phase117/isolated-restart-reauth-overlay.sql").read_text()
P119 = (ROOT / "d1-staging/phase119/isolated-v2-batch-barrier-overlay.sql").read_text()
TABLES = ("p116_state","p116_commitments","p116_audit",
          "p117_auth_grants","p117_auth_sessions","p119_barriers")


def fresh(path):
    base.init(path,S,A)
    c = base._db(path)
    try:
        c.executescript(P117)
        c.executescript(P119)
        c.execute("INSERT INTO p117_auth_grants VALUES(?,?,?,?,1)",
                  (S,A,"bootstrap",E0))
        c.execute("INSERT INTO p117_auth_sessions VALUES(?,?,?,?,?,?,NULL)",
                  (S0,S,A,B0,C0,2100))
    finally:
        c.close()


def snap(path):
    c=base._db(path)
    try:
        return tuple(tuple(sorted(tuple(row) for row in c.execute(
            "SELECT * FROM "+table
        ))) for table in TABLES)
    finally:
        c.close()


def write(path, stage=0, intent=None, trust=None, keyrings=None,
          reauth=None, fault=None):
    return auth.atomic_attempt(
        path, intent=intent if intent is not None else client(stage),
        trusted=trust if trust is not None else trusted(stage),
        rings=keyrings if keyrings is not None else rings(stage),
        reauth_key=reauth if reauth is not None else FAKE_REAUTH_KEY,
        fault_after=fault,
    )


def read(path, stage=0, intent=None, trust=None, keyrings=None,
         reauth=None):
    return auth.readonly_reconcile(
        path,intent=intent if intent is not None else client(stage),
        trusted=trust if trust is not None else trusted(1),
        rings=keyrings if keyrings is not None else rings(1),
        reauth_key=reauth if reauth is not None else FAKE_REAUTH_KEY,
    )


def rejects(fn):
    try:
        fn()
    except auth.NoGo:
        return
    raise AssertionError("SYN_P120_INSECURE_WRITE_WAS_ALLOWED")


def changed_db(path, sql, args=()):
    c=base._db(path)
    try:
        c.execute(sql,args)
    finally:
        c.close()


with tempfile.TemporaryDirectory(prefix="SYN-p116-p120-") as root:
    path=Path(root)/"SYN-p116.sqlite"
    fresh(path)
    initial=snap(path)
    # Untrusted client must NEVER supply roles, IDs, audit values or cookies.
    for extra in ("subjectHash","actorKey","sessionHash","roleEpoch",
                  "receiptMac","csrfHash","reauthProof","amountYen"):
        rejects(lambda k=extra:write(path,intent={**client(),k:"attacker"}))
        assert snap(path)==initial,extra
    for modify in (
        {"operation":"evil"}, {"operationId":"short"},
        {"payload":{"displayName":"", "nameKana":"カクウ"}},
        {"payload":{"displayName":"仮","nameKana":"カ","role":"admin"}}
    ):
        rejects(lambda v=modify:write(path,intent={**client(),**v}))
        assert snap(path)==initial
    for invalid in (
        {"subjectHash":"f"*64}, {"actorKey":"SYN_P120_NOT_OWNER"},
        {"sessionHash":"9"*64}, {"browserHash":"f"*64},
        {"csrfHash":"8"*64}, {"roleEpoch":"SYN_P120_STALE_EPOCH"},
        {"reauthProof":"0"*64}, {"now":2101}, {"reauthAt":699},
        {"reauthAt":1001}, {"nextRoleEpoch":E0},
        {"nextSessionHash":S0}, {"nextCsrfHash":C0},
        {"nextExpiresAt":1000},
    ):
        rejects(lambda v=invalid:write(path,trust={**trusted(0),**v}))
        assert snap(path)==initial,invalid
    rejects(lambda:write(path,reauth=b"forged" * 8))
    assert snap(path)==initial

    # Fault on every SQL node, including every changes() CAS barrier.
    preview=base._db(path)
    try:
        plan0=auth.p119.build_plan(auth._signed_context(
            client(),trusted(0),rings(),0,preview
        ))
    finally:
        preview.close()
    for step in plan0:
        rejects(lambda tag=step["tag"]:write(path,fault=tag))
        assert snap(path)==initial,step["tag"]

    for table, action, name in (
        ("p116_state","UPDATE","state"),
        ("p116_commitments","INSERT","commitment"),
        ("p116_audit","INSERT","audit"),
        ("p117_auth_grants","UPDATE","grant"),
        ("p117_auth_sessions","UPDATE","revoke_session"),
        ("p117_auth_sessions","INSERT","new_session"),
    ):
        trigger="SYN_p120_ignore_"+name
        changed_db(path,f"CREATE TRIGGER {trigger} BEFORE {action} ON {table} "
                        "BEGIN SELECT RAISE(IGNORE); END")
        rejects(lambda:write(path))
        assert snap(path)==initial,name
        changed_db(path,f"DROP TRIGGER {trigger}")

    assert write(path)["generation"]==1
    admin_state=snap(path)
    assert len(admin_state[1])==len(admin_state[2])==1
    assert len(admin_state[5])==8
    assert admin_state[3][0][2]=="admin"
    ss={x[0]:x for x in admin_state[4]}
    assert ss[S0][6]==1000 and ss[S1][6] is None
    assert ADMIN["displayName"] not in json.dumps(admin_state,ensure_ascii=False)
    assert ADMIN["nameKana"] not in json.dumps(admin_state,ensure_ascii=False)

    # Phase117 must remain fail closed on Phase119/120's sixth table.
    proof=old_reader.reauth_fixture_proof(
        FAKE_REAUTH_KEY,session_hash=S1,browser_hash=B1,csrf_hash=C1,
        subject=S,actor=A,role_epoch=E1,issued_at=1000
    )
    assert old_reader.reconcile(
        path,operation="setup.admin",operation_id=O0,payload=ADMIN,
        session_hash=S1,browser_hash=B1,csrf_hash=C1,now=1000,reauth_at=1000,
        proof=proof,reauth_key=FAKE_REAUTH_KEY,rings=rings(1)
    )==old_reader.DENIED
    assert read(path,0)==auth.COMMITTED
    assert read(path,0,trust=trusted(0))==auth.DENIED
    assert read(path,0,intent=client(0,payload={
        "displayName":"別の架空名","nameKana":"カクウ"
    }))==auth.DENIED
    assert snap(path)==admin_state
    rejects(lambda:write(path))  # Never retry a lost-response POST.

    # Stage1 verifies all history with historical K1 verify_only and K2 active.
    for invalid in (
        {"sessionHash":S0}, {"browserHash":B0}, {"csrfHash":C0},
        {"roleEpoch":E0}, {"now":2401}, {"reauthAt":699},
        {"reauthProof":"0"*64},
    ):
        rejects(lambda v=invalid:write(path,1,trust={**trusted(1),**v}))
        assert snap(path)==admin_state,invalid
    wrong=rings(1)
    wrong["receipt"][K1]["status"]="revoked"
    rejects(lambda:write(path,1,keyrings=wrong))
    wrong=rings(1)
    wrong["commitment"][K1]["status"]="revoked"
    rejects(lambda:write(path,1,keyrings=wrong))
    assert snap(path)==admin_state
    # Existing signed history must be checked BEFORE new operation.
    old=base._db(path)
    mac=old.execute("SELECT receipt_mac FROM p116_commitments "
                    "WHERE operation_id=?",(O0,)).fetchone()[0]
    old.close()
    changed_db(path,"UPDATE p116_commitments SET receipt_mac=? "
                    "WHERE operation_id=?",("f"*64,O0))
    damaged=snap(path)
    rejects(lambda:write(path,1))
    assert read(path,0)==auth.DENIED
    assert snap(path)==damaged
    changed_db(path,"UPDATE p116_commitments SET receipt_mac=? "
                    "WHERE operation_id=?",(mac,O0))
    assert snap(path)==admin_state

    changed_db(path,"DELETE FROM p119_barriers "
                    "WHERE operation_id=? AND step='grant'",(O0,))
    missing=snap(path)
    rejects(lambda:write(path,1))
    assert read(path,0)==auth.DENIED
    assert snap(path)==missing
    changed_db(path,"INSERT INTO p119_barriers VALUES(?, 'grant', 1)",(O0,))
    assert snap(path)==admin_state

    changed_db(path,"CREATE TABLE SYN_p120_UNKNOWN (id INTEGER)")
    rejects(lambda:write(path,1))
    assert read(path,0)==auth.DENIED
    changed_db(path,"DROP TABLE SYN_p120_UNKNOWN")
    assert snap(path)==admin_state

    # All opening-stage SQL nodes must fully rollback when injected.
    preview=base._db(path)
    try:
        ctx=auth._signed_context(client(1),trusted(1),rings(1),1,preview)
    finally:
        preview.close()
    for step in auth.p119.build_plan(ctx):
        rejects(lambda tag=step["tag"]:write(path,1,fault=tag))
        assert snap(path)==admin_state,step["tag"]

    assert write(path,1)["generation"]==2
    final=snap(path)
    assert len(final[1])==len(final[2])==2
    assert len(final[5])==13
    assert len(final[4])==2
    assert read(path,0)==auth.COMMITTED
    assert read(path,1)==auth.COMMITTED
    assert read(path,1,intent=client(1,payload={
        "openingDate":"2028-03-01","amountYen":0
    }))==auth.DENIED
    assert read(path,1,intent=client(1,payload={
        "openingDate":"2028-02-29","amountYen":1
    }))==auth.DENIED
    assert read(path,1,trust={**trusted(1),"reauthProof":"f"*64})==auth.DENIED
    assert read(path,1,keyrings={"receipt":{}})==auth.DENIED
    assert snap(path)==final
    rejects(lambda:write(path,1))
    assert snap(path)==final

# Eight concurrent fictional writers with distinct opIds/valid server signatures:
with tempfile.TemporaryDirectory(prefix="SYN-p116-p120-") as root:
    path=Path(root)/"SYN-p116.sqlite"
    fresh(path)
    def contender(index):
        try:
            write(path,intent=client(0,opid=f"SYN_P120_PARALLEL_OP_{index:03d}"))
            return True
        except auth.NoGo:
            return False
    with ThreadPoolExecutor(max_workers=8) as pool:
        success=list(pool.map(contender,range(8)))
    assert sum(success)==1,success
    c=base._db(path)
    try:
        assert c.execute("SELECT generation FROM p116_state").fetchone()[0]==1
        assert c.execute("SELECT COUNT(*) FROM p116_commitments").fetchone()[0]==1
        assert c.execute("SELECT COUNT(*) FROM p116_audit").fetchone()[0]==1
        assert c.execute("SELECT COUNT(*) FROM p119_barriers").fetchone()[0]==8
        assert c.execute("SELECT role FROM p117_auth_grants").fetchone()[0]=="admin"
    finally:
        c.close()

print("SYN_PHASE120_PASS: fake server-only signing, same SQLite tx keyed history/CAS and auth")
print("SYN_PHASE120_PASS: rollback on every step, zero-row DML, stale/forged credentials")
print("SYN_PHASE120_PASS: six-table READ ONLY original ID+payload, no re-POST and 8-way CAS")
print("SYN_PHASE120_NO_GO: no genuine LINE/OIDC/Cookie/native D1 or real opening balance")
