-- ADDITIVE CANDIDATE ONLY. Do not apply until individual stage D1 approval.
-- API must remain disabled when any of these guards is absent.
CREATE TRIGGER tr_app_native_delete_archive_no_update
BEFORE UPDATE ON practice_delete_archive_chunks
BEGIN SELECT RAISE(ABORT,'PRACTICE_ARCHIVE_IMMUTABLE'); END;
CREATE TRIGGER tr_app_native_delete_archive_no_delete
BEFORE DELETE ON practice_delete_archive_chunks
BEGIN SELECT RAISE(ABORT,'PRACTICE_ARCHIVE_IMMUTABLE'); END;
CREATE TRIGGER tr_app_native_delete_audit_no_update
BEFORE UPDATE ON operation_audit WHEN OLD.operation IN ('schedule.delete','schedule.edit')
BEGIN SELECT RAISE(ABORT,'SCHEDULE_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_app_native_delete_audit_no_delete
BEFORE DELETE ON operation_audit WHEN OLD.operation IN ('schedule.delete','schedule.edit')
BEGIN SELECT RAISE(ABORT,'SCHEDULE_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_app_native_delete_no_reinsert
BEFORE INSERT ON practices
WHEN EXISTS(SELECT 1 FROM practice_delete_archive_chunks WHERE practice_id=NEW.practice_id)
BEGIN SELECT RAISE(ABORT,'PRACTICE_ALREADY_ARCHIVED'); END;
CREATE TRIGGER tr_app_native_delete_archive_insert
BEFORE INSERT ON practice_delete_archive_chunks
WHEN NEW.status<>'completed' OR NEW.chunk_index>NEW.chunk_count OR
 EXISTS(SELECT 1 FROM practice_delete_archive_chunks WHERE practice_id=NEW.practice_id AND operation_id<>NEW.operation_id)
 OR EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=NEW.operation_id)
BEGIN SELECT RAISE(ABORT,'PRACTICE_ARCHIVE_INSERT_INVALID'); END;
