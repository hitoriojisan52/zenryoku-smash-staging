-- Separate additive overlay. Install only after independent D1 approval.
-- Do not replace or weaken the original receipt or archive guards.
CREATE TRIGGER tr_native_receipt_trash_audit_update BEFORE UPDATE ON operation_audit
WHEN OLD.operation IN ('receipt.trash.claim','receipt.trash.done')
BEGIN SELECT RAISE(ABORT,'RECEIPT_TRASH_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_native_receipt_trash_audit_delete BEFORE DELETE ON operation_audit
WHEN OLD.operation IN ('receipt.trash.claim','receipt.trash.done')
BEGIN SELECT RAISE(ABORT,'RECEIPT_TRASH_AUDIT_IMMUTABLE'); END;
CREATE TRIGGER tr_native_receipt_trash_pending_delete BEFORE DELETE ON ledger_rows
WHEN EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='receipt.trash.claim' AND c.target_id=OLD.row_id AND NOT EXISTS(
 SELECT 1 FROM operation_audit a WHERE a.operation_id=json_extract(c.result_json,'$.terminalId') AND a.operation='receipt.trash.done' AND a.target_id=c.target_id AND json_extract(a.result_json,'$.claimId')=c.operation_id AND json_extract(a.result_json,'$.requestHash')=json_extract(c.result_json,'$.requestHash')
))
BEGIN SELECT RAISE(ABORT,'RECEIPT_TRASH_PENDING'); END;
CREATE TRIGGER tr_native_receipt_trash_pending_reference BEFORE UPDATE OF receipt_file_id ON ledger_rows
WHEN OLD.receipt_file_id<>NEW.receipt_file_id AND EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='receipt.trash.claim' AND c.target_id=OLD.row_id AND NOT EXISTS(
 SELECT 1 FROM operation_audit a WHERE a.operation_id=json_extract(c.result_json,'$.terminalId') AND a.operation='receipt.trash.done' AND a.target_id=c.target_id AND json_extract(a.result_json,'$.claimId')=c.operation_id AND json_extract(a.result_json,'$.requestHash')=json_extract(c.result_json,'$.requestHash')
))
BEGIN SELECT RAISE(ABORT,'RECEIPT_TRASH_PENDING'); END;
