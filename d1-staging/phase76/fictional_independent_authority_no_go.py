"""Phase76 OFFLINE ONLY: independent role separation and retention No-Go.

This models a fourth, fully fictional, separate authority/evidence SQLite DB.
No real identity provider, independent signer, WORM, recovery privilege, or
production credentials exist. It is deliberately incapable of authorizing a
restore, claim reset, external POST, PII read or evidence deletion.
"""
import hashlib
import importlib.util
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location(
    "p76_parent_phase75", ROOT / "d1-staging/phase75/fictional_composite_recovery_no_go.py"
)
p75 = importlib.util.module_from_spec(spec)
spec.loader.exec_module(p75)

class Denied(Exception):
    """Generic, non-enumerating synthetic policy refusal."""

def require(condition):
    if not condition:
        raise Denied("independent synthetic review denied")

EXPECTED_KINDS = ("review_event", "receipt_reference", "schedule_preimage")
PUBLIC_FAKE_ISSUER = "FICTIONAL_ONLY_NOT_A_REAL_ISSUER"

def _role(authority, subject, ticket, required_role, now):
    if not all(isinstance(x, str) and x for x in (subject, ticket)):
        raise Denied("independent synthetic review denied")
    person = authority.execute(
        """SELECT person_key,role,active,epoch,issuer
           FROM p76_principal WHERE subject_id=?""", (subject,)
    ).fetchone()
    session = authority.execute(
        """SELECT subject_id,epoch,expires_at,revoked
           FROM p76_session WHERE opaque_ticket=?""", (ticket,)
    ).fetchone()
    require(person is not None and session is not None)
    require(person[1] == required_role and person[2] == 1
            and person[4] == PUBLIC_FAKE_ISSUER)
    require(session[0] == subject and session[1] == person[3]
            and session[2] > now and session[3] == 0)
    return person[0]

def _check_evidence_and_retention(authority):
    rows = authority.execute(
        """SELECT seq,kind,fixture_digest,previous_link,chain_link,
                  retention_policy,delete_after,pii_view_policy
           FROM p76_evidence ORDER BY seq"""
    ).fetchall()
    require(len(rows) == len(EXPECTED_KINDS))
    previous = "FICTIONAL_GENESIS"
    for index, row in enumerate(rows, 1):
        seq, kind, digest, predecessor, chain, retention, delete_after, pii = row
        require(seq == index and kind == EXPECTED_KINDS[index - 1])
        require(predecessor == previous and len(digest) == 64)
        expected = hashlib.sha256(
            f"{seq}|{kind}|{digest}|{previous}".encode("ascii")
        ).hexdigest()
        require(chain == expected)
        require(retention == "UNDECIDED" and delete_after is None
                and pii == "DENY_PENDING_APPROVAL")
        previous = chain
    # No actual evidence authenticity can be derived from a public fixture MAC.
    return len(rows)

def inspect_separation_no_go(app, drive, worm, authority, admin, admin_auth,
                             practice, ledger_row, operation,
                             auditor_id, auditor_ticket,
                             operator_id, operator_ticket, *,
                             now=1000, self_claimed_auditor=False,
                             self_claimed_operator=False,
                             request_restore=False, request_pii=False,
                             request_purge=False):
    """A READ-ONLY training simulation, NEVER a real approval/restore API.

    Caller booleans are untrusted and intentionally have no effect. In actual
    deployment, 'now' must come from a trusted server clock; here it is fixture
    time only. Four SQLite stores do not share an atomic snapshot.
    """
    if authority is None or not isinstance(now, int) or now < 0:
        raise Denied("independent synthetic review denied")
    # The authority connection is deliberately separate from app/Drive/WORM.
    authority.execute("BEGIN")
    try:
        admin_binding = authority.execute(
            """SELECT person_key,role,active,issuer FROM p76_principal
               WHERE subject_id=?""", (admin,)
        ).fetchone()
        require(admin_binding is not None
                and admin_binding[1:] == ("admin_binding",1,PUBLIC_FAKE_ISSUER))
        auditor_person = _role(authority, auditor_id, auditor_ticket, "auditor", now)
        operator_person = _role(authority, operator_id, operator_ticket, "operator", now)
        require(len({admin_binding[0],auditor_person,operator_person}) == 3)
        require(len({admin,auditor_id,operator_id}) == 3)
        count = _check_evidence_and_retention(authority)
        # Current admin authentication, authorization fence, Phase75 composite
        # integrity and no-repost decisions remain delegated to parent.
        inherited = p75.offline_recovery_gate(
            app, drive, worm, admin, admin_auth, practice, ledger_row, operation,
            independent_auditor_attested=False,
            recovery_operator_attested=False
        )
        require(inherited["read_only"] and inherited["manual_review_required"])
        require(inherited["recovery_go_authorized"] is False)
        authority.execute("COMMIT")
    except Exception:
        authority.execute("ROLLBACK")
        raise
    return {
        **inherited,
        "review_state":"HOLD_INDEPENDENT_TRUST_AND_RETENTION_UNAPPROVED",
        "synthetic_role_separation_checked":True,
        "synthetic_evidence_class_count":count,
        "independent_auditor_verified":False,
        "independent_operator_verified":False,
        "production_worm_verified":False,
        "trusted_key_verified":False,
        "rpo_rto_approved":False,
        "retention_policy_approved":False,
        "pii_read_authorized":False,
        "evidence_purge_authorized":False,
        "external_claim_release_authorized":False,
        "recovery_go_authorized":False,
        "restore_authorized":False,
        "claim_reset_authorized":False,
        "upload_retry_authorized":False,
        "witness_retry_authorized":False,
        "automatic_resume_authorized":False,
        "deletion_authorized":False,
        "independent_attestation_accepted":False,
        "manual_review_required":True,
    }
