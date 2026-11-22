#!/usr/bin/env python3
"""Phase87 synthetic-only D1 candidate vs GAS preimage READ ONLY diagnostic.

No actual Sheets migration, no real D1, and NO deletion/restore API.
Only fully fictional SQLite :memory: connections and SYN- IDs are accepted.
No value from a source snapshot is emitted in the report.
"""
from __future__ import annotations

import sqlite3

# GAS SM.headers / MATCH_SHEETS order; candidate SQL storage order is checked
# by the test against the ACTUAL schema. The archive keeps cells+rowNumber.
# Never silently coerce Sheets native dates, booleans, or null to D1 values.
FIELDS = {
 "出欠回答": ("attendances", ("practice_id","participant_id","display_name",
     "name_kana","category","attending","remark","version","registered_by_member_id"), (1,), 0),
 "集金記録": ("payments", ("practice_id","participant_id","completed",
     "version","updated_by_member_id","updated_at_raw"), (1,), 0),
 "現金確認記録": ("cash_audits", ("practice_id","audit_date","counts_json",
     "cash_total_yen","book_balance_yen","difference_yen","version",
     "updated_by_member_id","updated_at_raw"), (1,), 0),
 "試合セッション": ("match_sessions", ("practice_id","active_revision_id",
     "session_version","settings_version","updated_at_raw"), (0,), 0),
 "試合版管理": ("match_revision_chunks", ("revision_id","practice_id","stage",
     "state_json_chunk","sha256","operation_id","created_at_raw",
     "chunk_index","chunk_total"), (0,7), 1),
 "試合操作履歴": ("match_operation_audit", ("operation_id","practice_id",
     "actor_member_id","action","session_version","created_at_raw","details"), (0,), 1),
 "閲覧リンク": ("guest_links", ("token_hash","practice_id","expires_at_raw",
     "revoked_at_raw","issued_by_member_id","created_at_raw"), (0,), 1),
 "ビジター申請": ("visitor_requests", ("request_id","practice_id","participant_id",
     "name","name_kana","memo","requested_by_member_id","status","version",
     "requested_at_raw","reviewed_at_raw","reviewed_by_member_id","last_operation_id"), (0,), 1),
}
LEDGER_FIELDS = (
 ("date","ledger_date"),("label","label"),("income","income_yen"),
 ("expense","expense_yen"),("balance","balance_yen"),
 ("confirmedBy","confirmed_by"),("rowId","row_id"),("kind","kind"),
 ("practiceId","practice_id"),("status","status"),("version","version"),
 ("adjustment","adjustment_yen"),("item","item"),("payee","payee"),
 ("receiptFileId","receipt_file_id"),("createdBy","created_by_member_id"),
)


def _guard(con, pid):
    if not isinstance(pid,str) or not pid.startswith("SYN-"):
        raise ValueError("FICTIONAL_PRACTICE_ONLY")
    if any(row[2] for row in con.execute("PRAGMA database_list")):
        raise ValueError("OFFLINE_MEMORY_ONLY")


def _id(cells, indexes):
    # Stable and *typed* identity: neither string-cast nor trimming is approved.
    return tuple(cells[i] for i in indexes)


def _snapshot_rows(snapshot, tab, pid, findings):
    _, columns, ids, practice_index = FIELDS[tab]
    targets=snapshot.get("targets")
    rows = targets.get(tab) if isinstance(targets,dict) else None
    if not isinstance(rows, list):
        findings.add("TARGET_ROWS_ABSENT:" + tab)
        return {}
    source = {}
    positions = set()
    for item in rows:
        if not isinstance(item, dict) or type(item.get("rowNumber")) is not int or item["rowNumber"] < 2:
            findings.add("SOURCE_ROW_COORDINATE_INVALID:" + tab)
            continue
        pos=item["rowNumber"]
        if pos in positions:
            findings.add("SOURCE_ROW_COORDINATE_DUPLICATE:" + tab)
        positions.add(pos)
        cells=item.get("cells")
        if not isinstance(cells,list) or len(cells)!=len(columns):
            findings.add("SOURCE_COLUMN_WIDTH_MISMATCH:" + tab)
            continue
        if cells[practice_index]!=pid:
            findings.add("SOURCE_WRONG_PRACTICE:" + tab)
        key=_id(cells,ids)
        if any(type(value) not in (str,int) or value=="" for value in key) or key in source:
            findings.add("SOURCE_IDENTITY_INVALID_OR_DUPLICATE:" + tab)
        else:
            source[key]=tuple(cells)
    return source


def examine(con: sqlite3.Connection, pid: str, source_snapshot: dict) -> dict:
    _guard(con,pid)
    if not isinstance(source_snapshot,dict):
        raise ValueError("FICTIONAL_SNAPSHOT_REQUIRED")
    before=con.total_changes
    findings=set()
    if source_snapshot.get("schema")!=1 or source_snapshot.get("practiceId")!=pid:
        findings.add("SOURCE_SCHEMA_OR_PRACTICE_MISMATCH")
    schedule=source_snapshot.get("schedule")
    if not isinstance(schedule,list) or len(schedule)!=9 or schedule[0]!=pid:
        findings.add("SCHEDULE_ORIGINAL_NINE_CELLS_MISSING")
    # Schedule archive itself has no physical rowNumber, unlike eight targets.
    findings.add("SCHEDULE_ROW_NUMBER_NOT_RECORDED")
    targets=source_snapshot.get("targets")
    if not isinstance(targets,dict) or set(targets)!=set(FIELDS):
        findings.add("GAS_EIGHT_TAB_COVERAGE_MISMATCH")
    counts={}
    for tab,(table,columns,indexes,_) in FIELDS.items():
        source=_snapshot_rows(source_snapshot,tab,pid,findings)
        # Identifiers from an internal hardcoded allowlist, not an input.
        sql='SELECT '+','.join('"'+c+'"' for c in columns)+' FROM "'+table+'" WHERE practice_id=?'
        rows=con.execute(sql,(pid,)).fetchall()
        counts[table]={"archived":len(source),"candidate":len(rows)}
        actual={}
        for values in rows:
            key=_id(values,indexes)
            if key in actual:
                findings.add("CANDIDATE_IDENTITY_DUPLICATE:"+table)
            else:
                actual[key]=tuple(values)
        if set(source)!=set(actual):
            findings.add("SOURCE_CANDIDATE_IDENTITY_MISMATCH:"+table)
        for k in source.keys()&actual.keys():
            if any(type(a) is not type(b) or a!=b for a,b in zip(source[k],actual[k])):
                findings.add("SOURCE_CANDIDATE_EXACT_CELLS_MISMATCH:"+table)
        if len(source)!=len(rows):
            findings.add("SOURCE_CANDIDATE_ROW_COUNT_MISMATCH:"+table)

    before_ledger=source_snapshot.get("ledgerBefore")
    removed=source_snapshot.get("ledgerRemoved")
    if not isinstance(before_ledger,list) or not isinstance(removed,list):
        findings.add("LEDGER_BEFORE_OR_REMOVED_MISSING")
        removed=[];before_ledger=[]
    originals={}
    for item in before_ledger:
        if not isinstance(item,dict) or not item.get("rowId") or item["rowId"] in originals:
            findings.add("LEDGER_BEFORE_MALFORMED_OR_DUPLICATE")
        else:
            originals[item["rowId"]]=item
    removed_keys=set()
    for row in removed:
        if not isinstance(row,dict) or not row.get("rowId"):
            findings.add("LEDGER_REMOVED_MALFORMED")
            continue
        key=row["rowId"]
        if key in removed_keys:
            findings.add("LEDGER_REMOVED_DUPLICATE")
        removed_keys.add(key)
        if originals.get(key)!=row:
            findings.add("LEDGER_REMOVED_NOT_IDENTICAL_TO_BEFORE")
        if row.get("practiceId")!=pid:
            findings.add("LEDGER_REMOVED_WRONG_PRACTICE")
        if row.get("status")=="confirmed" or row.get("kind")=="opening":
            findings.add("CONFIRMED_OR_OPENING_LEDGER_NO_GO")
    # There is no rowNumber in entries_ objects; do not invent physical order.
    findings.add("LEDGER_PHYSICAL_ROW_COORDINATES_NOT_PRESERVED")
    rows=con.execute('SELECT '+','.join('"'+c+'"' for _,c in LEDGER_FIELDS)
        +' FROM ledger_rows WHERE practice_id=?',(pid,)).fetchall()
    found={}
    for values in rows:
        k=values[6]
        if not k or k in found:
            findings.add("D1_LEDGER_IDENTITY_DUPLICATE")
        else:
            found[k]=values
    if set(found)!=removed_keys:
        findings.add("LEDGER_ROW_ID_SET_MISMATCH")
    for row in removed:
        if not isinstance(row,dict) or row.get("rowId") not in found:
            continue
        if any(k not in row or type(row[k]) is not type(v) or row[k]!=v for (k,_),v in zip(LEDGER_FIELDS,found[row["rowId"]])):
            findings.add("LEDGER_EXACT_FIELDS_MISMATCH")
    if any(x[9]=="confirmed" or x[7]=="opening" for x in rows):
        findings.add("CONFIRMED_OR_OPENING_LEDGER_NO_GO")
    if any(x[14] for x in rows):
        findings.add("DRIVE_RECEIPT_EXTERNAL_PRESERVATION_UNVERIFIED")

    guest=con.execute(
      "SELECT COUNT(*) FROM guest_links WHERE practice_id=? AND "
      "(revoked_at_raw IS NULL OR revoked_at_raw='')",(pid,)
    ).fetchone()[0]
    if guest:
        findings.add("GUEST_LINK_REVOCATION_INCOMPLETE")
    findings.add("GUEST_LINK_EXTERNAL_ACCESS_REVOCATION_UNVERIFIED")
    # Unchanged data is not an independently signed immutable archive, nor is
    # physical Sheets row order derivable from D1's logical primary keys.
    findings.update({
      "SOURCE_SHEETS_NATIVE_TYPE_AND_POSITION_PARITY_UNVERIFIED",
      "MATCH_UTF16_SHA_REAL_ORIGIN_UNVERIFIED",
      "NON_FK_AUDIT_WORM_PII_AUTH_UNVERIFIED",
      "REAL_D1_CAS_BACKUP_AND_RECOVERY_UNVERIFIED",
    })
    assert con.total_changes==before,"read-only inspector mutated database"
    return {
      "synthetic_only":True,"read_only":True,"real_go":False,"delete_go":False,
      "restore_go":False,"pii_access":False,"table_counts":counts,
      "findings":sorted(findings)
    }
