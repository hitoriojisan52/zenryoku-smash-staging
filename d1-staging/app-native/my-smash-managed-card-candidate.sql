-- Additive candidate only. Do not execute against a deployed D1 on import.
-- A separately created UR uses the existing stable UR ID of its administrator.
-- The managed content is independent from the administrator's personal SR profile.
CREATE TABLE app_smash_managed_card_content (
 card_id TEXT PRIMARY KEY REFERENCES app_smash_cards(card_id),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 40),
 art_key TEXT NOT NULL CHECK(length(art_key) BETWEEN 3 AND 80),
 effect TEXT NOT NULL CHECK(effect IN ('none','glow','sparkle','warm','mono','cool','vivid','soft','sepia','neon','gold','hologram')),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version>=1),
 jpeg_base64 TEXT,
 width INTEGER,
 height INTEGER,
 bytes INTEGER,
 sha256 TEXT,
 CHECK((jpeg_base64 IS NULL AND width IS NULL AND height IS NULL AND bytes IS NULL AND sha256 IS NULL) OR
 (jpeg_base64 IS NOT NULL AND width IS NOT NULL AND height IS NOT NULL AND bytes IS NOT NULL AND sha256 IS NOT NULL
 AND length(jpeg_base64) BETWEEN 4 AND 218456 AND typeof(width)='integer' AND width BETWEEN 1 AND 512
 AND typeof(height)='integer' AND height BETWEEN 1 AND 512 AND typeof(bytes)='integer' AND bytes BETWEEN 1 AND 163840 AND length(sha256)=64))
);
