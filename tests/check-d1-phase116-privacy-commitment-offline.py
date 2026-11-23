#!/usr/bin/env python3
"""Phase116 exclusively disposable SQLite fixture tests, zero real user data."""
from concurrent.futures import ThreadPoolExecutor
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
import copy
import json
import sqlite3
import tempfile

ROOT=Path(__file__).resolve().parents[1]
FILE=ROOT/"d1-staging/phase116/privacy-intent-commitment-offline.py"
spec=spec_from_file_location("syn_phase116",FILE)
m=module_from_spec(spec)
spec.loader.exec_module(m)

SUBJECT="a"*64
ACTOR="SYN_P116_OWNER_ACTOR_001"
K1="SYN_P116_KEY_OLD_001"
K2="SYN_P116_KEY_NEW_002"
OP_A="SYN_P116_ADMIN_OP_001"
OP_O="SYN_P116_OPENING_OP_002"
ADMIN={"displayName":"架空 取扱者","nameKana":"カクウ"}
OPENING={"openingDate":"2028-02-29","amountYen":0}

def ring(status_old,active_new=False,seed=1):
    x={K1:{"status":status_old,"key":bytes([seed])*32}}
    if active_new:
        x[K2]={"status":"active","key":bytes([seed+1])*32}
    return x

def rings1():
    return {"commitment":ring("active",seed=1),
            "receipt":ring("active",seed=3),
            "audit":ring("active",seed=5)}
def rings2():
    return {"commitment":ring("verify_only",True,seed=1),
            "receipt":ring("verify_only",True,seed=3),
            "audit":ring("verify_only",True,seed=5)}

def snap(path):
    c=m._db(path)
    try:
        return tuple(tuple(tuple(r) for r in c.execute("SELECT * FROM "+table))
                     for table in ("p116_state","p116_commitments","p116_audit"))
    finally:
        c.close()
def write(path,operation,opid,payload,rings,**extra):
    return m.attempt(path,operation=operation,operation_id=opid,
                     payload=payload,subject=SUBJECT,actor=ACTOR,
                     rings=rings,**extra)
def fail(fn):
    try:
        fn()
    except m.NoGo:
        return
    raise AssertionError("fail-closed boundary accepted unsafe action")

with tempfile.TemporaryDirectory(prefix="SYN-p116-") as dirname:
    path=Path(dirname)/"SYN-p116.sqlite"
    m.init(path,SUBJECT,ACTOR)
    empty=snap(path)
    for step in ("after_state","after_commitment","after_audit","before_commit"):
        fail(lambda:write(path,"setup.admin",OP_A,ADMIN,rings1(),fault=step))
        assert snap(path)==empty,step
    fail(lambda:write(path,"setup.admin",OP_A,
                      {"displayName":" ","nameKana":"カクウ"},rings1()))
    fail(lambda:write(path,"setup.opening",OP_O,OPENING,rings1()))
    assert snap(path)==empty
    assert write(path,"setup.admin",OP_A,ADMIN,rings1())["generation"]==1
    after_admin=snap(path)
    assert len(after_admin[1])==len(after_admin[2])==1
    assert "架空 取扱者" not in json.dumps(after_admin,ensure_ascii=False)
    assert "カクウ" not in json.dumps(after_admin,ensure_ascii=False)
    # Prove v2 receipt/commitment can be checked from persisted MAC material
    # without raw admin fields and without a legacy v1 downgrade.
    c=m._db(path)
    assert m.history_check(c,rings2(),SUBJECT,ACTOR)["generation"]==1
    c.close()
    fail(lambda:write(path,"setup.admin","SYN_P116_DIFFERENT_OP",ADMIN,rings2()))
    fail(lambda:m.attempt(path,operation="setup.opening",operation_id=OP_O,
          payload=OPENING,subject="b"*64,actor=ACTOR,rings=rings2()))
    fail(lambda:write(path,"setup.opening",OP_O,
                      {"openingDate":"2027-02-29","amountYen":0},rings2()))
    fail(lambda:write(path,"setup.opening",OP_O,
                      {"openingDate":"2028-02-29","amountYen":-1},rings2()))
    fail(lambda:write(path,"setup.opening",OP_A,OPENING,rings2()))
    assert snap(path)==after_admin
    for step in ("after_state","after_commitment","after_audit","before_commit"):
        fail(lambda:write(path,"setup.opening",OP_O,OPENING,rings2(),fault=step))
        assert snap(path)==after_admin,step

    bad_revoked=rings2()
    bad_revoked["commitment"][K1]["status"]="revoked"
    fail(lambda:write(path,"setup.opening",OP_O,OPENING,bad_revoked))
    bad_duplicate=rings2()
    bad_duplicate["receipt"][K1]["status"]="active"
    fail(lambda:write(path,"setup.opening",OP_O,OPENING,bad_duplicate))
    bad_missing=rings2()
    del bad_missing["audit"][K1]
    fail(lambda:write(path,"setup.opening",OP_O,OPENING,bad_missing))
    assert snap(path)==after_admin

    # Inject signed-history corruption; new transactions must not repair it.
    for field,value in (("commitment_mac","f"*64),
                        ("receipt_mac","e"*64),("seal_mac","d"*64),
                        ("commitment_key_id","SYN_P116_UNKNOWN_123")):
        c=m._db(path)
        old=c.execute("SELECT "+field+" FROM p116_commitments").fetchone()[0]
        c.execute("UPDATE p116_commitments SET "+field+"=?",(value,))
        c.close()
        damaged=snap(path)
        fail(lambda:write(path,"setup.opening",OP_O,OPENING,rings2()))
        assert snap(path)==damaged,field
        c=m._db(path)
        c.execute("UPDATE p116_commitments SET "+field+"=?",(old,))
        c.close()
    c=m._db(path)
    c.execute("DELETE FROM p116_audit WHERE operation_id=?",(OP_A,))
    c.close()
    damaged=snap(path)
    fail(lambda:write(path,"setup.opening",OP_O,OPENING,rings2()))
    assert snap(path)==damaged
    c=m._db(path)
    c.execute("INSERT INTO p116_audit VALUES(?,'committed')",(OP_A,))
    c.close()
    assert snap(path)==after_admin
    assert write(path,"setup.opening",OP_O,OPENING,rings2())["generation"]==2
    complete=snap(path)
    assert len(complete[1])==len(complete[2])==2
    assert "架空 取扱者" not in json.dumps(complete,ensure_ascii=False)
    assert "カクウ" not in json.dumps(complete,ensure_ascii=False)
    fail(lambda:write(path,"setup.opening","SYN_P116_OPEN_OTHER",OPENING,rings2()))
    assert snap(path)==complete

# Eight callers race to initialize: one locally-serialized winner.
with tempfile.TemporaryDirectory(prefix="SYN-p116-") as dirname:
    path=Path(dirname)/"SYN-p116.sqlite"
    m.init(path,SUBJECT,ACTOR)
    def concurrent(i):
        try:
            write(path,"setup.admin","SYN_P116_RACE_ADMIN_"+str(i).zfill(3),
                  ADMIN,rings1())
            return True
        except m.NoGo:
            return False
    with ThreadPoolExecutor(max_workers=8) as ex:
        winners=list(ex.map(concurrent,range(8)))
    assert sum(winners)==1,winners
    final=snap(path)
    assert len(final[1])==len(final[2])==1 and final[0][0][1]==1

fail(lambda:m._db("/tmp/zenryoku-smash-real.sqlite"))
with tempfile.TemporaryDirectory(prefix="SYN-p116-") as dirname:
    root=Path(dirname)
    target=root/"untouchable.sqlite"
    target.write_bytes(b"not a database")
    link=root/"SYN-p116.sqlite"
    link.symlink_to(target)
    fail(lambda:m._db(link))
    assert target.read_bytes()==b"not a database"
print("SYN Phase116 PASS: keyed admin intent commitment, rotated history verification, atomic rollback and 8-race single writer; native D1 untested")
