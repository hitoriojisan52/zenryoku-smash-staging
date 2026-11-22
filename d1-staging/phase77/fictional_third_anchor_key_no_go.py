"""Phase77 OFFLINE ONLY: independent fifth fake anchor and fake key lifecycle.

READ ONLY. No actual signing operation, KMS, external WORM, recovery grant,
claim reset, second upload, trusted identity, RPO/RTO or deployment.
"""
import hashlib
import importlib.util
import pathlib
import sqlite3

ROOT=pathlib.Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location(
    "p77_parent_p76",ROOT/"d1-staging/phase76/fictional_independent_authority_no_go.py")
p76=importlib.util.module_from_spec(spec)
spec.loader.exec_module(p76)

FAKE_GENESIS="P77_PUBLIC_NON_TRUSTED_ROOT"

def fake_link(seq,worm_mac,epoch,observed_at,previous):
    return hashlib.sha256(
        f"{seq}|{worm_mac}|{epoch}|{observed_at}|{previous}".encode("ascii")
    ).hexdigest()

def read_fake_anchor_status(anchor,worm,op):
    """Verify a fifth fake store's monotonic references, not authenticity."""
    if anchor is None:
        return "HOLD_THIRD_ANCHOR_UNAVAILABLE",0,None
    anchor.execute("BEGIN")
    try:
        items=anchor.execute(
            """SELECT seq,worm_mac,key_epoch,observed_at,previous_link,link
               FROM p77_anchor_event WHERE receipt_scope=? ORDER BY seq""",(op,)
        ).fetchall()
        keys=anchor.execute(
            """SELECT epoch,key_state,starts_at,retired_at,compromised
               FROM p77_key_epoch ORDER BY epoch"""
        ).fetchall()
        prior=FAKE_GENESIS
        status="FAKE_CHAIN_PREFIX_VALID"
        if not items:
            status="HOLD_THIRD_ANCHOR_ABSENT"
        for seq,row in enumerate(items,1):
            n,mac,epoch,t,previous,link=row
            key=next((k for k in keys if k[0]==epoch),None)
            if (n!=seq or len(mac)!=64 or previous!=prior or
                link!=fake_link(n,mac,epoch,t,previous)):
                status="HOLD_THIRD_ANCHOR_TAMPERED";break
            if (key is None or key[4]!=0 or key[1] not in ("active","retired") or
                t<key[2] or (key[3] is not None and t>=key[3]) or
                (seq>1 and epoch<items[seq-2][2])):
                status="HOLD_FAKE_KEY_REVOKED_OR_REUSED";break
            prior=link
        anchor.execute("COMMIT")
    except Exception:
        anchor.execute("ROLLBACK")
        return "HOLD_THIRD_ANCHOR_UNAVAILABLE",0,None
    if status!="FAKE_CHAIN_PREFIX_VALID":
        return status,len(items),None
    if worm is None:
        return "HOLD_FAKE_WORM_UNAVAILABLE",len(items),None
    try:
        witnessed=worm.execute(
            """SELECT seq,anchor_mac FROM p74_worm_anchor
               WHERE receipt_op_id=? ORDER BY seq""",(op,)
        ).fetchall()
    except sqlite3.Error:
        return "HOLD_FAKE_WORM_UNAVAILABLE",len(items),None
    # Compare only in a simulated non-atomic, read-only cross-store observation.
    if len(witnessed)<len(items):
        return "HOLD_APP_WORM_MAY_BOTH_BE_ROLLED_BACK",len(items),len(witnessed)
    if len(witnessed)>len(items):
        return "HOLD_THIRD_ANCHOR_LAG_OR_UNCERTAIN",len(items),len(witnessed)
    for e,w in zip(items,witnessed):
        if e[0]!=w[0] or e[1]!=w[1]:
            return "HOLD_ANCHOR_WORM_DIVERGED",len(items),len(witnessed)
    return "HOLD_FAKE_ANCHOR_ALIGNED_BUT_NOT_TRUSTED",len(items),len(witnessed)

def inspect_third_anchor_no_go(app,drive,worm,authority,anchor,
                               admin,auth,practice,row,operation,
                               auditor_id,auditor_ticket,operator_id,operator_ticket,
                               *,now=1000,self_claimed_approved=False,
                               request_restore=False,request_claim_reset=False):
    """Never promotes synthetic credentials or an aligned fake anchor to GO."""
    parent=p76.inspect_separation_no_go(
        app,drive,worm,authority,admin,auth,practice,row,operation,
        auditor_id,auditor_ticket,operator_id,operator_ticket,now=now,
        self_claimed_auditor=self_claimed_approved,
        self_claimed_operator=self_claimed_approved,
        request_restore=request_restore)
    anchor_state,anchor_count,worm_count=read_fake_anchor_status(anchor,worm,operation)
    return {
        **parent,
        "review_state":anchor_state,
        "synthetic_anchor_count":anchor_count,
        "synthetic_worm_count_observed":worm_count,
        "independent_trusted_root_verified":False,
        "real_signing_keys_verified":False,
        "key_rotation_approved":False,
        "recovery_two_person_approval_verified":False,
        "retention_policy_approved":False,
        "rpo_rto_approved":False,
        "recovery_go_authorized":False,
        "restore_authorized":False,
        "claim_reset_authorized":False,
        "external_claim_release_authorized":False,
        "upload_retry_authorized":False,
        "witness_retry_authorized":False,
        "automatic_resume_authorized":False,
        "deletion_authorized":False,
        "evidence_purge_authorized":False,
        "pii_read_authorized":False,
        "manual_review_required":True,
        "read_only":True,
    }
