-- Offline candidate. Apply after category claims migration, in a single verified
-- transaction, only on the approved schema. Existing rows/receipts stay intact.
ALTER TABLE app_entry_tournaments ADD COLUMN association_deadline_at TEXT
 CHECK(association_deadline_at IS NULL OR length(association_deadline_at)=24);
CREATE TABLE app_entry_schedule_overrides (
 tournament_id TEXT NOT NULL,
 category_id TEXT NOT NULL,
 rank_key TEXT NOT NULL DEFAULT '',
 event_date TEXT CHECK(event_date IS NULL OR length(event_date)=10),
 venue TEXT CHECK(venue IS NULL OR length(trim(venue)) BETWEEN 1 AND 200),
 recruitment_deadline TEXT CHECK(recruitment_deadline IS NULL OR length(recruitment_deadline)=24),
 association_deadline_at TEXT CHECK(association_deadline_at IS NULL OR length(association_deadline_at)=24),
 PRIMARY KEY(tournament_id,category_id,rank_key),
 FOREIGN KEY(tournament_id,category_id) REFERENCES app_entry_categories(tournament_id,category_id),
 CHECK(event_date IS NOT NULL OR venue IS NOT NULL OR recruitment_deadline IS NOT NULL OR association_deadline_at IS NOT NULL)
);
-- Empty rank_key means the category default, not an unknown rank. Specific
-- rank keys must exist in the category. API validates dates/times and limits.
CREATE TRIGGER app_entry_schedule_rank_insert BEFORE INSERT ON app_entry_schedule_overrides
WHEN NEW.rank_key<>'' AND NOT EXISTS(SELECT 1 FROM app_entry_categories c,json_each(c.ranks_json) r WHERE c.tournament_id=NEW.tournament_id AND c.category_id=NEW.category_id AND r.value=NEW.rank_key)
BEGIN SELECT RAISE(ABORT,'ENTRY_SCHEDULE_RANK'); END;
CREATE TRIGGER app_entry_schedule_rank_update BEFORE UPDATE OF tournament_id,category_id,rank_key ON app_entry_schedule_overrides
BEGIN SELECT RAISE(ABORT,'ENTRY_SCHEDULE_REPLACE_REQUIRED'); END;
-- One row per possible rank (one blank row for unranked categories). No fanout
-- for an application's effective rank. Dates/times are JST calendar day / UTC ISO.
CREATE VIEW app_entry_schedule_options AS
 SELECT c.tournament_id,c.category_id,r.value AS rank_key,
 COALESCE(s.event_date,d.event_date,t.event_date) AS event_date,
 COALESCE(s.venue,d.venue,t.venue) AS venue,
 COALESCE(s.recruitment_deadline,d.recruitment_deadline,t.recruitment_deadline) AS recruitment_deadline,
 COALESCE(s.association_deadline_at,d.association_deadline_at,t.association_deadline_at,
 strftime('%Y-%m-%dT%H:%M:%fZ',t.association_deadline||' 23:59:00','-9 hours')) AS association_deadline_at
 FROM app_entry_categories c JOIN app_entry_tournaments t USING(tournament_id)
 JOIN json_each(CASE WHEN json_array_length(c.ranks_json)=0 THEN '[""]' ELSE c.ranks_json END) r
 LEFT JOIN app_entry_schedule_overrides d ON d.tournament_id=c.tournament_id AND d.category_id=c.category_id AND d.rank_key=''
 LEFT JOIN app_entry_schedule_overrides s ON s.tournament_id=c.tournament_id AND s.category_id=c.category_id AND s.rank_key=r.value;
-- Use final > approved > requested rank. A legacy unknown rank retains the
-- category/tournament default, rather than disappearing from history or rewards.
CREATE VIEW app_entry_application_schedule AS
 SELECT a.application_id,a.tournament_id,a.category_id,
 COALESCE(s.event_date,d.event_date,t.event_date) AS event_date,
 COALESCE(s.venue,d.venue,t.venue) AS venue,
 COALESCE(s.recruitment_deadline,d.recruitment_deadline,t.recruitment_deadline) AS recruitment_deadline,
 COALESCE(s.association_deadline_at,d.association_deadline_at,t.association_deadline_at,
 strftime('%Y-%m-%dT%H:%M:%fZ',t.association_deadline||' 23:59:00','-9 hours')) AS association_deadline_at
 FROM app_entry_applications a JOIN app_entry_tournaments t USING(tournament_id)
 LEFT JOIN app_entry_schedule_overrides d ON d.tournament_id=a.tournament_id AND d.category_id=a.category_id AND d.rank_key=''
 LEFT JOIN app_entry_schedule_overrides s ON s.tournament_id=a.tournament_id AND s.category_id=a.category_id AND s.rank_key=COALESCE(a.final_rank,a.approved_rank,a.requested_rank,'');

-- A stale Worker can still calculate the common tournament date against the
-- upgraded schema. Refuse a newly inserted receipt unless it matches the
-- approved application and its actual effective date/version. Prior receipts
-- are immutable and are intentionally not revalidated or rewritten.
CREATE TRIGGER app_entry_reward_effective_date BEFORE INSERT ON app_entry_reward_receipts
WHEN NOT EXISTS(
 SELECT 1 FROM app_entry_applications a
 JOIN app_entry_application_schedule s USING(application_id,tournament_id,category_id)
 JOIN app_entry_tournaments t ON t.tournament_id=a.tournament_id
 JOIN app_entry_players p ON p.application_id=a.application_id AND p.tournament_id=a.tournament_id
 WHERE a.application_id=NEW.application_id AND a.tournament_id=NEW.tournament_id
 AND a.version=NEW.application_version AND a.status='approved' AND t.published=1
 AND p.member_id=NEW.member_id
 AND NEW.ended_at=strftime('%Y-%m-%dT%H:%M:%fZ',s.event_date||' 00:00:00','+1 day','-9 hours')
)
BEGIN SELECT RAISE(ABORT,'ENTRY_REWARD_EFFECTIVE_DATE'); END;
