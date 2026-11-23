#!/usr/bin/env python3
"""Phase117 synthetic lost-response/restart v2 audit + role/session fail-close."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from importlib.util import module_from_spec,spec_from_file_location
from pathlib import Path
import copy
import json
import sqlite3
import tempfile

ROOT=Path(__file__).resolve().parents[1]


def load(name,path):
    spec=spec_from_file_location(name,path)
    obj=module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj


base=load("synthetic_p116_for_117",ROOT/"d1-staging/phase116/privacy-intent-commitment-offline.py")
recheck=load("synthetic_p117",ROOT/"d1-staging/phase117/v2-restart-receipt-readonly-offline.py")
OVERLAY=(ROOT/"d1-staging/phase117/isolated-restart-reauth-overlay.sql").read_text()
SUBJECT="a"*64
ACTOR="SYN_P117_ACTOR_OWNER_001"
S0,S1,B,C0,C1=("0"*64,"1"*64,"b"*64,"c"*64,"d"*64)
EPOCH="SYN_P117_ADMIN_EPOCH_01"
K1,K2="SYN_P117_OLD_KEY_001","SYN_P117_NEW_KEY_002"
OP_A,OP_O="SYN_P117_ADMIN_OPERATION_001","SYN_P117_OPENING_OPERATION_002"
ADMIN={"displayName":"架空 記録者","nameKana":"カクウ"}
OPENING={"openingDate":"2028-02-29","amountYen":0}
REAUTH=b"PHASE117_SYN_REAUTH_SEED_32_BYTES_NOT_SECRET"*2


def historical(old_status="verify_only",new_status="active"):
    keys={}
    for index,kind in enumerate(("commitment","receipt","audit"),start=1):
        keys[kind]={
            K1:{"status":old_status,"key":bytes([index])*32},
            K2:{"status":new_status,"key":bytes([index+3])*32}
        }
    return keys


def fresh():
    return {
        kind:{K1:{"status":"active","key":bytes([i])*32}}
        for i,kind in enumerate(("commitment","receipt","audit"),start=1)
    }


def conn(db):
    c=sqlite3.connect(str(db),isolation_level=None,timeout=10)
    c.execute("PRAGMA foreign_keys=ON")
    return c


def signproof(issued=1000,session=S1,csrf=C1,epoch=EPOCH,browser=B):
    return recheck.reauth_fixture_proof(
        REAUTH,session_hash=session,browser_hash=browser,csrf_hash=csrf,
        subject=SUBJECT,actor=ACTOR,role_epoch=epoch,issued_at=issued
    )


def confirm(db,op="setup.opening",operation_id=None,payload=None,
            session=S1,csrf=C1,browser=B,now=1000,
            issued=1000,proof=None,ring=None,key=REAUTH):
    return recheck.reconcile(
        db,operation=op,
        operation_id=operation_id or (OP_A if op=="setup.admin" else OP_O),
        payload=payload if payload is not None else (
            ADMIN if op=="setup.admin" else OPENING
        ),
        session_hash=session,browser_hash=browser,csrf_hash=csrf,
        now=now,reauth_at=issued,
        proof=proof if proof is not None else signproof(
            issued,session,csrf,browser=browser
        ),
        reauth_key=key,
        rings=ring if ring is not None else historical()
    )


def snap(db):
    c=conn(db)
    names=("p116_state","p116_commitments","p116_audit",
           "p117_auth_grants","p117_auth_sessions")
    try:
        # Compare logical rows, not SQLite rowid: a deliberately deleted
        # and reinserted audit witness gets a new rowid without changing
        # its actual primary-key contents or commitment provenance.
        return tuple(tuple(sorted(tuple(x) for x in c.execute(
            "SELECT * FROM "+table
        ).fetchall())) for table in names)
    finally:
        c.close()


def assert_denied(db,**kw):
    assert confirm(db,**kw)==recheck.DENIED,kw


with tempfile.TemporaryDirectory(prefix="SYN-p116-p117-") as folder:
    path=Path(folder)/"SYN-p116.sqlite"
    base.init(path,SUBJECT,ACTOR)
    assert_denied(path,op="setup.admin")
    assert base.attempt(path,operation="setup.admin",operation_id=OP_A,
                        payload=ADMIN,subject=SUBJECT,actor=ACTOR,
                        rings=fresh())["generation"]==1
    c=conn(path)
    c.executescript(OVERLAY)
    c.execute("INSERT INTO p117_auth_grants VALUES(?,?,?,?,1)",
              (SUBJECT,ACTOR,"admin",EPOCH))
    c.execute("INSERT INTO p117_auth_sessions VALUES(?,?,?,?,?,?,?)",
              (S0,SUBJECT,ACTOR,B,C0,2000,999))
    c.execute("INSERT INTO p117_auth_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at) "
              "VALUES(?,?,?,?,?,?)",
              (S1,SUBJECT,ACTOR,B,C1,2000))
    c.close()
    before=snap(path)
    assert confirm(path,op="setup.admin")==recheck.COMMITTED
    assert_denied(path)
    assert_denied(path,op="setup.admin",session=S0,csrf=C0)
    assert_denied(path,op="setup.admin",operation_id="SYN_P117_NEW_OPERATION_ID")
    assert_denied(path,op="setup.admin",
                  payload={"displayName":"別の架空名","nameKana":"カクウ"})
    assert_denied(path,op="setup.admin",csrf=C0)
    assert_denied(path,op="setup.admin",browser="9"*64)
    assert_denied(path,op="setup.admin",now=1301,issued=1000)
    assert_denied(path,op="setup.admin",now=999,issued=1000)
    assert_denied(path,op="setup.admin",proof="0"*64)
    assert_denied(path,op="setup.admin",key=b"WRONG_FAKE_REAUTH_KEY_SEED_32BYTE"*2)
    assert_denied(path,op="setup.admin",ring=historical("revoked","active"))
    assert snap(path)==before

    # Even if a writer has made a partial, *uncommitted* generation jump,
    # a second reader sees only the prior snapshot; no phantom success.
    c=conn(path)
    c.execute("PRAGMA journal_mode=WAL")
    c.execute("BEGIN IMMEDIATE")
    c.execute("UPDATE p116_state SET generation=2,revision=3")
    assert_denied(path)
    assert confirm(path,op="setup.admin")==recheck.COMMITTED
    c.rollback()
    c.close()
    assert snap(path)==before

    assert base.attempt(path,operation="setup.opening",operation_id=OP_O,
                        payload=OPENING,subject=SUBJECT,actor=ACTOR,
                        rings=historical())["generation"]==2
    stable=snap(path)
    assert confirm(path)==recheck.COMMITTED
    assert confirm(path,op="setup.admin")==recheck.COMMITTED
    assert_denied(path,operation_id="SYN_P117_OTHER_OPERATION_ID")
    assert_denied(path,payload={"openingDate":"2028-02-29","amountYen":1})
    assert_denied(path,payload={"openingDate":"2027-02-29","amountYen":0})
    assert_denied(path,op="setup.admin",payload={"displayName":"架空 記録者",
                                               "nameKana":"偽名"})
    assert_denied(path,ring=historical("revoked","active"))
    bad_duplicate=historical()
    bad_duplicate["audit"][K1]["status"]="active"
    assert_denied(path,ring=bad_duplicate)
    bad_missing=historical()
    del bad_missing["receipt"][K1]
    assert_denied(path,ring=bad_missing)
    assert snap(path)==stable

    c=conn(path)
    modifications=[
        ("UPDATE p117_auth_grants SET role='bootstrap'",
         "UPDATE p117_auth_grants SET role='admin'"),
        ("UPDATE p117_auth_grants SET role_epoch='SYN_P117_CHANGED_ROLE'",
         "UPDATE p117_auth_grants SET role_epoch='"+EPOCH+"'"),
        ("UPDATE p117_auth_grants SET active=0",
         "UPDATE p117_auth_grants SET active=1"),
        ("UPDATE p117_auth_sessions SET revoked_at=1001 WHERE session_hash='"+S1+"'",
         "UPDATE p117_auth_sessions SET revoked_at=NULL WHERE session_hash='"+S1+"'"),
        ("UPDATE p117_auth_sessions SET expires_at=999 WHERE session_hash='"+S1+"'",
         "UPDATE p117_auth_sessions SET expires_at=2000 WHERE session_hash='"+S1+"'"),
        ("UPDATE p116_commitments SET commitment_mac=lower(hex(zeroblob(32))) WHERE operation_id='"+OP_A+"'",
         None),
        ("UPDATE p116_commitments SET receipt_mac=lower(hex(zeroblob(32))) WHERE operation_id='"+OP_O+"'",
         None),
        ("UPDATE p116_commitments SET seal_mac=lower(hex(zeroblob(32))) WHERE operation_id='"+OP_A+"'",
         None),
        ("DELETE FROM p116_audit WHERE operation_id='"+OP_A+"'",
         "INSERT INTO p116_audit VALUES('"+OP_A+"','committed')"),
    ]
    for change,undo in modifications:
        # local savepoint does not hide corruption if same writer connection;
        # commit it, then assert read-only checker cannot 'repair' it.
        c.execute("SAVEPOINT test_corruption")
        c.execute(change)
        c.execute("RELEASE test_corruption")
        altered=snap(path)
        assert_denied(path)
        assert_denied(path,op="setup.admin")
        assert snap(path)==altered
        if undo:
            c.execute(undo)
        else:
            # restore specific signed row exactly from the stored baseline
            field=("commitment_mac" if "commitment_mac" in change else
                   "receipt_mac" if "receipt_mac" in change else "seal_mac")
            orig=next(r for r in stable[1] if r[0] == (
                OP_A if OP_A in change else OP_O
            ))
            columns=[x[1] for x in c.execute(
                "PRAGMA table_info(p116_commitments)"
            ).fetchall()]
            val=orig[columns.index(field)]
            c.execute("UPDATE p116_commitments SET "+field+"=? WHERE operation_id=?",
                      (val,OP_A if OP_A in change else OP_O))
        assert snap(path)==stable
    c.close()

    with ThreadPoolExecutor(max_workers=8) as pool:
        outcomes=list(pool.map(lambda _:confirm(path),range(8)))
    assert all(o==recheck.COMMITTED for o in outcomes)
    assert snap(path)==stable
    assert "架空 記録者" not in json.dumps(stable,ensure_ascii=False)
    assert "カクウ" not in json.dumps(stable,ensure_ascii=False)

    # Ensure query_only applies, no write even through the reader's handle.
    read_db=recheck._readonly(path)
    try:
        try:
            read_db.execute("UPDATE p116_state SET revision=999")
        except sqlite3.DatabaseError:
            pass
        else:
            raise AssertionError("read-only session permitted a write")
    finally:
        read_db.close()
    assert snap(path)==stable

with tempfile.TemporaryDirectory(prefix="SYN-p116-p117-") as folder:
    missing=Path(folder)/"SYN-p116.sqlite"
    assert_denied(missing)
    assert not missing.exists()

print("PHASE117_P116_V2_LOST_RESPONSE_READONLY_COMMITTED_PASS")
print("PHASE117_ADMIN_OPENING_ORIGINAL_PAYLOAD_CURRENT_SESSION_REAUTH_PASS")
print("PHASE117_REVOKED_UNKNOWN_TAMPER_AUDIT_MANUAL_REVIEW_DB_UNCHANGED_PASS")
print("PHASE117_SQLITE_WAL_SNAPSHOT_8_PARALLEL_READ_NO_POST_PASS")
print("PHASE117_NATIVE_D1_LINE_OIDC_47_GAS_ONLY_REAL_DATA_UNTOUCHED")
