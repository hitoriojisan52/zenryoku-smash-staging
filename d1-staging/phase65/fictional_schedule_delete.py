"""Phase65 synthetic D1-only schedule delete + immutable preimage archive.

Unlike the current GAS multi-Sheet partial-save recovery, the proposed *fake*
D1 transaction stores an archive, dependent rows and audit atomically.
Actual D1/Google Drive/LINE/GAS are untouched. No automatic restore/delete.
"""
import hashlib
import importlib.util
import json
import pathlib

ROOT=pathlib.Path(__file__).resolve().parents[2]
source=ROOT/"d1-staging/phase62/fictional_schedule_receipt.py"
spec=importlib.util.spec_from_file_location("phase65_source_p62",source)
p62=importlib.util.module_from_spec(spec);spec.loader.exec_module(p62)
FUTURE_SOURCE_NAMES=(
 "cash","match_session","match_revision","match_history","share_link",
 "visitor_request_shadow","receipt_history_shadow","attendance_shadow")

class Denied(Exception):
    pass
def require(cond,description):
    if not cond:
        raise Denied(description)
def json_obj(obj):
    return json.dumps(obj,ensure_ascii=False,sort_keys=True,separators=(",",":"))
def digest(s):
    return hashlib.sha256(s.encode("utf-8")).hexdigest()
def check_duty(db,actor,auth):
    try:
        p62.current_duty_authorized(db,actor,auth[0],auth[1])
    except Exception as ex:
        raise Denied("revoked duty/admin session") from ex
def archive_data(db,practice):
    row=db.execute("""SELECT practice_id,practice_date,place,start_time,end_time,
       hours,enabled,remark,version FROM p62_practice WHERE practice_id=?""",
       (practice,)).fetchone()
    require(row is not None,"schedule not found")
    ledgers=db.execute("""SELECT row_id,kind,ledger_date,practice_id,label,
      income_yen,expense_yen,balance_yen,status,version,item,payee,receipt_ref
      FROM p62_ledger WHERE practice_id=? OR row_id=? ORDER BY row_id""",
      (practice,"P-"+practice)).fetchall()
    people=db.execute("""SELECT * FROM p64_attendance WHERE practice_id=?
       ORDER BY participant_id""",(practice,)).fetchall()
    payments=db.execute("""SELECT * FROM p64_payment WHERE practice_id=?
       ORDER BY participant_id""",(practice,)).fetchall()
    visitor=db.execute("""SELECT * FROM p64_visitor WHERE practice_id=?
       ORDER BY request_id""",(practice,)).fetchall()
    match=db.execute("SELECT * FROM p64_match_lock WHERE practice_id=?",
                     (practice,)).fetchall()
    related=db.execute("""SELECT source_name,record_id,info FROM p65_related
       WHERE practice_id=? ORDER BY source_name,record_id""",(practice,)).fetchall()
    return {"practice":row,"ledger":ledgers,"attendance":people,
            "payment":payments,"visitor":visitor,"match":match,
            "related":related}
def validate_delete(db,practice,version):
    require(isinstance(practice,str) and isinstance(version,int) and
            not isinstance(version,bool),"invalid preview/delete input")
    snapshot=archive_data(db,practice)
    require(snapshot["practice"][-1]==version,"schedule version CAS stale")
    require(not db.execute("SELECT 1 FROM p65_schedule_archive WHERE practice_id=?",
                          (practice,)).fetchone(),"schedule already archived")
    ledgers=snapshot["ledger"]
    require(all(row[1]!="opening" and row[8]!="confirmed" for row in ledgers),
            "opening/confirmed financial record prevents schedule deletion")
    # Safeguard: a not-yet-modeled external receipt operation must never be
    # silently discarded by deleting its target's D1 row.
    # Phase66 (synthetic only): receipt pointers and historical references may
    # exist without a Phase63 intent row. Until Issue #341 is explicitly settled,
    # no linked Drive proof can be orphaned by a successful delete.
    require(not any(bool(row[12]) for row in ledgers),
            "linked receipt reference needs archive-policy approval")
    require(not db.execute("""SELECT 1 FROM p62_retained_receipt_history h
       JOIN p62_ledger l ON l.row_id=h.ledger_row_id
       WHERE l.practice_id=? OR l.row_id=?""",
       (practice,"P-"+practice)).fetchone(),
       "retained receipt history needs archive-policy approval")
    require(not db.execute("""SELECT 1 FROM p62_fake_prepared_receipt r
       JOIN p62_ledger l ON l.row_id=r.ledger_row_id
       WHERE l.practice_id=? OR l.row_id=?""",
       (practice,"P-"+practice)).fetchone(),
       "prepared receipt needs archive-policy approval")
    require(not any(kind=="receipt_history_shadow" for kind,_,_ in snapshot["related"]),
            "external receipt history needs archive-policy approval")
    require(not db.execute("""SELECT 1 FROM p63_receipt_intent i
       JOIN p62_ledger l ON l.row_id=i.ledger_row_id
       WHERE l.practice_id=? OR l.row_id=?""",(practice,"P-"+practice)).fetchone(),
       "pending or retained Drive proof needs separate file-reference review")
    lock=db.execute("""SELECT deletion_pending FROM p64_match_lock WHERE practice_id=?""",
                    (practice,)).fetchone()
    require(not lock or lock[0]==0,"match delete recovery pending")
    original=p62.ledger_rows(db)
    removed_ids={row[0] for row in ledgers}
    kept=[r for r in original if r[0] not in removed_ids]
    opening=[r for r in kept if r[1]=="opening"]
    require(len(opening)==1,"opening financial row required")
    balance=None
    for x in kept:
        row_id,kind,dt,inc,exp,old_balance,status,rev=x
        if kind=="opening":
            require(balance is None,"chronology unexpected opening")
            balance=old_balance
        else:
            require(balance is not None,"opening missing before rows")
            balance+=inc-exp
            if status=="confirmed":
                require(balance==old_balance,
                        "deletion would mutate later confirmed balance")
        require(-(2**53-1)<=balance<=2**53-1,"unsafe balance")
    # Archive includes source tabs affected, financial row and all stubbed
    # related child references. Externally stored file bytes are NEVER touched.
    counts={
      "練習日程":1,"全体収支管理表":len(ledgers),
      "出欠回答":len(snapshot["attendance"]),
      "集金記録":len(snapshot["payment"]),
      "ビジター申請":len(snapshot["visitor"]),
      "現金確認記録":0,"試合セッション":len(snapshot["match"]),
      "試合版管理":0,"試合操作履歴":0,"閲覧リンク":0}
    names={"cash":"現金確認記録","match_session":"試合セッション",
           "match_revision":"試合版管理","match_history":"試合操作履歴",
           "share_link":"閲覧リンク","visitor_request_shadow":"ビジター申請",
           "receipt_history_shadow":"領収書保全参照","attendance_shadow":"出欠回答"}
    for kind,ident,info in snapshot["related"]:
        counts[names[kind]]=counts.get(names[kind],0)+1
    return snapshot,counts

def preview(db,actor,auth,practice,version):
    check_duty(db,actor,auth)
    snapshot,counts=validate_delete(db,practice,version)
    return {"practiceId":practice,"version":version,"counts":counts,
            "canDelete":True,"read_only":True}

def execute(db,actor,auth,practice,version,op_id):
    require(isinstance(op_id,str) and len(op_id)>10,"operation ID")
    db.execute("BEGIN IMMEDIATE")
    try:
        check_duty(db,actor,auth)
        old=db.execute("""SELECT actor,operation,practice_id,expected_version,
             result_json FROM p65_operation_audit WHERE operation_id=?""",
             (op_id,)).fetchone()
        if old:
            require(tuple(old[:4])==(actor,"schedule.change/delete",practice,version),
                    "operation replay scope mismatch")
            db.execute("COMMIT")
            return {"reconciled_read_only":True,**json.loads(old[4])}
        snapshot,counts=validate_delete(db,practice,version)
        raw=json_obj(snapshot)
        require(len(raw)<=2000000,"snapshot too large for synthetic test")
        db.execute("""INSERT INTO p65_schedule_archive
          (practice_id,operation_id,actor,snapshot_json,snapshot_sha256,state)
          VALUES(?,?,?,?,?,'completed')""",
          (practice,op_id,actor,raw,digest(raw)))
        # All child+parent deletions and ledger recalc happen in one local D1
        # transaction; there is NO cross-system atomic Drive operation.
        db.execute("DELETE FROM p64_payment WHERE practice_id=?",(practice,))
        db.execute("DELETE FROM p64_attendance WHERE practice_id=?",(practice,))
        db.execute("DELETE FROM p64_visitor WHERE practice_id=?",(practice,))
        db.execute("DELETE FROM p64_match_lock WHERE practice_id=?",(practice,))
        db.execute("DELETE FROM p65_related WHERE practice_id=?",(practice,))
        db.execute("DELETE FROM p62_ledger WHERE practice_id=? OR row_id=?",
                   (practice,"P-"+practice))
        p62.recalc(db,[])  # independently validates remaining fake ledger totals
        db.execute("DELETE FROM p62_practice WHERE practice_id=?",(practice,))
        result={"action":"delete","practiceId":practice,"version":version+1,
                "archived":True,"removed":counts}
        db.execute("""INSERT INTO p65_operation_audit
         (operation_id,actor,operation,practice_id,expected_version,result_json)
         VALUES(? ,?,'schedule.change/delete',?,?,?)""",
         (op_id,actor,practice,version,json_obj(result)))
        db.execute("COMMIT")
        return result
    except Exception:
        db.execute("ROLLBACK")
        raise

def inspect_archive_read_only(db,actor,auth,practice):
    # Snapshot the current authenticated session, authority fence AND role before
    # returning even a compact count. Duty authority is NOT archive-read access.
    db.execute("BEGIN")
    try:
        check_duty(db,actor,auth)
        role=db.execute("""SELECT is_admin FROM members
            WHERE member_id=? AND active=1""",(actor,)).fetchone()
        require(role==(1,),"archive inspection requires current administrator")
        row=db.execute("""SELECT snapshot_json,snapshot_sha256 FROM p65_schedule_archive
          WHERE practice_id=?""",(practice,)).fetchone()
        require(row is not None and digest(row[0])==row[1],
                "immutable archive missing or corrupt")
        snap=json.loads(row[0])
        # No raw snapshot, member name, receipt reference, or Drive URL is exposed.
        result={"practiceId":practice,"hashVerified":True,
                "ledgerRows":len(snap["ledger"]),
                "attendanceRows":len(snap["attendance"])}
        db.execute("COMMIT")
        return result
    except Exception:
        db.execute("ROLLBACK")
        raise
