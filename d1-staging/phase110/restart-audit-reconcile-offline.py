#!/usr/bin/env python3
"""Phase110 READ ONLY synthetic SQLite reconciliation, not a deployable API.

Never use real Cloudflare D1, LINE identities, business ledger or credentials.
Returns only a minimal fail-closed result. All inputs are server-supplied
synthetic bindings; authentication/CSRF issuance is NOT implemented here.
"""
from __future__ import annotations

import datetime
import hashlib
import hmac
import importlib.util
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WRITER_FILE = ROOT / "d1-staging/phase109/atomic-setup-writer-offline.py"
spec = importlib.util.spec_from_file_location("p109_offline_writer", WRITER_FILE)
writer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(writer)

DENIED = {"status": "manual_review", "writeAllowed": False,
          "retryAllowed": False}
SQL = writer.READ_SQL


def _check_snapshot(db, rows, operation, operation_id, expected_generation,
                    payload, key, session_hash):
    state, entries = writer._consistent(rows)
    generation = state["generation"]
    if state["revision"] != generation + 1:
        raise ValueError("revision divergence")
    if generation != len(entries):
        raise ValueError("missing operation")
    owner = db.execute(
        "SELECT s.subject_hash,g.actor_key,g.role_epoch FROM p108_sessions s "
        "JOIN p108_grants g ON s.subject_hash=g.subject_hash "
        "AND s.actor_key=g.actor_key WHERE s.session_hash=? AND g.active=1",
        (session_hash,)
    ).fetchone()
    if not owner or owner["actor_key"] != state["owner_actor_key"] or (
        owner["role_epoch"] != state["authority_epoch"]
    ):
        raise ValueError("authority changed")
    subject, actor = owner["subject_hash"], owner["actor_key"]
    ops = db.execute(
        "SELECT * FROM p108_setup_operations ORDER BY expected_generation"
    ).fetchall()
    receipts = db.execute(
        "SELECT * FROM p109_write_receipts ORDER BY expected_generation"
    ).fetchall()
    if len(ops) != generation or len(receipts) != generation:
        raise ValueError("torn history")
    for index, (op, receipt) in enumerate(zip(ops, receipts)):
        expected_op = "setup.admin" if index == 0 else "setup.opening"
        if not (
            op["operation_id"] == receipt["operation_id"] and
            op["operation"] == receipt["operation"] == expected_op and
            op["owner_subject_hash"] == receipt["owner_subject_hash"] == subject and
            op["owner_actor_key"] == receipt["owner_actor_key"] == actor and
            op["expected_generation"] == receipt["expected_generation"] == index and
            op["result"] == "committed" and
            receipt["resulting_generation"] == index + 1
        ):
            raise ValueError("receipt audit mismatch")
    admin_rows = db.execute("SELECT * FROM p109_admin_witness").fetchall()
    opening_rows = db.execute("SELECT * FROM p109_opening_witness").fetchall()
    if len(admin_rows) != (generation >= 1) or (
        len(opening_rows) != (generation == 2)
    ):
        raise ValueError("missing witness")
    if generation >= 1:
        admin = admin_rows[0]
        if not (
            admin["singleton"] == 1 and
            admin["operation_id"] == receipts[0]["operation_id"] and
            admin["owner_subject_hash"] == subject and
            admin["owner_actor_key"] == actor
        ):
            raise ValueError("admin witness mismatch")
    if generation == 2:
        opening = opening_rows[0]
        if not (
            opening["singleton"] == 1 and
            opening["operation_id"] == receipts[1]["operation_id"] and
            type(opening["amount_yen"]) is int and
            0 <= opening["amount_yen"] <= writer.MAX_SAFE_YEN and
            isinstance(opening["opening_date"], str)
        ):
            raise ValueError("opening witness mismatch")
        try:
            if datetime.date.fromisoformat(opening["opening_date"]).isoformat() != (
                opening["opening_date"]
            ):
                raise ValueError("noncanonical opening date")
        except ValueError:
            raise ValueError("invalid opening date") from None
        # Opening payload is fully represented by its committed business
        # witness, so its stored HMAC can be verified even on admin lookup.
        expected_opening_hmac = writer._intent_mac(
            key, "setup.opening", opening["operation_id"], 1,
            {"openingDate": opening["opening_date"],
             "amountYen": opening["amount_yen"]}
        )
        if not hmac.compare_digest(expected_opening_hmac,
                                   receipts[1]["intent_hmac"]):
            raise ValueError("opening intent mismatch")
    if generation == 0:
        raise ValueError("not committed")
    if generation < expected_generation + 1:
        raise ValueError("operation not committed")
    match = next((r for r in receipts if r["operation_id"] == operation_id), None)
    if match is None or match["operation"] != operation or (
        match["expected_generation"] != expected_generation
    ):
        raise ValueError("operation ID mismatch")
    expected_mac = writer._intent_mac(key, operation, operation_id,
                                      expected_generation, payload)
    if not hmac.compare_digest(match["intent_hmac"], expected_mac):
        raise ValueError("intent mismatch")
    if operation == "setup.opening" and (
        opening_rows[0]["opening_date"] != payload["openingDate"] or
        opening_rows[0]["amount_yen"] != payload["amountYen"]
    ):
        raise ValueError("opening mismatch")
    return {"status": "committed", "writeAllowed": False,
            "retryAllowed": False}


def reconcile(db_path, *, operation, operation_id, expected_generation, payload,
              session_hash, browser_hash, csrf_hash, now, fixture_hmac_key):
    """READ ONLY after a lost reply. NEVER authorize another POST or new ID.

    A caller must have already established trusted server-side bindings.
    All invalid/unknown/corrupt states yield the same public result.
    """
    connection = None
    try:
        writer._validate(operation, operation_id, expected_generation, payload)
        if any(not isinstance(v, str) or not writer.HASH.fullmatch(v)
               for v in (session_hash, browser_hash, csrf_hash)):
            return dict(DENIED)
        if type(now) is not int or now <= 0:
            return dict(DENIED)
        if not isinstance(fixture_hmac_key, bytes) or len(fixture_hmac_key) < 32:
            return dict(DENIED)
        # File URI mode=ro and PRAGMA query_only together forbid writes.
        uri = Path(db_path).resolve().as_uri() + "?mode=ro"
        connection = sqlite3.connect(uri, uri=True, isolation_level=None, timeout=3)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA query_only=ON")
        connection.execute("BEGIN")
        rows = connection.execute(SQL, {
            "session_hash": session_hash,
            "browser_hash": browser_hash,
            "csrf_hash": csrf_hash,
            "now": now,
        }).fetchall()
        result = _check_snapshot(connection, rows, operation, operation_id,
                                 expected_generation, payload,
                                 fixture_hmac_key, session_hash)
        connection.rollback()
        return result
    except (sqlite3.Error, OSError, ValueError, TypeError,
            writer.OfflineNoGo):
        return dict(DENIED)
    finally:
        if connection is not None:
            connection.close()
