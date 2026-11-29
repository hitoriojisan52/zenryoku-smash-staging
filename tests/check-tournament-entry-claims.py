"""Offline candidate tests, entirely fictional. Not Worker/D1 integration."""
import sqlite3
from pathlib import Path
import tempfile
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
schema = Path(__file__).resolve().parents[1]/'d1-staging/app-native/tournament-entry-schema-candidate.sql'

def conn(path):
    c=sqlite3.connect(path, timeout=10)
    c.execute('PRAGMA foreign_keys=ON')
    return c

def add(c, aid, cat, member, tournament='t1'):
    c.execute('INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id) VALUES(?,?,?,?)',(aid,tournament,cat,'representative'))
    c.execute('INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES(?,?,1,?)',(aid,tournament,member))

def reject(c, fn):
    try:
        with c: fn()
    except sqlite3.IntegrityError: return
    raise AssertionError('Expected constraint rejection')

with tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)/'test.sqlite'
    c=conn(p); c.executescript("CREATE TABLE members(member_id TEXT PRIMARY KEY,active INTEGER,is_admin INTEGER,line_user_id TEXT);"); c.executescript(schema.read_text())
    with c:
        for t in ('t1','t2'):
            c.execute('INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES(?,?,?,?)',(t,'架空大会','2027-01-01','架空会場'))
            for k in ('single','double'):
                c.execute('INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count) VALUES(?,?,?,?)',(t,k,k,1 if k=='single' else 2))
        add(c,'a1','single','m1')
    reject(c,lambda:add(c,'a2','double','m1'))
    assert not c.execute("SELECT 1 FROM app_entry_applications WHERE application_id='a2'").fetchone()
    with c: c.execute("UPDATE app_entry_applications SET status='approved' WHERE application_id='a1'")
    reject(c,lambda:add(c,'a3','double','m1'))
    with c: add(c,'a4','single','m1','t2')
    with c: c.execute("UPDATE app_entry_applications SET status='rejected' WHERE application_id='a1'")
    with c: add(c,'a5','double','m1')
    reject(c,lambda:c.execute("UPDATE app_entry_applications SET status='pending' WHERE application_id='a1'"))
    reject(c,lambda:c.execute("UPDATE app_entry_players SET member_id='m2' WHERE application_id='a5'"))
    reject(c,lambda:c.execute("INSERT INTO app_entry_players(application_id,tournament_id,slot,external_name) VALUES('a5','t1',2,'架空選手')"))
    with c: c.execute("INSERT INTO app_entry_players(application_id,tournament_id,slot,external_name,external_consent) VALUES('a5','t1',2,'架空選手',1)")
    with c: add(c,'a6','double','m2')
    with c: c.execute("INSERT INTO app_entry_players(application_id,tournament_id,slot,external_name,external_consent) VALUES('a6','t1',2,'架空選手',1)")
    assert c.execute("SELECT COUNT(*) FROM app_entry_player_claims WHERE tournament_id='t1'").fetchone()[0]==2
    # A failed replacement must roll back the removed claim as well.
    def replace():
        c.execute("DELETE FROM app_entry_players WHERE application_id='a5' AND slot=1")
        c.execute("INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES('a5','t1',1,'m2')")
    reject(c,replace)
    assert c.execute("SELECT member_id FROM app_entry_players WHERE application_id='a5' AND slot=1").fetchone()==('m1',)
    assert c.execute("SELECT application_id FROM app_entry_player_claims WHERE tournament_id='t1' AND member_id='m1'").fetchone()==('a5',)
    gate=Barrier(2)
    def submit(aid):
        db=conn(p); gate.wait()
        try:
            with db: add(db,aid,'single','m3')
            return 'accepted'
        except sqlite3.IntegrityError: return 'duplicate'
        finally: db.close()
    with ThreadPoolExecutor(max_workers=2) as ex: results=list(ex.map(submit,['race1','race2']))
    assert sorted(results)==['accepted','duplicate']
    assert c.execute("SELECT COUNT(*) FROM app_entry_player_claims WHERE tournament_id='t1' AND member_id='m3'").fetchone()[0]==1
    c.close()
print('PASS: cross-category pending/approved uniqueness, rollback, tournament isolation, rejection/reapplication, terminal protection, external consent/no auto-link, concurrent submissions')
