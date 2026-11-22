"""Phase83 OFFLINE-ONLY sqlite3 :memory: failure model; never call real D1."""
import json
import sqlite3

class NoGo(Exception):
    pass

class SyntheticFault(Exception):
    pass

def try_synthetic_delete(con, pid, op_id, version, actor, fault=None):
    """Tiny synthetic subset: practice, visitors, ledger, archive, audit.

    Real auth, balances, other FK children, WORM, PII, repair and actual
    D1 atomicity are NOT proven; success always yields real_go=False.
    """
    if (not isinstance(actor,dict) or actor.get("synthetic_only") is not True
        or actor.get("active") is not True or actor.get("role") not in ("duty","admin")
        or not actor.get("member_id")):
        raise NoGo("synthetic role denied")
    if not pid or not op_id or not isinstance(version,int) or version<0:
        raise NoGo("invalid offline input")
    if fault not in (None,"archive","children","parent"):
        raise NoGo("invalid synthetic fault")
    if con.in_transaction:
        raise NoGo("existing transaction boundary unknown")
    con.row_factory=sqlite3.Row
    con.execute("BEGIN IMMEDIATE")
    try:
        p=con.execute("SELECT * FROM practices WHERE practice_id=?",(pid,)).fetchone()
        if p is None or p["version"]!=version:
            raise NoGo("missing/stale practice")
        if con.execute("SELECT 1 FROM practice_delete_archive_chunks WHERE practice_id=? LIMIT 1",(pid,)).fetchone():
            raise NoGo("preexisting delete archive")
        if con.execute("SELECT 1 FROM operation_audit WHERE operation_id=? LIMIT 1",(op_id,)).fetchone():
            raise NoGo("replayed operation")
        ledgers=[dict(r) for r in con.execute("SELECT * FROM ledger_rows WHERE practice_id=? OR row_id=?",(pid,"P-"+pid))]
        if any(r["kind"]=="opening" or r["status"]=="confirmed" for r in ledgers):
            raise NoGo("confirmed/opening ledger protected")
        # Conservative extra HOLD, not an implementation of GAS balanceRecalc_.
        if con.execute("SELECT 1 FROM ledger_rows WHERE ledger_date>? AND status='confirmed' LIMIT 1",
                       (p["practice_date"],)).fetchone():
            raise NoGo("later confirmed balance unproven")
        visitors=[dict(r) for r in con.execute(
            "SELECT * FROM visitor_requests WHERE practice_id=? ORDER BY request_id",(pid,))]
        snapshot={"kind":"synthetic_only","practice":dict(p),
                  "visitor_requests":visitors,"ledger_rows":ledgers}
        con.execute("""INSERT INTO practice_delete_archive_chunks
          (operation_id,practice_id,archived_at_raw,archived_by_member_id,
           chunk_index,chunk_count,snapshot_chunk,status)
          VALUES(?,?,?, ?,1,1,?,'completed')""",
          (op_id,pid,"SYN-TIME",actor["member_id"],
           json.dumps(snapshot,sort_keys=True,ensure_ascii=False)))
        if fault=="archive": raise SyntheticFault("after archive")
        con.execute("DELETE FROM visitor_requests WHERE practice_id=?",(pid,))
        con.execute("DELETE FROM ledger_rows WHERE practice_id=? OR row_id=?",
                    (pid,"P-"+pid))
        if fault=="children": raise SyntheticFault("after children")
        if con.execute("DELETE FROM practices WHERE practice_id=? AND version=?",
                       (pid,version)).rowcount!=1:
            raise NoGo("version CAS conflict")
        # Other FK children are deliberately not deleted. Their presence
        # must make parent DELETE fail, rolling back the entire candidate.
        if fault=="parent": raise SyntheticFault("after parent")
        con.execute("""INSERT INTO operation_audit
          (operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json)
          VALUES(?,?,?,?,?,?)""",
          (op_id,"synthetic.schedule.delete",actor["member_id"],
           "SYN-TIME",pid,'{"real_go":false}'))
        con.commit()
        return {"synthetic_committed":True,"real_go":False,
                "real_recovery_go":False,"pii_access":False,
                "real_external_archive_verified":False}
    except Exception:
        con.rollback()
        raise
