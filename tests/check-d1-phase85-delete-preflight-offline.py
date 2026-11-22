#!/usr/bin/env python3
"""Phase85 fictional SQLite :memory: preflight / regression. No live writes."""
from __future__ import annotations

import importlib.util
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
M = ROOT / "d1-staging/phase85/read_only_delete_preflight.py"
SCHEMA = ROOT / "d1-staging/migrations/0002_business_skeleton.sql"
GAS = ROOT / "gas-staging/コード.gs"
spec = importlib.util.spec_from_file_location("phase85_gate", M)
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
PID = "SYN-P85"


def setup():
    con = sqlite3.connect(":memory:")
    con.execute("PRAGMA foreign_keys=ON")
    con.executescript(SCHEMA.read_text())
    con.executemany(
        """INSERT INTO practices(practice_id,practice_date,place,start_time,
        end_time,hours,enabled,remark,version) VALUES(?,?,?,?,?,?,?,?,?)""",
        [(PID, "2026-11-23", "架空体育館", "18:00", "21:00", 3, 1, "", 2),
         ("SYN-OTHER", "2026-11-24", "架空別体育館", "18:00", "21:00", 3, 1, "", 1)],
    )
    con.execute(
        """INSERT INTO attendances(practice_id,participant_id,display_name,
        category,attending) VALUES(?, 'SYN-A', '架空参加者', 'member', 1)""", (PID,)
    )
    con.execute(
        """INSERT INTO payments(practice_id,participant_id,completed)
        VALUES(?,'SYN-A',0)""", (PID,)
    )
    con.execute(
        """INSERT INTO ledger_rows(row_id,ledger_date,label,balance_yen,
        kind,practice_id,status,version,receipt_file_id)
        VALUES('SYN-LEDGER','2026-11-23','架空会計',0,'practice',?,'open',1,'SYN-DRIVE-REFERENCE')""",
        (PID,),
    )
    con.execute(
        """INSERT INTO visitor_requests(request_id,practice_id,participant_id,
        name,status) VALUES('SYN-REQUEST',?,'SYN-V','架空申請','approved')""", (PID,)
    )
    con.execute(
        """INSERT INTO match_sessions(practice_id,active_revision_id,
        session_version,settings_version) VALUES(?,'SYN-REV',1,1)""", (PID,)
    )
    for i, text in enumerate(['{"state":', '"synthetic"}'], start=1):
        con.execute(
            """INSERT INTO match_revision_chunks(revision_id,practice_id,stage,
            state_json_chunk,sha256,operation_id,chunk_index,chunk_total)
            VALUES('SYN-REV',?,'ready',? ,?,'SYN-MATCH-OP',?,2)""",
            (PID, text, "a" * 64, i),
        )
    con.execute(
        """INSERT INTO match_operation_audit(operation_id,practice_id,action,
        session_version,created_at_raw)
        VALUES('SYN-MATCH-OP',?,'generate',1,'SYN-TIME')""", (PID,)
    )
    con.execute(
        """INSERT INTO guest_links(token_hash,practice_id,expires_at_raw)
        VALUES('SYN-TOKEN-HASH',?,'SYN-EXPIRY')""", (PID,)
    )
    con.execute(
        """INSERT INTO cash_audits(practice_id,audit_date,counts_json,
        cash_total_yen,book_balance_yen,difference_yen,version)
        VALUES(?,'2026-11-23','{}',0,0,0,1)""", (PID,)
    )
    # All four NO-FK archive candidates exist; this is intentionally NOT
    # sufficient proof of their original contents, immutability or authority.
    con.execute(
        """INSERT INTO practice_delete_archive_chunks(operation_id,practice_id,
        chunk_index,chunk_count,snapshot_chunk,status)
        VALUES('SYN-ARCHIVE',?,1,1,'{}','prepared')""", (PID,)
    )
    con.execute(
        """INSERT INTO participant_action_archive(operation_id,practice_id,
        participant_id,action,before_json,status)
        VALUES('SYN-PART-OP',?,'SYN-A','update','{}','done')""", (PID,)
    )
    con.execute(
        """INSERT INTO match_delete_archive_chunks(operation_id,practice_id,
        chunk_index,chunk_count,snapshot_chunk,status)
        VALUES('SYN-MATCH-ARCHIVE',?,1,1,'{}','prepared')""", (PID,)
    )
    con.execute(
        """INSERT INTO visitor_decision_archive(operation_id,request_id,
        practice_id,action,before_json,status)
        VALUES('SYN-VIS-OP','SYN-REQUEST',?,'approve','{}','done')""", (PID,)
    )
    con.execute(
        """INSERT INTO operation_audit(operation_id,operation,timestamp_raw,
        target_id,result_json) VALUES('SYN-DELETE-OP','schedule.delete',
        'SYN-TIME',?,'{}')""", (PID,)
    )
    # Out-of-scope second schedule must not affect target diagnosis.
    con.execute(
        """INSERT INTO guest_links(token_hash,practice_id,expires_at_raw)
        VALUES('SYN-OTHER-TOKEN','SYN-OTHER','SYN-EXPIRY')"""
    )
    con.commit()
    return con


def assert_denied(fn, exception):
    try:
        fn()
    except exception:
        return
    raise AssertionError("unsafe operation was not rejected")


def run():
    gas = GAS.read_text()
    for marker in (
        "var SCHEDULE_DELETE_TABS_=[",
        "function scheduleDeletePlan_(ss,existing)",
        "function scheduleArchivePrepare_(ss,member,operationId,existing,plan)",
        "function scheduleDeleteExecute_(ss,member,payload,existing)",
        "SpreadsheetApp.flush(); // ensure recovery archive is committed before deletion",
        "if(affected.some(function(r){return r.status==='confirmed';}))",
        "sheet_(ss,'練習日程').deleteRow(existing.rowNumber);",
    ):
        assert marker in gas, ("Current GAS delete contract changed", marker)
    assert len(mod.PREIMAGE_ORDER) == 9
    assert mod.UNMODELED_SEVEN == {
        "attendances", "payments", "match_sessions", "match_revision_chunks",
        "match_operation_audit", "guest_links", "cash_audits",
    }
    con = setup()
    assert con.execute("PRAGMA foreign_key_check").fetchone() is None
    original_changes = con.total_changes
    no_proof = mod.review_read_only(con, PID)
    assert no_proof["real_go"] is False
    assert no_proof["delete_go"] is False
    assert no_proof["restore_go"] is False
    assert no_proof["pii_access"] is False
    assert all(no_proof["counts"][table] for table in mod.PREIMAGE_ORDER)
    assert sum(x.startswith("PREIMAGE_MISSING_OR_CHANGED:")
               for x in no_proof["findings"]) == 9
    assert "GUEST_LINK_NOT_REVOKED" in no_proof["findings"]
    assert "MATCH_UTF16_HASH_PARITY_UNVERIFIED" in no_proof["findings"]
    assert "EXTERNAL_RECEIPT_PRESERVATION_UNVERIFIED" in no_proof["findings"]
    assert "NON_FK_AUDIT_WORM_RETENTION_UNVERIFIED" in no_proof["findings"]
    assert con.total_changes == original_changes
    # The old Phase83 two-table preimage is insufficient for the other seven.
    complete = mod.fictional_manifest(con, PID)
    two_only = {k: v for k, v in complete.items() if k in mod.PHASE83_COVERED}
    two = mod.review_read_only(con, PID, two_only)
    missing = {x.split(":", 1)[1] for x in two["findings"]
               if x.startswith("PREIMAGE_MISSING_OR_CHANGED:")}
    assert missing == mod.UNMODELED_SEVEN, missing
    # Even a perfect claimed digest from synthetic rows is NOT a WORM proof.
    all_claimed = mod.review_read_only(con, PID, complete)
    assert not any(x.startswith("PREIMAGE_MISSING_OR_CHANGED:")
                   for x in all_claimed["findings"])
    assert all_claimed["real_go"] is False
    assert "PREIMAGE_AUTHENTICITY_AND_ATOMICITY_UNVERIFIED" in all_claimed["findings"]

    # Prove the diagnostic itself can run with SQLite query_only=ON.
    con.execute("PRAGMA query_only=ON")
    assert mod.review_read_only(con, PID, complete) == all_claimed
    con.execute("PRAGMA query_only=OFF")
    # Payment mutation invalidates a previously captured immutable manifest.
    con.execute(
        "UPDATE payments SET version=version+1 WHERE practice_id=?", (PID,)
    )
    con.commit()
    stale = mod.review_read_only(con, PID, complete)
    assert "PREIMAGE_MISSING_OR_CHANGED:payments" in stale["findings"]

    # Missing chunk, wrong hash length and a dangling revision must fail closed.
    con.execute(
        "DELETE FROM match_revision_chunks WHERE revision_id='SYN-REV' AND chunk_index=2"
    )
    con.commit()
    damaged = mod.review_read_only(con, PID)
    assert "MATCH_CHUNK_SEQUENCE_OR_DIGEST_INVALID" in damaged["findings"]
    con.execute(
        "UPDATE match_sessions SET active_revision_id='SYN-NOT-FOUND' WHERE practice_id=?",
        (PID,),
    )
    con.commit()
    assert "MATCH_ACTIVE_REVISION_MISSING" in mod.review_read_only(con, PID)["findings"]

    # Database FK forbids parent-first or attendance-before-payment deletion;
    # these destructive statements occur only inside fictional :memory: test.
    assert_denied(
        lambda: con.execute("DELETE FROM practices WHERE practice_id=?", (PID,)),
        sqlite3.IntegrityError,
    )
    con.rollback()
    assert_denied(
        lambda: con.execute(
            "DELETE FROM attendances WHERE practice_id=? AND participant_id='SYN-A'",
            (PID,),
        ),
        sqlite3.IntegrityError,
    )
    con.rollback()
    assert con.execute("SELECT COUNT(*) FROM payments WHERE practice_id=?",
                       (PID,)).fetchone()[0] == 1

    # Authority is never inferred from a UI-selected role or supplied hashes.
    assert_denied(
        lambda: mod.review_read_only(con, "REAL-PRACTICE", {}),
        ValueError,
    )
    # Real disk-backed databases may not be accessed by this module.
    import tempfile
    with tempfile.TemporaryDirectory() as temp:
        disk = sqlite3.connect(str(Path(temp) / "not-allowed.sqlite"))
        assert_denied(lambda: mod.review_read_only(disk, PID), ValueError)
        disk.close()

    # No PII or raw preimage content may enter the returned report.
    text = str(no_proof)
    assert "架空参加者" not in text and "架空申請" not in text
    assert "SYN-TOKEN-HASH" not in text and "SYN-DRIVE-REFERENCE" not in text
    assert no_proof["counts"]["guest_links"] == 1  # other schedule excluded
    con.close()
    print("PHASE85_GAS_8_SHEET_TO_9_D1_TABLE_PREIMAGE_PARITY_PASS")
    print("PHASE85_SEVEN_UNMODELED_TABLES_FAIL_CLOSED_PASS")
    print("PHASE85_MATCH_CHUNK_GUEST_LINK_CASH_AUDIT_WORM_DIAGNOSTIC_PASS")
    print("PHASE85_MEMORY_SQLITE_QUERY_ONLY_AND_FK_ORDERING_PASS")
    print("PHASE85_SYNTHETIC_PREIMAGE_NEVER_AUTHORIZES_REAL_DELETE_OR_RECOVERY")


if __name__ == "__main__":
    run()
