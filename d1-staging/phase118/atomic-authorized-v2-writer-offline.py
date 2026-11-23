#!/usr/bin/env python3
"""Phase118 synthetic ONLY: p116 v2 receipt/audit and p117 auth in ONE SQLite tx.

No Cloudflare/LINE/OIDC/Cookie/real keys, HTTP handlers or real data. The
request is a SERVER-TRUSTED injected fictional fixture, not browser inputs.
The p116 writer's default behavior remains unchanged (hooks default None).
"""
from __future__ import annotations

import hmac
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[2]


def load(name, path):
    spec = spec_from_file_location(name, path)
    module = module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


base = load("synthetic_p118_base_writer",
            ROOT / "d1-staging/phase116/privacy-intent-commitment-offline.py")
reader = load("synthetic_p118_readonly",
              ROOT / "d1-staging/phase117/v2-restart-receipt-readonly-offline.py")
NoGo = base.NoGo


def _hash(value):
    return type(value) is str and bool(base.HASH.fullmatch(value))


def _id(value):
    return type(value) is str and bool(base.ID.fullmatch(value))


def atomic_attempt(path, *, operation, operation_id, payload, subject, actor,
                   rings, session_hash, browser_hash, csrf_hash,
                   now, reauth_at, proof, reauth_key, current_role_epoch,
                   next_role_epoch=None, next_admin_session=None,
                   fault_at=None):
    """Authorize and write in one local BEGIN IMMEDIATE transaction.

    Genuine identity, session issuance and protection from direct caller
    forgery MUST be provided by a future reviewed same-origin server; absent.
    """
    generation = base._validate(operation, operation_id, payload)
    if not (_hash(subject) and _id(actor) and
            _hash(session_hash) and _hash(browser_hash) and _hash(csrf_hash)
            and _id(current_role_epoch) and
            isinstance(reauth_key, bytes) and len(reauth_key) >= 32 and
            _hash(proof) and type(now) is int and now > 0 and
            type(reauth_at) is int and 0 < reauth_at <= now and
            now - reauth_at <= reader.REAUTH_MAX_AGE):
        raise NoGo("SYN_P118_BAD_SERVER_CONTEXT")
    base_faults = ("after_state", "after_commitment", "after_audit", "before_commit")
    if generation == 0:
        if not _id(next_role_epoch) or next_role_epoch == current_role_epoch:
            raise NoGo("SYN_P118_BAD_NEXT_EPOCH")
        if type(next_admin_session) is not dict or set(next_admin_session) != {
            "sessionHash", "browserHash", "csrfHash", "expiresAt"
        } or not all(_hash(next_admin_session[k]) for k in (
            "sessionHash", "browserHash", "csrfHash"
        )) or next_admin_session["sessionHash"] == session_hash or (
            next_admin_session["csrfHash"] == csrf_hash
        ) or type(next_admin_session["expiresAt"]) is not int or (
            next_admin_session["expiresAt"] <= now
        ):
            raise NoGo("SYN_P118_BAD_NEW_SESSION")
        if fault_at not in (None, "after_grant", "after_revoke",
                           "after_new_session", "after_auth", *base_faults):
            raise NoGo("SYN_P118_BAD_FAULT")
    elif next_role_epoch is not None or next_admin_session is not None or (
        fault_at not in (None, "after_auth", *base_faults)
    ):
        raise NoGo("SYN_P118_WRONG_STAGE_CONTEXT")

    def preflight(db, state, stage):
        if stage != generation or state["owner_subject_hash"] != subject or (
            state["owner_actor_key"] != actor
        ):
            raise NoGo("SYN_P118_OWNER_MISMATCH")
        grants = db.execute("SELECT * FROM p117_auth_grants").fetchall()
        if len(grants) != 1:
            raise NoGo("SYN_P118_AMBIGUOUS_GRANT")
        grant = grants[0]
        required_role = "bootstrap" if stage == 0 else "admin"
        if grant["subject_hash"] != subject or grant["actor_key"] != actor or (
            grant["active"] != 1 or grant["role"] != required_role or
            grant["role_epoch"] != current_role_epoch
        ):
            raise NoGo("SYN_P118_ROLE_EPOCH_NO_GO")
        sessions = db.execute("SELECT * FROM p117_auth_sessions").fetchall()
        if len(sessions) != (1 if stage == 0 else 2):
            raise NoGo("SYN_P118_UNKNOWN_SESSIONS")
        current = [s for s in sessions if s["session_hash"] == session_hash]
        live = [s for s in sessions if s["revoked_at"] is None]
        if len(current) != 1 or len(live) != 1 or (
            live[0]["session_hash"] != session_hash
        ):
            raise NoGo("SYN_P118_NO_ACTIVE_SESSION")
        if stage == 1 and sum(
            s["revoked_at"] is not None for s in sessions
        ) != 1:
            raise NoGo("SYN_P118_BOOTSTRAP_NOT_REVOKED")
        s = current[0]
        if s["subject_hash"] != subject or s["actor_key"] != actor or (
            s["browser_hash"] != browser_hash or
            s["csrf_hash"] != csrf_hash or
            s["expires_at"] <= now
        ):
            raise NoGo("SYN_P118_CURRENT_SESSION_MISMATCH")
        expected = reader.reauth_fixture_proof(
            reauth_key, session_hash=session_hash,
            browser_hash=browser_hash, csrf_hash=csrf_hash,
            subject=subject, actor=actor, role_epoch=current_role_epoch,
            issued_at=reauth_at
        )
        if not hmac.compare_digest(expected, proof):
            raise NoGo("SYN_P118_REAUTH_NO_GO")

    def before_commit(db, state, stage):
        if stage == 0:
            granted = db.execute(
                "UPDATE p117_auth_grants SET role='admin',role_epoch=? "
                "WHERE subject_hash=? AND actor_key=? AND role='bootstrap' "
                "AND role_epoch=? AND active=1",
                (next_role_epoch,subject,actor,current_role_epoch)
            )
            if granted.rowcount != 1 or fault_at == "after_grant":
                raise NoGo("SYN_P118_GRANT_CAS_FAIL")
            revoked = db.execute(
                "UPDATE p117_auth_sessions SET revoked_at=? "
                "WHERE session_hash=? AND subject_hash=? AND actor_key=? "
                "AND browser_hash=? AND csrf_hash=? AND revoked_at IS NULL "
                "AND expires_at>?",
                (now,session_hash,subject,actor,browser_hash,csrf_hash,now)
            )
            if revoked.rowcount != 1 or fault_at == "after_revoke":
                raise NoGo("SYN_P118_SESSION_CAS_FAIL")
            db.execute(
                "INSERT INTO p117_auth_sessions "
                "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at) "
                "VALUES(?,?,?,?,?,?)",
                (next_admin_session["sessionHash"],subject,actor,
                 next_admin_session["browserHash"],
                 next_admin_session["csrfHash"],
                 next_admin_session["expiresAt"])
            )
            if fault_at == "after_new_session":
                raise NoGo("SYN_P118_SESSION_INSERT_FAULT")
            grant = db.execute(
                "SELECT role,role_epoch,active FROM p117_auth_grants"
            ).fetchone()
            old = db.execute(
                "SELECT revoked_at FROM p117_auth_sessions WHERE session_hash=?",
                (session_hash,)
            ).fetchone()
            new = db.execute(
                "SELECT revoked_at FROM p117_auth_sessions WHERE session_hash=?",
                (next_admin_session["sessionHash"],)
            ).fetchone()
            if not grant or grant["role"] != "admin" or (
                grant["role_epoch"] != next_role_epoch or grant["active"] != 1
                or not old or old["revoked_at"] != now or
                not new or new["revoked_at"] is not None
            ):
                raise NoGo("SYN_P118_POST_AUTH_NO_GO")
        else:
            # In opening phase no privilege escalation or cookie replacement.
            preflight(db,state,stage)
        if fault_at == "after_auth":
            raise NoGo("SYN_P118_POST_AUTH_FAULT")

    # Both callbacks are private synthetic hooks executed by p116 INSIDE its
    # own BEGIN IMMEDIATE; never read separate preflight snapshots.
    return base.attempt(
        path, operation=operation, operation_id=operation_id,
        payload=payload, subject=subject, actor=actor, rings=rings,
        fault=fault_at if fault_at in base_faults else None,
        _preflight=preflight, _before_commit=before_commit
    )
