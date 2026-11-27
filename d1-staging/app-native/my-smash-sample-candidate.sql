-- Additive catalog, seeded with the existing immutable 24 static illustrations.
CREATE TABLE app_smash_sample_catalog (
 sample_id TEXT PRIMARY KEY CHECK(length(sample_id) BETWEEN 3 AND 20),
 slot_id TEXT NOT NULL REFERENCES app_smash_sample_catalog(sample_id),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version>=1),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 40),
 selectable INTEGER NOT NULL CHECK(selectable IN (0,1)),
 jpeg_base64 TEXT, width INTEGER, height INTEGER, bytes INTEGER, sha256 TEXT,
 UNIQUE(slot_id,version),
 CHECK((jpeg_base64 IS NULL AND width IS NULL AND height IS NULL AND bytes IS NULL AND sha256 IS NULL AND sample_id=slot_id AND length(sample_id)=3) OR
 (jpeg_base64 IS NOT NULL AND width IS NOT NULL AND height IS NOT NULL AND bytes IS NOT NULL AND sha256 IS NOT NULL AND length(sample_id)=18
 AND length(jpeg_base64) BETWEEN 4 AND 218456 AND typeof(width)='integer' AND width BETWEEN 1 AND 512 AND typeof(height)='integer' AND height BETWEEN 1 AND 512 AND typeof(bytes)='integer' AND bytes BETWEEN 1 AND 163840 AND length(sha256)=64))
);
CREATE TRIGGER tr_smash_sample_catalog_asset_immutable BEFORE UPDATE ON app_smash_sample_catalog WHEN NEW.sample_id IS NOT OLD.sample_id OR NEW.slot_id IS NOT OLD.slot_id OR NEW.jpeg_base64 IS NOT OLD.jpeg_base64 OR NEW.width IS NOT OLD.width OR NEW.height IS NOT OLD.height OR NEW.bytes IS NOT OLD.bytes OR NEW.sha256 IS NOT OLD.sha256 OR NEW.version<>OLD.version+1 BEGIN SELECT RAISE(ABORT,'SMASH_SAMPLE_ASSET_IMMUTABLE'); END;
CREATE TRIGGER tr_smash_sample_catalog_no_delete BEFORE DELETE ON app_smash_sample_catalog BEGIN SELECT RAISE(ABORT,'SMASH_SAMPLE_ASSET_IMMUTABLE'); END;
INSERT INTO app_smash_sample_catalog(sample_id,slot_id,version,display_name,selectable) VALUES
 ('S01','S01',1,'サンプル 1',1),
 ('S02','S02',1,'サンプル 2',1),
 ('S03','S03',1,'サンプル 3',1),
 ('S04','S04',1,'サンプル 4',1),
 ('S05','S05',1,'サンプル 5',1),
 ('S06','S06',1,'サンプル 6',1),
 ('S07','S07',1,'サンプル 7',1),
 ('S08','S08',1,'サンプル 8',1),
 ('S09','S09',1,'サンプル 9',1),
 ('S10','S10',1,'サンプル 10',1),
 ('S11','S11',1,'サンプル 11',1),
 ('S12','S12',1,'サンプル 12',1),
 ('S13','S13',1,'サンプル 13',1),
 ('S14','S14',1,'サンプル 14',1),
 ('S15','S15',1,'サンプル 15',1),
 ('S16','S16',1,'サンプル 16',1),
 ('S17','S17',1,'サンプル 17',1),
 ('S18','S18',1,'サンプル 18',1),
 ('S19','S19',1,'サンプル 19',1),
 ('S20','S20',1,'サンプル 20',1),
 ('S21','S21',1,'サンプル 21',1),
 ('S22','S22',1,'サンプル 22',1),
 ('S23','S23',1,'サンプル 23',1),
 ('S24','S24',1,'サンプル 24',1);
