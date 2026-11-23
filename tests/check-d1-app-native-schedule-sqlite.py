"""Verify actual schedule prepared SQL against the existing 20-table candidate schema (offline)."""
import pathlib
import re
import sqlite3

root = pathlib.Path(__file__).resolve().parent.parent
module = (root / 'd1-staging/app-native/schedule-read.mjs').read_text()
match = re.search(r"const SCHEDULE_SQL = \`([\s\S]*?)\`;", module)
assert match, "schedule SQL must remain an explicit fixed prepared statement"
sql = match.group(1)
conn = sqlite3.connect(':memory:')
conn.executescript((root / 'd1-staging/migrations/0002_business_skeleton.sql').read_text())
def insert(k, date, enabled):
    conn.execute('''INSERT INTO practices
    (practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version)
    VALUES (?,?,?,?,?,?,?,?,?)''', (k,date,'架空体育館','09:00','12:00',3,enabled,'',0))
insert('past','2026-11-23',1)
insert('today','2026-11-24',0)
insert('future','2026-12-01',1)
rows = conn.execute(sql, ('2026-11-24',)).fetchall()
assert [x[0] for x in rows] == ['today','future']
assert [x[6] for x in rows] == [0,1], 'unpublished must remain visible to member'
assert not conn.execute(sql, ('2027-01-01',)).fetchall()
print('app-native D1 schedule SQL: in-memory SQLite query PASS; no remote D1')
