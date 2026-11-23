#!/usr/bin/env python3
"""Phase121: SYNTHETIC issuer ticket and authorized write in a single local SQLite tx.

This is a fictional offline design ONLY, NOT an OIDC, LIFF, Cloudflare Worker,
native D1, cookie, CSRF issuer, secure token generator or HTTP handler.
The server-owned trusted context / keys and opaque token MUST NOT be sourced
from untrusted HTTP parameters. Real key custody and issuer are NOT built.
"""
from __future__ import annotations

import hashlib
import hmac
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import re
import sqlite3

ROOT = Path(__file__).resolve().parents[2]


def load(name, relative):
    spec = spec_from_file_location(name, ROOT / relative)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


p120 = load("synthetic_p121_phase120",
            "d1-staging/phase120/trusted-v2-snapshot-offline.py")
base = p120.base
NoGo = base.NoGo

VERSION = "SYN_P121_ISSUER_V1"
AUDIENCE = "SYN_P121_SETUP_BFF"
ORIGIN = "https://setup.synthetic.invalid"
MAX_TICKET_AGE = 120
TOKEN = re.compile(r"^[A-Za-z0-9_-]{24,100}$")
SCHEMA = Path(__file__).with_name("isolated-once-issuer-overlay.sql")
TABLES = p120.TABLES | {"p121_issuer_tickets"}
DENIED = dict(p120.DENIED)
COMMITTED = dict(p120.COMMITTED)


def _route(audience, origin):
    if type(audience) is not str or type(origin) is not str or (
        audience != AUDIENCE or origin != ORIGIN
    ):
        raise NoGo("SYN_P121_WRONG_AUDIENCE_OR_ORIGIN")


def _token_hash(token):
    if type(token) is not str or TOKEN.fullmatch(token) is None:
        raise NoGo("SYN_P121_INVALID_FAKE_TOKEN")
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def _issuer_keys(issuer_ring):
    # Must include exactly one active signer; historical verify_only is allowed,
    # revoked historical keys always cause NoGo. Never use real secrets here.
    if type(issuer_ring) is not dict:
        raise NoGo("SYN_P121_BAD_ISSUER_RING")
    return base._ring(issuer_ring, active=True)


def _intent_mac(key, intent):
    return base.sign(key, [
        VERSION, "intent", intent["operation"], intent["operationId"],
        intent["payload"]
    ])


def _binding_mac(key, row):
    return base.sign(key, [
        VERSION, "ticket", row["token_hash"], row["operation_id"],
        row["operation"], row["intent_mac"], row["subject_hash"],
        row["actor_key"], row["session_hash"], row["browser_hash"],
        row["csrf_hash"], row["role_epoch"], row["audience"],
        row["origin"], row["issued_at"], row["expires_at"],
        row["issuer_key_id"]
    ])


def _schema(c):
    current = {r["name"] for r in c.execute(
        "SELECT name FROM sqlite_master WHERE type='table'"
    )}
    if current != TABLES or (
        c.execute("PRAGMA quick_check").fetchone()[0] != "ok"
    ) or c.execute("PRAGMA foreign_key_check").fetchone() is not None:
        raise NoGo("SYN_P121_STRICT_SEVEN_TABLES_NO_GO")


def _issuer_history(c, issuer_ring, generation):
    """Attest every ticket; each committed operation must have one consumed ticket.

    The raw original payload is never stored in an issuer ticket. Integrity
    means historical MACs are valid, NOT that plaintext can be recovered.
    """
    records = c.execute("SELECT * FROM p121_issuer_tickets").fetchall()
    consumed = 0
    for row in records:
        _, key = base._ring(issuer_ring, kid=row["issuer_key_id"])
        if not hmac.compare_digest(_binding_mac(key, row), row["binding_mac"]):
            raise NoGo("SYN_P121_ISSUER_MAC_TAMPERED")
        if row["audience"] != AUDIENCE or row["origin"] != ORIGIN or (
            row["expires_at"]-row["issued_at"] > MAX_TICKET_AGE
        ):
            raise NoGo("SYN_P121_TICKET_SCOPE_TAMPERED")
        if row["consumed_at"] is not None:
            consumed += 1
            if row["consumed_operation_id"] != row["operation_id"] or (
                row["consumed_at"] < row["issued_at"] or
                row["consumed_at"] > row["expires_at"]
            ):
                raise NoGo("SYN_P121_BAD_CONSUMPTION")
            rec = c.execute(
                "SELECT operation,expected_generation,subject_hash,actor_key "
                "FROM p116_commitments WHERE operation_id=?",
                (row["operation_id"],)
            ).fetchone()
            if rec is None or rec["operation"] != row["operation"] or (
                rec["subject_hash"] != row["subject_hash"] or
                rec["actor_key"] != row["actor_key"] or
                rec["expected_generation"] != (
                    0 if row["operation"] == "setup.admin" else 1
                )
            ):
                raise NoGo("SYN_P121_ORPHANED_CONSUMPTION")
    if consumed != generation:
        raise NoGo("SYN_P121_UNMATCHED_ISSUER_RECEIPT")


def _history(c, rings, issuer_ring, trusted):
    _schema(c)
    p120._secrets(rings, b"FICTITIOUS_UNUSED_IN_THIS_FUNCTION_LONG_32")
    _issuer_keys(issuer_ring)
    state = base.history_check(
        c, rings, trusted["subjectHash"], trusted["actorKey"]
    )
    p120._barrier_history(c, state)
    _issuer_history(c, issuer_ring, state["generation"])
    return state


def _trusted_preflight(c, stage, trusted, reauth_key):
    p120._authorization(c, trusted, reauth_key, stage)


def _verify_ticket_row(row, key, intent, trusted, token_hash, *,
                       audience, origin, require_fresh):
    if row is None or row["token_hash"] != token_hash or (
        row["operation_id"] != intent["operationId"] or
        row["operation"] != intent["operation"] or
        row["subject_hash"] != trusted["subjectHash"] or
        row["actor_key"] != trusted["actorKey"] or
        row["audience"] != audience or row["origin"] != origin
    ):
        raise NoGo("SYN_P121_TICKET_NOT_BOUND_TO_INTENT")
    if not hmac.compare_digest(row["intent_mac"], _intent_mac(key,intent)):
        raise NoGo("SYN_P121_TICKET_DIFFERENT_PAYLOAD")
    if not hmac.compare_digest(row["binding_mac"],_binding_mac(key,row)):
        raise NoGo("SYN_P121_INVALID_ISSUER_SIGNATURE")
    if require_fresh and (
        row["consumed_at"] is not None or
        row["session_hash"] != trusted["sessionHash"] or
        row["browser_hash"] != trusted["browserHash"] or
        row["csrf_hash"] != trusted["csrfHash"] or
        row["role_epoch"] != trusted["roleEpoch"] or
        not row["issued_at"] <= trusted["now"] <= row["expires_at"] or
        row["expires_at"] - row["issued_at"] > MAX_TICKET_AGE
    ):
        raise NoGo("SYN_P121_EXPIRED_REPLAY_OR_STALE_SESSION")


def issue_fixture_ticket(path, *, intent, trusted, rings, reauth_key,
                         issuer_ring, token, audience=AUDIENCE, origin=ORIGIN,
                         ttl=MAX_TICKET_AGE):
    """A *fictional internal issuer* records a bound ticket separately.

    Real issuer verification/secure token generation are NOT implemented.
    Token must be pre-generated by the test harness; never log/store raw token.
    """
    stage = p120._intent(intent)
    p120._ticket(trusted,admin=stage==0)
    p120._secrets(rings,reauth_key)
    _route(audience, origin)
    token_hash = _token_hash(token)
    kid, key = _issuer_keys(issuer_ring)
    if type(ttl) is not int or not 1 <= ttl <= MAX_TICKET_AGE:
        raise NoGo("SYN_P121_TTL_NO_GO")
    c = base._db(path)
    try:
        c.execute("BEGIN IMMEDIATE")
        state = _history(c, rings,issuer_ring,trusted)
        if state["generation"] != stage:
            raise NoGo("SYN_P121_STALE_ISSUER_GENERATION")
        _trusted_preflight(c,stage,trusted,reauth_key)
        active = c.execute(
            "SELECT expires_at FROM p117_auth_sessions "
            "WHERE session_hash=? AND revoked_at IS NULL",
            (trusted["sessionHash"],)
        ).fetchone()
        expires = min(trusted["now"]+ttl, active["expires_at"])
        if expires <= trusted["now"]:
            raise NoGo("SYN_P121_SESSION_EXPIRED_BEFORE_TICKET")
        row = {
            "token_hash":token_hash,"operation_id":intent["operationId"],
            "operation":intent["operation"],
            "intent_mac":_intent_mac(key,intent),
            "subject_hash":trusted["subjectHash"],"actor_key":trusted["actorKey"],
            "session_hash":trusted["sessionHash"],
            "browser_hash":trusted["browserHash"],
            "csrf_hash":trusted["csrfHash"],"role_epoch":trusted["roleEpoch"],
            "audience":audience,"origin":origin,
            "issued_at":trusted["now"],"expires_at":expires,
            "issuer_key_id":kid
        }
        row["binding_mac"] = _binding_mac(key,row)
        c.execute(
            "INSERT INTO p121_issuer_tickets "
            "(token_hash,operation_id,operation,intent_mac,subject_hash,"
            "actor_key,session_hash,browser_hash,csrf_hash,role_epoch,"
            "audience,origin,issued_at,expires_at,issuer_key_id,binding_mac) "
            "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            tuple(row.values())
        )
        _issuer_history(c,issuer_ring,state["generation"])
        c.commit()
        return {"status":"issued","expiresAt":expires}
    except (NoGo,p120.p119.NoGo,sqlite3.Error,TypeError,KeyError,ValueError):
        c.rollback()
        raise NoGo("SYN_P121_ISSUER_NO_GO") from None
    finally:
        c.close()


def atomic_attempt(path, *, intent, trusted, rings, reauth_key,
                   issuer_ring, token, audience=AUDIENCE, origin=ORIGIN,
                   fault_at=None):
    """Consume ticket + commit audit/role/session in ONE SQLite BEGIN IMMEDIATE.

    A failed transaction rolls back ticket consumption AND all Phase119 writes.
    Nothing in this method is a native D1 batch or a real server issuer.
    """
    stage = p120._intent(intent)
    p120._ticket(trusted, admin=stage==0)
    p120._secrets(rings,reauth_key)
    _route(audience,origin)
    token_hash = _token_hash(token)
    _issuer_keys(issuer_ring)
    c = base._db(path)
    try:
        c.execute("BEGIN IMMEDIATE")
        state = _history(c,rings,issuer_ring,trusted)
        if state["generation"] != stage:
            raise NoGo("SYN_P121_GENERATION_CHANGED")
        _trusted_preflight(c,stage,trusted,reauth_key)
        row = c.execute(
            "SELECT * FROM p121_issuer_tickets WHERE token_hash=?",
            (token_hash,)
        ).fetchone()
        if row is None:
            raise NoGo("SYN_P121_UNKNOWN_TICKET")
        _, key = base._ring(issuer_ring, kid=row["issuer_key_id"])
        # For a new write the issuer key MUST still be the active one.
        kid,_ = base._ring(issuer_ring, active=True)
        if kid != row["issuer_key_id"]:
            raise NoGo("SYN_P121_OLD_ISSUER_KEY_FOR_NEW_WRITE")
        _verify_ticket_row(row,key,intent,trusted,token_hash,
                           audience=audience,origin=origin,require_fresh=True)
        change = c.execute(
            "UPDATE p121_issuer_tickets "
            "SET consumed_at=?,consumed_operation_id=? "
            "WHERE token_hash=? AND operation_id=? AND consumed_at IS NULL "
            "AND expires_at>=? AND issued_at<=?",
            (trusted["now"],intent["operationId"],token_hash,
             intent["operationId"],trusted["now"],trusted["now"])
        )
        if change.rowcount != 1:
            raise NoGo("SYN_P121_CONSUME_CAS_ZERO_ROWS")
        if fault_at == "after_ticket_consumed":
            raise NoGo("SYN_P121_AFTER_TICKET_FAULT")
        plan = p120.p119.build_plan(
            p120._signed_context(intent,trusted,rings,stage,c)
        )
        valid_faults = {"after_ticket_consumed","before_commit"} | {
            "after_"+s["tag"] for s in plan
        }
        if fault_at is not None and fault_at not in valid_faults:
            raise NoGo("SYN_P121_UNRECOGNIZED_FAULT")
        for step in plan:
            c.execute(step["sql"],step["params"])
            if fault_at == "after_"+step["tag"]:
                raise NoGo("SYN_P121_SQL_FAULT")
        if fault_at == "before_commit":
            raise NoGo("SYN_P121_BEFORE_COMMIT_FAULT")
        _history(c,rings,issuer_ring,trusted)
        c.commit()
        return {
            "status":"committed","operationId":intent["operationId"],
            "generation":stage+1
        }
    except (NoGo,p120.p119.NoGo,sqlite3.Error,TypeError,KeyError,ValueError):
        c.rollback()
        raise NoGo("SYN_P121_WRITE_NO_GO") from None
    finally:
        c.close()


def readonly_reconcile(path, *, intent, current_trusted, rings,
                       reauth_key, issuer_ring, token,
                       audience=AUDIENCE, origin=ORIGIN):
    """Read-only lost-response proof; NEVER POST, issue or consume a new ticket."""
    c = None
    try:
        stage = p120._intent(intent)
        p120._ticket(current_trusted,admin=False)
        p120._secrets(rings,reauth_key)
        _route(audience,origin)
        token_hash = _token_hash(token)
        _issuer_keys(issuer_ring)
        c = p120.reader._readonly(path)
        c.execute("BEGIN")
        state = _history(c,rings,issuer_ring,current_trusted)
        if state["generation"] < stage+1:
            raise NoGo("SYN_P121_NOT_COMMITTED")
        p120._authorization(
            c,current_trusted,reauth_key,state["generation"]
        )
        row = c.execute(
            "SELECT * FROM p121_issuer_tickets WHERE token_hash=?",
            (token_hash,)
        ).fetchone()
        if row is None or row["consumed_at"] is None or (
            row["consumed_operation_id"] != intent["operationId"]
        ):
            raise NoGo("SYN_P121_NO_CONSUMED_WITNESS")
        _, key = base._ring(issuer_ring,kid=row["issuer_key_id"])
        _verify_ticket_row(row,key,intent,current_trusted,token_hash,
                           audience=audience,origin=origin,require_fresh=False)
        if (row["operation"]=="setup.admin") != (stage==0):
            raise NoGo("SYN_P121_OPERATION_KIND_MISMATCH")
        if not (row["issued_at"] <= row["consumed_at"] <= row["expires_at"]):
            raise NoGo("SYN_P121_CONSUMPTION_TIME_MISMATCH")
        rec = c.execute(
            "SELECT * FROM p116_commitments WHERE operation_id=?",
            (intent["operationId"],)
        ).fetchone()
        if rec is None or rec["expected_generation"] != stage or (
            rec["operation"] != intent["operation"] or
            rec["subject_hash"] != current_trusted["subjectHash"] or
            rec["actor_key"] != current_trusted["actorKey"]
        ):
            raise NoGo("SYN_P121_RECEIPT_MISSING")
        _, ck = base._ring(rings["commitment"],kid=rec["commitment_key_id"])
        expected = base.sign(ck,[
            base.VERSION,"payload-commitment",intent["operation"],
            intent["operationId"],stage,intent["payload"]
        ])
        if not hmac.compare_digest(expected,rec["commitment_mac"]):
            raise NoGo("SYN_P121_ORIGINAL_PAYLOAD_MISMATCH")
        c.rollback()
        return dict(COMMITTED)
    except (NoGo,p120.p119.NoGo,sqlite3.Error,TypeError,KeyError,ValueError,
            OSError,OverflowError):
        return dict(DENIED)
    finally:
        if c is not None:
            c.close()
