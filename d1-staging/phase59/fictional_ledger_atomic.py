#!/usr/bin/env python3
"""Phase59 fictional ledger confirm/unlock + Phase58 session in ONE SQLite txn.

This is a NON-DEPLOYED, synthetic balance-preservation study. No production
D1 binding, GAS/Sheets, real LINE subject, admin or opening amount is used.
"""
from __future__ import annotations

import datetime
import pathlib
import re
import sqlite3
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "d1-staging/phase58"))
from fictional_access_matrix import Denied, authorize_snapshot

KINDS = {"opening":0, "practice":1, "reimbursement":2, "other":3}
MAX_SAFE_INT = (1 << 53) - 1
DDL = """
CREATE TABLE p59_ledger (
  row_id TEXT PRIMARY KEY,
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN('opening','practice','reimbursement','other')),
  income INTEGER NOT NULL CHECK(income>=0),
  expense INTEGER NOT NULL CHECK(expense>=0),
  balance INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN('open','confirmed')),
  version INTEGER NOT NULL CHECK(version>=1),
  confirmed_by TEXT
);
CREATE TABLE p59_ledger_result (
  operation_id TEXT PRIMARY KEY,
  actor_member_id TEXT NOT NULL,
  row_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN('confirm','unlock')),
  expected_version INTEGER NOT NULL,
  resulting_version INTEGER NOT NULL,
  resulting_status TEXT NOT NULL,
  FOREIGN KEY(operation_id) REFERENCES p58_operation_audit(operation_id)
);
"""


def install_fictional_ledger(db: sqlite3.Connection):
    db.executescript(DDL)


def _checked_date(s: str):
    try:
        x = datetime.date.fromisoformat(s)
    except (ValueError, TypeError):
        raise Denied("ledger_invalid_date")
    if x.isoformat() != s:
        raise Denied("ledger_invalid_date")
    return x


def _snapshot(db: sqlite3.Connection):
    raw = db.execute(
        """SELECT row_id,day,kind,income,expense,balance,status,version,confirmed_by
           FROM p59_ledger"""
    ).fetchall()
    rows = [
        dict(zip(("row_id","day","kind","income","expense","balance",
                  "status","version","confirmed_by"),r)) for r in raw
    ]
    if len(rows)>5000:
        raise Denied("ledger_row_limit")
    for r in rows:
        _checked_date(r["day"])
        if any(not isinstance(r[k],int) or isinstance(r[k],bool)
               or abs(r[k])>MAX_SAFE_INT for k in ("income","expense","balance")):
            raise Denied("ledger_non_integer_safe_value")
    rows.sort(key=lambda r:(r["day"],KINDS[r["kind"]],r["row_id"]))
    if sum(r["kind"]=="opening" for r in rows)!=1 or not rows or rows[0]["kind"]!="opening":
        raise Denied("ledger_opening_missing_or_misordered")
    expected=rows[0]["balance"]
    if expected<0 or rows[0]["status"]!="confirmed" or rows[0]["income"]!=0 or rows[0]["expense"]!=0:
        raise Denied("ledger_invalid_opening")
    for row in rows[1:]:
        expected += row["income"]-row["expense"]
        if abs(expected)>MAX_SAFE_INT or row["balance"]!=expected:
            raise Denied("ledger_balance_inconsistent")
    return rows


def fictional_ledger_action(
    db: sqlite3.Connection, *, operation_id: str, row_id: str,
    action: str, expected_version: int, today: str = "2026-11-22",
    verified_identity: dict,
):
    """Call is an explicit invocation only; NEVER an automatic POST retry."""
    if action not in ("confirm","unlock"):
        raise Denied("ledger_action_not_supported")
    _checked_date(today)
    if not row_id or not re.fullmatch(r"[A-Za-z0-9_-]{8,100}",operation_id or ""):
        raise Denied("operation_id_and_target_required")
    db.execute("BEGIN IMMEDIATE")
    try:
        # Auth + chronology/version + audit/ledger update all run under
        # the SAME SQLite write lock. No pre-authorized role from a client.
        ctx = dict(verified_identity)
        ctx["payload"]={"action":action}
        grant=authorize_snapshot(db,"ledger.change",**ctx)
        actor=grant["member_id"]

        existing=db.execute(
            """SELECT actor_member_id,row_id,action,expected_version,
                      resulting_version,resulting_status
               FROM p59_ledger_result WHERE operation_id=?""",
            (operation_id,),
        ).fetchone()
        if existing:
            if existing[:4]!=(actor,row_id,action,expected_version):
                raise Denied("operation_id_actor_target_action_reuse")
            db.execute("COMMIT")
            return {"status":"read_only_prior_result","row_id":row_id,
                    "version":existing[4],"ledger_status":existing[5]}
        if db.execute("SELECT 1 FROM p58_operation_audit WHERE operation_id=?",
                      (operation_id,)).fetchone():
            raise Denied("operation_id_already_used_by_another_operation")

        rows=_snapshot(db)
        found=[r for r in rows if r["row_id"]==row_id]
        if len(found)!=1:
            raise Denied("ledger_target_missing")
        target=found[0]
        if target["kind"]=="opening":
            raise Denied("opening_immutable")
        if not isinstance(expected_version,int) or isinstance(expected_version,bool) or expected_version!=target["version"]:
            raise Denied("ledger_version_conflict")
        idx=rows.index(target)
        if action=="confirm":
            if target["status"]!="open":
                raise Denied("ledger_already_confirmed")
            if target["day"]>today:
                raise Denied("ledger_future_date_not_confirmable")
            if any(x["kind"]!="opening" and x["status"]!="confirmed" for x in rows[:idx]):
                raise Denied("ledger_prior_pending")
            new_status="confirmed"
            confirmed_by=actor
        else:
            if target["status"]!="confirmed":
                raise Denied("ledger_not_confirmed")
            if any(x["kind"]!="opening" and x["status"]=="confirmed" for x in rows[idx+1:]):
                raise Denied("ledger_later_confirmed")
            new_status="open"
            confirmed_by=None

        db.execute("""UPDATE p59_ledger SET status=?,version=version+1,
                      confirmed_by=? WHERE row_id=? AND version=?""",
                   (new_status,confirmed_by,row_id,expected_version))
        if db.execute("SELECT changes()").fetchone()[0]!=1:
            raise Denied("ledger_cas_lost")
        # This receipt and the real target update share one transaction.
        db.execute("INSERT INTO p58_operation_audit VALUES(?,?,?,?,?)",
                   (operation_id,actor,"ledger.change",row_id,
                    "synthetic_write_only"))
        db.execute("""INSERT INTO p59_ledger_result
                      VALUES(?,?,?,?,?,?,?)""",
                   (operation_id,actor,row_id,action,expected_version,
                    expected_version+1,new_status))
        # Confirm/unlock must NOT silently alter balances, old confirmed
        # amounts or opening. Re-check full ordering/balance while locked.
        after=_snapshot(db)
        if [(r["row_id"],r["income"],r["expense"],r["balance"]) for r in rows]!=[
           (r["row_id"],r["income"],r["expense"],r["balance"]) for r in after]:
            raise Denied("ledger_balance_changed")
        db.execute("COMMIT")
        return {"status":"fictional_committed","row_id":row_id,
                "version":expected_version+1,"ledger_status":new_status}
    except BaseException:
        db.execute("ROLLBACK")
        raise
