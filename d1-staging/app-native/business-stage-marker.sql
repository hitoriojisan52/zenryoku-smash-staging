-- Dedicated new business-validation D1 only. Never apply to previous resources.
CREATE TABLE zs_app_business_stage_guard (marker TEXT PRIMARY KEY CHECK(marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124'), auth_only INTEGER NOT NULL CHECK(auth_only=1));
INSERT INTO zs_app_business_stage_guard VALUES('ZS_APP_NATIVE_BUSINESS_STAGE_20261124',1);
