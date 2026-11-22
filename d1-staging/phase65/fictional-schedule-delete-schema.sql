-- Phase65 completely synthetic local SQLite tables; NOT a production migration.
CREATE TABLE p65_related(
 source_name TEXT NOT NULL CHECK(source_name IN (
  'cash','match_session','match_revision','match_history','share_link',
  'visitor_request_shadow','receipt_history_shadow','attendance_shadow')),
 record_id TEXT NOT NULL,
 practice_id TEXT NOT NULL REFERENCES p62_practice(practice_id),
 info TEXT NOT NULL DEFAULT '{}',
 PRIMARY KEY(source_name,record_id)
);
CREATE TABLE p65_schedule_archive(
 practice_id TEXT PRIMARY KEY,
 operation_id TEXT NOT NULL UNIQUE,
 actor TEXT NOT NULL,
 snapshot_json TEXT NOT NULL,
 snapshot_sha256 TEXT NOT NULL CHECK(length(snapshot_sha256)=64),
 state TEXT NOT NULL CHECK(state='completed'),
 created_at INTEGER NOT NULL DEFAULT 1000
);
CREATE TRIGGER p65_archive_immutable_update BEFORE UPDATE ON p65_schedule_archive
BEGIN SELECT RAISE(ABORT,'p65_no_archive_edit'); END;
CREATE TRIGGER p65_archive_immutable_delete BEFORE DELETE ON p65_schedule_archive
BEGIN SELECT RAISE(ABORT,'p65_no_archive_delete'); END;
CREATE TABLE p65_operation_audit(
 operation_id TEXT PRIMARY KEY,
 actor TEXT NOT NULL,
 operation TEXT NOT NULL CHECK(operation='schedule.change/delete'),
 practice_id TEXT NOT NULL,
 expected_version INTEGER NOT NULL,
 result_json TEXT NOT NULL
);
CREATE TRIGGER p65_audit_immutable_update BEFORE UPDATE ON p65_operation_audit
BEGIN SELECT RAISE(ABORT,'p65_no_audit_edit'); END;
CREATE TRIGGER p65_audit_immutable_delete BEFORE DELETE ON p65_operation_audit
BEGIN SELECT RAISE(ABORT,'p65_no_audit_delete'); END;