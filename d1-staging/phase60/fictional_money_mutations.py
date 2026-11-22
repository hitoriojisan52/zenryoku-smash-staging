#!/usr/bin/env python3
"""Phase60 OFFLINE-ONLY fictional money mutation study; NEVER a live D1 API.

Composes Phase58's TEST identity and Phase59's TEST ledger in one fresh SQLite
file. Confirmed financial balances remain immutable. Real LINE/OIDC, legacy
Sheets/form records, receipts, Cloudflare bindings, and production are excluded.
"""
from __future__ import annotations
import copy
import datetime
import json
import pathlib
import re
import sqlite3
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "d1-staging/phase58"))
sys.path.insert(0, str(ROOT / "d1-staging/phase59"))
from fictional_access_matrix import Denied, authorize_snapshot
from fictional_ledger_atomic import _checked_date, _snapshot, KINDS, MAX_SAFE_INT

FEES = {"member":800, "student":400, "visitor":1000, "duty":400, "shuttle":400}
FACTORS = {2:(6,8), 3:(7,8), 4:(1,1)}
SCHEMA = """
CREATE TABLE p60_practice(
  practice_id TEXT PRIMARY KEY, day TEXT NOT NULL,
  hours INTEGER NOT NULL CHECK(hours IN(2,3,4)),
  enabled INTEGER NOT NULL CHECK(enabled IN(0,1))
);
CREATE TABLE p60_attendee(
  practice_id TEXT NOT NULL, participant_id TEXT NOT NULL,
  category TEXT NOT NULL, attending INTEGER NOT NULL CHECK(attending IN(0,1)),
  version INTEGER NOT NULL CHECK(version>=0),
  PRIMARY KEY(practice_id,participant_id),
  FOREIGN KEY(practice_id) REFERENCES p60_practice(practice_id)
);
CREATE TABLE p60_payment(
  practice_id TEXT NOT NULL, participant_id TEXT NOT NULL,
  completed INTEGER NOT NULL CHECK(completed IN(0,1)),
  version INTEGER NOT NULL CHECK(version>=1),
  PRIMARY KEY(practice_id,participant_id),
  FOREIGN KEY(practice_id,participant_id)
    REFERENCES p60_attendee(practice_id,participant_id)
);
CREATE TABLE p60_adjustment(
  practice_id TEXT PRIMARY KEY, adjustment INTEGER NOT NULL,
  FOREIGN KEY(practice_id) REFERENCES p60_practice(practice_id)
);
CREATE TABLE p60_money_receipt(
  operation_id TEXT PRIMARY KEY, actor_member_id TEXT NOT NULL,
  operation TEXT NOT NULL, target TEXT NOT NULL,
  payload_fingerprint TEXT NOT NULL, result TEXT NOT NULL,
  FOREIGN KEY(operation_id) REFERENCES p58_operation_audit(operation_id)
);
"""


def install_fictional_money(db):
    db.executescript(SCHEMA)


def money_int(value, *, signed=False):
    if type(value) is not int or not -MAX_SAFE_INT <= value <= MAX_SAFE_INT:
        raise Denied("money_not_safe_integer")
    if not signed and value < 0:
        raise Denied("money_negative_forbidden")
    return value


def fee(category, hours):
    if category not in FEES or hours not in FACTORS:
        raise Denied("fee_category_or_hours_invalid")
    n,d = FACTORS[hours]
    # Match GAS ceil(base * factor / 100) * 100 using integer arithmetic.
    return ((FEES[category]*n + d*100-1)//(d*100))*100


def json_fingerprint(payload):
    try:
        return json.dumps(payload, sort_keys=True, ensure_ascii=False,
                          separators=(",",":"), allow_nan=False)
    except (ValueError,TypeError):
        raise Denied("invalid_payload")


def validate_snapshot(rows):
    # _snapshot already requires one opening and checks persisted balances.
    return {r["row_id"]:dict(r) for r in rows}


def recompute_and_protect(candidate, original):
    if len(candidate)>5000:
        raise Denied("ledger_row_limit")
    if len(set(candidate))!=len(candidate) or not candidate:
        raise Denied("ledger_duplicate_or_empty")
    assert len(original)==len(set(original))
    rows=sorted(candidate.values(),key=lambda x:
                (x["day"],KINDS[x["kind"]],x["row_id"]))
    if sum(x["kind"]=="opening" for x in rows)!=1 or rows[0]["kind"]!="opening":
        raise Denied("opening_immutable_or_not_first")
    running=rows[0]["balance"]
    money_int(running)
    for row in rows[1:]:
        _checked_date(row["day"])
        money_int(row["income"])
        money_int(row["expense"])
        running += row["income"]-row["expense"]
        if abs(running)>MAX_SAFE_INT:
            raise Denied("balance_overflow")
        if running != row["balance"]:
            row["balance"]=running
            if row["row_id"] in original and row["version"]==original[row["row_id"]]["version"]:
                row["version"]+=1
    for row in original.values():
        if row["status"]=="confirmed":
            after=candidate.get(row["row_id"])
            if after is None or (after["status"]=="confirmed" and after["balance"]!=row["balance"]):
                raise Denied("confirmed_balance_immutable")
    return rows


def practice_access(db,practice_id,today,rows):
    practice=db.execute("SELECT day,hours,enabled FROM p60_practice WHERE practice_id=?",
                        (practice_id,)).fetchone()
    if not practice or not practice[2]:
        raise Denied("practice_not_enabled")
    day,hours,_=practice
    _checked_date(day)
    current=rows.get("P-"+practice_id)
    if not current or current["kind"]!="practice" or current["day"]!=day:
        raise Denied("practice_ledger_absent_or_inconsistent")
    if day>today or current["status"]=="confirmed":
        raise Denied("collection_future_or_confirmed")
    previous=db.execute(
        """SELECT practice_id,day FROM p60_practice WHERE enabled=1
           AND day<? ORDER BY day,practice_id""",(day,)
    ).fetchall()
    if previous:
        prev=rows.get("P-"+previous[-1][0])
        if not prev or prev["status"]!="confirmed":
            raise Denied("previous_published_practice_not_confirmed")
    return day,hours,current


def collected_income(db,practice_id,hours):
    rows=db.execute(
        """SELECT a.participant_id,a.category,a.attending,
                  COALESCE(p.completed,0)
           FROM p60_attendee a LEFT JOIN p60_payment p
             ON a.practice_id=p.practice_id AND a.participant_id=p.participant_id
           WHERE a.practice_id=?""",(practice_id,)
    ).fetchall()
    total=sum(fee(cat,hours) for _,cat,attending,paid in rows if attending and paid)
    return money_int(total)


def _fresh_valid_state(db):
    original=validate_snapshot(_snapshot(db))
    for p,adj in db.execute("SELECT practice_id,adjustment FROM p60_adjustment").fetchall():
        money_int(adj,signed=True)
        current=db.execute("SELECT hours FROM p60_practice WHERE practice_id=?",
                           (p,)).fetchone()
        if not current or "P-"+p not in original:
            raise Denied("practice_adjustment_without_ledger")
        expected=collected_income(db,p,current[0])+adj
        if original["P-"+p]["income"]!=expected:
            raise Denied("collection_ledger_income_inconsistent")
    return original


def money_mutation(db,operation,operation_id,payload,verified_server_only,today="2026-11-22"):
    """Explicit operation, NOT a general retry handler. Server fields only."""
    if operation not in ("payment.set","adjustment.set","expense.set","ledger.change"):
        raise Denied("not_supported")
    if not isinstance(payload,dict):
        raise Denied("invalid_payload")
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,100}",operation_id or ""):
        raise Denied("invalid_operation_id")
    _checked_date(today)
    fingerprint=json_fingerprint(payload)
    db.execute("BEGIN IMMEDIATE")
    try:
        context=dict(verified_server_only)
        context["payload"]=payload if operation=="ledger.change" else {}
        actor=authorize_snapshot(db,operation,**context)["member_id"]
        target=(payload.get("rowId","") if operation=="ledger.change" else
                payload.get("practiceId",""))
        if operation=="payment.set":
            target=str(payload.get("practiceId",""))+"|"+str(payload.get("participantId",""))
        if not isinstance(target,str) or not target:
            raise Denied("invalid_target")
        old=db.execute(
            """SELECT actor_member_id,operation,target,payload_fingerprint,result
               FROM p60_money_receipt WHERE operation_id=?""",(operation_id,)
        ).fetchone()
        if old:
            if old[:4]!=(actor,operation,target,fingerprint):
                raise Denied("operation_id_actor_action_payload_reuse")
            db.execute("COMMIT")
            return dict(json.loads(old[4]),replayed=True)
        if db.execute("SELECT 1 FROM p58_operation_audit WHERE operation_id=?",
                      (operation_id,)).fetchone():
            raise Denied("operation_id_already_used")

        original=_fresh_valid_state(db)
        candidate=copy.deepcopy(original)
        related=None
        if operation=="payment.set":
            practice_id,person=payload.get("practiceId"),payload.get("participantId")
            _,hours,ledger=practice_access(db,practice_id,today,candidate)
            attendee=db.execute(
                "SELECT category,attending FROM p60_attendee WHERE practice_id=? AND participant_id=?",
                (practice_id,person),
            ).fetchone()
            if not attendee or attendee[1]!=1:
                raise Denied("no_attending_participant")
            oldpay=db.execute(
                "SELECT completed,version FROM p60_payment WHERE practice_id=? AND participant_id=?",
                (practice_id,person),
            ).fetchone()
            expected=oldpay[1] if oldpay else 0
            if type(payload.get("expectedVersion")) is not int or payload["expectedVersion"]!=expected:
                raise Denied("payment_version_conflict")
            completed=payload.get("completed")
            if type(completed) is not bool:
                raise Denied("payment_state_invalid")
            delta=(int(completed)-(oldpay[0] if oldpay else 0))*fee(attendee[0],hours)
            ledger["income"]+=delta
            ledger["version"]+=1
            related=(practice_id,person,completed,expected+1)
        elif operation in ("adjustment.set","expense.set"):
            practice_id=payload.get("practiceId")
            _,hours,ledger=practice_access(db,practice_id,today,candidate)
            if type(payload.get("expectedVersion")) is not int or payload["expectedVersion"]!=ledger["version"]:
                raise Denied("ledger_version_conflict")
            amount=money_int(payload.get("value"),signed=operation=="adjustment.set")
            if operation=="adjustment.set":
                ledger["income"]=collected_income(db,practice_id,hours)+amount
                related=(practice_id,amount)
            else:
                ledger["expense"]=amount
            ledger["version"]+=1
        else:
            action=payload.get("action")
            row_id=payload.get("rowId")
            if action not in ("add","edit","delete"):
                raise Denied("ledger_action_unsupported_here")
            if action=="add":
                kind=payload.get("kind")
                if kind not in ("reimbursement","other") or not isinstance(row_id,str) or not re.fullmatch(
                    ("R-" if kind=="reimbursement" else "O-")+r"[A-Za-z0-9_-]{8,100}",row_id):
                    raise Denied("ledger_new_id_kind_invalid")
                if row_id in candidate:
                    raise Denied("ledger_row_already_exists")
                date=payload.get("date")
                _checked_date(date)
                if date>today:
                    raise Denied("ledger_future_date")
                if kind=="reimbursement":
                    if any(x["status"]=="confirmed" and x["kind"]!="opening" and x["day"]>date
                           for x in original.values()):
                        raise Denied("backdated_reimbursement_after_confirmed")
                    amount=money_int(payload.get("amount"))
                    if not amount or not payload.get("item") or not payload.get("payee"):
                        raise Denied("reimbursement_fields_required")
                    income,expense=0,amount
                else:
                    income,expense=money_int(payload.get("income")),money_int(payload.get("expense"))
                    if not income and not expense or not payload.get("label"):
                        raise Denied("other_fields_required")
                candidate[row_id]={
                    "row_id":row_id,"day":date,"kind":kind,"income":income,
                    "expense":expense,"balance":0,"status":"open","version":1,"confirmed_by":None,
                }
            else:
                row=candidate.get(row_id)
                if not row or row["kind"] in ("opening","practice"):
                    raise Denied("ledger_row_not_editable")
                if row["status"]=="confirmed":
                    raise Denied("ledger_confirmed_immutable")
                if type(payload.get("expectedVersion")) is not int or payload["expectedVersion"]!=row["version"]:
                    raise Denied("ledger_version_conflict")
                if action=="delete":
                    del candidate[row_id]
                else:
                    date=payload.get("date")
                    _checked_date(date)
                    if date>today:
                        raise Denied("ledger_future_date")
                    row["day"]=date
                    if row["kind"]=="reimbursement":
                        amount=money_int(payload.get("amount"))
                        if amount<=0 or not payload.get("item") or not payload.get("payee"):
                            raise Denied("reimbursement_fields_required")
                        row["income"],row["expense"]=0,amount
                    else:
                        income,expense=money_int(payload.get("income")),money_int(payload.get("expense"))
                        if not income and not expense or not payload.get("label"):
                            raise Denied("other_fields_required")
                        row["income"],row["expense"]=income,expense
                    row["version"]+=1
        recomputed=recompute_and_protect(candidate,original)
        # Apply all writes in one SQLite transaction, no Sheets/Drive writes.
        before_ids=set(original)
        after_ids=set(candidate)
        for row_id in before_ids-after_ids:
            db.execute("DELETE FROM p59_ledger WHERE row_id=?",(row_id,))
        for row in recomputed:
            vals=(row["day"],row["kind"],row["income"],row["expense"],row["balance"],
                  row["status"],row["version"],row["confirmed_by"],row["row_id"])
            if row["row_id"] in before_ids:
                db.execute("""UPDATE p59_ledger SET day=?,kind=?,income=?,expense=?,
                              balance=?,status=?,version=?,confirmed_by=? WHERE row_id=?""",vals)
            else:
                db.execute("""INSERT INTO p59_ledger
                              (day,kind,income,expense,balance,status,version,confirmed_by,row_id)
                              VALUES(?,?,?,?,?,?,?,?,?)""",vals)
        if operation=="payment.set":
            db.execute("""INSERT INTO p60_payment VALUES(?,?,?,?)
                    ON CONFLICT(practice_id,participant_id) DO UPDATE
                    SET completed=excluded.completed,version=excluded.version""",
                    (related[0],related[1],int(related[2]),related[3]))
        elif operation=="adjustment.set":
            db.execute("""INSERT INTO p60_adjustment VALUES(?,?)
                         ON CONFLICT(practice_id) DO UPDATE SET
                         adjustment=excluded.adjustment""",related)
        # A second scan validates collection/adjustment parity and all balances
        # after applying the candidate, while the write lock is still held.
        actual=_fresh_valid_state(db)
        if {(x["row_id"],x["balance"],x["version"]) for x in recomputed} != {
                (x["row_id"],x["balance"],x["version"]) for x in actual.values()}:
            raise Denied("persisted_finance_state_mismatch")
        result={"operation":operation,"target":target,"actor":actor,
                "row_count":len(actual),"replayed":False}
        db.execute("INSERT INTO p58_operation_audit VALUES(?,?,?,?,?)",
                   (operation_id,actor,operation,target,"synthetic_write_only"))
        db.execute("INSERT INTO p60_money_receipt VALUES(?,?,?,?,?,?)",
                   (operation_id,actor,operation,target,fingerprint,
                    json.dumps(result,ensure_ascii=False,sort_keys=True)))
        db.execute("COMMIT")
        return result
    except BaseException:
        db.execute("ROLLBACK")
        raise
