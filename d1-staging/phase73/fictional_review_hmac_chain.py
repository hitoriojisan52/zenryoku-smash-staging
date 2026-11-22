"""Phase73 synthetic-only append-only review-chain / CURRENT ADMIN inspection.

WARNING: THE HMAC KEY BELOW IS PUBLIC FIXTURE MATERIAL. It provides negative
tests and domain separation, NOT real authentication or DB-admin protection.
Do not deploy to Cloudflare, use real secrets, or connect real Drive/LINE/GAS.
No old p72 rows are silently rewritten/backfilled into the new chain.
"""
import hashlib
import hmac
import importlib.util
import json
import pathlib

ROOT=pathlib.Path(__file__).resolve().parents[2]
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    obj=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj

p72=load("p73_parent_p72","d1-staging/phase72/fictional_admin_review_audit.py")
require=p72.require
Denied=p72.Denied
# Deliberately non-secret; independent real HMAC key management is No-Go.
TEST_ONLY_PUBLIC_HMAC_KEY=b"PHASE73-PUBLIC-TEST-KEY-NOT-DEPLOYABLE-20261122"
GENESIS_DOMAIN="phase73-fake-genesis-v1"
LINK_DOMAIN="phase73-fake-link-v1"

def mac(items):
    value=p72.canonical(items).encode("utf-8")
    return hmac.new(TEST_ONLY_PUBLIC_HMAC_KEY,value,hashlib.sha256).hexdigest()

def ensure_scope(db,receipt_op,practice,row_id):
    upload=p72.p70.job(db,receipt_op)
    anchor=db.execute("""SELECT practice_id FROM p69_ledger_anchor
                         WHERE row_id=?""",(row_id,)).fetchone()
    require(upload and upload[0]==row_id and anchor==(practice,),
            "unknown authorized receipt operation/target")

def review_rows(db,receipt_op):
    return db.execute("""SELECT rowid,review_op_id,receipt_op_id,practice_id,
        anchor_row_id,reviewer_member_id,reviewer_fence_revision,
        session_binding_sha256,evidence_sha256,observation_state,
        observation_json,event_sha256 FROM p72_admin_review_event
        WHERE receipt_op_id=? ORDER BY rowid""",(receipt_op,)).fetchall()

def verify_chain_tx(db,receipt_op):
    """FAIL CLOSED: no missing/orphan/modified/reordered p72 or p73 event."""
    head=db.execute("""SELECT last_seq,genesis_mac,last_mac
                       FROM p73_review_head WHERE receipt_op_id=?""",
                    (receipt_op,)).fetchone()
    source=review_rows(db,receipt_op)
    if head is None:
        require(not source,"Phase72 history has no witnessed Phase73 chain")
        require(not db.execute("""SELECT 1 FROM p73_review_link
                                  WHERE receipt_op_id=?""",
                               (receipt_op,)).fetchone(),"orphan chain links")
        return {"review_count":0,"initialized":False}
    last_seq,genesis,last_mac=head
    require(genesis==mac([GENESIS_DOMAIN,receipt_op]),
            "fake chain genesis MAC mismatch")
    links=db.execute("""SELECT seq,review_op_id,event_rowid,
        review_event_sha256,previous_mac,link_mac
        FROM p73_review_link WHERE receipt_op_id=? ORDER BY seq""",
        (receipt_op,)).fetchall()
    require(len(links)==len(source)==last_seq,
            "missing or surplus immutable review records or chain links")
    previous=genesis
    last_rowid=0
    for i,(original,link) in enumerate(zip(source,links),start=1):
        event_rowid,*event=original
        seq,review_id,link_rowid,event_sha,prev_mac,tag=link
        require(seq==i and review_id==event[0] and
                event[1]==receipt_op and link_rowid==event_rowid and
                event_rowid>last_rowid,"broken immutable review chronological order")
        last_rowid=event_rowid
        computed=p72.hash_of(["p72-immutable-review-event",*event[:-1]])
        require(event[-1]==computed and event_sha==computed,
                "Phase72 immutable event hash mismatch")
        summary=json.loads(event[9])
        require(summary["review_state"]==event[8] and
                summary["deletion_authorized"] is False and
                summary["upload_retry_authorized"] is False and
                summary["automatic_resume_authorized"] is False,
                "audit is not permission to act")
        calculated=mac([LINK_DOMAIN,receipt_op,i,review_id,
                        event_rowid,event_sha,previous])
        require(prev_mac==previous and
                hmac.compare_digest(tag,calculated),
                "Phase73 HMAC chain link mismatch")
        previous=tag
    require(hmac.compare_digest(last_mac,previous),
            "Phase73 immutable chain head mismatch")
    return {"review_count":last_seq,"initialized":True}

def _initialize_new_chain(db,receipt_op):
    # Historical Phase72 events without p73 cannot silently acquire retroactive
    # integrity proof. Keep original rows and demand an explicit separate design.
    require(not review_rows(db,receipt_op),
            "historical Phase72-only events need separate witnessed baseline")
    genesis=mac([GENESIS_DOMAIN,receipt_op])
    db.execute("""INSERT INTO p73_review_head
       (receipt_op_id,last_seq,genesis_mac,last_mac)
       VALUES(?,0,?,?)""",(receipt_op,genesis,genesis))
    return genesis

def record_chained_review(db,drive,reviewer,auth,review_op,practice,row_id,
                          receipt_op,expected_evidence_sha256,expected_state):
    """Atomic p72 event and p73 link/head; no external writes or action permit."""
    db.execute("BEGIN IMMEDIATE")
    try:
        p72.reviewer_epoch(db,reviewer,auth)
        ensure_scope(db,receipt_op,practice,row_id)
        head=db.execute("""SELECT last_seq,genesis_mac,last_mac
                 FROM p73_review_head WHERE receipt_op_id=?""",
                 (receipt_op,)).fetchone()
        if head is None:
            _initialize_new_chain(db,receipt_op)
            head=db.execute("""SELECT last_seq,genesis_mac,last_mac
                     FROM p73_review_head WHERE receipt_op_id=?""",
                     (receipt_op,)).fetchone()
        verify_chain_tx(db,receipt_op)
        outcome=p72.record_review(
            db,drive,reviewer,auth,review_op,practice,row_id,receipt_op,
            expected_evidence_sha256,expected_state,_existing_tx=True)
        if not outcome["recorded_new_event"]:
            # Replays must match the original append and have a valid link.
            link=db.execute("""SELECT seq FROM p73_review_link
                 WHERE receipt_op_id=? AND review_op_id=?""",
                 (receipt_op,review_op)).fetchone()
            require(link is not None,
                    "replayed Phase72 review has no historical chain link")
            verify_chain_tx(db,receipt_op)
            db.execute("COMMIT")
            return {**_public(outcome),"recorded_new_review":False,
                    "reconciled_read_only":True}
        record=db.execute("""SELECT rowid,review_op_id,receipt_op_id,
             practice_id,anchor_row_id,reviewer_member_id,
             reviewer_fence_revision,session_binding_sha256,
             evidence_sha256,observation_state,observation_json,
             event_sha256 FROM p72_admin_review_event WHERE review_op_id=?""",
             (review_op,)).fetchone()
        require(record is not None and record[2]==receipt_op,
                "new Phase72 record missing")
        event_rowid=record[0]
        event_hash=record[-1]
        next_seq=head[0]+1
        link_mac=mac([LINK_DOMAIN,receipt_op,next_seq,review_op,
                      event_rowid,event_hash,head[2]])
        db.execute("""INSERT INTO p73_review_link
         (receipt_op_id,seq,review_op_id,event_rowid,
          review_event_sha256,previous_mac,link_mac)
         VALUES(?,?,?,?,?,?,?)""",
         (receipt_op,next_seq,review_op,event_rowid,event_hash,
          head[2],link_mac))
        written=db.execute("""UPDATE p73_review_head
           SET last_seq=?,last_mac=?
           WHERE receipt_op_id=? AND last_seq=? AND last_mac=?""",
           (next_seq,link_mac,receipt_op,head[0],head[2])).rowcount
        require(written==1,"phase73 chain head CAS conflict")
        after=verify_chain_tx(db,receipt_op)
        require(after["review_count"]==next_seq,"audit chain failed atomic append")
        db.execute("COMMIT")
        return {**_public(outcome),"recorded_new_review":True,
                "reconciled_read_only":False}
    except Exception:
        db.execute("ROLLBACK")
        raise

def _public(result):
    return {"read_only":True,
            "review_state":result["review_state"],
            "deletion_authorized":False,
            "upload_retry_authorized":False,
            "automatic_resume_authorized":False,
            "integrity_verified":True}

def verify_current_admin_read_only(db,reviewer,auth,practice,row_id,receipt_op):
    db.execute("BEGIN")
    try:
        p72.reviewer_epoch(db,reviewer,auth)
        ensure_scope(db,receipt_op,practice,row_id)
        result=verify_chain_tx(db,receipt_op)
        db.execute("COMMIT")
        return {**result,"read_only":True,"integrity_verified":True,
                "upload_retry_authorized":False,
                "deletion_authorized":False}
    except Exception:
        db.execute("ROLLBACK")
        raise
