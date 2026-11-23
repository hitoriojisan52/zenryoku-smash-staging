#!/usr/bin/env python3
"""Phase114 LOCAL SYNTHETIC SQLite backup/restore attestation gate.

Never contacts Cloudflare, does NOT call wrangler or Time Travel, and does not
back up or restore existing D1. Requires two specifically named files under
ONE caller-created temporary directory and an exact disposable fixture marker.
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path
import re
import sqlite3

TABLES = (
    "p108_setup", "p108_grants", "p108_sessions",
    "p108_registry_witness", "p108_setup_operations",
    "p109_write_receipts", "p109_admin_witness", "p109_opening_witness",
    "p112_receipt_seals", "p114_cas_barriers", "p114_fixture_identity"
)
MARKER = "SYN_PHASE114_DISPOSABLE"
RUN_ID = re.compile(r"^SYN_P114_[A-Za-z0-9_-]{12,60}$")
PRIMARY = "SYN-p114-primary.sqlite"
RESTORE = "SYN-p114-restore.sqlite"


class OfflineRestoreNoGo(Exception):
    pass


def _safe_paths(root, source, target):
    try:
        base = Path(root).resolve(strict=True)
        if not base.is_dir() or base.is_symlink():
            raise OfflineRestoreNoGo("not a disposable directory")
        raw_source = Path(source)
        raw_target = Path(target)
        if raw_source.is_symlink() or raw_target.is_symlink():
            raise OfflineRestoreNoGo("symlink prohibited")
        origin = raw_source.resolve(strict=True)
        clone = raw_target.resolve(strict=False)
        if (origin.parent != base or clone.parent != base or
                origin.name != PRIMARY or clone.name != RESTORE or
                origin == clone or not origin.is_file()):
            raise OfflineRestoreNoGo("different disposable paths required")
        return origin, clone
    except (ValueError, OSError) as err:
        raise OfflineRestoreNoGo("unsafe filesystem input") from err


def _fingerprint(db, expected_run_id):
    if not isinstance(expected_run_id, str) or not RUN_ID.fullmatch(expected_run_id):
        raise OfflineRestoreNoGo("invalid synthetic run")
    try:
        if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise OfflineRestoreNoGo("integrity check failed")
        if db.execute("PRAGMA foreign_key_check").fetchone():
            raise OfflineRestoreNoGo("foreign key check failed")
        table_names = {
            row[0] for row in db.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            )
        }
        if table_names != set(TABLES):
            raise OfflineRestoreNoGo("unknown or missing schema")
        row = db.execute(
            "SELECT marker,run_id FROM p114_fixture_identity WHERE singleton=1"
        ).fetchone()
        if row != (MARKER, expected_run_id) or db.execute(
            "SELECT count(*) FROM p114_fixture_identity"
        ).fetchone()[0] != 1:
            raise OfflineRestoreNoGo("wrong run identity")
        schema = sorted(
            (name, sql) for name, sql in db.execute(
                "SELECT name,sql FROM sqlite_master WHERE sql IS NOT NULL "
                "AND type IN ('table','index','trigger')"
            )
        )
        tables = {}
        for table in TABLES:  # fixed audited identifiers, not SQL from inputs
            cursor = db.execute("SELECT * FROM " + table)
            columns = [x[0] for x in cursor.description]
            rows = [
                json.dumps(list(r), ensure_ascii=False,
                           separators=(",", ":"), sort_keys=False)
                for r in cursor
            ]
            tables[table] = {"columns": columns, "rows": sorted(rows)}
        digest = hashlib.sha256(
            json.dumps({"schema": schema, "tables": tables},
                       ensure_ascii=False, sort_keys=True,
                       separators=(",", ":")).encode("utf-8")
        ).hexdigest()
        return {"runId": expected_run_id, "sha256": digest,
                "tableCount": len(TABLES),
                "rows": {t: len(tables[t]["rows"]) for t in TABLES}}
    except sqlite3.DatabaseError as err:
        raise OfflineRestoreNoGo("invalid disposable database") from err


def _readonly(path):
    db = sqlite3.connect(Path(path).as_uri() + "?mode=ro", uri=True,
                         isolation_level=None)
    db.execute("PRAGMA query_only=ON")
    return db


def attest_copy(root, source, target, expected_run_id):
    """Create a NEW separate local database and compare exact schema+rows.

    No Cloudflare identifiers, in-place restore, or source write is permitted.
    """
    original, cloned = _safe_paths(root, source, target)
    if cloned.exists():
        raise OfflineRestoreNoGo("refuse overwrite, even disposable")
    src = None
    dest = None
    try:
        src = _readonly(original)
        src.execute("BEGIN")
        before = _fingerprint(src, expected_run_id)
        dest = sqlite3.connect(str(cloned), isolation_level=None)
        src.backup(dest)
        dest.close()
        dest = None
        src.rollback()
        src.close()
        src = None
        after = attest_pair(root, original, cloned, expected_run_id)
        if before != after["source"] or before != after["restore"]:
            raise OfflineRestoreNoGo("source changed during snapshot")
        return {"status": "synthetic_offline_verified",
                "runId": expected_run_id,
                "rowDigest": before["sha256"],
                "tableCount": before["tableCount"],
                "writeAllowed": False, "liveD1Proven": False}
    except (sqlite3.DatabaseError, OSError) as err:
        raise OfflineRestoreNoGo("backup failed") from err
    finally:
        if src is not None:
            src.close()
        if dest is not None:
            dest.close()


def attest_pair(root, source, target, expected_run_id):
    """Read-only attestation after deliberate corruption injection."""
    original, cloned = _safe_paths(root, source, target)
    if not cloned.is_file():
        raise OfflineRestoreNoGo("restored file absent")
    src = dst = None
    try:
        src = _readonly(original)
        dst = _readonly(cloned)
        a = _fingerprint(src, expected_run_id)
        b = _fingerprint(dst, expected_run_id)
        if a != b:
            raise OfflineRestoreNoGo("restored schema/rows differ")
        return {"source": a, "restore": b}
    except (sqlite3.DatabaseError, OSError) as err:
        raise OfflineRestoreNoGo("cannot attest disposable copy") from err
    finally:
        if src is not None:
            src.close()
        if dst is not None:
            dst.close()
