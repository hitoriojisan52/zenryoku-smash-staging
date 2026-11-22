#!/usr/bin/env python3
"""Phase58: fictional single-SQLite 47-route authorization contract, NEVER deployed.

IMPORTANT: This fixture is NOT the final D1 schema, a live BFF, LINE OIDC
verification, Phase51 fence status adoption, or a production authorization API.
The caller's verified_subject is stipulated to come from a trusted server-side
identity verification adapter. Client JSON is NEVER an identity source.
"""
from __future__ import annotations

import hashlib
import hmac
import sqlite3
import re
from pathlib import Path

GROUPS = {
    "pre_registration": frozenset({"member.status", "member.apply"}),
    "guest_capability": frozenset({"match.guest.get"}),
    "registered_member": frozenset({
        "session", "attendance.mine", "attendance.submit", "roster.line",
        "visitor.practices", "visitor.register", "visitor.request",
        "visitor.mine", "visitor.modify", "match.share.issue",
        "match.bootstrap", "match.practices", "match.get", "match.line",
    }),
    "duty_or_admin": frozenset({
        "overview", "payment.set", "category.set", "adjustment.set",
        "expense.set", "ledger.list", "ledger.change", "receipt.upload",
        "receipt.get", "cash.get", "cash.save", "schedule.list",
        "schedule.change", "schedule.delete.preview", "participant.list",
        "participant.change", "match.create", "match.delete",
        "match.change", "match.operation",
    }),
    "admin_only": frozenset({
        "member.manage.list", "member.manage.decide", "member.manage.role",
        "member.manage.edit", "member.manage.withdraw",
        "member.manage.withdraw.check", "visitor.admin.list",
        "visitor.decide", "match.share.revoke",
    }),
    "legacy_staging_exception": frozenset({"stage.selfRole"}),
}
OPERATION_GROUP = {op: name for name, ops in GROUPS.items() for op in ops}
assert sum(map(len, GROUPS.values())) == len(OPERATION_GROUP) == 47

FICTITIOUS_SCHEMA = """
PRAGMA foreign_keys=ON;
CREATE TABLE p58_member (
  member_id TEXT PRIMARY KEY,
  verified_line_subject TEXT NOT NULL UNIQUE,
  active INTEGER NOT NULL CHECK(active IN (0,1)),
  is_admin INTEGER NOT NULL CHECK(is_admin IN (0,1)),
  explicitly_revoked INTEGER NOT NULL DEFAULT 0 CHECK(explicitly_revoked IN (0,1)),
  auth_epoch INTEGER NOT NULL CHECK(auth_epoch>=1)
);
CREATE TABLE p58_duty_team(
  team_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL CHECK(enabled IN(0,1))
);
CREATE TABLE p58_membership(
  member_id TEXT NOT NULL, team_id TEXT NOT NULL,
  enabled INTEGER NOT NULL CHECK(enabled IN(0,1)),
  PRIMARY KEY(member_id,team_id),
  FOREIGN KEY(member_id) REFERENCES p58_member(member_id),
  FOREIGN KEY(team_id) REFERENCES p58_duty_team(team_id)
);
CREATE TABLE p58_session(
  session_hash TEXT PRIMARY KEY, member_id TEXT NOT NULL,
  verified_line_subject TEXT NOT NULL, auth_epoch INTEGER NOT NULL,
  browser_hash TEXT NOT NULL, csrf_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0
  CHECK(revoked IN(0,1))
);
CREATE TABLE p58_request(
  verified_line_subject TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK(status IN('pending','approved','rejected','withdrawal_processing'))
);
CREATE TABLE p58_visitor(
  request_id TEXT PRIMARY KEY, owner_member_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN('pending','approved','rejected','withdrawn')),
  version INTEGER NOT NULL CHECK(version>=1),
  ledger_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(ledger_confirmed IN(0,1)),
  match_locked INTEGER NOT NULL DEFAULT 0 CHECK(match_locked IN(0,1))
);
CREATE TABLE p58_practice_guard(
  practice_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL CHECK(enabled IN(0,1)),
  is_past INTEGER NOT NULL CHECK(is_past IN(0,1)),
  match_locked INTEGER NOT NULL CHECK(match_locked IN(0,1)),
  ledger_confirmed INTEGER NOT NULL CHECK(ledger_confirmed IN(0,1))
);
CREATE TABLE p58_guest(
  token_hash TEXT PRIMARY KEY, expires_at INTEGER NOT NULL,
  revoked INTEGER NOT NULL CHECK(revoked IN(0,1)),
  practice_enabled INTEGER NOT NULL CHECK(practice_enabled IN(0,1))
);
CREATE TABLE p58_operation_audit(
  operation_id TEXT PRIMARY KEY, actor_member_id TEXT NOT NULL,
  operation TEXT NOT NULL, target TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK(outcome='synthetic_write_only')
);
CREATE TABLE p58_mutation(
  operation_id TEXT PRIMARY KEY, actor_member_id TEXT NOT NULL,
  operation TEXT NOT NULL, target TEXT NOT NULL,
  FOREIGN KEY(operation_id) REFERENCES p58_operation_audit(operation_id)
);
CREATE TRIGGER p58_no_demote_last_admin BEFORE UPDATE ON p58_member
WHEN OLD.active=1 AND OLD.is_admin=1
 AND (NEW.active<>1 OR NEW.is_admin<>1 OR NEW.explicitly_revoked=1)
 AND NOT EXISTS(SELECT 1 FROM p58_member WHERE member_id<>OLD.member_id
   AND active=1 AND is_admin=1 AND explicitly_revoked=0)
BEGIN SELECT RAISE(ABORT,'p58_last_admin_protected'); END;
CREATE TRIGGER p58_role_epoch_change AFTER UPDATE OF active,is_admin,explicitly_revoked
ON p58_member WHEN OLD.active<>NEW.active OR OLD.is_admin<>NEW.is_admin
 OR OLD.explicitly_revoked<>NEW.explicitly_revoked
BEGIN
 UPDATE p58_member SET auth_epoch=auth_epoch+1 WHERE member_id=NEW.member_id;
 UPDATE p58_session SET revoked=1 WHERE member_id=NEW.member_id;
END;
CREATE TRIGGER p58_duty_change AFTER UPDATE OF enabled ON p58_membership
WHEN OLD.enabled<>NEW.enabled
BEGIN
 UPDATE p58_member SET auth_epoch=auth_epoch+1 WHERE member_id=NEW.member_id;
 UPDATE p58_session SET revoked=1 WHERE member_id=NEW.member_id;
END;
CREATE TRIGGER p58_team_change AFTER UPDATE OF enabled ON p58_duty_team
WHEN OLD.enabled<>NEW.enabled
BEGIN
 UPDATE p58_member SET auth_epoch=auth_epoch+1 WHERE member_id IN
  (SELECT member_id FROM p58_membership WHERE team_id=NEW.team_id AND enabled=1);
 UPDATE p58_session SET revoked=1 WHERE member_id IN
  (SELECT member_id FROM p58_membership WHERE team_id=NEW.team_id AND enabled=1);
END;
CREATE TRIGGER p58_member_removed AFTER DELETE ON p58_member
BEGIN UPDATE p58_session SET revoked=1 WHERE member_id=OLD.member_id; END;
"""


class Denied(Exception):
    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


def new_fictional_file(path: Path) -> sqlite3.Connection:
    db = sqlite3.connect(path, timeout=15, isolation_level=None)
    db.execute("PRAGMA busy_timeout=15000")
    db.execute("PRAGMA journal_mode=WAL")
    db.executescript(FICTITIOUS_SCHEMA)
    return db


def open_fictional_file(path: Path) -> sqlite3.Connection:
    db = sqlite3.connect(path, timeout=15, isolation_level=None)
    db.execute("PRAGMA foreign_keys=ON")
    db.execute("PRAGMA busy_timeout=15000")
    db.execute("PRAGMA journal_mode=WAL")
    return db


def fixture_role(db: sqlite3.Connection, member_id: str) -> str:
    row = db.execute(
        "SELECT active,is_admin,explicitly_revoked FROM p58_member WHERE member_id=?",
        (member_id,),
    ).fetchone()
    if not row or row[0] != 1 or row[2] != 0:
        raise Denied("inactive_or_explicitly_revoked")
    if row[1] == 1:
        return "admin"
    is_duty = db.execute(
        """SELECT 1 FROM p58_membership m JOIN p58_duty_team t
           ON t.team_id=m.team_id WHERE m.member_id=? AND m.enabled=1
           AND t.enabled=1 LIMIT 1""",
        (member_id,),
    ).fetchone()
    return "duty" if is_duty else "member"


def cap_digest(raw: str) -> str:
    return hashlib.sha256(raw.encode("ascii")).hexdigest()


def authorize_snapshot(
    db: sqlite3.Connection, operation: str, *,
    verified_subject: str | None = None, session_hash: str | None = None,
    browser_hash: str | None = None, csrf_hash: str | None = None,
    guest_token: str | None = None, now: int = 1000,
    payload: dict | None = None, withdraw_gate: bool = False,
) -> dict:
    """Call while holding the SAME DB transaction as any subsequent write.

    verified_subject and session hashes must ONLY come from independent
    trusted server-side validation of OIDC/Cookie/CSRF. This toy deliberately
    does NOT implement those validators or create real session cookies.
    """
    data = payload or {}
    group = OPERATION_GROUP.get(operation)
    if group is None:
        raise Denied("unknown_operation")
    if group == "legacy_staging_exception":
        raise Denied("stage_only_not_future_d1_grant")
    if group == "guest_capability":
        if not guest_token:
            raise Denied("guest_capability_required")
        digest = cap_digest(guest_token)
        row = db.execute("SELECT token_hash,expires_at,revoked,practice_enabled FROM p58_guest WHERE token_hash=?", (digest,)).fetchone()
        if not row or row[1] <= now or row[2] or not row[3]:
            raise Denied("guest_capability_invalid")
        return {"allowed": True, "kind": "guest_read_only", "member_id": None,
                "expose_private_match_state": False}
    if not isinstance(verified_subject, str) or len(verified_subject) != 33 or verified_subject[0] != "U" or any(ch not in "0123456789abcdefABCDEF" for ch in verified_subject[1:]):
        raise Denied("server_verified_line_subject_required")
    people = db.execute(
        "SELECT member_id,active,is_admin,explicitly_revoked,auth_epoch FROM p58_member WHERE verified_line_subject=?",
        (verified_subject,),
    ).fetchall()
    if len(people) > 1:
        raise Denied("ambiguous_identity")
    person = people[0] if people else None
    history = db.execute("SELECT status FROM p58_request WHERE verified_line_subject=?", (verified_subject,)).fetchone()
    status = history[0] if history else "not_requested"
    if group == "pre_registration":
        if operation == "member.status":
            current = "withdrawal_processing" if status == "withdrawal_processing" else (
                "approved" if person and person[1] else "inactive" if person else status)
            return {"allowed": True, "kind": "status_only", "status": current}
        if status == "withdrawal_processing":
            raise Denied("withdrawal_processing_no_reapplication")
        if person and not person[1]:
            raise Denied("inactive_member_no_reapplication")
        if person and person[1]:
            return {"allowed": True, "kind": "no_new_application", "status": "approved"}
        if status == "pending":
            return {"allowed": True, "kind": "no_new_application", "status": "pending"}
        return {"allowed": True, "kind": "new_application_candidate", "status": "pending"}
    if not person or person[1] != 1 or person[3] != 0:
        raise Denied("registered_active_member_required")
    member_id = person[0]
    s = db.execute(
        """SELECT member_id,verified_line_subject,auth_epoch,browser_hash,
                  csrf_hash,expires_at,revoked FROM p58_session
           WHERE session_hash=?""",
        (session_hash,),
    ).fetchone() if session_hash else None
    if (not s or s[0] != member_id or s[1] != verified_subject or
        s[2] != person[4] or s[5] <= now or s[6] != 0 or
        not browser_hash or not csrf_hash or
        not hmac.compare_digest(s[3], browser_hash) or
        not hmac.compare_digest(s[4], csrf_hash)):
        raise Denied("session_identity_epoch_cookie_or_csrf_invalid")
    role = fixture_role(db, member_id)
    if group == "admin_only" and role != "admin":
        raise Denied("admin_required")
    if group == "duty_or_admin" and role not in ("admin", "duty"):
        raise Denied("duty_or_admin_required")
    if operation == "ledger.change":
        action = data.get("action")
        if action not in ("add", "edit", "delete", "confirm", "unlock"):
            raise Denied("ledger_action_invalid")
        if action == "unlock" and role != "admin":
            raise Denied("ledger_unlock_admin_only")
    if operation == "attendance.submit":
        if set(data) - {"operationId","practiceId","attending","memo","expectedVersion"}:
            raise Denied("attendance_identity_or_category_spoof")
        p = db.execute(
            "SELECT enabled,is_past,match_locked,ledger_confirmed FROM p58_practice_guard WHERE practice_id=?",
            (data.get("practiceId"),),
        ).fetchone()
        if not p or not p[0] or p[1] or p[2] or p[3]:
            raise Denied("attendance_business_lock")
    if operation == "visitor.modify":
        request_id = data.get("requestId")
        item = db.execute(
            "SELECT owner_member_id,status,version,ledger_confirmed,match_locked FROM p58_visitor WHERE request_id=?",
            (request_id,),
        ).fetchone()
        if not item or item[0] != member_id:
            raise Denied("visitor_sponsor_ownership_required")
        action = data.get("action")
        if (action == "delete" and item[1] != "pending") or (action == "edit" and item[1] != "approved") or action not in ("edit", "delete"):
            raise Denied("visitor_status_action_invalid")
        if item[3] or (item[4] and action == "edit"):
            raise Denied("visitor_ledger_or_match_locked")
        if item[2] != data.get("expectedVersion"):
            raise Denied("visitor_stale_version")
    if operation == "member.manage.withdraw":
        if not withdraw_gate:
            raise Denied("withdrawal_requires_independent_protection")
        target_id = data.get("memberId")
        target = db.execute(
            "SELECT active,is_admin,verified_line_subject FROM p58_member WHERE member_id=?",
            (target_id,),
        ).fetchone()
        if (not target or target_id == member_id or target_id != data.get("confirmMemberId")
            or target[0] != 1 or target[1] != 0):
            raise Denied("withdrawal_target_confirmation_or_role_forbidden")
        if not re.fullmatch(
            r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}",
            str(data.get("operationId") or ""),
        ):
            raise Denied("withdrawal_uuid4_required")
        pending = db.execute(
            "SELECT status FROM p58_request WHERE verified_line_subject=?",
            (target[2],),
        ).fetchone()
        if pending and pending[0] == "withdrawal_processing":
            raise Denied("withdrawal_already_processing")
    # Never return member permissions based on client-supplied role/memberId.
    # Read-only ordinary members receive the reduced match view (GAS behavior).
    return {"allowed": True, "kind": "registered_operation", "member_id": member_id,
            "role_from_db": role,
            "expose_private_match_state": operation == "match.get" and role in ("admin","duty"),
            "synthetic_operation_journal_supported": operation in FICTIONAL_WRITE_OPS}


# Only these hypothetical write paths use the synthetic operation journal.
# In particular, match.share.issue currently has special non-replay semantics,
# member.apply uses a pending uniqueness lock instead of a client operation ID,
# and destructive withdrawal must not be blindly replayed after uncertainty.
FICTIONAL_WRITE_OPS = frozenset({
    "attendance.submit", "visitor.register", "visitor.request", "visitor.modify",
    "visitor.decide", "member.manage.decide", "member.manage.role",
    "member.manage.edit", "match.share.revoke", "payment.set", "category.set",
    "adjustment.set", "expense.set", "ledger.change", "receipt.upload",
    "cash.save", "schedule.change", "participant.change",
    "match.create", "match.delete", "match.change",
})


def synthetic_write(
    db: sqlite3.Connection, operation: str, operation_id: str, target: str,
    **verified_server_only,
) -> str:
    """Toy atomic authorization + audit + mutation. NOT a business write API."""
    if operation not in FICTIONAL_WRITE_OPS:
        raise Denied("operation_not_suitable_for_generic_write_or_replay")
    if not operation_id or not target or not re.fullmatch(r"[A-Za-z0-9_-]{8,100}",operation_id):
        raise Denied("operation_id_and_target_required")
    db.execute("BEGIN IMMEDIATE")
    try:
        proof = authorize_snapshot(db, operation, **verified_server_only)
        if proof["kind"] != "registered_operation":
            raise Denied("registered_operation_required")
        member_id = proof["member_id"]
        supplied_payload = verified_server_only.get("payload") or {}
        if operation == "visitor.modify" and target != supplied_payload.get("requestId"):
            raise Denied("visitor_mutation_target_binding_mismatch")
        if operation == "attendance.submit" and target != (
            str(supplied_payload.get("practiceId")) + "|" + member_id
        ):
            raise Denied("attendance_mutation_target_binding_mismatch")
        old = db.execute(
            "SELECT actor_member_id,operation,target FROM p58_operation_audit WHERE operation_id=?",
            (operation_id,),
        ).fetchone()
        if old:
            if old != (member_id,operation,target):
                raise Denied("operation_id_actor_operation_target_reuse")
            db.execute("COMMIT")
            return "existing_same_operation_read_only"
        db.execute("INSERT INTO p58_operation_audit VALUES(?,?,?,?,?)",
                   (operation_id,member_id,operation,target,"synthetic_write_only"))
        db.execute("INSERT INTO p58_mutation VALUES(?,?,?,?)",
                   (operation_id,member_id,operation,target))
        db.execute("COMMIT")
        return "fictional_insert_recorded"
    except BaseException:
        db.execute("ROLLBACK")
        raise
