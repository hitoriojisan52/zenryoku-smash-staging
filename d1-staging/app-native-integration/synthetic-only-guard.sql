-- New, empty, isolated D1 ONLY. Never run against either existing D1.
-- This marker is deliberately absent from legacy databases. The synthetic
-- integration Worker refuses ALL reads/writes without the exact marker.
CREATE TABLE zs_app_native_integration_guard (
 marker TEXT PRIMARY KEY NOT NULL
   CHECK(marker='ZS-APPNATIVE-SYNTHETIC-ONLY-20261124'),
 fixture_only INTEGER NOT NULL CHECK(fixture_only=1)
);
INSERT INTO zs_app_native_integration_guard(marker,fixture_only)
 VALUES('ZS-APPNATIVE-SYNTHETIC-ONLY-20261124',1);
