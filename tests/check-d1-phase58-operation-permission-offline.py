#!/usr/bin/env python3
"""Phase58: 47-current-route synthetic matrix + one-database TOCTOU/ownership tests."""
import concurrent.futures
import pathlib
import re
import sqlite3
import sys
import tempfile
import threading

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "d1-staging/phase58"))
from fictional_access_matrix import (
    GROUPS, OPERATION_GROUP, Denied, authorize_snapshot, cap_digest,
    new_fictional_file, open_fictional_file, synthetic_write,
)

A, B, D, M, X = ("M-FAKE-58-ADMIN-A", "M-FAKE-58-ADMIN-B",
                  "M-FAKE-58-DUTY", "M-FAKE-58-MEMBER", "M-FAKE-58-INACTIVE")
I = {x: "U"+(f"{i:x}"*32) for i,x in enumerate((A,B,D,M,X), start=1)}
UNREGISTERED, PENDING, INTERRUPTED = "U"+"a"*32, "U"+"b"*32, "U"+"c"*32
ADMIN_SESSION, BACKUP_SESSION, DUTY_SESSION, MEMBER_SESSION = "1"*64, "2"*64, "3"*64, "4"*64
BROWSER, CSRF = "b"*64, "c"*64
NOW = 1000
PRACTICE = "P-FAKE-58-ONE"
VISITOR = "VR-FAKE-58-00000001"
GUEST_TOKEN = "fictional_guest_capability_phase58_without_live_identity"


def server_identity(mid, sess, **extra):
    ctx = dict(verified_subject=I[mid], session_hash=sess,
               browser_hash=BROWSER, csrf_hash=CSRF, now=NOW)
    ctx.update(extra)
    return ctx


def refused(call, label, reason=None):
    try:
        call()
    except (Denied, sqlite3.IntegrityError) as exc:
        if reason is not None:
            actual = exc.code if isinstance(exc, Denied) else str(exc)
            assert reason in actual, (label, actual)
        return
    raise AssertionError("unsafe access accepted: "+label)


def verified_sources_not_guesses():
    worker = (ROOT/"cloudflare-worker/worker.js").read_text()
    gas = (ROOT/"gas-staging/コード.gs").read_text()
    access = (ROOT/"gas-staging/AccessAndGuestV160.gs").read_text()
    sources = {
        path: op for path,op in
        re.findall(r"^\s*'(/api/[^']+)':'([^']+)'", worker, flags=re.MULTILINE)
    }
    assert len(sources) == 47, ("worker route count drift", len(sources))
    assert set(sources.values()) == set(OPERATION_GROUP), (
        "must review any Worker route addition/removal/renaming",
        set(sources.values()) ^ set(OPERATION_GROUP))
    assert all(sum(op in v for v in GROUPS.values()) == 1 for op in sources.values())
    # Cross-check *source* dispatch boundaries, not just our desired catalog.
    for fragment in (
        "if(op==='member.apply'||body.op==='member.status')", # replaced by below independent assert
    ):
        assert isinstance(fragment, str)
    for fragment in (
        "if(body.op==='member.apply'||body.op==='member.status')",
        "member=member_(ss,body.lineUserId)",
        "if(op.indexOf('member.manage.')===0)",
        "if(op==='visitor.register'||op==='visitor.request')",
        "if(op==='visitor.modify')",
        "if(op==='visitor.admin.list')",
        "if(op==='visitor.decide')",
        "requireDuty_(member);",
        "if(member.role!=='admin')fail_('FORBIDDEN','確定解除",
        "if(op==='match.get'||op==='match.line')",
        "if(member.role!=='duty'&&member.role!=='admin')",
        "if(r.requestedByMemberId!==member.memberId)" if False else
          "if(r.requestedByMemberId!==member.memberId)",
    ):
        if "requestedByMemberId" in fragment:
            assert fragment in gas
        else:
            assert fragment in gas, "GAS contract drift: "+fragment
    assert "if(member.role!=='admin')fail_('FORBIDDEN','管理者権限が必要です')" in access
    assert "if(bool_(m[4]))return 'admin'" in access
    assert "return membership.some(" in access
    assert "if(op==='member.manage.withdraw')" in access
    assert "accessAdmin16_(member);" in access
    assert "function accessShareIssue16_" in access
    assert "function accessShareRevoke16_" in access
    assert "if(!tokenMatch)return" not in worker # current token check has guest exception
    assert "const isGuest=op==='match.guest.get';" in worker
    assert "GAS_ONLY" in (ROOT/"tests/check-d1-phase38-route-contract.cjs").read_text()


def fake_db(path):
    db = new_fictional_file(path)
    for mid in (A,B,D,M,X):
        db.execute("INSERT INTO p58_member VALUES(?,?,?,?,?,?)",
                   (mid,I[mid],0 if mid==X else 1,1 if mid in (A,B) else 0,0,1))
    db.execute("INSERT INTO p58_duty_team VALUES(?,1)",("T-ROLE-DUTY",))
    db.execute("INSERT INTO p58_membership VALUES(?,?,1)",(D,"T-ROLE-DUTY"))
    db.execute("INSERT INTO p58_membership VALUES(?,?,0)",(M,"T-ROLE-DUTY"))
    for mid,session in ((A,ADMIN_SESSION),(B,BACKUP_SESSION),
                        (D,DUTY_SESSION),(M,MEMBER_SESSION)):
        add_session(db, mid, session)
    db.execute("INSERT INTO p58_practice_guard VALUES(?,1,0,0,0)",(PRACTICE,))
    db.execute("INSERT INTO p58_visitor VALUES(?,?,?,2,0,0)",
               (VISITOR,M,"approved"))
    db.execute("INSERT INTO p58_guest VALUES(?,?,0,1)",
               (cap_digest(GUEST_TOKEN),NOW+3600))
    db.execute("INSERT INTO p58_request VALUES(?,?)",(PENDING,"pending"))
    db.execute("INSERT INTO p58_request VALUES(?,?)",
               (INTERRUPTED,"withdrawal_processing"))
    return db


def add_session(db, member_id, session_hash):
    epoch = db.execute("SELECT auth_epoch FROM p58_member WHERE member_id=?",
                       (member_id,)).fetchone()[0]
    db.execute("INSERT INTO p58_session VALUES(?,?,?,?,?,?,?,0)",
               (session_hash,member_id,I[member_id],epoch,BROWSER,CSRF,NOW+5000))


def route_policy_matrix(path):
    db = fake_db(path)
    for op, group in OPERATION_GROUP.items():
        if group in ("pre_registration", "guest_capability", "legacy_staging_exception"):
            continue
        for mid, session, role in (
            (M,MEMBER_SESSION,"member"),(D,DUTY_SESSION,"duty"),
            (A,ADMIN_SESSION,"admin")):
            data = {}
            if op == "ledger.change":
                data = {"action":"confirm"}
            elif op == "member.manage.withdraw":
                data = {"memberId":M,"confirmMemberId":M,
                        "operationId":"00000000-0000-4000-8000-000000000058"}
            elif op == "visitor.modify":
                data = {"requestId":VISITOR,"action":"edit","expectedVersion":2}
            elif op == "attendance.submit":
                data = {"operationId":"OP-58-MEMBER","practiceId":PRACTICE,
                        "attending":True,"memo":""}
            kwargs = server_identity(mid,session,payload=data,withdraw_gate=True)
            expected = ((group == "registered_member" and
                         (op != "visitor.modify" or mid == M)) or
                        (group == "duty_or_admin" and role != "member") or
                        (group == "admin_only" and role == "admin"))
            if expected:
                proof=authorize_snapshot(db,op,**kwargs)
                assert proof["allowed"] and proof["member_id"]==mid,(op,mid)
            else:
                refused(lambda: authorize_snapshot(db,op,**kwargs),
                        "least-privilege route "+op+"/"+role)
    # Distinguish public match state from internal history/operation metadata.
    assert not authorize_snapshot(db,"match.get",**server_identity(M,MEMBER_SESSION))["expose_private_match_state"]
    assert authorize_snapshot(db,"match.get",**server_identity(D,DUTY_SESSION))["expose_private_match_state"]
    assert authorize_snapshot(db,"match.get",**server_identity(A,ADMIN_SESSION))["expose_private_match_state"]
    # The stage-only historical route is NEVER a general-app grant.
    refused(lambda: authorize_snapshot(db,"stage.selfRole",
            **server_identity(A,ADMIN_SESSION)),"legacy stage role bypass",
            "stage_only_not_future_d1_grant")
    refused(lambda: authorize_snapshot(db,"nonexistent.op",
            **server_identity(A,ADMIN_SESSION)),"unlisted route")
    # Admin withdrawal is not authorized merely because admin is true.
    refused(lambda: authorize_snapshot(db,"member.manage.withdraw",
            **server_identity(A,ADMIN_SESSION)),"withdraw opt-in required")
    db.close()


def identity_and_dynamic_constraints(path):
    db=fake_db(path)
    status=authorize_snapshot(db,"member.status",verified_subject=UNREGISTERED)
    assert status["status"]=="not_requested"
    assert authorize_snapshot(db,"member.apply",verified_subject=UNREGISTERED)["kind"]=="new_application_candidate"
    assert authorize_snapshot(db,"member.apply",verified_subject=PENDING)["kind"]=="no_new_application"
    assert authorize_snapshot(db,"member.apply",verified_subject=I[M])["status"]=="approved"
    assert authorize_snapshot(db,"member.status",verified_subject=I[X])["status"]=="inactive"
    refused(lambda: authorize_snapshot(db,"member.apply",verified_subject=I[X]),
            "inactive cannot reapply")
    assert authorize_snapshot(db,"member.status",verified_subject=INTERRUPTED)["status"]=="withdrawal_processing"
    refused(lambda: authorize_snapshot(db,"member.apply",verified_subject=INTERRUPTED),
            "interrupted withdrawal cannot be treated as clean rejoin")
    refused(lambda: authorize_snapshot(db,"session",verified_subject=UNREGISTERED),
            "unregistered cannot access registered APIs")
    refused(lambda: authorize_snapshot(db,"member.apply",verified_subject="not-line"),
            "unverified subject not accepted")
    refused(lambda: authorize_snapshot(db,"visitor.admin.list",
            **server_identity(M,MEMBER_SESSION,payload={"role":"admin"})),
            "client spoofed admin")
    refused(lambda: authorize_snapshot(db,"session",
            **server_identity(M,ADMIN_SESSION)),"other subject's cookie")
    refused(lambda: authorize_snapshot(db,"session",
            **server_identity(M,MEMBER_SESSION,csrf_hash="e"*64)),"csrf mismatch")
    refused(lambda: authorize_snapshot(db,"session",
            **server_identity(M,MEMBER_SESSION,browser_hash="e"*64)),"browser mismatch")
    refused(lambda: authorize_snapshot(db,"session",
            **server_identity(M,MEMBER_SESSION,now=NOW+9000)),"expired")
    refused(lambda: authorize_snapshot(db,"session",
            **server_identity(X,"5"*64)),"inactive member session")
    # Guest token never makes someone an authenticated member.
    assert authorize_snapshot(db,"match.guest.get",guest_token=GUEST_TOKEN)["kind"]=="guest_read_only"
    refused(lambda: authorize_snapshot(db,"match.guest.get",
            guest_token="incorrect"),"wrong guest capability")
    refused(lambda: authorize_snapshot(db,"roster.line",guest_token=GUEST_TOKEN),
            "guest token not an identity")
    db.execute("UPDATE p58_guest SET revoked=1")
    refused(lambda: authorize_snapshot(db,"match.guest.get",guest_token=GUEST_TOKEN),
            "revoked guest token")
    db.execute("UPDATE p58_guest SET revoked=0,practice_enabled=0")
    refused(lambda: authorize_snapshot(db,"match.guest.get",guest_token=GUEST_TOKEN),
            "disabled practice guest read")
    # Withdrawal permission depends on the target and confirmation, not admin alone.
    withdraw={"memberId":M,"confirmMemberId":M,
              "operationId":"00000000-0000-4000-8000-000000000058"}
    assert authorize_snapshot(db,"member.manage.withdraw",
            **server_identity(A,ADMIN_SESSION,payload=withdraw,withdraw_gate=True))["allowed"]
    for bad in (
       dict(withdraw,confirmMemberId=D),
       dict(withdraw,memberId=A,confirmMemberId=A),
       dict(withdraw,memberId=B,confirmMemberId=B),
       dict(withdraw,operationId="not-a-v4-uuid"),
    ):
        refused(lambda v=bad: authorize_snapshot(db,"member.manage.withdraw",
            **server_identity(A,ADMIN_SESSION,payload=v,withdraw_gate=True)),
            "withdrawal target or operation ID invalid")
    refused(lambda: authorize_snapshot(db,"member.manage.withdraw",
            **server_identity(D,DUTY_SESSION,payload=withdraw,withdraw_gate=True)),
            "duty cannot withdraw members")
    # Own attendance never trusts a client-supplied member/category/lock.
    own=dict(operationId="OP-58-ATTEND",practiceId=PRACTICE,attending=True,memo="")
    assert authorize_snapshot(db,"attendance.submit",
            **server_identity(M,MEMBER_SESSION,payload=own))["allowed"]
    for illegal in ("memberId","lineUserId","category","matchLocked","ledgerConfirmed"):
        refused(lambda key=illegal: authorize_snapshot(db,"attendance.submit",
             **server_identity(M,MEMBER_SESSION,payload=dict(own,**{key:"admin"}))),
            "attendance caller-supplied "+illegal)
    db.execute("UPDATE p58_practice_guard SET match_locked=1")
    refused(lambda: authorize_snapshot(db,"attendance.submit",
            **server_identity(M,MEMBER_SESSION,payload=own)),"match lock from DB")
    db.execute("UPDATE p58_practice_guard SET match_locked=0,ledger_confirmed=1")
    refused(lambda: authorize_snapshot(db,"attendance.submit",
            **server_identity(M,MEMBER_SESSION,payload=own)),"ledger confirmed from DB")
    # Visitor ownership, approved edit / pending delete, optimistic version.
    request=dict(requestId=VISITOR, action="edit",expectedVersion=2)
    assert authorize_snapshot(db,"visitor.modify",
            **server_identity(M,MEMBER_SESSION,payload=request))["allowed"]
    refused(lambda: authorize_snapshot(db,"visitor.modify",
            **server_identity(D,DUTY_SESSION,payload=request)),
            "registered duty member cannot edit another sponsor's visitor")
    refused(lambda: authorize_snapshot(db,"visitor.modify",
            **server_identity(M,MEMBER_SESSION,
                 payload=dict(request,expectedVersion=1))),
            "stale guest version")
    refused(lambda: authorize_snapshot(db,"visitor.modify",
            **server_identity(M,MEMBER_SESSION,payload=dict(request,action="delete"))),
            "approved guest cannot be withdrawn as pending")
    db.execute("UPDATE p58_visitor SET status='pending' WHERE request_id=?",(VISITOR,))
    assert authorize_snapshot(db,"visitor.modify",
            **server_identity(M,MEMBER_SESSION,payload=dict(request,action="delete")))["allowed"]
    refused(lambda: authorize_snapshot(db,"visitor.modify",
            **server_identity(M,MEMBER_SESSION,payload=request)),
            "pending cannot edit as approved")
    db.execute("UPDATE p58_visitor SET status='approved',ledger_confirmed=1")
    refused(lambda: authorize_snapshot(db,"visitor.modify",
            **server_identity(M,MEMBER_SESSION,payload=request)),
            "confirmed ledger visitor lock")
    db.execute("UPDATE p58_visitor SET ledger_confirmed=0,match_locked=1")
    refused(lambda: authorize_snapshot(db,"visitor.modify",
            **server_identity(M,MEMBER_SESSION,payload=request)),
            "active match visitor lock")
    # Only admin can unlock the ledger, even when duty can confirm it.
    assert authorize_snapshot(db,"ledger.change",
            **server_identity(D,DUTY_SESSION,payload={"action":"confirm"}))["allowed"]
    refused(lambda: authorize_snapshot(db,"ledger.change",
            **server_identity(D,DUTY_SESSION,payload={"action":"unlock"})),
            "ledger unlock is admin-only")
    assert authorize_snapshot(db,"ledger.change",
            **server_identity(A,ADMIN_SESSION,payload={"action":"unlock"}))["allowed"]
    db.close()


def role_epoch_and_rejoin(path):
    db=fake_db(path)
    # Disable duty team, revoke all captured sessions and increment epoch.
    db.execute("UPDATE p58_duty_team SET enabled=0 WHERE team_id=?",("T-ROLE-DUTY",))
    refused(lambda: authorize_snapshot(db,"ledger.list",
            **server_identity(D,DUTY_SESSION)),"disabled team must revoke old cookie")
    add_session(db,D,"6"*64)
    assert authorize_snapshot(db,"session",
           **server_identity(D,"6"*64))["role_from_db"]=="member"
    refused(lambda: authorize_snapshot(db,"ledger.list",
            **server_identity(D,"6"*64)),"new session is not duty")
    db.execute("UPDATE p58_duty_team SET enabled=1 WHERE team_id=?",("T-ROLE-DUTY",))
    refused(lambda: authorize_snapshot(db,"ledger.list",
            **server_identity(D,"6"*64)),"old general session cannot become duty")
    add_session(db,D,"7"*64)
    assert authorize_snapshot(db,"ledger.list",
           **server_identity(D,"7"*64))["role_from_db"]=="duty"

    # Admin demotion invalidates old session and yields member-only new login.
    db.execute("UPDATE p58_member SET is_admin=0 WHERE member_id=?",(A,))
    refused(lambda: authorize_snapshot(db,"session",
            **server_identity(A,ADMIN_SESSION)),"old admin cookie after demotion")
    add_session(db,A,"8"*64)
    assert authorize_snapshot(db,"session",
            **server_identity(A,"8"*64))["role_from_db"]=="member"
    refused(lambda: authorize_snapshot(db,"member.manage.list",
            **server_identity(A,"8"*64)),"demoted actor cannot manage")
    refused(lambda: db.execute("UPDATE p58_member SET is_admin=0 WHERE member_id=?",(B,)),
            "last admin protected")
    db.execute("UPDATE p58_member SET is_admin=1 WHERE member_id=?",(A,))
    refused(lambda: authorize_snapshot(db,"member.manage.list",
            **server_identity(A,ADMIN_SESSION)),"revived old admin session")
    refused(lambda: authorize_snapshot(db,"member.manage.list",
            **server_identity(A,"8"*64)),"upgraded role needs new session")
    add_session(db,A,"9"*64)
    assert authorize_snapshot(db,"member.manage.list",
           **server_identity(A,"9"*64))["role_from_db"]=="admin"

    # Explicit fence revoke must win even over active status and admin team.
    db.execute("UPDATE p58_member SET explicitly_revoked=1 WHERE member_id=?",(M,))
    refused(lambda: authorize_snapshot(db,"attendance.mine",
            **server_identity(M,MEMBER_SESSION)),"explicitly revoked active user")

    # Withdrawal removes account, never resurrects its old memberId/session.
    db.execute("DELETE FROM p58_membership WHERE member_id=?",(M,))
    db.execute("DELETE FROM p58_member WHERE member_id=?",(M,))
    refused(lambda: authorize_snapshot(db,"session",
            **server_identity(M,MEMBER_SESSION)),"removed member")
    new_id="M-FAKE-58-REJOIN"
    db.execute("INSERT INTO p58_member VALUES(?,?,?,?,?,?)",
               (new_id,I[M],1,0,0,1))
    refused(lambda: authorize_snapshot(db,"attendance.mine",
            **server_identity(M,MEMBER_SESSION)),"historical cookie after new ID")
    # The new ID is created only by a future approved registration operation,
    # outside this fixture. Creating it here is an isolated synthetic injection.
    db.execute("INSERT INTO p58_session VALUES(?,?,?,?,?,?,?,0)",
               ("a"*64,new_id,I[M],1,BROWSER,CSRF,NOW+5000))
    assert authorize_snapshot(db,"session",**server_identity(M,"a"*64))["member_id"]==new_id
    db.close()


def same_transaction_audit_cas(path):
    db=fake_db(path)
    who=server_identity(D,DUTY_SESSION,payload={"action":"confirm"})
    try:
        db.execute("""CREATE TRIGGER p58_fixture_audit_fail BEFORE INSERT
                      ON p58_mutation BEGIN
                         SELECT RAISE(ABORT,'fixture_forced_audit_rollback');
                      END;""")
        refused(lambda: synthetic_write(db,"ledger.change","OP-FAKE-58-01","P-FAKE-58-ONE",
                         **who),"audit-storage failure")
        assert db.execute("SELECT count(*) FROM p58_operation_audit").fetchone()[0]==0
        assert db.execute("SELECT count(*) FROM p58_mutation").fetchone()[0]==0
    finally:
        db.execute("DROP TRIGGER IF EXISTS p58_fixture_audit_fail")
    db.close()

    barrier=threading.Barrier(8)
    def submit(_):
        d=open_fictional_file(path)
        try:
            barrier.wait(timeout=10)
            return synthetic_write(d,"ledger.change","OP-FAKE-58-RACE",
                                   "P-FAKE-58-ONE",**who)
        finally:d.close()
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        results=list(pool.map(submit,range(8)))
    assert results.count("fictional_insert_recorded")==1,results
    assert results.count("existing_same_operation_read_only")==7,results
    db=open_fictional_file(path)
    assert db.execute("SELECT count(*) FROM p58_operation_audit").fetchone()[0]==1
    assert db.execute("SELECT count(*) FROM p58_mutation").fetchone()[0]==1
    refused(lambda: synthetic_write(db,"ledger.change","OP-FAKE-58-RACE",
            "P-OTHER-58",**who),"operation ID cannot be redirected")
    refused(lambda: synthetic_write(db,"ledger.change","OP-FAKE-58-RACE",
            "P-FAKE-58-ONE",**server_identity(A,ADMIN_SESSION,
            payload={"action":"confirm"})),"operation ID cannot change actor")
    for read_or_special in ("session", "match.get", "match.operation",
                            "match.share.issue", "member.manage.withdraw"):
        refused(lambda op=read_or_special: synthetic_write(db,op,"OP-58-SPECIAL",
                "TARGET",**who),"generic idempotent write forbidden for "+read_or_special)

    # Same-transaction role/epoch check on writes: revoking duty happens
    # before the write lock and cannot be hidden by a stale cached client role.
    db.execute("UPDATE p58_duty_team SET enabled=0 WHERE team_id=?",("T-ROLE-DUTY",))
    refused(lambda: synthetic_write(db,"ledger.change","OP-FAKE-58-AFTER-REVOKE",
            "P-FAKE-58-ONE",**who),"duty revoked before mutation")
    assert db.execute("SELECT count(*) FROM p58_mutation").fetchone()[0]==1
    db.close()


if __name__=="__main__":
    verified_sources_not_guesses()
    with tempfile.TemporaryDirectory(prefix="phase58-fictional-one-sqlite-") as tmp:
        root=pathlib.Path(tmp)
        route_policy_matrix(root/"routes.sqlite")
        identity_and_dynamic_constraints(root/"identity.sqlite")
        role_epoch_and_rejoin(root/"roles.sqlite")
        same_transaction_audit_cas(root/"atomic.sqlite")
    print("PHASE58_EXACT_47_WORKER_GAS_OPERATION_GROUPS_AND_STAGE_ISOLATION_PASS")
    print("PHASE58_GUEST_MEMBER_DUTY_ADMIN_OWNERSHIP_LEDGER_MATCH_LOCK_PASS")
    print("PHASE58_SERVER_IDENTITY_SESSION_ROLE_EPOCH_CSRF_WITHDRAW_REJOIN_PASS")
    print("PHASE58_8_PARALLEL_1_WRITE_7_READONLY_REPLAYS_AUDIT_ROLLBACK_PASS")
    print("PHASE58_OFFLINE_SQLITE_ONLY_NO_ACTUAL_LINE_OIDC_D1_ROUTE_OR_PRODUCTION")
