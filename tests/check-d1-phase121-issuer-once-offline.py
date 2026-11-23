#!/usr/bin/env python3
"""Phase121 synthetic single-use issuer + atomic business witness, SQLite only.

All fake identities/secrets/values; never touches LINE, Cloudflare or GAS.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import sqlite3
import tempfile

ROOT=Path(__file__).resolve().parents[1]


def load(name, path):
    spec=spec_from_file_location(name,ROOT / path)
    mod=module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


x=load("synthetic_p121", "d1-staging/phase121/issuer-once-only-offline.py")
p120=x.p120
reader=p120.reader
base=x.base

SUBJECT, ACTOR = "a"*64,"SYN_P121_OWNER_ACTOR_001"
S0,S1,B0,B1,C0,C1="0"*64,"1"*64,"b"*64,"d"*64,"c"*64,"e"*64
E0,E1="SYN_P121_BOOTSTRAP_EPOCH_001","SYN_P121_ADMIN_EPOCH_002"
O0,O1="SYN_P121_ADMIN_OPERATION_001","SYN_P121_OPENING_OPERATION_02"
K1,K2="SYN_P121_OLD_V2_KEY_001","SYN_P121_NEW_V2_KEY_002"
I1,I2="SYN_P121_OLD_ISSUER_001","SYN_P121_NEW_ISSUER_002"
T0="SYN_P121_TEST_OPAQUE_ADMIN_TOKEN_000001"
T1="SYN_P121_TEST_OPAQUE_OPENING_TOKEN_00002"
ADMIN={"displayName":"架空非公開 管理者","nameKana":"カクウ"}
OPEN={"openingDate":"2028-02-29","amountYen":0}
REAUTH=b"SYN_P121_FAKE_REAUTH_KEY_NOT_REAL" * 2
KEYS={
    "commitment":(bytes([1])*32,bytes([2])*32),
    "receipt":(bytes([3])*32,bytes([4])*32),
    "audit":(bytes([5])*32,bytes([6])*32),
}


def rings(stage=0):
    return {
        kind: {
            K1:{"status":"verify_only" if stage else "active","key":pair[0]},
            **({K2:{"status":"active","key":pair[1]}} if stage else {})
        } for kind,pair in KEYS.items()
    }


def issuer_ring(stage=0):
    ring={I1:{"status":"verify_only" if stage else "active",
              "key":bytes([7])*32}}
    if stage:
        ring[I2]={"status":"active","key":bytes([8])*32}
    return ring


def intent(stage=0, opid=None, payload=None):
    return {
        "operation":"setup.admin" if stage==0 else "setup.opening",
        "operationId":opid or (O0 if stage==0 else O1),
        "payload":(ADMIN.copy() if stage==0 else OPEN.copy()) if payload is None
                  else payload,
    }


def trusted(stage=0, now=1000, reauth_at=1000):
    session,browser,csrf,epoch=(S0,B0,C0,E0) if stage==0 else (S1,B1,C1,E1)
    d={
        "subjectHash":SUBJECT,"actorKey":ACTOR,"sessionHash":session,
        "browserHash":browser,"csrfHash":csrf,"roleEpoch":epoch,
        "now":now,"reauthAt":reauth_at,
        "reauthProof":reader.reauth_fixture_proof(
            REAUTH,session_hash=session,browser_hash=browser,
            csrf_hash=csrf,subject=SUBJECT,actor=ACTOR,
            role_epoch=epoch,issued_at=reauth_at
        ),
    }
    if stage==0:
        d.update({
            "nextRoleEpoch":E1,"nextSessionHash":S1,
            "nextBrowserHash":B1,"nextCsrfHash":C1,
            "nextExpiresAt":2400,
        })
    return d


P117=(ROOT/"d1-staging/phase117/isolated-restart-reauth-overlay.sql").read_text()
P119=(ROOT/"d1-staging/phase119/isolated-v2-batch-barrier-overlay.sql").read_text()
P121=(ROOT/"d1-staging/phase121/isolated-once-issuer-overlay.sql").read_text()
TABLES=("p116_state","p116_commitments","p116_audit",
        "p117_auth_grants","p117_auth_sessions",
        "p119_barriers","p121_issuer_tickets")


def fresh(path):
    base.init(path,SUBJECT,ACTOR)
    c=base._db(path)
    try:
        for sql in (P117,P119,P121):
            c.executescript(sql)
        c.execute("INSERT INTO p117_auth_grants VALUES(?,?,?,?,1)",
                  (SUBJECT,ACTOR,"bootstrap",E0))
        c.execute("INSERT INTO p117_auth_sessions VALUES(?,?,?,?,?,?,NULL)",
                  (S0,SUBJECT,ACTOR,B0,C0,2100))
    finally:
        c.close()


def snap(path):
    c=base._db(path)
    try:
        return tuple(tuple(sorted(tuple(r) for r in c.execute(
            "SELECT * FROM "+table
        ))) for table in TABLES)
    finally:
        c.close()


def change(path, sql, args=()):
    c=base._db(path)
    try:
        c.execute(sql,args)
    finally:
        c.close()


def issue(path,stage=0,op=None,session=None,keys=None,issuer=None,
          token=None,ttl=120,**route):
    return x.issue_fixture_ticket(
        path,intent=op if op is not None else intent(stage),
        trusted=session if session is not None else trusted(stage),
        rings=keys if keys is not None else rings(stage),
        reauth_key=REAUTH,issuer_ring=issuer if issuer is not None
        else issuer_ring(stage),
        token=token if token is not None else (T0 if stage==0 else T1),
        ttl=ttl,**route,
    )


def write(path,stage=0,op=None,session=None,keys=None,issuer=None,
          token=None,fault=None,reauth=None,**route):
    return x.atomic_attempt(
        path,intent=op if op is not None else intent(stage),
        trusted=session if session is not None else trusted(stage),
        rings=keys if keys is not None else rings(stage),
        reauth_key=reauth if reauth is not None else REAUTH,
        issuer_ring=issuer if issuer is not None else issuer_ring(stage),
        token=token if token is not None else (T0 if stage==0 else T1),
        fault_at=fault,**route,
    )


def read(path,stage=0,op=None,session=None,keys=None,issuer=None,
         token=None,**route):
    return x.readonly_reconcile(
        path,intent=op if op is not None else intent(stage),
        current_trusted=session if session is not None else trusted(1),
        rings=keys if keys is not None else rings(1),
        reauth_key=REAUTH,issuer_ring=issuer if issuer is not None
        else issuer_ring(1),
        token=token if token is not None else (T0 if stage==0 else T1),
        **route,
    )


def rejected(f):
    try:
        f()
    except x.NoGo:
        return
    raise AssertionError("SYN_P121_UNSAFE_WRITE_PERMITTED")


with tempfile.TemporaryDirectory(prefix="SYN-p116-p121-") as work:
    path=Path(work)/"SYN-p116.sqlite"
    fresh(path)
    before=snap(path)

    # Invalid client claims cannot make an issuer ticket or DB write.
    for field in ("subjectHash","role","csrfHash","sessionHash",
                  "receiptMac","issuerKey","audience","proof"):
        rejected(lambda key=field:issue(path,op={**intent(0),key:"forged"}))
        assert snap(path)==before
    for change_ticket in (
        {"sessionHash":"f"*64}, {"roleEpoch":"FAKE_UNAUTHORIZED_EPOCH"},
        {"csrfHash":"f"*64}, {"reauthProof":"a"*64},
        {"now":2101}, {"reauthAt":699}, {"subjectHash":"f"*64},
        {"nextSessionHash":S0},
    ):
        rejected(lambda t=change_ticket:issue(path,session={
            **trusted(0),**t
        }))
        assert snap(path)==before
    rejected(lambda:issue(path,token="short"))
    rejected(lambda:issue(path,ttl=0))
    rejected(lambda:issue(path,ttl=121))
    rejected(lambda:issue(path,audience="SYN_FAKE_WRONG_AUDIENCE"))
    rejected(lambda:issue(path,origin="https://somewhere.synthetic.invalid"))
    assert snap(path)==before

    a=issue(path)
    assert a["status"]=="issued" and a["expiresAt"]==1120
    issued=snap(path)
    assert len(issued[6])==1
    assert issued[6][0][16] is None  # consumed_at
    assert T0 not in json.dumps(issued)
    assert ADMIN["displayName"] not in json.dumps(issued,ensure_ascii=False)
    rejected(lambda:issue(path))  # duplicate operation/ticket
    rejected(lambda:issue(path,token="SYN_P121_DIFFERENT_TOKEN_00001"))
    assert snap(path)==issued
    assert read(path)==x.DENIED  # not yet committed

    # Every invalid ticket/identity/context must not consume or write.
    for variant in (
        {"op":{"operation":"setup.admin","operationId":O0,
               "payload":{"displayName":"違う架空名","nameKana":"カクウ"}}},
        {"op":intent(0,opid="SYN_P121_DIFFERENT_ID_002")},
        {"token":"SYN_P121_UNKNOWN_TOKEN_0000001"},
        {"session":{**trusted(0),"now":1121}},
        {"session":{**trusted(0),"sessionHash":"f"*64}},
        {"session":{**trusted(0),"roleEpoch":"SYN_P121_WRONG_EPOCH"}},
        {"session":{**trusted(0),"csrfHash":"e"*64}},
        {"session":{**trusted(0),"reauthProof":"f"*64}},
        {"reauth":b"FAKE_WRONG_REAUTH_SECRET" * 2},
        {"audience":"SYN_DIFFERENT_AUD"},
        {"origin":"https://wrong.synthetic.invalid"},
    ):
        rejected(lambda v=variant:write(path,**v))
        assert snap(path)==issued,variant
    # Signing key becoming verify_only is not enough for a new ticket write.
    rotated=issuer_ring(1)
    rejected(lambda:write(path,issuer=rotated))
    assert snap(path)==issued

    # Consume, all p119 SQL nodes and pre-commit are ONE SQLite tx.
    c=base._db(path)
    try:
        plan=p120.p119.build_plan(
            p120._signed_context(intent(),trusted(0),rings(0),0,c)
        )
    finally:
        c.close()
    for tag in (["after_ticket_consumed","before_commit"]+
                ["after_"+step["tag"] for step in plan]):
        rejected(lambda t=tag:write(path,fault=t))
        assert snap(path)==issued,tag

    # Even silent 0-row ticket UPDATE via trigger must be a full NoGo.
    trigger="SYN_p121_ignore_ticket"
    change(path,f"CREATE TRIGGER {trigger} BEFORE UPDATE OF consumed_at "
                "ON p121_issuer_tickets BEGIN SELECT RAISE(IGNORE); END")
    rejected(lambda:write(path))
    assert snap(path)==issued
    change(path,f"DROP TRIGGER {trigger}")

    assert write(path)["generation"]==1
    admin=snap(path)
    assert len(admin[1])==len(admin[2])==1
    assert len(admin[5])==8
    assert len(admin[6])==1
    assert admin[6][0][16]==1000 and admin[6][0][17]==O0
    assert admin[3][0][2]=="admin"
    sessions={row[0]:row for row in admin[4]}
    assert sessions[S0][6]==1000 and sessions[S1][6] is None
    assert T0 not in json.dumps(admin)
    rejected(lambda:write(path))
    assert snap(path)==admin

    # Existing 5-table Phase117 reader stays strict. Phase121 read is 7-table.
    proof=reader.reauth_fixture_proof(
        REAUTH,session_hash=S1,browser_hash=B1,csrf_hash=C1,
        subject=SUBJECT,actor=ACTOR,role_epoch=E1,issued_at=1000
    )
    assert reader.reconcile(
        path,operation="setup.admin",operation_id=O0,payload=ADMIN,
        session_hash=S1,browser_hash=B1,csrf_hash=C1,now=1000,
        reauth_at=1000,proof=proof,reauth_key=REAUTH,rings=rings(1)
    )==reader.DENIED

    assert read(path)==x.COMMITTED
    assert read(path,session=trusted(0))==x.DENIED
    assert read(path,token="SYN_P121_WRONG_TOKEN_FOR_READ_001")==x.DENIED
    assert read(path,op=intent(0,payload={
        "displayName":"偽装者","nameKana":"カクウ"
    }))==x.DENIED
    assert read(path,session={**trusted(1),"reauthProof":"f"*64})==x.DENIED
    assert read(path,origin="https://wrong.synthetic.invalid")==x.DENIED
    assert snap(path)==admin

    # Revoked historical issuer key blocks READ and fresh operations.
    rev=issuer_ring(1)
    rev[I1]["status"]="revoked"
    assert read(path,issuer=rev)==x.DENIED
    rejected(lambda:issue(path,1,issuer=rev))
    assert snap(path)==admin

    # History tamper -> no new ticket, read reports manual_review.
    c=base._db(path)
    mac=c.execute(
        "SELECT binding_mac FROM p121_issuer_tickets WHERE operation_id=?",
        (O0,)
    ).fetchone()[0]
    c.close()
    change(path,"UPDATE p121_issuer_tickets SET binding_mac=? "
                "WHERE operation_id=?",("f"*64,O0))
    damaged=snap(path)
    rejected(lambda:issue(path,1))
    assert read(path)==x.DENIED
    assert snap(path)==damaged
    change(path,"UPDATE p121_issuer_tickets SET binding_mac=? "
                "WHERE operation_id=?",(mac,O0))
    assert snap(path)==admin

    # Missing prior CAS witness also fails issuance before writing.
    change(path,"DELETE FROM p119_barriers "
                "WHERE operation_id=? AND step='grant'",(O0,))
    lost=snap(path)
    rejected(lambda:issue(path,1))
    assert read(path)==x.DENIED
    assert snap(path)==lost
    change(path,"INSERT INTO p119_barriers VALUES(?,'grant',1)",(O0,))
    assert snap(path)==admin

    # Fail closed on an unknown schema, never extend legacy allowlists.
    change(path,"CREATE TABLE SYN_P121_UNAUTHORIZED_TABLE(id INTEGER)")
    rejected(lambda:issue(path,1))
    assert read(path)==x.DENIED
    change(path,"DROP TABLE SYN_P121_UNAUTHORIZED_TABLE")
    assert snap(path)==admin

    # Mutate one fake grant/session column; no stale authority may issue.
    # Restore baseline only after each rejection (no lock-wait workarounds).
    for table, column, where, args, replacement in (
        ("p117_auth_grants","role_epoch","subject_hash=?", (SUBJECT,),
         "SYN_P121_WRONG_ROLE_EPOCH"),
        ("p117_auth_sessions","revoked_at","session_hash=?", (S1,),1000),
        ("p117_auth_sessions","csrf_hash","session_hash=?", (S1,),"f"*64),
    ):
        c=base._db(path)
        try:
            original=c.execute(
                f"SELECT {column} FROM {table} WHERE {where}",args
            ).fetchone()[0]
            c.execute(f"UPDATE {table} SET {column}=? WHERE {where}",
                      (replacement,*args))
        finally:
            c.close()
        mutated=snap(path)
        rejected(lambda:issue(path,1))
        assert snap(path)==mutated
        change(path,f"UPDATE {table} SET {column}=? WHERE {where}",
               (original,*args))
        assert snap(path)==admin


    assert issue(path,1)["status"]=="issued"
    opening_issued=snap(path)
    assert len(opening_issued[6])==2 and len(opening_issued[1])==1
    assert read(path,1)==x.DENIED  # opening has not committed yet

    # Current-admin proof must match; stale bootstrap/role/old issuer rejected.
    for variant in (
        {"session":{**trusted(1),"sessionHash":S0}},
        {"session":{**trusted(1),"csrfHash":C0}},
        {"session":{**trusted(1),"roleEpoch":E0}},
        {"session":{**trusted(1),"reauthProof":"0"*64}},
        {"session":{**trusted(1),"now":1121}},
        {"issuer":issuer_ring(0)}, # history K2 not in old ring, no key
        {"token":T0}, # already used ticket is not for opening
        {"op":intent(1,payload={"openingDate":"2028-03-01","amountYen":0})},
    ):
        rejected(lambda v=variant:write(path,1,**v))
        assert snap(path)==opening_issued,variant
    c=base._db(path)
    try:
        plan=p120.p119.build_plan(
            p120._signed_context(intent(1),trusted(1),rings(1),1,c)
        )
    finally:
        c.close()
    for tag in (["after_ticket_consumed","before_commit"]+
                ["after_"+step["tag"] for step in plan]):
        rejected(lambda t=tag:write(path,1,fault=t))
        assert snap(path)==opening_issued,tag

    assert write(path,1)["generation"]==2
    full=snap(path)
    assert len(full[1])==len(full[2])==2
    assert len(full[5])==13
    assert len(full[6])==2
    assert all(row[16]==1000 for row in full[6])
    assert read(path,0)==x.COMMITTED
    assert read(path,1)==x.COMMITTED
    assert read(path,1,op=intent(1,payload={
        "openingDate":"2028-02-29","amountYen":1
    }))==x.DENIED
    assert snap(path)==full
    rejected(lambda:write(path,1))
    rejected(lambda:issue(path,1,token="SYN_P121_POSTCOMMIT_TOKEN_002"))
    assert snap(path)==full

# Eight writers sharing one issued ticket -> exactly one commit/consume.
with tempfile.TemporaryDirectory(prefix="SYN-p116-p121-") as work:
    path=Path(work)/"SYN-p116.sqlite"
    fresh(path)
    issue(path)
    def contender(i):
        try:
            write(path)
            return True
        except x.NoGo:
            return False
    with ThreadPoolExecutor(max_workers=8) as pool:
        successes=list(pool.map(contender,range(8)))
    assert sum(successes)==1,successes
    snapshot=snap(path)
    assert len(snapshot[1])==len(snapshot[2])==1
    assert len(snapshot[5])==8 and len(snapshot[6])==1
    assert snapshot[6][0][16]==1000 and snapshot[6][0][17]==O0

# Separate concurrently authorized tickets / different opIds, only one CAS wins.
with tempfile.TemporaryDirectory(prefix="SYN-p116-p121-") as work:
    path=Path(work)/"SYN-p116.sqlite"
    fresh(path)
    pairs=[
        (intent(0,opid=f"SYN_P121_RACE_ADMIN_OP_{i:03d}"),
         f"SYN_P121_RACE_OPAQUE_TEST_TOKEN_{i:03d}")
        for i in range(8)
    ]
    for op,token in pairs:
        issue(path,op=op,token=token)
    before_race=snap(path)
    assert len(before_race[6])==8
    def contender(pair):
        op,token=pair
        try:
            write(path,op=op,token=token)
            return True
        except x.NoGo:
            return False
    with ThreadPoolExecutor(max_workers=8) as pool:
        successes=list(pool.map(contender,pairs))
    assert sum(successes)==1,successes
    state=snap(path)
    assert len(state[1])==len(state[2])==1
    assert len(state[5])==8 and len(state[6])==8
    assert sum(row[16] is not None for row in state[6])==1

print("SYN_PHASE121_PASS: fictional issuer bounded audience/origin/TTL, no raw ticket persistence")
print("SYN_PHASE121_PASS: one-time consume + v2 receipt/role/session/audit in same SQLite tx")
print("SYN_PHASE121_PASS: fault/replay/expiry/key/role/CSRF invalidation; lost response READ ONLY")
print("SYN_PHASE121_PASS: 8 shared-ticket and 8 distinct-ticket writers each only one commit")
print("SYN_PHASE121_NO_GO: actual issuer/OIDC/Cookie/native D1/strong replica/real money untested")
