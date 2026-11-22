"""Phase75 OFFLINE ONLY: three-system composite incident triage, NEVER recovery.

This read-only gate is not a recovery authorization. No independent auditor,
real WORM, trusted signing key, real Drive, or production environment exists.
"""
import importlib.util
import pathlib
import sqlite3

ROOT=pathlib.Path(__file__).resolve().parents[2]
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    obj=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj

p74=load("p75_parent_p74","d1-staging/phase74/fictional_worm_restore_guard.py")
p73=p74.p73
p72=p74.p72
p71=p72.p71
require=p74.require
Denied=p74.Denied

def inspect_incident_read_only(app,drive,worm,admin,auth,practice,row_id,receipt_op):
    """A single app READ tx, two independent external snapshots (not atomic).

    A claimed upload with a missing fake Drive file is never safe to retry.
    An aligned fake WORM is not real independent proof. The response is safe
    metadata only, never actor, file alias, source digest or operation ID.
    """
    app.execute("BEGIN")
    try:
        p72.reviewer_epoch(app,admin,auth)
        p73.ensure_scope(app,receipt_op,practice,row_id)
        internal=p74._evaluate(app,worm,receipt_op)
        receipt=p71.inspect_unknown_receipt_read_only(
            app,drive,admin,auth,practice,row_id,receipt_op,_existing_tx=True)
        claim=app.execute("""SELECT 1 FROM p70_external_upload_claim
                             WHERE op_id=?""",(receipt_op,)).fetchone()
        attempt=app.execute("""SELECT COUNT(*) FROM p74_witness_attempt
                               WHERE receipt_op_id=?""",(receipt_op,)).fetchone()[0]
        app.execute("COMMIT")
        evidence_state=receipt["review_state"]
        witness_state=internal["review_state"]
        if witness_state=="ALIGNED_VERIFIED" and evidence_state.startswith("VERIFIED_"):
            state="HOLD_REAL_ATTESTATION_NOT_AVAILABLE"
        elif witness_state=="ALIGNED_VERIFIED":
            state="HOLD_DRIVE_OR_RECEIPT_UNCERTAIN"
        elif witness_state=="EMPTY_VERIFIED" and evidence_state=="HOLD_NO_EXTERNAL_CLAIM":
            state="HOLD_NO_EXTERNAL_CLAIM"
        else:
            state="HOLD_COMPOSITE_EVIDENCE_OR_RESTORE"
        return {
            "read_only":True,
            "review_state":state,
            "witness_state":witness_state,
            "receipt_state":evidence_state,
            "review_count":internal["review_count"],
            "witness_count":internal["witness_count"],
            "external_upload_claimed":claim is not None,
            "witness_attempt_count":attempt,
            "independent_auditor_verified":False,
            "trusted_key_verified":False,
            "production_worm_verified":False,
            "recovery_go_authorized":False,
            "restore_authorized":False,
            "claim_reset_authorized":False,
            "upload_retry_authorized":False,
            "witness_retry_authorized":False,
            "automatic_resume_authorized":False,
            "deletion_authorized":False
        }
    except Exception:
        app.execute("ROLLBACK")
        raise

def offline_recovery_gate(app,drive,worm,admin,auth,practice,row_id,receipt_op,
                          *,independent_auditor_attested=False,
                          recovery_operator_attested=False):
    """Attestation flags cannot bypass missing real independent proof.

    Deliberately no write API, no replay/restore/claim-reset endpoint.
    """
    result=inspect_incident_read_only(app,drive,worm,admin,auth,practice,row_id,receipt_op)
    # Even caller-provided "approved" flags are untrusted. No way to GO.
    return {**result,"manual_review_required":True,
            "recovery_go_authorized":False,
            "independent_attestation_accepted":False}
