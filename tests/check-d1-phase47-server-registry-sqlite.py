#!/usr/bin/env python3
"""Phase47 isolated SQLite FILE durability + compare-and-swap, no actual D1."""
import pathlib
import sqlite3
import tempfile
from concurrent.futures import ThreadPoolExecutor
ROOT = pathlib.Path(__file__).resolve().parents[1]
DDL = (ROOT / "d1-staging/phase47/server-pending-registry-candidate.sql").read_text()
with tempfile.TemporaryDirectory(prefix="fictional-p47-") as directory:
    path = str(pathlib.Path(directory) / "isolated-fixture.db")
    with sqlite3.connect(path) as db:
        db.executescript(DDL)
        db.execute("""INSERT INTO phase47_pending_recovery
        (owner_scope_hmac,operation,operation_id,actor_epoch_binding_hmac,intent_hmac,
        expected_generation,opening_date,amount_yen,recovery_until)
        VALUES (?,?,?,?,?,?,?,?,?)""",
        ("a"*64, "setup.opening", "FICTIONAL_OPENING_SETUP_47", "b"*64,
         "c"*64, 1,"2027-04-01",700,1800))
        db.commit()
    # Reopening separate connection simulates server process restart.
    with sqlite3.connect(path) as again:
        row = again.execute("""SELECT operation_id,observations FROM phase47_pending_recovery
            WHERE owner_scope_hmac=? AND operation=?""",
            ("a"*64,"setup.opening")).fetchone()
        assert row == ("FICTIONAL_OPENING_SETUP_47",0), row
        assert again.execute("""SELECT COUNT(*) FROM phase47_pending_recovery
            WHERE owner_scope_hmac=?""", ("d"*64,)).fetchone()[0] == 0
    # Each concurrent SQL writer reserves a distinct attempt <=4, even across connections.
    def reserve(_):
        con = sqlite3.connect(path, timeout=15)
        try:
            con.execute("""UPDATE phase47_pending_recovery
              SET observations=observations+1
              WHERE owner_scope_hmac=? AND operation=? AND state='pending'
                AND recovery_until>? AND observations<4""",
                ("a"*64,"setup.opening",1001))
            con.commit()
            return con.execute("SELECT changes()").fetchone()[0]
        finally:
            con.close()
    with ThreadPoolExecutor(max_workers=8) as pool:
        wins = list(pool.map(reserve,range(8)))
    assert sorted(wins)==[0,0,0,0,1,1,1,1],wins
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT observations FROM phase47_pending_recovery").fetchone()[0]==4
        # A second operationId for this identity+operation is blocked.
        try:
            db.execute("""INSERT INTO phase47_pending_recovery
              (owner_scope_hmac,operation,operation_id,actor_epoch_binding_hmac,intent_hmac,
              expected_generation,opening_date,amount_yen,recovery_until)
              VALUES(?,?,?,?,?,?,?,?,?)""",
              ("a"*64,"setup.opening","FICTIONAL_DIFFERENT_ID_47","b"*64,"c"*64,
               1,"2027-04-01",701,1800))
        except sqlite3.IntegrityError:
            db.rollback()
        else:
            raise AssertionError("duplicate operation key accepted")
        db.execute("""UPDATE phase47_pending_recovery SET state='manual_review'
            WHERE owner_scope_hmac=? AND operation=? AND state='pending' AND observations=?""",
            ("a"*64,"setup.opening",4))
        assert db.execute("SELECT changes()").fetchone()[0]==1
        db.commit()
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT state FROM phase47_pending_recovery").fetchone()[0]=="manual_review"
        assert reserve(0)==0
    print("PASS Phase47 SQLite synthetic FILE restart persistence, 8 concurrent CAS 4 max, no duplicate operation")
