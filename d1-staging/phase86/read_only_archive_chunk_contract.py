#!/usr/bin/env python3
"""Phase86: strictly READ ONLY archived-chunk structural review on fictional in-memory SQLite.

This is a structural parity diagnostic, NOT a WORM, actor, timestamp, archive,
SHA, restore, authorization, or actual D1 transaction proof.
"""
from __future__ import annotations

import json
import sqlite3

ARCHIVE_REQUIREMENTS = {
    "practice_delete_archive_chunks": frozenset(
        ("schema", "practiceId", "schedule", "ledgerRemoved", "ledgerBefore", "targets")
    ),
    "match_delete_archive_chunks": frozenset(
        ("schema", "practiceId", "sessionVersion", "settingsVersion", "targets", "links")
    ),
}
GAS_EXPECTED_TARGETS = {
    "practice_delete_archive_chunks": frozenset((
        "出欠回答", "集金記録", "現金確認記録", "試合セッション",
        "試合版管理", "試合操作履歴", "閲覧リンク", "ビジター申請"
    )),
    "match_delete_archive_chunks": frozenset((
        "試合セッション", "試合版管理", "試合操作履歴"
    )),
}


def _in_memory(con):
    if any(row[2] for row in con.execute("PRAGMA database_list")):
        raise ValueError("OFFLINE_MEMORY_ONLY")


def examine_archive(con: sqlite3.Connection, archive_table: str, practice_id: str,
                    operation_id: str) -> dict:
    if archive_table not in ARCHIVE_REQUIREMENTS:
        raise ValueError("UNAUTHORIZED_ARCHIVE_TABLE")
    _in_memory(con)
    if not all(isinstance(i, str) and i.startswith("SYN-")
               for i in (practice_id, operation_id)):
        raise ValueError("FICTIONAL_ID_ONLY")
    changes_before = con.total_changes
    # The table name is whitelisted above. ID values are parameterized.
    rows = con.execute(
        'SELECT operation_id,practice_id,archived_at_raw,archived_by_member_id,'
        'chunk_index,chunk_count,snapshot_chunk,status FROM "'
        + archive_table + '" WHERE operation_id=? ORDER BY chunk_index',
        (operation_id,),
    ).fetchall()
    reasons = set()
    structural = bool(rows)
    if not rows:
        reasons.add("ARCHIVE_OPERATION_NOT_FOUND")
    if any(row[1] != practice_id for row in rows):
        reasons.add("OPERATION_ID_CROSSES_PRACTICE_BOUNDARY")
    if rows:
        totals = {r[5] for r in rows}
        indices = [r[4] for r in rows]
        if (len(totals) != 1 or next(iter(totals)) < 1
                or next(iter(totals)) > 3000
                or indices != list(range(1, next(iter(totals)) + 1))):
            reasons.add("CHUNK_COUNT_OR_SEQUENCE_INVALID")
        first = rows[0]
        if first[7] not in ("prepared", "completed") or any(r[7] not in ("", None)
                for r in rows[1:]):
            reasons.add("FIRST_ROW_STATUS_CONTRACT_INVALID")
        if first[7] == "prepared":
            reasons.add("PREPARED_REQUIRES_MANUAL_RECOVERY")
        if len({r[2] for r in rows}) != 1 or len({r[3] for r in rows}) != 1:
            reasons.add("ARCHIVE_METADATA_MISMATCH")
        if not first[2] or not first[3]:
            reasons.add("ARCHIVE_METADATA_MISSING")
        if any(not isinstance(r[6], str) or not r[6] for r in rows):
            reasons.add("EMPTY_OR_MISSING_CHUNK")
        if not reasons.intersection({
            "CHUNK_COUNT_OR_SEQUENCE_INVALID", "EMPTY_OR_MISSING_CHUNK",
        }):
            try:
                snapshot = json.loads("".join(r[6] for r in rows))
            except (ValueError, TypeError):
                reasons.add("SNAPSHOT_JSON_INVALID")
            else:
                if not isinstance(snapshot, dict):
                    reasons.add("SNAPSHOT_OBJECT_REQUIRED")
                else:
                    if snapshot.get("practiceId") != practice_id:
                        reasons.add("SNAPSHOT_PRACTICE_ID_MISMATCH")
                    if snapshot.get("schema") != 1:
                        reasons.add("LEGACY_SNAPSHOT_SCHEMA_UNSUPPORTED")
                    if not ARCHIVE_REQUIREMENTS[archive_table].issubset(snapshot):
                        reasons.add("LEGACY_SNAPSHOT_FIELDS_MISSING")
                    targets = snapshot.get("targets")
                    if not isinstance(targets, dict) or (
                        frozenset(targets) != GAS_EXPECTED_TARGETS[archive_table]
                    ):
                        reasons.add("GAS_TARGET_TABLE_COVERAGE_MISMATCH")
    audit = con.execute(
        "SELECT operation,actor_member_id,target_id FROM operation_audit "
        "WHERE operation_id=?", (operation_id,),
    ).fetchone()
    if audit is None:
        reasons.add("NON_FK_OPERATION_AUDIT_MISSING")
    elif rows and (audit[2] != practice_id or audit[1] != rows[0][3]):
        reasons.add("NON_FK_OPERATION_AUDIT_ACTOR_TARGET_MISMATCH")
    # GAS match.delete has a catch-and-log audit failure after deletion.
    # The approved future D1 B policy instead requires an atomic rollback;
    # even a matching audit row would NOT prove the approved atomicity.
    reasons.update({
        "ARCHIVE_STORAGE_WORM_AND_TIME_ORDER_UNVERIFIED",
        "OPERATION_ID_ATOMIC_AUDIT_UNVERIFIED",
        "EXTERNAL_LINK_DRIVE_PII_RECOVERY_UNVERIFIED",
        "REAL_AUTHORIZATION_AND_D1_CAS_UNVERIFIED",
    })
    if archive_table == "match_delete_archive_chunks":
        reasons.add("GAS_DELETE_AUDIT_CATCH_VS_APPROVED_D1_ATOMIC_B_UNPROVEN")
    structural = structural and not any(r for r in reasons if r in (
        "OPERATION_ID_CROSSES_PRACTICE_BOUNDARY",
        "CHUNK_COUNT_OR_SEQUENCE_INVALID", "FIRST_ROW_STATUS_CONTRACT_INVALID",
        "ARCHIVE_METADATA_MISMATCH", "ARCHIVE_METADATA_MISSING",
        "EMPTY_OR_MISSING_CHUNK", "SNAPSHOT_JSON_INVALID",
        "SNAPSHOT_OBJECT_REQUIRED", "SNAPSHOT_PRACTICE_ID_MISMATCH",
        "LEGACY_SNAPSHOT_SCHEMA_UNSUPPORTED", "LEGACY_SNAPSHOT_FIELDS_MISSING",
        "GAS_TARGET_TABLE_COVERAGE_MISMATCH",
    ))
    assert changes_before == con.total_changes, "ARCHIVE_INSPECTOR_MUST_NOT_WRITE"
    return {
        "fictional_only": True, "read_only": True,
        "structural_parity_only": structural,
        "archive_chunk_count": len(rows),
        "status": rows[0][7] if rows else None,
        "real_go": False, "restore_go": False, "delete_go": False,
        "pii_access": False, "findings": sorted(reasons),
    }
