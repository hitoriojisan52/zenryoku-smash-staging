"""Phase67 approved A, completely synthetic archive/receipt custody laboratory.

A protects required D1-born preimage and reference IDs, not Drive file bodies.
This code is NOT a Worker route, D1 migration, or permission for real deletion.
Phase63 intent, replacement history and prepared-FK states remain fail-closed.
"""
import hashlib
import importlib.util
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]

def load(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

p65 = load("phase67_parent_p65", "d1-staging/phase65/fictional_schedule_delete.py")
p63 = load("phase67_parent_p63", "d1-staging/phase63/fictional_drive_saga.py")
p62 = p65.p62
Denied = p65.Denied
require = p65.require
json_obj = p65.json_obj
digest = p65.digest

def server_read_only_proof(drive, file_alias):
    """Independent fake Drive SELECT; never creates, downloads or changes files."""
    require(drive is not None, "independent evidence source missing")
    require(isinstance(file_alias, str) and file_alias.startswith("FAKEFILE-"),
            "unrecognized synthetic receipt reference")
    found = drive.execute(
        """SELECT parent_alias,acl_snapshot,file_name,mime_type,file_sha,file_blob
           FROM fake_drive WHERE file_alias=?""", (file_alias,)).fetchone()
    require(found is not None, "receipt proof unknown: manual hold")
    parent,acl,name,mime,file_hash,blob = found
    require(parent == p63.APPROVED_PARENT and acl == p63.APPROVED_ACL,
            "approved parent/ACL no longer matches")
    require(isinstance(blob, bytes) and hashlib.sha256(blob).hexdigest() == file_hash,
            "receipt bytes or digest changed")
    try:
        p63.accepted_file(name, mime, blob)
    except p63.Blocked as ex:
        raise Denied("receipt metadata invalid") from ex
    return file_hash, parent, acl

def attest_reference(db, drive, actor, auth, row_id, file_alias):
    """Synthetic privileged server-only preflight; no client-supplied proof."""
    db.execute("BEGIN IMMEDIATE")
    try:
        p65.check_duty(db,actor,auth)
        require(db.execute("SELECT is_admin FROM members WHERE member_id=? AND active=1",
                           (actor,)).fetchone() == (1,),
                "only current admin can prepare synthetic custody")
        row = db.execute(
            "SELECT status,receipt_ref FROM p62_ledger WHERE row_id=?",
            (row_id,)).fetchone()
        require(row is not None and row == ("open",file_alias),
                "receipt is not current open ledger reference")
        require(not db.execute("SELECT 1 FROM p63_receipt_intent WHERE ledger_row_id=?",
                               (row_id,)).fetchone(),
                "Phase63 intent may still own immutable evidence")
        file_hash,parent,acl = server_read_only_proof(drive,file_alias)
        old=db.execute("""SELECT file_sha256,parent_alias,acl_snapshot,evidence_state
             FROM p67_verified_receipt_custody
             WHERE ledger_row_id=? AND file_alias=?""",(row_id,file_alias)).fetchone()
        if old:
            require(old==(file_hash,parent,acl,"server_checked"),
                    "receipt proof replay mismatch")
            db.execute("COMMIT")
            return {"attested":True,"reconciled_read_only":True}
        db.execute("""INSERT INTO p67_verified_receipt_custody
             (ledger_row_id,file_alias,file_sha256,parent_alias,acl_snapshot,
              evidence_state,attested_by)
             VALUES(?,?,?,?,?,'server_checked',?)""",
             (row_id,file_alias,file_hash,parent,acl,actor))
        db.execute("COMMIT")
        return {"attested":True}
    except Exception:
        db.execute("ROLLBACK")
        raise

def validate_approved_delete(db, drive, practice, version):
    require(isinstance(practice,str) and practice.startswith("PR-") and
            type(version) is int, "invalid target/version")
    snap=p65.archive_data(db,practice)
    require(snap["practice"][-1]==version,"stale schedule version")
    require(not db.execute(
        "SELECT 1 FROM p65_schedule_archive WHERE practice_id=?",
        (practice,)).fetchone(),"schedule already archived")
    ledgers=snap["ledger"]
    require(all(r[1]!="opening" and r[8]!="confirmed" for r in ledgers),
            "opening/confirmed ledger cannot be deleted")
    require(not any(r[0]=="receipt_history_shadow" for r in snap["related"]),
            "unresolved external receipt history")
    lock=db.execute("SELECT deletion_pending FROM p64_match_lock WHERE practice_id=?",
                    (practice,)).fetchone()
    require(not lock or lock[0]==0,"match deletion pending")
    # Preserve immutable child evidence instead of severing its parent FK.
    for table in ("p63_receipt_intent", "p62_fake_prepared_receipt",
                  "p62_retained_receipt_history"):
        id_field="ledger_row_id"
        require(not db.execute(
            f"""SELECT 1 FROM {table} h JOIN p62_ledger l
               ON l.row_id=h.{id_field}
               WHERE l.practice_id=? OR l.row_id=?""",
            (practice,"P-"+practice)).fetchone(),
            "dependent receipt history/intent requires separate design")
    manifest=[]
    for row in ledgers:
        row_id,ref=row[0],row[12]
        if not ref:
            continue
        require(len(manifest)<100, "too many references for synthetic snapshot")
        proof=db.execute("""SELECT file_sha256,parent_alias,acl_snapshot,evidence_state
           FROM p67_verified_receipt_custody
           WHERE ledger_row_id=? AND file_alias=?""",(row_id,ref)).fetchone()
        require(proof is not None and proof[3]=="server_checked",
                "missing server-side reference custody")
        now_hash,parent,acl=server_read_only_proof(drive,ref)
        require(proof[:3]==(now_hash,parent,acl),"external receipt proof stale")
        manifest.append((row_id,ref,now_hash))
    current=p62.ledger_rows(db)
    removed={r[0] for r in ledgers}
    kept=[r for r in current if r[0] not in removed]
    require(sum(1 for r in kept if r[1]=="opening")==1,
            "opening row required")
    balance=None
    for r in kept:
        row_id,kind,dt,inc,exp,old,status,revision=r
        if kind=="opening":
            require(balance is None,"opening order conflict")
            balance=old
        else:
            require(balance is not None,"opening must precede all rows")
            balance+=inc-exp
            if status=="confirmed":
                require(old==balance,"later confirmed balance would change")
        require(-(2**53-1)<=balance<=2**53-1,"unsafe balance")
    names={"cash":"現金確認記録","match_session":"試合セッション",
           "match_revision":"試合版管理","match_history":"試合操作履歴",
           "share_link":"閲覧リンク","visitor_request_shadow":"ビジター申請",
           "receipt_history_shadow":"領収書保全参照","attendance_shadow":"出欠回答"}
    counts={"練習日程":1,"全体収支管理表":len(ledgers),
            "出欠回答":len(snap["attendance"]),"集金記録":len(snap["payment"]),
            "ビジター申請":len(snap["visitor"]),"現金確認記録":0,
            "試合セッション":len(snap["match"]),"試合版管理":0,
            "試合操作履歴":0,"閲覧リンク":0,"領収書参照":len(manifest)}
    for kind,_,_ in snap["related"]:
        require(kind in names,"unexpected child data")
        counts[names[kind]]=counts.get(names[kind],0)+1
    # Only hashes and reference IDs are kept; NO file bytes or public URLs.
    snap["approvedReceiptReferences"]=manifest
    return snap,counts,manifest

def preview(db,drive,actor,auth,practice,version):
    db.execute("BEGIN")
    try:
        p65.check_duty(db,actor,auth)
        _,counts,_=validate_approved_delete(db,drive,practice,version)
        db.execute("COMMIT")
        return {"practiceId":practice,"version":version,"counts":counts,
                "canDelete":True,"read_only":True}
    except Exception:
        db.execute("ROLLBACK")
        raise

def execute(db,drive,actor,auth,practice,version,operation_id):
    require(isinstance(operation_id,str) and len(operation_id)>10,"operation ID")
    db.execute("BEGIN IMMEDIATE")
    try:
        p65.check_duty(db,actor,auth)
        old=db.execute("""SELECT actor,operation,practice_id,expected_version,result_json
            FROM p65_operation_audit WHERE operation_id=?""",
            (operation_id,)).fetchone()
        if old:
            require(tuple(old[:4])==(actor,"schedule.change/delete",practice,version),
                    "operation replay mismatch")
            archived=db.execute("""SELECT operation_id,snapshot_json,snapshot_sha256
                 FROM p65_schedule_archive WHERE practice_id=?""",(practice,)).fetchone()
            require(archived is not None and archived[0]==operation_id and
                    digest(archived[1])==archived[2],"archive integrity failure")
            db.execute("COMMIT")
            return {"reconciled_read_only":True,**json.loads(old[4])}
        snap,counts,manifest=validate_approved_delete(db,drive,practice,version)
        raw=json_obj(snap)
        require(len(raw.encode("utf-8"))<=2000000,"archive bytes limit")
        db.execute("""INSERT INTO p65_schedule_archive
           (practice_id,operation_id,actor,snapshot_json,snapshot_sha256,state)
           VALUES(?,?,?,?,?,'completed')""",
           (practice,operation_id,actor,raw,digest(raw)))
        for row_id,ref,h in manifest:
            db.execute("""INSERT INTO p67_archived_receipt_reference
                (operation_id,ledger_row_id,file_alias,file_sha256)
                VALUES(?,?,?,?)""",(operation_id,row_id,ref,h))
        for table in ("p64_payment","p64_attendance","p64_visitor",
                      "p64_match_lock","p65_related"):
            db.execute(f"DELETE FROM {table} WHERE practice_id=?",(practice,))
        db.execute("DELETE FROM p62_ledger WHERE practice_id=? OR row_id=?",
                   (practice,"P-"+practice))
        p62.recalc(db,[])
        db.execute("DELETE FROM p62_practice WHERE practice_id=?",(practice,))
        result={"action":"delete","practiceId":practice,"version":version+1,
                "archived":True,"removed":counts}
        db.execute("""INSERT INTO p65_operation_audit
          (operation_id,actor,operation,practice_id,expected_version,result_json)
          VALUES(? ,?,'schedule.change/delete',?,?,?)""",
          (operation_id,actor,practice,version,json_obj(result)))
        db.execute("COMMIT")
        return result
    except Exception:
        db.execute("ROLLBACK")
        raise

def inspect_admin_read_only(db,actor,auth,practice):
    db.execute("BEGIN")
    try:
        p65.check_duty(db,actor,auth)
        require(db.execute("SELECT is_admin FROM members WHERE member_id=? AND active=1",
                           (actor,)).fetchone()==(1,),
                "archive available only to current admin")
        row=db.execute("""SELECT operation_id,snapshot_json,snapshot_sha256
           FROM p65_schedule_archive WHERE practice_id=?""",(practice,)).fetchone()
        require(row is not None and digest(row[1])==row[2],
                "immutable archived snapshot tampered/missing")
        snap=json.loads(row[1])
        stored=db.execute("""SELECT ledger_row_id,file_alias,file_sha256
           FROM p67_archived_receipt_reference WHERE operation_id=?
           ORDER BY ledger_row_id,file_alias""",(row[0],)).fetchall()
        expected=sorted(tuple(x) for x in snap.get("approvedReceiptReferences",[]))
        require(stored==expected,"receipt manifest/snapshot mismatch")
        result={"practiceId":practice,"hashVerified":True,
                "ledgerRows":len(snap["ledger"]),
                "attendanceRows":len(snap["attendance"]),
                "receiptReferenceCount":len(stored)}
        db.execute("COMMIT")
        return result
    except Exception:
        db.execute("ROLLBACK")
        raise
