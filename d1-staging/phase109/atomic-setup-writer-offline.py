#!/usr/bin/env python3
"""Phase109 SYNTHETIC SQLite writer; never deploy, no Cloudflare/LINE/GAS IO.

Requires Phase108 p108_ + Phase109 p109_ schema in a disposable SQLite file.
The external API/MAC/session issuer is deliberately absent. Even a successful
commit proves only Python/SQLite behavior, NOT real D1 native batch safety.
"""
from __future__ import annotations

import datetime
import hashlib
import hmac
import json
import re
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
READ_SQL = (ROOT / "d1-staging/phase108/setup-session-registry-readonly-candidate.sql").read_text()
ID = re.compile(r"^[A-Za-z0-9_-]{12,80}$")
HASH = re.compile(r"^[0-9a-f]{64}$")
MAX_SAFE_YEN = (1 << 53) - 1


class OfflineNoGo(Exception):
    """No disclosure of the subject, operation ID or internal SQL."""
    def __init__(self, reason="manual_review"):
        super().__init__("phase109_offline_no_go")
        self.reason = reason


def _validate(operation, operation_id, generation, payload):
    if operation not in ("setup.admin", "setup.opening") or not isinstance(
        operation_id, str
    ) or not ID.fullmatch(operation_id) or type(generation) is not int or (
        generation != (0 if operation == "setup.admin" else 1)
    ) or type(payload) is not dict:
        raise OfflineNoGo("invalid_request")
    if operation == "setup.admin":
        if set(payload) != {"displayName", "nameKana"} or any(
            not isinstance(payload[k], str) or not payload[k].strip() or
            len(payload[k]) > 100 for k in ("displayName", "nameKana")
        ):
            raise OfflineNoGo("invalid_request")
    else:
        if set(payload) != {"openingDate", "amountYen"}:
            raise OfflineNoGo("invalid_request")
        date, yen = payload["openingDate"], payload["amountYen"]
        if not isinstance(date, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date):
            raise OfflineNoGo("invalid_request")
        try:
            if datetime.date.fromisoformat(date).isoformat() != date:
                raise ValueError("noncanonical")
        except ValueError:
            raise OfflineNoGo("invalid_request") from None
        if type(yen) is not int or not 0 <= yen <= MAX_SAFE_YEN:
            raise OfflineNoGo("invalid_request")


def _intent_mac(key, operation, operation_id, generation, payload):
    if not isinstance(key, bytes) or len(key) < 32:
        raise OfflineNoGo("offline_fixture_misconfigured")
    canonical = json.dumps([operation, operation_id, generation, payload],
                           ensure_ascii=False, sort_keys=True,
                           separators=(",", ":"))
    return hmac.new(key, canonical.encode("utf-8"), hashlib.sha256).hexdigest()


def _consistent(rows):
    if not rows or rows[0]["history_complete"] != 1:
        raise OfflineNoGo()
    first = rows[0]
    fixed = ("state", "generation", "revision", "bound_session_hash",
             "owner_actor_key", "authority_epoch", "history_complete")
    if any(any(row[k] != first[k] for k in fixed) for row in rows):
        raise OfflineNoGo()
    ops = [(r["operation"], r["expected_generation"], r["result"])
           for r in rows if r["operation_id"] is not None]
    if first["generation"] == 0 and not ops:
        return first, ops
    if first["generation"] == 1 and ops == [("setup.admin", 0, "committed")]:
        return first, ops
    if first["generation"] == 2 and ops == [
        ("setup.admin", 0, "committed"), ("setup.opening", 1, "committed")
    ]:
        return first, ops
    raise OfflineNoGo()


def _verify_existing_artifacts(connection, state, subject, actor, key):
    """Fail-closed *inside the existing write transaction*, before replay/CAS.

    Phase110's standalone read-only check cannot replace this pre-write gate:
    calling it separately would permit a TOCTOU change between connections.
    This is intentionally fixture-only and assumes the Phase108/109 DDL.
    """
    generation = state["generation"]
    if state["revision"] != generation + 1:
        raise OfflineNoGo()
    operations = connection.execute(
        "SELECT * FROM p108_setup_operations ORDER BY expected_generation"
    ).fetchall()
    receipts = connection.execute(
        "SELECT * FROM p109_write_receipts ORDER BY expected_generation"
    ).fetchall()
    if len(operations) != generation or len(receipts) != generation:
        raise OfflineNoGo()
    for index, (op, receipt) in enumerate(zip(operations, receipts)):
        kind = "setup.admin" if index == 0 else "setup.opening"
        if not (
            op["operation_id"] == receipt["operation_id"] and
            op["owner_subject_hash"] == receipt["owner_subject_hash"] == subject and
            op["owner_actor_key"] == receipt["owner_actor_key"] == actor and
            op["operation"] == receipt["operation"] == kind and
            op["expected_generation"] == receipt["expected_generation"] == index and
            receipt["resulting_generation"] == index + 1 and
            op["result"] == "committed"
        ):
            raise OfflineNoGo()
    admins = connection.execute("SELECT * FROM p109_admin_witness").fetchall()
    openings = connection.execute("SELECT * FROM p109_opening_witness").fetchall()
    if len(admins) != int(generation >= 1) or (
        len(openings) != int(generation == 2)
    ):
        raise OfflineNoGo()
    if generation >= 1:
        a = admins[0]
        if not (
            a["singleton"] == 1 and
            a["operation_id"] == receipts[0]["operation_id"] and
            a["owner_subject_hash"] == subject and
            a["owner_actor_key"] == actor
        ):
            raise OfflineNoGo()
    if generation == 2:
        opening = openings[0]
        date, yen = opening["opening_date"], opening["amount_yen"]
        if not (
            opening["singleton"] == 1 and
            opening["operation_id"] == receipts[1]["operation_id"] and
            isinstance(date, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", date) and
            type(yen) is int and 0 <= yen <= MAX_SAFE_YEN
        ):
            raise OfflineNoGo()
        try:
            if datetime.date.fromisoformat(date).isoformat() != date:
                raise ValueError("noncanonical")
        except ValueError:
            raise OfflineNoGo() from None
        known_mac = _intent_mac(key, "setup.opening", opening["operation_id"], 1,
                                {"openingDate": date, "amountYen": yen})
        if not hmac.compare_digest(known_mac, receipts[1]["intent_hmac"]):
            raise OfflineNoGo()


def attempt(db_path, *, operation, operation_id, expected_generation, payload,
            session_hash, browser_hash, csrf_hash, now, fixture_hmac_key,
            next_role_epoch="EPOCH_P109_ADMIN_12345678", fault_at=None,
            synthetic_history_guard=None, synthetic_before_commit=None):
    """One synthetic transaction. Hash inputs represent trusted SERVER binds.

    Phase113 synthetic hooks run INSIDE this SQLite BEGIN IMMEDIATE. They are
    internal test-only callables, NEVER HTTP-selected plugins or production
    extension points. Both are None for legacy Phase109/111 execution.

    Never use a caller-provided role/actor/subject. Both original operation
    and replay must first pass the current Phase108 session/role/witness query.
    No write occurs for a replay, and no operation ID is minted here.
    """
    _validate(operation, operation_id, expected_generation, payload)
    if any(not isinstance(x, str) or not HASH.fullmatch(x)
           for x in (session_hash, browser_hash, csrf_hash)) or (
        type(now) is not int or now <= 0
    ) or not ID.fullmatch(next_role_epoch):
        raise OfflineNoGo("invalid_request")
    if any(x is not None and not callable(x) for x in (
        synthetic_history_guard, synthetic_before_commit
    )) or ((synthetic_history_guard is None) != (synthetic_before_commit is None)):
        raise OfflineNoGo("offline_fixture_misconfigured")
    intent = _intent_mac(fixture_hmac_key, operation, operation_id,
                         expected_generation, payload)
    connection = sqlite3.connect(str(db_path), timeout=8, isolation_level=None)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys=ON")
    try:
        # Serializes all local SQLite writers BEFORE reading authority/state.
        connection.execute("BEGIN IMMEDIATE")
        rows = list(connection.execute(READ_SQL, {
            "session_hash": session_hash, "browser_hash": browser_hash,
            "csrf_hash": csrf_hash, "now": now
        }))
        state, operations = _consistent(rows)
        owner = connection.execute(
            "SELECT g.subject_hash AS subject_hash,g.actor_key AS actor_key,"
            "g.role_epoch AS role_epoch FROM p108_sessions AS s "
            "JOIN p108_grants AS g ON s.subject_hash=g.subject_hash "
            "AND s.actor_key=g.actor_key WHERE s.session_hash=?",
            (session_hash,)
        ).fetchone()
        if owner is None or owner["actor_key"] != state["owner_actor_key"] or (
            owner["role_epoch"] != state["authority_epoch"]
        ):
            raise OfflineNoGo()
        subject, actor = owner["subject_hash"], owner["actor_key"]
        if synthetic_history_guard is None:
            _verify_existing_artifacts(connection, state, subject, actor,
                                       fixture_hmac_key)
        else:
            synthetic_history_guard(connection, state, subject, actor)
        existing = connection.execute(
            "SELECT * FROM p109_write_receipts WHERE operation_id=?",
            (operation_id,)
        ).fetchone()
        if existing is not None:
            if not (
                existing["owner_subject_hash"] == subject and
                existing["owner_actor_key"] == actor and
                existing["operation"] == operation and
                existing["intent_hmac"] == intent and
                existing["expected_generation"] == expected_generation and
                state["generation"] >= existing["resulting_generation"] and
                any(r["operation_id"] == operation_id and
                    r["result"] == "committed" for r in rows)
            ):
                raise OfflineNoGo()
            outcome = dict(state="committed", generation=existing["resulting_generation"],
                           replayed=True, writeAllowed=False)
            connection.commit()
            return outcome

        # A second ID for the same stage MUST NOT replace prior committed,
        # pending, unknown or manual-review history.
        if state["generation"] != expected_generation:
            raise OfflineNoGo()
        if operation == "setup.admin":
            if operations:
                raise OfflineNoGo()
            if next_role_epoch == state["authority_epoch"]:
                raise OfflineNoGo()
        else:
            if operations != [("setup.admin", 0, "committed")] or not connection.execute(
                "SELECT 1 FROM p109_admin_witness WHERE singleton=1 "
                "AND owner_subject_hash=? AND owner_actor_key=?",
                (subject, actor)
            ).fetchone():
                raise OfflineNoGo()

        successor = expected_generation + 1
        next_state = "admin_ready" if operation == "setup.admin" else "ready"
        change = connection.execute(
            "UPDATE p108_setup SET state=?,generation=?,revision=revision+1 "
            "WHERE singleton=1 AND generation=? AND revision=?",
            (next_state, successor, expected_generation, state["revision"])
        )
        if change.rowcount != 1:
            raise OfflineNoGo()
        if fault_at == "after_state":
            raise sqlite3.IntegrityError("SYN_FAULT_AFTER_STATE")
        connection.execute(
            "INSERT INTO p108_setup_operations("
            "operation_id,owner_subject_hash,owner_actor_key,operation,"
            "expected_generation,result) VALUES (?,?,?,?,?,'committed')",
            (operation_id, subject, actor, operation, expected_generation)
        )
        connection.execute(
            "INSERT INTO p109_write_receipts("
            "operation_id,owner_subject_hash,owner_actor_key,operation,"
            "intent_hmac,expected_generation,resulting_generation) "
            "VALUES(?,?,?,?,?,?,?)",
            (operation_id, subject, actor, operation, intent,
             expected_generation, successor)
        )
        if fault_at == "after_receipt":
            raise sqlite3.IntegrityError("SYN_FAULT_AFTER_RECEIPT")
        if operation == "setup.admin":
            connection.execute(
                "INSERT INTO p109_admin_witness VALUES(1,?,?,?)",
                (subject, actor, operation_id)
            )
            change = connection.execute(
                "UPDATE p108_grants SET role='admin',role_epoch=? "
                "WHERE subject_hash=? AND actor_key=? AND role='bootstrap' "
                "AND role_epoch=? AND active=1",
                (next_role_epoch, subject, actor, state["authority_epoch"])
            )
            if change.rowcount != 1:
                raise OfflineNoGo()
            connection.execute(
                "UPDATE p108_sessions SET revoked_at=? "
                "WHERE session_hash=? AND revoked_at IS NULL",
                (now, session_hash)
            )
            successor_epoch = next_role_epoch
        else:
            connection.execute(
                "INSERT INTO p109_opening_witness VALUES(1,?,?,?)",
                (payload["openingDate"], payload["amountYen"], operation_id)
            )
            successor_epoch = state["authority_epoch"]
        if fault_at == "after_business":
            raise sqlite3.IntegrityError("SYN_FAULT_AFTER_BUSINESS")
        change = connection.execute(
            "UPDATE p108_registry_witness SET setup_revision=?,authority_epoch=?,"
            "history_complete=1 WHERE owner_subject_hash=? AND owner_actor_key=? "
            "AND setup_revision=? AND authority_epoch=? AND history_complete=1",
            (state["revision"]+1, successor_epoch, subject, actor,
             state["revision"], state["authority_epoch"])
        )
        if change.rowcount != 1:
            raise OfflineNoGo()
        if fault_at == "after_witness":
            raise sqlite3.IntegrityError("SYN_FAULT_AFTER_WITNESS")
        if synthetic_before_commit is not None:
            synthetic_before_commit(connection, operation, operation_id,
                                    subject, actor, intent,
                                    expected_generation, successor)
            if fault_at == "after_seal":
                raise sqlite3.IntegrityError("SYN_FAULT_AFTER_SEAL")
        connection.commit()
        return dict(state="committed", generation=successor, replayed=False,
                    writeAllowed=False)
    except (sqlite3.DatabaseError, OfflineNoGo) as error:
        connection.rollback()
        if isinstance(error, OfflineNoGo):
            raise
        raise OfflineNoGo() from None
    finally:
        connection.close()
