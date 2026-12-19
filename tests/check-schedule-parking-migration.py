import pathlib, sqlite3
db=sqlite3.connect(':memory:')
db.executescript('''
PRAGMA foreign_keys=ON;
CREATE TABLE practices(practice_id TEXT PRIMARY KEY);
INSERT INTO practices VALUES('PR-BASELINE');
CREATE TABLE members(member_id TEXT PRIMARY KEY,active INT NOT NULL);
INSERT INTO members VALUES('M-1',1),('M-2',1);
CREATE TABLE attendances(practice_id TEXT,participant_id TEXT);
CREATE TABLE operation_audit(operation TEXT,result_json TEXT);
''')
relative=pathlib.Path(__file__).resolve().parents[1]/'d1-staging/app-native/schedule-parking-migration-candidate.sql'
db.executescript(relative.read_text())
assert db.execute('SELECT parking_enabled,parking_open,parking_revision FROM practices').fetchone()==(0,0,0)
p='PR-BASELINE'
db.execute('UPDATE practices SET parking_enabled=1,parking_open=1')
db.execute("INSERT INTO practice_parking_requests VALUES(?, 'M-1','pending')",(p,))
assert db.execute('SELECT parking_revision FROM practices').fetchone()==(1,)
db.execute("UPDATE practice_parking_requests SET decision='allowed'")
assert db.execute('SELECT parking_revision FROM practices').fetchone()==(2,)
db.execute("""INSERT INTO operation_audit VALUES('attendance.submit','{"response":{"practiceId":"PR-BASELINE","participantId":"M-1","attendanceStatus":"absent"}}')""")
assert db.execute('SELECT COUNT(*) FROM practice_parking_requests').fetchone()==(0,)
db.execute("INSERT INTO practice_parking_requests VALUES(?, 'M-1','allowed')",(p,))
db.execute('UPDATE practices SET parking_enabled=0,parking_open=0')
assert db.execute('SELECT COUNT(*) FROM practice_parking_requests').fetchone()==(0,)
db.execute("INSERT INTO practice_parking_requests VALUES(?, 'M-2','allowed')",(p,))
db.execute("UPDATE members SET active=0 WHERE member_id='M-2'")
assert db.execute('SELECT COUNT(*) FROM practice_parking_requests').fetchone()==(0,)
print('Parking migration: defaults, revision, absence, disabled, inactive cleanup PASS')
