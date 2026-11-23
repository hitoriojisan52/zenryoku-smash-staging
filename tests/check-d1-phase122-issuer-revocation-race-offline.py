#!/usr/bin/env python3
"""Phase122 offline adversarial race-window, committed revocations and WAL tests.

Runs prior Phase121 synthetic tests first; reuses only fictional fixture
functions, never production data, Cloudflare/LINE/real keys or migrations.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
from threading import Barrier
import runpy
import sqlite3
import tempfile

ROOT=Path(__file__).resolve().parents[1]
older=runpy.run_path(str(
    ROOT/"tests/check-d1-phase121-issuer-once-offline.py"
))
spec=spec_from_file_location(
    "syn_p122_probe",
    ROOT/"d1-staging/phase122/read-only-issuer-race-audit-offline.py"
)
probe=module_from_spec(spec)
spec.loader.exec_module(probe)
x=older["x"]
base=older["base"]
fresh=older["fresh"]
issue=older["issue"]
write=older["write"]
read=older["read"]
snap=older["snap"]
intent=older["intent"]
trusted=older["trusted"]
rings=older["rings"]
issuer_ring=older["issuer_ring"]
SUBJECT=older["SUBJECT"]
S0,S1=older["S0"],older["S1"]
B0,B1=older["B0"],older["B1"]
E0,E1=older["E0"],older["E1"]
C0,C1=older["C0"],older["C1"]
T0=older["T0"]
REAUTH=older["REAUTH"]


def assert_denied(call):
    try:
        call()
    except x.NoGo:
        return
    raise AssertionError("SYN_P122_WRITE_SAFETY_NO_GO_NOT_RAISED")


def pending(path, *, stage=0, context=None, token=None, ring=None):
    return probe.audit_pending(
        path,intent=intent(stage),
        current_trusted=context if context is not None else trusted(stage),
        rings=rings(stage),reauth_key=REAUTH,
        issuer_ring=ring if ring is not None else issuer_ring(stage),
        token=T0 if token is None else token
    )


def direct_commit(path, statement, params=()):
    """Independent connection with an actual durable COMMIT, not rollback."""
    c=base._db(path)
    try:
        c.execute("BEGIN IMMEDIATE")
        c.execute(statement,params)
        c.commit()
    finally:
        c.close()


def verify_unconsumed(path):
    c=base._db(path)
    try:
        assert [tuple(row) for row in c.execute(
            "SELECT consumed_at,consumed_operation_id "
            "FROM p121_issuer_tickets"
        ).fetchall()]==[(None,None)]
        assert c.execute(
            "SELECT generation,revision FROM p116_state"
        ).fetchone()[:] == (0,1)
        assert c.execute(
            "SELECT COUNT(*) FROM p116_commitments"
        ).fetchone()[0]==0
        assert c.execute(
            "SELECT COUNT(*) FROM p116_audit"
        ).fetchone()[0]==0
        assert c.execute(
            "SELECT COUNT(*) FROM p119_barriers"
        ).fetchone()[0]==0
    finally:
        c.close()


def case(fn):
    with tempfile.TemporaryDirectory(prefix="SYN-p116-p122-") as root:
        path=Path(root)/"SYN-p116.sqlite"
        fresh(path)
        issue(path)
        assert pending(path)==probe.PENDING
        fn(path)


# Real committed independent changes AFTER ticket issuance, BEFORE consumption.
# Changing the old grant/session must never allow consuming a pending ticket.
revoke_cases=[
    ("role-demotion",
     "UPDATE p117_auth_grants SET role='admin' WHERE subject_hash=?",
     (SUBJECT,)),
    ("role-epoch",
     "UPDATE p117_auth_grants SET role_epoch='SYN_P122_CHANGED_EPOCH' "
     "WHERE subject_hash=?",(SUBJECT,)),
    ("grant-deactivate",
     "UPDATE p117_auth_grants SET active=0 WHERE subject_hash=?",
     (SUBJECT,)),
    ("session-revoke",
     "UPDATE p117_auth_sessions SET revoked_at=1000 WHERE session_hash=?",
     (S0,)),
    ("session-expire",
     "UPDATE p117_auth_sessions SET expires_at=1000 WHERE session_hash=?",
     (S0,)),
    ("session-browser",
     "UPDATE p117_auth_sessions SET browser_hash=? WHERE session_hash=?",
     ("f"*64,S0)),
    ("session-csrf",
     "UPDATE p117_auth_sessions SET csrf_hash=? WHERE session_hash=?",
     ("f"*64,S0)),
    ("state-revision",
     "UPDATE p116_state SET revision=revision+1 WHERE singleton=1",()),
    ("state-owner",
     "UPDATE p116_state SET owner_actor_key='SYN_P122_OTHER_ACTOR' "
     "WHERE singleton=1",()),
    ("issuer-ticket-scope-tamper",
     "UPDATE p121_issuer_tickets SET audience='SYN_P122_UNTRUSTED_SCOPE'",()),
    ("issuer-ticket-consume-mac-tamper",
     "UPDATE p121_issuer_tickets SET binding_mac=?",
     ("f"*64,)),
]

for label,sql,params in revoke_cases:
    def scenario(path):
        direct_commit(path,sql,params)
        changed=snap(path)
        assert pending(path)==probe.DENIED,label
        assert_denied(lambda:write(path))
        assert read(path)==x.DENIED,label
        assert snap(path)==changed,label
        verify_unconsumed(path)
    case(scenario)

# After admin promotion the second-stage ticket also fails closed when
# its current ADMIN grant/session is durably downgraded by an independent tx.
for label,sql,args in (
    ("admin-role-demoted","UPDATE p117_auth_grants SET role='bootstrap'",
     ()),
    ("admin-epoch-changed",
     "UPDATE p117_auth_grants SET role_epoch='SYN_P122_NEW_ADMIN_EPOCH'",
     ()),
    ("admin-grant-disabled",
     "UPDATE p117_auth_grants SET active=0",()),
    ("admin-session-revoked",
     "UPDATE p117_auth_sessions SET revoked_at=1100 "
     "WHERE session_hash=?",(S1,)),
    ("admin-session-csrf-changed",
     "UPDATE p117_auth_sessions SET csrf_hash=? WHERE session_hash=?",
     ("f"*64,S1)),
    ("admin-session-browser-changed",
     "UPDATE p117_auth_sessions SET browser_hash=? WHERE session_hash=?",
     ("f"*64,S1)),
):
    with tempfile.TemporaryDirectory(prefix="SYN-p116-p122-") as root:
        path=Path(root)/"SYN-p116.sqlite"
        fresh(path)
        issue(path)
        assert write(path)["generation"]==1
        issue(path,1)
        direct_commit(path,sql,args)
        state=snap(path)
        assert pending(path,stage=1,context=trusted(1),
                       token=older["T1"],ring=issuer_ring(1))==probe.DENIED,label
        assert_denied(lambda:write(path,1))
        assert read(path,1)==x.DENIED,label
        assert snap(path)==state,label
        c=base._db(path)
        try:
            assert c.execute("SELECT generation FROM p116_state").fetchone()[0]==1
            assert c.execute(
                "SELECT COUNT(*) FROM p116_commitments"
            ).fetchone()[0]==1
            assert c.execute(
                "SELECT consumed_at FROM p121_issuer_tickets "
                "WHERE operation_id=?",(older["O1"],)
            ).fetchone()[0] is None
        finally:
            c.close()

# New authority context cannot override persisted historical ticket binding.
for label,field,value in (
    ("subject","subjectHash","f"*64),
    ("session","sessionHash","1"*64),
    ("epoch","roleEpoch","SYN_P122_STALE_EPOCH"),
    ("browser","browserHash","f"*64),
    ("csrf","csrfHash","f"*64),
    ("reauth","reauthProof","f"*64)
):
    def scenario(path):
        altered={**trusted(0),field:value}
        issued=snap(path)
        assert pending(path,context=altered)==probe.DENIED,label
        assert_denied(lambda:write(path,session=altered))
        assert snap(path)==issued
        verify_unconsumed(path)
    case(scenario)

# Boundary: issue at t=1000 with 120-second TTL. At 1120 permitted; 1121 NO.
def expire_boundary(path):
    issued=snap(path)
    assert pending(path,context=trusted(0,1121))==probe.DENIED
    assert_denied(lambda:write(path,session=trusted(0,1121)))
    assert snap(path)==issued
    verify_unconsumed(path)

case(expire_boundary)


def inclusive_expiry(path):
    assert pending(path,context=trusted(0,1120))==probe.PENDING
    assert write(path,session=trusted(0,1120))["generation"]==1
    assert pending(path)==probe.DENIED
    assert read(path)==x.COMMITTED

case(inclusive_expiry)

# Issuer key rotation after ticket issue: pending is invalid for new writes.
# Fully verified historical consumed ticket may remain verify_only if not revoked.
def issuer_rotate(path):
    changed=snap(path)
    ring=issuer_ring(1)
    assert pending(path,ring=ring)==probe.DENIED
    assert_denied(lambda:write(path,issuer=ring))
    assert snap(path)==changed
    revoked=issuer_ring(1)
    revoked[older["I1"]]["status"]="revoked"
    assert pending(path,ring=revoked)==probe.DENIED
    assert_denied(lambda:write(path,issuer=revoked))
    verify_unconsumed(path)
case(issuer_rotate)

# Database-enforced expiry can be shorter than ticket TTL if old session expires.
def session_expiry_clamps_ticket():
    with tempfile.TemporaryDirectory(prefix="SYN-p116-p122-") as root:
        path=Path(root)/"SYN-p116.sqlite"
        fresh(path)
        direct_commit(path,
            "UPDATE p117_auth_sessions SET expires_at=1005 "
            "WHERE session_hash=?",(S0,))
        result=issue(path)
        assert result["expiresAt"]==1005
        assert pending(path,context=trusted(0,1005))==probe.DENIED
        assert_denied(lambda:write(path,session=trusted(0,1005)))
        verify_unconsumed(path)
session_expiry_clamps_ticket()

# Real WAL snapshot stays internally consistent but can be stale after revocation.
# A stale READ-ONLY snapshot is NEVER an authorization / replay permission.
def wal_snapshot_case(path):
    c=base._db(path)
    try:
        assert c.execute("PRAGMA journal_mode=WAL").fetchone()[0]=="wal"
    finally:
        c.close()
    old=p120_readonly=probe.p120.reader._readonly(path)
    try:
        old.execute("BEGIN")
        first=old.execute("SELECT active,role_epoch FROM p117_auth_grants "
                          "WHERE subject_hash=?",(SUBJECT,)).fetchone()
        assert first["active"]==1
        # Independently committed revocation while older READ snapshot is open.
        direct_commit(path,
            "UPDATE p117_auth_grants SET active=0 WHERE subject_hash=?",
            (SUBJECT,))
        unchanged=old.execute(
            "SELECT active,role_epoch FROM p117_auth_grants "
            "WHERE subject_hash=?",(SUBJECT,)
        ).fetchone()
        assert unchanged["active"]==1  # historic snapshot not fresh authority
        new=base._db(path)
        try:
            assert new.execute(
                "SELECT active FROM p117_auth_grants"
            ).fetchone()[0]==0
        finally:
            new.close()
        assert pending(path)==probe.DENIED
        assert_denied(lambda:write(path))
        assert read(path)==x.DENIED
        old.rollback()
    finally:
        old.close()
    verify_unconsumed(path)

case(wal_snapshot_case)

# Simultaneous revocation and consume must leave either all committed or none.
# Revocation is separate, fully committed connection; no fake rollback shortcut.
def race_revocation_vs_consume(path):
    gate=Barrier(2)
    def revoker():
        gate.wait(timeout=8)
        direct_commit(path,
            "UPDATE p117_auth_sessions SET revoked_at=1000 "
            "WHERE revoked_at IS NULL")
        return True
    def consumer():
        gate.wait(timeout=8)
        try:
            write(path)
            return True
        except x.NoGo:
            return False
    with ThreadPoolExecutor(max_workers=2) as pool:
        f1=pool.submit(revoker)
        f2=pool.submit(consumer)
        assert f1.result() is True
        won=f2.result()
    c=base._db(path)
    try:
        generation=c.execute(
            "SELECT generation FROM p116_state"
        ).fetchone()[0]
        consumed=c.execute(
            "SELECT COUNT(*) FROM p121_issuer_tickets "
            "WHERE consumed_at IS NOT NULL"
        ).fetchone()[0]
        commitments=c.execute(
            "SELECT COUNT(*) FROM p116_commitments"
        ).fetchone()[0]
        audit=c.execute(
            "SELECT COUNT(*) FROM p116_audit"
        ).fetchone()[0]
        barrier=c.execute(
            "SELECT COUNT(*) FROM p119_barriers"
        ).fetchone()[0]
        assert (generation,consumed,commitments,audit,barrier)==(
            (1,1,1,1,8) if won else (0,0,0,0,0)
        )
        assert c.execute(
            "SELECT COUNT(*) FROM p117_auth_sessions "
            "WHERE revoked_at IS NULL"
        ).fetchone()[0]==0
    finally:
        c.close()
    # With no active authenticated admin, postcommit receipt is manual review.
    assert read(path)==x.DENIED
    assert pending(path)==probe.DENIED

case(race_revocation_vs_consume)

# Lost response after a genuinely committed operation: a later revoked
# current admin forces manual review (never silently authorizes retry).
def postcommit_revocation_case(path):
    assert write(path)["generation"]==1
    assert read(path)==x.COMMITTED
    direct_commit(path,
        "UPDATE p117_auth_sessions SET revoked_at=1100 "
        "WHERE session_hash=?",(S1,))
    after=snap(path)
    assert read(path)==x.DENIED
    assert pending(path)==probe.DENIED
    assert snap(path)==after
case(postcommit_revocation_case)

assert probe.DENIED["writeAllowed"] is False
assert probe.DENIED["retryAllowed"] is False
assert probe.PENDING["writeAllowed"] is False
assert probe.PENDING["retryAllowed"] is False
print("SYN_PHASE122_PASS: committed issuer-to-consume authority/session/CSRF race invalidation")
print("SYN_PHASE122_PASS: issuer rotation, TTL boundary, WAL stale snapshot never enables writes")
print("SYN_PHASE122_PASS: revoked-vs-consume 0/1 full atomic results; lost-response READ ONLY")
print("SYN_PHASE122_NO_GO: native Cloudflare D1 batch, replica bookmark and actual LINE untested")
