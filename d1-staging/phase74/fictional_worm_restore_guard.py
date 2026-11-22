"""Phase74 OFFLINE ONLY: app D1, fake Drive and independent fake WORM SQLite.

There is NO cross-database transaction. A durable app-side ONE-TIME witness
claim is inserted BEFORE the fake WORM write. If WORM result is ambiguous,
NEVER automatically reinsert the anchor (same rule as Phase70 upload claim).
The fixture HMAC key from Phase73 is public, NOT a production secret.
"""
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

p73=load("p74_parent_p73","d1-staging/phase73/fictional_review_hmac_chain.py")
p72=p73.p72
require=p73.require
Denied=p73.Denied
ANCHOR_GENESIS="phase74-independent-fixture-worm-genesis-v1"
ANCHOR_LINK="phase74-independent-fixture-worm-link-v1"
_ALLOWED_WRITE_STATES=frozenset(("EMPTY_VERIFIED","ALIGNED_VERIFIED"))

def anchor_genesis(op):
    return p73.mac([ANCHOR_GENESIS,op])

def anchor_digest(op,seq,link_mac,previous):
    return p73.mac([ANCHOR_LINK,op,seq,link_mac,previous])

def _rows(worm,op):
    if worm is None:
        return None
    return worm.execute("""SELECT seq,link_mac,previous_anchor_mac,anchor_mac
        FROM p74_worm_anchor WHERE receipt_op_id=? ORDER BY seq""",(op,)).fetchall()

def _evaluate(app,worm,op):
    """Call only after current-admin + exact receipt scope check in app tx."""
    try:
        validated=p73.verify_chain_tx(app,op)
        local_count=validated["review_count"]
        links=app.execute("""SELECT seq,link_mac FROM p73_review_link
            WHERE receipt_op_id=? ORDER BY seq""",(op,)).fetchall()
        enrolled=app.execute("""SELECT genesis_mac FROM p74_enrollment
            WHERE receipt_op_id=?""",(op,)).fetchone()
        attempts=app.execute("""SELECT seq,link_mac
            FROM p74_witness_attempt WHERE receipt_op_id=? ORDER BY seq""",
            (op,)).fetchall()
    except (Denied,sqlite3.Error,TypeError,ValueError,KeyError,json.JSONDecodeError):
        return {"review_state":"HOLD_APP_CHAIN_INTEGRITY","review_count":0,
                "witness_count":0}
    try:
        witnesses=_rows(worm,op)
    except (sqlite3.Error,ValueError,TypeError):
        witnesses=None
    if witnesses is None:
        return {"review_state":"HOLD_WORM_UNAVAILABLE",
                "review_count":local_count,"witness_count":0}
    remote_count=len(witnesses)
    ans={"review_count":local_count,"witness_count":remote_count}
    if enrolled is None:
        ans["review_state"]=("HOLD_LEGACY_OR_RESTORED_APP"
                             if local_count or remote_count else "EMPTY_VERIFIED")
        return ans
    if enrolled!=(anchor_genesis(op),):
        return {**ans,"review_state":"HOLD_APP_CHAIN_INTEGRITY"}
    # Validate fake WORM's independent order, MAC prefix and local receipt links.
    prev=anchor_genesis(op)
    for i,row in enumerate(witnesses,1):
        seq,link,prior,tag=row
        if (seq!=i or prior!=prev or
                tag!=anchor_digest(op,i,link,prior)):
            return {**ans,"review_state":"HOLD_WORM_INTEGRITY"}
        if i<=local_count and links[i-1]!=(i,link):
            return {**ans,"review_state":"HOLD_DIVERGED"}
        prev=tag
    # If the independent witness is AHEAD, the app may have been restored
    # to an older snapshot; missing local claims are a symptom of rollback.
    if remote_count>local_count:
        return {**ans,"review_state":"HOLD_RESTORED_APP"}
    # A fake WORM anchor MUST have had an app-side durable one-time claim.
    if len(attempts)<remote_count:
        return {**ans,"review_state":"HOLD_CLAIM_INTEGRITY"}
    for i,item in enumerate(attempts,1):
        if item[0]!=i or i>local_count or links[i-1]!=item:
            return {**ans,"review_state":"HOLD_CLAIM_INTEGRITY"}
        if i<=remote_count and witnesses[i-1][1]!=item[1]:
            return {**ans,"review_state":"HOLD_DIVERGED"}
    if remote_count>local_count:
        return {**ans,"review_state":"HOLD_RESTORED_APP"}
    if remote_count==local_count:
        if len(attempts)!=remote_count:
            return {**ans,"review_state":"HOLD_CLAIM_INTEGRITY"}
        return {**ans,"review_state":"ALIGNED_VERIFIED" if local_count else "EMPTY_VERIFIED"}
    if local_count==remote_count+1:
        if len(attempts)==remote_count:
            return {**ans,"review_state":"HOLD_UNCLAIMED_TAIL"}
        if len(attempts)==local_count:
            return {**ans,"review_state":"HOLD_ANCHOR_OUTCOME_UNKNOWN"}
    return {**ans,"review_state":"HOLD_GAP_OR_RESTORED_WORM"}

def _public(result):
    return {**result,"read_only":True,
            "upload_retry_authorized":False,
            "witness_retry_authorized":False,
            "automatic_resume_authorized":False,
            "deletion_authorized":False}

def inspect_read_only(app,worm,reviewer,auth,practice,row_id,receipt_op):
    app.execute("BEGIN")
    try:
        p72.reviewer_epoch(app,reviewer,auth)
        p73.ensure_scope(app,receipt_op,practice,row_id)
        response=_public(_evaluate(app,worm,receipt_op))
        app.execute("COMMIT")
        return response
    except Exception:
        app.execute("ROLLBACK")
        raise

def enroll_new_receipt_only(app,worm,reviewer,auth,practice,row_id,receipt_op):
    """No backdated attestation of Phase73-only or Phase72-only events."""
    app.execute("BEGIN IMMEDIATE")
    try:
        p72.reviewer_epoch(app,reviewer,auth)
        p73.ensure_scope(app,receipt_op,practice,row_id)
        result=_evaluate(app,worm,receipt_op)
        existing=app.execute("""SELECT 1 FROM p74_enrollment
                                 WHERE receipt_op_id=?""",(receipt_op,)).fetchone()
        if existing:
            # Future valid reviews reuse the already enrolled scope, NEVER
            # re-enroll or backdate an existing authenticated chain.
            require(result["review_state"] in ("EMPTY_VERIFIED","ALIGNED_VERIFIED"),
                    "existing witness is ambiguous or unaligned")
        else:
            require(result["review_state"]=="EMPTY_VERIFIED",
                    "cannot backdate nonempty, unavailable or invalid history")
            app.execute("""INSERT INTO p74_enrollment
                (receipt_op_id,genesis_mac) VALUES(?,?)""",
                (receipt_op,anchor_genesis(receipt_op)))
        app.execute("COMMIT")
        return _public(result)
    except Exception:
        app.execute("ROLLBACK")
        raise

def witness_unclaimed_tail_once(app,worm,reviewer,auth,practice,row_id,receipt_op,
                                *,simulate_response_lost=False,
                                simulate_no_external_write=False):
    """One durable app claim FIRST; one separate fake WORM INSERT; NEVER retry."""
    app.execute("BEGIN IMMEDIATE")
    try:
        p72.reviewer_epoch(app,reviewer,auth)
        p73.ensure_scope(app,receipt_op,practice,row_id)
        status=_evaluate(app,worm,receipt_op)
        require(status["review_state"]=="HOLD_UNCLAIMED_TAIL",
                "only one unclaimed fresh tail is eligible for FIRST witness attempt")
        seq=status["review_count"]
        link=app.execute("""SELECT link_mac FROM p73_review_link
             WHERE receipt_op_id=? AND seq=?""",(receipt_op,seq)).fetchone()
        require(link is not None,"latest link missing")
        app.execute("""INSERT INTO p74_witness_attempt
             (receipt_op_id,seq,link_mac,actor_member_id)
             VALUES(?,?,?,?)""",(receipt_op,seq,link[0],reviewer))
        app.execute("COMMIT")   # This claim must persist before any external call.
    except Exception:
        app.execute("ROLLBACK")
        raise
    if simulate_no_external_write:
        raise Denied("fake witness result unavailable after one durable claim")
    previous=(anchor_genesis(receipt_op) if seq==1 else
              worm.execute("""SELECT anchor_mac FROM p74_worm_anchor
                  WHERE receipt_op_id=? AND seq=?""",
                  (receipt_op,seq-1)).fetchone()[0])
    tag=anchor_digest(receipt_op,seq,link[0],previous)
    try:
        worm.execute("""INSERT INTO p74_worm_anchor
            (receipt_op_id,seq,link_mac,previous_anchor_mac,anchor_mac)
            VALUES(?,?,?,?,?)""",
            (receipt_op,seq,link[0],previous,tag))
    except sqlite3.Error as exc:
        raise Denied("fake witness result unknown: read-only reconcile; no re-POST") from exc
    if simulate_response_lost:
        raise Denied("fake witness response lost after commit: never re-POST")
    return _public({"review_state":"ALIGNED_VERIFIED",
                    "review_count":seq,"witness_count":seq})

def append_review_and_first_witness(app,drive,worm,reviewer,auth,review_op,
                                    practice,row_id,receipt_op,
                                    expected_evidence_sha256,expected_state,
                                    *,simulate_response_lost=False,
                                    simulate_no_external_write=False):
    """The TWO commits cannot be atomic; missing external proof = HOLD."""
    enroll_new_receipt_only(app,worm,reviewer,auth,practice,row_id,receipt_op)
    status=inspect_read_only(app,worm,reviewer,auth,practice,row_id,receipt_op)
    require(status["review_state"] in _ALLOWED_WRITE_STATES,
            "new review blocked by unresolved or divergent external witness")
    added=p73.record_chained_review(
        app,drive,reviewer,auth,review_op,practice,row_id,receipt_op,
        expected_evidence_sha256,expected_state)
    if not added["recorded_new_review"]:
        require(inspect_read_only(app,worm,reviewer,auth,
                                 practice,row_id,receipt_op)["review_state"]=="ALIGNED_VERIFIED",
                "replay requires external witness already aligned")
        return _public({"review_state":"ALIGNED_VERIFIED",
                        "recorded_new_review":False,
                        "reconciled_read_only":True})
    return {**witness_unclaimed_tail_once(
        app,worm,reviewer,auth,practice,row_id,receipt_op,
        simulate_response_lost=simulate_response_lost,
        simulate_no_external_write=simulate_no_external_write),
        "recorded_new_review":True}
