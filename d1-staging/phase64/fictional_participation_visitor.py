"""Phase64: synthetic attendance/visitor finance+match guards. NEVER deployed."""
import hashlib
import importlib.util
import json
import pathlib
import re

SYNTHETIC_TODAY="2026-02-01"
FAKE_FEE={"member":800,"student":400,"visitor":1000,"duty":400,"shuttle":400}
ROOT=pathlib.Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location("p64_p62",
 ROOT/"d1-staging/phase62/fictional_schedule_receipt.py")
p62=importlib.util.module_from_spec(spec);spec.loader.exec_module(p62)

class Denied(Exception):
    pass
def require(ok,message):
    if not ok:
        raise Denied(message)
def digest(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,ensure_ascii=False,
      separators=(",",":")).encode("utf-8")).hexdigest()
def valid_text(value,max_len,required=False):
    require(isinstance(value,str) and len(value)<=max_len and
      not any(ord(c)<32 for c in value) and
      (not required or bool(value.strip())), "unsafe text")
    return value.strip()
def session(db,actor,auth,admin=False):
    require(isinstance(auth,tuple) and len(auth)==2,"session token required")
    row=db.execute("""SELECT m.is_admin FROM members m
      JOIN p51_authority_fence f ON f.member_id=m.member_id
      JOIN p51_bff_session s ON s.member_id=m.member_id
      WHERE m.member_id=? AND m.active=1 AND f.status='active'
      AND f.p61_revocation_source='none' AND s.session_hash=?
      AND s.cookie_hash=? AND s.owner_scope_hmac=f.owner_scope_hmac
      AND s.authority_revision=f.revision
      AND s.browser_hash=? AND s.csrf_hash=?
      AND s.revoked_at IS NULL AND s.expires_at>1000""",
      (actor,auth[0],auth[1],"8"*64,"9"*64)).fetchone()
    require(row is not None and (not admin or row[0]==1),"session or role revoked")
def guard(db,practice,match=True):
    p=db.execute("""SELECT enabled,practice_date,hours FROM p62_practice
       WHERE practice_id=?""",(practice,)).fetchone()
    require(p and p[0]==1 and p[1]>=SYNTHETIC_TODAY,"unpublished or past practice")
    l=db.execute("""SELECT status,version,income_yen FROM p62_ledger
       WHERE row_id=? AND kind='practice'""",("P-"+practice,)).fetchone()
    require(l and l[0]=="open","confirmed/missing financial row")
    if match:
        lock=db.execute("""SELECT has_match,deletion_pending FROM p64_match_lock
          WHERE practice_id=?""",(practice,)).fetchone()
        require(not lock or not (lock[0] or lock[1]),"match or deletion recovery lock")
    return p,l
def archive_clear(db,person):
    row=db.execute("SELECT pending FROM p64_participant_archive_hold WHERE participant_id=?",
                   (person,)).fetchone()
    require(not row or row[0]==0,"unfinished participant recovery archive")
def fee(category,hours):
    require(category in FAKE_FEE and hours in (2,3,4),"unsupported fee")
    factor={2:6/8,3:7/8,4:1}[hours]
    return ((int(FAKE_FEE[category]*factor)+99)//100)*100
def revoke_payment_and_ledger(db,practice,person,category,hours,attending):
    paid=db.execute("SELECT paid FROM p64_payment WHERE practice_id=? AND participant_id=?",
                    (practice,person)).fetchone()
    if paid and paid[0] and not attending:
        old_person=db.execute("SELECT attending FROM p64_attendance WHERE practice_id=? AND participant_id=?",
             (practice,person)).fetchone()
        require(old_person and old_person[0]==1, "paid but previously absent is inconsistent")
        original=p62.ledger_rows(db)
        old=db.execute("""SELECT income_yen,status FROM p62_ledger
          WHERE row_id=?""",("P-"+practice,)).fetchone()
        require(old and old[1]=="open" and old[0]>=fee(category,hours),
                "invalid paid ledger state")
        db.execute("""UPDATE p62_ledger
          SET income_yen=income_yen-?,version=version+1
          WHERE row_id=? AND status='open'""",(fee(category,hours),"P-"+practice))
        p62.recalc(db,original)
    if paid and not attending:
        db.execute("DELETE FROM p64_payment WHERE practice_id=? AND participant_id=?",
                   (practice,person))
def apply(db,actor,operation,p):
    practice=p.get("practiceId")
    require(isinstance(practice,str) and practice,"practice required")
    if operation=="attendance.submit":
        require(set(p).issubset({"practiceId","attending","memo","expectedVersion"}),
                "client may not set participant ID, category, or name")
        pinfo,_=guard(db,practice)
        attending=p.get("attending")
        memo=valid_text(p.get("memo",""),200)
        require(type(attending) is bool,"attending bool required")
        person=actor
        archive_clear(db,person)
        old=db.execute("""SELECT version,category,attending FROM p64_attendance
          WHERE practice_id=? AND participant_id=?""",(practice,person)).fetchone()
        if old is None:
            require(p.get("expectedVersion") is None,"new attendance expectedVersion must be null")
            require(not db.execute("""SELECT 1 FROM p64_payment
               WHERE practice_id=? AND participant_id=?""",(practice,person)).fetchone(),
               "orphan collection record")
            name=db.execute("SELECT display_name FROM members WHERE member_id=?",
                            (actor,)).fetchone()[0]
            valid_text(name,60,True)
            db.execute("""INSERT INTO p64_attendance
             (practice_id,participant_id,category,name,attending,memo,registered_by,version)
             VALUES(?,?,'member',?,?,?,?,0)""",
             (practice,person,name,int(attending),memo,actor))
            return {"action":"create","participantId":person,"version":0}
        version,cat,was_attending=old
        require(cat=="member" and type(p.get("expectedVersion")) is int and
                p["expectedVersion"]==version,"attendance category or version stale")
        revoke_payment_and_ledger(db,practice,person,cat,pinfo[2],attending)
        db.execute("""UPDATE p64_attendance SET attending=?,memo=?,version=version+1
                     WHERE practice_id=? AND participant_id=? AND version=?""",
                   (int(attending),memo,practice,person,version))
        return {"action":"edit","participantId":person,"version":version+1}
    if operation=="visitor.request":
        require(set(p).issubset({"practiceId","requestId","participantId","name","nameKana","memo"}),
                "visitor request surplus fields")
        guard(db,practice,match=False) # Current GAS accepts PENDING after match; approval is locked.
        request=p.get("requestId");person=p.get("participantId")
        require(isinstance(request,str) and re.fullmatch(r"VR-[A-Za-z0-9_-]{8,96}",request) and
                isinstance(person,str) and re.fullmatch(r"PV-[A-Za-z0-9_-]{8,96}",person),
                "visitor stable IDs")
        name=valid_text(p.get("name"),60,True)
        kana=valid_text(p.get("nameKana",""),100)
        memo=valid_text(p.get("memo",""),200)
        require(not name.startswith(("=","+","@")) and
                not kana.startswith(("=","+","@")),"spreadsheet formula-like input")
        require(not db.execute("SELECT 1 FROM p64_attendance WHERE participant_id=?",
                               (person,)).fetchone(),"already registered visitor")
        db.execute("""INSERT INTO p64_visitor
          (request_id,practice_id,participant_id,sponsor_id,name,name_kana,memo,status,version)
          VALUES(?,?,?,?,?,?,?,'pending',0)""",
          (request,practice,person,actor,name,kana,memo))
        return {"requestId":request,"status":"pending","version":0}
    if operation in ("visitor.decide","visitor.modify"):
        request=p.get("requestId")
        row=db.execute("""SELECT practice_id,participant_id,sponsor_id,name,name_kana,
          memo,status,version FROM p64_visitor WHERE request_id=?""",(request,)).fetchone()
        require(row and row[0]==practice,"target request/practice mismatch")
        practice,person,sponsor,oldname,oldkana,oldmemo,status,version=row
        require(type(p.get("expectedVersion")) is int and p["expectedVersion"]==version,
                "stale visitor request")
        action=p.get("action")
        if operation=="visitor.decide":
            require(action in ("approve","reject"),"admin decision required")
            if action=="approve":
                require(status=="pending","cannot reapprove")
                guard(db,practice)
                archive_clear(db,person)
                require(not db.execute("SELECT 1 FROM p64_attendance WHERE participant_id=?",
                  (person,)).fetchone(),"visitor ID already in use")
                db.execute("""INSERT INTO p64_attendance
                 (practice_id,participant_id,category,name,name_kana,attending,memo,registered_by)
                 VALUES(?,?,'visitor',?,?,1,?,?)""",
                 (practice,person,oldname,oldkana,oldmemo,sponsor))
                newstatus="approved"
            else:
                require(status in ("pending","approved"),"rejected/withdrawn immutable")
                pinfo,_=guard(db,practice,match=(status=="approved"))
                if status=="approved":
                    attendance=db.execute("""SELECT category,attending FROM p64_attendance
                      WHERE practice_id=? AND participant_id=?""",(practice,person)).fetchone()
                    require(attendance and attendance[0]=="visitor", "visitor roster mismatch")
                    archive_clear(db,person)
                    revoke_payment_and_ledger(db,practice,person,"visitor",pinfo[2],False)
                    db.execute("DELETE FROM p64_attendance WHERE practice_id=? AND participant_id=?",
                               (practice,person))
                else:
                    require(not db.execute("SELECT 1 FROM p64_attendance WHERE participant_id=?",
                      (person,)).fetchone(),"pending but already has participant")
                newstatus="rejected"
            db.execute("UPDATE p64_visitor SET status=?,version=version+1 WHERE request_id=?",
                       (newstatus,request))
            return {"requestId":request,"status":newstatus,"version":version+1}
        require(sponsor==actor and action in ("edit","delete"),"only sponsor may modify")
        if action=="delete":
            require(status=="pending","only pending request may be withdrawn")
            guard(db,practice,match=False)
            require(not db.execute("SELECT 1 FROM p64_attendance WHERE participant_id=?",
                  (person,)).fetchone(),"pending has roster")
            db.execute("UPDATE p64_visitor SET status='withdrawn',version=version+1 WHERE request_id=?",
                       (request,))
            return {"requestId":request,"status":"withdrawn","version":version+1}
        require(status=="approved","only approved visitor may be edited")
        pinfo,_=guard(db,practice)
        archive_clear(db,person)
        attending=p.get("attending")
        require(type(attending) is bool and
                ("category" not in p or p["category"]=="visitor"),
                "visitor category and attendance protected")
        name=valid_text(p.get("name"),60,True)
        kana=valid_text(p.get("nameKana",""),100)
        memo=valid_text(p.get("memo",""),200)
        before=db.execute("""SELECT attending,registered_by,category,version FROM p64_attendance
          WHERE practice_id=? AND participant_id=?""",(practice,person)).fetchone()
        require(before and before[1]==actor and before[2]=="visitor",
                "approved request/roster sponsor mismatch")
        revoke_payment_and_ledger(db,practice,person,"visitor",pinfo[2],attending)
        db.execute("""UPDATE p64_attendance SET name=?,name_kana=?,memo=?,
          attending=?,version=version+1 WHERE practice_id=? AND participant_id=? AND version=?""",
          (name,kana,memo,int(attending),practice,person,before[3]))
        db.execute("""UPDATE p64_visitor SET name=?,name_kana=?,memo=?,version=version+1
          WHERE request_id=?""",(name,kana,memo,request))
        return {"requestId":request,"status":"approved","version":version+1}
    raise Denied("unsupported business operation")

def mutate(db,actor,auth,operation,payload,op_id):
    require(operation in ("attendance.submit","visitor.request","visitor.decide","visitor.modify"),
            "unsupported operation")
    require(isinstance(payload,dict) and isinstance(op_id,str) and len(op_id)>10,
            "operation envelope required")
    target=payload.get("requestId",payload.get("practiceId"))
    fp=digest(payload)
    db.execute("BEGIN IMMEDIATE")
    try:
        session(db,actor,auth,operation=="visitor.decide")
        prior=db.execute("""SELECT actor,operation,target,payload_sha256,result_json
          FROM p64_operation WHERE operation_id=?""",(op_id,)).fetchone()
        if prior:
            require(tuple(prior[:4])==(actor,operation,target,fp),"operation id reused")
            result=json.loads(prior[4])
            db.execute("COMMIT")
            return {"reconciled_read_only":True,**result}
        result=apply(db,actor,operation,payload)
        db.execute("""INSERT INTO p64_operation
          (operation_id,actor,operation,target,payload_sha256,result_json)
          VALUES(?,?,?,?,?,?)""",
          (op_id,actor,operation,target,fp,json.dumps(result,sort_keys=True)))
        db.execute("COMMIT")
        return result
    except Exception:
        db.execute("ROLLBACK")
        raise
