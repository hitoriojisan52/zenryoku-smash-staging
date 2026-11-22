"""Phase69 *new-app-only* stable receipt-anchor deletion design laboratory.

Do NOT apply this SQLite schema as Cloudflare D1 migration. The existing Phase63
ledger FK/immutable chain is not changed, migrated, removed or bypassed.
Only synthetic post-creation "terminal evidence" records are used here;
Phase63's live prepare/observe/finalize upload lifecycle is NOT implemented.
External fake Drive is a separate database, so no cross-store atomic guarantee.
"""
import hashlib
import importlib.util
import json
import pathlib

ROOT=pathlib.Path(__file__).resolve().parents[2]

def load(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    obj=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj

p65=load("p69_parent_p65","d1-staging/phase65/fictional_schedule_delete.py")
p63=load("p69_parent_p63","d1-staging/phase63/fictional_drive_saga.py")
p62=p65.p62
Denied=p65.Denied
require=p65.require
json_obj=p65.json_obj
digest=p65.digest

def server_proof(drive,op_id,alias,expected_sha):
    """Read external *fake* Drive bytes. Caller cannot supply a claimed receipt proof."""
    require(drive is not None,"external evidence source unavailable")
    require(isinstance(alias,str) and alias.startswith("FAKEFILE-"),
            "not a synthetic receipt alias")
    record=drive.execute("""SELECT parent_alias,acl_snapshot,file_name,mime_type,
            file_sha,file_blob FROM fake_drive WHERE op_id=? AND file_alias=?""",
            (op_id,alias)).fetchone()
    require(record is not None,"external file has no server attestation")
    parent,acl,name,mime,h,data=record
    require(parent==p63.APPROVED_PARENT and acl==p63.APPROVED_ACL,
            "existing approved parent or ACL drifted")
    require(isinstance(data,bytes) and h==expected_sha and
            hashlib.sha256(data).hexdigest()==expected_sha,
            "external file hash/bytes mismatch")
    try:
        p63.accepted_file(name,mime,data)
    except p63.Blocked as ex:
        raise Denied("external file magic/name/MIME invalid") from ex

def legacy_fk_hold(db,practice):
    """Never reparent/erase Phase63 immutable records in a fresh-design experiment."""
    for table,col in (
        ("p63_receipt_intent","ledger_row_id"),
        ("p62_fake_prepared_receipt","ledger_row_id"),
        ("p62_retained_receipt_history","ledger_row_id")):
        row=db.execute(f"""SELECT 1 FROM {table} x JOIN p62_ledger l
            ON l.row_id=x.{col}
            WHERE l.practice_id=? OR l.row_id=?""",
            (practice,"P-"+practice)).fetchone()
        require(row is None,"old receipt FK/proof requires separate review")

def receipt_chain(db,drive,row_id,current_alias):
    intents=db.execute("""SELECT op_id,state,file_alias,file_sha256
         FROM p69_receipt_intent WHERE ledger_anchor_id=? ORDER BY op_id""",
         (row_id,)).fetchall()
    require(bool(intents)==bool(current_alias),
            "current receipt pointer and attached history differ")
    if not intents:
        return [],[],[],[]
    require(len(intents)<=100,"too many receipt operations for fake snapshot")
    require(len({i[2] for i in intents})==len(intents),
            "receipt alias collision")
    aliases={i[2]:i for i in intents}
    replacements=[]
    all_events=[]
    for op_id,state,alias,h in intents:
        require(state=="attached" and alias and
                isinstance(h,str) and len(h)==64,
                "pending/observed/unknown Drive result requires manual review")
        events=db.execute("""SELECT event_id,event_kind FROM p69_receipt_event
                             WHERE op_id=? ORDER BY event_id""",(op_id,)).fetchall()
        require([kind for _,kind in events]==["prepare","observe","attach"],
                "invalid/missing immutable receipt event chain")
        all_events.extend((op_id,event_id,kind) for event_id,kind in events)
        changed=db.execute("""SELECT old_file_alias,new_file_alias
                            FROM p69_receipt_replaced WHERE op_id=?""",
                           (op_id,)).fetchone()
        if changed:
            require(changed[1]==alias and changed[0]!=alias,
                    "replacement event is not bound to attached file")
            replacements.append((op_id,changed[0],changed[1]))
        server_proof(drive,op_id,alias,h)
    require(len(replacements)==len(intents)-1,
            "missing or extra immutable replacement link")
    previous={new:old for _,old,new in replacements}
    require(len(previous)==len(replacements),"forked replacement chain")
    walked=set()
    ref=current_alias
    while ref is not None:
        require(ref in aliases and ref not in walked,
                "current alias is not a single non-cyclic history chain")
        walked.add(ref)
        ref=previous.get(ref)
    require(walked==set(aliases),
            "unlinked or non-current receipt history")
    manifest=[(row_id,op,alias,h) for op,_,alias,h in intents]
    return intents,all_events,replacements,manifest

def phase70_workflow_snapshot(db,ledger_row_ids):
    """Optional Phase70 integration: preserve mutable-saga terminal proof on delete.

    Phase69 legacy fixtures do not load p70 schema; their behavior is unchanged.
    If Phase70 is installed, NEVER archive an unresolved/tampered upload task,
    even if a caller bypasses Phase70 and invokes Phase69 directly.
    """
    present=db.execute("""SELECT 1 FROM sqlite_master WHERE type='table'
                          AND name='p70_upload'""").fetchone()
    if not present:
        return None
    jobs=[]
    events=[]
    for row_id in sorted(ledger_row_ids):
        rows=db.execute("""SELECT op_id,anchor_row_id,actor,
                expected_ledger_version,payload_sha256,file_sha256,
                state,file_alias,revision FROM p70_upload
                WHERE anchor_row_id=? ORDER BY op_id""",(row_id,)).fetchall()
        for op,anchor,actor,expected,payload,h,state,alias,revision in rows:
            require(state=="attached" and revision==3 and alias is not None,
                    "Phase70 in-flight upload blocks schedule archive")
            terminal=db.execute("""SELECT state,file_alias,file_sha256
                FROM p69_receipt_intent
                WHERE op_id=? AND ledger_anchor_id=?""",(op,row_id)).fetchone()
            require(terminal==("attached",alias,h),
                    "Phase70 attached upload without intact terminal evidence")
            stage_rows=db.execute("""SELECT stage,actor,result_json
                 FROM p70_stage_event WHERE op_id=? ORDER BY rowid""",
                 (op,)).fetchall()
            require([s for s,_,_ in stage_rows]==["prepare","observe","attach"] and
                    all(who==actor for _,who,_ in stage_rows),
                    "Phase70 immutable stage audit not complete")
            require(db.execute("""SELECT 1 FROM p70_external_upload_claim
                  WHERE op_id=? AND actor=?""",(op,actor)).fetchone() is not None,
                  "Phase70 attached terminal missing once-only external claim")
            jobs.append((op,anchor,actor,expected,payload,h,state,alias,revision))
            events.extend((op,*event) for event in stage_rows)
    return {"jobs":jobs,"events":events}

def validate(db,drive,practice,version):
    require(isinstance(practice,str) and practice.startswith("PR-") and
            type(version) is int,"invalid schedule/version input")
    snap=p65.archive_data(db,practice)
    require(snap["practice"][-1]==version,"schedule version CAS stale")
    require(not db.execute("SELECT 1 FROM p65_schedule_archive WHERE practice_id=?",
                           (practice,)).fetchone(),"schedule already archived")
    ledgers=snap["ledger"]
    require(bool(ledgers),"no schedule ledger row")
    require(all(r[1]!="opening" and r[8]!="confirmed" for r in ledgers),
            "opening or confirmed row prevents delete")
    require(not any(x[0]=="receipt_history_shadow" for x in snap["related"]),
            "legacy receipt history shadow needs review")
    lock=db.execute("SELECT deletion_pending FROM p64_match_lock WHERE practice_id=?",
                    (practice,)).fetchone()
    require(not lock or lock[0]==0,"match archive recovery pending")
    legacy_fk_hold(db,practice)
    ids={row[0] for row in ledgers}
    p70_workflow=phase70_workflow_snapshot(db,ids)
    anchor_rows=db.execute("""SELECT row_id,lifecycle,archive_operation_id
         FROM p69_ledger_anchor WHERE practice_id=? ORDER BY row_id""",
         (practice,)).fetchall()
    require({x[0] for x in anchor_rows}==ids and len(anchor_rows)==len(ids) and
            all(x[1]=="active" and x[2] is None for x in anchor_rows),
            "missing, stale or extra stable anchors")
    intents=[]
    events=[]
    replacements=[]
    manifest=[]
    for row in ledgers:
        i,e,r,m=receipt_chain(db,drive,row[0],row[12])
        intents.extend([(*entry,row[0]) for entry in i])
        events.extend(e)
        replacements.extend(r)
        manifest.extend(m)
    # Any confirmed row left downstream must keep precisely its old balance.
    old=p62.ledger_rows(db)
    kept=[r for r in old if r[0] not in ids]
    require(sum(r[1]=="opening" for r in kept)==1,"exactly one opening required")
    balance=None
    for row_id,kind,date,inc,exp,stored,status,revision in kept:
        if kind=="opening":
            require(balance is None,"opening must be first")
            balance=stored
        else:
            require(balance is not None,"opening not found")
            balance+=inc-exp
            if status=="confirmed":
                require(balance==stored,"deletion changes later confirmed balance")
        require(-(2**53-1)<=balance<=2**53-1,"unsafe integer balance")
    counts={"練習日程":1,"全体収支管理表":len(ledgers),
            "出欠回答":len(snap["attendance"]),"集金記録":len(snap["payment"]),
            "ビジター申請":len(snap["visitor"]),"現金確認記録":0,
            "試合セッション":len(snap["match"]),"試合版管理":0,
            "試合操作履歴":0,"閲覧リンク":0,
            "領収書参照":len(manifest),"領収書操作履歴":len(intents),
            "領収書イベント":len(events),"領収書置換履歴":len(replacements)}
    names={"cash":"現金確認記録","match_session":"試合セッション",
           "match_revision":"試合版管理","match_history":"試合操作履歴",
           "share_link":"閲覧リンク","visitor_request_shadow":"ビジター申請",
           "attendance_shadow":"出欠回答"}
    for kind,ident,info in snap["related"]:
        require(kind in names,"unexpected archive child domain")
        counts[names[kind]]=counts.get(names[kind],0)+1
    # Preimage is kept in D1 archive; external file contents are never copied.
    snap["approvedAStableReceipts"]={
        "anchors":anchor_rows,"intents":intents,
        "events":events,"replacements":replacements,"manifest":manifest}
    if p70_workflow is not None:
        snap["p70ReceiptWorkflowAudit"]=p70_workflow
    return snap,counts,manifest,ids

def preview(db,drive,actor,auth,practice,version):
    db.execute("BEGIN")
    try:
        p65.check_duty(db,actor,auth)
        _,counts,_,_=validate(db,drive,practice,version)
        db.execute("COMMIT")
        return {"practiceId":practice,"version":version,
                "canDelete":True,"read_only":True,"counts":counts}
    except Exception:
        db.execute("ROLLBACK")
        raise

def execute(db,drive,actor,auth,practice,version,op_id):
    require(isinstance(op_id,str) and len(op_id)>10,"operation ID required")
    db.execute("BEGIN IMMEDIATE")
    try:
        p65.check_duty(db,actor,auth)
        old=db.execute("""SELECT actor,operation,practice_id,expected_version,result_json
             FROM p65_operation_audit WHERE operation_id=?""",(op_id,)).fetchone()
        if old:
            require(tuple(old[:4])==(actor,"schedule.change/delete",practice,version),
                    "operation replay scope mismatch")
            ar=db.execute("""SELECT operation_id,snapshot_json,snapshot_sha256
                 FROM p65_schedule_archive WHERE practice_id=?""",(practice,)).fetchone()
            require(ar and ar[0]==op_id and digest(ar[1])==ar[2],
                    "replayed archive is corrupt")
            require_archive_manifest(db,ar[0],json.loads(ar[1]))
            db.execute("COMMIT")
            return {"reconciled_read_only":True,**json.loads(old[4])}
        snap,counts,manifest,ids=validate(db,drive,practice,version)
        raw=json_obj(snap)
        require(len(raw.encode("utf-8"))<=2000000,"archive too large")
        db.execute("""INSERT INTO p65_schedule_archive
           (practice_id,operation_id,actor,snapshot_json,snapshot_sha256,state)
           VALUES(?,?,?,?,?,'completed')""",
           (practice,op_id,actor,raw,digest(raw)))
        for row_id,receipt_op,alias,h in manifest:
            db.execute("""INSERT INTO p69_archive_receipt_manifest
               (archive_operation_id,anchor_row_id,receipt_op_id,file_alias,file_sha256)
               VALUES(?,?,?,?,?)""",(op_id,row_id,receipt_op,alias,h))
        for row_id in ids:
            updated=db.execute("""UPDATE p69_ledger_anchor
                 SET lifecycle='archived',archive_operation_id=?
                 WHERE row_id=? AND practice_id=?
                   AND lifecycle='active' AND archive_operation_id IS NULL""",
                 (op_id,row_id,practice)).rowcount
            require(updated==1,"stable anchor CAS changed")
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
            VALUES(?,?,'schedule.change/delete',?,?,?)""",
            (op_id,actor,practice,version,json_obj(result)))
        db.execute("COMMIT")
        return result
    except Exception:
        db.execute("ROLLBACK")
        raise

def require_archive_manifest(db,archive_op,snap):
    hist=snap.get("approvedAStableReceipts")
    require(isinstance(hist,dict),"archive lacks stable receipt history")
    actual=db.execute("""SELECT anchor_row_id,receipt_op_id,file_alias,file_sha256
         FROM p69_archive_receipt_manifest WHERE archive_operation_id=?
         ORDER BY anchor_row_id,receipt_op_id""",(archive_op,)).fetchall()
    expected=sorted(tuple(row) for row in hist.get("manifest",[]))
    require(actual==expected,"archive receipt manifest mismatch")
    anchors=hist.get("anchors",[])
    for row_id,_,_ in anchors:
        state=db.execute("""SELECT lifecycle,archive_operation_id
             FROM p69_ledger_anchor WHERE row_id=?""",(row_id,)).fetchone()
        require(state==("archived",archive_op),"archived anchor state changed")
        require(not db.execute("SELECT 1 FROM p62_ledger WHERE row_id=?",
                               (row_id,)).fetchone(),
                "archived financial row still operational")
    workflow=snap.get("p70ReceiptWorkflowAudit")
    if workflow is not None:
        ids={row[0] for row in anchors}
        current=phase70_workflow_snapshot(db,ids)
        require(json_obj(current)==json_obj(workflow),
                "archived Phase70 intent/stage audit differs")
    return len(actual)

def inspect_admin_read_only(db,actor,auth,practice):
    db.execute("BEGIN")
    try:
        p65.check_duty(db,actor,auth)
        role=db.execute("SELECT is_admin FROM members WHERE member_id=? AND active=1",
                        (actor,)).fetchone()
        require(role==(1,),"current admin required for archived PII")
        ar=db.execute("""SELECT operation_id,snapshot_json,snapshot_sha256
             FROM p65_schedule_archive WHERE practice_id=?""",(practice,)).fetchone()
        require(ar and digest(ar[1])==ar[2],"archived snapshot unavailable/corrupt")
        snap=json.loads(ar[1])
        n=require_archive_manifest(db,ar[0],snap)
        result={"practiceId":practice,"hashVerified":True,
                "receiptReferenceCount":n,
                "receiptEventCount":len(snap["approvedAStableReceipts"]["events"]),
                "ledgerRows":len(snap["ledger"]),
                "attendanceRows":len(snap["attendance"])}
        db.execute("COMMIT")
        return result
    except Exception:
        db.execute("ROLLBACK")
        raise
