"""Phase71 OFFLINE ONLY: current-admin read-only external receipt investigation.

Entirely synthetic app SQLite + separate synthetic Drive SQLite. This never
retries an upload, removes a claim, mutates ACL, opens a public URL, or changes
any D1/Worker/LINE/GAS system. Read-only classification is NOT authorization
to observe/attach/delete/retry: existing Phase70 CAS paths stay separate.
"""
import hashlib
import importlib.util
import json
import pathlib
import sqlite3

ROOT=pathlib.Path(__file__).resolve().parents[2]

def load(name,rel):
    spec=importlib.util.spec_from_file_location(name,ROOT/rel)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

p70=load("phase71_parent_p70","d1-staging/phase70/fictional_upload_cas.py")
p69=p70.p69
Denied=p69.Denied

def require_admin_read_only(app,admin,auth):
    # Same actual instant of session/fence and role inspection, NOT past admin
    # status or merely a current-duty membership.
    p70.session(app,admin,auth)
    role=app.execute("""SELECT m.is_admin FROM members m
        WHERE m.member_id=? AND m.active=1""",(admin,)).fetchone()
    p69.require(role==(1,),"current admin session/fence required")

def _count(app,sql,arg):
    return app.execute(sql,(arg,)).fetchone()[0]

def inspect_unknown_receipt_read_only(app,drive,admin,auth,
                                      practice_id,ledger_row_id,operation_id,
                                      *,_existing_tx=False):
    """Opaque status only. Never returns actor/Drive alias/name/bytes/URL."""
    p69.require(all(isinstance(x,str) and x for x in
                 (practice_id,ledger_row_id,operation_id)),
                 "non-empty exact target/op required")
    # Phase72 may reuse this exact classifier inside a BEGIN IMMEDIATE audit
    # transaction; never open a second transaction or commit the caller's tx.
    if _existing_tx:
        p69.require(app.in_transaction,"existing D1 audit transaction required")
    else:
        app.execute("BEGIN")            # Legacy Phase71 standalone READ ONLY
    try:
        require_admin_read_only(app,admin,auth)
        row=p70.job(app,operation_id)
        anchor=app.execute("""SELECT practice_id,lifecycle,archive_operation_id
           FROM p69_ledger_anchor WHERE row_id=?""",
           (ledger_row_id,)).fetchone()
        # Generic error: do not enumerate foreign/unknown op or target.
        p69.require(row is not None and row[0]==ledger_row_id and
                    anchor is not None and anchor[0]==practice_id,
                    "no matching authorized operation and schedule")
        actor=row[1]
        state=row[8]
        alias=row[9]
        stage=app.execute("""SELECT stage,actor FROM p70_stage_event
           WHERE op_id=? ORDER BY rowid""",(operation_id,)).fetchall()
        claim=app.execute("""SELECT actor FROM p70_external_upload_claim
           WHERE op_id=?""",(operation_id,)).fetchone()
        events_expected={"pending":["prepare"],
                         "observed":["prepare","observe"],
                         "attached":["prepare","observe","attach"]}
        audit_ok=(state in events_expected and
                  [x[0] for x in stage]==events_expected.get(state,[]) and
                  all(x[1]==actor for x in stage) and
                  (claim is None or claim==(actor,)) and
                  row[10]=={"pending":1,"observed":2,"attached":3}.get(state) and
                  ((state=="pending" and alias is None) or
                   (state in ("observed","attached") and
                    alias==p70.external_alias(operation_id))))
        verdict="HOLD_INTERNAL_INTEGRITY"
        proof_ok=False
        archive_ok=False
        if audit_ok:
            if claim is None:
                verdict="HOLD_NO_EXTERNAL_CLAIM"
            elif drive is None:
                verdict="HOLD_EXTERNAL_UNAVAILABLE"
            else:
                try:
                    # A separate simulated external system. Read-only only:
                    # absence is AMBIGUOUS after claim, never permission to POST.
                    known=drive.execute("""SELECT 1 FROM fake_drive
                        WHERE op_id=? AND file_alias=?""",
                        (operation_id,p70.external_alias(operation_id))).fetchone()
                    if known is None:
                        verdict="HOLD_EXTERNAL_UNKNOWN"
                    else:
                        try:
                            p70.check_external(app,drive,row,operation_id)
                            proof_ok=True
                        except (p69.Denied,p70.Denied,sqlite3.Error,TypeError,ValueError):
                            verdict="HOLD_EXTERNAL_MISMATCH"
                except (sqlite3.Error,TypeError,ValueError):
                    verdict="HOLD_EXTERNAL_UNAVAILABLE"

        if proof_ok:
            try:
                active=anchor[1]=="active"
                original=app.execute("""SELECT version,status,receipt_ref
                   FROM p62_ledger WHERE row_id=?""",
                   (ledger_row_id,)).fetchone()
                if state in ("pending","observed"):
                    if not active or not original or original[0]!=row[2] or original[1]!="open":
                        verdict="HOLD_LEDGER_CAS_OR_ARCHIVE"
                    else:
                        verdict="VERIFIED_PENDING" if state=="pending" else "VERIFIED_OBSERVED"
                elif state=="attached":
                    terminal=app.execute("""SELECT state,file_alias,file_sha256
                       FROM p69_receipt_intent WHERE op_id=? AND ledger_anchor_id=?""",
                       (operation_id,ledger_row_id)).fetchone()
                    p69.require(terminal==("attached",alias,row[4]),
                                "immutable receipt terminal differs")
                    if active:
                        p69.require(original is not None and
                                    original[1]=="open",
                                    "activity ledger no longer valid")
                        p69.receipt_chain(app,drive,ledger_row_id,original[2])
                        verdict="VERIFIED_ATTACHED"
                    else:
                        p69.require(anchor[1]=="archived" and anchor[2] and
                                    original is None,
                                    "archive anchor inconsistent")
                        ar=app.execute("""SELECT snapshot_json,snapshot_sha256
                            FROM p65_schedule_archive
                            WHERE operation_id=? AND practice_id=?""",
                            (anchor[2],practice_id)).fetchone()
                        p69.require(ar is not None and
                                    hashlib.sha256(ar[0].encode("utf-8")).hexdigest()==ar[1],
                                    "archive snapshot invalid")
                        snap=json.loads(ar[0])
                        p69.require_archive_manifest(app,anchor[2],snap)
                        archive_ok=True
                        verdict="VERIFIED_ARCHIVED"
            except (p69.Denied,sqlite3.Error,TypeError,ValueError,KeyError):
                verdict="HOLD_INTERNAL_INTEGRITY"
                proof_ok=False
                archive_ok=False

        # Classifier never changes an operation. Verified only means *this
        # read* matched synthetic evidence. No irreversible action approval.
        answer={
          "read_only":True,
          "review_state":verdict,
          "stage_count":len(stage),
          "external_claim_count":int(claim is not None),
          "server_proof_matches":proof_ok,
          "archive_verified":archive_ok,
          "deletion_authorized":False,
          "upload_retry_authorized":False,
          "automatic_resume_authorized":False
        }
        if not _existing_tx:
            app.execute("COMMIT")
        return answer
    except Exception:
        if not _existing_tx:
            app.execute("ROLLBACK")
        raise
