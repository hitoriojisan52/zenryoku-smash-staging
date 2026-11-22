-- Phase64 OFFLINE synthetic single-new-D1 contract; no real migration or deploy.
CREATE TABLE p64_attendance(
 practice_id TEXT NOT NULL REFERENCES p62_practice(practice_id),
 participant_id TEXT NOT NULL,
 category TEXT NOT NULL CHECK(category IN ('member','visitor')),
 name TEXT NOT NULL,
 name_kana TEXT NOT NULL DEFAULT '',
 attending INTEGER NOT NULL CHECK(attending IN (0,1)),
 memo TEXT NOT NULL DEFAULT '' CHECK(length(memo)<=200),
 registered_by TEXT NOT NULL,
 version INTEGER NOT NULL DEFAULT 0 CHECK(version>=0),
 PRIMARY KEY(practice_id,participant_id)
);
CREATE UNIQUE INDEX p64_visitor_global_id ON p64_attendance(participant_id)
WHERE category='visitor';
CREATE TABLE p64_visitor(
 request_id TEXT PRIMARY KEY,
 practice_id TEXT NOT NULL REFERENCES p62_practice(practice_id),
 participant_id TEXT NOT NULL UNIQUE,
 sponsor_id TEXT NOT NULL REFERENCES members(member_id),
 name TEXT NOT NULL,
 name_kana TEXT NOT NULL DEFAULT '',
 memo TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK(status IN ('pending','approved','rejected','withdrawn')),
 version INTEGER NOT NULL DEFAULT 0 CHECK(version>=0)
);
CREATE TABLE p64_match_lock(
 practice_id TEXT PRIMARY KEY REFERENCES p62_practice(practice_id),
 has_match INTEGER NOT NULL DEFAULT 0 CHECK(has_match IN (0,1)),
 deletion_pending INTEGER NOT NULL DEFAULT 0 CHECK(deletion_pending IN (0,1))
);
CREATE TABLE p64_payment(
 practice_id TEXT NOT NULL,
 participant_id TEXT NOT NULL,
 paid INTEGER NOT NULL CHECK(paid IN (0,1)),
 PRIMARY KEY(practice_id,participant_id),
 FOREIGN KEY(practice_id,participant_id)
  REFERENCES p64_attendance(practice_id,participant_id)
);
CREATE TABLE p64_participant_archive_hold(
 participant_id TEXT PRIMARY KEY,
 pending INTEGER NOT NULL CHECK(pending IN (0,1))
);
CREATE TABLE p64_operation(
 operation_id TEXT PRIMARY KEY,
 actor TEXT NOT NULL,
 operation TEXT NOT NULL,
 target TEXT NOT NULL,
 payload_sha256 TEXT NOT NULL CHECK(length(payload_sha256)=64),
 result_json TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT 1000
);
CREATE TRIGGER p64_operation_immutable_update BEFORE UPDATE ON p64_operation
BEGIN SELECT RAISE(ABORT,'p64_immutable_audit'); END;
CREATE TRIGGER p64_operation_immutable_delete BEFORE DELETE ON p64_operation
BEGIN SELECT RAISE(ABORT,'p64_immutable_audit'); END;