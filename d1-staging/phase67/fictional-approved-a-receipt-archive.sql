-- Phase67 OFFLINE ONLY: approved A receipt references; NOT Cloudflare D1 migration.
-- Contains synthetic aliases (not real Drive identifiers, tokens or personal data).
CREATE TABLE p67_verified_receipt_custody (
  ledger_row_id TEXT NOT NULL,
  file_alias TEXT NOT NULL,
  file_sha256 TEXT NOT NULL CHECK(length(file_sha256)=64),
  parent_alias TEXT NOT NULL CHECK(parent_alias='FAKE-APPROVED-STAGING-PARENT'),
  acl_snapshot TEXT NOT NULL CHECK(acl_snapshot='EXISTING-LINK-READ-UNCHANGED'),
  evidence_state TEXT NOT NULL CHECK(evidence_state='server_checked'),
  attested_by TEXT NOT NULL,
  PRIMARY KEY(ledger_row_id,file_alias)
);
CREATE TRIGGER p67_no_custody_edit BEFORE UPDATE ON p67_verified_receipt_custody
BEGIN SELECT RAISE(ABORT,'p67_custody_immutable'); END;
CREATE TRIGGER p67_no_custody_delete BEFORE DELETE ON p67_verified_receipt_custody
BEGIN SELECT RAISE(ABORT,'p67_custody_immutable'); END;
CREATE TABLE p67_archived_receipt_reference (
  operation_id TEXT NOT NULL REFERENCES p65_schedule_archive(operation_id),
  ledger_row_id TEXT NOT NULL,
  file_alias TEXT NOT NULL,
  file_sha256 TEXT NOT NULL CHECK(length(file_sha256)=64),
  PRIMARY KEY(operation_id,ledger_row_id,file_alias)
);
CREATE TRIGGER p67_no_manifest_edit BEFORE UPDATE ON p67_archived_receipt_reference
BEGIN SELECT RAISE(ABORT,'p67_manifest_immutable'); END;
CREATE TRIGGER p67_no_manifest_delete BEFORE DELETE ON p67_archived_receipt_reference
BEGIN SELECT RAISE(ABORT,'p67_manifest_immutable'); END;
