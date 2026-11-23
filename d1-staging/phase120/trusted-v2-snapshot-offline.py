#!/usr/bin/env python3
"""Phase120 SYNTHETIC local SQLite trusted-fixture wrapper for Phase119 SQL plan.

No web/API/native D1/LINE support. All identity/role/CSRF/session context,
reauth key and HMAC key rings must originate from a fictional SERVER fixture,
NEVER from client intent. The trusted dict is NOT a real security boundary:
in production it MUST be replaced by independently verified OIDC/Cookie/BFF.
"""
from __future__ import annotations

import hmac
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[2]


def _load(name, file):
    spec = spec_from_file_location(name, ROOT / file)
    mod = module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


base = _load("syn_p120_v2_base", "d1-staging/phase116/privacy-intent-commitment-offline.py")
p119 = _load("syn_p120_sql_plan", "d1-staging/phase119/v2-batch-auth-audit-plan-offline.py")
reader = _load("syn_p120_old_reader", "d1-staging/phase117/v2-restart-receipt-readonly-offline.py")

NoGo = base.NoGo
TABLES = frozenset({
    "p116_state", "p116_commitments", "p116_audit",
    "p117_auth_grants", "p117_auth_sessions", "p119_barriers",
})
AUTH = frozenset({
    "subjectHash", "actorKey", "sessionHash", "browserHash", "csrfHash",
    "roleEpoch", "now", "reauthAt", "reauthProof",
})
ADMIN = frozenset({
    "nextRoleEpoch", "nextSessionHash", "nextBrowserHash",
    "nextCsrfHash", "nextExpiresAt",
})
DENIED = {"status": "manual_review", "writeAllowed": False, "retryAllowed": False}
COMMITTED = {"status": "committed", "writeAllowed": False, "retryAllowed": False}


def _intent(intent):
    if type(intent) is not dict or set(intent) != {
        "operation", "operationId", "payload"
    }:
        raise NoGo("SYN_P120_CLIENT_INTENT_FIELDS_NO_GO")
    return base._validate(intent["operation"], intent["operationId"],
                          intent["payload"])


def _ticket(ticket, *, admin=False):
    if type(ticket) is not dict or set(ticket) != (AUTH | ADMIN if admin else AUTH):
        raise NoGo("SYN_P120_UNTRUSTED_TICKET_SHAPE")
    if (not p119._hash(ticket["subjectHash"]) or
        not p119._id(ticket["actorKey"]) or
        not p119._id(ticket["roleEpoch"]) or any(
            not p119._hash(ticket[k]) for k in (
                "sessionHash","browserHash","csrfHash","reauthProof"
            )
        ) or type(ticket["now"]) is not int or ticket["now"] <= 0 or
        type(ticket["reauthAt"]) is not int or
        ticket["reauthAt"] <= 0 or ticket["reauthAt"] > ticket["now"] or
        ticket["now"]-ticket["reauthAt"] > reader.REAUTH_MAX_AGE):
        raise NoGo("SYN_P120_INVALID_SERVER_TICKET")
    if admin and (not p119._id(ticket["nextRoleEpoch"]) or (
        ticket["nextRoleEpoch"] == ticket["roleEpoch"]
    ) or any(not p119._hash(ticket[k]) for k in (
        "nextSessionHash","nextBrowserHash","nextCsrfHash"
    )) or ticket["nextSessionHash"] == ticket["sessionHash"] or (
        ticket["nextCsrfHash"] == ticket["csrfHash"]
    ) or type(ticket["nextExpiresAt"]) is not int or (
        ticket["nextExpiresAt"] <= ticket["now"]
    )):
        raise NoGo("SYN_P120_INVALID_NEXT_SESSION")


def _secrets(rings, reauth_key):
    if (type(reauth_key) is not bytes or len(reauth_key) < 32 or
        type(rings) is not dict or set(rings) != {
            "commitment","receipt","audit"
        }):
        raise NoGo("SYN_P120_MISSING_FAKE_SERVER_SECRETS")
    for name in ("commitment","receipt","audit"):
        base._ring(rings[name],active=True)


def _schema(c):
    tables = {row["name"] for row in c.execute(
        "SELECT name FROM sqlite_master WHERE type='table'"
    )}
    if tables != TABLES or (
        c.execute("PRAGMA quick_check").fetchone()[0] != "ok"
    ) or c.execute("PRAGMA foreign_key_check").fetchone() is not None:
        raise NoGo("SYN_P120_WRONG_ISOLATED_SCHEMA")


def _barrier_history(c, state):
    """Verify ALL historical p119 witness rows, not only current opId."""
    ops = c.execute(
        "SELECT operation_id,operation,expected_generation "
        "FROM p116_commitments ORDER BY expected_generation"
    ).fetchall()
    expected = {}
    for op in ops:
        generation = op["expected_generation"]
        if generation not in (0, 1):
            raise NoGo("SYN_P120_UNKNOWN_GENERATION")
        tags = {"preflight","final","state","commitment","audit"}
        if generation == 0:
            tags |= {"grant","revoke_session","new_session"}
        expected[op["operation_id"]] = tags
    if len(ops) != state["generation"]:
        raise NoGo("SYN_P120_WITNESS_STATE_MISMATCH")
    rows = c.execute(
        "SELECT operation_id,step,changed FROM p119_barriers"
    ).fetchall()
    if len(rows) != sum(map(len,expected.values())):
        raise NoGo("SYN_P120_WITNESS_COUNT_MISMATCH")
    actual = {}
    for row in rows:
        if row["changed"] != 1:
            raise NoGo("SYN_P120_MALFORMED_BARRIER")
        actual.setdefault(row["operation_id"], set()).add(row["step"])
    if actual != expected:
        raise NoGo("SYN_P120_MISSING_OR_EXTRA_WITNESS")


def _history(c, rings, ticket):
    _schema(c)
    state = base.history_check(
        c, rings, ticket["subjectHash"], ticket["actorKey"]
    )  # full historical receipt + audit seal MAC verification in this tx
    _barrier_history(c,state)
    return state


def _authorization(c, ticket, reauth_key, stage):
    owner,actor = ticket["subjectHash"], ticket["actorKey"]
    grant_rows = c.execute("SELECT * FROM p117_auth_grants").fetchall()
    sessions = c.execute("SELECT * FROM p117_auth_sessions").fetchall()
    role = "bootstrap" if stage == 0 else "admin"
    if (len(grant_rows) != 1 or
        len(sessions) != (1 if stage == 0 else 2) or
        sum(s["revoked_at"] is None for s in sessions) != 1 or
        (stage != 0 and sum(s["revoked_at"] is not None for s in sessions) != 1)):
        raise NoGo("SYN_P120_AMBIGUOUS_AUTHORIZATION")
    grant = grant_rows[0]
    if (grant["subject_hash"] != owner or grant["actor_key"] != actor or
        grant["role"] != role or grant["role_epoch"] != ticket["roleEpoch"] or
        grant["active"] != 1):
        raise NoGo("SYN_P120_STALE_AUTHORIZATION")
    active = [s for s in sessions if s["revoked_at"] is None][0]
    if (active["session_hash"] != ticket["sessionHash"] or
        active["subject_hash"] != owner or active["actor_key"] != actor or
        active["browser_hash"] != ticket["browserHash"] or
        active["csrf_hash"] != ticket["csrfHash"] or
        active["expires_at"] <= ticket["now"]):
        raise NoGo("SYN_P120_STALE_SESSION")
    proof = reader.reauth_fixture_proof(
        reauth_key, session_hash=ticket["sessionHash"],
        browser_hash=ticket["browserHash"],csrf_hash=ticket["csrfHash"],
        subject=owner,actor=actor,role_epoch=ticket["roleEpoch"],
        issued_at=ticket["reauthAt"]
    )
    if not hmac.compare_digest(proof,ticket["reauthProof"]):
        raise NoGo("SYN_P120_INVALID_REAUTH_PROOF")


def _signed_context(intent, ticket, rings, stage, c):
    """Only server-owned fictional keys generate MACs, not untrusted fields."""
    op,opid = intent["operation"],intent["operationId"]
    cid,ckey = base._ring(rings["commitment"],active=True)
    rid,rkey = base._ring(rings["receipt"],active=True)
    aid,akey = base._ring(rings["audit"],active=True)
    commit = base.sign(ckey,[base.VERSION,"payload-commitment",op,opid,
                             stage,intent["payload"]])
    receipt = base.sign(rkey,[base.VERSION,"receipt",op,opid,
                             stage,commit,cid])
    seal = base.sign(akey,[base.VERSION,"audit",opid,ticket["subjectHash"],
                          ticket["actorKey"],op,stage,receipt,rid,aid])
    ctx = {
        "operation":op,"operationId":opid,"expectedGeneration":stage,
        "subjectHash":ticket["subjectHash"],"actorKey":ticket["actorKey"],
        "sessionHash":ticket["sessionHash"],"browserHash":ticket["browserHash"],
        "csrfHash":ticket["csrfHash"],"roleEpoch":ticket["roleEpoch"],
        "now":ticket["now"],
        "commitmentMac":commit,"commitmentKeyId":cid,
        "receiptMac":receipt,"receiptKeyId":rid,
        "sealMac":seal,"auditKeyId":aid
    }
    if stage == 0:
        ctx.update({
            "nextRoleEpoch":ticket["nextRoleEpoch"],
            "nextSessionHash":ticket["nextSessionHash"],
            "nextBrowserHash":ticket["nextBrowserHash"],
            "nextCsrfHash":ticket["nextCsrfHash"],
            "nextExpiresAt":ticket["nextExpiresAt"],
        })
    else:
        prev = c.execute(
            "SELECT * FROM p116_commitments WHERE expected_generation=0"
        ).fetchone()
        if prev is None:
            raise NoGo("SYN_P120_MISSING_PREVIOUS_OPERATION")
        ctx.update({
            "previousOperationId":prev["operation_id"],
            "previousCommitmentMac":prev["commitment_mac"],
            "previousReceiptMac":prev["receipt_mac"],
            "previousSealMac":prev["seal_mac"]
        })
    return ctx


def atomic_attempt(path, *, intent, trusted, rings, reauth_key,
                   fault_after=None):
    """Whole fictional authority+history+CAS/write/verify in one SQLite tx.

    `trusted` is a server-only TEST FIXTURE, never a client argument in BFF.
    No automatic replay on errors; lost response must call readonly_reconcile.
    """
    stage = _intent(intent)
    _ticket(trusted,admin=(stage==0))
    _secrets(rings,reauth_key)
    c = base._db(path)
    try:
        c.execute("BEGIN IMMEDIATE")
        state = _history(c,rings,trusted)
        if state["generation"] != stage:
            raise NoGo("SYN_P120_STALE_GENERATION")
        _authorization(c,trusted,reauth_key,stage)
        plan = p119.build_plan(_signed_context(intent,trusted,rings,stage,c))
        if fault_after is not None and fault_after not in {
            step["tag"] for step in plan
        }:
            raise NoGo("SYN_P120_BAD_FAULT")
        for step in plan:
            c.execute(step["sql"],step["params"])
            if step["tag"] == fault_after:
                raise NoGo("SYN_P120_INJECTED_FAULT")
        # All historical v2 HMACs and all p119 barriers in the same tx,
        # including the new operation before committing.
        _history(c,rings,trusted)
        c.commit()
        return {"status":"committed","operationId":intent["operationId"],
                "generation":stage+1}
    except (NoGo,sqlite3.Error,TypeError,KeyError,ValueError):
        c.rollback()
        raise NoGo("SYN_P120_NO_GO") from None
    finally:
        c.close()


def readonly_reconcile(path, *, intent, trusted, rings, reauth_key):
    """One query_only snapshot, never writes or issues an operation ID."""
    c = None
    try:
        stage = _intent(intent)
        _ticket(trusted,admin=False)
        _secrets(rings,reauth_key)
        c = reader._readonly(path)
        c.execute("BEGIN")
        state = _history(c,rings,trusted)
        if state["generation"] < stage+1:
            raise NoGo("SYN_P120_NOT_COMMITTED")
        _authorization(c,trusted,reauth_key,state["generation"])
        rec = c.execute(
            "SELECT * FROM p116_commitments WHERE operation_id=?",
            (intent["operationId"],)
        ).fetchone()
        audit = c.execute(
            "SELECT result FROM p116_audit WHERE operation_id=?",
            (intent["operationId"],)
        ).fetchone()
        if (rec is None or audit is None or
            audit["result"] != "committed" or
            rec["operation"] != intent["operation"] or
            rec["expected_generation"] != stage or
            rec["subject_hash"] != trusted["subjectHash"] or
            rec["actor_key"] != trusted["actorKey"]):
            raise NoGo("SYN_P120_OPERATION_NOT_FOUND")
        _,key = base._ring(rings["commitment"],kid=rec["commitment_key_id"])
        commitment = base.sign(key,[
            base.VERSION,"payload-commitment",intent["operation"],
            intent["operationId"],stage,intent["payload"]
        ])
        if not hmac.compare_digest(commitment,rec["commitment_mac"]):
            raise NoGo("SYN_P120_ORIGINAL_INTENT_MISMATCH")
        c.rollback()
        return dict(COMMITTED)
    except (NoGo,sqlite3.Error,TypeError,ValueError,KeyError,OSError,
            OverflowError):
        return dict(DENIED)
    finally:
        if c is not None:
            c.close()
