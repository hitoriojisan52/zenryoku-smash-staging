-- T01: additive immutable archive. Apply only after compatibility runtime is live
-- and separately authorized catalog, backup, exclusivity and quota checks pass.
CREATE TABLE app_entry_capacity_versions (
 kind TEXT NOT NULL CHECK(kind IN ('guidance','original','copy')),
 tournament_id TEXT NOT NULL REFERENCES app_entry_tournaments(tournament_id),
 version INTEGER NOT NULL CHECK(version BETWEEN 1 AND CASE kind WHEN 'copy' THEN 20 ELSE 10 END),
 operation_id TEXT NOT NULL UNIQUE REFERENCES app_entry_document_operations(operation_id),
 content_hash TEXT NOT NULL CHECK(length(content_hash)=64 AND content_hash NOT GLOB '*[^0-9a-f]*'),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND CASE kind WHEN 'guidance' THEN 2097152 ELSE 1048576 END),
 part_count INTEGER NOT NULL CHECK(part_count=(size_bytes+262142)/262143),
 association_year INTEGER CHECK(association_year BETWEEN 1900 AND 9999),
 snapshot_hash TEXT CHECK(length(snapshot_hash)=64 AND snapshot_hash NOT GLOB '*[^0-9a-f]*'),
 application_count INTEGER CHECK(application_count>=1),
 CHECK((kind='copy' AND association_year IS NOT NULL AND snapshot_hash IS NOT NULL AND application_count IS NOT NULL)
 OR (kind<>'copy' AND association_year IS NULL AND snapshot_hash IS NULL AND application_count IS NULL)),
 PRIMARY KEY(kind,tournament_id,version)
);
CREATE TABLE app_entry_capacity_parts (
 operation_id TEXT NOT NULL REFERENCES app_entry_capacity_versions(operation_id),
 part_no INTEGER NOT NULL CHECK(part_no BETWEEN 0 AND 8),
 data TEXT NOT NULL CHECK(typeof(data)='text' AND length(data) BETWEEN 4 AND 349524 AND length(data)%4=0 AND data NOT GLOB '*[^A-Za-z0-9+/=]*'),
 PRIMARY KEY(operation_id,part_no)
);
CREATE TRIGGER app_entry_capacity_part_shape BEFORE INSERT ON app_entry_capacity_parts
WHEN NOT EXISTS(SELECT 1 FROM app_entry_capacity_versions v WHERE v.operation_id=NEW.operation_id AND NEW.part_no<v.part_count
 AND length(NEW.data)=CASE WHEN NEW.part_no=v.part_count-1 THEN ((v.size_bytes-NEW.part_no*262143+2)/3)*4 ELSE 349524 END
 AND (NEW.part_no=v.part_count-1 OR instr(NEW.data,'=')=0))
BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_PART_SHAPE'); END;
CREATE VIEW app_entry_capacity_originals AS
 SELECT tournament_id,version,operation_id,content_hash,file_base64,size_bytes,0 AS part_count FROM app_entry_originals
 UNION ALL SELECT tournament_id,version,operation_id,content_hash,NULL,size_bytes,part_count FROM app_entry_capacity_versions WHERE kind='original';
CREATE VIEW app_entry_capacity_guidance AS
 SELECT tournament_id,version,operation_id,content_hash,file_base64,size_bytes,0 AS part_count FROM app_entry_guidance_originals
 UNION ALL SELECT tournament_id,version,operation_id,content_hash,NULL,size_bytes,part_count FROM app_entry_capacity_versions WHERE kind='guidance';
CREATE VIEW app_entry_capacity_copies AS
 SELECT tournament_id,version,operation_id,association_year,snapshot_hash,content_hash,file_base64,size_bytes,application_count,0 AS part_count FROM app_entry_submission_copies
 UNION ALL SELECT tournament_id,version,operation_id,association_year,snapshot_hash,content_hash,NULL,size_bytes,application_count,part_count FROM app_entry_capacity_versions WHERE kind='copy';
CREATE TRIGGER app_entry_capacity_version_sequence BEFORE INSERT ON app_entry_capacity_versions
WHEN (NEW.kind='guidance' AND (NEW.version<>(SELECT COALESCE(MAX(version),0)+1 FROM app_entry_capacity_guidance WHERE tournament_id=NEW.tournament_id) OR (SELECT COUNT(*) FROM app_entry_capacity_guidance)>=100))
 OR (NEW.kind='original' AND (NEW.version<>(SELECT COALESCE(MAX(version),0)+1 FROM app_entry_capacity_originals WHERE tournament_id=NEW.tournament_id) OR (SELECT COUNT(*) FROM app_entry_capacity_originals)>=100))
 OR (NEW.kind='copy' AND (NEW.version<>(SELECT COALESCE(MAX(version),0)+1 FROM app_entry_capacity_copies WHERE tournament_id=NEW.tournament_id) OR (SELECT COUNT(*) FROM app_entry_capacity_copies)>=200))
BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_SEQUENCE'); END;
-- Preserve the old theoretical aggregate (100*1MiB + 300*0.5MiB).
-- Metadata only; all earlier immutable versions count, including removed publications.
CREATE TRIGGER app_entry_capacity_storage_budget BEFORE INSERT ON app_entry_capacity_versions
WHEN NEW.size_bytes + (SELECT COALESCE(SUM(size_bytes),0) FROM (
 SELECT size_bytes FROM app_entry_originals UNION ALL SELECT size_bytes FROM app_entry_guidance_originals
 UNION ALL SELECT size_bytes FROM app_entry_submission_copies UNION ALL SELECT size_bytes FROM app_entry_capacity_versions
)) > 262144000
BEGIN SELECT RAISE(ABORT,'ENTRY_DOCUMENT_STORAGE_LIMIT'); END;
CREATE TABLE app_entry_capacity_copy_links (
 tournament_id TEXT NOT NULL REFERENCES app_entry_tournaments(tournament_id),
 copy_version INTEGER NOT NULL,
 original_version INTEGER NOT NULL,
 PRIMARY KEY(tournament_id,copy_version)
);
CREATE VIEW app_entry_capacity_links AS SELECT * FROM app_entry_copy_originals UNION ALL SELECT * FROM app_entry_capacity_copy_links;
CREATE TRIGGER app_entry_capacity_link_check BEFORE INSERT ON app_entry_capacity_copy_links
WHEN NOT EXISTS(SELECT 1 FROM app_entry_capacity_copies WHERE tournament_id=NEW.tournament_id AND version=NEW.copy_version AND part_count>0)
 OR NOT EXISTS(SELECT 1 FROM app_entry_capacity_originals WHERE tournament_id=NEW.tournament_id AND version=NEW.original_version)
BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_LINK'); END;
CREATE TABLE app_entry_capacity_mark_rows (
 tournament_id TEXT NOT NULL REFERENCES app_entry_tournaments(tournament_id),
 copy_version INTEGER NOT NULL,
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 100),
 action TEXT NOT NULL CHECK(action IN ('submitted','corrected')),
 reason TEXT NOT NULL CHECK((action='submitted' AND reason='') OR (action='corrected' AND length(trim(reason)) BETWEEN 1 AND 300)),
 operation_id TEXT NOT NULL UNIQUE REFERENCES app_entry_document_operations(operation_id),
 PRIMARY KEY(tournament_id,revision)
);
CREATE INDEX app_entry_capacity_mark_lookup ON app_entry_capacity_mark_rows(tournament_id,copy_version,revision);
CREATE VIEW app_entry_capacity_marks AS SELECT * FROM app_entry_submission_marks UNION ALL SELECT * FROM app_entry_capacity_mark_rows;
CREATE TRIGGER app_entry_capacity_mark_check BEFORE INSERT ON app_entry_capacity_mark_rows
WHEN NOT EXISTS(SELECT 1 FROM app_entry_capacity_copies WHERE tournament_id=NEW.tournament_id AND version=NEW.copy_version)
 OR NEW.revision<>(SELECT COALESCE(MAX(revision),0)+1 FROM app_entry_capacity_marks WHERE tournament_id=NEW.tournament_id)
 OR NEW.action=COALESCE((SELECT action FROM app_entry_capacity_marks WHERE tournament_id=NEW.tournament_id AND copy_version=NEW.copy_version ORDER BY revision DESC LIMIT 1),'corrected')
BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_MARK'); END;
CREATE TRIGGER app_entry_capacity_versions_no_update BEFORE UPDATE ON app_entry_capacity_versions BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_IMMUTABLE'); END;
CREATE TRIGGER app_entry_capacity_versions_no_delete BEFORE DELETE ON app_entry_capacity_versions BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_IMMUTABLE'); END;
CREATE TRIGGER app_entry_capacity_parts_no_update BEFORE UPDATE ON app_entry_capacity_parts BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_IMMUTABLE'); END;
CREATE TRIGGER app_entry_capacity_parts_no_delete BEFORE DELETE ON app_entry_capacity_parts BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_IMMUTABLE'); END;
CREATE TRIGGER app_entry_capacity_copy_links_no_update BEFORE UPDATE ON app_entry_capacity_copy_links BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_IMMUTABLE'); END;
CREATE TRIGGER app_entry_capacity_copy_links_no_delete BEFORE DELETE ON app_entry_capacity_copy_links BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_IMMUTABLE'); END;
CREATE TRIGGER app_entry_capacity_mark_rows_no_update BEFORE UPDATE ON app_entry_capacity_mark_rows BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_IMMUTABLE'); END;
CREATE TRIGGER app_entry_capacity_mark_rows_no_delete BEFORE DELETE ON app_entry_capacity_mark_rows BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_IMMUTABLE'); END;
CREATE TRIGGER app_entry_capacity_seal_originals BEFORE INSERT ON app_entry_originals BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_LEGACY_WRITER'); END;
CREATE TRIGGER app_entry_capacity_seal_guidance_originals BEFORE INSERT ON app_entry_guidance_originals BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_LEGACY_WRITER'); END;
CREATE TRIGGER app_entry_capacity_seal_submission_copies BEFORE INSERT ON app_entry_submission_copies BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_LEGACY_WRITER'); END;
CREATE TRIGGER app_entry_capacity_seal_copy_originals BEFORE INSERT ON app_entry_copy_originals BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_LEGACY_WRITER'); END;
CREATE TRIGGER app_entry_capacity_seal_submission_marks BEFORE INSERT ON app_entry_submission_marks BEGIN SELECT RAISE(ABORT,'ENTRY_CAPACITY_LEGACY_WRITER'); END;
