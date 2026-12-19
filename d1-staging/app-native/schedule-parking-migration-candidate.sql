-- Additive, separately authorized verification migration. Do not run on production.
ALTER TABLE practices ADD COLUMN parking_enabled INTEGER NOT NULL DEFAULT 0 CHECK(parking_enabled IN (0,1));
ALTER TABLE practices ADD COLUMN parking_open INTEGER NOT NULL DEFAULT 0 CHECK(parking_open IN (0,1));
ALTER TABLE practices ADD COLUMN parking_confirmed INTEGER NOT NULL DEFAULT 0 CHECK(parking_confirmed IN (0,1));
ALTER TABLE practices ADD COLUMN parking_revision INTEGER NOT NULL DEFAULT 0 CHECK(parking_revision>=0);
CREATE TABLE practice_parking_requests(
 practice_id TEXT NOT NULL REFERENCES practices(practice_id) ON DELETE CASCADE,
 participant_id TEXT NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
 decision TEXT NOT NULL CHECK(decision IN ('pending','allowed','denied')),
 PRIMARY KEY(practice_id,participant_id)
);
CREATE TRIGGER practice_parking_remove_deleted_attendance AFTER DELETE ON attendances BEGIN
 DELETE FROM practice_parking_requests WHERE practice_id=OLD.practice_id AND participant_id=OLD.participant_id;
END;
CREATE TRIGGER practice_parking_remove_deleted_practice AFTER DELETE ON practices BEGIN
 DELETE FROM practice_parking_requests WHERE practice_id=OLD.practice_id;
END;
CREATE TRIGGER practice_parking_reset_disabled AFTER UPDATE OF parking_enabled ON practices
 WHEN OLD.parking_enabled=1 AND NEW.parking_enabled=0 BEGIN
 DELETE FROM practice_parking_requests WHERE practice_id=OLD.practice_id;
END;
CREATE TRIGGER practice_parking_remove_inactive_member AFTER UPDATE OF active ON members
 WHEN NEW.active<>1 BEGIN
 DELETE FROM practice_parking_requests WHERE participant_id=OLD.member_id;
END;
CREATE TRIGGER practice_parking_request_insert AFTER INSERT ON practice_parking_requests BEGIN
 UPDATE practices SET parking_revision=parking_revision+1 WHERE practice_id=NEW.practice_id;
END;
CREATE TRIGGER practice_parking_request_update AFTER UPDATE OF decision ON practice_parking_requests
 WHEN NEW.decision<>OLD.decision BEGIN
 UPDATE practices SET parking_revision=parking_revision+1 WHERE practice_id=NEW.practice_id;
END;
CREATE TRIGGER practice_parking_request_delete AFTER DELETE ON practice_parking_requests BEGIN
 UPDATE practices SET parking_revision=parking_revision+1 WHERE practice_id=OLD.practice_id;
END;
-- All ordinary attendance writes already audit the resulting state; this
-- also invalidates a pending request when a manager records an absence.
CREATE TRIGGER practice_parking_remove_absent AFTER INSERT ON operation_audit
 WHEN NEW.operation IN ('attendance.submit','participant.change')
 AND CASE WHEN json_valid(NEW.result_json) THEN json_extract(NEW.result_json,'$.response.attendanceStatus')='absent' ELSE 0 END BEGIN
 DELETE FROM practice_parking_requests
 WHERE practice_id=json_extract(NEW.result_json,'$.response.practiceId')
 AND participant_id=json_extract(NEW.result_json,'$.response.participantId');
END;
