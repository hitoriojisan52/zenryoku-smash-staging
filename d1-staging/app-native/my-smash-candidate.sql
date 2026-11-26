-- Candidate only. No production/automatic startup migration.
-- Historical member IDs intentionally do not FK to members: existing withdrawal
-- deletes members physically. No additional LINE IDs or names are stored.
CREATE TABLE app_smash_ticket_program (
 singleton_key TEXT PRIMARY KEY CHECK(singleton_key='smash'),
 state TEXT NOT NULL CHECK(state IN ('inactive','active','retired'))
);
INSERT INTO app_smash_ticket_program VALUES('smash','inactive');
CREATE TABLE app_smash_eligibility_events (
 member_id TEXT NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>=1),
 at_raw TEXT NOT NULL CHECK(length(at_raw)=24),
 eligible INTEGER NOT NULL CHECK(eligible IN (0,1)),
 PRIMARY KEY(member_id,revision)
);
CREATE INDEX app_smash_eligibility_at ON app_smash_eligibility_events(member_id,at_raw DESC,revision DESC);
CREATE TABLE app_smash_ticket_journal (
 operation_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 kind TEXT NOT NULL,
 source_id TEXT NOT NULL,
 delta INTEGER NOT NULL CHECK(typeof(delta)='integer' AND delta<>0),
 at_raw TEXT NOT NULL,
 PRIMARY KEY(operation_id,member_id,kind)
);
CREATE INDEX app_smash_ticket_member ON app_smash_ticket_journal(member_id,at_raw);
CREATE TABLE app_tournament_events (
 event_id TEXT PRIMARY KEY,
 event_date TEXT NOT NULL CHECK(length(event_date)=10),
 name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
 memo TEXT NOT NULL CHECK(length(memo)<=200),
 registered_at TEXT NOT NULL,
 registered_by TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(version>=1),
 deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)),
 initial_ticket_active INTEGER NOT NULL CHECK(initial_ticket_active IN (0,1))
);
CREATE UNIQUE INDEX app_tournament_event_unique ON app_tournament_events(event_date,name) WHERE deleted=0;
CREATE TABLE app_tournament_assignments (
 event_id TEXT NOT NULL REFERENCES app_tournament_events(event_id),
 member_id TEXT NOT NULL,
 credited INTEGER NOT NULL CHECK(credited IN (0,2)),
 PRIMARY KEY(event_id,member_id)
);
CREATE INDEX app_tournament_member ON app_tournament_assignments(member_id,event_id);
CREATE TABLE app_tournament_operations (
 operation_id TEXT PRIMARY KEY,
 actor_member_id TEXT NOT NULL,
 event_id TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 at_raw TEXT NOT NULL,
 before_json TEXT NOT NULL CHECK(json_valid(before_json)),
 after_json TEXT NOT NULL CHECK(json_valid(after_json)),
 response_json TEXT NOT NULL CHECK(json_valid(response_json))
);
