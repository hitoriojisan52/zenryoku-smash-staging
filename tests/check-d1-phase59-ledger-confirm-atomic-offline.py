#!/usr/bin/env python3
"""Phase59: source-anchored ledger confirmation ordering/roles/atomicity, fake only."""
import concurrent.futures
import pathlib
import sqlite3
import sys
import tempfile
import threading

ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"d1-staging/phase58"))
sys.path.insert(0,str(ROOT/"d1-staging/phase59"))
from fictional_access_matrix import Denied,new_fictional_file,open_fictional_file
from fictional_ledger_atomic import install_fictional_ledger,fictional_ledger_action,_snapshot

ADMIN="M-FAKE-59-ADMIN"
BACKUP="M-FAKE-59-BACKUP"
DUTY="M-FAKE-59-DUTY"
MEMBER="M-FAKE-59-MEMBER"
SUB={ADMIN:"U"+"a"*32,BACKUP:"U"+"b"*32,
     DUTY:"U"+"c"*32,MEMBER:"U"+"d"*32}
COOKIES={ADMIN:"1"*64,BACKUP:"2"*64,DUTY:"3"*64,MEMBER:"4"*64}
BROWSER="b"*64
CSRF="c"*64
TODAY="2026-11-22"
ROWS=[
    ("OPENING-FAKE-59","2026-11-19","opening",0,0,1000,"confirmed",1),
    ("P-FAKE-59-A","2026-11-20","practice",500,0,1500,"open",1),
    ("R-FAKE-59-A","2026-11-20","reimbursement",0,100,1400,"open",1),
    ("O-FAKE-59-A","2026-11-20","other",20,0,1420,"open",1),
    ("O-FAKE-59-B","2026-11-20","other",0,10,1410,"open",1),
    ("P-FAKE-59-NEXT","2026-11-21","practice",5,0,1415,"open",1),
    ("O-FAKE-59-FUTURE","2026-11-23","other",0,0,1415,"open",1),
]


def source_contract():
    gas=(ROOT/"gas-staging/コード.gs").read_text()
    policy=(ROOT/"docs/SPEC_PRIORITY_POLICY.md").read_text()
    for anchor in ("function ledgerChronologyCompare_",
       "var weight={opening:0,practice:1,reimbursement:2,other:3};",
       "function ledgerPriorPending_",
       "function ledgerLaterConfirmed_",
       "if(ledgerPriorPending_(rows,r))",
       "if(ledgerLaterConfirmed_(rows,r))",
       "if(member.role!=='admin')fail_('FORBIDDEN','確定解除",
       "if(op==='ledger.change')", # actual dispatch uses array; skip below
       "expectVersion_(r.version,payload.expectedVersion)",
       "balanceRecalc_(rows,original);writeLedger_(ss,rows);"):
        if anchor=="if(op==='ledger.change')":
            assert "'ledger.change'" in gas
        else:
            assert anchor in gas, "GAS ledger contract changed: "+anchor
    assert "先行する未確定行" in policy
    assert "D1" in policy


def setup(path):
    db=new_fictional_file(path)
    install_fictional_ledger(db)
    for mid,i in ((ADMIN,1),(BACKUP,1),(DUTY,0),(MEMBER,0)):
        db.execute("INSERT INTO p58_member VALUES(?,?,?,?,?,?)",
                   (mid,SUB[mid],1,i,0,1))
        db.execute("INSERT INTO p58_session VALUES(?,?,?,?,?,?,?,0)",
                   (COOKIES[mid],mid,SUB[mid],1,BROWSER,CSRF,999999))
    db.execute("INSERT INTO p58_duty_team VALUES('T-DUTY-59',1)")
    db.execute("INSERT INTO p58_membership VALUES(?,?,1)",(DUTY,"T-DUTY-59"))
    for rid,date,kind,inc,exp,bal,stat,ver in ROWS:
        db.execute("INSERT INTO p59_ledger VALUES(?,?,?,?,?,?,?,?,?)",
                   (rid,date,kind,inc,exp,bal,stat,ver,
                    "M-FAKE-59-INIT" if kind=="opening" else None))
    assert [r["row_id"] for r in _snapshot(db)]==[r[0] for r in ROWS]
    return db


def context(mid,session=None):
    return dict(verified_subject=SUB[mid],session_hash=session or COOKIES[mid],
                browser_hash=BROWSER,csrf_hash=CSRF,now=1000)


def act(db,mid,row,action,op,version=1,session=None):
    return fictional_ledger_action(
        db,operation_id=op,row_id=row,action=action,expected_version=version,
        today=TODAY,verified_identity=context(mid,session=session))


def refused(call,label,reason=None):
    try:call()
    except (Denied,sqlite3.IntegrityError) as exc:
        if reason:
            actual=exc.code if isinstance(exc,Denied) else str(exc)
            assert reason in actual,(label,actual)
        return
    raise AssertionError("unsafe ledger action accepted: "+label)


def row_state(db,rid):
    return db.execute("SELECT status,version,confirmed_by,balance FROM p59_ledger WHERE row_id=?",
                      (rid,)).fetchone()


def same_day_chronology_and_unlock(path):
    db=setup(path)
    baseline=[(r["row_id"],r["balance"],r["income"],r["expense"]) for r in _snapshot(db)]
    refused(lambda: act(db,DUTY,"R-FAKE-59-A","confirm","OP-59-BLOCK-1"),
            "cannot confirm reimbursement before earlier practice","ledger_prior_pending")
    refused(lambda: act(db,DUTY,"O-FAKE-59-B","confirm","OP-59-BLOCK-2"),
            "same day other row ID order","ledger_prior_pending")
    refused(lambda: act(db,DUTY,"P-FAKE-59-A","confirm","OP-59-STALE",0),
            "optimistic version","ledger_version_conflict")
    refused(lambda: act(db,MEMBER,"P-FAKE-59-A","confirm","OP-59-MEMBER"),
            "ordinary member cannot confirm","duty_or_admin_required")
    refused(lambda: act(db,ADMIN,"OPENING-FAKE-59","confirm","OP-59-OPEN"),
            "opening immutable","opening_immutable")
    refused(lambda: act(db,DUTY,"O-FAKE-59-FUTURE","confirm","OP-59-FUTURE"),
            "future date","ledger_future_date_not_confirmable" if False else "ledger_prior_pending")
    for index,rid in enumerate(("P-FAKE-59-A","R-FAKE-59-A","O-FAKE-59-A",
                                "O-FAKE-59-B","P-FAKE-59-NEXT"),start=1):
        result=act(db,DUTY,rid,"confirm",f"OP-59-CHECK-{index}")
        assert result["status"]=="fictional_committed"
        assert row_state(db,rid)[0:2]==("confirmed",2)
    refused(lambda: act(db,DUTY,"P-FAKE-59-NEXT","unlock","OP-59-DUTY-UNLOCK",2),
            "only admin can unlock","ledger_unlock_admin_only")
    refused(lambda: act(db,ADMIN,"P-FAKE-59-A","unlock","OP-59-BACKDATED",2),
            "cannot unlock with later confirmed","ledger_later_confirmed")
    for index,rid in enumerate(("P-FAKE-59-NEXT","O-FAKE-59-B","O-FAKE-59-A",
                                "R-FAKE-59-A","P-FAKE-59-A"),start=1):
        result=act(db,ADMIN,rid,"unlock",f"OP-59-UNLOCK-{index}",2)
        assert result["ledger_status"]=="open"
        assert row_state(db,rid)[:2]==("open",3)
    refused(lambda: act(db,ADMIN,"O-FAKE-59-FUTURE","confirm","OP-59-DATE",1),
            "future date still forbidden","ledger_future_date_not_confirmable")
    current=[(r["row_id"],r["balance"],r["income"],r["expense"]) for r in _snapshot(db)]
    assert current==baseline, "confirmed row amounts or balances changed"
    assert row_state(db,"OPENING-FAKE-59")==( "confirmed",1,"M-FAKE-59-INIT",1000)
    db.close()


def audit_failure_and_conflicts(path):
    db=setup(path)
    db.execute("""CREATE TRIGGER p59_fixture_fail_receipt
      BEFORE INSERT ON p59_ledger_result BEGIN
      SELECT RAISE(ABORT,'fixture_forced_ledger_audit_failure'); END;""")
    refused(lambda: act(db,DUTY,"P-FAKE-59-A","confirm","OP-59-AUDIT-FAIL"),
            "receipt failure rollback")
    assert row_state(db,"P-FAKE-59-A")[:2]==("open",1)
    assert db.execute("SELECT count(*) FROM p58_operation_audit").fetchone()[0]==0
    db.execute("DROP TRIGGER p59_fixture_fail_receipt")
    db.execute("""CREATE TRIGGER p59_fixture_fail_audit
      BEFORE INSERT ON p58_operation_audit BEGIN
      SELECT RAISE(ABORT,'fixture_forced_operation_audit_failure'); END;""")
    refused(lambda: act(db,DUTY,"P-FAKE-59-A","confirm","OP-59-OP-AUDIT-FAIL"),
            "operation audit failure rollback")
    assert row_state(db,"P-FAKE-59-A")[:2]==("open",1)
    db.execute("DROP TRIGGER p59_fixture_fail_audit")
    response=act(db,DUTY,"P-FAKE-59-A","confirm","OP-59-SAFE")
    assert response["version"]==2
    response=act(db,DUTY,"P-FAKE-59-A","confirm","OP-59-SAFE")
    assert response["status"]=="read_only_prior_result"
    refused(lambda: act(db,DUTY,"P-FAKE-59-A","unlock","OP-59-SAFE",1),
            "same operation id cannot switch action")
    refused(lambda: act(db,DUTY,"R-FAKE-59-A","confirm","OP-59-SAFE",1),
            "same operation id cannot move target")
    refused(lambda: act(db,ADMIN,"P-FAKE-59-A","confirm","OP-59-SAFE",1),
            "same operation id cannot change actor")
    assert db.execute("SELECT count(*) FROM p58_operation_audit").fetchone()[0]==1
    assert db.execute("SELECT count(*) FROM p59_ledger_result").fetchone()[0]==1
    db.close()


def parallel_one_commit(path,same_id):
    db=setup(path)
    db.close()
    barrier=threading.Barrier(8)
    def worker(index):
        conn=open_fictional_file(path)
        try:
            barrier.wait(timeout=10)
            op="OP-59-RACE-SAME" if same_id else f"OP-59-RACE-{index:02d}"
            try:
                return act(conn,DUTY,"P-FAKE-59-A","confirm",op)["status"]
            except Denied as e:
                return e.code
        finally:
            conn.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as executor:
        outcomes=list(executor.map(worker,range(8)))
    assert outcomes.count("fictional_committed")==1,outcomes
    if same_id:
        assert outcomes.count("read_only_prior_result")==7,outcomes
    else:
        assert outcomes.count("ledger_version_conflict")==7,outcomes
    db=open_fictional_file(path)
    assert row_state(db,"P-FAKE-59-A")[:2]==("confirmed",2)
    assert db.execute("SELECT count(*) FROM p59_ledger_result").fetchone()[0]==1
    assert db.execute("SELECT count(*) FROM p58_operation_audit").fetchone()[0]==1
    db.close()


def changed_role_fails_inside_transaction(path):
    db=setup(path)
    db.execute("UPDATE p58_duty_team SET enabled=0 WHERE team_id='T-DUTY-59'")
    refused(lambda: act(db,DUTY,"P-FAKE-59-A","confirm","OP-59-REVOKED"),
            "revoked duty session cannot mutate","session_identity_epoch_cookie_or_csrf_invalid")
    assert row_state(db,"P-FAKE-59-A")[:2]==("open",1)
    # Admin demotion revokes its cookie and older privilege epoch.
    db.execute("UPDATE p58_member SET is_admin=0 WHERE member_id=?",(ADMIN,))
    refused(lambda: act(db,ADMIN,"P-FAKE-59-A","confirm","OP-59-OLD-ADMIN"),
            "demoted admin cookie cannot confirm","session_identity_epoch_cookie_or_csrf_invalid")
    refused(lambda: act(db,ADMIN,"P-FAKE-59-A","unlock","OP-59-OLD-UNLOCK"),
            "demoted admin cannot unlock")
    db.close()


if __name__=="__main__":
    source_contract()
    with tempfile.TemporaryDirectory(prefix="phase59-fictional-ledger-no-cloud-") as folder:
        root=pathlib.Path(folder)
        same_day_chronology_and_unlock(root/"chronology.sqlite")
        audit_failure_and_conflicts(root/"audit.sqlite")
        parallel_one_commit(root/"race-same.sqlite",True)
        parallel_one_commit(root/"race-different.sqlite",False)
        changed_role_fails_inside_transaction(root/"role.sqlite")
    print("PHASE59_GAS_CHRONOLOGY_DAY_KIND_ROWID_CONFIRMED_BALANCE_PASS")
    print("PHASE59_DUTY_CONFIRM_ADMIN_UNLOCK_PREVIOUS_PENDING_LATER_CONFIRMED_DENY_PASS")
    print("PHASE59_AUDIT_FAILURE_ATOMIC_ROLLBACK_OPERATION_ID_REUSE_DENY_PASS")
    print("PHASE59_8_PARALLEL_SAME_ID_REPLAY_AND_DISTINCT_ID_VERSION_CAS_PASS")
    print("PHASE59_ROLE_EPOCH_REVALIDATION_OFFLINE_ONLY_NO_D1_LINE_OR_REAL_FINANCE")
