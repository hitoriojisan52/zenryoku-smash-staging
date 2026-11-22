#!/usr/bin/env python3
"""Phase86 strictly fictional archive chunk and approved atomic-audit No-Go."""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path
import sqlite3
import tempfile

ROOT = Path(__file__).resolve().parents[1]
SCHEMA = ROOT / "d1-staging/migrations/0002_business_skeleton.sql"
GAS = ROOT / "gas-staging/コード.gs"
POLICY = ROOT / "docs/D1_APPROVED_OPERATION_MATCH_ATOMIC_POLICY.md"
MODULE = ROOT / "d1-staging/phase86/read_only_archive_chunk_contract.py"
spec = importlib.util.spec_from_file_location("p86_archive", MODULE)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
PID = "SYN-P86"
ACTOR = "SYN-DUTY"
TABLES = (
    ("practice_delete_archive_chunks", "SYN-OP-S"),
    ("match_delete_archive_chunks", "SYN-OP-M"),
)


def snapshot(table, pid=PID):
    if table == "practice_delete_archive_chunks":
        return {
            "schema": 1, "practiceId": pid, "schedule": [],
            "ledgerRemoved": [], "ledgerBefore": [],
            "targets": {k: [] for k in mod.GAS_EXPECTED_TARGETS[table]},
        }
    return {
        "schema": 1, "practiceId": pid, "sessionVersion": 1,
        "settingsVersion": 1, "links": [],
        "targets": {k: [] for k in mod.GAS_EXPECTED_TARGETS[table]},
    }


def db(table, op, status="completed"):
    con = sqlite3.connect(":memory:")
    con.execute("PRAGMA foreign_keys=ON")
    con.executescript(SCHEMA.read_text())
    text = json.dumps(snapshot(table), ensure_ascii=False)
    pivot = len(text) // 2
    chunks = (text[:pivot], text[pivot:])
    for i, chunk in enumerate(chunks, 1):
        con.execute(
            'INSERT INTO "' + table + '"(operation_id,practice_id,'
            'archived_at_raw,archived_by_member_id,chunk_index,chunk_count,'
            'snapshot_chunk,status) VALUES(?,?,?,?,?,?,?,?)',
            (op, PID, "SYN-TIME", ACTOR, i, 2, chunk, status if i == 1 else ""),
        )
    con.execute(
        """INSERT INTO operation_audit(operation_id,operation,actor_member_id,
        timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,'{}')""",
        (op, "match.delete" if table.startswith("match") else "schedule.change",
         ACTOR, "SYN-TIME", PID),
    )
    con.commit()
    return con


def reasons(con, table, op):
    return set(mod.examine_archive(con, table, PID, op)["findings"])


def run():
    gas = GAS.read_text()
    for marker in (
        "function scheduleArchivePrepare_(ss,member,operationId,existing,plan)",
        "function matchDeleteExecute_(ss,member,payload,old,operationId)",
        "i===0?'prepared':''",
        "SpreadsheetApp.flush(); // recovery is durable before the first destructive write",
        "archived.sheet.getRange(archived.firstRow,8).setValue('completed');",
        "archive.getRange(first,8).setValue('completed');",
        "catch(err){console.error('match delete completed, audit failed for '",
    ):
        assert marker in gas, "GAS behavior changed; stop and re-review: " + marker
    assert "②B" in POLICY.read_text(), "approved match audit atomic B missing"
    for table, op in TABLES:
        con = db(table, op)
        baseline_changes = con.total_changes
        result = mod.examine_archive(con, table, PID, op)
        assert result["structural_parity_only"] is True
        assert result["archive_chunk_count"] == 2
        assert result["status"] == "completed"
        assert not result["real_go"] and not result["restore_go"]
        assert not result["delete_go"] and not result["pii_access"]
        assert result["fictional_only"] and result["read_only"]
        assert "ARCHIVE_STORAGE_WORM_AND_TIME_ORDER_UNVERIFIED" in result["findings"]
        assert "OPERATION_ID_ATOMIC_AUDIT_UNVERIFIED" in result["findings"]
        assert con.total_changes == baseline_changes
        assert "SYN-DUTY" not in str(result) and "SYN-TIME" not in str(result)
        if table.startswith("match"):
            assert "GAS_DELETE_AUDIT_CATCH_VS_APPROVED_D1_ATOMIC_B_UNPROVEN" in result["findings"]
        con.execute("PRAGMA query_only=ON")
        assert mod.examine_archive(con, table, PID, op) == result
        con.execute("PRAGMA query_only=OFF")
        con.close()

        c = db(table, op, status="prepared")
        assert "PREPARED_REQUIRES_MANUAL_RECOVERY" in reasons(c, table, op)
        assert not mod.examine_archive(c, table, PID, op)["restore_go"]
        c.close()

        c = db(table, op)
        c.execute('DELETE FROM "' + table + '" WHERE operation_id=? AND chunk_index=2',
                  (op,))
        c.commit()
        assert "CHUNK_COUNT_OR_SEQUENCE_INVALID" in reasons(c, table, op)
        c.close()

        c = db(table, op)
        c.execute('UPDATE "' + table + '" SET status=? WHERE operation_id=? AND chunk_index=2',
                  ('completed', op))
        c.commit()
        assert "FIRST_ROW_STATUS_CONTRACT_INVALID" in reasons(c, table, op)
        c.close()

        c = db(table, op)
        c.execute('UPDATE "' + table + '" SET snapshot_chunk=? WHERE operation_id=? AND chunk_index=1',
                  ('BROKEN', op))
        c.commit()
        assert "SNAPSHOT_JSON_INVALID" in reasons(c, table, op)
        c.close()

        c = db(table, op)
        c.execute('UPDATE "' + table + '" SET practice_id=? WHERE operation_id=? AND chunk_index=2',
                  ('SYN-OTHER', op))
        c.commit()
        assert "OPERATION_ID_CROSSES_PRACTICE_BOUNDARY" in reasons(c, table, op)
        c.close()

        c = db(table, op)
        c.execute("UPDATE operation_audit SET target_id='SYN-OTHER' WHERE operation_id=?",
                  (op,))
        c.commit()
        assert "NON_FK_OPERATION_AUDIT_ACTOR_TARGET_MISMATCH" in reasons(c, table, op)
        c.close()

        c = db(table, op)
        c.execute("DELETE FROM operation_audit WHERE operation_id=?", (op,))
        c.commit()
        assert "NON_FK_OPERATION_AUDIT_MISSING" in reasons(c, table, op)
        c.close()

        c = db(table, op)
        assert "ARCHIVE_OPERATION_NOT_FOUND" in reasons(c, table, "SYN-MISSING")
        c.close()

        c = db(table, op)
        first = json.dumps(snapshot(table, "SYN-OTHER"), ensure_ascii=False)
        c.execute('UPDATE "' + table + '" SET snapshot_chunk=? WHERE operation_id=? AND chunk_index=1',
                  (first, op))
        c.execute('DELETE FROM "' + table + '" WHERE operation_id=? AND chunk_index=2',
                  (op,))
        c.execute('UPDATE "' + table + '" SET chunk_count=1 WHERE operation_id=?',
                  (op,))
        c.commit()
        assert "SNAPSHOT_PRACTICE_ID_MISMATCH" in reasons(c, table, op)
        c.close()

    # Both archive tables are not protected by a practice FK.
    con = sqlite3.connect(":memory:")
    con.executescript(SCHEMA.read_text())
    for name in mod.ARCHIVE_REQUIREMENTS:
        assert not con.execute('PRAGMA foreign_key_list("' + name + '")').fetchall()
    assert not con.execute('PRAGMA foreign_key_list("operation_audit")').fetchall()
    con.close()

    with tempfile.TemporaryDirectory() as d:
        con = sqlite3.connect(str(Path(d) / "must-not-access.sqlite"))
        try:
            mod.examine_archive(con, TABLES[0][0], PID, TABLES[0][1])
            raise AssertionError("disk database was not refused")
        except ValueError:
            pass
        finally:
            con.close()
    print("PHASE86_GAS_FIRST_ONLY_COMPLETED_STATUS_AND_FLUSH_PARITY_PASS")
    print("PHASE86_CHUNK_COUNT_JSON_OPERATION_TARGET_AUDIT_NO_FK_NO_GO_PASS")
    print("PHASE86_MATCH_DELETE_AUDIT_CATCH_VS_APPROVED_D1_ATOMIC_B_PASS")
    print("PHASE86_MEMORY_ONLY_QUERY_ONLY_NO_PII_NO_REAL_RECOVERY_PASS")


if __name__ == "__main__":
    run()
