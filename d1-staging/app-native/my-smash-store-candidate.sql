-- Candidate only. Separate from deployed tournament tables.
CREATE TABLE app_smash_profiles (
 member_id TEXT PRIMARY KEY,
 consent TEXT NOT NULL CHECK(consent IN ('accepted','withdrawn')),
 owner_enabled INTEGER NOT NULL CHECK(owner_enabled IN (0,1)),
 developer_stopped INTEGER NOT NULL DEFAULT 0 CHECK(developer_stopped IN (0,1)),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 40),
 sample_id TEXT NOT NULL CHECK(length(sample_id) BETWEEN 3 AND 20),
 version INTEGER NOT NULL CHECK(version>=1),
 CHECK(consent='accepted' OR owner_enabled=0)
);
CREATE TABLE app_smash_cards (
 card_id TEXT PRIMARY KEY,
 rarity TEXT NOT NULL CHECK(rarity IN ('N','R','SR','UR','LR')),
 owner_member_id TEXT,
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 CHECK((rarity IN ('SR','UR'))=(owner_member_id IS NOT NULL))
);
CREATE UNIQUE INDEX app_smash_member_rarity ON app_smash_cards(owner_member_id,rarity) WHERE owner_member_id IS NOT NULL;
CREATE TABLE app_smash_inventory (
 member_id TEXT NOT NULL,
 card_id TEXT NOT NULL REFERENCES app_smash_cards(card_id),
 quantity INTEGER NOT NULL CHECK(typeof(quantity)='integer' AND quantity>=1),
 PRIMARY KEY(member_id,card_id)
);
CREATE TABLE app_smash_draw_control (
 singleton_key TEXT PRIMARY KEY CHECK(singleton_key='smash'),
 state TEXT NOT NULL CHECK(state IN ('paused','running')),
 version INTEGER NOT NULL CHECK(version>=1),
 reason TEXT NOT NULL CHECK(reason IN ('initial','manual','none','pool_empty','no_admin','invalid_pool')),
 CHECK((state='running')=(reason='none'))
);
INSERT INTO app_smash_draw_control VALUES('smash','paused',1,'initial');
-- Developer self-role switching is not a formal appointment. A separate
-- explicitly managed designation is required only for protected developer accounts.
CREATE TABLE app_smash_formal_developer_admin (
 member_id TEXT PRIMARY KEY
);
CREATE TABLE app_smash_operations (
 member_id TEXT NOT NULL,
 operation_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('profile','draw','exchange')),
 request_hash TEXT NOT NULL,
 at_raw TEXT NOT NULL,
 response_json TEXT NOT NULL CHECK(json_valid(response_json)),
 PRIMARY KEY(member_id,operation_id)
);
CREATE UNIQUE INDEX app_smash_first_card_once ON app_smash_ticket_journal(member_id) WHERE kind='first_card';
CREATE TRIGGER tr_smash_journal_update BEFORE UPDATE ON app_smash_ticket_journal BEGIN SELECT RAISE(ABORT,'SMASH_JOURNAL_IMMUTABLE'); END;
CREATE TRIGGER tr_smash_journal_delete BEFORE DELETE ON app_smash_ticket_journal BEGIN SELECT RAISE(ABORT,'SMASH_JOURNAL_IMMUTABLE'); END;
CREATE TRIGGER tr_smash_operations_update BEFORE UPDATE ON app_smash_operations BEGIN SELECT RAISE(ABORT,'SMASH_OPERATION_IMMUTABLE'); END;
CREATE TRIGGER tr_smash_operations_delete BEFORE DELETE ON app_smash_operations BEGIN SELECT RAISE(ABORT,'SMASH_OPERATION_IMMUTABLE'); END;
CREATE TRIGGER tr_smash_eligibility_update BEFORE UPDATE ON app_smash_eligibility_events BEGIN SELECT RAISE(ABORT,'SMASH_ELIGIBILITY_IMMUTABLE'); END;
CREATE TRIGGER tr_smash_eligibility_delete BEFORE DELETE ON app_smash_eligibility_events BEGIN SELECT RAISE(ABORT,'SMASH_ELIGIBILITY_IMMUTABLE'); END;

-- The actual first activation instant must be recorded atomically with program
-- activation; NULL is fail-closed and never grants pre-launch practice credit.
CREATE TABLE app_smash_program_epoch (
 singleton_key TEXT PRIMARY KEY CHECK(singleton_key='smash'),
 activated_at TEXT CHECK(activated_at IS NULL OR length(activated_at)=24)
);
INSERT INTO app_smash_program_epoch VALUES('smash',NULL);
CREATE TRIGGER tr_smash_epoch_once BEFORE UPDATE ON app_smash_program_epoch
WHEN OLD.activated_at IS NOT NULL OR NEW.activated_at IS NULL
BEGIN SELECT RAISE(ABORT,'SMASH_EPOCH_IMMUTABLE'); END;
CREATE TRIGGER tr_smash_epoch_delete BEFORE DELETE ON app_smash_program_epoch
BEGIN SELECT RAISE(ABORT,'SMASH_EPOCH_IMMUTABLE'); END;
CREATE UNIQUE INDEX app_smash_earned_source_once ON app_smash_ticket_journal(member_id,kind,source_id)
 WHERE kind IN ('practice','duty','shuttle','practice_bonus','visitor');

-- Content for fixed N/R and versioned LR, not member names or personal images.
CREATE TABLE app_smash_card_content (
 card_id TEXT PRIMARY KEY REFERENCES app_smash_cards(card_id),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 40),
 art_key TEXT NOT NULL CHECK(length(art_key) BETWEEN 3 AND 80)
);

CREATE TABLE app_smash_admin_control (
 singleton_key TEXT PRIMARY KEY CHECK(singleton_key='smash'),
 version INTEGER NOT NULL CHECK(version>=1)
);
INSERT INTO app_smash_admin_control VALUES('smash',1);
CREATE TABLE app_smash_admin_operations (
 operation_id TEXT PRIMARY KEY,
 actor_member_id TEXT NOT NULL,
 request_hash TEXT NOT NULL CHECK(length(request_hash)=64),
 kind TEXT NOT NULL,
 at_raw TEXT NOT NULL,
 before_json TEXT NOT NULL CHECK(json_valid(before_json)),
 after_json TEXT NOT NULL CHECK(json_valid(after_json)),
 response_json TEXT NOT NULL CHECK(json_valid(response_json))
);
CREATE TRIGGER tr_smash_admin_operations_update BEFORE UPDATE ON app_smash_admin_operations BEGIN SELECT RAISE(ABORT,'SMASH_ADMIN_OPERATION_IMMUTABLE'); END;
CREATE TRIGGER tr_smash_admin_operations_delete BEFORE DELETE ON app_smash_admin_operations BEGIN SELECT RAISE(ABORT,'SMASH_ADMIN_OPERATION_IMMUTABLE'); END;
