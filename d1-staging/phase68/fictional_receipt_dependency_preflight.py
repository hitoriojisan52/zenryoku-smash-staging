"""Phase68 synthetic-only Phase63 intent/immutable event dependency inspection.

No deletion, migration, Drive writes, Google access or public routes.
Issue #341 option A is approved; FK/immutable intent chains still require review.
"""
import hashlib
import importlib.util
import pathlib

ROOT=pathlib.Path(__file__).resolve().parents[2]
def load(name,path):
    spec=importlib.util.spec_from_file_location(name,ROOT/path)
    module=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
p65=load("phase68_p65","d1-staging/phase65/fictional_schedule_delete.py")
p63=load("phase68_p63","d1-staging/phase63/fictional_drive_saga.py")
Denied=p65.Denied
require=p65.require

def inspect_immutable_receipt_chain_read_only(db,drive,actor,auth,practice):
    """Current admin-only metadata/counts; never responds with file IDs or blobs."""
    db.execute("BEGIN")
    try:
        p65.check_duty(db,actor,auth)
        role=db.execute("SELECT is_admin FROM members WHERE member_id=? AND active=1",
                        (actor,)).fetchone()
        require(role==(1,),"current administrator required")
        schedule=db.execute("SELECT version FROM p62_practice WHERE practice_id=?",
                            (practice,)).fetchone()
        require(schedule is not None,"schedule missing")
        rows=db.execute(
            """SELECT row_id,receipt_ref FROM p62_ledger
               WHERE practice_id=? OR row_id=? ORDER BY row_id""",
            (practice,"P-"+practice)).fetchall()
        row_ids=[x[0] for x in rows]
        intents=[]
        for row_id in row_ids:
            intents.extend(db.execute(
                """SELECT op_id,state,file_alias,file_hash FROM p63_receipt_intent
                   WHERE ledger_row_id=? ORDER BY op_id""",(row_id,)).fetchall())
        aliases={x[1] for x in rows if x[1]}
        unresolved=0
        mismatch=0
        verified=0
        for op_id,state,alias,file_hash in intents:
            if state!="attached" or not alias:
                unresolved+=1
                continue
            file=(None if drive is None else drive.execute(
                """SELECT parent_alias,acl_snapshot,file_sha,file_blob
                   FROM fake_drive WHERE op_id=? AND file_alias=?""",
                (op_id,alias)).fetchone())
            if (file is None or file[0]!=p63.APPROVED_PARENT or
                file[1]!=p63.APPROVED_ACL or file[2]!=file_hash or
                not isinstance(file[3],bytes) or
                hashlib.sha256(file[3]).hexdigest()!=file[2]):
                mismatch+=1
            else:
                verified+=1
        events=sum(db.execute("SELECT COUNT(*) FROM p63_receipt_event WHERE op_id=?",
                              (op_id,)).fetchone()[0] for op_id,*_ in intents)
        replacements=sum(db.execute("SELECT COUNT(*) FROM p63_receipt_replaced WHERE op_id=?",
                                    (op_id,)).fetchone()[0] for op_id,*_ in intents)
        prepared=sum(db.execute("SELECT COUNT(*) FROM p62_fake_prepared_receipt WHERE ledger_row_id=?",
                                (r,)).fetchone()[0] for r in row_ids)
        retained=sum(db.execute("SELECT COUNT(*) FROM p62_retained_receipt_history WHERE ledger_row_id=?",
                                (r,)).fetchone()[0] for r in row_ids)
        shadow=db.execute("""SELECT COUNT(*) FROM p65_related
             WHERE practice_id=? AND source_name='receipt_history_shadow'""",
             (practice,)).fetchone()[0]
        # A valid external file never removes immutable local FK dependencies.
        has_dep=bool(intents or events or replacements or prepared or retained or shadow)
        status=("HOLD_UNKNOWN_EXTERNAL" if unresolved or mismatch else
                "HOLD_IMMUTABLE_DEPENDENCIES" if has_dep else
                "REVIEW_SIMPLE_REFERENCE_SEPARATELY")
        result={
          "practiceId":practice, "version":schedule[0],
          "read_only":True, "deletion_authorized":False,
          "reviewState":status,
          "intentCount":len(intents), "eventCount":events,
          "replacementCount":replacements, "preparedCount":prepared,
          "retainedCount":retained, "shadowCount":shadow,
          "externalProofConfirmed":verified,
          "externalProofUnresolved":unresolved+mismatch,
          "currentReferenceCount":len(aliases)
        }
        db.execute("COMMIT")
        return result
    except Exception:
        db.execute("ROLLBACK")
        raise
