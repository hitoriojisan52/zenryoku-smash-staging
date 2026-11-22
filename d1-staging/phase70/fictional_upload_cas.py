"""Phase70 new-app-only synthetic receipt upload CAS and delete-race laboratory.

Two isolated SQLite DBs represent app D1 and fake external Drive; they are NOT
atomic together. This module never contacts real Drive, LINE, Cloudflare, GAS
or any user data. No old Sheets/Form source is read or migrated.
"""
import hashlib
import json
import re

import importlib.util
import pathlib

ROOT=pathlib.Path(__file__).resolve().parents[2]
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

p69=load("phase70_p69","d1-staging/phase69/fictional_stable_receipt_anchor.py")
p63=p69.p63
p65=p69.p65
require=p69.require
Denied=p69.Denied
json_obj=p69.json_obj
def sha(raw):
    return hashlib.sha256(raw).hexdigest()
def external_alias(op_id):
    return "FAKEFILE-"+sha(op_id.encode("utf-8"))[:32]
def transaction(db,fn):
    db.execute("BEGIN IMMEDIATE")
    try:
        out=fn()
        db.execute("COMMIT")
        return out
    except Exception:
        db.execute("ROLLBACK")
        raise
def session(db,actor,auth):
    p65.check_duty(db,actor,auth)

def payload_signature(row_id,version,name,mime,raw):
    data=[row_id,version,name,mime,sha(raw),len(raw),"phase70-new-app-only"]
    return sha(json.dumps(data,separators=(",",":"),ensure_ascii=False).encode("utf-8"))

def job(db,op_id):
    return db.execute("""SELECT anchor_row_id,actor,expected_ledger_version,
          payload_sha256,file_sha256,file_name,mime_type,byte_count,
          state,file_alias,revision FROM p70_upload WHERE op_id=?""",
          (op_id,)).fetchone()

def prepare(db,actor,auth,op_id,row_id,version,name,mime,raw):
    require(isinstance(op_id,str) and len(op_id)>10,"operation ID required")
    require(type(version) is int and version>=1,"expected ledger version required")
    try:
        safe=p63.accepted_file(name,mime,raw)
    except p63.Blocked as e:
        raise Denied("file type or content rejected") from e
    sig=payload_signature(row_id,version,safe,mime,raw)
    hashval=sha(raw)
    def run():
        session(db,actor,auth)
        prev=job(db,op_id)
        if prev:
            require(prev[:8]==(row_id,actor,version,sig,hashval,safe,mime,len(raw)),
                    "operation ID collision in identity/target/payload")
            return {"state":prev[8],"reconciled_read_only":True}
        require(not db.execute("""SELECT 1 FROM p65_operation_audit
                                   WHERE operation_id=?""",(op_id,)).fetchone(),
                "operation ID reused for schedule deletion")
        require(not db.execute("""SELECT 1 FROM p63_receipt_intent WHERE op_id=?""",
                               (op_id,)).fetchone(),"legacy operation ID collision")
        row=db.execute("""SELECT l.kind,l.status,l.version,l.practice_id
           FROM p62_ledger l JOIN p69_ledger_anchor a ON a.row_id=l.row_id
           WHERE l.row_id=? AND a.lifecycle='active' AND a.row_id=?""",
           (row_id,row_id)).fetchone()
        require(row and row[0] in ("practice","reimbursement") and
                row[1]=="open" and row[2]==version,
                "ledger status/version/anchor locked")
        require(row[3] is not None,"only practice-bound rows in Phase70 delete race")
        p69.legacy_fk_hold(db,row[3])
        require(not db.execute("""SELECT 1 FROM p70_upload
          WHERE anchor_row_id=? AND state IN ('pending','observed')""",
          (row_id,)).fetchone(),"other upload in progress")
        db.execute("""INSERT INTO p70_upload
          (op_id,anchor_row_id,actor,expected_ledger_version,
           payload_sha256,file_sha256,file_name,mime_type,byte_count,
           state,file_alias,revision)
          VALUES(?,?,?,?,?,?,?,?,?,'pending',NULL,1)""",
          (op_id,row_id,actor,version,sig,hashval,safe,mime,len(raw)))
        result={"state":"pending","external_upload_permitted":False}
        db.execute("""INSERT INTO p70_stage_event(op_id,stage,actor,result_json)
                      VALUES(?,'prepare',?,?)""",(op_id,actor,json_obj(result)))
        return result
    return transaction(db,run)

def claim_external_once(db,actor,auth,op_id):
    """One durable DB claim before a possible out-of-transaction file write."""
    def run():
        session(db,actor,auth)
        record=job(db,op_id)
        require(record and record[1]==actor and record[8]=="pending",
                "prepared owner and pending state required")
        require(not db.execute("""SELECT 1 FROM p70_external_upload_claim
                     WHERE op_id=?""",(op_id,)).fetchone(),
                "external outcome unknown: never issue a second upload")
        db.execute("""INSERT INTO p70_external_upload_claim
                     (op_id,actor) VALUES(?,?)""",(op_id,actor))
        return True
    return transaction(db,run)

def fake_external_upload_once(db,drive,actor,auth,op_id,raw,
                              *,server_side_only=False,
                              simulate_lost_response=False):
    """Simulate exactly one privileged external POST, never an automatic retry."""
    require(server_side_only,"client must not initiate privileged storage POST")
    require(isinstance(raw,bytes),"file bytes required")
    claim_external_once(db,actor,auth,op_id)
    record=job(db,op_id)
    require(record and record[4]==sha(raw) and record[7]==len(raw),
            "uploaded bytes differ from prepared checksum")
    try:
        p63.accepted_file(record[5],record[6],raw)
    except p63.Blocked as e:
        raise Denied("uploaded file validation mismatch") from e
    alias=external_alias(op_id)
    require(not drive.execute("SELECT 1 FROM fake_drive WHERE op_id=?",
                              (op_id,)).fetchone(),
            "external upload outcome already unknown")
    drive.execute("""INSERT INTO fake_drive
       (file_alias,op_id,parent_alias,acl_snapshot,file_name,mime_type,
        file_sha,file_blob) VALUES(?,?,?,?,?,?,?,?)""",
       (alias,op_id,p63.APPROVED_PARENT,p63.APPROVED_ACL,
        record[5],record[6],sha(raw),raw))
    if simulate_lost_response:
        raise Denied("network result lost after external commit: read-only inspect")
    return {"external_post_issued":True,"may_be_unknown":True}

def check_external(db,drive,record,op_id):
    require(drive is not None,"independent storage unavailable")
    alias=external_alias(op_id)
    found=drive.execute("""SELECT parent_alias,acl_snapshot,file_name,
         mime_type,file_sha,file_blob FROM fake_drive
         WHERE op_id=? AND file_alias=?""",(op_id,alias)).fetchone()
    require(found is not None,"external file missing/unknown: manual review")
    parent,acl,name,mime,digest,blob=found
    require(parent==p63.APPROVED_PARENT and acl==p63.APPROVED_ACL,
            "external folder or ACL changed")
    require((name,mime,digest,len(blob))==
            (record[5],record[6],record[4],record[7]) and sha(blob)==digest,
            "external file metadata or content mismatch")
    try:
        p63.accepted_file(name,mime,blob)
    except p63.Blocked as e:
        raise Denied("external proof file rejected") from e
    return alias

def inspect_external_read_only(db,drive,actor,auth,op_id):
    """Unknown outcome: no POST, no public URL/alias/PII returned."""
    db.execute("BEGIN")
    try:
        session(db,actor,auth)
        record=job(db,op_id)
        require(record and record[1]==actor,"owner proof required")
        claim=db.execute("""SELECT 1 FROM p70_external_upload_claim
                            WHERE op_id=?""",(op_id,)).fetchone()
        require(claim is not None,"external attempt not yet claimed")
        try:
            check_external(db,drive,record,op_id)
            result={"read_only":True,"server_proof_matches":True}
        except Denied:
            result={"read_only":True,"server_proof_matches":False,
                    "manual_review_required":True}
        db.execute("COMMIT")
        return result
    except Exception:
        db.execute("ROLLBACK")
        raise

def observe(db,drive,actor,auth,op_id):
    def run():
        session(db,actor,auth)
        record=job(db,op_id)
        require(record and record[1]==actor,"operation owner mismatch")
        if record[8] in ("observed","attached"):
            return {"state":record[8],"reconciled_read_only":True}
        require(record[8]=="pending" and record[10]==1,"pending revision required")
        require(db.execute("SELECT 1 FROM p70_external_upload_claim WHERE op_id=?",
                           (op_id,)).fetchone(),"claimed server-side upload required")
        alias=check_external(db,drive,record,op_id)
        updated=db.execute("""UPDATE p70_upload
           SET state='observed',file_alias=?,revision=2
           WHERE op_id=? AND state='pending' AND revision=1""",
           (alias,op_id)).rowcount
        require(updated==1,"upload state CAS lost")
        result={"state":"observed","read_only_external_proof":True}
        db.execute("""INSERT INTO p70_stage_event(op_id,stage,actor,result_json)
                      VALUES(?,'observe',?,?)""",(op_id,actor,json_obj(result)))
        return result
    return transaction(db,run)

def attach(db,drive,actor,auth,op_id):
    """One DB transaction: old receipt chain + ledger CAS + terminal evidence + audit."""
    def run():
        session(db,actor,auth)
        record=job(db,op_id)
        require(record and record[1]==actor,"operation owner mismatch")
        row_id=record[0]
        if record[8]=="attached":
            require(db.execute("""SELECT 1 FROM p69_receipt_intent
              WHERE op_id=? AND ledger_anchor_id=? AND state='attached'
              AND file_alias=? AND file_sha256=?""",
              (op_id,row_id,record[9],record[4])).fetchone(),
              "attached terminal evidence missing")
            require(db.execute("""SELECT 1 FROM p70_stage_event
                                  WHERE op_id=? AND stage='attach'""",
                                  (op_id,)).fetchone(),"attach audit missing")
            return {"state":"attached","reconciled_read_only":True}
        require(record[8]=="observed" and record[10]==2,
                "observed state and revision required")
        alias=check_external(db,drive,record,op_id)
        require(alias==record[9],"external proof no longer matches observed alias")
        anchor=db.execute("""SELECT lifecycle,practice_id FROM p69_ledger_anchor
                             WHERE row_id=?""",(row_id,)).fetchone()
        require(anchor and anchor[0]=="active","archived anchor not attachable")
        row=db.execute("""SELECT kind,status,version,receipt_ref FROM p62_ledger
                          WHERE row_id=?""",(row_id,)).fetchone()
        require(row and row[0] in ("practice","reimbursement") and
                row[1]=="open" and row[2]==record[2],
                "ledger version CAS or status changed")
        p69.legacy_fk_hold(db,anchor[1])
        old_ref=row[3]
        p69.receipt_chain(db,drive,row_id,old_ref)
        require(not db.execute("""SELECT 1 FROM p69_receipt_intent
                                  WHERE op_id=?""",(op_id,)).fetchone(),
                "terminal operation ID already used")
        db.execute("""INSERT INTO p69_receipt_intent
           (op_id,ledger_anchor_id,state,file_alias,file_sha256)
           VALUES(?,?,'attached',?,?)""",(op_id,row_id,alias,record[4]))
        for stage in ("prepare","observe","attach"):
            db.execute("""INSERT INTO p69_receipt_event(op_id,event_kind)
                          VALUES(?,?)""",(op_id,stage))
        if old_ref:
            db.execute("""INSERT INTO p69_receipt_replaced
               (op_id,old_file_alias,new_file_alias) VALUES(?,?,?)""",
               (op_id,old_ref,alias))
        result=db.execute("""UPDATE p62_ledger
           SET receipt_ref=?,version=version+1
           WHERE row_id=? AND version=? AND status='open'
           AND kind IN ('practice','reimbursement')""",
           (alias,row_id,record[2]))
        require(result.rowcount==1,"ledger receipt CAS conflict")
        written=db.execute("""UPDATE p70_upload
           SET state='attached',revision=3
           WHERE op_id=? AND state='observed' AND revision=2
             AND file_alias=?""",(op_id,alias)).rowcount
        require(written==1,"upload finalize state CAS conflict")
        response={"state":"attached","newVersion":record[2]+1,
                  "receiptAttached":True,"replaced":bool(old_ref)}
        db.execute("""INSERT INTO p70_stage_event(op_id,stage,actor,result_json)
                      VALUES(?,'attach',?,?)""",(op_id,actor,json_obj(response)))
        return response
    return transaction(db,run)
