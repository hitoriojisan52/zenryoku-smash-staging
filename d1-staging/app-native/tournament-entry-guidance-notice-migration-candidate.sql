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
