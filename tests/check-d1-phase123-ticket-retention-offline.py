#!/usr/bin/env python3
"""Phase123 adversarial synthetic ticket retention/hold tests, NO external IO."""
from __future__ import annotations

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import json
import runpy
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]
older = runpy.run_path(str(
    ROOT / "tests/check-d1-phase121-issuer-once-offline.py"
))
spec = spec_from_file_location(
    "synthetic_p123_retention",
    ROOT / "d1-staging/phase123/read-only-ticket-retention-audit-offline.py"
)
audit = module_from_spec(spec)
spec.loader.exec_module(audit)

x = older["x"]
fresh, issue, write = older["fresh"], older["issue"], older["write"]
snap, change = older["snap"], older["change"]
trusted, rings = older["trusted"], older["rings"]
issuer_ring, intent = older["issuer_ring"], older["intent"]
REAUTH, O0, I1 = older["REAUTH"], older["O0"], older["I1"]
T0 = older["T0"]


def inspect(path, stage=0, now=1000, *, iring=None, context=None):
    return audit.audit_retention(
        path,
        current_trusted=context if context is not None else trusted(stage, now),
        rings=rings(stage), reauth_key=REAUTH,
        issuer_ring=iring if iring is not None else issuer_ring(stage),
        now=now,
    )


def guarded(result):
    assert result["writeAllowed"] is False
    assert result["retryAllowed"] is False
    assert result["newTicketAllowed"] is False
    assert result["automaticCleanupAllowed"] is False
    assert result["deleteEligible"] == 0
    assert result["issuerHistoryComplete"] is False
    assert result["nativePrimaryReadVerified"] is False
    assert result["requiresManualReview"] is True


def scenario(fn):
    with tempfile.TemporaryDirectory(prefix="SYN-p116-p123-") as directory:
        path = Path(directory) / "SYN-p116.sqlite"
        fresh(path)
        fn(path)


# A current unconsumed ticket still requires a new authoritative write-time
# preflight; expiry never creates a permission to DELETE or reissue.
def expiry_case(path):
    assert inspect(path) == audit.DENIED  # no issuance witness
    issue(path)
    before = snap(path)
    result = inspect(path)
    guarded(result)
    assert result["status"] == "hold_manual_confirmation"
    assert result["ticketCount"] == 1
    assert result["counts"]["pendingCurrentHold"] == 1
    assert snap(path) == before
    assert T0 not in json.dumps(result) and O0 not in json.dumps(result)

    # The exact expiration instant is inclusive in Phase121, but the READ
    # itself never authorizes a consumption. The next second holds expired.
    assert inspect(path, now=1120)["counts"]["pendingCurrentHold"] == 1
    expired = inspect(path, now=1121)
    guarded(expired)
    assert expired["counts"]["pendingExpiredHold"] == 1
    assert snap(path) == before
    try:
        write(path, session=trusted(0,now=1121))
    except x.NoGo:
        pass
    else:
        raise AssertionError("SYN_P123_EXPIRED_TICKET_WROTE")
    assert snap(path) == before

    # Issuer signature verification is preserved on verify_only, but new
    # consumption with a retired issuer key must be rejected.
    rotated = issuer_ring(1)
    holding = inspect(path, iring=rotated)
    guarded(holding)
    assert holding["counts"]["pendingRotatedHold"] == 1
    try:
        write(path, issuer=rotated)
    except x.NoGo:
        pass
    else:
        raise AssertionError("SYN_P123_RETIRED_KEY_WROTE")
    assert snap(path) == before

    revoked = issuer_ring(1)
    revoked[I1]["status"] = "revoked"
    assert inspect(path, iring=revoked) == audit.DENIED
    assert snap(path) == before
    # Invalid keyring (no active issuer or two active keys) also No-Go.
    invalid = issuer_ring(1)
    invalid[I1]["status"] = "active"
    assert inspect(path, iring=invalid) == audit.DENIED
    no_active = issuer_ring(1)
    no_active[older["I2"]]["status"] = "verify_only"
    assert inspect(path, iring=no_active) == audit.DENIED
    assert snap(path) == before

    # Committed independent revocation cannot be "cleared" by a READ.
    change(path,
           "UPDATE p117_auth_grants SET active=0 WHERE subject_hash=?",
           (older["SUBJECT"],))
    rev_snapshot = snap(path)
    held = inspect(path)
    guarded(held)
    assert held["counts"]["pendingStaleHold"] == 1
    assert snap(path) == rev_snapshot

scenario(expiry_case)


# A consumed witness must never be pruned even after TTL. If it is deleted,
# the strict seven-table historical audit fails closed (generation mismatch).
def consumed_case(path):
    issue(path)
    write(path)
    committed = snap(path)
    result = inspect(path, stage=1, now=1121)
    guarded(result)
    assert result["counts"]["consumedPreserved"] == 1
    assert result["ticketCount"] == 1
    assert snap(path) == committed
    change(path, "DELETE FROM p121_issuer_tickets WHERE consumed_at IS NOT NULL")
    assert inspect(path, stage=1) == audit.DENIED
    assert snap(path) != committed

scenario(consumed_case)


# Even WITHOUT a retained consumed ticket, deletion of an unconsumed row
# is not provably detectable with Phase121's schema. Keep an explicit No-Go;
# do not pretend 'everything present' after a successful snapshot.
def missing_pending_proof(path):
    issue(path)
    second = intent(0, opid="SYN_P123_SECOND_PENDING_OPERATION_01")
    token = "SYN_P123_SECOND_PENDING_TOKEN_00001"
    issue(path, op=second, token=token)
    before = inspect(path)
    guarded(before)
    assert before["ticketCount"] == 2
    change(path, "DELETE FROM p121_issuer_tickets WHERE operation_id=?",
           (second["operationId"],))
    after = inspect(path)
    guarded(after)
    # One valid witness remains and the reader CANNOT prove the lost
    # unconsumed ticket ever existed. Therefore auto-cleanup stays forbidden.
    assert after["ticketCount"] == 1
    assert after["issuerHistoryComplete"] is False
    assert after["automaticCleanupAllowed"] is False
    # Extra table/modified MAC must fail closed; never widen 5/6/7 allowlists.
    change(path, "CREATE TABLE SYN_P123_UNAPPROVED(id INTEGER)")
    assert inspect(path) == audit.DENIED
    change(path, "DROP TABLE SYN_P123_UNAPPROVED")
    change(path, "UPDATE p121_issuer_tickets SET binding_mac=?",
           ("f"*64,))
    assert inspect(path) == audit.DENIED

scenario(missing_pending_proof)


# Backlogged tickets are preserved regardless of volume/time/key transition.
# They cannot be pruned just to reduce DB size, nor replayed as new opIds.
def backlog_case(path):
    count = 32
    for n in range(count):
        op = intent(0, opid=f"SYN_P123_BACKLOG_OPERATION_{n:04d}")
        token = f"SYN_P123_UNUSED_TICKET_{n:04d}_TOKEN"
        issue(path, op=op, token=token)
    before = snap(path)
    current = inspect(path)
    guarded(current)
    assert current["ticketCount"] == count
    assert current["counts"]["pendingCurrentHold"] == count
    past = inspect(path, now=1121)
    guarded(past)
    assert past["counts"]["pendingExpiredHold"] == count
    rotated = inspect(path, iring=issuer_ring(1))
    guarded(rotated)
    assert rotated["counts"]["pendingRotatedHold"] == count
    assert snap(path) == before
    assert "TOKEN" not in json.dumps(current)

scenario(backlog_case)


# Reader cannot assert a primary/strong D1 read from a local WAL snapshot.
def damaged_preflight(path):
    issue(path)
    before = snap(path)
    assert inspect(path, now=0) == audit.DENIED
    assert inspect(path, now=1001, context=trusted(0,1000)) == audit.DENIED
    assert inspect(path, context={"now":1000}) == audit.DENIED
    assert snap(path) == before

scenario(damaged_preflight)

print("SYN_PHASE123_PASS: pending/expired/rotated/stale/consumed evidence classified READ ONLY")
print("SYN_PHASE123_PASS: 32 pending tickets retained; lost unconsumed evidence not falsely attested")
print("SYN_PHASE123_PASS: consumed witness deletion, revoked issuer keys, tampering, unknown schema NoGo")
print("SYN_PHASE123_NO_GO: automatic cleanup/reissuance, real primary D1/session/bookmark/LINE unverified")
