#!/usr/bin/env python3
"""Phase91: fictional new-app schedule publish + ledger in one SQLite :memory: transaction.

This is NOT deployed. No original Sheets copying, live D1 binding, Worker
scheduler, LINE connection or production write. SYN IDs/dates only.
"""
from __future__ import annotations

import calendar
import json
import sqlite3
from datetime import date
from pathlib import Path

SCHEMA = Path(__file__).resolve().parents[1] / "migrations/0002_business_skeleton.sql"
KIND_RANK={"opening":0,"practice":1,"reimbursement":2,"other":3}
MAX_SAFE=2**53-1


class FictionalSchedule:
    def __init__(self):
        self.db=sqlite3.connect(":memory:",isolation_level=None)
        if any(row[2] for row in self.db.execute("PRAGMA database_list")):
            raise ValueError("MEMORY_ONLY")
        self.db.execute("PRAGMA foreign_keys=ON")
        self.db.executescript(SCHEMA.read_text(encoding="utf8"))
        # Intentionally a user-supplied, fictional new-app opening record,
        # never inferred from the old Sheets balance or historic source date.
        self.db.execute(
            "INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,"
            "balance_yen,kind,status,version) VALUES"
            "('SYN-OPENING','2026-01-01','SYN-OPENING',0,0,1000,'opening','confirmed',1)"
        )

    @staticmethod
    def _day(text):
        if not isinstance(text,str):
            raise ValueError("BUSINESS_DAY")
        try:
            out=date.fromisoformat(text)
        except ValueError as exc:
            raise ValueError("BUSINESS_DAY") from exc
        if out.isoformat()!=text:
            raise ValueError("BUSINESS_DAY")
        return out

    @classmethod
    def cutoff(cls,today_iso):
        now=cls._day(today_iso)
        year,month=now.year,now.month+(1 if now.day>=25 else 0)
        if month==13:
            month=1;year+=1
        return date(year,month,calendar.monthrange(year,month)[1])

    def register(self,pid,day,*,place="SYN-体育館"):
        if not isinstance(pid,str) or not pid.startswith("SYN-") or not place.startswith("SYN-"):
            raise ValueError("FICTIONAL_INPUT_ONLY")
        self._day(day)
        if self.db.execute("SELECT 1 FROM practices WHERE practice_date=? LIMIT 1",(day,)).fetchone():
            raise ValueError("DUPLICATE_PRACTICE_DATE")
        self.db.execute(
            "INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,"
            "hours,enabled,remark,version) VALUES(?,?,?,?,?,3,0,'',1)",
            (pid,day,place,"18:00","21:00"),
        )

    def ledger_rows(self):
        return self.db.execute(
            "SELECT row_id,ledger_date,income_yen,expense_yen,balance_yen,"
            "kind,status,version,practice_id FROM ledger_rows ORDER BY row_id"
        ).fetchall()

    def snapshot(self):
        return {
            "practices":self.db.execute(
                "SELECT practice_id,practice_date,enabled,version FROM practices ORDER BY practice_id"
            ).fetchall(),
            "ledger":self.db.execute("SELECT * FROM ledger_rows ORDER BY row_id").fetchall(),
            "audit":self.db.execute("SELECT * FROM operation_audit ORDER BY operation_id").fetchall(),
        }

    def publish(self,pid,today_iso,*,mode="auto",role="system",
                operation_id=None,expected_version=1,fault=None):
        today=self._day(today_iso)
        if not isinstance(pid,str) or not pid.startswith("SYN-"):
            raise ValueError("FICTIONAL_PRACTICE_ONLY")
        if mode not in ("auto","manual") or (
            mode=="auto" and role!="system"
        ) or (mode=="manual" and role!="admin"):
            return {"ok":False,"code":"FORBIDDEN"}
        if fault not in (None,"after_ledger","after_balance","after_enabled","after_audit"):
            raise ValueError("FICTIONAL_FAULT_ONLY")
        actor="SYN-SCHEDULER" if mode=="auto" else "SYN-ADMIN"
        operation="schedule.auto_open" if mode=="auto" else "schedule.confirm"
        opid=operation_id or ("SYN-P91-AUTO-"+pid if mode=="auto" else "SYN-P91-MANUAL-"+pid)
        if not isinstance(opid,str) or not opid.startswith("SYN-"):
            raise ValueError("FICTIONAL_OPERATION_ONLY")
        if not isinstance(expected_version,int) or isinstance(expected_version,bool) or expected_version<0:
            raise ValueError("FICTIONAL_VERSION_ONLY")
        db=self.db
        db.execute("BEGIN IMMEDIATE")
        try:
            prior=db.execute("SELECT operation,actor_member_id,target_id,result_json"
                             " FROM operation_audit WHERE operation_id=?",(opid,)).fetchone()
            if prior:
                if tuple(prior[:3])!=(operation,actor,pid):
                    db.execute("ROLLBACK")
                    return {"ok":False,"code":"OP_ID_REUSE"}
                response=json.loads(prior[3])
                db.execute("COMMIT")
                return {"ok":True,"replayed":True,**response}
            current=db.execute("SELECT practice_date,enabled,version,place FROM practices"
                               " WHERE practice_id=?",(pid,)).fetchone()
            if current is None:
                db.execute("ROLLBACK")
                return {"ok":False,"code":"NOT_FOUND"}
            day=self._day(current[0])
            if current[1]==1:
                db.execute("COMMIT")
                return {"ok":True,"already_published":True}
            if current[2]!=expected_version:
                db.execute("ROLLBACK")
                return {"ok":False,"code":"VERSION_CONFLICT"}
            if day<today or (mode=="auto" and day>self.cutoff(today_iso)):
                db.execute("ROLLBACK")
                return {"ok":False,"code":"OUTSIDE_ACCEPTANCE_WINDOW"}
            if db.execute(
                "SELECT 1 FROM ledger_rows WHERE kind!='opening' AND"
                " status='confirmed' AND ledger_date>? LIMIT 1",(day.isoformat(),)
            ).fetchone():
                db.execute("ROLLBACK")
                return {"ok":False,"code":"LATER_CONFIRMED_LEDGER_LOCKED"}
            matches=db.execute(
                "SELECT row_id,kind,ledger_date,status,income_yen,expense_yen FROM ledger_rows"
                " WHERE practice_id=? OR row_id=?",
                (pid,"P-"+pid),
            ).fetchall()
            if len(matches)>1 or (matches and (
                matches[0][0]!="P-"+pid or matches[0][1]!="practice" or
                matches[0][2]!=day.isoformat() or matches[0][3]!="open" or
                matches[0][4]!=0 or matches[0][5]!=0
            )):
                db.execute("ROLLBACK")
                return {"ok":False,"code":"EXISTING_LEDGER_MISMATCH"}
            if not matches:
                db.execute(
                    "INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,expense_yen,"
                    "balance_yen,kind,practice_id,status,version,created_by_member_id)"
                    " VALUES(?,?,?,0,0,0,'practice',?,'open',1,?)",
                    ("P-"+pid,day.isoformat(),current[3],pid,actor),
                )
            if fault=="after_ledger":
                raise RuntimeError("SYN_FAULT")
            # No new practice publication can invalidate a confirmed balance;
            # exact existing GAS order: date -> kind rank -> row ID.
            all_rows=db.execute(
                "SELECT row_id,ledger_date,kind,income_yen,expense_yen,balance_yen,"
                "status,version FROM ledger_rows"
            ).fetchall()
            all_rows=sorted(all_rows,key=lambda row:
                            (row[1],KIND_RANK.get(row[2],5),row[0]))
            if sum(r[2]=="opening" for r in all_rows)!=1:
                raise RuntimeError("OPENING_INVARIANT")
            balance=None
            for row in all_rows:
                rid,_,kind,income,expense,original,status,version=row
                if any(type(x) is not int or abs(x)>MAX_SAFE for x in (income,expense,original)):
                    raise RuntimeError("MONEY_INVARIANT")
                if kind=="opening":
                    if balance is not None:
                        raise RuntimeError("OPENING_NOT_FIRST")
                    balance=original
                    continue
                if balance is None:
                    raise RuntimeError("NO_OPENING")
                balance+=income-expense
                if abs(balance)>MAX_SAFE:
                    raise RuntimeError("OVERFLOW")
                if status=="confirmed" and balance!=original:
                    raise RuntimeError("CONFIRMED_BALANCE_CHANGE")
                if balance!=original:
                    db.execute("UPDATE ledger_rows SET balance_yen=?,version=?"
                               " WHERE row_id=? AND version=?",
                               (balance,version+1,rid,version))
            if fault=="after_balance":
                raise RuntimeError("SYN_FAULT")
            updated=db.execute(
                "UPDATE practices SET enabled=1,version=version+1"
                " WHERE practice_id=? AND enabled=0 AND version=? RETURNING practice_id",
                (pid,expected_version),
            ).fetchall()
            if len(updated)!=1:
                raise RuntimeError("PRACTICE_CAS_LOST")
            if fault=="after_enabled":
                raise RuntimeError("SYN_FAULT")
            result={"practiceId":pid,"version":expected_version+1,
                    "ledgerCreated":not bool(matches),"published":True}
            db.execute(
                "INSERT INTO operation_audit(operation_id,operation,actor_member_id,"
                "timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)",
                (opid,operation,actor,today_iso+"T00:00:00+09:00",pid,json.dumps(result)),
            )
            if fault=="after_audit":
                raise RuntimeError("SYN_FAULT")
            db.execute("COMMIT")
            return {"ok":True,"replayed":False,**result}
        except (sqlite3.Error,RuntimeError):
            if db.in_transaction:
                db.execute("ROLLBACK")
            return {"ok":False,"code":"ATOMIC_ABORT"}

    def reconcile(self,today_iso):
        today=self._day(today_iso)
        deadline=self.cutoff(today_iso)
        rows=self.db.execute(
            "SELECT practice_id,version FROM practices WHERE enabled=0 AND"
            " practice_date>=? AND practice_date<=? ORDER BY practice_date,practice_id",
            (today.isoformat(),deadline.isoformat()),
        ).fetchall()
        return {pid:self.publish(pid,today_iso,mode="auto",role="system",
                    expected_version=version) for pid,version in rows}

    def line_dates(self,today_iso):
        self._day(today_iso)
        return self.db.execute(
            "SELECT practice_id,practice_date,place,enabled FROM practices"
            " WHERE practice_date>=? ORDER BY practice_date,start_time,practice_id",
            (today_iso,),
        ).fetchall()

    def business_dates(self,domain,today_iso):
        self._day(today_iso)
        if domain not in ("attendance","participants","visitor","finance","collection","cash","matches"):
            raise ValueError("DOMAIN_NOT_APPROVED")
        sql="SELECT practice_id,practice_date FROM practices WHERE enabled=1"
        args=()
        if domain in ("attendance","visitor"):
            sql+=" AND practice_date>=?"
            args=(today_iso,)
        return self.db.execute(sql+" ORDER BY practice_date,start_time,practice_id",args).fetchall()
