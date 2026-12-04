-- Additive staging candidate. Never apply as part of ordinary code deployment.
-- No FK to live members: retain the last access of withdrawn identities, as with audit.
CREATE TABLE app_member_last_access (
 member_id TEXT PRIMARY KEY NOT NULL,
 last_access_at INTEGER NOT NULL CHECK(typeof(last_access_at)='integer' AND last_access_at>0)
);
