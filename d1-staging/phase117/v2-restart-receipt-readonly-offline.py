#!/usr/bin/env python3
"""Phase117 v2 privacy commitment post-restart READ-ONLY reconciliation.

SYNTHETIC disposable SQLite ONLY. No real LINE/OIDC/D1/Worker/GAS and
NO new operation ID, POST, history backfill, key rotation, or DB write.
Independent auth fixture is NOT coupled atomically to the Phase116 writer.
"""
from __future__ import annotations

import hashlib
import hmac
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[2]
P116 = ROOT / "d1-staging/phase116/privacy-intent-commitment-offline.py"
spec = spec_from_file_location("synthetic_p117_historical_v2", P116)
previous = module_from_spec(spec)
spec.loader.exec_module(previous)

REAUTH_VERSION = "SYN_P117_REAUTH_V1"
REAUTH_MAX_AGE = 300
DENIED = {"status": "manual_review", "writeAllowed": False,
          "retryAllowed": False}
COMMITTED = {"status": "committed", "writeAllowed": False,
             "retryAllowed": False}
EXPECTED_TABLES = {
    "p116_state", "p116_commitments", "p116_audit",
    "p117_auth_grants", "p117_auth_sessions"
}


def _readonly(path):
    p = Path(path)
    if (p.name != "SYN-p116.sqlite" or
        not p.parent.name.startswith("SYN-p116-") or
        not p.parent.is_dir() or p.parent.is_symlink() or p.is_symlink() or
        p.parent.resolve() != p.parent.absolute() or
        not p.is_file()):
        raise previous.NoGo("unsafe test DB")
    db = sqlite3.connect(p.resolve().as_uri() + "?mode=ro",
                         uri=True, timeout=8, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA query_only=ON")
    return db


def reauth_fixture_proof(secret, *, session_hash, browser_hash, csrf_hash,
                         subject, actor, role_epoch, issued_at):
    """Internal-only fictional issuer helper; NEVER accept caller-made proof."""
    return previous.sign(secret, [
        REAUTH_VERSION, "reauth", session_hash, browser_hash, csrf_hash,
        subject, actor, role_epoch, issued_at
    ])


def _inspect(db, *, operation, operation_id, generation, payload,
             session_hash, browser_hash, csrf_hash, now, reauth_at,
             proof, reauth_key, rings):
    tables = {r["name"] for r in db.execute(
        "SELECT name FROM sqlite_master WHERE type='table'"
    )}
    if tables != EXPECTED_TABLES:
        raise previous.NoGo("unknown or missing local schema")
    if db.execute("PRAGMA quick_check").fetchone()[0] != "ok" or (
        db.execute("PRAGMA foreign_key_check").fetchone()
    ):
        raise previous.NoGo("invalid synthetic fixture")
    state = previous.history_check(
        db, rings, _owner_subject(db), _owner_actor(db)
    )
    if state["generation"] < 1 or state["generation"] > 2:
        raise previous.NoGo("not committed")
    owner, actor = state["owner_subject_hash"], state["owner_actor_key"]
    grants = db.execute("SELECT * FROM p117_auth_grants").fetchall()
    if len(grants) != 1 or grants[0]["subject_hash"] != owner or (
        grants[0]["actor_key"] != actor or
        grants[0]["role"] != "admin" or
        grants[0]["active"] != 1 or
        not previous.ID.fullmatch(grants[0]["role_epoch"])
    ):
        raise previous.NoGo("invalid current owner authority")
    session = db.execute(
        "SELECT * FROM p117_auth_sessions WHERE session_hash=?",
        (session_hash,)
    ).fetchone()
    if session is None or session["subject_hash"] != owner or (
        session["actor_key"] != actor or session["browser_hash"] != browser_hash or
        session["csrf_hash"] != csrf_hash or session["revoked_at"] is not None or
        session["expires_at"] <= now
    ):
        raise previous.NoGo("stale/current session mismatch")
    expected = reauth_fixture_proof(
        reauth_key, session_hash=session_hash, browser_hash=browser_hash,
        csrf_hash=csrf_hash, subject=owner, actor=actor,
        role_epoch=grants[0]["role_epoch"], issued_at=reauth_at
    )
    if not hmac.compare_digest(expected, proof):
        raise previous.NoGo("old or mismatched reauthentication")
    op = db.execute(
        "SELECT * FROM p116_commitments WHERE operation_id=?",
        (operation_id,)
    ).fetchone()
    if op is None or op["operation"] != operation or (
        op["expected_generation"] != generation or
        op["subject_hash"] != owner or op["actor_key"] != actor or
        state["generation"] < generation + 1
    ):
        raise previous.NoGo("no matching committed operation")
    _, key = previous._ring(
        rings["commitment"], kid=op["commitment_key_id"]
    )
    expected_commitment = previous.sign(key, [
        previous.VERSION, "payload-commitment", operation, operation_id,
        generation, payload
    ])
    if not hmac.compare_digest(expected_commitment, op["commitment_mac"]):
        raise previous.NoGo("original payload does not match commitment")
    witness = db.execute(
        "SELECT result FROM p116_audit WHERE operation_id=?",
        (operation_id,)
    ).fetchone()
    if witness is None or witness["result"] != "committed":
        raise previous.NoGo("no committed audit")
    return dict(COMMITTED)


def _owner_subject(db):
    row = db.execute("SELECT owner_subject_hash FROM p116_state").fetchone()
    if row is None or not previous.HASH.fullmatch(row["owner_subject_hash"]):
        raise previous.NoGo("invalid fixture owner")
    return row["owner_subject_hash"]


def _owner_actor(db):
    row = db.execute("SELECT owner_actor_key FROM p116_state").fetchone()
    if row is None or not previous.ID.fullmatch(row["owner_actor_key"]):
        raise previous.NoGo("invalid fixture actor")
    return row["owner_actor_key"]


def reconcile(path, *, operation, operation_id, payload,
              session_hash, browser_hash, csrf_hash, now, reauth_at,
              proof, reauth_key, rings):
    """One READ ONLY snapshot. Both outcomes forbid POST/retry/new op IDs."""
    db = None
    try:
        generation = previous._validate(operation, operation_id, payload)
        if not isinstance(rings, dict) or set(rings) != {
            "commitment", "receipt", "audit"
        }:
            return dict(DENIED)
        # Checks every key ring even when no history exists (revoked/invalid).
        for kind in ("commitment", "receipt", "audit"):
            previous._ring(rings[kind], active=True)
        if any(not isinstance(x, str) or not previous.HASH.fullmatch(x)
               for x in (session_hash, browser_hash, csrf_hash, proof)):
            return dict(DENIED)
        if (type(now) is not int or now <= 0 or
            type(reauth_at) is not int or reauth_at <= 0 or
            now < reauth_at or now - reauth_at > REAUTH_MAX_AGE):
            return dict(DENIED)
        db = _readonly(path)
        db.execute("BEGIN")
        outcome = _inspect(
            db, operation=operation, operation_id=operation_id,
            generation=generation, payload=payload, session_hash=session_hash,
            browser_hash=browser_hash, csrf_hash=csrf_hash, now=now,
            reauth_at=reauth_at, proof=proof, reauth_key=reauth_key,
            rings=rings
        )
        db.rollback()
        return outcome
    except (previous.NoGo, sqlite3.Error, TypeError, ValueError,
            OSError, KeyError, OverflowError):
        return dict(DENIED)
    finally:
        if db is not None:
            db.close()
