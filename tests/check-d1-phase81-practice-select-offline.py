#!/usr/bin/env python3
"""Phase81: candidate SQLite SELECTs vs observed GAS scope, OFFLINE ONLY."""
import pathlib
import re
import sqlite3

ROOT=pathlib.Path(__file__).resolve().parents[1]
SCHEMA=ROOT/"d1-staging/migrations/0002_business_skeleton.sql"
QUERIES=ROOT/"d1-staging/phase81/practice-read-contract-offline.sql"
GAS=ROOT/"gas-staging/コード.gs"
ROUTE_TEST=ROOT/"tests/check-d1-phase38-route-contract.cjs"

def load_queries():
    source=QUERIES.read_text()
    assert "NOT a D1 migration" in source
    assert "NO visitor.mine SELECT" in source
    pattern=r"(?m)^-- @query ([a-z.\-]+)\s*$"
    matches=list(re.finditer(pattern,source))
    assert len(matches)==5
    queries={}
    for index,m in enumerate(matches):
        name=m.group(1)
        body=source[m.end():matches[index+1].start() if index+1<len(matches) else len(source)]
        stripped="\n".join(s for s in body.splitlines() if not s.lstrip().startswith("--")).strip()
        assert stripped.count(";")==1 and stripped.endswith(";")
        assert re.match(r"^SELECT\s",stripped,re.I)
        assert not re.search(r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|REPLACE|ATTACH|DETACH|PRAGMA|CREATE)\b",
                             stripped,re.I)
        assert name not in queries
        queries[name]=stripped
    assert set(queries)=={
      "schedule.list","attendance.mine","visitor.practices",
      "participant.list","duplicate-date-risk"}
    assert "visitor.mine" not in queries
    for name in ("schedule.list","attendance.mine","visitor.practices"):
        assert queries[name].count("?")==1
    assert queries["participant.list"].count("?")==0
    return queries

def fixture_db():
    con=sqlite3.connect(":memory:")
    con.row_factory=sqlite3.Row
    con.executescript(SCHEMA.read_text())
    insert="""INSERT INTO practices(practice_id,practice_date,place,
                start_time,end_time,hours,enabled,remark,version)
                VALUES(?,?,?,?,?,?,?,?,?)"""
    values=[
        ("SYN-OLD", "2026-11-18","架空過去体育館","18:00","20:00",2,1,"",0),
        ("SYN-HIDDEN","2026-11-23","架空非公開","16:00","18:00",2,0,"",1),
        ("SYN-TODAY","2026-11-22","架空今日","09:00","13:00",4,1,"",2),
        ("SYN-FUTURE","2026-12-03","架空未来","19:00","22:00",3,1,"",3),
        ("SYN-HIDDEN-PAST","2026-10-09","架空非公開過去","18:00","20:00",2,0,"",1)
    ]
    con.executemany(insert,values)
    return con,insert

def rows(conn,sql,args=()):
    return [dict(row) for row in conn.execute(sql,args).fetchall()]

def assert_sql_parity():
    gas=GAS.read_text()
    # Boundaries are verified against the actual current GAS source rather
    # than assuming that old documentation is a new implementation.
    for token in [
        "function scheduleList_(ss,member,payload)",
        "function practices_(ss)",
        ".filter(function(p){return p.practiceId&&p.enabled;})",
        "function attendanceMine_(ss,member)",
        "function visitorAvailablePractices_(ss,member,payload)",
        "function visitorMine_(ss,member)",
        "function participantList_(ss,member,payload)",
        "function scheduleRows_(ss)",
    ]:
        assert token in gas, "GAS source changed: "+token
    assert ROUTE_TEST.exists()
    queries=load_queries()
    con,insert=fixture_db()
    try:
        catalog=con.execute("SELECT name FROM sqlite_master WHERE type='index' "
                            "AND name='ix_practices_date'").fetchone()
        assert catalog is not None, "the existing candidate index was not loaded"
        today="2026-11-22"
        scheduled=rows(con,queries["schedule.list"],(today,))
        assert [x["practice_id"] for x in scheduled]==[
            "SYN-TODAY","SYN-HIDDEN","SYN-FUTURE"]
        assert len(scheduled[0])==9
        assert scheduled[1]["enabled"]==0, "unpublished future date must remain visible"
        attend=rows(con,queries["attendance.mine"],(today,))
        visitor=rows(con,queries["visitor.practices"],(today,))
        assert attend==visitor
        assert [x["practice_id"] for x in attend]==["SYN-TODAY","SYN-FUTURE"]
        assert len(attend[0])==7
        participants=rows(con,queries["participant.list"])
        assert [x["practice_id"] for x in participants]==[
            "SYN-OLD","SYN-TODAY","SYN-FUTURE"]
        assert rows(con,queries["duplicate-date-risk"])==[]
        assert len(rows(con,queries["schedule.list"],("2027-01-01",)))==0
        assert "visit.mine" not in queries
        # The candidate schema does not have UNIQUE(practice_date); show the
        # diagnostic finds a conflict, do NOT silently add a new constraint.
        con.execute(insert,("SYN-SAME-DAY","2026-11-22","架空同日別枠",
                            "18:00","21:00",3,1,"",0))
        violations=rows(con,queries["duplicate-date-risk"])
        assert violations==[{"practice_date":"2026-11-22","same_date_rows":2}]
        # This is a SELECT-only inspection, not real D1 or a migration.
        con.execute("PRAGMA query_only=ON")
        try:
            con.execute("DELETE FROM practices")
        except sqlite3.OperationalError:
            pass
        else:
            raise AssertionError("query-only SQLite unexpectedly permitted deletion")
        assert con.execute("SELECT COUNT(*) FROM practices").fetchone()[0]==6
        # Planner observation is local SQLite only; never label it Cloudflare
        # performance or a guaranteed query-plan choice.
        plan=con.execute("EXPLAIN QUERY PLAN "+queries["schedule.list"],(today,)).fetchall()
        assert plan
    finally:
        con.close()
    print("PHASE81_SYNTHETIC_SQL_SCOPE_AND_GAS_SOURCE_CONTRACT_PASS")
    print("PHASE81_UNPUBLISHED_AND_PAST_DATE_VISIBILITY_PARITY_PASS")
    print("PHASE81_DUPLICATE_DATE_READONLY_DETECTION_NO_UNIQUE_MIGRATION_PASS")
    print("PHASE81_VISITOR_MINE_PHYSICAL_ORDER_UNPROVEN_NO_GO_PASS")
    print("PHASE81_NO_REAL_D1_GAS_WORKER_LINE_DRIVE_OR_PRODUCTION")

if __name__=="__main__":
    assert_sql_parity()
