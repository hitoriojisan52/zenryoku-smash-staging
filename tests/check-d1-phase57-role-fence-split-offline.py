#!/usr/bin/env python3
"""Phase57: candidate-only member/admin fence policy comparison in empty SQLite."""
import pathlib
import sqlite3
import tempfile

ROOT=pathlib.Path(__file__).resolve().parents[1]
MINIMAL=(ROOT/"d1-staging/phase53/minimal-new-app-fixture.sql").read_text()
BASE=(ROOT/"d1-staging/phase51/single-d1-authority-candidate.sql").read_text()
OLD_RULE=("status=CASE WHEN NEW.active=1 AND NEW.is_admin=1\n"
          "             THEN 'active' ELSE 'revoked' END")
SPLIT_RULE=("status=CASE WHEN NEW.active=1\n"
            "             THEN 'active' ELSE 'revoked' END")
ADMIN="M-FAKE-P57-ADMIN"
BACKUP="M-FAKE-P57-BACKUP"
USER="M-FAKE-P57-USER"
PEOPLE=[(ADMIN,"U"+"a"*32,1,"a"*64,"d"*64),
        (BACKUP,"U"+"b"*32,1,"b"*64,"e"*64),
        (USER,"U"+"c"*32,0,"c"*64,"f"*64)]
NOW=1000


def new_db(path, policy):
    db=sqlite3.connect(path,isolation_level=None)
    db.execute("PRAGMA foreign_keys=ON")
    db.executescript(MINIMAL)
    if policy=="historical":
        db.executescript(BASE)
    else:
        assert BASE.count(OLD_RULE)==1, "Phase51 role trigger changed; re-review required"
        db.executescript(BASE.replace(OLD_RULE,SPLIT_RULE))
    for member,subject,admin,scope,binding in PEOPLE:
        db.execute("""INSERT INTO members
         (member_id,display_name,line_user_id,active,is_admin,name_kana)
         VALUES (?,?,?,?,?,?)""",(member,"架空会員",subject,1,admin,"カクウ"))
        initial=("active" if admin or policy=="role_split_candidate" else "revoked")
        db.execute("INSERT INTO p51_authority_fence VALUES(?,?,?,?,?)",
                   (member,scope,binding,1,initial))
    return db


def session(db,member,identity,revision,expiry=100000):
    who=next(x for x in PEOPLE if x[0]==member)
    session_hash=(identity*64)[:64]
    cookie_hash=(identity.upper()*64)[:64]
    db.execute("""INSERT INTO p51_bff_session
       (session_hash,cookie_hash,member_id,owner_scope_hmac,
        browser_hash,csrf_hash,authority_revision,expires_at)
       VALUES(?,?,?,?,?,?,?,?)""",
       (session_hash,cookie_hash,member,who[3],
        "8"*64,"9"*64,revision,expiry))
    return session_hash,cookie_hash


def eligible(db, member, sess, cookie, level="member",now=NOW):
    role="AND m.is_admin=1" if level=="admin" else ""
    sql=f"""SELECT count(*) FROM members m
    JOIN p51_authority_fence f ON f.member_id=m.member_id
    JOIN p51_bff_session s ON s.member_id=m.member_id
    WHERE m.member_id=? AND m.active=1 {role}
      AND f.status='active'
      AND s.authority_revision=f.revision
      AND s.session_hash=? AND s.cookie_hash=?
      AND s.owner_scope_hmac=f.owner_scope_hmac
      AND s.browser_hash=? AND s.csrf_hash=?
      AND s.revoked_at IS NULL AND s.expires_at>?"""
    return db.execute(sql,(member,sess,cookie,"8"*64,"9"*64,now)).fetchone()[0]==1


def rejects(call,label):
    try:call()
    except sqlite3.IntegrityError:return
    raise AssertionError("accepted forbidden step: "+label)


def historical_scope(path):
    db=new_db(path,"historical")
    s,c=session(db,USER,"1",1)
    assert db.execute("SELECT active,is_admin FROM members WHERE member_id=?",
                      (USER,)).fetchone()==(1,0)
    assert db.execute("SELECT status FROM p51_authority_fence WHERE member_id=?",
                      (USER,)).fetchone()==("revoked",)
    # This is an admin-only Phase51 setup.opening research scope, NOT a
    # general authenticated member app: reusing it would falsely deny a user.
    assert not eligible(db,USER,s,c,level="member")
    admin_old,admin_cookie=session(db,ADMIN,"2",1)
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    assert db.execute("SELECT status,revision FROM p51_authority_fence WHERE member_id=?",
                      (ADMIN,)).fetchone()==("revoked",2)
    assert not eligible(db,ADMIN,admin_old,admin_cookie,level="member")
    db.close()


def split_policy_only_fictional(path):
    db=new_db(path,"role_split_candidate")
    s,c=session(db,USER,"3",1)
    assert eligible(db,USER,s,c,level="member")
    assert not eligible(db,USER,s,c,level="admin")
    assert not eligible(db,USER,s,"z"*64,level="member")
    assert not eligible(db,USER,s,c,level="member",now=100001)
    a1,c1=session(db,ADMIN,"4",1)
    assert eligible(db,ADMIN,a1,c1,level="admin")
    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    assert db.execute("SELECT status,revision FROM p51_authority_fence WHERE member_id=?",
                      (ADMIN,)).fetchone()==("active",2)
    assert not eligible(db,ADMIN,a1,c1,level="member") # old session revoked
    a2,c2=session(db,ADMIN,"5",2)
    assert eligible(db,ADMIN,a2,c2,level="member") # ONLY a new verified session
    assert not eligible(db,ADMIN,a2,c2,level="admin")
    # Directly revoking the fence must block even active members. Ignoring
    # status and checking only members.active would be unsafe.
    db.execute("""UPDATE p51_authority_fence SET revision=revision+1,
        status='revoked' WHERE member_id=?""",(ADMIN,))
    assert db.execute("SELECT revision FROM p51_authority_fence WHERE member_id=?",
                      (ADMIN,)).fetchone()==(3,)
    assert not eligible(db,ADMIN,a2,c2,level="member")
    a3,c3=session(db,ADMIN,"6",3)
    assert not eligible(db,ADMIN,a3,c3,level="member")
    assert db.execute("SELECT active FROM members WHERE member_id=?",
                      (ADMIN,)).fetchone()==(1,)

    # A future AUTHORIZED role grant must increment epoch; older revoked
    # cookies remain dead, and admin check still requires is_admin.
    db.execute("UPDATE members SET is_admin=1 WHERE member_id=?",(ADMIN,))
    assert db.execute("SELECT status,revision FROM p51_authority_fence WHERE member_id=?",
                      (ADMIN,)).fetchone()==("active",4)
    assert not eligible(db,ADMIN,a1,c1,level="admin")
    assert not eligible(db,ADMIN,a3,c3,level="admin")
    a4,c4=session(db,ADMIN,"7",4)
    assert eligible(db,ADMIN,a4,c4,level="admin")

    # Disabling a member revokes old sessions, then membership may be
    # restored only through a distinct authorized future admin workflow.
    db.execute("UPDATE members SET active=0 WHERE member_id=?",(USER,))
    assert not eligible(db,USER,s,c,level="member")
    assert db.execute("SELECT status,revision FROM p51_authority_fence WHERE member_id=?",
                      (USER,)).fetchone()==("revoked",2)
    db.execute("UPDATE members SET active=1 WHERE member_id=?",(USER,))
    assert not eligible(db,USER,s,c,level="member")
    fresh,cookie=session(db,USER,"a",3)
    assert eligible(db,USER,fresh,cookie,level="member")
    assert not eligible(db,USER,fresh,cookie,level="admin")

    db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",(ADMIN,))
    # Last admin remains protected even if another active member exists.
    rejects(lambda: db.execute("UPDATE members SET is_admin=0 WHERE member_id=?",
                              (BACKUP,)), "last active admin demotion")

    db.execute("DELETE FROM members WHERE member_id=?",(USER,))
    assert db.execute("SELECT status FROM p51_authority_fence WHERE member_id=?",
                      (USER,)).fetchone()==("revoked",)
    assert not eligible(db,USER,fresh,cookie,level="member")
    assert db.execute("SELECT revoked_at FROM p51_bff_session WHERE session_hash=?",
                      (fresh,)).fetchone()[0] is not None
    db.close()


if __name__=="__main__":
    with tempfile.TemporaryDirectory(prefix="phase57-role-split-fake-") as temp:
        folder=pathlib.Path(temp)
        historical_scope(folder/"historical.sqlite")
        split_policy_only_fictional(folder/"proposal.sqlite")
    print("PHASE57_HISTORICAL_ADMIN_ONLY_FENCE_IS_NOT_GENERAL_MEMBER_AUTH_PASS")
    print("PHASE57_CANDIDATE_ROLE_SPLIT_NEW_SESSION_REAUTH_AND_EPOCH_PASS")
    print("PHASE57_EXPLICIT_REVOKE_LAST_ADMIN_WITHDRAWAL_DENY_PASS")
    print("PHASE57_OFFLINE_COPY_ONLY_NO_ACTUAL_SQL_MIGRATION_LINE_OR_GAS_CHANGE")
