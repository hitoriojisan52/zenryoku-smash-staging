#!/usr/bin/env python3
"""Phase109 fully fictional SQLite-only atomic-writer regression."""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from importlib.util import module_from_spec, spec_from_file_location
from pathlib import Path
import sqlite3
import tempfile
import threading

ROOT = Path(__file__).resolve().parents[1]
MOD = ROOT / "d1-staging/phase109/atomic-setup-writer-offline.py"
SPEC = spec_from_file_location("p109_atomic_fixture", MOD)
module = module_from_spec(SPEC)
SPEC.loader.exec_module(module)
attempt, NoGo = module.attempt, module.OfflineNoGo

P108 = (ROOT / "d1-staging/phase108/isolated-setup-readonly-schema-candidate.sql").read_text()
P109 = (ROOT / "d1-staging/phase109/isolated-setup-writer-overlay.sql").read_text()
READ = (ROOT / "d1-staging/phase108/setup-session-registry-readonly-candidate.sql").read_text()
SUBJECT = "a" * 64
BROWSER = "b" * 64
CSRF0 = "c" * 64
CSRF1 = "d" * 64
CSRF2 = "e" * 64
SESSION0 = "0" * 64
SESSION1 = "1" * 64
SESSION2 = "2" * 64
ACTOR = "SYN_PHASE109_ACTOR_1234"
EPOCH0 = "SYN_PHASE109_EPOCH_BOOTSTRAP"
EPOCH1 = "SYN_PHASE109_EPOCH_ADMIN_1"
KEY = b"phase109-synthetic-hmac-key-only-NOT_REAL" * 2
ADMIN = {"displayName": "架空 管理者", "nameKana": "カクウ"}
OPENING = {"openingDate": "2028-02-29", "amountYen": 0}
ADMIN_OP, OPEN_OP = "SYN_PHASE109_ADMIN_0001", "SYN_PHASE109_OPEN_00001"
TABLES = ("p108_setup", "p108_grants", "p108_sessions",
          "p108_registry_witness", "p108_setup_operations",
          "p109_write_receipts", "p109_admin_witness", "p109_opening_witness")


def connection(db):
    c = sqlite3.connect(str(db), isolation_level=None, timeout=12)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys=ON")
    return c


def baseline(db):
    c = connection(db)
    c.execute("PRAGMA journal_mode=WAL")
    c.executescript(P108)
    c.executescript(P109)
    c.execute("INSERT INTO p108_setup VALUES(1,'uninitialized',0,1)")
    c.execute("INSERT INTO p108_grants VALUES(?,?,?,?,1)",
              (SUBJECT, ACTOR, "bootstrap", EPOCH0))
    c.execute("INSERT INTO p108_registry_witness VALUES(?,?,?,?,1)",
              (SUBJECT, ACTOR, 1, EPOCH0))
    session(c, SESSION0, CSRF0)
    c.close()


def session(c, token, csrf):
    c.execute("INSERT INTO p108_sessions "
              "(session_hash,subject_hash,actor_key,browser_hash,csrf_hash,expires_at) "
              "VALUES(?,?,?,?,?,?)", (token, SUBJECT, ACTOR, BROWSER, csrf, 2000))


def writer(db, operation="setup.admin", opid=ADMIN_OP,
           generation=None, payload=None, token=None, csrf=None, **opts):
    is_admin = operation == "setup.admin"
    return attempt(db, operation=operation, operation_id=opid,
                   expected_generation=(0 if is_admin else 1)
                   if generation is None else generation,
                   payload=ADMIN if payload is None and is_admin else
                   OPENING if payload is None else payload,
                   session_hash=SESSION0 if token is None else token,
                   browser_hash=BROWSER,
                   csrf_hash=CSRF0 if csrf is None else csrf,
                   now=1000, fixture_hmac_key=KEY,
                   next_role_epoch=EPOCH1, **opts)


def opening(db, **opts):
    args = dict(operation="setup.opening", opid=OPEN_OP,
                token=SESSION1, csrf=CSRF1)
    args.update(opts)
    return writer(db, **args)


def snapshot(db):
    c = connection(db)
    out = {
        name: [tuple(row) for row in c.execute(
            "SELECT * FROM " + name + " ORDER BY rowid")]
        for name in TABLES
    }
    c.close()
    return out


def denied(fn, reason=None):
    try:
        fn()
        raise AssertionError("expected offline fail-closed")
    except NoGo as e:
        if reason:
            assert e.reason == reason, (e.reason, reason)


def read_status(db, token, csrf):
    c = connection(db)
    rows = list(c.execute(READ, dict(session_hash=token, browser_hash=BROWSER,
                                     csrf_hash=csrf, now=1000)))
    c.close()
    return rows


with tempfile.TemporaryDirectory(prefix="zs-phase109-only-") as temp:
    tmp = Path(temp)
    db = tmp / "synthetic.sqlite3"
    baseline(db)
    original = snapshot(db)

    # No inferred opening date/zero amount, no guessed admin, no untrusted
    # role/subject field. Every rejected input leaves all tables unchanged.
    for payload in ({"displayName": "", "nameKana": "カクウ"},
                    {"displayName": "架空 管理者", "nameKana": ""},
                    {"displayName": "架空", "nameKana": "ア", "isAdmin": True}):
        denied(lambda p=payload: writer(db, payload=p), "invalid_request")
    for kwargs in ({"generation": 1}, {"generation": True},
                   {"opid": "short"}, {"payload": {"amountYen": 0}},
                   {"csrf": CSRF1}, {"token": SESSION1}):
        denied(lambda kw=kwargs: writer(db, **kw))
    assert snapshot(db) == original

    # An injected failure after ANY partial write must roll back state,
    # operationId, result HMAC, admin profile, grant and session revocation.
    for phase in ("after_state", "after_receipt",
                  "after_business", "after_witness"):
        denied(lambda step=phase: writer(db, fault_at=step))
        assert snapshot(db) == original, phase

    result = writer(db)
    assert result == dict(state="committed", generation=1,
                          replayed=False, writeAllowed=False)
    assert not read_status(db, SESSION0, CSRF0), "old bootstrap cookie revoked"
    c = connection(db)
    session(c, SESSION1, CSRF1)
    c.close()
    rows = read_status(db, SESSION1, CSRF1)
    assert len(rows) == 1 and rows[0]["generation"] == 1
    assert rows[0]["operation"] == "setup.admin" and rows[0]["result"] == "committed"
    committed_admin = snapshot(db)

    # Reauthenticate: the ORIGINAL operation and matching intent replay
    # from new session, without an additional write or new operation ID.
    response = writer(db, token=SESSION1, csrf=CSRF1)
    assert response["replayed"] and response["generation"] == 1
    assert snapshot(db) == committed_admin
    denied(lambda: writer(db, token=SESSION1, csrf=CSRF1,
                          payload={"displayName": "違う名前", "nameKana": "カクウ"}))
    denied(lambda: writer(db, opid="SYN_PHASE109_OTHER_ADMIN",
                          token=SESSION1, csrf=CSRF1))
    assert snapshot(db) == committed_admin

    for p in ({"openingDate": "2027-02-29", "amountYen": 0},
              {"openingDate": "", "amountYen": 0},
              {"openingDate": "2028-02-29", "amountYen": -1},
              {"openingDate": "2028-02-29", "amountYen": 0.0},
              {"openingDate": "2028-02-29", "amountYen": False},
              {"openingDate": "2028-02-29", "amountYen": "0"},
              {"openingDate": "2028-02-29", "amountYen": 1 << 60},
              {"openingDate": "2028-02-29", "amountYen": 0, "auto": True}):
        denied(lambda payload=p: opening(db, payload=payload), "invalid_request")
    assert snapshot(db) == committed_admin

    # Incomplete witness and unknown result MUST NOT become permission to
    # start a fresh opening operation.
    c = connection(db)
    c.execute("UPDATE p108_registry_witness SET history_complete=0")
    c.close()
    denied(lambda: opening(db))
    c = connection(db)
    c.execute("UPDATE p108_registry_witness SET history_complete=1")
    c.execute("UPDATE p108_setup_operations SET result='unknown'")
    c.close()
    denied(lambda: opening(db))
    c = connection(db)
    c.execute("UPDATE p108_setup_operations SET result='committed'")
    c.close()
    assert snapshot(db) == committed_admin

    for phase in ("after_state", "after_receipt",
                  "after_business", "after_witness"):
        denied(lambda step=phase: opening(db, fault_at=step))
        assert snapshot(db) == committed_admin, phase
    result = opening(db)
    assert result == dict(state="committed", generation=2,
                          replayed=False, writeAllowed=False)
    rows = read_status(db, SESSION1, CSRF1)
    assert len(rows) == 2 and {r["result"] for r in rows} == {"committed"}
    assert {r["operation_id"] for r in rows} == {ADMIN_OP, OPEN_OP}
    c = connection(db)
    amount, date = c.execute(
        "SELECT amount_yen,opening_date FROM p109_opening_witness").fetchone()
    c.close()
    assert amount == 0 and date == "2028-02-29"  # Explicit 0 JPY, no default.
    committed = snapshot(db)

    # Lost HTTP reply: same operationId, same intent and same owner return
    # canonical receipt; another intent or ID never writes.
    assert opening(db)["replayed"] is True
    assert writer(db, token=SESSION1, csrf=CSRF1)["replayed"] is True
    for fn in (
        lambda: opening(db, opid="SYN_PHASE109_NEW_OPENING"),
        lambda: opening(db, payload={"openingDate": "2028-02-29", "amountYen": 1}),
        lambda: opening(db, opid=ADMIN_OP),
        lambda: writer(db, operation="setup.admin", opid=OPEN_OP,
                       token=SESSION1, csrf=CSRF1),
        lambda: opening(db, csrf=CSRF0),
        lambda: opening(db, token=SESSION0, csrf=CSRF0),
    ):
        denied(fn)
    assert snapshot(db) == committed

    # Session rotation must not orphan the stable actor's historical receipt.
    c = connection(db)
    c.execute("UPDATE p108_sessions SET revoked_at=1100 WHERE session_hash=?",
              (SESSION1,))
    session(c, SESSION2, CSRF2)
    c.close()
    assert not read_status(db, SESSION1, CSRF1)
    assert opening(db, token=SESSION2, csrf=CSRF2)["replayed"]
    assert writer(db, token=SESSION2, csrf=CSRF2)["replayed"]
    c = connection(db)
    c.execute("UPDATE p108_grants SET active=0")
    c.close()
    denied(lambda: opening(db, token=SESSION2, csrf=CSRF2))
    c = connection(db)
    c.execute("UPDATE p108_grants SET active=1,role='bootstrap'")
    c.close()
    denied(lambda: opening(db, token=SESSION2, csrf=CSRF2))

    # Separate race fixture: 8 distinct initial operation IDs, single CAS
    # winner; the other 7 must stop without any audit/amount creation.
    race = tmp / "race.sqlite3"
    baseline(race)
    gate = threading.Barrier(8)
    def contender(i):
        gate.wait(timeout=8)
        try:
            return writer(race, opid=f"SYN_PHASE109_RACE_{i:04d}_ADMIN")
        except NoGo:
            return None
    with ThreadPoolExecutor(max_workers=8) as pool:
        results = list(pool.map(contender, range(8)))
    assert sum(x is not None for x in results) == 1
    c = connection(race)
    assert c.execute("SELECT generation FROM p108_setup").fetchone()[0] == 1
    assert c.execute("SELECT count(*) FROM p108_setup_operations").fetchone()[0] == 1
    assert c.execute("SELECT count(*) FROM p109_write_receipts").fetchone()[0] == 1
    assert c.execute("SELECT count(*) FROM p109_admin_witness").fetchone()[0] == 1
    assert c.execute("SELECT count(*) FROM p109_opening_witness").fetchone()[0] == 0
    assert c.execute("SELECT history_complete FROM p108_registry_witness").fetchone()[0] == 1
    c.close()

    # Every negative injection above avoids actual Cloudflare and legacy data.
    text = MOD.read_text()
    for banned in ("wrangler", "D1Database", "LINE_LOGIN_CHANNEL_ID",
                   "GAS_WEB_APP_URL", "SPREADSHEET_ID"):
        assert banned not in text, banned

print("PHASE109_OFFLINE_ATOMIC_ADMIN_OPENING_AUDIT_ROLLBACK_PASS")
print("PHASE109_LATE_REPLY_SAME_OPERATION_INTENT_HMAC_REPLAY_PASS")
print("PHASE109_BOOTSTRAP_TO_ADMIN_SESSION_REAUTH_OWNER_PASS")
print("PHASE109_EIGHT_WRITERS_SINGLE_WINNER_AND_47_GAS_ONLY_UNTOUCHED_PASS")
