"""Phase62 fictional single-file SQLite business metadata, NOT a deployed API.

Uses current Phase61 authority tables already loaded in a disposable test file.
Prepared receipt metadata models ONLY a fictitious server-side storage adapter.
Actual file writes/ACLs, real OIDC/LINE, migration, Cloudflare and GAS are absent.
"""
import datetime
import hashlib
import json
import re
import sqlite3

TODAY = "2026-02-01"  # deterministic synthetic clock, NOT a real business date
MIN_REIMBURSEMENT = 1
MIME_MAGIC = {"application/pdf": ("PDF", (".pdf",)),
              "image/png": ("PNG", (".png",)),
              "image/jpeg": ("JPEG", (".jpg", ".jpeg")),
              "image/webp": ("WEBP", (".webp",))}


class Denied(Exception):
    pass


def insist(ok, text):
    if not ok:
        raise Denied(text)


def payload_digest(payload):
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False,
                     separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def current_duty_authorized(db, actor, session_hash, cookie_hash):
    row = db.execute("""SELECT m.is_admin FROM members m
       JOIN p51_authority_fence f ON f.member_id=m.member_id
       JOIN p51_bff_session s ON s.member_id=m.member_id
       WHERE m.member_id=? AND m.active=1
        AND f.status='active' AND f.p61_revocation_source='none'
        AND s.session_hash=? AND s.cookie_hash=?
        AND s.owner_scope_hmac=f.owner_scope_hmac
        AND s.authority_revision=f.revision AND s.revoked_at IS NULL
        AND s.expires_at>?
        AND s.browser_hash=? AND s.csrf_hash=?""",
        (actor, session_hash, cookie_hash, 1000, "8"*64, "9"*64)).fetchone()
    insist(row is not None, "stale or unverified synthetic session")
    if row[0] == 1:
        return
    duty = db.execute("""SELECT 1 FROM team_memberships tm
       JOIN duty_teams t ON t.team_id=tm.team_id
       WHERE tm.member_id=? AND tm.active=1 AND t.active=1""",
       (actor,)).fetchone()
    insist(duty is not None, "duty or admin required")


def iso_date(raw, future=True):
    insist(isinstance(raw, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}",raw),
           "invalid ISO practice date")
    try:
        result = datetime.date.fromisoformat(raw)
    except ValueError as exc:
        raise Denied("invalid date") from exc
    insist(raw >= TODAY if future else raw <= TODAY,
           "date outside allowed fictional window")
    return result.isoformat()


def time_hhmm(raw):
    insist(isinstance(raw,str) and re.fullmatch(r"(?:[01]?\d|2[0-3]):[0-5]\d",raw),
           "invalid time")
    parts = raw.split(":")
    return f"{int(parts[0]):02d}:{parts[1]}"


def schedule_values(payload):
    date = iso_date(payload.get("date"))
    place = payload.get("place")
    remark = payload.get("remark","")
    hours = payload.get("hours")
    insist(isinstance(place,str) and 1<=len(place)<=100, "place")
    insist(isinstance(remark,str) and len(remark)<=200, "remark")
    insist(type(hours) is int and hours in (2,3,4), "fee hours 2/3/4")
    start = time_hhmm(payload.get("startTime"))
    end = time_hhmm(payload.get("endTime"))
    insist(start < end, "end must be after start")
    return date,place,start,end,hours,remark


def version_matches(found, expected):
    insist(type(expected) is int and found == expected, "expectedVersion CAS")


def ledger_rows(db):
    return db.execute("""SELECT row_id,kind,ledger_date,income_yen,expense_yen,
      balance_yen,status,version FROM p62_ledger
      ORDER BY ledger_date,
       CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1
       WHEN 'reimbursement' THEN 2 ELSE 3 END, row_id""").fetchall()


def recalc(db, old_rows):
    baseline = {r[0]:r for r in old_rows}
    ordered = ledger_rows(db)
    insist(len(ordered)<=5000, "ledger size limit")
    opening = [r for r in ordered if r[1]=="opening"]
    insist(len(opening)==1, "one opening row required")
    balance = None
    found_opening = False
    for row in ordered:
        row_id,kind,date,inc,exp,old_balance,status,version = row
        if kind=="opening":
            insist(not found_opening and balance is None, "opening chronology")
            balance=old_balance
            found_opening=True
            continue
        insist(found_opening, "no initial opening")
        balance+=inc-exp
        insist(-9007199254740991<=balance<=9007199254740991,
               "safe integer yen")
        before = baseline.get(row_id)
        if before and before[6]=="confirmed":
            insist(balance==before[5], "confirmed historical balance protected")
        if old_balance!=balance:
            # Brand-new rows don't version-bump merely because balance was computed.
            delta = 1 if before is not None else 0
            db.execute("""UPDATE p62_ledger SET balance_yen=?,version=version+?
               WHERE row_id=?""",(balance,delta,row_id))


def do_mutation(db,actor,auth,operation,payload,op_id):
    insist(isinstance(op_id,str) and len(op_id)>10, "operation id")
    insist(operation in ("schedule.change","ledger.change","receipt.upload"),
           "unsupported operation")
    insist(isinstance(payload,dict),"payload")
    target = payload.get("practiceId") if operation=="schedule.change" else payload.get("rowId")
    insist(isinstance(target,str) and target, "target id")
    fingerprint = payload_digest(payload)
    db.execute("BEGIN IMMEDIATE")
    try:
        current_duty_authorized(db,actor,auth[0],auth[1])
        old_audit = db.execute("""SELECT actor_member_id,operation,target_id,payload_sha256,
          result_json FROM p62_operation_audit WHERE operation_id=?""",
          (op_id,)).fetchone()
        if old_audit:
            insist(tuple(old_audit[:4])==(actor,operation,target,fingerprint),
                   "operation id replay mismatch")
            result = json.loads(old_audit[4])
            db.execute("COMMIT")
            return {"reconciled_read_only":True, **result}
        original=ledger_rows(db)
        if operation=="schedule.change":
            result=schedule_mutation(db,payload)
            recalc(db,original)
        elif operation=="ledger.change":
            result=ledger_metadata_add(db,payload)
            recalc(db,original)
        else:
            result=receipt_metadata_attach(db,payload,op_id)
        db.execute("""INSERT INTO p62_operation_audit
          (operation_id,actor_member_id,operation,target_id,payload_sha256,result_json,created_at)
          VALUES(?,?,?,?,?,?,?)""",
          (op_id,actor,operation,target,fingerprint,
           json.dumps(result,ensure_ascii=False,sort_keys=True),1000))
        db.execute("COMMIT")
        return result
    except Exception:
        db.execute("ROLLBACK")
        raise


def schedule_mutation(db,payload):
    action=payload.get("action")
    id=payload.get("practiceId")
    insist(isinstance(id,str) and re.fullmatch(r"PR-[A-Za-z0-9_-]{8,96}",id),
           "new app practice id")
    if action=="add":
        date,place,start,end,hours,remark=schedule_values(payload)
        db.execute("""INSERT INTO p62_practice
          (practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version)
          VALUES(?,?,?,?,?,?,0,?,1)""",(id,date,place,start,end,hours,remark))
        return {"action":"add","practiceId":id,"version":1,"enabled":False}
    row=db.execute("""SELECT practice_date,place,enabled,version FROM p62_practice
      WHERE practice_id=?""",(id,)).fetchone()
    insist(row is not None,"missing practice")
    date,place,enabled,version=row
    version_matches(version,payload.get("expectedVersion"))
    insist(action in ("edit","confirm"), "delete requires full archive/rollback design")
    insist(not enabled,"published practice immutable")
    if action=="edit":
        insist(not db.execute("""SELECT 1 FROM p62_ledger WHERE practice_id=?""",
               (id,)).fetchone(), "practice has linked business data")
        data=schedule_values(payload)
        db.execute("""UPDATE p62_practice SET practice_date=?,place=?,start_time=?,
          end_time=?,hours=?,remark=?,version=version+1 WHERE practice_id=?""",
          (*data,id))
        return {"action":"edit","practiceId":id,"version":version+1}
    # A published future date immediately creates one matching zero-money ledger.
    # If another finalized row lies later, inserting this row is forbidden.
    later=db.execute("""SELECT 1 FROM p62_ledger WHERE kind<>'opening'
      AND status='confirmed' AND ledger_date>?""",(date,)).fetchone()
    insist(later is None,"later confirmed ledger would be disturbed")
    matching=db.execute("""SELECT row_id,kind,ledger_date,practice_id,label FROM p62_ledger
      WHERE row_id=? OR practice_id=?""",("P-"+id,id)).fetchall()
    insist(len(matching)<=1,"duplicate linked practice ledger")
    created=False
    if matching:
        x=matching[0]
        insist(x==("P-"+id,"practice",date,id,place),"linked ledger mismatch")
    else:
        db.execute("""INSERT INTO p62_ledger
          (row_id,kind,ledger_date,practice_id,label,income_yen,expense_yen,
           balance_yen,status,version)
           VALUES(?,'practice',?,?,?,0,0,0,'open',1)""",("P-"+id,date,id,place))
        created=True
    db.execute("UPDATE p62_practice SET enabled=1,version=version+1 WHERE practice_id=?",
               (id,))
    return {"action":"confirm","practiceId":id,"version":version+1,
            "ledgerCreated":created,"enabled":True}


def ledger_metadata_add(db,payload):
    insist(payload.get("action")=="add","Phase62 financial edit/deletion out of scope")
    kind=payload.get("kind")
    row_id=payload.get("rowId")
    insist(kind in ("reimbursement","other"),"unsupported finance kind")
    insist(isinstance(row_id,str) and
           re.fullmatch(r"([RO]-)[A-Za-z0-9_-]{8,100}",row_id) and
           row_id.startswith("R-" if kind=="reimbursement" else "O-"),
           "invalid finance id")
    date=iso_date(payload.get("date"),future=False)
    if kind=="reimbursement":
        item=payload.get("item")
        payee=payload.get("payee")
        amount=payload.get("amount")
        insist(isinstance(item,str) and item.strip() and
               isinstance(payee,str) and payee.strip() and
               type(amount) is int and amount>=MIN_REIMBURSEMENT,
               "item/payee/positive reimbursement required")
        label=f"立替精算：{item}（{payee}）"
        inc,expense=0,amount
    else:
        item,payee="",""
        label=payload.get("label")
        inc,expense=payload.get("income"),payload.get("expense")
        insist(isinstance(label,str) and label.strip() and
               type(inc) is int and inc>=0 and
               type(expense) is int and expense>=0 and (inc or expense),
               "other item and money required")
    # GAS explicitly forbids backdated reimbursement beyond later finalized
    # rows; recalc independently also rejects changed confirmed balances.
    if kind=="reimbursement":
        later=db.execute("""SELECT 1 FROM p62_ledger
          WHERE kind<>'opening' AND status='confirmed' AND ledger_date>?""",
          (date,)).fetchone()
        insist(later is None,"backdated reimbursement before later confirmed")
    db.execute("""INSERT INTO p62_ledger(row_id,kind,ledger_date,practice_id,label,
       income_yen,expense_yen,balance_yen,status,version,item,payee)
       VALUES(?,?,?,NULL,?,?,?,0,'open',1,?,?)""",
       (row_id,kind,date,label,inc,expense,item,payee))
    return {"rowId":row_id,"kind":kind,"version":1,
            "label":label,"receiptAttached":False}


def receipt_metadata_attach(db,payload,op_id):
    id=payload.get("rowId")
    expected=payload.get("expectedVersion")
    ref=payload.get("preparedReceiptRef")
    insist(isinstance(ref,str) and ref,"prepared receipt required")
    row=db.execute("""SELECT kind,status,version,receipt_ref FROM p62_ledger
      WHERE row_id=?""",(id,)).fetchone()
    insist(row is not None,"unknown ledger row")
    kind,status,version,old_ref=row
    insist(kind in ("practice","reimbursement"),"unsupported receipt kind")
    insist(status=="open","confirmed ledger cannot change receipt")
    version_matches(version,expected)
    proof=db.execute("""SELECT ledger_row_id,file_name,mime_type,byte_count,magic_kind,state
       FROM p62_fake_prepared_receipt WHERE receipt_ref=?""",(ref,)).fetchone()
    insist(proof is not None and proof[0]==id and proof[5]=="prepared",
           "server prepared receipt mismatched or consumed")
    ledger_row_id,name,mime,size,magic,state=proof
    expected_magic=MIME_MAGIC.get(mime)
    insist(expected_magic is not None and magic==expected_magic[0] and
           name.lower().endswith(expected_magic[1]) and len(name)<=90 and
           5<=size<=1500000, "receipt format/size/name validation")
    db.execute("UPDATE p62_ledger SET receipt_ref=?,version=version+1 WHERE row_id=?",
               (ref,id))
    db.execute("UPDATE p62_fake_prepared_receipt SET state='attached' WHERE receipt_ref=?",
               (ref,))
    if old_ref:
        db.execute("""INSERT INTO p62_retained_receipt_history
           (ledger_row_id,old_receipt_ref,new_receipt_ref,operation_id)
           VALUES(?,?,?,?)""",(id,old_ref,ref,op_id))
    return {"rowId":id,"version":version+1,"receiptAttached":True,
            "replaced":bool(old_ref)}
