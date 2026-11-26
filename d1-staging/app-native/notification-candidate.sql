-- Dedicated D1 candidate only. No automatic migration on application startup.
CREATE TABLE app_notification_settings (
 singleton_key TEXT PRIMARY KEY CHECK(singleton_key='notifications'),
 group_enabled INTEGER NOT NULL DEFAULT 0 CHECK(group_enabled IN (0,1)),
 version INTEGER NOT NULL DEFAULT 0 CHECK(version>=0)
);
INSERT INTO app_notification_settings(singleton_key) VALUES('notifications');
CREATE TABLE app_notification_preferences (
 member_id TEXT PRIMARY KEY REFERENCES members(member_id) ON DELETE CASCADE,
 follow_enabled INTEGER NOT NULL CHECK(follow_enabled IN (0,1)),
 version INTEGER NOT NULL CHECK(version>0)
);
CREATE TABLE app_notification_runs (
 run_date TEXT PRIMARY KEY CHECK(length(run_date)=10),
 started_at TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('running','done')),
 entries_json TEXT NOT NULL CHECK(json_valid(entries_json) AND json_type(entries_json)='array')
);
