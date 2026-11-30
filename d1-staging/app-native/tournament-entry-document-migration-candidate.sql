-- Apply once after the existing tournament entry schema and schedule migration.
-- All existing output copies and operation receipts are kept byte-for-byte.
-- This candidate must be run atomically via an approved deployment gate.
CREATE TABLE app_entry_originals (
 tournament_id TEXT NOT NULL REFERENCES app_entry_tournaments(tournament_id),
 version INTEGER NOT NULL CHECK(version>=1),
 operation_id TEXT NOT NULL UNIQUE REFERENCES app_entry_document_operations(operation_id),
 content_hash TEXT NOT NULL CHECK(length(content_hash)=64),
 file_base64 TEXT NOT NULL CHECK(length(file_base64) BETWEEN 4 AND 699052),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 524288),
 PRIMARY KEY(tournament_id,version)
);
CREATE TABLE app_entry_copy_originals (
 tournament_id TEXT NOT NULL,
 copy_version INTEGER NOT NULL,
 original_version INTEGER NOT NULL,
 PRIMARY KEY(tournament_id,copy_version),
 FOREIGN KEY(tournament_id,copy_version) REFERENCES app_entry_submission_copies(tournament_id,version),
 FOREIGN KEY(tournament_id,original_version) REFERENCES app_entry_originals(tournament_id,version)
);
CREATE TABLE app_entry_submission_marks (
 tournament_id TEXT NOT NULL,
 copy_version INTEGER NOT NULL,
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 100),
 action TEXT NOT NULL CHECK(action IN ('submitted','corrected')),
 reason TEXT NOT NULL CHECK((action='submitted' AND reason='') OR (action='corrected' AND length(trim(reason)) BETWEEN 1 AND 300)),
 operation_id TEXT NOT NULL UNIQUE REFERENCES app_entry_document_operations(operation_id),
 PRIMARY KEY(tournament_id,revision),
 FOREIGN KEY(tournament_id,copy_version) REFERENCES app_entry_submission_copies(tournament_id,version)
);
CREATE INDEX app_entry_submission_mark_copy ON app_entry_submission_marks(tournament_id,copy_version,revision);
CREATE TRIGGER app_entry_submission_mark_sequence BEFORE INSERT ON app_entry_submission_marks
WHEN NEW.revision<>(SELECT COALESCE(MAX(revision),0)+1 FROM app_entry_submission_marks WHERE tournament_id=NEW.tournament_id)
 OR NEW.action=COALESCE((SELECT action FROM app_entry_submission_marks WHERE tournament_id=NEW.tournament_id AND copy_version=NEW.copy_version ORDER BY revision DESC LIMIT 1),'corrected')
BEGIN SELECT RAISE(ABORT,'ENTRY_SUBMISSION_SEQUENCE'); END;
CREATE TRIGGER app_entry_original_no_update BEFORE UPDATE ON app_entry_originals BEGIN SELECT RAISE(ABORT,'ENTRY_ORIGINAL_IMMUTABLE'); END;
CREATE TRIGGER app_entry_original_no_delete BEFORE DELETE ON app_entry_originals BEGIN SELECT RAISE(ABORT,'ENTRY_ORIGINAL_IMMUTABLE'); END;
CREATE TRIGGER app_entry_copy_original_no_update BEFORE UPDATE ON app_entry_copy_originals BEGIN SELECT RAISE(ABORT,'ENTRY_ORIGINAL_IMMUTABLE'); END;
CREATE TRIGGER app_entry_copy_original_no_delete BEFORE DELETE ON app_entry_copy_originals BEGIN SELECT RAISE(ABORT,'ENTRY_ORIGINAL_IMMUTABLE'); END;
CREATE TRIGGER app_entry_submission_mark_no_update BEFORE UPDATE ON app_entry_submission_marks BEGIN SELECT RAISE(ABORT,'ENTRY_SUBMISSION_IMMUTABLE'); END;
CREATE TRIGGER app_entry_submission_mark_no_delete BEFORE DELETE ON app_entry_submission_marks BEGIN SELECT RAISE(ABORT,'ENTRY_SUBMISSION_IMMUTABLE'); END;

-- Public guidance is preserved separately from the XLSX originals and copies.
CREATE TABLE app_entry_guidance_originals (
 tournament_id TEXT NOT NULL REFERENCES app_entry_tournaments(tournament_id),
 version INTEGER NOT NULL CHECK(version>=1),
 operation_id TEXT NOT NULL UNIQUE REFERENCES app_entry_document_operations(operation_id),
 content_hash TEXT NOT NULL CHECK(length(content_hash)=64),
 file_base64 TEXT NOT NULL CHECK(length(file_base64) BETWEEN 4 AND 1398104),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 1048576),
 PRIMARY KEY(tournament_id,version)
);
CREATE TRIGGER app_entry_guidance_original_no_update BEFORE UPDATE ON app_entry_guidance_originals BEGIN SELECT RAISE(ABORT,'ENTRY_ORIGINAL_IMMUTABLE'); END;
CREATE TRIGGER app_entry_guidance_original_no_delete BEFORE DELETE ON app_entry_guidance_originals BEGIN SELECT RAISE(ABORT,'ENTRY_ORIGINAL_IMMUTABLE'); END;
