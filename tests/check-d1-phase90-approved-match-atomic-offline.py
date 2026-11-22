#!/usr/bin/env python3
"""Phase90 approved D1 ①B/②B simulated with fake in-memory SQLite only."""
from __future__ import annotations

import importlib.util
from pathlib import Path
import sqlite3

ROOT=Path(__file__).resolve().parents[1]
SRC=ROOT/"d1-staging/phase90/fictional_approved_match_atomic.py"
APPROVED=ROOT/"docs/D1_APPROVED_OPERATION_MATCH_ATOMIC_POLICY.md"
spec=importlib.util.spec_from_file_location("p90",SRC)
p90=importlib.util.module_from_spec(spec)
spec.loader.exec_module(p90)


def run():
    approved=APPROVED.read_text()
    for marker in ("①B", "②B", "操作種別・操作者・対象ID", "全体ロールバック"):
        assert marker in approved, marker
    source=SRC.read_text()
    assert 'con.execute("BEGIN IMMEDIATE")' in source
    assert 'con.execute("ROLLBACK")' in source
    assert 'RETURNING practice_id' in source
    assert 'INSERT OR REPLACE' not in source

    for fault in ("after_staging","after_ready","after_pointer",
                  "after_match_audit","after_operation_audit"):
        db=p90.Candidate()
        before=db.snapshot()
        failed=db.commit(fault=fault)
        assert not failed["ok"] and failed["code"]=="ATOMIC_ABORT",(fault,failed)
        assert db.snapshot()==before,("not rolled back",fault)
        assert db.snapshot()["match_sessions"][0][1].startswith("SYN-OLD-")
        db.close()

    db=p90.Candidate()
    baseline=db.snapshot()
    good=db.commit()
    assert good["ok"] and not good["replayed"]
    assert good["revision"]=="SYN-REV-SYN-OP-1"
    committed=db.snapshot()
    assert committed!=baseline
    assert any(row[1]=="SYN-REV-SYN-OP-1" for row in committed["match_sessions"])
    assert any(row[0]=="SYN-REV-SYN-OP-1" and row[2]=="ready"
               for row in committed["match_revision_chunks"])
    assert any(row[0]=="SYN-OP-1" for row in committed["operation_audit"])
    assert any(row[0]=="SYN-OP-1" for row in committed["match_operation_audit"])
    repeated=db.commit()
    assert repeated["ok"] and repeated["replayed"]
    assert repeated["revision"]==good["revision"]
    assert db.snapshot()==committed, "same-op retry created a second revision"

    wrong_target=db.commit(pid=p90.PID_OTHER)
    wrong_actor=db.commit(actor="SYN-OTHER-ACTOR")
    assert wrong_target["code"]=="OP_ID_REUSE"
    assert wrong_actor["code"]=="OP_ID_REUSE"
    assert db.snapshot()==committed
    # Explicitly corrupt a fictional audit's operation name for the same ID:
    # a mismatched operation type must not silently replay a result.
    db._conn.execute(
        "UPDATE operation_audit SET operation='match.create' WHERE operation_id=?",
        ("SYN-OP-1",),
    )
    corrupted=db.snapshot()
    assert db.commit()["code"]=="OP_ID_REUSE"
    assert db.snapshot()==corrupted
    db.close()

    db=p90.Candidate()
    before=db.snapshot()
    bad_version=db.commit(expected=17)
    assert bad_version["code"]=="VERSION_CONFLICT" and db.snapshot()==before
    out=db.commit()
    assert out["ok"]
    after=db.snapshot()
    conflict=db.commit(operation_id="SYN-OP-SECOND", expected=1)
    assert conflict["code"]=="VERSION_CONFLICT" and db.snapshot()==after
    db.close()

    # Native SQLite audit trigger abort must roll back earlier staging+pointer.
    db=p90.Candidate()
    db._conn.executescript("""
    CREATE TRIGGER syn_p90_audit_failure BEFORE INSERT ON operation_audit
    WHEN NEW.operation_id='SYN-OP-TRIGGER'
    BEGIN SELECT RAISE(ABORT,'synthetic audit persistence failure'); END;
    """)
    before=db.snapshot()
    bad=db.commit(operation_id="SYN-OP-TRIGGER")
    assert bad["code"]=="ATOMIC_ABORT"
    assert db.snapshot()==before
    db.close()

    # An orphan old audit key prevents new revision commit, and must not
    # be treated as an idempotent success. No unapproved auto-cleanup.
    db=p90.Candidate()
    db._conn.execute(
        """INSERT INTO match_operation_audit(operation_id,practice_id,
        actor_member_id,action,session_version,created_at_raw,details)
        VALUES(?,?,?,?,?,?,?)""",
        ("SYN-OP-ORPHAN",p90.PID,p90.ACTOR,"advance",2,p90.NOW,"SYN-ORPHAN"),
    )
    before=db.snapshot()
    assert db.commit(operation_id="SYN-OP-ORPHAN")["code"]=="ATOMIC_ABORT"
    assert db.snapshot()==before
    db.close()

    # Complete operation history but missing match audit: do not replay.
    db=p90.Candidate()
    db._conn.execute(
        "INSERT INTO operation_audit(operation_id,operation,actor_member_id,"
        "timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)",
        ("SYN-OP-INCOMPLETE","match.advance",p90.ACTOR,p90.NOW,p90.PID,
         '{"revision":"SYN-REV-FAKE","session_version":2}'),
    )
    before=db.snapshot()
    blocked=db.commit(operation_id="SYN-OP-INCOMPLETE")
    assert blocked["code"]=="INCOMPLETE_MATCH_AUDIT"
    assert db.snapshot()==before
    db.close()

    # Network ACK loss after COMMIT is not a rollback. Same operation is
    # queried/replayed without making a second revision.
    db=p90.Candidate()
    unclear=db.commit(operation_id="SYN-OP-LOST",fault="after_commit_ack_lost")
    assert unclear["code"]=="RESULT_UNKNOWN"
    after=db.snapshot()
    retry=db.commit(operation_id="SYN-OP-LOST")
    assert retry["ok"] and retry["replayed"] and db.snapshot()==after
    db.close()

    db=p90.Candidate()
    before=db.snapshot()
    unicode_state={"sessionVersion":2,"settingsVersion":1,"payload":"SYN-😀"}
    assert db.commit(state=unicode_state)["code"]=="UTF16_TEXT_ENCODING_UNPROVEN"
    assert db.snapshot()==before
    too_big={"sessionVersion":2,"settingsVersion":1,"payload":"SYN-"+"x"*(30000*30+12)}
    assert db.commit(state=too_big)["code"]=="CHUNK_LIMIT"
    assert db.snapshot()==before
    try:
        db.commit(actor="REAL-ACTOR")
    except ValueError as exc:
        assert "FICTIONAL_ID_ONLY" in str(exc)
    else:
        raise AssertionError("real actor identifier unexpectedly accepted")
    assert db.snapshot()==before
    db.close()

    print("PHASE90_APPROVED_OPERATION_ACTOR_TARGET_REPLAY_AND_MISMATCH_PASS")
    print("PHASE90_5_STAGE_ROLLBACK_SQL_AUDIT_TRIGGER_AND_ORPHAN_PASS")
    print("PHASE90_ACK_LOST_EXACTLY_ONCE_REPLAY_AND_VERSION_CAS_PASS")
    print("PHASE90_UTF16_REAL_ENCODING_UNPROVEN_FAIL_CLOSED_PASS")
    print("PHASE90_SYN_ONLY_MEMORY_NO_REAL_D1_OR_PRODUCTION_PASS")


if __name__=="__main__":
    run()
