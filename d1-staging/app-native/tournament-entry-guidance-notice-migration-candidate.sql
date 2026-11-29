-- Apply after category, schedule and document migrations; existing rows unchanged.
ALTER TABLE app_entry_tournaments ADD COLUMN eligibility_notice TEXT NOT NULL DEFAULT '' CHECK(length(eligibility_notice)<=2000);
ALTER TABLE app_entry_tournaments ADD COLUMN guidance_url TEXT CHECK(guidance_url IS NULL OR length(guidance_url)<=2048);
CREATE TABLE app_entry_schedule_notice_delivery (
 operation_id TEXT PRIMARY KEY NOT NULL REFERENCES app_entry_tournament_operations(operation_id),
 claim_id TEXT NOT NULL UNIQUE,
 kind TEXT NOT NULL CHECK(kind='schedule'),
 status TEXT NOT NULL CHECK(status IN ('processing','accepted','failed','unknown','skipped')),
 reason TEXT NOT NULL,
 recipient_count INTEGER NOT NULL DEFAULT 0 CHECK(recipient_count>=0),
 at_raw TEXT NOT NULL,
 finished_at_raw TEXT
);

-- Bound the member list, history and correction lookups by their actual keys.
-- Included in the pending upgrade, never applied to the deployed legacy schema.
CREATE INDEX app_entry_application_owner ON app_entry_applications(owner_member_id,tournament_id,application_id);
CREATE INDEX app_entry_application_tournament ON app_entry_applications(tournament_id,application_id);
CREATE INDEX app_entry_operation_application ON app_entry_operations(application_id,at_raw,operation_id);
CREATE INDEX app_entry_published_date ON app_entry_tournaments(published,event_date,tournament_id);
CREATE INDEX app_entry_override_date ON app_entry_schedule_overrides(event_date,tournament_id);
