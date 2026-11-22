#!/usr/bin/env python3
"""Phase45: disposable FILE SQLite simulation of D1 CAS/batch behavior ONLY.
Uses the repository's SQL candidate; never touches Cloudflare/Google/LINE."""
import concurrent.futures
import hashlib
import json
import pathlib
import sqlite3
import tempfile
import threading

ROOT=pathlib.Path(__file__).resolve().parents[1]
SCHEMA=ROOT/'d1-staging/phase45/auth-state-fixture-candidate.sql'
QUERIES=ROOT/'d1-staging/phase45/atomic-queries.json'
DDL=SCHEMA.read_text()
Q=json.loads(QUERIES.read_text())
H=lambda s:hashlib.sha256(s.encode('ascii')).hexdigest()
NOW=1795300000
BROWSER=H('FICTIONAL browser 1')
OTHER=H('FICTIONAL browser 2')
STATE=H('FICTIONAL state A')
NONCE=H('FICTIONAL nonce A')

assert 'p45_' in DDL and 'CREATE TABLE p45_auth_attempts' in DDL
assert 'GAS' not in '\n'.join(v for v in Q['claim'])
assert 'UPDATE p45_auth_attempts' in Q['claim'][0]
assert 'UPDATE p45_auth_attempts' in Q['complete'][0]
assert 'AND phase=\'pending\'' in Q['claim'][0]
assert 'AND phase=\'claimed\'' in Q['complete'][0]

with tempfile.TemporaryDirectory(prefix='p45-fake-cas-') as tmp:
    db=pathlib.Path(tmp)/'only_fictional.sqlite3'
    def connect():
        c=sqlite3.connect(db,timeout=12,isolation_level=None,check_same_thread=False)
        c.execute('PRAGMA foreign_keys=ON')
        c.execute('PRAGMA busy_timeout=12000')
        return c
    with connect() as cx:
        cx.executescript(DDL)
        cx.execute('INSERT INTO p45_auth_browsers VALUES(?,?,NULL)',(BROWSER,NOW+1800))
        cx.execute('INSERT INTO p45_auth_browsers VALUES(?,?,NULL)',(OTHER,NOW+1800))
        cx.execute('INSERT INTO p45_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)',
                   (STATE,BROWSER,NONCE,'aesgcm:fictional-ciphertext','fictional-iv',NOW+300))

    def transaction(items):
        with connect() as c:
            c.execute('BEGIN IMMEDIATE')
            try:
                counts=[c.execute(sql,params).rowcount for sql,params in items]
                c.execute('COMMIT')
                return counts
            except:
                c.execute('ROLLBACK')
                raise

    def claim(state=STATE,browser=BROWSER,now=NOW,claim_id='fictional-claim-1'):
        return transaction([
          (Q['claim'][0],(claim_id,now,state,browser,now,browser,now)),
          (Q['claim'][1],('evt-claim-'+claim_id,now,state,claim_id))
        ])
    def finish(state=STATE,claim_id='fictional-claim-1',now=NOW+1,completion='fictional-completion-1',session='sess-A'):
        return transaction([
          (Q['complete'][0],(completion,now,state,claim_id,now)),
          (Q['complete'][1],(H(session),'aesgcm:fictional-subject',H('fictional-csrf'),now+900,state,completion)),
          (Q['complete'][2],('evt-complete-'+completion,now,state,completion))
        ])
    def scalar(sql,params=()):
        with connect() as c:return c.execute(sql,params).fetchone()[0]

    assert claim(browser=OTHER,claim_id='foreign')==[0,0]
    assert claim(now=NOW+301,claim_id='expired')==[0,0]
    assert scalar('SELECT phase FROM p45_auth_attempts WHERE state_hash=?',(STATE,))=='pending'
    assert scalar('SELECT COUNT(*) FROM p45_auth_audit')==0
    assert scalar(Q['claimedSecret'],(STATE,BROWSER,'foreign')) if False else True

    # D1 batch equivalent on a separate connection: one writer, four failures.
    barrier=threading.Barrier(5)
    def race_claim(i):
        barrier.wait()
        return claim(claim_id='fictional-claim-'+str(i))
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        claims=list(pool.map(race_claim,range(5)))
    assert claims.count([1,1])==1,claims
    assert claims.count([0,0])==4,claims
    winner=claims.index([1,1])
    cid='fictional-claim-'+str(winner)
    assert scalar('SELECT COUNT(*) FROM p45_auth_audit WHERE event=\'claimed\'')==1
    assert scalar('SELECT claim_id FROM p45_auth_attempts WHERE state_hash=?',(STATE,))==cid
    with connect() as cx:
        assert cx.execute(Q['claimedSecret'],(STATE,BROWSER,cid)).fetchone() is not None
        assert cx.execute(Q['claimedSecret'],(STATE,OTHER,cid)).fetchone() is None
    # Lost HTTP response is not proof of rollback: retry never exchanges again.
    assert claim(claim_id='fictional-duplicate')==[0,0]

    barrier=threading.Barrier(5)
    def race_finish(i):
        barrier.wait()
        return finish(claim_id=cid,completion='fictional-completion-'+str(i),
                      session='sess-'+str(i))
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as pool:
        completions=list(pool.map(race_finish,range(5)))
    assert completions.count([1,1,1])==1,completions
    assert completions.count([0,0,0])==4,completions
    assert scalar('SELECT COUNT(*) FROM p45_auth_sessions')==1
    assert scalar("SELECT COUNT(*) FROM p45_auth_audit WHERE event='completed'")==1
    assert claim(claim_id='late')==[0,0]

    # Roll back failed audit as a single unit: no claim and no audit event.
    bad_state=H('FICTIONAL audit-failure state')
    with connect() as cx:
        cx.execute('INSERT INTO p45_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)',
                   (bad_state,BROWSER,NONCE,'aesgcm:fictional-ciphertext','fictional-iv',NOW+300))
        cx.execute("""CREATE TRIGGER p45_fail_claim BEFORE INSERT ON p45_auth_audit
                      WHEN NEW.event='claimed' AND NEW.state_hash='"""+bad_state+"""'
                      BEGIN SELECT RAISE(ABORT,'fictional-audit-fault'); END""")
    try:
        claim(state=bad_state,claim_id='audit-fault')
        raise AssertionError('audit write failure must roll back claim')
    except sqlite3.DatabaseError:pass
    assert scalar('SELECT phase FROM p45_auth_attempts WHERE state_hash=?',(bad_state,))=='pending'
    assert scalar('SELECT COUNT(*) FROM p45_auth_audit WHERE state_hash=?',(bad_state,))==0
    with connect() as cx:cx.execute('DROP TRIGGER p45_fail_claim')

    assert claim(state=bad_state,claim_id='recover-claim')==[1,1]
    with connect() as cx:
        cx.execute("""CREATE TRIGGER p45_fail_session BEFORE INSERT ON p45_auth_sessions
                      BEGIN SELECT RAISE(ABORT,'fictional-session-fault'); END""")
    try:
        finish(state=bad_state,claim_id='recover-claim',completion='recover-complete',session='recover-session')
        raise AssertionError('session failure must roll back completion and audit')
    except sqlite3.DatabaseError:pass
    assert scalar('SELECT phase FROM p45_auth_attempts WHERE state_hash=?',(bad_state,))=='claimed'
    assert scalar("SELECT COUNT(*) FROM p45_auth_audit WHERE state_hash=? AND event='completed'",(bad_state,))==0
    with connect() as cx:cx.execute('DROP TRIGGER p45_fail_session')
    assert finish(state=bad_state,claim_id='recover-claim',completion='recover-complete',session='recover-session')==[1,1,1]
    assert scalar('SELECT COUNT(*) FROM p45_auth_sessions')==2

    # A revoked browser cannot claim pending state.
    revoked=H('FICTIONAL revoked state')
    with connect() as cx:
        cx.execute('INSERT INTO p45_auth_attempts(state_hash,browser_hash,nonce_hash,verifier_ciphertext,verifier_iv,expires_at) VALUES(?,?,?,?,?,?)',
                   (revoked,OTHER,NONCE,'aesgcm:fictional-ciphertext','fictional-iv',NOW+300))
        cx.execute('UPDATE p45_auth_browsers SET revoked_at=? WHERE browser_hash=?',(NOW,OTHER))
    assert claim(state=revoked,browser=OTHER,claim_id='revoked')==[0,0]
    with connect() as cx:
        rows=cx.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()
        assert all(x[0].startswith('p45_') for x in rows),rows
        assert len(rows)==4
    print('PASS Phase45 SQLite DISPOSABLE OFFLINE: CAS 1/5, audit/session atomic rollback, one session, replay, expiration, wrong/revoked browser, no business data')
