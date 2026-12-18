-- Additive schema candidate. Apply only by the approved, environment-specific
-- schema workflow before the corresponding Worker code is enabled.
ALTER TABLE practices ADD COLUMN participation_locked INTEGER NOT NULL DEFAULT 0
  CHECK (participation_locked IN (0, 1));
