#!/usr/bin/env python3
"""Phase84: READ ONLY schema inventory on sqlite3 :memory:, no real D1."""
from __future__ import annotations
import json
from pathlib import Path
import re
import sqlite3

ROOT=Path(__file__).resolve().parents[1]
SCHEMA=ROOT/"d1-staging/migrations/0002_business_skeleton.sql"
GAS=ROOT/"gas-staging/コード.gs"
DIRECT_EXPECTED={
 "attendances","ledger_rows","match_sessions","match_revision_chunks",
 "match_operation_audit","guest_links","cash_audits","visitor_requests"
}
HISTORICAL_WITHOUT_FK={
 "practice_delete_archive_chunks","participant_action_archive",
 "match_delete_archive_chunks","visitor_decision_archive"
}
LEGACY_SHEET_MAP={
 "出欠回答":"attendances",
 "集金記録":"payments",
 "現金確認記録":"cash_audits",
 "試合セッション":"match_sessions",
 "試合版管理":"match_revision_chunks",
 "試合操作履歴":"match_operation_audit",
 "閲覧リンク":"guest_links",
 "ビジター申請":"visitor_requests",
}
INVARIANTS={
 "members","duty_teams","team_memberships","registration_requests",
 "withdrawal_history"
}

def inspect():
    con=sqlite3.connect(":memory:")
    con.execute("PRAGMA foreign_keys=ON")
    con.executescript(SCHEMA.read_text())
    tables={row[0] for row in con.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
    )}
    assert len(tables)==20,(len(tables),sorted(tables))
    fks={}
    for name in sorted(tables):
        links=con.execute('PRAGMA foreign_key_list("'+name+'")').fetchall()
        fks[name]=[{"to_table":x[2],"from":x[3],"to":x[4],"group":x[0]}
                   for x in links]
    direct={name for name,links in fks.items()
            if any(x["to_table"]=="practices" for x in links)}
    assert direct==DIRECT_EXPECTED,(direct^DIRECT_EXPECTED)
    indirect={name for name,links in fks.items()
              if any(x["to_table"] in direct for x in links)}
    assert indirect=={"payments"},indirect
    for name in HISTORICAL_WITHOUT_FK:
        assert not fks[name],name
        assert "practice_id" in {row[1] for row in con.execute(
            'PRAGMA table_info("'+name+'")')},name
    for name in INVARIANTS:
        assert name in tables
    assert "operation_audit" in tables
    assert not fks["operation_audit"]
    cols={name:{row[1] for row in con.execute(
        'PRAGMA table_info("'+name+'")')} for name in tables}
    assert "target_id" in cols["operation_audit"]
    assert "receipt_file_id" in cols["ledger_rows"]
    assert "token_hash" in cols["guest_links"]
    assert "before_json" in cols["visitor_decision_archive"]
    assert "state_json_chunk" in cols["match_revision_chunks"]

    gas=GAS.read_text()
    match=re.search(r"var SCHEDULE_DELETE_TABS_=\[(.*?)\];",gas,re.S)
    assert match,"current GAS delete tabs not found"
    found=re.findall(r"\['([^']+)',\s*\d+,\s*\d+\]",match.group(1))
    assert len(found)==8 and set(found)==set(LEGACY_SHEET_MAP),found
    for fragment in (
        "function scheduleDeletePlan_(ss,existing)",
        "function scheduleArchivePrepare_(ss,member,operationId,existing,plan)",
        "function scheduleDeleteExecute_(ss,member,payload,existing)",
        "balanceRecalc_(retained,original);",
        "SpreadsheetApp.flush(); // ensure recovery archive is committed before deletion",
        "sheet_(ss,'練習日程').deleteRow(existing.rowNumber);",
        "if(affected.some(function(r){return r.status==='confirmed';}))",
    ):
        assert fragment in gas,fragment
    # The archive references are NOT live practice children; keeping
    # historical records is essential for withdrawals/audits/recovery.
    assert direct.isdisjoint(HISTORICAL_WITHOUT_FK)
    assert "withdrawal_history" not in direct|indirect
    assert "registration_requests" not in direct|indirect

    # Demonstrate FK path order with wholly fictional rows; don't delete
    # or update any real D1 rows. Only one practice is created here.
    con.execute("""INSERT INTO practices
        (practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version)
        VALUES('SYN-P84','2026-11-23','架空体育館','18:00','21:00',3,1,'',1)""")
    con.execute("""INSERT INTO attendances
        (practice_id,participant_id,display_name,category,attending)
        VALUES('SYN-P84','SYN-ATT','架空参加者','member',1)""")
    con.execute("""INSERT INTO payments
        (practice_id,participant_id,completed)
        VALUES('SYN-P84','SYN-ATT',0)""")
    con.commit()
    try:
        con.execute("DELETE FROM practices WHERE practice_id='SYN-P84'")
    except sqlite3.IntegrityError:
        con.rollback()
    else:
        raise AssertionError("unsafe parent deletion unexpectedly allowed")
    try:
        con.execute("""DELETE FROM attendances
                       WHERE practice_id='SYN-P84' AND participant_id='SYN-ATT'""")
    except sqlite3.IntegrityError:
        con.rollback()
    else:
        raise AssertionError("unsafe intermediate deletion unexpectedly allowed")
    assert con.execute("SELECT COUNT(*) FROM payments").fetchone()[0]==1
    assert con.execute("SELECT COUNT(*) FROM attendances").fetchone()[0]==1
    assert con.execute("SELECT COUNT(*) FROM practices").fetchone()[0]==1
    con.close()

    return {
      "schema_table_count":len(tables),
      "tables":sorted(tables),
      "direct_practice_fk_children":sorted(direct),
      "indirect_practice_fk_children":sorted(indirect),
      "historical_practice_id_no_fk":sorted(HISTORICAL_WITHOUT_FK),
      "gas_delete_sheet_to_d1_candidate":LEGACY_SHEET_MAP,
      "manual_non_fk_review":[
        "operation_audit.target_id (operation replay/evidence)",
        "practice_delete_archive_chunks.practice_id (prepared/completed preimage)",
        "participant_action_archive.practice_id (historical before_json)",
        "match_delete_archive_chunks.practice_id (historical snapshot)",
        "visitor_decision_archive.practice_id (historical before_json)",
        "ledger_rows.receipt_file_id (external Drive file reference)",
        "guest_links.token_hash (revocation and expired sharing)",
        "match_revision_chunks.state_json_chunk (chunk/hash preservation)",
        "registration_requests and withdrawal_history (member identity history)"
      ],
      "missing_live_coverage_phase83":sorted(
         (direct|indirect)-{"visitor_requests","ledger_rows"}
      ),
      "real_d1_go":False,
      "real_delete_go":False,
      "archive_recovery_go":False,
      "actual_member_or_pii_access":False
    }

if __name__=="__main__":
    report=inspect()
    assert report["schema_table_count"]==20
    assert len(report["direct_practice_fk_children"])==8
    assert len(report["indirect_practice_fk_children"])==1
    assert len(report["missing_live_coverage_phase83"])==7
    assert all(report[key] is False for key in (
        "real_d1_go","real_delete_go","archive_recovery_go",
        "actual_member_or_pii_access"))
    print(json.dumps(report,ensure_ascii=False,indent=2))
    print("PHASE84_20_TABLES_8_DIRECT_1_INDIRECT_FK_AND_7_UNCOVERED_CHILDREN_PASS")
    print("PHASE84_GAS_8_SHEET_DELETE_AND_HISTORICAL_NON_FK_INVENTORY_PASS")
    print("PHASE84_SQLITE_IN_MEMORY_UNSAFE_PARENT_AND_INTERMEDIATE_DELETE_REJECTED")
    print("PHASE84_NO_REAL_D1_GAS_DRIVE_LINE_LIFF_OR_PRODUCTION")
