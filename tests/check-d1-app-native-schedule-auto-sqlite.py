"""Run the *actual* app-native schedule.auto SQL in an isolated SQLite :memory: DB.
No real LINE, Cloudflare, Google, Worker, members, or money are touched.
The user-approved 25th window and atomic P-ledger/version/audit are checked.
"""
import hashlib
import json
import pathlib
import sqlite3
import subprocess

ROOT=pathlib.Path(__file__).resolve().parent.parent
node = ("import {AUTO_LEDGER_SQL,AUTO_PRACTICE_SQL,AUTO_AUDIT_SQL} "
        "from './d1-staging/app-native/schedule-auto.mjs';"
        "console.log(JSON.stringify({l:AUTO_LEDGER_SQL,p:AUTO_PRACTICE_SQL,"
        "a:AUTO_AUDIT_SQL}));")
SQL=json.loads(subprocess.check_output(
    ["node","--input-type=module","-e",node],cwd=ROOT,text=True))
ID='PR-synthetic0001'
ADMIN='M-SYN-auto'
SUB='U'+'e'*32

def new_db(date='2026-11-24', opening=1000):
    db=sqlite3.connect(':memory:',isolation_level=None)
    db.execute('PRAGMA foreign_keys=ON')
    for p in ('d1-staging/migrations/0002_business_skeleton.sql',
              'd1-staging/phase38/app-native-candidate.sql',
              'd1-staging/app-native/schedule-confirm-guards-candidate.sql',
              'd1-staging/app-native/schedule-auto-guards-candidate.sql'):
        db.executescript((ROOT/p).read_text())
    db.execute("INSERT INTO members(member_id,display_name,line_user_id,active,is_admin) "
               "VALUES(?,?,?,1,1)",(ADMIN,'架空',SUB))
    db.execute("""INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,
      expense_yen,balance_yen,kind,status,version)
      VALUES('SYN-OPEN','2026-11-21','架空初期残高',0,0,?,'opening','confirmed',1)""",
      (opening,))
    db.execute("""INSERT INTO app_setup_state(singleton_key,state,
      bootstrap_admin_member_id,opening_row_id,generation,operation_id,updated_at)
      VALUES('app','ready',?,'SYN-OPEN',2,'OP-syn-init-00001','2026-11-21T00:00:00Z')""",
      (ADMIN,))
    db.execute("""INSERT INTO practices(practice_id,practice_date,place,
      start_time,end_time,hours,enabled,remark,version)
      VALUES(?,?,'架空体育館','09:00','12:00',3,0,'',1)""",(ID,date))
    return db

def state(db):
    return (db.execute("SELECT practice_id,enabled,version,confirm_operation_id "
        "FROM practices ORDER BY practice_id").fetchall(),
      db.execute("SELECT row_id,kind,balance_yen,publish_operation_id,"
        "created_by_member_id FROM ledger_rows ORDER BY row_id").fetchall(),
      db.execute("SELECT operation_id,operation,actor_member_id,result_json "
        "FROM operation_audit ORDER BY operation_id").fetchall())

def batch(db, start='2026-11-24',end='2026-11-30',
          pid=ID,version=1, op=None, step=0, record_patch=None):
    if op is None:
        op='AUTO-'+hashlib.sha256(
            ('schedule.auto|'+pid+'|'+str(version)).encode()).hexdigest()
    record={'requestHash':'a'*64,'expectedVersion':version,
      'windowStart':start,'windowEnd':end,
      'response':{'action':'auto_confirm','practiceId':pid,
        'version':version+1,'ledgerCreated':True}}
    if record_patch:record.update(record_patch)
    db.execute('BEGIN IMMEDIATE')
    try:
        db.execute(SQL['l'],(op,pid,version,start,end))
        a=db.execute('SELECT changes()').fetchone()[0]
        if step==1:raise RuntimeError('synthetic lost write')
        db.execute(SQL['p'],(op,pid,version,op))
        b=db.execute('SELECT changes()').fetchone()[0]
        if step==2:raise RuntimeError('synthetic lost write')
        db.execute(SQL['a'],(op,'2026-11-24T00:00:00Z',
          pid,json.dumps(record)))
        c=db.execute('SELECT changes()').fetchone()[0]
        if step==3:raise RuntimeError('synthetic lost write')
        db.commit()
        return a,b,c
    except BaseException:
        db.rollback()
        raise

def rejects_unchanged(db,**kw):
    before=state(db)
    try:batch(db,**kw)
    except (sqlite3.DatabaseError,RuntimeError):pass
    else:raise AssertionError('must reject without partial data')
    assert state(db)==before,'all 3 writes must roll back'

# Current month is eligible even BEFORE 25 (covered by previous month's 25).
db=new_db()
assert batch(db)==(1,1,1)
assert db.execute("SELECT enabled,version FROM practices").fetchone()==(1,2)
assert db.execute("SELECT row_id,kind,balance_yen,created_by_member_id "
   "FROM ledger_rows WHERE kind='practice'").fetchone()==('P-'+ID,'practice',1000,None)
assert db.execute("SELECT operation,actor_member_id FROM operation_audit").fetchone()==(
  'schedule.auto',None)
rejects_unchanged(db)  # repeat must not create second P/audit
for stmt in ("UPDATE operation_audit SET result_json='{}' WHERE operation='schedule.auto'",
             "DELETE FROM operation_audit WHERE operation='schedule.auto'"):
    try:db.execute(stmt);raise AssertionError('audit mutable')
    except sqlite3.IntegrityError:pass

# Next month cannot be opened until November 25.
db=new_db(date='2026-12-15')
rejects_unchanged(db)
assert batch(db,start='2026-11-25',end='2026-12-31')==(1,1,1)
db=new_db(date='2027-01-01')
rejects_unchanged(db,start='2026-12-24',end='2026-12-31')
assert batch(db,start='2026-12-25',end='2027-01-31')==(1,1,1)

# Whole batch must rollback on interruption, conflicts and corrupt finance.
for step in (1,2,3):
    db=new_db();rejects_unchanged(db,step=step)
db=new_db();rejects_unchanged(db,version=2)
db=new_db();rejects_unchanged(db,end='2026-11-23')
db=new_db();rejects_unchanged(db,record_patch={'requestHash':'bad'})
db=new_db();rejects_unchanged(db,record_patch={'windowEnd':'2026-11-23'})
db=new_db()
# A changed opening anchor is a legitimate new balance in this synthetic DB;
# corruption must instead be a later ledger balance that breaks the chain.
db.execute("""INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,
 expense_yen,balance_yen,kind,status,version)
 VALUES('SYN-BAD','2026-11-22','架空立替',0,200,801,'reimbursement','confirmed',1)""")
rejects_unchanged(db)
db=new_db()
db.execute("""INSERT INTO ledger_rows(row_id,ledger_date,label,income_yen,
 expense_yen,balance_yen,kind,status,version)
 VALUES('SYN-LATER','2026-12-21','確定済',0,0,1000,'other','confirmed',1)""")
rejects_unchanged(db)
db=new_db()
db.execute("UPDATE app_setup_state SET state='admin_ready',opening_row_id=NULL")
rejects_unchanged(db)

# An unbacked enabled=1 direct write is still forbidden by manual's shared trigger.
db=new_db()
try:
    db.execute("UPDATE practices SET enabled=1,version=2,confirm_operation_id='AUTO-fake' "
               "WHERE practice_id=?",(ID,))
    raise AssertionError('unbacked direct public state')
except sqlite3.IntegrityError:pass

print('APP_NATIVE schedule.auto 25th window, atomic native SQL, ledger, audit and rollback PASS (SQLite memory only)')
