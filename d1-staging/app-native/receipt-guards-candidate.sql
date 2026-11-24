-- Additive candidate only. Apply solely to independently approved new D1.
-- Immutable external-operation evidence. Pending claims protect all row
-- mutations, including downstream balance recalculation and physical deletes.
CREATE TRIGGER tr_native_receipt_audit_update BEFORE UPDATE ON operation_audit
WHEN OLD.operation IN ('receipt.claim','receipt.attach')
BEGIN SELECT RAISE(ABORT,'RECEIPT_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_native_receipt_audit_delete BEFORE DELETE ON operation_audit
WHEN OLD.operation IN ('receipt.claim','receipt.attach')
BEGIN SELECT RAISE(ABORT,'RECEIPT_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_native_receipt_pending_update BEFORE UPDATE ON ledger_rows
WHEN EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='receipt.claim' AND c.target_id=OLD.row_id AND NOT EXISTS(
 SELECT 1 FROM operation_audit a WHERE a.operation_id=json_extract(c.result_json,'$.terminalId') AND a.operation='receipt.attach' AND a.target_id=c.target_id AND a.actor_member_id=c.actor_member_id AND json_extract(a.result_json,'$.claimId')=c.operation_id AND json_extract(a.result_json,'$.requestHash')=json_extract(c.result_json,'$.requestHash')
))
BEGIN SELECT RAISE(ABORT,'RECEIPT_PENDING'); END;
CREATE TRIGGER tr_native_receipt_pending_delete BEFORE DELETE ON ledger_rows
WHEN EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='receipt.claim' AND c.target_id=OLD.row_id AND NOT EXISTS(
 SELECT 1 FROM operation_audit a WHERE a.operation_id=json_extract(c.result_json,'$.terminalId') AND a.operation='receipt.attach' AND a.target_id=c.target_id AND a.actor_member_id=c.actor_member_id AND json_extract(a.result_json,'$.claimId')=c.operation_id AND json_extract(a.result_json,'$.requestHash')=json_extract(c.result_json,'$.requestHash')
))
BEGIN SELECT RAISE(ABORT,'RECEIPT_PENDING'); END;
-- Receipt-bearing reimbursement deletions keep the complete immutable preimage and manifest.
CREATE TRIGGER tr_native_receipt_ledger_delete_update BEFORE UPDATE ON operation_audit
WHEN OLD.operation='ledger.change' AND json_extract(OLD.result_json,'$.response.action')='delete' AND COALESCE(json_extract(OLD.result_json,'$.before.receipt_file_id'),'')<>''
BEGIN SELECT RAISE(ABORT,'RECEIPT_ARCHIVE_IMMUTABLE'); END;
CREATE TRIGGER tr_native_receipt_ledger_delete_delete BEFORE DELETE ON operation_audit
WHEN OLD.operation='ledger.change' AND json_extract(OLD.result_json,'$.response.action')='delete' AND COALESCE(json_extract(OLD.result_json,'$.before.receipt_file_id'),'')<>''
BEGIN SELECT RAISE(ABORT,'RECEIPT_ARCHIVE_IMMUTABLE'); END;
