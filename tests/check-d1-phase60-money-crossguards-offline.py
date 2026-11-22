#!/usr/bin/env python3
"""Phase60 source-anchored fake collection and mutable-ledger crossguards."""
from __future__ import annotations
import concurrent.futures
import pathlib
import sqlite3
import sys
import tempfile
import threading

ROOT=pathlib.Path(__file__).resolve().parents[1]
for p in ("phase58","phase59","phase60"):
    sys.path.insert(0,str(ROOT/"d1-staging"/p))
from fictional_access_matrix import Denied,new_fictional_file,open_fictional_file
from fictional_ledger_atomic import install_fictional_ledger,_snapshot
from fictional_money_mutations import install_fictional_money,money_mutation,fee

ADMIN="M-P60-ADMIN"
BACKUP="M-P60-BACKUP"
DUTY="M-P60-DUTY"
MEMBER="M-P60-MEMBER"
SUBJECT={ADMIN:"U"+"a"*32,BACKUP:"U"+"b"*32,DUTY:"U"+"c"*32,MEMBER:"U"+"d"*32}
SESSION={ADMIN:"1"*64,BACKUP:"2"*64,DUTY:"3"*64,MEMBER:"4"*64}
TODAY="2026-11-22"
PRIOR="P60-PREV"
CURRENT="P60-TODAY"
FUTURE="P60-FUTURE"
PERSON="M-P60-PARTICIPANT"
LEDGER_CURRENT="P-"+CURRENT


def identity(mid):
    return dict(verified_subject=SUBJECT[mid],session_hash=SESSION[mid],
                browser_hash="b"*64,csrf_hash="c"*64,now=1000)


def refused(func,label,code=None):
    try:func()
    except (Denied,sqlite3.IntegrityError) as e:
        if code:
            actual=e.code if isinstance(e,Denied) else str(e)
            assert code in actual,(label,actual)
        return
    raise AssertionError("unsafe operation accepted: "+label)


def gas_contract():
    source=(ROOT/"gas-staging/コード.gs").read_text()
    for s in (
       "function collectionState_", "previousPracticeId:",
       "if(!access.canCollect)fail_('LOCKED'",
       "function setPayment_", "ledger.income+=delta*fee_(a.category,p.hours)",
       "function changeMoney_", "practiceIncome_(ss,id,row.adjustment)",
       "if(kind==='adjustment')row.adjustment=jpy_(payload.value,true)",
       "function fee_", "Math.ceil(base*factor/100)*100",
       "function balanceRecalc_", "newRow.status==='confirmed'&&newRow.balance!==r.balance",
       "function mutateLedger_", "action==='add'", "action==='edit'",
       "action==='delete'", "if(kind==='reimbursement'&&original.some",
       "if(r.kind==='practice')fail_('FORBIDDEN'",
       "function participantChange_", "participantMatchLocked_(ss,id)",
       "function receiptUpload_", "unlockable_(row);expectVersion_",
    ):
        assert s in source, ("source contract drift",s)
    assert "GAS_ONLY" in (ROOT/"tests/check-d1-phase38-route-contract.cjs").read_text()
    assert fee("member",4)==800 and fee("member",3)==700 and fee("member",2)==600
    assert fee("student",3)==400 and fee("visitor",2)==800


def setup(path):
    db=new_fictional_file(path)
    install_fictional_ledger(db)
    install_fictional_money(db)
    for mid,admin in ((ADMIN,1),(BACKUP,1),(DUTY,0),(MEMBER,0)):
        db.execute("INSERT INTO p58_member VALUES(?,?,?,?,?,?)",(mid,SUBJECT[mid],1,admin,0,1))
        db.execute("INSERT INTO p58_session VALUES(?,?,?,?,?,?,?,0)",
                   (SESSION[mid],mid,SUBJECT[mid],1,"b"*64,"c"*64,9999))
    db.execute("INSERT INTO p58_duty_team VALUES('P60-DUTY',1)")
    db.execute("INSERT INTO p58_membership VALUES(?,?,1)",(DUTY,"P60-DUTY"))
    for id,day in ((PRIOR,"2026-11-21"),(CURRENT,TODAY),(FUTURE,"2026-11-23")):
        db.execute("INSERT INTO p60_practice VALUES(?,?,4,1)",(id,day))
        db.execute("INSERT INTO p60_adjustment VALUES(?,0)",(id,))
        db.execute("INSERT INTO p59_ledger VALUES(?,?,?,?,?,?,?,?,?)",
                   ("P-"+id,day,"practice",0,0,1000,"confirmed" if id==PRIOR else "open",1,None))
    db.execute("INSERT INTO p59_ledger VALUES(?,?,?,?,?,?,?,?,?)",
               ("OPENING-P60","2026-11-20","opening",0,0,1000,"confirmed",1,"fictional"))
    db.execute("INSERT INTO p60_attendee VALUES(?,?,?,1,0)",(CURRENT,PERSON,"member"))
    _snapshot(db)
    return db


def act(db,op,payload,operation_id,who=DUTY):
    return money_mutation(db,op,operation_id,payload,identity(who),TODAY)


def ledger(db,rid=LEDGER_CURRENT):
    return db.execute("SELECT income,expense,balance,status,version FROM p59_ledger WHERE row_id=?",(rid,)).fetchone()


def payment(completed,expected=0):
    return {"practiceId":CURRENT,"participantId":PERSON,
            "completed":completed,"expectedVersion":expected}


def replay_atomicity(path):
    db=setup(path)
    before=ledger(db)
    refused(lambda:act(db,"payment.set",payment(True),"OP-P60-NOACCESS",MEMBER),
            "general member cannot collect","duty_or_admin_required")
    refused(lambda:act(db,"payment.set",dict(payment(True),expectedVersion=5),"OP-P60-STALE"),
            "wrong payment CAS","payment_version_conflict")
    refused(lambda:act(db,"payment.set",payment("yes"),"OP-P60-INVALID"),
            "non-boolean paid state","payment_state_invalid")
    refused(lambda:act(db,"payment.set",dict(payment(True),participantId="OTHER"),"OP-P60-OTHER"),
            "no attending participant","no_attending_participant")
    refused(lambda:act(db,"payment.set",dict(payment(True),practiceId=FUTURE),"OP-P60-FUTURE"),
            "no future collection","collection_future_or_confirmed")
    refused(lambda:act(db,"adjustment.set",dict(practiceId=CURRENT,value=-1,expectedVersion=1),
                     "OP-P60-NEGATIVE"),
            "negative collected income not allowed","money_negative_forbidden")

    response=act(db,"payment.set",payment(True),"OP-P60-PAY-ONE")
    assert response["replayed"] is False
    assert ledger(db)[:3]==(800,0,1800)
    assert ledger(db)[4]==2
    assert act(db,"payment.set",payment(True),"OP-P60-PAY-ONE")["replayed"]
    assert ledger(db)[4]==2
    refused(lambda:act(db,"payment.set",payment(False),"OP-P60-PAY-ONE"),
            "operation ID different payload")
    refused(lambda:act(db,"payment.set",payment(True),"OP-P60-PAY-ONE",ADMIN),
            "same ID other actor")

    # Negative adjustment IS allowed when resulting income remains >= 0.
    act(db,"adjustment.set",{"practiceId":CURRENT,"value":-100,"expectedVersion":2},
        "OP-P60-ADJUST")
    assert ledger(db)[:3]==(700,0,1700)
    act(db,"expense.set",{"practiceId":CURRENT,"value":50,"expectedVersion":3},
        "OP-P60-EXPENSE")
    assert ledger(db)[:3]==(700,50,1650)
    assert ledger(db)[4]==4
    refused(lambda:act(db,"expense.set",{"practiceId":CURRENT,"value":-1,"expectedVersion":4},
                           "OP-P60-EXPENSE-NEG"),"negative expense forbidden","money_negative_forbidden")
    assert db.execute("SELECT completed,version FROM p60_payment WHERE practice_id=?",(CURRENT,)).fetchone()==(1,1)
    # Refuse if previous published practice is still open.
    db.execute("UPDATE p59_ledger SET status='open' WHERE row_id=?",("P-"+PRIOR,))
    refused(lambda:act(db,"payment.set",payment(False,1),"OP-P60-PREV-OPEN"),
            "previous practice not confirmed","previous_published_practice_not_confirmed")
    db.execute("UPDATE p59_ledger SET status='confirmed' WHERE row_id=?",("P-"+PRIOR,))
    assert ledger(db)[:3]==(700,50,1650)
    assert before==(0,0,1000,"open",1)
    db.close()


def ledger_money_changes(path):
    db=setup(path)
    # Backdated insertion before confirmed prior row must be rejected.
    refused(lambda:act(db,"ledger.change",dict(
        action="add",kind="reimbursement",rowId="R-FAKE-P60-BACKDATED",
        date="2026-11-20",item="架空品",payee="架空氏名",amount=100),"OP-P60-BACKDATE"),
        "backdated reimbursement","backdated_reimbursement_after_confirmed")
    refused(lambda:act(db,"ledger.change",dict(
        action="add",kind="other",rowId="O-FAKE-P60-BACKDATED",
        date="2026-11-20",label="架空費",income=10,expense=0),"OP-P60-OTHER-BACK"),
        "backdated general row alters prior confirmed balance","confirmed_balance_immutable")
    add=dict(action="add",kind="reimbursement",rowId="R-FAKE-P60-REIMB",
             date=TODAY,item="架空費目",payee="架空立替者",amount=100)
    act(db,"ledger.change",add,"OP-P60-ADD-REIMB")
    assert ledger(db,"R-FAKE-P60-REIMB")[:3]==(0,100,900)
    edit=dict(action="edit",rowId=add["rowId"],date=TODAY,item="架空修正",
              payee="架空氏名",amount=200,expectedVersion=1)
    act(db,"ledger.change",edit,"OP-P60-EDIT-REIMB")
    assert ledger(db,"R-FAKE-P60-REIMB")[:3]==(0,200,800)
    refused(lambda:act(db,"ledger.change",dict(edit,expectedVersion=1),
                       "OP-P60-EDIT-STALE"),"stale row version","ledger_version_conflict")
    # Already-confirmed practice rows may not be directly edited/deleted.
    refused(lambda:act(db,"ledger.change",dict(
        action="delete",rowId="P-"+PRIOR,expectedVersion=1),"OP-P60-DELETE-PRACTICE"),
        "do not delete practice through generic ledger","ledger_row_not_editable")
    # Deleting an unconfirmed expense restores balance, not earlier confirmed state.
    act(db,"ledger.change",dict(action="delete",rowId=add["rowId"],expectedVersion=2),
        "OP-P60-DELETE")
    assert db.execute("SELECT COUNT(*) FROM p59_ledger WHERE row_id=?",(add["rowId"],)).fetchone()[0]==0
    assert ledger(db)==(0,0,1000,"open",1)
    assert ledger(db,"P-"+PRIOR)==(0,0,1000,"confirmed",1)
    db.close()


def fail_atomic_and_revoke(path):
    db=setup(path)
    db.execute("""CREATE TRIGGER P60_FAIL_RECEIPT BEFORE INSERT ON p60_money_receipt
                  BEGIN SELECT RAISE(ABORT,'forced_receipt_fail'); END;""")
    refused(lambda:act(db,"payment.set",payment(True),"OP-P60-FAIL-AUDIT"),
            "receipt insertion failure rollback")
    assert ledger(db)==(0,0,1000,"open",1)
    assert db.execute("SELECT COUNT(*) FROM p60_payment").fetchone()[0]==0
    assert db.execute("SELECT COUNT(*) FROM p58_operation_audit").fetchone()[0]==0
    db.execute("DROP TRIGGER P60_FAIL_RECEIPT")
    db.execute("UPDATE p58_duty_team SET enabled=0 WHERE team_id='P60-DUTY'")
    refused(lambda:act(db,"payment.set",payment(True),"OP-P60-REVOKED"),
            "team disabled old session","session_identity_epoch_cookie_or_csrf_invalid")
    assert ledger(db)==(0,0,1000,"open",1)
    # Admin demotion/repromotion cannot revive old cookie.
    db.execute("UPDATE p58_member SET is_admin=0 WHERE member_id=?",(ADMIN,))
    refused(lambda:act(db,"payment.set",payment(True),"OP-P60-DEMOTED",ADMIN),
            "old session after role changed","session_identity_epoch_cookie_or_csrf_invalid")
    db.close()


def concurrency(path,same_id):
    db=setup(path)
    db.close()
    barrier=threading.Barrier(8)
    def send(i):
        con=open_fictional_file(path)
        try:
            barrier.wait(timeout=12)
            op="OP-P60-SAME" if same_id else f"OP-P60-DISTINCT-{i}"
            try:
                return act(con,"payment.set",payment(True),op)["replayed"]
            except Denied as error:
                return error.code
        finally:con.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as executor:
        results=list(executor.map(send,range(8)))
    assert results.count(False)==1,results
    if same_id:assert results.count(True)==7,results
    else:assert results.count("payment_version_conflict")==7,results
    db=open_fictional_file(path)
    assert ledger(db)[:3]==(800,0,1800)
    assert db.execute("SELECT COUNT(*) FROM p58_operation_audit").fetchone()[0]==1
    assert db.execute("SELECT COUNT(*) FROM p60_money_receipt").fetchone()[0]==1
    db.close()


if __name__=="__main__":
    gas_contract()
    with tempfile.TemporaryDirectory(prefix="P60-fake-money-no-cloud-") as directory:
        root=pathlib.Path(directory)
        replay_atomicity(root/"payment.sqlite")
        ledger_money_changes(root/"nonpractice.sqlite")
        fail_atomic_and_revoke(root/"rollback.sqlite")
        concurrency(root/"same.sqlite",True)
        concurrency(root/"different.sqlite",False)
    print("PHASE60_EXACT_GAS_COLLECTION_AND_FEE_RULES_OFFLINE_PASS")
    print("PHASE60_SETTLEMENT_ADJUSTMENT_EXPENSE_LEDGER_MUTATIONS_OFFLINE_PASS")
    print("PHASE60_CONFIRMED_BALANCE_PAYMENT_VERSION_ATOMIC_AUDIT_ROLLBACK_PASS")
    print("PHASE60_8_PARALLEL_SAME_ID_REPLAY_AND_DISTINCT_ID_CAS_PASS")
    print("PHASE60_NO_OLD_SHEETS_D1_LINE_REAL_BALANCE_OR_PRODUCTION")
