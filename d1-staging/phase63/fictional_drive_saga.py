"""Phase63 OFFLINE ONLY: Drive/D1 failure-boundary laboratory.

Two separate SQLite connections represent two NOT-atomic external systems.
'Drive' here is synthetic bytes in an isolated local database, never DriveApp.
No real accounts, folders, file IDs, OAuth, ACL mutation, LINE or Cloudflare.
"""
import hashlib
import re
import sqlite3
import json
import unicodedata

APPROVED_PARENT = "FAKE-APPROVED-STAGING-PARENT"
LEGACY_PARENT = "FAKE-LEGACY-STAGING-PARENT"
APPROVED_ACL = "EXISTING-LINK-READ-UNCHANGED"
MIME_SUFFIX = {"application/pdf": (".pdf",),
               "image/jpeg": (".jpg", ".jpeg"),
               "image/png": (".png",),
               "image/webp": (".webp",)}

class Blocked(Exception):
    pass

def require(yes, why):
    if not yes:
        raise Blocked(why)

def sha(content):
    return hashlib.sha256(content).hexdigest()

def accepted_file(name, mime, raw):
    require(isinstance(name, str) and isinstance(mime, str) and isinstance(raw, bytes),
            "invalid file metadata")
    safe = re.sub(r"[^\w.\-\u3040-\u30ff\u3400-\u9fff]", "_", name)[:90]
    require(0 < len(safe) <= 90 and mime in MIME_SUFFIX and
            safe.lower().endswith(MIME_SUFFIX.get(mime, ())), "unsupported file name or mime")
    require(5 <= len(raw) <= 1500000, "file outside approved size")
    magics = {"application/pdf": raw.startswith(b"%PDF-"),
              "image/png": raw.startswith(b"\x89PNG"),
              "image/jpeg": raw.startswith(b"\xff\xd8\xff"),
              "image/webp": raw[:4] == b"RIFF" and raw[8:12] == b"WEBP"}
    require(magics[mime], "file magic mismatch")
    return safe

def drive_setup(db):
    db.executescript("""CREATE TABLE IF NOT EXISTS fake_drive(
      file_alias TEXT PRIMARY KEY, op_id TEXT UNIQUE, parent_alias TEXT NOT NULL,
      acl_snapshot TEXT NOT NULL, file_name TEXT NOT NULL,
      mime_type TEXT NOT NULL, file_sha TEXT NOT NULL, file_blob BLOB NOT NULL
    );""")

def access(app, actor, auth):
    # Phase61 session fence+role epoch and Phase62 current duty are checked
    # at EVERY new logical action, not solely at initial upload.
    import importlib.util
    # explicit locally bundled import avoids runtime service wiring
    from importlib import util
    from pathlib import Path
    p = Path(__file__).resolve().parent / "fictional_schedule_receipt_placeholder.py"
    # imported below via a public helper to avoid production service assumptions
    require(auth is not None, "session required")
    return actor

def check_duty(app, actor, auth):
    # Reuse the already source-anchored Phase62 mock authorization implementation.
    import importlib.util
    import pathlib
    src = pathlib.Path(__file__).resolve().parents[1] / "phase62" / "fictional_schedule_receipt.py"
    spec = importlib.util.spec_from_file_location("phase63_p62_auth", src)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    try:
        mod.current_duty_authorized(app, actor, auth[0], auth[1])
    except Exception as e:
        raise Blocked("current duty session denied") from e

def transaction(app, action):
    app.execute("BEGIN IMMEDIATE")
    try:
        value = action()
        app.execute("COMMIT")
        return value
    except Exception:
        app.execute("ROLLBACK")
        raise

def prepare(app, actor, auth, op_id, row_id, version, name, mime, raw):
    """Prepare intent in D1 side. NEVER call external file creation here."""
    require(isinstance(op_id,str) and len(op_id)>10, "operation ID required")
    safe = accepted_file(name, mime, raw)
    h = sha(raw)
    payload = sha(json.dumps([row_id,version,safe,mime,h,len(raw)],separators=(",",":")).encode())
    def run():
        check_duty(app,actor,auth)
        old = app.execute("""SELECT actor_member_id,ledger_row_id,expected_version,
                      payload_hash,file_hash,file_name,mime_type,byte_count,state
                      FROM p63_receipt_intent WHERE op_id=?""",(op_id,)).fetchone()
        if old:
            require(tuple(old[:8])==(actor,row_id,version,payload,h,safe,mime,len(raw)),
                    "operation id scope or file collision")
            return {"state":old[8],"reconciled_read_only":True}
        row = app.execute("SELECT kind,status,version FROM p62_ledger WHERE row_id=?",
                          (row_id,)).fetchone()
        require(row is not None and row[0] in ("practice","reimbursement") and
                row[1]=="open" and row[2]==version, "receipt row is locked/stale")
        app.execute("""INSERT INTO p63_receipt_intent
          (op_id,actor_member_id,ledger_row_id,expected_version,payload_hash,
           file_hash,file_name,mime_type,byte_count,state,approved_parent)
          VALUES(?,?,?,?,?,?,?,?,?,'pending',?)""",
          (op_id,actor,row_id,version,payload,h,safe,mime,len(raw),APPROVED_PARENT))
        app.execute("INSERT INTO p63_receipt_event(op_id,event_kind,actor_member_id) VALUES(?,'prepare',?)",
                    (op_id,actor))
        return {"state":"pending","external_upload_permitted":False}
    return transaction(app,run)

def fake_drive_create(drive, app, op_id, raw, server_side_only=False):
    """Simulate independent privileged helper; never retries automatically."""
    require(server_side_only, "client cannot supply a Drive proof")
    row=app.execute("""SELECT file_hash,file_name,mime_type,byte_count,state,approved_parent
       FROM p63_receipt_intent WHERE op_id=?""",(op_id,)).fetchone()
    require(row is not None and row[4]=="pending" and row[5]==APPROVED_PARENT,
            "prepared operation required")
    require(isinstance(raw,bytes) and len(raw)==row[3] and sha(raw)==row[0],
            "stored intent and upload bytes mismatch")
    accepted_file(row[1],row[2],raw)
    # The helper is an independent remote side effect: NO shared transaction.
    existing=drive.execute("SELECT file_alias FROM fake_drive WHERE op_id=?",(op_id,)).fetchone()
    require(existing is None, "unknown outcome: inspect read-only, never re-POST")
    alias="FAKEFILE-"+sha(op_id.encode())[:32]
    drive.execute("""INSERT INTO fake_drive
       (file_alias,op_id,parent_alias,acl_snapshot,file_name,mime_type,file_sha,file_blob)
       VALUES(?,?,?,?,?,?,?,?)""",
       (alias,op_id,APPROVED_PARENT,APPROVED_ACL,row[1],row[2],sha(raw),raw))
    return alias

def inspect_drive_read_only(drive, op_id):
    """Unknown result can be inspected without making a second file."""
    return drive.execute("""SELECT file_alias,parent_alias,acl_snapshot,file_name,
      mime_type,file_sha,length(file_blob) FROM fake_drive WHERE op_id=?""",
      (op_id,)).fetchone()

def observe(app, drive, actor, auth, op_id):
    """Only trust server's fresh read-back, not a caller-supplied alias or link."""
    def run():
        check_duty(app,actor,auth)
        intent=app.execute("""SELECT actor_member_id,file_hash,file_name,mime_type,
             byte_count,state FROM p63_receipt_intent WHERE op_id=?""",(op_id,)).fetchone()
        require(intent and intent[0]==actor, "intent owner mismatch")
        found=drive.execute("""SELECT file_alias,parent_alias,acl_snapshot,file_name,
                   mime_type,file_sha,file_blob FROM fake_drive WHERE op_id=?""",
                   (op_id,)).fetchone()
        require(found is not None, "no server-attested file - hold unknown outcome")
        alias,parent,acl,name,mime,h,raw=found
        require(parent==APPROVED_PARENT and acl==APPROVED_ACL and
                (name,mime,h,len(raw))==tuple(intent[2:5][:2])+(intent[1],intent[4]) and
                sha(raw)==h, "Drive receipt metadata/ACL mismatch")
        accepted_file(name,mime,raw)
        if intent[5]=="pending":
            app.execute("""UPDATE p63_receipt_intent SET state='observed',file_alias=?
                      WHERE op_id=? AND state='pending'""",(alias,op_id))
            app.execute("""INSERT INTO p63_receipt_event
                         (op_id,event_kind,actor_member_id) VALUES(?,'observe',?)""",
                        (op_id,actor))
        else:
            known=app.execute("SELECT file_alias FROM p63_receipt_intent WHERE op_id=?",
                              (op_id,)).fetchone()[0]
            require(known==alias, "receipt proof changed")
        return {"state":"observed" if intent[5]=="pending" else intent[5],
                "reconciled_read_only":intent[5]!="pending"}
    return transaction(app,run)

def finalize(app, drive, actor, auth, op_id):
    """A single D1-side transaction commits ledger CAS + history + audit."""
    def run():
        check_duty(app,actor,auth)
        intent=app.execute("""SELECT actor_member_id,ledger_row_id,expected_version,
             file_hash,file_alias,state FROM p63_receipt_intent WHERE op_id=?""",
             (op_id,)).fetchone()
        require(intent and intent[0]==actor, "prepared intent owner mismatch")
        owner,row_id,version,content_sha,alias,state=intent
        require(state in ("observed","attached"),"file proof not observed")
        row=app.execute("SELECT kind,status,version,receipt_ref FROM p62_ledger WHERE row_id=?",
                         (row_id,)).fetchone()
        require(row is not None, "missing financial row")
        if state=="attached":
            require(row[3]==alias, "attached receipt no longer current")
            return {"state":"attached","reconciled_read_only":True}
        file=drive.execute("""SELECT parent_alias,acl_snapshot,file_sha,file_blob FROM fake_drive
           WHERE file_alias=? AND op_id=?""",(alias,op_id)).fetchone()
        require(file and file[0]==APPROVED_PARENT and file[1]==APPROVED_ACL and
                file[2]==content_sha and sha(file[3])==content_sha,
                "Drive evidence lost or mutated")
        require(row[0] in ("practice","reimbursement") and row[1]=="open" and
                row[2]==version, "stale row, missing permission or already confirmed")
        cur=app.execute("""UPDATE p62_ledger SET receipt_ref=?,version=version+1
           WHERE row_id=? AND version=? AND status='open' AND kind IN ('practice','reimbursement')""",
           (alias,row_id,version))
        require(cur.rowcount==1,"ledger CAS lost")
        if row[3]:
            app.execute("""INSERT INTO p63_receipt_replaced(op_id,old_file_alias,new_file_alias)
                      VALUES(?,?,?)""",(op_id,row[3],alias))
        app.execute("UPDATE p63_receipt_intent SET state='attached' WHERE op_id=?",(op_id,))
        app.execute("""INSERT INTO p63_receipt_event(op_id,event_kind,actor_member_id)
                     VALUES(?,'attach',?)""",(op_id,actor))
        return {"state":"attached","newVersion":version+1,
                "receiptAttached":True,"replaced":bool(row[3])}
    return transaction(app,run)

def read_receipt(app, drive, actor, auth, row_id):
    """No public direct Drive URL or Drive ID; re-authorize every retrieval."""
    def run():
        check_duty(app,actor,auth)
        row=app.execute("""SELECT kind,receipt_ref FROM p62_ledger WHERE row_id=?""",
                        (row_id,)).fetchone()
        require(row and row[0] in ("practice","reimbursement") and row[1],
                "receipt not linked")
        # Only a D1-referenced receipt can be returned, and only by the helper.
        file=drive.execute("""SELECT parent_alias,acl_snapshot,mime_type,file_name,
          file_sha,file_blob FROM fake_drive WHERE file_alias=?""",(row[1],)).fetchone()
        require(file and file[0] in (APPROVED_PARENT,LEGACY_PARENT) and
                file[1]==APPROVED_ACL, "not in an approved receipt folder/ACL")
        accepted_file(file[3],file[2],file[5])
        require(sha(file[5])==file[4], "receipt contents modified")
        app.execute("""INSERT INTO p63_receipt_event(op_id,event_kind,actor_member_id)
          SELECT op_id,'download',? FROM p63_receipt_intent WHERE file_alias=?
          ORDER BY op_id LIMIT 1""",(actor,row[1]))
        return {"rowId":row_id,"fileName":file[3],"mimeType":file[2],
                "byteCount":len(file[5]),"authenticated":True}
    return transaction(app,run)

def manual_inventory(app, drive, actor, auth):
    """Admin-only, READ ONLY two-system reconciliation; NEVER deletes files."""
    check_duty(app,actor,auth)
    require(app.execute("SELECT is_admin FROM members WHERE member_id=?",
                        (actor,)).fetchone()==(1,), "admin review required")
    rows=drive.execute("SELECT op_id,file_alias FROM fake_drive ORDER BY op_id").fetchall()
    refs=set(x[0] for x in app.execute(
        "SELECT receipt_ref FROM p62_ledger WHERE receipt_ref<>''").fetchall())
    outcomes=[]
    for op,alias in rows:
        intent=app.execute("SELECT state FROM p63_receipt_intent WHERE op_id=?",
                           (op,)).fetchone()
        outcomes.append((op,"linked" if alias in refs else
                         "unreferenced_manual_hold",intent[0] if intent else "unknown"))
    return outcomes

