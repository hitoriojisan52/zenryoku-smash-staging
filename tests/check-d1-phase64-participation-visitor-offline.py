#!/usr/bin/env python3
"""Phase64: own attendance, visitor requester/admin, match/financial locks, CAS."""
import concurrent.futures
import importlib.util
import pathlib
import sqlite3
import tempfile

ROOT=pathlib.Path(__file__).resolve().parents[1]
def load(name,rel):
    spec=importlib.util.spec_from_file_location(name,ROOT/rel)
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod
p61=load("p64_p61","tests/check-d1-phase61-approved-fence-privacy-offline.py")
p62=load("p64_p62","d1-staging/phase62/fictional_schedule_receipt.py")
p64=load("p64_new","d1-staging/phase64/fictional_participation_visitor.py")
PR="PR-FAKE-64000001"
VR="VR-FAKE-64000001"
PV="PV-FAKE-64000001"
ADMIN,MEMBER,BACKUP=p61.ADMIN,p61.MEMBER,p61.BACKUP

def denied(fn,why):
    try:
        fn()
    except (p64.Denied,p62.Denied,sqlite3.IntegrityError):
        return
    raise AssertionError("unsafe scenario allowed: "+why)

def setup(path):
    db=p61.fixture(path)
    for sql in ("d1-staging/phase62/fictional-schedule-receipt-schema.sql",
                "d1-staging/phase64/fictional-participation-visitor-schema.sql"):
        db.executescript((ROOT/sql).read_text())
    db.execute("""INSERT INTO p62_ledger (row_id,kind,ledger_date,label,
     income_yen,expense_yen,balance_yen,status,version)
     VALUES('OPEN-FAKE-64','opening','2026-01-01','架空初期',
       0,0,1000,'confirmed',1)""")
    admin=p61.login(db,ADMIN,"a")
    member=p61.login(db,MEMBER,"b")
    backup=p61.login(db,BACKUP,"c")
    p62.do_mutation(db,ADMIN,admin,"schedule.change",
        {"action":"add","practiceId":PR,"date":"2026-02-01",
         "place":"架空体育館","hours":3,
         "startTime":"09:00","endTime":"12:00","remark":"架空"},
        "P64-FIXTURE-ADD-00001")
    p62.do_mutation(db,ADMIN,admin,"schedule.change",
        {"action":"confirm","practiceId":PR,"expectedVersion":1},
        "P64-FIXTURE-PUBLISH-00001")
    return db,admin,member,backup

def request(id=VR,person=PV):
    return {"practiceId":PR,"requestId":id,"participantId":person,
            "name":"架空ビジター","nameKana":"カクウ","memo":""}
def decide(action,version=0,id=VR):
    return {"practiceId":PR,"requestId":id,"action":action,"expectedVersion":version}
def modify(action,version=1,attending=True,id=VR):
    return {"practiceId":PR,"requestId":id,"action":action,
       "expectedVersion":version,"expectedParticipantVersion":0,
       "attending":attending,"name":"架空修正","nameKana":"カクウ",
       "memo":"備考","category":"visitor"}
def member_submit(attending=True,version=None):
    return {"practiceId":PR,"attending":attending,"memo":"本人連絡",
            "expectedVersion":version}

def source_checks():
    gas=(ROOT/"gas-staging/コード.gs").read_text()
    api=__import__("json").loads((ROOT/"d1-staging/phase38/api-domain-map.json").read_text())
    for x in ("function attendanceSubmit_(","function participantChange_(",
              "function participantMatchLocked_(","function participantArchivePending_(",
              "function visitorRequest_(","function visitorDecision_(",
              "function visitorModify_(","function fee_(",
              "fees: {member:800,student:400,visitor:1000,duty:400,shuttle:400}",
              "if(participantMatchLocked_(ss,id))",
              "if(r.requestedByMemberId!==member.memberId)",
              "if(action==='delete'&&r.status!=='pending')"):
        assert x in gas, "source business contract changed: "+x
    assert len(api["routes"])==47 and all(x["routing"]=="GAS_ONLY" for x in api["routes"])

def test_participation_guest_finance(path):
    db,admin,member,backup=setup(path)
    forged={**member_submit(),"participantId":"PV-FAKE-SPOOF","category":"visitor"}
    denied(lambda:p64.mutate(db,MEMBER,member,"attendance.submit",
            forged,"P64-DENY-FORGED-00001"),"client-chosen identity/category")
    p64.mutate(db,MEMBER,member,"attendance.submit",member_submit(),
               "P64-MEMBER-CREATE-00001")
    assert db.execute("SELECT category,version FROM p64_attendance WHERE participant_id=?",
                      (MEMBER,)).fetchone()==("member",0)
    denied(lambda:p64.mutate(db,MEMBER,member,"attendance.submit",
            member_submit(False,10),"P64-DENY-OLDVER-00001"),"old version")
    db.execute("INSERT INTO p64_match_lock VALUES(?,1,0)",(PR,))
    denied(lambda:p64.mutate(db,MEMBER,member,"attendance.submit",
            member_submit(False,0),"P64-DENY-MATCH-00001"),"match locked attendance")
    # The currently confirmed GAS rule: pending visitor requests can exist,
    # but cannot be approved while a match session exists.
    assert p64.mutate(db,MEMBER,member,"visitor.request",
               request(),"P64-VISITOR-REQUEST-00001")["status"]=="pending"
    denied(lambda:p64.mutate(db,ADMIN,admin,"visitor.decide",
           decide("approve"),"P64-DENY-APPROVE-MATCH"),"match locked visitor approval")
    db.execute("UPDATE p64_match_lock SET has_match=0 WHERE practice_id=?",(PR,))
    denied(lambda:p64.mutate(db,MEMBER,member,"visitor.decide",
           decide("approve"),"P64-DENY-NONADMIN-0001"),"only admin may approve")
    assert p64.mutate(db,ADMIN,admin,"visitor.decide",
           decide("approve"),"P64-APPROVE-00000001")["status"]=="approved"
    assert db.execute("SELECT registered_by,category,attending FROM p64_attendance WHERE participant_id=?",
                      (PV,)).fetchone()==(MEMBER,"visitor",1)
    denied(lambda:p64.mutate(db,ADMIN,admin,"visitor.modify",
           modify("edit"),"P64-DENY-SPONSOR-00001"),"not the sponsor")
    original=p62.ledger_rows(db)
    db.execute("INSERT INTO p64_payment VALUES(?,?,1)",(PR,PV))
    db.execute("UPDATE p62_ledger SET income_yen=1000,version=version+1 WHERE row_id=?",
               ("P-"+PR,))
    p62.recalc(db,original)
    assert db.execute("SELECT income_yen FROM p62_ledger WHERE row_id=?",
                      ("P-"+PR,)).fetchone()==(1000,)
    assert p64.mutate(db,MEMBER,member,"visitor.modify",
       modify("edit",attending=False),"P64-SPONSOR-EDIT-00001")["version"]==2
    assert db.execute("SELECT COUNT(*) FROM p64_payment WHERE participant_id=?",(PV,)).fetchone()==(0,)
    assert db.execute("SELECT income_yen FROM p62_ledger WHERE row_id=?",
                      ("P-"+PR,)).fetchone()==(0,)
    assert db.execute("SELECT name,attending,version FROM p64_attendance WHERE participant_id=?",
                      (PV,)).fetchone()==("架空修正",0,1)
    denied(lambda:p64.mutate(db,MEMBER,member,"visitor.modify",
            modify("delete",version=2),"P64-DENY-APPROVED-DEL"),"cannot withdraw approved")
    assert p64.mutate(db,ADMIN,admin,"visitor.decide",
        decide("reject",version=2),"P64-REJECT-APPROVED-01")["status"]=="rejected"
    assert db.execute("SELECT COUNT(*) FROM p64_attendance WHERE participant_id=?",(PV,)).fetchone()==(0,)
    assert p64.mutate(db,MEMBER,member,"attendance.submit",
       member_submit(False,0),"P64-MEMBER-UPDATE-0001")["version"]==1
    assert p64.mutate(db,MEMBER,member,"attendance.submit",
       member_submit(False,0),"P64-MEMBER-UPDATE-0001")["reconciled_read_only"]
    denied(lambda:p64.mutate(db,ADMIN,admin,"attendance.submit",
       member_submit(False,1),"P64-MEMBER-UPDATE-0001"),"replay by another user")
    db.close()

def test_recovery_and_audit_rollback(path):
    db,admin,member,backup=setup(path)
    db.execute("INSERT INTO p64_participant_archive_hold VALUES(?,1)",(MEMBER,))
    denied(lambda:p64.mutate(db,MEMBER,member,"attendance.submit",
      member_submit(),"P64-ARCHIVE-BLOCK-0001"),"incomplete participant archive")
    db.execute("DELETE FROM p64_participant_archive_hold WHERE participant_id=?",(MEMBER,))
    p64.mutate(db,MEMBER,member,"visitor.request",request(),
               "P64-SAFE-PENDING-00001")
    db.execute("INSERT INTO p64_match_lock VALUES(?,0,1)",(PR,))
    denied(lambda:p64.mutate(db,ADMIN,admin,"visitor.decide",decide("approve"),
      "P64-DENY-RECOVERY-0001"),"match deletion archive pending")
    db.execute("DELETE FROM p64_match_lock WHERE practice_id=?",(PR,))
    db.execute("""CREATE TRIGGER p64_audit_error BEFORE INSERT ON p64_operation
               BEGIN SELECT RAISE(ABORT,'simulated audit outage'); END""")
    denied(lambda:p64.mutate(db,ADMIN,admin,"visitor.decide",decide("approve"),
      "P64-AUDIT-FAIL-000001"),"audit insert must rollback approval")
    assert db.execute("SELECT status FROM p64_visitor WHERE request_id=?",(VR,)).fetchone()==("pending",)
    assert db.execute("SELECT COUNT(*) FROM p64_attendance WHERE participant_id=?",(PV,)).fetchone()==(0,)
    db.execute("DROP TRIGGER p64_audit_error")
    p64.mutate(db,ADMIN,admin,"visitor.decide",decide("approve"),
               "P64-RETRY-EXPLICIT-001")
    db.execute("UPDATE p62_ledger SET status='confirmed' WHERE row_id=?",("P-"+PR,))
    denied(lambda:p64.mutate(db,ADMIN,admin,"visitor.decide",
            decide("reject",1),"P64-DENY-FINLOCK-0001"),"confirmed finance")
    db.execute("UPDATE p62_ledger SET status='open' WHERE row_id=?",("P-"+PR,))
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    denied(lambda:p64.mutate(db,ADMIN,admin,"visitor.decide",
            decide("reject",1),"P64-DENY-STALE-ROLE"),"admin old epoch after demotion")
    assert db.execute("SELECT status FROM p64_visitor WHERE request_id=?",(VR,)).fetchone()==("approved",)
    db.close()

def test_parallel(path):
    db,admin,member,_=setup(path)
    db.close()
    payload=request("VR-FAKE-PARALLEL01","PV-FAKE-PARALLEL01")
    def one(index):
        conn=p61.connect(path)
        try:
            return p64.mutate(conn,MEMBER,member,"visitor.request",payload,
                              "P64-SAME-OP-EIGHT-001")
        finally:
            conn.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        results=list(ex.map(one,range(8)))
    assert sum(x.get("reconciled_read_only",False) for x in results)==7
    assert sum(not x.get("reconciled_read_only",False) for x in results)==1
    q=p61.connect(path)
    assert q.execute("SELECT COUNT(*) FROM p64_visitor WHERE request_id=?",
                     ("VR-FAKE-PARALLEL01",)).fetchone()==(1,)
    assert q.execute("SELECT COUNT(*) FROM p64_operation WHERE operation_id=?",
                     ("P64-SAME-OP-EIGHT-001",)).fetchone()==(1,)
    q.close()

def main():
    source_checks()
    with tempfile.TemporaryDirectory(prefix="phase64-fake-participation-") as tmp:
        root=pathlib.Path(tmp)
        test_participation_guest_finance(root/"participant.sqlite")
        test_recovery_and_audit_rollback(root/"recovery.sqlite")
        test_parallel(root/"parallel.sqlite")
    print("PHASE64_SELF_ATTENDANCE_IDENTITY_AND_VERSION_LOCK_PASS")
    print("PHASE64_VISITOR_SPONSOR_APPROVAL_REJECTION_PAYMENT_MATCH_GUARDS_PASS")
    print("PHASE64_ATOMIC_AUDIT_ROLLBACK_OLD_ROLE_AND_EIGHT_PARALLEL_PASS")
    print("PHASE64_OFFLINE_ONLY_47_GAS_ONLY_NO_REAL_LINE_D1_SHEETS_OR_DEPLOY")

if __name__=="__main__":
    main()
