#!/usr/bin/env python3
"""Phase116 SYNTHETIC privacy commitment writer; isolated local SQLite ONLY.

A v2 MAC over a keyed commitment can be reverified without keeping raw name
fields, but DOES NOT prove historic original plaintext without that plaintext.
No API/Cloudflare/LINE/real key support. Not compatible with Phase109/112 MACs.
"""
from __future__ import annotations
import datetime
import hashlib
import hmac
import json
from pathlib import Path
import re
import sqlite3

SCHEMA = Path(__file__).with_name("isolated-privacy-commitment-overlay.sql")
ID = re.compile(r"^[A-Za-z0-9_-]{12,80}$")
HASH = re.compile(r"^[0-9a-f]{64}$")
VERSION = "SYN_P116_V2"


class NoGo(ValueError):
    pass


def canonical(values):
    return json.dumps(values, ensure_ascii=False, sort_keys=True,
                      separators=(",", ":")).encode("utf-8")


def sign(key, values):
    if type(key) is not bytes or len(key) < 32:
        raise NoGo("unsafe test key")
    return hmac.new(key, canonical(values), hashlib.sha256).hexdigest()


def _ring(ring, *, active=False, kid=None):
    if not isinstance(ring, dict) or not ring:
        raise NoGo("missing synthetic ring")
    acts = []
    for name, rec in ring.items():
        if not isinstance(name, str) or not ID.fullmatch(name) or (
            not isinstance(rec, dict) or set(rec) != {"status", "key"} or
            rec["status"] not in ("active", "verify_only", "revoked") or
            type(rec["key"]) is not bytes or len(rec["key"]) < 32
        ):
            raise NoGo("bad synthetic key metadata")
        if rec["status"] == "active":
            acts.append(name)
    if len(acts) != 1:
        raise NoGo("ambiguous active signer")
    selected = acts[0] if active else kid
    if selected not in ring or ring[selected]["status"] == "revoked":
        raise NoGo("historical key unavailable")
    return selected, ring[selected]["key"]


def _validate(operation, opid, payload):
    generation = {"setup.admin": 0, "setup.opening": 1}.get(operation, -1)
    if generation < 0 or not isinstance(opid, str) or not ID.fullmatch(opid) or (
        type(payload) is not dict
    ):
        raise NoGo("bad synthetic intent")
    if generation == 0:
        if set(payload) != {"displayName", "nameKana"} or any(
            type(payload[k]) is not str or not payload[k].strip() or
            len(payload[k]) > 100 for k in ("displayName", "nameKana")
        ):
            raise NoGo("invalid synthetic admin intent")
    else:
        if set(payload) != {"openingDate", "amountYen"} or (
            type(payload["amountYen"]) is not int or
            not 0 <= payload["amountYen"] <= 9007199254740991
        ):
            raise NoGo("invalid synthetic opening")
        value = payload["openingDate"]
        if type(value) is not str or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            raise NoGo("invalid synthetic date")
        try:
            if datetime.date.fromisoformat(value).isoformat() != value:
                raise ValueError()
        except ValueError:
            raise NoGo("invalid synthetic date") from None
    return generation


def _db(path):
    p = Path(path)
    if (p.name != "SYN-p116.sqlite" or
        not p.parent.name.startswith("SYN-p116-") or
        not p.parent.is_dir() or p.parent.is_symlink() or p.is_symlink() or
        p.parent.resolve() != p.parent.absolute()):
        raise NoGo("non-disposable database path")
    c = sqlite3.connect(str(p), timeout=15, isolation_level=None)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    return c


def init(path, subject, actor):
    if not HASH.fullmatch(subject) or not ID.fullmatch(actor):
        raise NoGo("invalid synthetic owner")
    c = _db(path)
    try:
        c.executescript(SCHEMA.read_text())
        c.execute("INSERT INTO p116_state VALUES(1,0,1,?,?)", (subject, actor))
    finally:
        c.close()


def history_check(c, rings, subject, actor):
    """Within an existing SQLite transaction: verify retained MAC linkage.

    Original private payload is intentionally absent. The stored commitment
    can be MAC-verified, but NOT independently re-derived from erased plaintext.
    """
    state = c.execute("SELECT * FROM p116_state WHERE singleton=1").fetchone()
    if state is None or state["owner_subject_hash"] != subject or (
        state["owner_actor_key"] != actor or
        state["revision"] != state["generation"]+1
    ):
        raise NoGo("state/owner mismatch")
    ops = c.execute(
        "SELECT * FROM p116_commitments ORDER BY expected_generation"
    ).fetchall()
    audit = c.execute("SELECT * FROM p116_audit").fetchall()
    if len(ops) != len(audit) or len(ops) != state["generation"]:
        raise NoGo("incomplete history")
    if {a["operation_id"] for a in audit} != {
        o["operation_id"] for o in ops
    } or any(a["result"] != "committed" for a in audit):
        raise NoGo("missing audit witness")
    for i, op in enumerate(ops):
        kind = "setup.admin" if i == 0 else "setup.opening"
        if op["operation"] != kind or op["expected_generation"] != i or (
            op["subject_hash"] != subject or op["actor_key"] != actor or
            not HASH.fullmatch(op["commitment_mac"]) or
            not HASH.fullmatch(op["receipt_mac"]) or
            not HASH.fullmatch(op["seal_mac"])
        ):
            raise NoGo("history provenance mismatch")
        _ring(rings["commitment"], kid=op["commitment_key_id"])
        _, receipt_key = _ring(rings["receipt"], kid=op["receipt_key_id"])
        _, audit_key = _ring(rings["audit"], kid=op["audit_key_id"])
        receipt = sign(receipt_key,[VERSION,"receipt",kind,op["operation_id"],
                                    i,op["commitment_mac"],
                                    op["commitment_key_id"]])
        seal = sign(audit_key,[VERSION,"audit",op["operation_id"],subject,
                               actor,kind,i,receipt,op["receipt_key_id"],
                               op["audit_key_id"]])
        if not hmac.compare_digest(receipt,op["receipt_mac"]) or (
            not hmac.compare_digest(seal,op["seal_mac"])
        ):
            raise NoGo("signed history tampered")
    return state


def attempt(path, *, operation, operation_id, payload, subject, actor,
            rings, fault=None, _preflight=None, _before_commit=None):
    """Synthetic atomic COMMIT only. No genuine server authentication.

    Optional PRIVATE Phase118 fixture hooks run on the SAME SQLite connection;
    both default to None and do not change any existing Phase116 callers.
    Never expose these hooks to HTTP, production or a caller-controlled BFF.
    """
    generation = _validate(operation, operation_id, payload)
    if not HASH.fullmatch(subject) or not ID.fullmatch(actor):
        raise NoGo("unsafe synthetic owner")
    if not isinstance(rings, dict) or set(rings) != {
        "commitment","receipt","audit"
    }:
        raise NoGo("missing synthetic keys")
    if ((_preflight is None) != (_before_commit is None)) or (
        _preflight is not None and not callable(_preflight)
    ) or (
        _before_commit is not None and not callable(_before_commit)
    ):
        # Synthetic auth verification and auth mutation are indivisible.
        # A partially supplied hook pair must never silently bypass either.
        raise NoGo("invalid private synthetic hook pair")
    c = _db(path)
    try:
        c.execute("BEGIN IMMEDIATE")
        state = history_check(c,rings,subject,actor)
        if state["generation"] != generation:
            raise NoGo("conflicting/duplicate generation")
        if _preflight is not None:
            _preflight(c, state, generation)
        commitment_id,commitment_key = _ring(rings["commitment"],active=True)
        receipt_id,receipt_key = _ring(rings["receipt"],active=True)
        audit_id,audit_key = _ring(rings["audit"],active=True)
        commitment = sign(commitment_key,[
            VERSION,"payload-commitment",operation,operation_id,
            generation,payload
        ])
        receipt = sign(receipt_key,[
            VERSION,"receipt",operation,operation_id,generation,
            commitment,commitment_id
        ])
        seal = sign(audit_key,[
            VERSION,"audit",operation_id,subject,actor,operation,
            generation,receipt,receipt_id,audit_id
        ])
        result = c.execute(
            "UPDATE p116_state SET generation=?,revision=revision+1 "
            "WHERE singleton=1 AND generation=? AND revision=? "
            "AND owner_subject_hash=? AND owner_actor_key=?",
            (generation+1,generation,generation+1,subject,actor)
        )
        if result.rowcount != 1 or fault == "after_state":
            raise NoGo("synthetic state CAS failure")
        c.execute(
            "INSERT INTO p116_commitments VALUES(?,?,?,?,?,?,?,?,?,?,?)",
            (operation_id,operation,generation,subject,actor,commitment,
             commitment_id,receipt,receipt_id,seal,audit_id)
        )
        if fault == "after_commitment":
            raise NoGo("fault injection")
        c.execute(
            "INSERT INTO p116_audit VALUES(?,'committed')", (operation_id,)
        )
        if fault == "after_audit":
            raise NoGo("fault injection")
        # Recheck within same SQLite transaction, including the new record.
        history_check(c,rings,subject,actor)
        if _before_commit is not None:
            _before_commit(c, state, generation)
        if fault == "before_commit":
            raise NoGo("fault injection")
        c.commit()
        return {"status":"committed","operationId":operation_id,
                "generation":generation+1}
    except (NoGo,sqlite3.Error):
        c.rollback()
        raise NoGo("SYN_P116_NO_GO") from None
    finally:
        c.close()
