#!/usr/bin/env python3
"""Phase113 wholly synthetic SQLite atomic key-id/receipt-seal writer adapter.

Never attach to Cloudflare D1, LINE, Sheets, real secrets, or a business API.
Uses disabled-by-default Phase109 internal callbacks in the SAME BEGIN IMMEDIATE
transaction, never a read-then-write call across independent connections.
"""
from __future__ import annotations

import datetime
import hmac
import importlib.util
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[2]


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


base = _load("phase113_legacy_writer",
             ROOT / "d1-staging/phase109/atomic-setup-writer-offline.py")
policy = _load("phase113_key_policy",
               ROOT / "d1-staging/phase112/key-epoch-restart-readonly-offline.py")
OfflineNoGo = base.OfflineNoGo


def _check_history(conn, state, subject, actor, intent_keys, audit_keys):
    """Verify all old receipts and seals under the same SQLite writer lock."""
    generation = state["generation"]
    if state["revision"] != generation + 1:
        raise OfflineNoGo()
    grant = conn.execute(
        "SELECT role,role_epoch,active FROM p108_grants "
        "WHERE subject_hash=? AND actor_key=?",
        (subject, actor)
    ).fetchone()
    registry = conn.execute(
        "SELECT setup_revision,authority_epoch,history_complete "
        "FROM p108_registry_witness WHERE owner_subject_hash=? "
        "AND owner_actor_key=?",
        (subject, actor)
    ).fetchone()
    if not grant or not registry or grant["active"] != 1 or (
        grant["role"] != ("bootstrap" if generation == 0 else "admin")
    ) or registry["history_complete"] != 1 or (
        registry["setup_revision"] != state["revision"]
    ) or registry["authority_epoch"] != grant["role_epoch"]:
        raise OfflineNoGo()
    ops = conn.execute(
        "SELECT * FROM p108_setup_operations ORDER BY expected_generation"
    ).fetchall()
    receipts = conn.execute(
        "SELECT * FROM p109_write_receipts ORDER BY expected_generation"
    ).fetchall()
    seals = conn.execute("SELECT * FROM p112_receipt_seals").fetchall()
    if not (len(ops) == len(receipts) == len(seals) == generation):
        raise OfflineNoGo()
    by_operation = {s["operation_id"]: s for s in seals}
    if len(by_operation) != len(seals):
        raise OfflineNoGo()
    admins = conn.execute("SELECT * FROM p109_admin_witness").fetchall()
    openings = conn.execute("SELECT * FROM p109_opening_witness").fetchall()
    if len(admins) != int(generation >= 1) or len(openings) != int(
        generation == 2
    ):
        raise OfflineNoGo()
    if generation >= 1:
        admin = admins[0]
        if not (admin["singleton"] == 1 and
                admin["owner_subject_hash"] == subject and
                admin["owner_actor_key"] == actor and
                admin["operation_id"] == ops[0]["operation_id"]):
            raise OfflineNoGo()
    for index, (op, receipt) in enumerate(zip(ops, receipts)):
        kind = "setup.admin" if index == 0 else "setup.opening"
        if not (
            op["operation"] == receipt["operation"] == kind and
            op["operation_id"] == receipt["operation_id"] and
            op["expected_generation"] == receipt["expected_generation"] == index and
            receipt["resulting_generation"] == index + 1 and
            op["owner_subject_hash"] == receipt["owner_subject_hash"] == subject and
            op["owner_actor_key"] == receipt["owner_actor_key"] == actor and
            op["result"] == "committed"
        ):
            raise OfflineNoGo()
        seal = by_operation.get(op["operation_id"])
        if seal is None:
            raise OfflineNoGo()
        try:
            intent_key = policy._ring_key(intent_keys, seal["intent_key_id"])
            audit_key = policy._ring_key(audit_keys, seal["audit_key_id"])
            signed = policy._mac(
                audit_key, policy._seal_fields(
                    op, receipt, seal["intent_key_id"], seal["audit_key_id"]
                )
            )
            if not hmac.compare_digest(signed, seal["seal_hmac"]):
                raise OfflineNoGo()
            if index == 1:
                opening = openings[0]
                if opening["singleton"] != 1 or (
                    opening["operation_id"] != op["operation_id"]
                ):
                    raise OfflineNoGo()
                date, yen = opening["opening_date"], opening["amount_yen"]
                base._validate("setup.opening", op["operation_id"], 1, {
                    "openingDate": date, "amountYen": yen
                })
                expected = base._intent_mac(
                    intent_key, "setup.opening", op["operation_id"], 1,
                    {"openingDate": date, "amountYen": yen}
                )
                if not hmac.compare_digest(expected, receipt["intent_hmac"]):
                    raise OfflineNoGo()
        except (ValueError, TypeError, sqlite3.Error):
            raise OfflineNoGo() from None


def atomic_attempt(db_path, *, operation, operation_id, expected_generation,
                   payload, session_hash, browser_hash, csrf_hash, now,
                   reauth_at, reauth_proof, reauth_key,
                   intent_key_id, audit_key_id, intent_keys, audit_keys,
                   next_role_epoch="SYN_P113_ADMIN_EPOCH_123", fault_at=None):
    """Run Phase109 and p112 seal in ONE synthetic SQLite transaction.

    Server-owned keyring/reauth values are injected in offline tests. Caller
    cannot select untrusted role/owner; no production HTTP handler exists.
    """
    base._validate(operation, operation_id, expected_generation, payload)
    try:
        policy._keyring_is_safe(intent_keys)
        policy._keyring_is_safe(audit_keys)
        chosen_intent_key = policy._ring_key(intent_keys, intent_key_id)
        chosen_audit_key = policy._ring_key(audit_keys, audit_key_id)
        if not isinstance(reauth_proof, str) or not base.HASH.fullmatch(
            reauth_proof
        ) or type(reauth_at) is not int or type(now) is not int or (
            reauth_at <= 0 or now < reauth_at or
            now - reauth_at > policy.REAUTH_LIMIT_SECONDS
        ):
            raise OfflineNoGo()
    except (ValueError, TypeError):
        raise OfflineNoGo() from None

    def guard(conn, state, subject, actor):
        _check_history(conn, state, subject, actor, intent_keys, audit_keys)
        existing = conn.execute(
            "SELECT intent_key_id,audit_key_id FROM p112_receipt_seals "
            "WHERE operation_id=?",
            (operation_id,)
        ).fetchone()
        # A missing seal for an operation is never silently backfilled.
        if existing:
            if existing["intent_key_id"] != intent_key_id or (
                existing["audit_key_id"] != audit_key_id
            ):
                raise OfflineNoGo()
        else:
            if state["generation"] != expected_generation or (
                intent_keys[intent_key_id]["status"] != "active"
            ) or audit_keys[audit_key_id]["status"] != "active":
                raise OfflineNoGo()
        grant = conn.execute(
            "SELECT role_epoch FROM p108_grants WHERE subject_hash=? "
            "AND actor_key=? AND active=1",
            (subject, actor)
        ).fetchone()
        if grant is None:
            raise OfflineNoGo()
        proof_fields = policy._reauth_fields(
            session_hash, browser_hash, csrf_hash,
            subject, actor, grant["role_epoch"], reauth_at
        )
        try:
            expected = policy._mac(reauth_key, proof_fields)
        except (ValueError, TypeError):
            raise OfflineNoGo() from None
        if not hmac.compare_digest(expected, reauth_proof):
            raise OfflineNoGo()

    def seal_before_commit(conn, op_name, opid, subject, actor, intent,
                           previous_generation, resulting_generation):
        op = conn.execute(
            "SELECT * FROM p108_setup_operations WHERE operation_id=?", (opid,)
        ).fetchone()
        receipt = conn.execute(
            "SELECT * FROM p109_write_receipts WHERE operation_id=?", (opid,)
        ).fetchone()
        if not op or not receipt or receipt["intent_hmac"] != intent or (
            receipt["resulting_generation"] != resulting_generation
        ) or op["operation"] != op_name or op["owner_subject_hash"] != subject or (
            op["owner_actor_key"] != actor
        ) or receipt["expected_generation"] != previous_generation:
            raise OfflineNoGo()
        seal = policy._mac(
            chosen_audit_key, policy._seal_fields(
                op, receipt, intent_key_id, audit_key_id
            )
        )
        conn.execute(
            "INSERT INTO p112_receipt_seals "
            "(operation_id,intent_key_id,audit_key_id,seal_hmac) "
            "VALUES(?,?,?,?)",
            (opid, intent_key_id, audit_key_id, seal)
        )
        row = conn.execute(
            "SELECT generation,revision FROM p108_setup WHERE singleton=1"
        ).fetchone()
        if row["generation"] != resulting_generation:
            raise OfflineNoGo()
        _check_history(conn, row, subject, actor, intent_keys, audit_keys)

    try:
        output = base.attempt(
            db_path, operation=operation, operation_id=operation_id,
            expected_generation=expected_generation, payload=payload,
            session_hash=session_hash, browser_hash=browser_hash,
            csrf_hash=csrf_hash, now=now,
            fixture_hmac_key=chosen_intent_key,
            next_role_epoch=next_role_epoch, fault_at=fault_at,
            synthetic_history_guard=guard,
            synthetic_before_commit=seal_before_commit
        )
        return dict(output, retryAllowed=False)
    except (sqlite3.Error, ValueError, TypeError):
        raise OfflineNoGo() from None
