-- Candidate only. Do not apply on deployed D1 until separately approved and
-- deployment witness/transaction integration is verified. Execute ALL statements
-- in a single transaction, with foreign keys enabled. Never retry partial DDL.
-- The original claims table is a derived index, not a business record.
-- Refuse migration if any original claim differs from its source application.
SELECT CASE WHEN
 NOT EXISTS (
  SELECT p.tournament_id,p.member_id,p.application_id FROM app_entry_players p
  JOIN app_entry_applications a USING(application_id,tournament_id)
  WHERE p.member_id IS NOT NULL AND a.status IN ('pending','approved')
  EXCEPT SELECT tournament_id,member_id,application_id FROM app_entry_player_claims
 ) AND NOT EXISTS (
  SELECT tournament_id,member_id,application_id FROM app_entry_player_claims
  EXCEPT SELECT p.tournament_id,p.member_id,p.application_id FROM app_entry_players p
  JOIN app_entry_applications a USING(application_id,tournament_id)
  WHERE p.member_id IS NOT NULL AND a.status IN ('pending','approved')
 ) AND NOT EXISTS (
  SELECT p.tournament_id,p.member_id FROM app_entry_players p
  JOIN app_entry_applications a USING(application_id,tournament_id)
  WHERE p.member_id IS NOT NULL AND a.status IN ('pending','approved')
  GROUP BY p.tournament_id,p.member_id HAVING COUNT(*)<>1
 ) THEN 1 ELSE json_extract('ENTRY_CLAIMS_INCONSISTENT','$.abort') END AS migration_guard;

-- Unknown tournament rules remain restrictive; old applications stay unchanged.
ALTER TABLE app_entry_tournaments ADD COLUMN multiple_categories_allowed INTEGER NOT NULL DEFAULT 0 CHECK(multiple_categories_allowed IN (0,1));
CREATE TABLE app_entry_player_claims_v2 (
 tournament_id TEXT NOT NULL,
 category_id TEXT NOT NULL,
 member_id TEXT NOT NULL,
 application_id TEXT NOT NULL,
 PRIMARY KEY(tournament_id,category_id,member_id),
 FOREIGN KEY(tournament_id,category_id) REFERENCES app_entry_categories(tournament_id,category_id),
 FOREIGN KEY(application_id,tournament_id) REFERENCES app_entry_applications(application_id,tournament_id)
);
INSERT INTO app_entry_player_claims_v2(tournament_id,category_id,member_id,application_id)
 SELECT pc.tournament_id,a.category_id,pc.member_id,pc.application_id
 FROM app_entry_player_claims pc JOIN app_entry_applications a USING(application_id,tournament_id);
SELECT CASE WHEN
 (SELECT COUNT(*) FROM app_entry_player_claims_v2)=(SELECT COUNT(*) FROM app_entry_player_claims)
 AND NOT EXISTS(SELECT tournament_id,member_id,application_id FROM app_entry_player_claims EXCEPT SELECT tournament_id,member_id,application_id FROM app_entry_player_claims_v2)
 THEN 1 ELSE json_extract('ENTRY_CLAIMS_COPY_INCONSISTENT','$.abort') END AS copy_guard;
DROP TRIGGER app_entry_player_claim_insert;
DROP TRIGGER app_entry_player_claim_delete;
DROP TRIGGER app_entry_release_claim;
DROP TABLE app_entry_player_claims;
ALTER TABLE app_entry_player_claims_v2 RENAME TO app_entry_player_claims;
CREATE INDEX app_entry_claim_member ON app_entry_player_claims(tournament_id,member_id);
CREATE INDEX app_entry_claim_application ON app_entry_player_claims(application_id);
-- Enforce same-category uniqueness by PK and the event-specific rule at write
-- time, not just on an earlier API read. The API must retain its version fence.
CREATE TRIGGER app_entry_claim_scope BEFORE INSERT ON app_entry_player_claims
BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM app_entry_applications a
  JOIN app_entry_players p USING(application_id,tournament_id)
  WHERE a.application_id=NEW.application_id AND a.tournament_id=NEW.tournament_id
   AND a.category_id=NEW.category_id AND a.status IN ('pending','approved') AND p.member_id=NEW.member_id
 ) THEN RAISE(ABORT,'ENTRY_CLAIM_SCOPE') END;
 SELECT CASE WHEN EXISTS(
  SELECT 1 FROM app_entry_tournaments t JOIN app_entry_player_claims pc USING(tournament_id)
  WHERE t.tournament_id=NEW.tournament_id AND t.multiple_categories_allowed=0 AND pc.member_id=NEW.member_id
 ) THEN RAISE(ABORT,'ENTRY_MULTIPLE_CATEGORIES_FORBIDDEN') END;
END;
CREATE TRIGGER app_entry_claim_no_update BEFORE UPDATE ON app_entry_player_claims
BEGIN SELECT RAISE(ABORT,'ENTRY_CLAIM_REPLACE_REQUIRED'); END;
CREATE TRIGGER app_entry_player_claim_insert AFTER INSERT ON app_entry_players
WHEN NEW.member_id IS NOT NULL AND EXISTS(SELECT 1 FROM app_entry_applications WHERE application_id=NEW.application_id AND status IN ('pending','approved'))
BEGIN
 INSERT INTO app_entry_player_claims(tournament_id,category_id,member_id,application_id)
 SELECT NEW.tournament_id,a.category_id,NEW.member_id,NEW.application_id FROM app_entry_applications a WHERE a.application_id=NEW.application_id;
END;
CREATE TRIGGER app_entry_player_claim_delete AFTER DELETE ON app_entry_players
WHEN OLD.member_id IS NOT NULL
BEGIN
 -- Category changes must remove old player rows before changing category,
 -- then reinsert players in the same guarded transaction.
 DELETE FROM app_entry_player_claims WHERE tournament_id=OLD.tournament_id AND member_id=OLD.member_id AND application_id=OLD.application_id;
END;
CREATE TRIGGER app_entry_release_claim AFTER UPDATE OF status ON app_entry_applications
WHEN OLD.status IN ('pending','approved') AND NEW.status IN ('rejected','withdrawn')
BEGIN DELETE FROM app_entry_player_claims WHERE application_id=NEW.application_id; END;
CREATE TRIGGER app_entry_multiple_categories_narrow BEFORE UPDATE OF multiple_categories_allowed ON app_entry_tournaments
WHEN NEW.multiple_categories_allowed=0 AND OLD.multiple_categories_allowed=1
BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM app_entry_player_claims WHERE tournament_id=OLD.tournament_id GROUP BY member_id HAVING COUNT(*)>1) THEN RAISE(ABORT,'ENTRY_MULTIPLE_CATEGORIES_EXIST') END;
END;
-- Prevent stale index rows if a writer changes category without replacing its
-- player rows. The application API must delete old players first in its batch.
CREATE TRIGGER app_entry_category_change_guard BEFORE UPDATE OF category_id ON app_entry_applications
WHEN OLD.category_id<>NEW.category_id AND EXISTS(SELECT 1 FROM app_entry_player_claims WHERE application_id=OLD.application_id)
BEGIN SELECT RAISE(ABORT,'ENTRY_CLAIM_REPLACE_REQUIRED'); END;
