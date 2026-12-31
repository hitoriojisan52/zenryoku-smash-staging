-- T01 additive upload staging; no existing capacity definitions changed.
CREATE TABLE app_entry_upload_sets (
 upload_id TEXT PRIMARY KEY NOT NULL CHECK(length(upload_id) BETWEEN 12 AND 100),
 actor_member_id TEXT NOT NULL REFERENCES members(member_id),
 target_id TEXT NOT NULL CHECK(length(target_id) BETWEEN 1 AND 100),
 purpose TEXT NOT NULL CHECK(purpose IN ('tournament','document-original','document-guidance','document-copy','document-layout')),
 expected_version INTEGER NOT NULL CHECK(expected_version>=0),
 manifest_hash TEXT NOT NULL CHECK(length(manifest_hash)=64 AND manifest_hash NOT GLOB '*[^0-9a-f]*'),
 created_at INTEGER NOT NULL CHECK(created_at>0),
 expires_at INTEGER NOT NULL CHECK(expires_at>created_at AND expires_at<=created_at+900),
 state TEXT NOT NULL DEFAULT 'open' CHECK(state IN ('open','committed','expired'))
);
CREATE TABLE app_entry_upload_files (
 upload_id TEXT NOT NULL REFERENCES app_entry_upload_sets(upload_id),
 file_no INTEGER NOT NULL CHECK(file_no BETWEEN 0 AND 5),
 kind TEXT NOT NULL CHECK(kind IN ('guidance','original','copy')),
 name TEXT CHECK(name IS NULL OR length(name) BETWEEN 1 AND 120),
 replace_version INTEGER CHECK(replace_version IS NULL OR replace_version>0),
 split_count INTEGER CHECK(split_count IS NULL OR (kind='copy' AND split_count BETWEEN 2 AND 20)),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND CASE kind WHEN 'guidance' THEN 2097152 ELSE 1048576 END),
 expected_hash TEXT NOT NULL CHECK(length(expected_hash)=64 AND expected_hash NOT GLOB '*[^0-9a-f]*'),
 chunk_count INTEGER NOT NULL CHECK(chunk_count=(size_bytes+87380)/87381),
 PRIMARY KEY(upload_id,file_no)
);
CREATE TABLE app_entry_upload_chunks (
 upload_id TEXT NOT NULL,file_no INTEGER NOT NULL,chunk_no INTEGER NOT NULL CHECK(chunk_no BETWEEN 0 AND 24),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 87381),
 digest TEXT NOT NULL CHECK(length(digest)=64 AND digest NOT GLOB '*[^0-9a-f]*'),
 data TEXT NOT NULL CHECK(typeof(data)='text' AND length(data) BETWEEN 4 AND 116508 AND length(data)%4=0 AND data NOT GLOB '*[^A-Za-z0-9+/=]*'),
 PRIMARY KEY(upload_id,file_no,chunk_no),FOREIGN KEY(upload_id,file_no) REFERENCES app_entry_upload_files(upload_id,file_no)
);
CREATE TABLE app_entry_upload_seals (
 upload_id TEXT NOT NULL,file_no INTEGER NOT NULL,
 content_hash TEXT NOT NULL CHECK(length(content_hash)=64 AND content_hash NOT GLOB '*[^0-9a-f]*'),
 validated_at INTEGER NOT NULL CHECK(validated_at>0),
 validator_version INTEGER NOT NULL CHECK(validator_version=1),
 PRIMARY KEY(upload_id,file_no),FOREIGN KEY(upload_id,file_no) REFERENCES app_entry_upload_files(upload_id,file_no)
);
CREATE TRIGGER app_entry_upload_set_guard BEFORE INSERT ON app_entry_upload_sets
WHEN NEW.state<>'open' OR (SELECT COUNT(*) FROM app_entry_upload_sets WHERE state='open')>=4
BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_RESERVATION'); END;
CREATE TRIGGER app_entry_upload_file_guard BEFORE INSERT ON app_entry_upload_files
WHEN NOT EXISTS(SELECT 1 FROM app_entry_upload_sets WHERE upload_id=NEW.upload_id AND state='open')
 OR NEW.size_bytes+(SELECT COALESCE(SUM(size_bytes),0) FROM app_entry_upload_files WHERE upload_id=NEW.upload_id)>3145728
 OR NEW.size_bytes+(SELECT COALESCE(SUM(f.size_bytes),0) FROM app_entry_upload_files f JOIN app_entry_upload_sets s USING(upload_id) WHERE s.state='open')>12582912
 OR NEW.size_bytes+(SELECT COALESCE(SUM(size_bytes),0) FROM (SELECT size_bytes FROM app_entry_capacity_originals UNION ALL SELECT size_bytes FROM app_entry_capacity_guidance UNION ALL SELECT size_bytes FROM app_entry_capacity_copies UNION ALL SELECT f.size_bytes FROM app_entry_upload_files f JOIN app_entry_upload_sets s USING(upload_id) WHERE s.state='open'))>262144000
BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_RESERVATION'); END;
CREATE TRIGGER app_entry_upload_chunk_guard BEFORE INSERT ON app_entry_upload_chunks
WHEN NOT EXISTS(SELECT 1 FROM app_entry_upload_files f JOIN app_entry_upload_sets s USING(upload_id) WHERE f.upload_id=NEW.upload_id AND f.file_no=NEW.file_no AND s.state='open' AND NEW.chunk_no<f.chunk_count
 AND NEW.size_bytes=CASE WHEN NEW.chunk_no=f.chunk_count-1 THEN f.size_bytes-NEW.chunk_no*87381 ELSE 87381 END
 AND length(NEW.data)=((NEW.size_bytes+2)/3)*4 AND (NEW.chunk_no=f.chunk_count-1 OR instr(NEW.data,'=')=0))
 OR EXISTS(SELECT 1 FROM app_entry_upload_seals v WHERE v.upload_id=NEW.upload_id AND v.file_no=NEW.file_no)
BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_CHUNK_SHAPE'); END;
CREATE TRIGGER app_entry_upload_seal_guard BEFORE INSERT ON app_entry_upload_seals
WHEN NOT EXISTS(SELECT 1 FROM app_entry_upload_sets s JOIN app_entry_upload_files f USING(upload_id) WHERE f.upload_id=NEW.upload_id AND f.file_no=NEW.file_no AND s.state='open' AND NEW.content_hash=f.expected_hash
 AND (SELECT COUNT(*) FROM app_entry_upload_chunks c WHERE c.upload_id=f.upload_id AND c.file_no=f.file_no)=f.chunk_count
 AND (SELECT SUM(size_bytes) FROM app_entry_upload_chunks c WHERE c.upload_id=f.upload_id AND c.file_no=f.file_no)=f.size_bytes
 AND (SELECT COUNT(*) FROM app_entry_upload_proofs p WHERE p.upload_id=f.upload_id AND p.file_no=f.file_no)=f.chunk_count)
BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_UNSEALED'); END;
CREATE TRIGGER app_entry_upload_set_immutable BEFORE UPDATE ON app_entry_upload_sets
WHEN NEW.upload_id<>OLD.upload_id OR NEW.actor_member_id<>OLD.actor_member_id OR NEW.target_id<>OLD.target_id OR NEW.purpose<>OLD.purpose OR NEW.expected_version<>OLD.expected_version OR NEW.manifest_hash<>OLD.manifest_hash OR NEW.created_at<>OLD.created_at OR NEW.expires_at<>OLD.expires_at OR OLD.state<>'open' OR NEW.state NOT IN ('committed','expired')
BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_IMMUTABLE'); END;
CREATE TRIGGER app_entry_upload_files_immutable BEFORE UPDATE ON app_entry_upload_files BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_IMMUTABLE'); END;
CREATE TRIGGER app_entry_upload_chunks_immutable BEFORE UPDATE ON app_entry_upload_chunks BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_IMMUTABLE'); END;
CREATE TRIGGER app_entry_upload_seals_immutable BEFORE UPDATE ON app_entry_upload_seals BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_IMMUTABLE'); END;
CREATE TRIGGER app_entry_upload_set_no_delete BEFORE DELETE ON app_entry_upload_sets BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_IMMUTABLE'); END;
CREATE TRIGGER app_entry_upload_files_no_delete BEFORE DELETE ON app_entry_upload_files BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_IMMUTABLE'); END;
CREATE TRIGGER app_entry_upload_seals_no_delete BEFORE DELETE ON app_entry_upload_seals BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_IMMUTABLE'); END;
-- Only a terminal staging set can reclaim transient bytes. No canonical file,
-- manifest, audit/receipt or previous version is removed by this prototype.
CREATE TRIGGER app_entry_upload_chunks_delete_guard BEFORE DELETE ON app_entry_upload_chunks
WHEN NOT EXISTS(SELECT 1 FROM app_entry_upload_sets s WHERE s.upload_id=OLD.upload_id AND s.state IN ('committed','expired'))
BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_IMMUTABLE'); END;

CREATE INDEX app_entry_upload_open_expiry ON app_entry_upload_sets(expires_at) WHERE state='open';

-- Transient SHA-256 continuation evidence; raw tail may contain file bytes.
-- Nothing in this table is returned by any route or retained after terminal cleanup.
CREATE TABLE app_entry_upload_proofs (
 upload_id TEXT NOT NULL,file_no INTEGER NOT NULL,chunk_no INTEGER NOT NULL,
 chunk_digest TEXT NOT NULL CHECK(length(chunk_digest)=64 AND chunk_digest NOT GLOB '*[^0-9a-f]*'),
 previous_mac TEXT NOT NULL CHECK(length(previous_mac)=64 AND previous_mac NOT GLOB '*[^0-9a-f]*'),
 state_json TEXT NOT NULL CHECK(length(state_json) BETWEEN 90 AND 300 AND json_valid(state_json)),
 state_mac TEXT NOT NULL CHECK(length(state_mac)=64 AND state_mac NOT GLOB '*[^0-9a-f]*'),
 PRIMARY KEY(upload_id,file_no,chunk_no),FOREIGN KEY(upload_id,file_no,chunk_no) REFERENCES app_entry_upload_chunks(upload_id,file_no,chunk_no)
);
CREATE TRIGGER app_entry_upload_proof_guard BEFORE INSERT ON app_entry_upload_proofs
WHEN NOT EXISTS(SELECT 1 FROM app_entry_upload_chunks c JOIN app_entry_upload_sets s USING(upload_id) WHERE c.upload_id=NEW.upload_id AND c.file_no=NEW.file_no AND c.chunk_no=NEW.chunk_no AND c.digest=NEW.chunk_digest AND s.state='open')
 OR EXISTS(SELECT 1 FROM app_entry_upload_seals v WHERE v.upload_id=NEW.upload_id AND v.file_no=NEW.file_no)
 OR (NEW.chunk_no=0 AND NEW.previous_mac<>printf('%064d',0))
 OR (NEW.chunk_no>0 AND NOT EXISTS(SELECT 1 FROM app_entry_upload_proofs p WHERE p.upload_id=NEW.upload_id AND p.file_no=NEW.file_no AND p.chunk_no=NEW.chunk_no-1 AND p.state_mac=NEW.previous_mac))
BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_PROOF'); END;
CREATE TRIGGER app_entry_upload_proof_immutable BEFORE UPDATE ON app_entry_upload_proofs BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_IMMUTABLE'); END;
CREATE TRIGGER app_entry_upload_proof_delete_guard BEFORE DELETE ON app_entry_upload_proofs
WHEN NOT EXISTS(SELECT 1 FROM app_entry_upload_sets s WHERE s.upload_id=OLD.upload_id AND s.state IN ('committed','expired'))
BEGIN SELECT RAISE(ABORT,'ENTRY_UPLOAD_IMMUTABLE'); END;

-- Reclaim transient bytes only when an exact open set transitions to expired.
CREATE TRIGGER app_entry_upload_expire_payload AFTER UPDATE OF state ON app_entry_upload_sets
WHEN OLD.state='open' AND NEW.state='expired'
BEGIN
 DELETE FROM app_entry_upload_proofs WHERE upload_id=NEW.upload_id;
 DELETE FROM app_entry_upload_chunks WHERE upload_id=NEW.upload_id;
END;
