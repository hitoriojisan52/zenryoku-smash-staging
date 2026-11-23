#!/usr/bin/env python3
"""Phase112 SYNTHETIC READ-ONLY key-epoch/reauth audit preflight.

It consumes Phase108/109 SQLite plus an UNAPPLIED p112_ seal overlay in a
disposable local fixture. It does NOT mint identities, rotate real secrets,
create real receipt seals, issue cookies or permit any D1/Worker write.
"""
from __future__ import annotations

import hashlib
import hmac
import importlib.util
import json
from pathlib import Path
import re
import sqlite3

ROOT = Path(__file__).resolve().parents[2]
WRITER_PATH = ROOT / "d1-staging/phase109/atomic-setup-writer-offline.py"
spec = importlib.util.spec_from_file_location("phase112_writer_fixture", WRITER_PATH)
writer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(writer)
DENIED = {"status": "manual_review", "writeAllowed": False, "retryAllowed": False}
ACCEPTED = {"status": "committed", "writeAllowed": False, "retryAllowed": False}
KID = re.compile(r"^[A-Za-z0-9_-]{12,80}$")
SEAL_VERSION = "SYN_P112_V1"
REAUTH_LIMIT_SECONDS = 300


def _canonical(values):
    return json.dumps(values, ensure_ascii=False, separators=(",", ":"),
                      sort_keys=True).encode("utf-8")


def _mac(key, values):
    if not isinstance(key, bytes) or len(key) < 32:
        raise ValueError("invalid synthetic key")
    return hmac.new(key, _canonical(values), hashlib.sha256).hexdigest()


def _ring_key(ring, kid):
    # The injected ring is trusted SERVER-side synthetic material, not a
    # browser-provided key identifier or an on-disk secret table.
    if not isinstance(ring, dict) or not isinstance(kid, str) or not KID.fullmatch(kid):
        raise ValueError("invalid key id")
    record = ring.get(kid)
    if not isinstance(record, dict) or set(record) != {"key", "status"}:
        raise ValueError("missing key")
    if record["status"] not in ("active", "verify_only"):
        raise ValueError("retired or unavailable key")
    key = record["key"]
    if not isinstance(key, bytes) or len(key) < 32:
        raise ValueError("invalid key")
    return key


def _keyring_is_safe(ring):
    if not isinstance(ring, dict) or not ring:
        raise ValueError("no ring")
    active = sum(isinstance(r, dict) and r.get("status") == "active"
                 for r in ring.values())
    if active != 1:
        raise ValueError("ambiguous active key")
    # Fail if any ring entry has invalid metadata, even if not yet referenced.
    for kid, record in ring.items():
        if not isinstance(kid, str) or not KID.fullmatch(kid) or not isinstance(
            record, dict
        ) or set(record) != {"key", "status"} or record["status"] not in (
            "active", "verify_only", "revoked"
        ) or not isinstance(record["key"], bytes) or len(record["key"]) < 32:
            raise ValueError("invalid keyring")


def _seal_fields(op, receipt, kid, audit_kid):
    return [
        SEAL_VERSION, op["operation_id"], op["owner_subject_hash"],
        op["owner_actor_key"], op["operation"], op["expected_generation"],
        op["result"], receipt["resulting_generation"],
        receipt["intent_hmac"], kid, audit_kid
    ]


def _reauth_fields(session_hash, browser_hash, csrf_hash, subject, actor,
                   epoch, issued_at):
    return [SEAL_VERSION, "reauth", session_hash, browser_hash, csrf_hash,
            subject, actor, epoch, issued_at]


def _inspect(conn, *, operation, operation_id, expected_generation, payload,
             session_hash, browser_hash, csrf_hash, now, reauth_at,
             reauth_proof, reauth_key, intent_keys, audit_keys):
    records = list(conn.execute(writer.READ_SQL, {
        "session_hash": session_hash, "browser_hash": browser_hash,
        "csrf_hash": csrf_hash, "now": now
    }))
    state, history = writer._consistent(records)
    generation = state["generation"]
    if generation == 0 or state["revision"] != generation + 1 or (
        len(history) != generation
    ):
        raise ValueError("no committed canonical history")
    owner = conn.execute(
        "SELECT g.subject_hash,g.actor_key,g.role_epoch "
        "FROM p108_sessions s JOIN p108_grants g ON "
        "s.subject_hash=g.subject_hash AND s.actor_key=g.actor_key "
        "WHERE s.session_hash=? AND g.active=1",
        (session_hash,)
    ).fetchone()
    if not owner or owner["actor_key"] != state["owner_actor_key"] or (
        owner["role_epoch"] != state["authority_epoch"]
    ):
        raise ValueError("current owner or epoch mismatch")
    subject, actor = owner["subject_hash"], owner["actor_key"]
    if now < reauth_at or now - reauth_at > REAUTH_LIMIT_SECONDS or (
        not hmac.compare_digest(
            _mac(reauth_key, _reauth_fields(
                session_hash, browser_hash, csrf_hash, subject, actor,
                state["authority_epoch"], reauth_at
            )), reauth_proof
        )
    ):
        raise ValueError("missing recent session-bound reauthentication")
    ops = conn.execute(
        "SELECT * FROM p108_setup_operations ORDER BY expected_generation"
    ).fetchall()
    receipts = conn.execute(
        "SELECT * FROM p109_write_receipts ORDER BY expected_generation"
    ).fetchall()
    seals = conn.execute(
        "SELECT * FROM p112_receipt_seals ORDER BY operation_id"
    ).fetchall()
    if len(ops) != generation or len(receipts) != generation or (
        len(seals) != generation
    ):
        raise ValueError("missing audit or seal")
    seals_by_id = {r["operation_id"]: r for r in seals}
    if len(seals_by_id) != len(seals):
        raise ValueError("duplicate seal")
    admins = conn.execute("SELECT * FROM p109_admin_witness").fetchall()
    openings = conn.execute("SELECT * FROM p109_opening_witness").fetchall()
    if len(admins) != int(generation >= 1) or len(openings) != int(
        generation == 2
    ):
        raise ValueError("missing business witness")
    if generation >= 1 and not (
        admins[0]["singleton"] == 1 and
        admins[0]["operation_id"] == ops[0]["operation_id"] and
        admins[0]["owner_subject_hash"] == subject and
        admins[0]["owner_actor_key"] == actor
    ):
        raise ValueError("admin witness mismatch")
    if generation == 2:
        date, yen = openings[0]["opening_date"], openings[0]["amount_yen"]
        writer._validate("setup.opening", "SYN_P112_WITNESS_CHECK", 1, {
            "openingDate": date, "amountYen": yen
        })
        if openings[0]["singleton"] != 1 or (
            openings[0]["operation_id"] != ops[1]["operation_id"]
        ):
            raise ValueError("opening witness mismatch")

    matched = False
    for index, (op, receipt) in enumerate(zip(ops, receipts)):
        name = "setup.admin" if index == 0 else "setup.opening"
        if not (
            op["operation"] == receipt["operation"] == name and
            op["operation_id"] == receipt["operation_id"] and
            op["expected_generation"] == receipt["expected_generation"] == index and
            op["owner_subject_hash"] == receipt["owner_subject_hash"] == subject and
            op["owner_actor_key"] == receipt["owner_actor_key"] == actor and
            op["result"] == "committed" and
            receipt["resulting_generation"] == index + 1
        ):
            raise ValueError("audit and receipt disagree")
        seal = seals_by_id.get(op["operation_id"])
        if not seal:
            raise ValueError("missing operation seal")
        intent_key = _ring_key(intent_keys, seal["intent_key_id"])
        audit_key = _ring_key(audit_keys, seal["audit_key_id"])
        expected_seal = _mac(audit_key, _seal_fields(
            op, receipt, seal["intent_key_id"], seal["audit_key_id"]
        ))
        if not hmac.compare_digest(expected_seal, seal["seal_hmac"]):
            raise ValueError("tampered seal or key id")
        # The opening witness is enough to recheck its submitted business
        # fields using its OWN historical key, not the current active key.
        if index == 1:
            opening_payload = {
                "openingDate": openings[0]["opening_date"],
                "amountYen": openings[0]["amount_yen"]
            }
            expected_intent = writer._intent_mac(
                intent_key, name, op["operation_id"], index,
                opening_payload
            )
            if not hmac.compare_digest(expected_intent, receipt["intent_hmac"]):
                raise ValueError("opening receipt altered")
        # For admin, raw names are intentionally not persisted. Seal verifies
        # committed receipt metadata, not the unknown original admin fields.
        if op["operation_id"] == operation_id:
            if name != operation or index != expected_generation:
                raise ValueError("operation mismatch")
            expected_intent = writer._intent_mac(
                intent_key, name, operation_id, expected_generation, payload
            )
            if not hmac.compare_digest(expected_intent, receipt["intent_hmac"]):
                raise ValueError("requested intent changed")
            matched = True
    if not matched:
        raise ValueError("original operation absent")
    return dict(ACCEPTED)


def reconcile(db_path, *, operation, operation_id, expected_generation, payload,
              session_hash, browser_hash, csrf_hash, now,
              reauth_at, reauth_proof, reauth_key,
              intent_keys, audit_keys):
    """Synthetic-only verification. Every result forbids new writes/retries."""
    conn = None
    try:
        writer._validate(operation, operation_id, expected_generation, payload)
        if any(not isinstance(v, str) or not writer.HASH.fullmatch(v)
               for v in (session_hash, browser_hash, csrf_hash)):
            return dict(DENIED)
        if type(now) is not int or now <= 0 or type(reauth_at) is not int or (
            reauth_at <= 0
        ) or not isinstance(reauth_proof, str) or not writer.HASH.fullmatch(
            reauth_proof
        ):
            return dict(DENIED)
        _keyring_is_safe(intent_keys)
        _keyring_is_safe(audit_keys)
        uri = Path(db_path).resolve().as_uri() + "?mode=ro"
        conn = sqlite3.connect(uri, uri=True, isolation_level=None, timeout=3)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA query_only=ON")
        conn.execute("BEGIN")
        result = _inspect(
            conn, operation=operation, operation_id=operation_id,
            expected_generation=expected_generation, payload=payload,
            session_hash=session_hash, browser_hash=browser_hash,
            csrf_hash=csrf_hash, now=now, reauth_at=reauth_at,
            reauth_proof=reauth_proof, reauth_key=reauth_key,
            intent_keys=intent_keys, audit_keys=audit_keys
        )
        conn.rollback()
        return result
    except (sqlite3.Error, ValueError, TypeError, OSError, writer.OfflineNoGo):
        return dict(DENIED)
    finally:
        if conn is not None:
            conn.close()
