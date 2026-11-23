#!/usr/bin/env python3
"""Phase122 synthetic independent READ-ONLY pre-consume race audit.

This is an advisory snapshot, NOT a consumption authorization: an issuer or
role/session state may change immediately after the read. No read result ever
permits writes/retries. ONLY Phase121 atomic_attempt can perform CAS+write.
Fictional SQLite fixture, no Cloudflare native D1, real tokens, cookies or OIDC.
"""
from __future__ import annotations

from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[2]
SPEC = spec_from_file_location(
    "synthetic_p122_issuer",
    ROOT / "d1-staging/phase121/issuer-once-only-offline.py"
)
issuer = module_from_spec(SPEC)
SPEC.loader.exec_module(issuer)
p120 = issuer.p120
NoGo = issuer.NoGo

DENIED = {"status":"manual_review","writeAllowed":False,"retryAllowed":False}
PENDING = {
    "status":"pending_manual_confirmation",
    "writeAllowed":False,"retryAllowed":False
}


def audit_pending(path, *, intent, current_trusted, rings, reauth_key,
                  issuer_ring, token, audience=issuer.AUDIENCE,
                  origin=issuer.ORIGIN):
    """Snapshot-only advisory; impossible to authorize an operation with it.

    Presence of a pending row does NOT prove continuing authorization.
    Every write MUST independently check latest grant/session/ticket in the
    same atomic boundary in Phase121; never replay a lost-response POST.
    """
    db = None
    try:
        stage = p120._intent(intent)
        p120._ticket(current_trusted,admin=stage==0)
        p120._secrets(rings,reauth_key)
        issuer._route(audience,origin)
        token_hash = issuer._token_hash(token)
        kid,_ = issuer._issuer_keys(issuer_ring)
        db = p120.reader._readonly(path)
        db.execute("BEGIN")
        state = issuer._history(db,rings,issuer_ring,current_trusted)
        if state["generation"] != stage:
            raise NoGo("SYN_P122_GENERATION_ADVANCED")
        issuer._trusted_preflight(db,stage,current_trusted,reauth_key)
        rec = db.execute(
            "SELECT * FROM p121_issuer_tickets WHERE token_hash=?",
            (token_hash,)
        ).fetchone()
        if rec is None or rec["issuer_key_id"] != kid:
            raise NoGo("SYN_P122_NO_ACTIVE_ISSUER")
        _,secret = issuer.base._ring(
            issuer_ring,kid=rec["issuer_key_id"]
        )
        issuer._verify_ticket_row(
            rec,secret,intent,current_trusted,token_hash,
            audience=audience,origin=origin,require_fresh=True
        )
        db.rollback()
        return dict(PENDING)
    except (NoGo,issuer.p120.p119.NoGo,sqlite3.Error,TypeError,
            KeyError,ValueError,OSError,OverflowError):
        return dict(DENIED)
    finally:
        if db is not None:
            db.close()
