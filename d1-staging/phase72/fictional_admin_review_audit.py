"""Phase72 completely synthetic immutable admin investigation decision log.

An audit is NOT an external upload retry, a claim reset, a privileged approval,
or an authorization to delete. Fake D1 is a SQLite file separate from fake
Drive's SQLite file. No real LINE/Drive/GAS/Cloudflare operations are present.
"""
import hashlib
import importlib.util
import json
import pathlib
import sqlite3

ROOT=pathlib.Path(__file__).resolve().parents[2]
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

p71=load("p72_parent_p71","d1-staging/phase71/fictional_admin_receipt_audit_readonly.py")
p70=p71.p70
p69=p71.p69
Denied=p71.Denied
require=p69.require

STATES=frozenset((
    "HOLD_NO_EXTERNAL_CLAIM","HOLD_EXTERNAL_UNKNOWN",
    "HOLD_EXTERNAL_UNAVAILABLE","HOLD_EXTERNAL_MISMATCH",
    "HOLD_INTERNAL_INTEGRITY","HOLD_LEDGER_CAS_OR_ARCHIVE",
    "VERIFIED_PENDING","VERIFIED_OBSERVED",
    "VERIFIED_ATTACHED","VERIFIED_ARCHIVED"
))

def canonical(value):
    return json.dumps(value,sort_keys=True,ensure_ascii=False,
                      separators=(",",":"),allow_nan=False)

def hash_of(value):
    return hashlib.sha256(canonical(value).encode("utf-8")).hexdigest()

def reviewer_epoch(db,actor,auth):
    p71.require_admin_read_only(db,actor,auth)
    require(isinstance(auth,tuple) and len(auth)==2,
            "verified session binding tuple required")
    row=db.execute("""SELECT f.revision,f.owner_scope_hmac
          FROM p51_authority_fence f JOIN members m
          ON m.member_id=f.member_id
          WHERE f.member_id=? AND m.active=1 AND m.is_admin=1
            AND f.status='active' AND f.p61_revocation_source='none'""",
          (actor,)).fetchone()
    require(row is not None,"current authority revision required")
    revision,scope=row
    # Synthetic session digest ONLY; production must use a server-side keyed
    # HMAC and isolate this value from public outputs.
    session_digest=hash_of(["p72-synthetic-session",actor,auth[0],auth[1],
                            revision,scope])
    return revision,session_digest

def fingerprint(db,drive,practice,row_id,receipt_op,observation):
    """Server-only observation digest; file bytes never persisted into event."""
    upload=p70.job(db,receipt_op)
    require(upload is not None and upload[0]==row_id,
            "unknown receipt operation")
    anchor=db.execute("""SELECT practice_id,lifecycle,archive_operation_id
        FROM p69_ledger_anchor WHERE row_id=?""",(row_id,)).fetchone()
    require(anchor is not None and anchor[0]==practice,
            "invalid practice/anchor scope")
    claim=db.execute("""SELECT actor,claimed_at FROM p70_external_upload_claim
         WHERE op_id=?""",(receipt_op,)).fetchone()
    stages=db.execute("""SELECT stage,actor,result_json
        FROM p70_stage_event WHERE op_id=? ORDER BY rowid""",
        (receipt_op,)).fetchall()
    ledger=db.execute("""SELECT kind,status,version,receipt_ref,
                         income_yen,expense_yen,balance_yen
                         FROM p62_ledger WHERE row_id=?""",
                         (row_id,)).fetchone()
    terminal=db.execute("""SELECT op_id,state,file_alias,file_sha256
        FROM p69_receipt_intent
        WHERE op_id=? AND ledger_anchor_id=?""",(receipt_op,row_id)).fetchone()
    if drive is None:
        external=["unavailable"]
    else:
        try:
            matched=drive.execute("""SELECT file_alias,op_id,parent_alias,acl_snapshot,
                     file_name,mime_type,file_sha,file_blob
                     FROM fake_drive WHERE op_id=? ORDER BY file_alias""",
                     (receipt_op,)).fetchall()
            external=[list(record[:7])+[
                hashlib.sha256(record[7]).hexdigest()
                if isinstance(record[7],bytes) else "invalid-nonbytes",
                len(record[7]) if isinstance(record[7],bytes) else -1
            ] for record in matched]
        except (sqlite3.Error,TypeError,ValueError):
            external=["unavailable"]
    return hash_of({
      "domain":"phase72-synthetic-server-observation-v1",
      "practice":practice,"row":row_id,"receipt_op":receipt_op,
      "upload":upload,"anchor":anchor,"claim":claim,
      "stages":stages,"ledger":ledger,"terminal":terminal,
      "external":external,"classification":observation
    })

def observation_in_tx(db,drive,reviewer,auth,practice,row_id,receipt_op):
    result=p71.inspect_unknown_receipt_read_only(
        db,drive,reviewer,auth,practice,row_id,receipt_op,_existing_tx=True)
    require(result["review_state"] in STATES,
            "unexpected external classification")
    require(not result["deletion_authorized"] and
            not result["upload_retry_authorized"] and
            not result["automatic_resume_authorized"],
            "read-only review cannot authorize mutations")
    evidence=fingerprint(db,drive,practice,row_id,receipt_op,result)
    return result,evidence

def review_preview(db,drive,reviewer,auth,practice,row_id,receipt_op):
    """No audit mutation. Token is a synthetic SHA, not an approval."""
    db.execute("BEGIN")
    try:
        reviewer_epoch(db,reviewer,auth)
        result,evidence=observation_in_tx(
            db,drive,reviewer,auth,practice,row_id,receipt_op)
        db.execute("COMMIT")
        return {"read_only":True,"review_state":result["review_state"],
                "evidence_sha256":evidence,"recording_authorized":False,
                "upload_retry_authorized":False,
                "deletion_authorized":False}
    except Exception:
        db.execute("ROLLBACK")
        raise

def record_review(db,drive,reviewer,auth,review_op,
                  practice,row_id,receipt_op,expected_evidence_sha256,
                  expected_state,*,_existing_tx=False):
    """Only a new immutable audit event is written in a single fake-D1 tx."""
    require(isinstance(review_op,str) and len(review_op)>10,
            "distinct immutable review operation ID required")
    require(isinstance(expected_evidence_sha256,str) and
            len(expected_evidence_sha256)==64 and expected_state in STATES,
            "prior read-only observation proof required")
    if _existing_tx:
        require(db.in_transaction,"Phase73 outer transaction required")
    else:
        db.execute("BEGIN IMMEDIATE")
    try:
        rev,binding=reviewer_epoch(db,reviewer,auth)
        observation,evidence=observation_in_tx(
            db,drive,reviewer,auth,practice,row_id,receipt_op)
        require(evidence==expected_evidence_sha256 and
                observation["review_state"]==expected_state,
                "observation stale: re-investigate; never permit retry")
        summary={
            "review_state":expected_state,
            "read_only":True,
            "external_claim_count":observation["external_claim_count"],
            "stage_count":observation["stage_count"],
            "server_proof_matches":observation["server_proof_matches"],
            "archive_verified":observation["archive_verified"],
            "deletion_authorized":False,
            "upload_retry_authorized":False,
            "automatic_resume_authorized":False
        }
        public=canonical(summary)
        event=[review_op,receipt_op,practice,row_id,reviewer,
               rev,binding,evidence,expected_state,public]
        event_hash=hash_of(["p72-immutable-review-event",*event])
        old=db.execute("""SELECT review_op_id,receipt_op_id,practice_id,
           anchor_row_id,reviewer_member_id,reviewer_fence_revision,
           session_binding_sha256,evidence_sha256,observation_state,
           observation_json,event_sha256 FROM p72_admin_review_event
           WHERE review_op_id=?""",(review_op,)).fetchone()
        if old:
            require(tuple(old[:10])==tuple(event) and old[10]==event_hash,
                    "review operation ID collision, reviewer/epoch or proof drift")
            if not _existing_tx:
                db.execute("COMMIT")
            return {**summary,"reconciled_read_only":True,
                    "recorded_new_event":False,"event_hash_verified":True}
        db.execute("""INSERT INTO p72_admin_review_event
           (review_op_id,receipt_op_id,practice_id,anchor_row_id,
            reviewer_member_id,reviewer_fence_revision,session_binding_sha256,
            evidence_sha256,observation_state,observation_json,event_sha256)
           VALUES(?,?,?,?,?,?,?,?,?,?,?)""",
           (*event,event_hash))
        if not _existing_tx:
            db.execute("COMMIT")
        return {**summary,"reconciled_read_only":False,
                "recorded_new_event":True,"event_hash_verified":True}
    except Exception:
        if not _existing_tx:
            db.execute("ROLLBACK")
        raise

def read_review_count(db,reviewer,auth,practice,row_id,receipt_op):
    """Current administrator only. No actor name/file ref/event raw content."""
    db.execute("BEGIN")
    try:
        reviewer_epoch(db,reviewer,auth)
        row=p70.job(db,receipt_op)
        anchor=db.execute("""SELECT practice_id FROM p69_ledger_anchor
                             WHERE row_id=?""",(row_id,)).fetchone()
        require(row and row[0]==row_id and anchor==(practice,),
                "no matching authorized review scope")
        entries=db.execute("""SELECT review_op_id,receipt_op_id,practice_id,
           anchor_row_id,reviewer_member_id,reviewer_fence_revision,
           session_binding_sha256,evidence_sha256,observation_state,
           observation_json,event_sha256 FROM p72_admin_review_event
           WHERE receipt_op_id=? AND anchor_row_id=? AND practice_id=?
           ORDER BY review_op_id""",(receipt_op,row_id,practice)).fetchall()
        for event in entries:
            require(event[10]==hash_of(["p72-immutable-review-event",*event[:10]]),
                    "immutable review event corruption")
            stored=json.loads(event[9])
            require(stored["review_state"]==event[8] and
                    stored["deletion_authorized"] is False and
                    stored["upload_retry_authorized"] is False and
                    stored["automatic_resume_authorized"] is False,
                    "review event permission mismatch")
        response={"read_only":True,"integrity_verified":True,
                  "review_count":len(entries),
                  "upload_retry_authorized":False,
                  "deletion_authorized":False}
        db.execute("COMMIT")
        return response
    except Exception:
        db.execute("ROLLBACK")
        raise
