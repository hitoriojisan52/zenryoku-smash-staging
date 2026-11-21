-- Phase28 APPROVED DESIGN for exceptional reviewed masking / deletion.
-- FICTIONAL SQLite :memory: ONLY. Deliberately NOT in migrations/.
-- SUPERSEDES Phase26's monolithic immutable 7-cell JSON for any future real
-- privacy-erasable storage design. Phase26 is retained as historical research.
-- NEVER apply this SQL to a real D1 or copy actual Google Form data without
-- separate explicit permission.
--
-- Only immutable provenance metadata goes in the row index. All seven displayed
-- Form cells (including date and timestamp, potentially identifying) live in
-- one private vault that supports narrow, approved exceptional changes.
CREATE TABLE phase28_synthetic_source_index (
  snapshot_id TEXT NOT NULL CHECK(snapshot_id LIKE 'SYNTHETIC-%'),
  source_row_number INTEGER NOT NULL CHECK(source_row_number >= 2),
  source_role TEXT NOT NULL CHECK(source_role='management-13-tabs'),
  captured_at_utc TEXT NOT NULL,
  column_count INTEGER NOT NULL DEFAULT 7 CHECK(column_count=7),
  PRIMARY KEY (snapshot_id,source_row_number)
);

CREATE TRIGGER phase28_index_immutable_update
BEFORE UPDATE ON phase28_synthetic_source_index
BEGIN SELECT RAISE(ABORT,'FORM_INDEX_IMMUTABLE'); END;
CREATE TRIGGER phase28_index_immutable_delete
BEFORE DELETE ON phase28_synthetic_source_index
BEGIN SELECT RAISE(ABORT,'FORM_INDEX_IMMUTABLE'); END;
CREATE TRIGGER phase28_index_no_duplicate
BEFORE INSERT ON phase28_synthetic_source_index
WHEN EXISTS(
  SELECT 1 FROM phase28_synthetic_source_index
  WHERE snapshot_id=NEW.snapshot_id AND source_row_number=NEW.source_row_number
) BEGIN SELECT RAISE(ABORT,'FORM_INDEX_DUPLICATE'); END;

CREATE TABLE phase28_synthetic_exception_cases (
  case_id TEXT PRIMARY KEY NOT NULL CHECK(case_id LIKE 'CASE-SYNTHETIC-%'),
  action TEXT NOT NULL CHECK(action IN ('mask','erase')),
  requested_by_identity_verified INTEGER NOT NULL CHECK(requested_by_identity_verified=1),
  subject_scope_verified INTEGER NOT NULL CHECK(subject_scope_verified=1),
  retention_hold_reviewed INTEGER NOT NULL CHECK(retention_hold_reviewed=1),
  legal_or_accounting_hold INTEGER NOT NULL CHECK(legal_or_accounting_hold=0),
  admin_member_id TEXT NOT NULL CHECK(admin_member_id LIKE 'MEMBER-FICTIONAL-%'),
  approved INTEGER NOT NULL CHECK(approved=1)
);
-- Cases are immutable once stored as "approved"; no client-controlled self-
-- approval is allowed in the eventual server. This is a fabricated data model.
CREATE TRIGGER phase28_case_update_block
BEFORE UPDATE ON phase28_synthetic_exception_cases
BEGIN SELECT RAISE(ABORT,'PRIVACY_CASE_IMMUTABLE'); END;
CREATE TRIGGER phase28_case_delete_block
BEFORE DELETE ON phase28_synthetic_exception_cases
BEGIN SELECT RAISE(ABORT,'PRIVACY_CASE_IMMUTABLE'); END;
CREATE TRIGGER phase28_case_duplicate_block
BEFORE INSERT ON phase28_synthetic_exception_cases
WHEN EXISTS(SELECT 1 FROM phase28_synthetic_exception_cases
            WHERE case_id=NEW.case_id)
BEGIN SELECT RAISE(ABORT,'PRIVACY_CASE_DUPLICATE'); END;

-- Explicit row IDs must be independently matched to a verified person.
-- Email alone is NEVER used for selecting targets.
CREATE TABLE phase28_synthetic_case_targets (
  case_id TEXT NOT NULL REFERENCES phase28_synthetic_exception_cases(case_id),
  snapshot_id TEXT NOT NULL,
  source_row_number INTEGER NOT NULL,
  PRIMARY KEY(case_id,snapshot_id,source_row_number),
  FOREIGN KEY(snapshot_id,source_row_number) REFERENCES
    phase28_synthetic_source_index(snapshot_id,source_row_number)
);
CREATE TRIGGER phase28_target_update_block
BEFORE UPDATE ON phase28_synthetic_case_targets
BEGIN SELECT RAISE(ABORT,'PRIVACY_TARGET_IMMUTABLE'); END;
CREATE TRIGGER phase28_target_delete_block
BEFORE DELETE ON phase28_synthetic_case_targets
BEGIN SELECT RAISE(ABORT,'PRIVACY_TARGET_IMMUTABLE'); END;

-- Sanitized metadata audit must be successfully inserted in same transaction
-- BEFORE any exceptional payload write. Never store name/email/memo/LINE ID.
CREATE TABLE phase28_synthetic_exception_audit (
  event_id TEXT PRIMARY KEY NOT NULL CHECK(event_id LIKE 'AUDIT-SYNTHETIC-%'),
  case_id TEXT NOT NULL UNIQUE
    REFERENCES phase28_synthetic_exception_cases(case_id),
  event_kind TEXT NOT NULL CHECK(event_kind='history.exception.authorized'),
  admin_member_id TEXT NOT NULL CHECK(admin_member_id LIKE 'MEMBER-FICTIONAL-%'),
  authorized_at_utc TEXT NOT NULL
);
CREATE TRIGGER phase28_audit_update_block
BEFORE UPDATE ON phase28_synthetic_exception_audit
BEGIN SELECT RAISE(ABORT,'PRIVACY_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER phase28_audit_delete_block
BEFORE DELETE ON phase28_synthetic_exception_audit
BEGIN SELECT RAISE(ABORT,'PRIVACY_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER phase28_audit_duplicate_block
BEFORE INSERT ON phase28_synthetic_exception_audit
WHEN EXISTS(
  SELECT 1 FROM phase28_synthetic_exception_audit
  WHERE event_id=NEW.event_id OR case_id=NEW.case_id
) BEGIN SELECT RAISE(ABORT,'PRIVACY_AUDIT_DUPLICATE'); END;

CREATE TABLE phase28_synthetic_private_vault (
  snapshot_id TEXT NOT NULL,
  source_row_number INTEGER NOT NULL,
  -- Original, masked, or physically absent. No raw PII in source_index/audit.
  displayed_cells_json TEXT,
  privacy_state TEXT NOT NULL DEFAULT 'original'
    CHECK(privacy_state IN ('original','masked','erased')),
  last_case_id TEXT,
  version INTEGER NOT NULL DEFAULT 0 CHECK(version >= 0),
  PRIMARY KEY(snapshot_id,source_row_number),
  FOREIGN KEY(snapshot_id,source_row_number) REFERENCES
    phase28_synthetic_source_index(snapshot_id,source_row_number),
  CHECK (
    (privacy_state='erased' AND displayed_cells_json IS NULL) OR
    (privacy_state IN ('original','masked') AND
     displayed_cells_json IS NOT NULL AND
     json_valid(displayed_cells_json)=1 AND
     json_type(displayed_cells_json)='array' AND
     json_array_length(displayed_cells_json)=7)
  )
);

CREATE TRIGGER phase28_vault_insert_original_only
BEFORE INSERT ON phase28_synthetic_private_vault
WHEN NEW.privacy_state!='original' OR NEW.last_case_id IS NOT NULL
     OR NEW.version!=0 OR NEW.displayed_cells_json IS NULL
BEGIN SELECT RAISE(ABORT,'INITIAL_VAULT_MUST_BE_ORIGINAL'); END;

CREATE TRIGGER phase28_vault_duplicate_block
BEFORE INSERT ON phase28_synthetic_private_vault
WHEN EXISTS (
  SELECT 1 FROM phase28_synthetic_private_vault
  WHERE snapshot_id=NEW.snapshot_id AND source_row_number=NEW.source_row_number
) BEGIN SELECT RAISE(ABORT,'PRIVACY_VAULT_DUPLICATE'); END;

CREATE TRIGGER phase28_vault_delete_block
BEFORE DELETE ON phase28_synthetic_private_vault
BEGIN SELECT RAISE(ABORT,'DELETE_SOURCE_INDEX_FORBIDDEN'); END;

CREATE TRIGGER phase28_vault_exception_guard
BEFORE UPDATE ON phase28_synthetic_private_vault
WHEN
  OLD.privacy_state='erased'
  OR OLD.privacy_state=NEW.privacy_state
  OR NEW.privacy_state NOT IN ('masked','erased')
  OR NEW.version != OLD.version + 1
  OR NEW.snapshot_id != OLD.snapshot_id
  OR NEW.source_row_number != OLD.source_row_number
  OR NEW.last_case_id IS NULL
  OR NOT EXISTS (
    SELECT 1 FROM phase28_synthetic_exception_cases AS c
    JOIN phase28_synthetic_case_targets AS t ON t.case_id=c.case_id
    JOIN phase28_synthetic_exception_audit AS a ON a.case_id=c.case_id
    WHERE c.case_id=NEW.last_case_id AND c.approved=1
      AND c.action=CASE WHEN NEW.privacy_state='masked' THEN 'mask'
                        WHEN NEW.privacy_state='erased' THEN 'erase'
                        ELSE 'never' END
      AND t.snapshot_id=NEW.snapshot_id AND t.source_row_number=NEW.source_row_number
      AND a.admin_member_id=c.admin_member_id
  )
  OR (NEW.privacy_state='erased' AND NEW.displayed_cells_json IS NOT NULL)
  OR (
    NEW.privacy_state='masked' AND (
      OLD.privacy_state!='original'
      OR json(NEW.displayed_cells_json)!=json(json_array(
        NULL,NULL,json_extract(OLD.displayed_cells_json,'$[2]'),
        NULL,json_extract(OLD.displayed_cells_json,'$[4]'),
        json_extract(OLD.displayed_cells_json,'$[5]'),NULL))
    )
  )
BEGIN SELECT RAISE(ABORT,'EXCEPTION_NOT_AUTHORIZED_OR_INVALID_TRANSITION'); END;

-- Only data the approved administrator should see, subject to a FUTURE
-- separately authorized server implementation. This view itself grants no auth.
CREATE VIEW phase28_synthetic_history_private_preview AS
SELECT i.snapshot_id,i.source_row_number,v.privacy_state,
       v.displayed_cells_json
FROM phase28_synthetic_source_index i
JOIN phase28_synthetic_private_vault v
 ON v.snapshot_id=i.snapshot_id AND v.source_row_number=i.source_row_number;
