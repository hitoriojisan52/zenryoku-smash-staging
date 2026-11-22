#!/usr/bin/env python3
"""Phase85: strictly OFFLINE, READ-ONLY, fail-closed schedule-delete preflight.

Not a delete service, authority assertion, migration or D1 authorization.
This module deliberately never issues a write statement. Run only with fictional
SQLite :memory: fixtures; any file-backed connection is rejected.
"""
from __future__ import annotations

import hashlib
import json
import re
import sqlite3

# Actual candidate 0002 schema / Phase84 inventory, not a new data model.
PREIMAGE_ORDER = (
    "payments",             # composite FK -> attendances
    "attendances",          # FK -> practices
    "cash_audits",
    "match_operation_audit",
    "match_revision_chunks",
    "match_sessions",
    "guest_links",
    "visitor_requests",
    "ledger_rows",
)
PHASE83_COVERED = frozenset({"visitor_requests", "ledger_rows"})
UNMODELED_SEVEN = frozenset(PREIMAGE_ORDER) - PHASE83_COVERED
NON_FK_ARCHIVES = (
    "practice_delete_archive_chunks", "participant_action_archive",
    "match_delete_archive_chunks", "visitor_decision_archive",
)
SNAPSHOT_TABLES = PREIMAGE_ORDER
_SHA256 = re.compile(r"^[a-fA-F0-9]{64}$")


def _memory_only(con: sqlite3.Connection) -> None:
    locations = con.execute("PRAGMA database_list").fetchall()
    if not locations or any(row[2] for row in locations):
        raise ValueError("OFFLINE_ONLY_MEMORY_DATABASE_REQUIRED")


def _rows(con: sqlite3.Connection, table: str, practice_id: str):
    if table not in SNAPSHOT_TABLES and table not in NON_FK_ARCHIVES:
        raise ValueError("UNKNOWN_SNAPSHOT_TABLE")
    # Identifiers are compile-time whitelisted constants. Never SQL-interpolate IDs.
    return con.execute(
        'SELECT * FROM "' + table + '" WHERE practice_id=?', (practice_id,)
    ).fetchall()


def _fingerprint(rows) -> str:
    # Digest is synthetic test evidence ONLY, never proof of an archived WORM
    # snapshot; the caller cannot attest completeness by supplying a hash.
    entries = [json.dumps(tuple(x), ensure_ascii=False, separators=(",", ":"),
                          default=str) for x in rows]
    entries.sort()
    blob = json.dumps(entries, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


def fictional_manifest(con: sqlite3.Connection, practice_id: str) -> dict:
    """Synthetic comparison fixture. NOT an authority or real archive verifier."""
    _memory_only(con)
    return {name: _fingerprint(_rows(con, name, practice_id))
            for name in SNAPSHOT_TABLES if _rows(con, name, practice_id)}


def review_read_only(con: sqlite3.Connection, practice_id: str,
                     claimed_preimage: dict | None = None) -> dict:
    """Report sanitized blockers; NEVER grant deletion, restoration or PII access."""
    _memory_only(con)
    if not isinstance(practice_id, str) or not practice_id.startswith("SYN-"):
        raise ValueError("FICTIONAL_PRACTICE_ONLY")
    if claimed_preimage is not None and not isinstance(claimed_preimage, dict):
        raise ValueError("INVALID_SYNTHETIC_MANIFEST")
    before = con.total_changes
    reasons = set()
    practice = con.execute(
        "SELECT practice_id FROM practices WHERE practice_id=?", (practice_id,)
    ).fetchone()
    if practice is None:
        reasons.add("PRACTICE_NOT_FOUND")

    counts = {}
    claim = claimed_preimage or {}
    for table in PREIMAGE_ORDER:
        rows = _rows(con, table, practice_id)
        counts[table] = len(rows)
        if rows and claim.get(table) != _fingerprint(rows):
            reasons.add("PREIMAGE_MISSING_OR_CHANGED:" + table)

    # A composite-FK dependent row MUST be protected before its attendance.
    # This is inventory only: it does not perform child/parent deletion.
    payments = con.execute(
        "SELECT COUNT(*) FROM payments WHERE practice_id=?", (practice_id,)
    ).fetchone()[0]
    attendances = con.execute(
        "SELECT COUNT(*) FROM attendances WHERE practice_id=?", (practice_id,)
    ).fetchone()[0]
    if payments:
        reasons.add("PAYMENTS_BEFORE_ATTENDANCES_REQUIRED")
    if attendances:
        reasons.add("ATTENDANCES_BEFORE_PRACTICE_REQUIRED")

    ledger_rows = con.execute(
        "SELECT kind,status,receipt_file_id FROM ledger_rows WHERE practice_id=?",
        (practice_id,),
    ).fetchall()
    if any(kind == "opening" or status == "confirmed"
           for kind, status, _ in ledger_rows):
        reasons.add("OPENING_OR_CONFIRMED_FINANCE_BLOCK")
    if any(receipt for _, _, receipt in ledger_rows):
        reasons.add("EXTERNAL_RECEIPT_PRESERVATION_UNVERIFIED")

    links = con.execute(
        "SELECT revoked_at_raw FROM guest_links WHERE practice_id=?",
        (practice_id,),
    ).fetchall()
    if any(not row[0] for row in links):
        reasons.add("GUEST_LINK_NOT_REVOKED")
    if links:
        reasons.add("GUEST_LINK_EXTERNAL_REVOCATION_UNVERIFIED")

    sessions = con.execute(
        "SELECT active_revision_id FROM match_sessions WHERE practice_id=?",
        (practice_id,),
    ).fetchall()
    chunks = con.execute(
        """SELECT revision_id,stage,sha256,chunk_index,chunk_total
           FROM match_revision_chunks WHERE practice_id=?""", (practice_id,)
    ).fetchall()
    versions = {}
    for rev, stage, sha, index, total in chunks:
        versions.setdefault(rev, []).append((stage, sha, index, total))
    for revision, parts in versions.items():
        totals = {part[3] for part in parts}
        shas = {part[1] for part in parts}
        if (len(totals) != 1 or min(totals) < 1
                or sorted(part[2] for part in parts) != list(range(1, min(totals) + 1))
                or len(shas) != 1 or not all(_SHA256.fullmatch(h or "") for h in shas)):
            reasons.add("MATCH_CHUNK_SEQUENCE_OR_DIGEST_INVALID")
        if any(part[0] != "ready" for part in parts):
            reasons.add("MATCH_UNREADY_REVISION_REQUIRES_REVIEW")
    if any(active not in versions for (active,) in sessions):
        reasons.add("MATCH_ACTIVE_REVISION_MISSING")
    if chunks:
        # Candidate schema does NOT establish current GAS UTF-16 chunk/hash parity.
        reasons.add("MATCH_UTF16_HASH_PARITY_UNVERIFIED")

    # These have a practice_id/target_id but NO SQL FK. Presence is not proof
    # of authorized, immutable or complete preimages.
    historical = {name: len(_rows(con, name, practice_id))
                  for name in NON_FK_ARCHIVES}
    audit_count = con.execute(
        "SELECT COUNT(*) FROM operation_audit WHERE target_id=?", (practice_id,)
    ).fetchone()[0]
    if not audit_count:
        reasons.add("NON_FK_OPERATION_AUDIT_MISSING")
    if any(not historical[name] for name in NON_FK_ARCHIVES):
        reasons.add("NON_FK_ARCHIVE_COMPLETENESS_UNPROVEN")
    if con.execute("PRAGMA foreign_key_check").fetchone() is not None:
        reasons.add("SQLITE_FOREIGN_KEY_VIOLATION")

    # Fundamental No-Go: caller-supplied digests, synthetic actor/permissions and
    # SQLite FK are NOT real immutable evidence, LINE authorization, nor D1 CAS.
    reasons.update({
        "PREIMAGE_AUTHENTICITY_AND_ATOMICITY_UNVERIFIED",
        "NON_FK_AUDIT_WORM_RETENTION_UNVERIFIED",
        "LIVE_AUTHORIZATION_AND_OPERATION_ID_UNVERIFIED",
        "EXTERNAL_DRIVE_PII_AND_RECOVERY_UNVERIFIED",
        "REAL_D1_TRANSACTION_UNVERIFIED",
    })
    assert con.total_changes == before, "read-only preflight unexpectedly changed DB"
    return {
        "fictional_only": True, "read_only": True, "real_go": False,
        "delete_go": False, "restore_go": False, "pii_access": False,
        "remaining_unmodeled": sorted(UNMODELED_SEVEN),
        "counts": counts, "non_fk_archive_counts": historical,
        "non_fk_operation_audit_count": audit_count,
        "findings": sorted(reasons),
    }
