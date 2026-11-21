#!/usr/bin/env python3
"""No external access. All audit IDs and rows are FICTIONAL."""
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
db = sqlite3.connect(':memory:')
db.execute('PRAGMA foreign_keys=ON')
db.execute('PRAGMA recursive_triggers=OFF')
db.executescript((ROOT / 'd1-staging/analysis/phase27-history-read-audit-offline.sql').read_text())

def insert(event_id, actor, ref, outcome, reason):
    db.execute(
        'INSERT INTO phase27_synthetic_history_read_audit '
        '(event_id,actor_member_id,snapshot_ref,operation,outcome,reason_code,occurred_at_utc) '
        "VALUES(?,?,?,'history.read',?,?,'2099-11-22T10:01:00Z')",
        (event_id,actor,ref,outcome,reason)
    )

insert('AUDIT-FICTIONAL-001','MEMBER-FICTIONAL-001','SYNTHETIC-0001','allowed','ADMIN_CURRENT')
insert('AUDIT-FICTIONAL-002',None,None,'denied','NOT_AUTHORIZED')
assert db.execute('SELECT COUNT(*) FROM phase27_synthetic_history_read_audit').fetchone()[0] == 2

def rejected(sql, args=()):
    try:
        db.execute(sql,args)
    except sqlite3.IntegrityError:
        return
    raise AssertionError('unexpectedly accepted mutation')

rejected('UPDATE phase27_synthetic_history_read_audit SET outcome=?',('denied',))
rejected('DELETE FROM phase27_synthetic_history_read_audit')
rejected("INSERT OR REPLACE INTO phase27_synthetic_history_read_audit "
         "(event_id,actor_member_id,snapshot_ref,operation,outcome,reason_code,occurred_at_utc)"
         " VALUES('AUDIT-FICTIONAL-001',NULL,NULL,'history.read','denied','NOT_AUTHORIZED','2099-11-22T10:02:00Z')")
rejected("INSERT OR IGNORE INTO phase27_synthetic_history_read_audit "
         "(event_id,actor_member_id,snapshot_ref,operation,outcome,reason_code,occurred_at_utc)"
         " VALUES('AUDIT-FICTIONAL-001',NULL,NULL,'history.read','denied','NOT_AUTHORIZED','2099-11-22T10:02:00Z')")
rejected("INSERT INTO phase27_synthetic_history_read_audit "
         "(event_id,actor_member_id,snapshot_ref,operation,outcome,reason_code,occurred_at_utc)"
         " VALUES('AUDIT-FICTIONAL-003',NULL,NULL,'history.read','allowed','NOT_AUTHORIZED','2099-11-22T10:03:00Z')")
cols={r[1] for r in db.execute('PRAGMA table_info(phase27_synthetic_history_read_audit)')}
assert cols == {'event_id','actor_member_id','snapshot_ref','operation','outcome','reason_code','occurred_at_utc'}
assert db.execute('PRAGMA integrity_check').fetchone()[0] == 'ok'
print('PHASE27_HISTORY_READ_AUDIT_PASS: metadata-only fictional audit, deny/allow, append-only UPDATE/DELETE/REPLACE/IGNORE and invalid outcome rejected')
