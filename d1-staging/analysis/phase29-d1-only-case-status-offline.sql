-- Phase29: fictional SQLite :memory: model ONLY, not a Cloudflare migration.
-- B APPROVED: exceptional personal-data action applies ONLY to specified D1
-- Form-history vault rows, not actual Google original or backups.
-- The other stores are unresolved, not "erased" or "completed".
--
-- Existing Phase28 fixture tables must be created first. This table contains
-- no original person name, mail, memo, LINE token or original Form values.
CREATE TABLE phase29_synthetic_d1_only_case_progress (
  case_id TEXT PRIMARY KEY REFERENCES phase28_synthetic_exception_cases(case_id),
  scope TEXT NOT NULL DEFAULT 'D1_ONLY' CHECK(scope='D1_ONLY'),
  operation TEXT NOT NULL CHECK(operation IN ('mask','erase')),
  d1_target_status TEXT NOT NULL DEFAULT 'planned'
    CHECK(d1_target_status IN ('planned','applied_selected_rows')),
  google_original_status TEXT NOT NULL DEFAULT 'unresolved'
    CHECK(google_original_status='unresolved'),
  backup_status TEXT NOT NULL DEFAULT 'unresolved'
    CHECK(backup_status='unresolved'),
  selected_rows INTEGER NOT NULL CHECK(selected_rows>=1),
  version INTEGER NOT NULL DEFAULT 0 CHECK(version IN (0,1)),
  CHECK ((d1_target_status='planned' AND version=0) OR
         (d1_target_status='applied_selected_rows' AND version=1))
);
CREATE TRIGGER phase29_d1_only_case_insert_valid
BEFORE INSERT ON phase29_synthetic_d1_only_case_progress
WHEN NEW.d1_target_status!='planned' OR NEW.version!=0 OR
     NOT EXISTS (
       SELECT 1 FROM phase28_synthetic_exception_cases AS c
       WHERE c.case_id=NEW.case_id AND c.approved=1
         AND c.action=NEW.operation
         AND c.requested_by_identity_verified=1
         AND c.subject_scope_verified=1
         AND c.retention_hold_reviewed=1
         AND c.legal_or_accounting_hold=0
     )
     OR NEW.selected_rows!=(
       SELECT COUNT(*) FROM phase28_synthetic_case_targets
       WHERE case_id=NEW.case_id
     )
BEGIN SELECT RAISE(ABORT,'D1_ONLY_INITIAL_CASE_INVALID'); END;
CREATE TRIGGER phase29_d1_only_case_duplicate
BEFORE INSERT ON phase29_synthetic_d1_only_case_progress
WHEN EXISTS(
  SELECT 1 FROM phase29_synthetic_d1_only_case_progress
  WHERE case_id=NEW.case_id
)
BEGIN SELECT RAISE(ABORT,'D1_ONLY_CASE_ALREADY_RECORDED'); END;

-- Cannot mark D1 selected rows applied until an append-only audit exists and
-- every explicitly approved row has been verified to carry the case outcome.
-- Still does NOT prove all real copies/snapshots have been found, nor that
-- Cloudflare D1 was really mutated. Real target identity is not simulated.
CREATE TRIGGER phase29_d1_only_case_applied_guard
BEFORE UPDATE ON phase29_synthetic_d1_only_case_progress
WHEN OLD.d1_target_status!='planned' OR NEW.d1_target_status!='applied_selected_rows'
 OR NEW.version!=OLD.version+1
 OR NEW.scope!='D1_ONLY' OR NEW.google_original_status!='unresolved'
 OR NEW.backup_status!='unresolved'
 OR NEW.case_id!=OLD.case_id OR NEW.operation!=OLD.operation
 OR NEW.selected_rows!=OLD.selected_rows
 OR NOT EXISTS (
   SELECT 1 FROM phase28_synthetic_exception_cases AS c
   JOIN phase28_synthetic_exception_audit AS a ON a.case_id=c.case_id
   WHERE c.case_id=NEW.case_id AND c.approved=1 AND
       c.action=NEW.operation AND a.admin_member_id=c.admin_member_id
 )
 OR (SELECT COUNT(*) FROM phase28_synthetic_case_targets
     WHERE case_id=NEW.case_id)!=OLD.selected_rows
 OR EXISTS (
   SELECT 1 FROM phase28_synthetic_case_targets AS t
   LEFT JOIN phase28_synthetic_private_vault AS v
     ON v.snapshot_id=t.snapshot_id AND
        v.source_row_number=t.source_row_number
   WHERE t.case_id=NEW.case_id
     AND (
       v.snapshot_id IS NULL OR
       v.last_case_id!=NEW.case_id OR
       v.privacy_state!=CASE WHEN NEW.operation='mask' THEN 'masked'
                            ELSE 'erased' END OR
       (NEW.operation='erase' AND v.displayed_cells_json IS NOT NULL)
     )
 )
BEGIN SELECT RAISE(ABORT,'D1_ONLY_TARGETS_NOT_VERIFIED'); END;

CREATE TRIGGER phase29_d1_only_case_delete_block
BEFORE DELETE ON phase29_synthetic_d1_only_case_progress
BEGIN SELECT RAISE(ABORT,'D1_ONLY_CASE_IMMUTABLE'); END;

CREATE TRIGGER phase29_d1_only_case_claim_block
BEFORE INSERT ON phase29_synthetic_d1_only_case_progress
WHEN NEW.google_original_status!='unresolved' OR
     NEW.backup_status!='unresolved' OR NEW.scope!='D1_ONLY'
BEGIN SELECT RAISE(ABORT,'CROSS_STORE_CLAIM_FORBIDDEN'); END;

-- A sanitized status projection. No "all sources erased" status exists.
CREATE VIEW phase29_synthetic_d1_only_status_readonly AS
SELECT case_id,operation,scope,
       CASE WHEN d1_target_status='applied_selected_rows'
            THEN 'D1_SELECTED_ROWS_APPLIED_OTHER_STORES_UNRESOLVED'
            ELSE 'D1_ONLY_NOT_VERIFIED'
       END AS report_code,
       google_original_status,backup_status
FROM phase29_synthetic_d1_only_case_progress;
