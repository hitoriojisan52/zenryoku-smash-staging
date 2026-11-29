-- Issue #731: isolated, unmounted D1 candidate. Never apply to an actual DB before approval.
-- Existing tournament duty tables and ticket journal are deliberately untouched.
CREATE TABLE app_entry_tournaments (
 tournament_id TEXT PRIMARY KEY NOT NULL,
 name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 200),
 event_date TEXT NOT NULL CHECK(length(event_date)=10),
 venue TEXT NOT NULL,
 recruitment_open INTEGER NOT NULL DEFAULT 0 CHECK(recruitment_open IN (0,1)),
 recruitment_deadline TEXT,
 association_deadline TEXT,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1)
);
CREATE TABLE app_entry_categories (
 tournament_id TEXT NOT NULL REFERENCES app_entry_tournaments(tournament_id),
 category_id TEXT NOT NULL,
 name TEXT NOT NULL,
 player_count INTEGER NOT NULL CHECK(player_count>=1),
 PRIMARY KEY(tournament_id,category_id)
);
CREATE TABLE app_entry_applications (
 application_id TEXT PRIMARY KEY NOT NULL,
 tournament_id TEXT NOT NULL,
 category_id TEXT NOT NULL,
 owner_member_id TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','withdrawn')),
 requested_rank TEXT,
 approved_rank TEXT,
 final_rank TEXT,
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1),
 UNIQUE(application_id,tournament_id),
 FOREIGN KEY(tournament_id,category_id) REFERENCES app_entry_categories(tournament_id,category_id)
);
CREATE TABLE app_entry_players (
 application_id TEXT NOT NULL,
 tournament_id TEXT NOT NULL,
 slot INTEGER NOT NULL CHECK(slot>=1),
 member_id TEXT,
 external_name TEXT,
 external_affiliation TEXT,
 external_consent INTEGER NOT NULL DEFAULT 0 CHECK(external_consent IN (0,1)),
 PRIMARY KEY(application_id,slot),
 FOREIGN KEY(application_id,tournament_id) REFERENCES app_entry_applications(application_id,tournament_id),
 CHECK((member_id IS NOT NULL AND external_name IS NULL AND external_affiliation IS NULL AND external_consent=0) OR
 (member_id IS NULL AND external_name IS NOT NULL AND length(trim(external_name))>0 AND external_consent=1))
);
-- One internal player per tournament, across every category and owner. External
-- candidates intentionally have no global identity or automatic name matching.
CREATE TABLE app_entry_player_claims (
 tournament_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 application_id TEXT NOT NULL,
 PRIMARY KEY(tournament_id,member_id),
 FOREIGN KEY(application_id,tournament_id) REFERENCES app_entry_applications(application_id,tournament_id)
);
CREATE TRIGGER app_entry_player_claim_insert AFTER INSERT ON app_entry_players
WHEN NEW.member_id IS NOT NULL AND EXISTS(SELECT 1 FROM app_entry_applications WHERE application_id=NEW.application_id AND status IN ('pending','approved'))
BEGIN
 INSERT INTO app_entry_player_claims VALUES(NEW.tournament_id,NEW.member_id,NEW.application_id);
END;
CREATE TRIGGER app_entry_player_claim_delete AFTER DELETE ON app_entry_players
WHEN OLD.member_id IS NOT NULL
BEGIN
 DELETE FROM app_entry_player_claims WHERE tournament_id=OLD.tournament_id AND member_id=OLD.member_id AND application_id=OLD.application_id;
END;
-- Replace player rows in the same guarded transaction, rather than in-place identity changes.
CREATE TRIGGER app_entry_player_no_update BEFORE UPDATE ON app_entry_players
BEGIN SELECT RAISE(ABORT,'ENTRY_PLAYER_REPLACE_REQUIRED'); END;
CREATE TRIGGER app_entry_release_claim AFTER UPDATE OF status ON app_entry_applications
WHEN OLD.status IN ('pending','approved') AND NEW.status IN ('rejected','withdrawn')
BEGIN DELETE FROM app_entry_player_claims WHERE application_id=NEW.application_id; END;
CREATE TRIGGER app_entry_terminal_no_reopen BEFORE UPDATE OF status ON app_entry_applications
WHEN OLD.status IN ('rejected','withdrawn') AND NEW.status<>OLD.status
BEGIN SELECT RAISE(ABORT,'ENTRY_NEW_APPLICATION_REQUIRED'); END;
CREATE TRIGGER app_entry_identity_immutable BEFORE UPDATE OF tournament_id,application_id ON app_entry_applications
WHEN NEW.tournament_id<>OLD.tournament_id OR NEW.application_id<>OLD.application_id
BEGIN SELECT RAISE(ABORT,'ENTRY_IDENTITY_IMMUTABLE'); END;
CREATE TABLE app_entry_operations (
 operation_id TEXT PRIMARY KEY NOT NULL,
 application_id TEXT NOT NULL REFERENCES app_entry_applications(application_id),
 actor_member_id TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 at_raw TEXT NOT NULL,
 before_json TEXT NOT NULL CHECK(json_valid(before_json)),
 after_json TEXT NOT NULL CHECK(json_valid(after_json)),
 response_json TEXT NOT NULL CHECK(json_valid(response_json)),
 reason TEXT
);
-- No migration/backfill from old Sheets. Missing profile/registration means unset.
CREATE TABLE app_entry_member_profiles (
 member_id TEXT PRIMARY KEY NOT NULL,
 gender TEXT CHECK(gender IS NULL OR length(trim(gender))>0),
 birth_date TEXT CHECK(birth_date IS NULL OR length(birth_date)=10),
 version INTEGER NOT NULL DEFAULT 1 CHECK(version>=1)
);
CREATE TABLE app_entry_association_years (
 member_id TEXT NOT NULL,
 association_year INTEGER NOT NULL CHECK(association_year BETWEEN 1900 AND 9999),
 registration_status TEXT NOT NULL CHECK(registration_status IN ('registered','not_registered','unset')),
 PRIMARY KEY(member_id,association_year)
);

-- Candidate-only extension. Existing membership/notification tables are untouched.
ALTER TABLE app_entry_tournaments ADD COLUMN published INTEGER NOT NULL DEFAULT 0 CHECK(published IN (0,1));
ALTER TABLE app_entry_categories ADD COLUMN ranks_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(ranks_json) AND json_type(ranks_json)='array');
ALTER TABLE app_entry_categories ADD COLUMN gender_rule TEXT NOT NULL DEFAULT 'any' CHECK(gender_rule IN ('any','male','female','mixed_pair','trio_2m1f','trio_1m2f'));
ALTER TABLE app_entry_players ADD COLUMN external_gender TEXT CHECK(external_gender IS NULL OR external_gender IN ('male','female'));
ALTER TABLE app_entry_applications ADD COLUMN memo TEXT NOT NULL DEFAULT '';
CREATE TABLE app_entry_profile_operations (
 operation_id TEXT PRIMARY KEY NOT NULL,
 member_id TEXT NOT NULL,
 actor_member_id TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 at_raw TEXT NOT NULL,
 before_json TEXT NOT NULL CHECK(json_valid(before_json)),
 after_json TEXT NOT NULL CHECK(json_valid(after_json)),
 response_json TEXT NOT NULL CHECK(json_valid(response_json))
);
CREATE TABLE app_entry_tournament_operations (
 operation_id TEXT PRIMARY KEY NOT NULL,
 tournament_id TEXT NOT NULL REFERENCES app_entry_tournaments(tournament_id),
 actor_member_id TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 at_raw TEXT NOT NULL,
 before_json TEXT NOT NULL CHECK(json_valid(before_json)),
 after_json TEXT NOT NULL CHECK(json_valid(after_json)),
 response_json TEXT NOT NULL CHECK(json_valid(response_json))
);

-- Category-specific fields and fee snapshots. No payment/ledger coupling.
ALTER TABLE app_entry_categories ADD COLUMN fields_json TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(fields_json) AND json_type(fields_json)='array');
ALTER TABLE app_entry_categories ADD COLUMN fee_json TEXT NOT NULL DEFAULT 'null' CHECK(json_valid(fee_json));
ALTER TABLE app_entry_categories ADD COLUMN rank_kind TEXT NOT NULL DEFAULT 'none' CHECK(rank_kind IN ('none','singles','doubles'));
ALTER TABLE app_entry_applications ADD COLUMN answers_json TEXT NOT NULL DEFAULT '{"team":{},"players":[]}' CHECK(json_valid(answers_json));
ALTER TABLE app_entry_applications ADD COLUMN fee_yen INTEGER CHECK(fee_yen IS NULL OR fee_yen>=0);
ALTER TABLE app_entry_players ADD COLUMN external_registration_status TEXT CHECK(external_registration_status IS NULL OR external_registration_status IN ('registered','not_registered','unset'));
ALTER TABLE app_entry_players ADD COLUMN external_registration_year INTEGER CHECK(external_registration_year IS NULL OR external_registration_year BETWEEN 1900 AND 9999);
CREATE TABLE app_entry_rank_operations (
 operation_id TEXT PRIMARY KEY NOT NULL,
 member_id TEXT NOT NULL,
 rank_kind TEXT NOT NULL CHECK(rank_kind IN ('singles','doubles')),
 version INTEGER NOT NULL CHECK(version>=1),
 rank TEXT,
 reason TEXT NOT NULL CHECK(length(trim(reason))>0),
 manual_day TEXT NOT NULL CHECK(length(manual_day)=10),
 at_raw TEXT NOT NULL,
 actor_member_id TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 before_json TEXT NOT NULL CHECK(json_valid(before_json)),
 response_json TEXT NOT NULL CHECK(json_valid(response_json)),
 UNIQUE(member_id,rank_kind,version)
);
CREATE INDEX app_entry_player_history ON app_entry_players(member_id,application_id);

-- Independent tournament notification preferences. No existing setting is changed.
CREATE TABLE app_entry_notice_settings (
 target TEXT PRIMARY KEY NOT NULL,
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 version INTEGER NOT NULL CHECK(version>=1)
);
CREATE TABLE app_entry_notice_operations (
 operation_id TEXT PRIMARY KEY NOT NULL,
 actor_member_id TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 at_raw TEXT NOT NULL,
 target TEXT NOT NULL,
 before_json TEXT NOT NULL CHECK(json_valid(before_json)),
 response_json TEXT NOT NULL CHECK(json_valid(response_json))
);
-- Reset an opted-in recipient during the same transaction as demotion or withdrawal.
-- Retain a version tombstone to prevent stale browser settings from reviving it.
CREATE TRIGGER app_entry_notice_demote AFTER UPDATE OF is_admin,active ON members
WHEN OLD.active=1 AND OLD.is_admin=1 AND (NEW.active<>1 OR NEW.is_admin<>1)
BEGIN
 UPDATE app_entry_notice_settings SET enabled=0,version=version+1 WHERE target='admin:'||OLD.member_id;
END;
CREATE TRIGGER app_entry_notice_withdraw AFTER DELETE ON members
BEGIN
 UPDATE app_entry_notice_settings SET enabled=0,version=version+1 WHERE target='admin:'||OLD.member_id;
END;
-- Post-commit notification claims. No retry queue and no persisted LINE identity.
CREATE TABLE app_entry_notice_delivery (
 operation_id TEXT PRIMARY KEY NOT NULL REFERENCES app_entry_operations(operation_id),
 claim_id TEXT NOT NULL UNIQUE,
 kind TEXT NOT NULL CHECK(kind IN ('application','decision')),
 status TEXT NOT NULL CHECK(status IN ('processing','accepted','failed','unknown','skipped')),
 reason TEXT NOT NULL,
 recipient_count INTEGER NOT NULL DEFAULT 0 CHECK(recipient_count>=0),
 at_raw TEXT NOT NULL,
 finished_at_raw TEXT
);

-- Friendship evidence from verified provider events or a verified LIFF token.
-- No LINE ID/token or nonmember record. Old evidence cannot resurrect a block.
CREATE TABLE app_entry_friendship (
 member_id TEXT PRIMARY KEY NOT NULL,
 subject_hash TEXT NOT NULL CHECK(length(subject_hash)=64),
 observed_ms INTEGER NOT NULL CHECK(observed_ms>=0),
 following INTEGER CHECK(following IN (0,1)),
 source TEXT NOT NULL CHECK(source IN ('follow','unfollow','liff','unknown')),
 CHECK((source='follow' AND following IS 1) OR (source='unfollow' AND following IS 0) OR (source='liff' AND following IS NOT NULL) OR (source='unknown' AND following IS NULL))
);
CREATE TRIGGER app_entry_friendship_withdraw AFTER DELETE ON members
BEGIN
 DELETE FROM app_entry_friendship WHERE member_id=OLD.member_id;
END;
CREATE TRIGGER app_entry_friendship_identity_change AFTER UPDATE OF line_user_id,active ON members
WHEN NEW.line_user_id IS NOT OLD.line_user_id OR NEW.active<>1
BEGIN
 DELETE FROM app_entry_friendship WHERE member_id=OLD.member_id;
END;

-- Immutable grant receipt. No names, LINE IDs or external player identifiers.
CREATE TABLE app_entry_reward_receipts (
 tournament_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 application_id TEXT NOT NULL,
 application_version INTEGER NOT NULL CHECK(application_version>=1),
 ended_at TEXT NOT NULL CHECK(length(ended_at)=24),
 awarded_at TEXT NOT NULL CHECK(length(awarded_at)=24 AND awarded_at>=ended_at),
 run_id TEXT NOT NULL,
 PRIMARY KEY(tournament_id,member_id)
);
CREATE INDEX app_entry_reward_run ON app_entry_reward_receipts(run_id);
CREATE TRIGGER app_entry_reward_no_update BEFORE UPDATE ON app_entry_reward_receipts BEGIN SELECT RAISE(ABORT,'ENTRY_REWARD_IMMUTABLE'); END;
CREATE TRIGGER app_entry_reward_no_delete BEFORE DELETE ON app_entry_reward_receipts BEGIN SELECT RAISE(ABORT,'ENTRY_REWARD_IMMUTABLE'); END;

-- Shared layout-only versions and exact prepared submission copies. Never
-- public, never transmitted to the association by this application.
CREATE TABLE app_entry_document_operations (
 operation_id TEXT PRIMARY KEY NOT NULL,
 actor_member_id TEXT NOT NULL,
 request_hash TEXT NOT NULL CHECK(length(request_hash)=64),
 response_json TEXT NOT NULL CHECK(json_valid(response_json)),
 at_raw TEXT NOT NULL
);
CREATE TABLE app_entry_shared_layouts (
 template_hash TEXT NOT NULL CHECK(length(template_hash)=64),
 version INTEGER NOT NULL CHECK(version>=1),
 operation_id TEXT NOT NULL UNIQUE REFERENCES app_entry_document_operations(operation_id),
 settings_json TEXT NOT NULL CHECK(json_valid(settings_json) AND length(settings_json)<=64000),
 PRIMARY KEY(template_hash,version)
);
CREATE TABLE app_entry_submission_copies (
 tournament_id TEXT NOT NULL REFERENCES app_entry_tournaments(tournament_id),
 version INTEGER NOT NULL CHECK(version>=1),
 operation_id TEXT NOT NULL UNIQUE REFERENCES app_entry_document_operations(operation_id),
 association_year INTEGER NOT NULL CHECK(association_year BETWEEN 1900 AND 9999),
 snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64),
 content_hash TEXT NOT NULL CHECK(length(content_hash)=64),
 file_base64 TEXT NOT NULL CHECK(length(file_base64) BETWEEN 4 AND 699052),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 524288),
 application_count INTEGER NOT NULL CHECK(application_count>=1),
 PRIMARY KEY(tournament_id,version)
);
CREATE TRIGGER app_entry_layout_immutable BEFORE UPDATE ON app_entry_shared_layouts BEGIN SELECT RAISE(ABORT,'ENTRY_LAYOUT_IMMUTABLE'); END;
CREATE TRIGGER app_entry_submission_immutable BEFORE UPDATE ON app_entry_submission_copies BEGIN SELECT RAISE(ABORT,'ENTRY_SUBMISSION_IMMUTABLE'); END;

-- Reconcile known registered users' existing LINE menu links on state changes.
-- No raw LINE identity in progress; withdrawal removes its progress row.
CREATE TABLE app_entry_menu_sync (
 singleton_key TEXT PRIMARY KEY CHECK(singleton_key='entry'),
 generation INTEGER NOT NULL CHECK(generation>=1),
 desired INTEGER NOT NULL CHECK(desired IN (0,1)),
 lease_id TEXT,
 lease_until_ms INTEGER NOT NULL DEFAULT 0 CHECK(lease_until_ms>=0),
 blocked_until_ms INTEGER NOT NULL DEFAULT 0 CHECK(blocked_until_ms>=0)
);
INSERT INTO app_entry_menu_sync VALUES('entry',1,0,NULL,0,0);
CREATE TABLE app_entry_menu_progress (
 member_id TEXT PRIMARY KEY,
 generation INTEGER NOT NULL CHECK(generation>=1),
 attempts INTEGER NOT NULL CHECK(attempts>=1),
 status TEXT NOT NULL CHECK(status IN ('linked','unchanged','unlinked','preserved_unknown','unknown'))
);
CREATE TRIGGER app_entry_menu_withdraw AFTER DELETE ON members
BEGIN
 DELETE FROM app_entry_menu_progress WHERE member_id=OLD.member_id;
END;
CREATE TRIGGER app_entry_menu_identity_change AFTER UPDATE OF line_user_id,active ON members
WHEN NEW.line_user_id IS NOT OLD.line_user_id OR NEW.active<>1
BEGIN DELETE FROM app_entry_menu_progress WHERE member_id=OLD.member_id; END;

-- Membership withdrawal and current profile disposal are atomic. Preserve the
-- operation identity, request fingerprint, version and timestamps, not the old
-- birth date/association data in the profile audit. Historical rank, reward and
-- submission records are separate; their retention policy must be approved.
CREATE TRIGGER app_entry_profile_withdraw AFTER DELETE ON members
BEGIN
 DELETE FROM app_entry_member_profiles WHERE member_id=OLD.member_id;
 DELETE FROM app_entry_association_years WHERE member_id=OLD.member_id;
 UPDATE app_entry_profile_operations SET
  before_json=json_object('withdrawalRedacted',1,'version',COALESCE(json_extract(before_json,'$.profile.version'),0)),
  after_json=json_object('withdrawalRedacted',1,'version',json_extract(response_json,'$.version'))
 WHERE member_id=OLD.member_id;
END;
