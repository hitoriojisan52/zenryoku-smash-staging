-- Candidate; do not alter the deployed preview schema or apply on import.
-- Images are owner-bound normalized JPEG only; never store original uploads.
CREATE TABLE app_smash_profile_images (
 member_id TEXT PRIMARY KEY REFERENCES app_smash_profiles(member_id),
 jpeg_base64 TEXT NOT NULL CHECK(length(jpeg_base64) BETWEEN 4 AND 218456),
 width INTEGER NOT NULL CHECK(typeof(width)='integer' AND width BETWEEN 1 AND 512),
 height INTEGER NOT NULL CHECK(typeof(height)='integer' AND height BETWEEN 1 AND 512),
 bytes INTEGER NOT NULL CHECK(typeof(bytes)='integer' AND bytes BETWEEN 1 AND 163840),
 sha256 TEXT NOT NULL CHECK(length(sha256)=64)
);
