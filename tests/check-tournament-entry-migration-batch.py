"""Local SQLite rehearsal only; never connects to D1 or accepts credentials."""
from pathlib import Path
import hashlib
import json
import sqlite3
from contextlib import closing

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / 'd1-staging/app-native'
FILES = [APP / f'tournament-entry-{name}-migration-candidate.sql' for name in ('category-claims', 'schedules', 'document', 'guidance-notice')]

def split_sql(text):
    # SQLite recognizes trigger bodies and quoted semicolons, unlike split(';').
    buffer = ''
    statements = []
    for char in text:
        buffer += char
        if char == ';' and sqlite3.complete_statement(buffer):
            statements.append(buffer.strip())
            buffer = ''
    assert not buffer.strip(), 'Unexpected trailing SQL or comment; review before batching'
    return statements

sql = '\n'.join(p.read_text(encoding='utf-8') for p in FILES)
statements = split_sql(sql)
assert all(len(s.encode('utf-8')) <= 100000 for s in statements)
assert all(not s.lstrip().upper().startswith(('BEGIN ', 'COMMIT', 'ROLLBACK', 'PRAGMA')) for s in statements)

def fresh():
    db = sqlite3.connect(':memory:', isolation_level=None)
    db.execute('PRAGMA foreign_keys=ON')
    db.executescript('''CREATE TABLE members(member_id TEXT PRIMARY KEY,line_user_id TEXT,active INTEGER,is_admin INTEGER);
      CREATE TABLE app_smash_ticket_journal(operation_id TEXT,member_id TEXT,kind TEXT,source_id TEXT,delta INTEGER,at_raw TEXT,PRIMARY KEY(operation_id,member_id,kind));
      INSERT INTO app_smash_ticket_journal VALUES('old','a','tournament','duty',2,'2026-11-01T00:00:00.000Z');
      CREATE TABLE unrelated_finance(id TEXT PRIMARY KEY,amount INTEGER); INSERT INTO unrelated_finance VALUES('fictional',1234);''')
    db.executescript((APP/'tournament-entry-schema-candidate.sql').read_text(encoding='utf-8'))
    db.executescript('''INSERT INTO app_entry_tournaments(tournament_id,name,event_date,venue) VALUES('cup','架空大会','2027-02-01','架空体育館');
       INSERT INTO app_entry_categories(tournament_id,category_id,name,player_count,ranks_json) VALUES('cup','s','シングルス',1,'["1部","2部"]'),('cup','d','ダブルス',2,'[]');
       INSERT INTO app_entry_applications(application_id,tournament_id,category_id,owner_member_id,status) VALUES('a1','cup','s','a','approved');
       INSERT INTO app_entry_players(application_id,tournament_id,slot,member_id) VALUES('a1','cup',1,'a');
       INSERT INTO app_entry_reward_receipts VALUES('cup','a','a1',1,'2027-02-01T15:00:00.000Z','2027-02-02T00:00:00.000Z','r1');
       INSERT INTO app_smash_ticket_journal VALUES('SMASH-ENTRY:cup','a','tournament_entry','cup',5,'2027-02-02T00:00:00.000Z');''')
    db.execute('INSERT INTO app_entry_document_operations VALUES(?,?,?,?,?)',('doc','admin','a'*64,'{}','2027-01-01T00:00:00.000Z'))
    db.execute('INSERT INTO app_entry_submission_copies VALUES(?,?,?,?,?,?,?,?,?)',('cup',1,'doc',2027,'b'*64,'c'*64,'YQ==',1,1))
    return db

def snapshot(db):
    # Full dump is safe ONLY because this DB is an in-memory synthetic fixture.
    return '\n'.join(db.iterdump())

def batch(db, commands):
    db.execute('BEGIN IMMEDIATE')
    try:
        for statement in commands:
            db.execute(statement).fetchall()
        db.execute('COMMIT')
    except BaseException:
        db.execute('ROLLBACK')
        raise

# Inject failure at every boundary including the final SQL, before commit.
for n in range(len(statements)+1):
    with closing(fresh()) as db:
        previous = snapshot(db)
        try:
            batch(db, statements[:n]+["SELECT json_extract('FORCED_FAILURE','$.abort')"]+statements[n:])
        except sqlite3.OperationalError as e:
            assert 'malformed JSON' in str(e), (n, str(e))
        else:
            raise AssertionError(f'Unexpected successful failure injection {n}')
        assert snapshot(db)==previous, f'Rollback mismatch at {n}'
        assert db.execute('PRAGMA foreign_key_check').fetchall()==[]

with closing(fresh()) as db:
    old = {table: db.execute(f'SELECT * FROM {table} ORDER BY rowid').fetchall() for table in ('app_entry_applications','app_entry_players','app_entry_reward_receipts','app_entry_submission_copies','app_entry_document_operations','app_smash_ticket_journal','unrelated_finance')}
    # Use the actual ordered SQL statements in one transaction, not executescript.
    batch(db, statements)
    for table, rows in old.items():
        assert db.execute(f'SELECT * FROM {table} ORDER BY rowid').fetchall()==rows, table
    assert db.execute('SELECT tournament_id,category_id,member_id,application_id FROM app_entry_player_claims').fetchall()==[('cup','s','a','a1')]
    assert db.execute('PRAGMA foreign_key_check').fetchall()==[]
    migrated = snapshot(db)
    try: batch(db, statements)
    except sqlite3.Error: pass
    else: raise AssertionError('Repeat migration unexpectedly succeeded')
    assert snapshot(db)==migrated

# Existing corrupt derived claims must stop before any schema change.
with closing(fresh()) as db:
    db.execute("DELETE FROM app_entry_player_claims WHERE application_id='a1'")
    previous = snapshot(db)
    try: batch(db, statements)
    except sqlite3.OperationalError as e: assert 'malformed JSON' in str(e)
    else: raise AssertionError('Inconsistent claims unexpectedly accepted')
    assert snapshot(db)==previous

print(json.dumps({'status':'PASS','statements':len(statements),'rollback_boundaries':len(statements)+1,'max_statement_bytes':max(len(s.encode('utf-8')) for s in statements),'sql_bytes':len(sql.encode('utf-8')),'sql_sha256':hashlib.sha256(sql.encode('utf-8')).hexdigest(),'source_files':[{'file':p.name,'sha256':hashlib.sha256(p.read_bytes()).hexdigest()} for p in FILES],'scope':'synthetic SQLite only; no real D1 or network'},ensure_ascii=False))
