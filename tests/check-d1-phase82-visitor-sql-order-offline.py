#!/usr/bin/env python3
"""Phase82: SQLite in-memory only. No DB connection, migration or deployment."""
from pathlib import Path
import re
import sqlite3

ROOT=Path(__file__).resolve().parents[1]
SCHEMA=ROOT/"d1-staging/migrations/0002_business_skeleton.sql"
QUERIES=ROOT/"d1-staging/phase82/visitor-history-projection-SELECT-only.sql"

def queries():
    source=QUERIES.read_text()
    assert "NEVER EXECUTE ON REAL D1" in source
    marks=list(re.finditer(r"(?m)^-- @query ([a-z-]+)\s*$",source))
    assert len(marks)==4
    result={}
    for i,m in enumerate(marks):
        body=source[m.end():marks[i+1].start() if i+1<len(marks) else len(source)]
        query="\n".join(ln for ln in body.splitlines() if not ln.lstrip().startswith("--")).strip()
        assert query.startswith("SELECT ") and query.endswith(";")
        assert query.count(";")==1
        assert not re.search(r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|ATTACH|DETACH)\b",
                             query,re.IGNORECASE)
        result[m.group(1)]=query
    assert set(result)=={
        "visible-practice-candidates","own-visitor-requests",
        "orphan-visitor-references","conflicting-practice-date"}
    assert result["own-visitor-requests"].count("?")==1
    return result

def run():
    q=queries()
    c=sqlite3.connect(":memory:")
    c.row_factory=sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    c.executescript(SCHEMA.read_text())
    insert="INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version) VALUES(?,?,?,?,?,?,?,?,?)"
    fixtures=[
        ("SYN-Z","2026-11-23","架空会場Z","18:00","21:00",3,1,"",0),
        ("SYN-HIDDEN","2026-12-01","架空非公開","09:00","13:00",4,0,"",0),
        ("SYN-PAST","2026-11-20","架空会場","19:00","21:00",2,1,"",0),
        ("SYN-TODAY","2026-11-22","架空会場","09:00","13:00",4,1,"",1),
        ("SYN-A","2026-11-23","架空会場A","18:00","21:00",3,1,"",0),
    ]
    c.executemany(insert,fixtures)
    rows=lambda sql,*params:[dict(r) for r in c.execute(sql,params).fetchall()]
    ids=[r["practice_id"] for r in rows(q["visible-practice-candidates"])]
    assert ids==["SYN-PAST","SYN-TODAY","SYN-A","SYN-Z"]
    assert "SYN-HIDDEN" not in ids

    visitor_insert="""INSERT INTO visitor_requests(
        request_id,practice_id,participant_id,name,requested_by_member_id,
        status,version,requested_at_raw) VALUES(?,?,?,?,?,?,?,?)"""
    c.executemany(visitor_insert,[
        ("SYN-VR-Z","SYN-TODAY","SYN-PV-1","架空一","SYN-MEMBER","pending",0,"2026-11-21 12:00:00"),
        ("SYN-VR-A","SYN-Z","SYN-PV-2","架空二","SYN-MEMBER","approved",1,"2026-11-21 12:00:00"),
        ("SYN-VR-OTHER","SYN-A","SYN-PV-3","架空三","SYN-OTHER","pending",0,"2026-11-21 12:00:00"),
        ("SYN-VR-REMOVED","SYN-PAST","SYN-PV-4","架空四","SYN-MEMBER","withdrawn",1,"2026-11-20 12:00:00")
    ])
    found=rows(q["own-visitor-requests"],"SYN-MEMBER")
    assert [x["request_id"] for x in found]==["SYN-VR-Z","SYN-VR-A"]
    assert all(x["requested_by_member_id"]=="SYN-MEMBER" for x in found)
    assert rows(q["own-visitor-requests"],"SYN-NOT-MEMBER")==[]
    assert rows(q["orphan-visitor-references"])==[]

    # Existing candidate schema permits two practice IDs on the same date.
    assert rows(q["conflicting-practice-date"])==[
      {"practice_date":"2026-11-23","same_date_rows":2}]
    # The actual GAS schedule.add explicitly rejects same-date additions,
    # so this scenario is diagnostic only; do NOT change the current schema.
    assert c.execute("SELECT COUNT(*) FROM practices").fetchone()[0]==5

    # A referenced practice cannot be destroyed while request children
    # remain with FK enabled. Test only inside a disposable in-memory DB.
    c.execute("SAVEPOINT synthetic_delete")
    try:
        try:
            c.execute("DELETE FROM practices WHERE practice_id=?",("SYN-TODAY",))
        except sqlite3.IntegrityError:
            pass
        else:
            raise AssertionError("FK unexpectedly permitted deleting referenced practice")
    finally:
        c.execute("ROLLBACK TO synthetic_delete")
        c.execute("RELEASE synthetic_delete")
    assert c.execute("SELECT COUNT(*) FROM visitor_requests").fetchone()[0]==4

    # Unlike actual existing Sheet row order, SQL here supplies an explicit
    # deterministic ordering. The tested browser UI performs its own sort;
    # raw API ordering remains a separate unapproved contract decision.
    plan=c.execute("EXPLAIN QUERY PLAN "+q["visible-practice-candidates"]).fetchall()
    assert plan
    c.execute("PRAGMA query_only=ON")
    try:
        c.execute("DELETE FROM visitor_requests")
    except sqlite3.OperationalError:
        pass
    else:
        raise AssertionError("query_only guard not enforced")
    print("PHASE82_MEMORY_SQL_STABLE_CANDIDATE_ORDER_AND_OWNER_SCOPE_PASS")
    print("PHASE82_DUPLICATE_DATE_AND_FK_DELETE_HOLD_NO_SCHEMA_CHANGE_PASS")
    print("PHASE82_NO_RAW_ORDER_PARITY_CLAIM_OR_REAL_D1_CONNECT_PASS")
    c.close()

if __name__=="__main__":
    run()
