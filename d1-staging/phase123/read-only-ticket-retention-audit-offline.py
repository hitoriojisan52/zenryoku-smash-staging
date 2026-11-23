#!/usr/bin/env python3
"""Phase123 SYNTHETIC SQLite-only issuer-ticket retention/hold inventory.

NO DELETE, UPDATE, INSERT, fresh ticket issuance, auto-retry or authorization.
This is not a production cleanup worker, real issuer, Cloudflare D1 primary
read, OIDC, proof of complete issuance history, or permission to write.
"""
from __future__ import annotations

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[2]
SPEC = spec_from_file_location(
    "synthetic_p123_issuer",
    ROOT / "d1-staging/phase121/issuer-once-only-offline.py",
)
issuer = module_from_spec(SPEC)
SPEC.loader.exec_module(issuer)
p120 = issuer.p120
NoGo = issuer.NoGo

# Deliberately never expose hashes, raw tickets, operation IDs or subject data.
# The local SQLite snapshot does NOT prove a fresh Cloudflare primary read.
_GUARD = {
    "writeAllowed": False,
    "retryAllowed": False,
    "newTicketAllowed": False,
    "automaticCleanupAllowed": False,
    "deleteEligible": 0,
    "issuerHistoryComplete": False,
    "nativePrimaryReadVerified": False,
    "requiresManualReview": True,
}
DENIED = {"status": "manual_review", **_GUARD}


def audit_retention(path, *, current_trusted, rings, reauth_key,
                    issuer_ring, now):
    """Report only hold buckets from an immutable seven-table snapshot.

    The issuer history attests consumed receipts but it has NO independent,
    append-only count of unconsumed issuance. A deleted unused row can be
    undetectable: no number of successful READs can prove deletion is safe.
    In particular, expiry/rotation NEVER grant cleanup or a new opId.
    """
    db = None
    try:
        if type(now) is not int or now <= 0 or (
            type(current_trusted) is not dict or
            type(current_trusted.get("now")) is not int or
            current_trusted["now"] != now
        ):
            raise NoGo("SYN_P123_UNTRUSTED_CLOCK")
        p120._secrets(rings, reauth_key)
        active_kid, _ = issuer._issuer_keys(issuer_ring)
        db = p120.reader._readonly(path)
        db.execute("BEGIN")
        # Must attest the full 7-table schema, historical MACs, CAS witnesses,
        # foreign keys and consumed count BEFORE issuing any inventory result.
        state = issuer._history(db, rings, issuer_ring, current_trusted)
        counts = {
            "pendingCurrentHold": 0,
            "pendingExpiredHold": 0,
            "pendingRotatedHold": 0,
            "pendingStaleHold": 0,
            "consumedPreserved": 0,
        }
        rows = db.execute(
            "SELECT * FROM p121_issuer_tickets ORDER BY operation_id"
        ).fetchall()
        for row in rows:
            if row["consumed_at"] is not None:
                # _history already attested its immutable receipt and v2 MAC.
                counts["consumedPreserved"] += 1
                continue
            stage = 0 if row["operation"] == "setup.admin" else 1
            if now < row["issued_at"]:
                bucket = "pendingStaleHold"
            elif now > row["expires_at"]:
                bucket = "pendingExpiredHold"
            elif row["issuer_key_id"] != active_kid:
                bucket = "pendingRotatedHold"
            elif state["generation"] != stage or (
                row["subject_hash"] != current_trusted["subjectHash"] or
                row["actor_key"] != current_trusted["actorKey"] or
                row["session_hash"] != current_trusted["sessionHash"] or
                row["browser_hash"] != current_trusted["browserHash"] or
                row["csrf_hash"] != current_trusted["csrfHash"] or
                row["role_epoch"] != current_trusted["roleEpoch"]
            ):
                bucket = "pendingStaleHold"
            else:
                try:
                    issuer._trusted_preflight(
                        db, stage, current_trusted, reauth_key
                    )
                except (NoGo, p120.p119.NoGo, sqlite3.Error,
                        TypeError, KeyError, ValueError):
                    bucket = "pendingStaleHold"
                else:
                    bucket = "pendingCurrentHold"
            counts[bucket] += 1
        db.rollback()
        if not rows:
            return dict(DENIED)
        return {
            "status": "hold_manual_confirmation",
            **_GUARD,
            "ticketCount": len(rows),
            "counts": counts,
        }
    except (NoGo, p120.p119.NoGo, sqlite3.Error, TypeError,
            KeyError, ValueError, OSError, OverflowError):
        return dict(DENIED)
    finally:
        if db is not None:
            db.close()
