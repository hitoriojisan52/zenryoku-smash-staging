-- My Smash publication candidate. Separate from already-deployed tournament schema.
-- Never applied at startup. Worker flag remains absent until independent verification.
CREATE TABLE app_smash_publication (
 singleton_key TEXT PRIMARY KEY CHECK(singleton_key='smash'),
 scope TEXT NOT NULL CHECK(scope IN ('developer','limited','all')),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version>=1)
);
INSERT INTO app_smash_publication VALUES('smash','developer',1);
CREATE TABLE app_smash_publication_members (
 member_id TEXT PRIMARY KEY
);
