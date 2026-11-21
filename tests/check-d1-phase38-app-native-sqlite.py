#!/usr/bin/env python3
"""Phase38 app-native D1 candidate: OFFLINE synthetic SQLite only.

Does not read Google source or call Cloudflare, GAS, Worker, LINE or production.
The SQL is NOT in migrations and this is NOT a live authenticated Worker API.
"""
from pathlib import Path
import sqlite3

ROOT = Path(__file__).resolve().parents[1]
DB = sqlite3.connect(":memory:")
DB.execute("PRAGMA foreign_keys=ON")
for source in (
    "d1-staging/migrations/0001_bootstrap_probe.sql",
    "d1-staging/migrations/0002_business_skeleton.sql",
    "d1-staging/phase38/app-native-candidate.sql",
):
    DB.executescript((ROOT / source).read_text(encoding="utf8"))

tables = {x[0] for x in DB.execute(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
)}
assert "app_setup_state" in tables and len(tables) == 22, tables  # 20 + probe + setup
assert all(DB.execute(f"SELECT COUNT(*) FROM {name}").fetchone()[0] == 0 for name in tables)
assert all(name not in (ROOT / "d1-staging/phase38/app-native-candidate.sql").read_text()
           for name in ("source_provenance", "legacy_sheet", "original_g_value"))
assert all(idx in {row[0] for row in DB.execute(
    "SELECT name FROM sqlite_master WHERE type='index'")}
           for idx in ("ux_p38_practice_date", "ux_p38_one_opening",
                       "ux_p38_one_practice_ledger", "ix_p38_ledger_business_order"))

def reject_integrity(action):
    DB.execute("SAVEPOINT reject_case")
    failed = False
    try:
        action()
    except sqlite3.IntegrityError:
        failed = True
    finally:
        DB.execute("ROLLBACK TO reject_case")
        DB.execute("RELEASE reject_case")
    assert failed, "Missing DB-level uniqueness/FK/CHECK protection"

# There is NO default admin, no default amount and no automatic opening row.
assert DB.execute("SELECT COUNT(*) FROM members").fetchone()[0] == 0
assert DB.execute("SELECT COUNT(*) FROM ledger_rows").fetchone()[0] == 0
assert DB.execute("SELECT COUNT(*) FROM app_setup_state").fetchone()[0] == 0

# Fictional example of a *future server-verified* first-admin operation.
# Authentication and one-time bootstrap authorization MUST be done by Worker.
with DB:
    DB.execute("""INSERT INTO members(member_id,display_name,line_user_id,active,is_admin,name_kana)
                  VALUES('M-FICTIVE-ADMIN','架空管理者','U-FICTIVE-ONLY',1,1,'カクウカンリシャ')""")
    DB.execute("""INSERT INTO app_setup_state(
                    singleton_key,state,bootstrap_admin_member_id,generation,operation_id,updated_at)
                  VALUES('app','admin_ready','M-FICTIVE-ADMIN',1,'OP-ADMIN-ONE','2027-01-01T00:00:00+09:00')""")
    DB.execute("""INSERT INTO operation_audit(
                    operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json)
                  VALUES('OP-ADMIN-ONE','setup.admin','M-FICTIVE-ADMIN',
                         '2027-01-01T00:00:00+09:00','app','{}')""")
reject_integrity(lambda: DB.execute("""UPDATE app_setup_state
    SET state='ready',opening_row_id='MISSING' WHERE singleton_key='app'"""))
reject_integrity(lambda: DB.execute("""INSERT INTO app_setup_state(
    singleton_key,state,bootstrap_admin_member_id,operation_id,updated_at)
    VALUES('app','admin_ready','M-OTHER','OP-DOUBLE','2027-01-01')"""))

# Explicit app-entered initial balance and date (synthetic; NOT old sheet value).
# No implicit 0 yen, old formula, or inferred historical transaction date.
with DB:
    DB.execute("""INSERT INTO ledger_rows(
        row_id,ledger_date,label,income_yen,expense_yen,balance_yen,
        kind,status,version)
        VALUES('OPENING-NEW','2027-01-01','アプリで入力した初期残高',
               0,0,12000,'opening','confirmed',1)""")
    updated = DB.execute("""UPDATE app_setup_state
        SET state='ready', opening_row_id='OPENING-NEW',
            generation=generation+1,operation_id='OP-OPENING-TWO',
            updated_at='2027-01-01T00:01:00+09:00'
        WHERE singleton_key='app' AND state='admin_ready' AND generation=1""")
    assert updated.rowcount == 1
    DB.execute("""INSERT INTO operation_audit(
        operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json)
        VALUES('OP-OPENING-TWO','setup.opening','M-FICTIVE-ADMIN',
               '2027-01-01T00:01:00+09:00','OPENING-NEW','{}')""")
assert DB.execute("SELECT state FROM app_setup_state").fetchone()[0] == "ready"
reject_integrity(lambda: DB.execute(
    "UPDATE ledger_rows SET balance_yen=-1 WHERE row_id='OPENING-NEW'"))
reject_integrity(lambda: DB.execute(
    "UPDATE ledger_rows SET balance_yen=1.5 WHERE row_id='OPENING-NEW'"))
reject_integrity(lambda: DB.execute(
    "UPDATE ledger_rows SET income_yen=2 WHERE row_id='OPENING-NEW'"))
assert DB.execute("SELECT balance_yen FROM ledger_rows WHERE row_id='OPENING-NEW'").fetchone()[0] == 12000

assert DB.execute("""UPDATE app_setup_state SET generation=100
    WHERE singleton_key='app' AND generation=1""").rowcount == 0
reject_integrity(lambda: DB.execute("""INSERT INTO ledger_rows(
    row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version)
    VALUES('OPENING-DOUBLE','2027-01-01','二重初期残高',0,0,0,'opening','open',1)"""))
reject_integrity(lambda: DB.execute(
    "DELETE FROM ledger_rows WHERE row_id='OPENING-NEW'"))

# Current app: newly registered schedule starts unpublished; one date per
# schedule, and publication must create exactly one matching P-<practiceId>.
with DB:
    DB.execute("""INSERT INTO practices(
        practice_id,practice_date,place,start_time,end_time,hours,enabled,version)
        VALUES('PR-FICTIVE-01','2027-01-02','架空体育館','09:00','13:00',4,0,1)""")
assert DB.execute("SELECT enabled FROM practices").fetchone()[0] == 0
reject_integrity(lambda: DB.execute("""INSERT INTO practices(
    practice_id,practice_date,place,start_time,end_time,hours,enabled,version)
    VALUES('PR-FICTIVE-02','2027-01-02','架空別会場','15:00','17:00',2,0,1)"""))
with DB:
    changed = DB.execute("""UPDATE practices SET enabled=1,version=version+1
        WHERE practice_id='PR-FICTIVE-01' AND version=1 AND enabled=0""")
    assert changed.rowcount == 1
    DB.execute("""INSERT INTO ledger_rows(
        row_id,ledger_date,label,income_yen,expense_yen,balance_yen,
        kind,practice_id,status,version)
        VALUES('P-PR-FICTIVE-01','2027-01-02','架空体育館',0,0,12000,
               'practice','PR-FICTIVE-01','open',1)""")
    DB.execute("""INSERT INTO operation_audit(
        operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json)
        VALUES('OP-PUBLISH-THREE','schedule.change','M-FICTIVE-ADMIN',
               '2027-01-01T00:02:00+09:00','PR-FICTIVE-01','{}')""")
assert DB.execute("""UPDATE practices SET version=3
    WHERE practice_id='PR-FICTIVE-01' AND version=1""").rowcount == 0
reject_integrity(lambda: DB.execute("""INSERT INTO ledger_rows(
    row_id,ledger_date,label,income_yen,expense_yen,balance_yen,
    kind,practice_id,status,version)
    VALUES('P-ALIAS','2027-01-02','重複収支',0,0,12000,
           'practice','PR-FICTIVE-01','open',1)"""))

# Dates -> explicit kind weights -> stable row IDs, not alpha order.
with DB:
    DB.execute("""INSERT INTO ledger_rows(
        row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version)
        VALUES('R-FICTIVE','2027-01-02','架空立替',0,24000,-12000,'reimbursement','open',1)""")
    DB.execute("""INSERT INTO ledger_rows(
        row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,status,version)
        VALUES('O-FICTIVE','2027-01-02','架空その他',0,0,-12000,'other','open',1)""")
reject_integrity(lambda: DB.execute(
    "UPDATE app_setup_state SET opening_row_id='R-FICTIVE' WHERE singleton_key='app'"))
order_sql = """SELECT row_id FROM ledger_rows ORDER BY ledger_date,
    CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1
              WHEN 'reimbursement' THEN 2 WHEN 'other' THEN 3 ELSE 5 END, row_id"""
assert [x[0] for x in DB.execute(order_sql)] == [
    "OPENING-NEW", "P-PR-FICTIVE-01", "R-FICTIVE", "O-FICTIVE"]
assert any("ix_p38_ledger_business_order" in row[-1] for row in DB.execute(
    "EXPLAIN QUERY PLAN " + order_sql))
rows = DB.execute("""SELECT kind,income_yen,expense_yen,balance_yen
                     FROM ledger_rows ORDER BY ledger_date,
                     CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1
                               WHEN 'reimbursement' THEN 2 WHEN 'other' THEN 3 END,row_id""")
balance = None
for kind,income,expense,persisted in rows:
    balance = persisted if kind == "opening" else balance + income - expense
    assert balance == persisted
assert balance == -12000, "negative integer yen balances remain valid"

# A failed audited transaction must restore a CAS update (not partial commit).
original = DB.execute("""SELECT version FROM practices
    WHERE practice_id='PR-FICTIVE-01'""").fetchone()[0]
try:
    with DB:
        assert DB.execute("""UPDATE practices SET version=version+1
            WHERE practice_id='PR-FICTIVE-01' AND version=?""",
            (original,)).rowcount == 1
        DB.execute("""INSERT INTO operation_audit(
            operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json)
            VALUES('OP-PUBLISH-THREE','schedule.change','M-FICTIVE-ADMIN',
                   '2027-01-01','PR-FICTIVE-01','{}')""")
    raise AssertionError("Duplicate operationId should rollback")
except sqlite3.IntegrityError:
    pass
assert DB.execute("""SELECT version FROM practices
    WHERE practice_id='PR-FICTIVE-01'""").fetchone()[0] == original
assert DB.execute("""SELECT COUNT(*) FROM operation_audit
    WHERE operation_id='OP-PUBLISH-THREE'""").fetchone()[0] == 1

# Withdrawn actors and original bootstrap actor survive membership deletion.
for table in ("operation_audit","withdrawal_history","match_operation_audit",
              "visitor_decision_archive","participant_action_archive"):
    assert "members" not in {row[2] for row in DB.execute(
        f"PRAGMA foreign_key_list({table})")}

# No active Worker/D1 binding changes or cutover authorized in phase38.
worker = (ROOT / "cloudflare-worker/worker.js").read_text()
assert "fetchGasOnce(env.GAS_WEB_APP_URL" in worker
assert "ZENRYOKU_STAGE_DB" not in worker
print("PASS phase38: fresh zero-row schema, safe setup state, 1 opening, "
      "schedule uniqueness and atomic publication, indexed ledger order, "
      "negative yen, CAS, idempotent rollback, historical actors, GAS_ONLY")
