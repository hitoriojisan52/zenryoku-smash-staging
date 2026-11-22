-- Phase54: SYNTHETIC OFFLINE CANDIDATE OVERLAY; do NOT apply to existing D1.
-- Load phase53/minimal-new-app-fixture.sql + phase51/single-d1-authority-candidate.sql
-- into an empty local SQLite fixture BEFORE loading this file.
-- Maintains approved new-memberId-on-rejoin, original case/actor binding, and
-- never reactivates old sessions. No migration or live Worker imports.
CREATE TRIGGER p54_no_historical_member_id_reuse
BEFORE INSERT ON members
WHEN EXISTS (SELECT 1 FROM p51_authority_fence f WHERE f.member_id=NEW.member_id)
BEGIN SELECT RAISE(ABORT,'p54_member_id_history_reuse_forbidden'); END;

-- Original p51 guard covers session_hash, but an INSERT OR REPLACE conflicting
-- on a different session_hash with an existing cookie_hash could otherwise
-- silently delete an old session without DELETE triggers.
CREATE TRIGGER p54_no_cookie_hash_replace
BEFORE INSERT ON p51_bff_session
WHEN EXISTS (SELECT 1 FROM p51_bff_session s WHERE s.cookie_hash=NEW.cookie_hash)
BEGIN SELECT RAISE(ABORT,'p54_cookie_hash_replace_forbidden'); END;

-- No admin transfer/identity rebinding is approved. An authority revision
-- increase is not a substitute for a new LINE identity-verification flow.
CREATE TRIGGER p54_no_actor_binding_rewrite
BEFORE UPDATE OF actor_binding_hmac ON p51_authority_fence
WHEN NEW.actor_binding_hmac<>OLD.actor_binding_hmac
BEGIN SELECT RAISE(ABORT,'p54_actor_binding_rebind_forbidden'); END;

-- An issued BFF session is immutable for browser, CSRF and original lifetime.
-- It may be shortened or revoked; no expiration extension or revoked-at rewrite.
-- A new session requires a fresh server-verified login/INSERT under a new ID.
CREATE TRIGGER p54_no_issued_session_rebind_or_extension
BEFORE UPDATE ON p51_bff_session
WHEN NEW.browser_hash<>OLD.browser_hash OR NEW.csrf_hash<>OLD.csrf_hash
  OR NEW.expires_at>OLD.expires_at
  OR (OLD.revoked_at IS NOT NULL AND NEW.revoked_at IS NOT OLD.revoked_at)
BEGIN SELECT RAISE(ABORT,'p54_session_binding_or_expiry_mutation_forbidden'); END;
