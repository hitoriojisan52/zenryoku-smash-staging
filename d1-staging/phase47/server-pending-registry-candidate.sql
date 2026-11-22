-- Phase47 UNAPPLIED candidate. Separate synthetic recovery registry ONLY.
-- Not a migration and NEVER added to an existing business D1.
PRAGMA foreign_keys=ON;
CREATE TABLE phase47_pending_recovery (
  owner_scope_hmac TEXT NOT NULL CHECK(length(owner_scope_hmac)=64),
  operation TEXT NOT NULL CHECK(operation IN ('setup.admin','setup.opening')),
  operation_id TEXT NOT NULL UNIQUE CHECK(length(operation_id) BETWEEN 12 AND 80),
  actor_epoch_binding_hmac TEXT NOT NULL CHECK(length(actor_epoch_binding_hmac)=64),
  intent_hmac TEXT NOT NULL CHECK(length(intent_hmac)=64),
  expected_generation INTEGER NOT NULL CHECK(expected_generation IN (0,1)),
  opening_date TEXT,
  amount_yen INTEGER CHECK(amount_yen IS NULL OR amount_yen>=0),
  recovery_until INTEGER NOT NULL CHECK(recovery_until>0),
  observations INTEGER NOT NULL DEFAULT 0 CHECK(observations BETWEEN 0 AND 4),
  state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','manual_review','committed')),
  PRIMARY KEY(owner_scope_hmac,operation),
  CHECK(
    (operation='setup.admin' AND expected_generation=0 AND opening_date IS NULL AND amount_yen IS NULL)
    OR (operation='setup.opening' AND expected_generation=1 AND opening_date IS NOT NULL AND amount_yen IS NOT NULL)
  )
);
-- Reserve atomically; changes() must be exactly 1. No row means manual halt.
-- UPDATE phase47_pending_recovery
--    SET observations=observations+1
--  WHERE owner_scope_hmac=? AND operation=? AND state='pending'
--    AND recovery_until>? AND observations<4;
-- Compare+finalize using the reserved observations and state='pending'.
-- No auto DELETE, no Phase39 POST, no new operation ID, no business D1 binding.
