#!/usr/bin/env python3
"""Phase90: approved ①B/②B match-commit transactional *candidate*, SYN SQLite :memory: ONLY.

This cannot prove Cloudflare native D1 transaction behavior, real OIDC, or the
future Worker. It has no network/Google/D1 route or actual data migration.
The existing candidate schema is used unchanged, not applied to services.
"""
from __future__ import annotations

import hashlib
import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCHEMA = ROOT / "d1-staging/migrations/0002_business_skeleton.sql"
PID = "SYN-P90"
PID_OTHER = "SYN-P90-OTHER"
ACTOR = "SYN-ADMIN"
NOW = "SYN-TIME"


class Candidate:
    def __init__(self):
        self._conn = sqlite3.connect(":memory:", isolation_level=None)
        assert not any(path for _, _, path in self._conn.execute("PRAGMA database_list"))
        self._conn.execute("PRAGMA foreign_keys=ON")
        self._conn.executescript(SCHEMA.read_text(encoding="utf-8"))
        for pid in (PID, PID_OTHER):
            self._conn.execute(
                """INSERT INTO practices(practice_id,practice_date,place,start_time,
                   end_time,hours,enabled,remark,version)
                   VALUES(?,'2026-11-23','SYN-HALL','18:00','21:00',3,1,'',1)""",
                (pid,),
            )
            old = '{"sessionVersion":1,"settingsVersion":1,"payload":"SYN-OLD"}'
            self._conn.execute(
                "INSERT INTO match_sessions(practice_id,active_revision_id,"
                "session_version,settings_version,updated_at_raw) VALUES(?,?,?,?,?)",
                (pid, "SYN-OLD-" + pid, 1, 1, NOW),
            )
            self._conn.execute(
                "INSERT INTO match_revision_chunks(revision_id,practice_id,stage,"
                "state_json_chunk,sha256,operation_id,created_at_raw,chunk_index,chunk_total)"
                " VALUES(?,?,?,?,?,?,?,?,?)",
                ("SYN-OLD-" + pid, pid, "ready", old,
                 hashlib.sha256(old.encode()).hexdigest(), "SYN-INITIAL-" + pid,
                 NOW, 1, 1),
            )

    def close(self):
        self._conn.close()

    def snapshot(self):
        # A privileged *test-only* comparison of fake memory, never returned
        # by public review or printed to a GitHub log.
        tables=("match_sessions", "match_revision_chunks",
                "match_operation_audit", "operation_audit")
        return {table:self._conn.execute('SELECT * FROM "'+table+'" ORDER BY 1,2').fetchall()
                for table in tables}

    def _guard(self, pid, actor, operation, operation_id, state):
        if not all(type(x) is str and x.startswith("SYN-")
                   for x in (pid, actor, operation_id)):
            raise ValueError("FICTIONAL_ID_ONLY")
        if pid not in (PID,PID_OTHER) or operation != "match.advance":
            raise ValueError("FICTIONAL_SCOPE_ONLY")
        if not isinstance(state,dict) or not isinstance(state.get("payload"),str) or (
            not state["payload"].startswith("SYN-")
        ):
            raise ValueError("FICTIONAL_STATE_ONLY")

    def _previous(self, operation_id, pid, actor, operation):
        cur=self._conn.execute(
            "SELECT operation, actor_member_id, target_id, result_json"
            " FROM operation_audit WHERE operation_id=?", (operation_id,),
        ).fetchone()
        if not cur:
            return None
        if (cur[0],cur[1],cur[2]) != (operation,actor,pid):
            return {"ok":False,"code":"OP_ID_REUSE"}
        audit=self._conn.execute(
            "SELECT actor_member_id, practice_id FROM match_operation_audit"
            " WHERE operation_id=?", (operation_id,),
        ).fetchone()
        if audit != (actor,pid):
            return {"ok":False,"code":"INCOMPLETE_MATCH_AUDIT"}
        result=json.loads(cur[3])
        return {"ok":True,"replayed":True,"revision":result["revision"],
                "session_version":result["session_version"]}

    def commit(self, *, pid=PID, actor=ACTOR, operation_id="SYN-OP-1",
               operation="match.advance", expected=1, state=None, fault=None):
        if state is None:
            state={"sessionVersion":2, "settingsVersion":1, "payload":"SYN-MATCH"}
        self._guard(pid,actor,operation,operation_id,state)
        if not isinstance(expected,int) or isinstance(expected,bool) or expected<0:
            raise ValueError("FICTIONAL_EXPECTED_VERSION_ONLY")
        if fault not in (None,"after_staging","after_ready","after_pointer",
                         "after_match_audit","after_operation_audit",
                         "after_commit_ack_lost"):
            raise ValueError("UNAUTHORIZED_FAULT_INJECTION")
        def hit(name):
            if fault==name:
                raise RuntimeError("SYN_FAILURE_STAGE")
        con=self._conn
        # The idempotency read, CAS and all writes are inside one transaction.
        # Real D1/native app is NOT covered by this SQLite model.
        con.execute("BEGIN IMMEDIATE")
        try:
            prior=self._previous(operation_id,pid,actor,operation)
            if prior:
                con.execute("COMMIT")
                return prior
            current=con.execute(
                "SELECT session_version FROM match_sessions WHERE practice_id=?",
                (pid,),
            ).fetchone()
            if current != (expected,):
                con.execute("ROLLBACK")
                return {"ok":False,"code":"VERSION_CONFLICT"}
            rev="SYN-REV-" + operation_id
            source=json.dumps(state,ensure_ascii=False,separators=(",",":"))
            # Phase90 fixtures contain ASCII values. UTF16 split-surrogates are
            # not a general TEXT encoding proof (see Phase87/88).
            if any(ord(c)>127 for c in source):
                con.execute("ROLLBACK")
                return {"ok":False,"code":"UTF16_TEXT_ENCODING_UNPROVEN"}
            chunks=[source[i:i+30000] for i in range(0,len(source),30000)] or [""]
            if len(chunks)>30:
                con.execute("ROLLBACK")
                return {"ok":False,"code":"CHUNK_LIMIT"}
            sha=hashlib.sha256(source.encode("utf8")).hexdigest()
            for idx,chunk in enumerate(chunks,1):
                con.execute(
                    "INSERT INTO match_revision_chunks(revision_id,practice_id,stage,"
                    "state_json_chunk,sha256,operation_id,created_at_raw,chunk_index,chunk_total)"
                    " VALUES(?,?,?,?,?,?,?,?,?)",
                    (rev,pid,"staging",chunk,sha,operation_id,NOW,idx,len(chunks)),
                )
            hit("after_staging")
            con.execute(
                "UPDATE match_revision_chunks SET stage='ready'"
                " WHERE revision_id=? AND practice_id=?",
                (rev,pid),
            )
            hit("after_ready")
            # Commit marker cannot succeed if expected version changed.
            changed=con.execute(
                "UPDATE match_sessions SET active_revision_id=?,session_version=?,"
                " settings_version=?,updated_at_raw=?"
                " WHERE practice_id=? AND session_version=?"
                " RETURNING practice_id",
                (rev,state["sessionVersion"],state["settingsVersion"],NOW,pid,expected),
            ).fetchall()
            if len(changed)!=1:
                raise RuntimeError("VERSION_CAS_FAILED")
            hit("after_pointer")
            con.execute(
                "INSERT INTO match_operation_audit(operation_id,practice_id,"
                "actor_member_id,action,session_version,created_at_raw,details)"
                " VALUES(?,?,?,?,?,?,?)",
                (operation_id,pid,actor,"advance",state["sessionVersion"],NOW,rev),
            )
            hit("after_match_audit")
            result={"revision":rev,"session_version":state["sessionVersion"]}
            con.execute(
                "INSERT INTO operation_audit(operation_id,operation,actor_member_id,"
                "timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)",
                (operation_id,operation,actor,NOW,pid,json.dumps(result)),
            )
            hit("after_operation_audit")
            con.execute("COMMIT")
            if fault=="after_commit_ack_lost":
                return {"ok":False,"code":"RESULT_UNKNOWN"}
            return {"ok":True,"replayed":False,**result}
        except (sqlite3.Error, RuntimeError):
            if con.in_transaction:
                con.execute("ROLLBACK")
            return {"ok":False,"code":"ATOMIC_ABORT"}
