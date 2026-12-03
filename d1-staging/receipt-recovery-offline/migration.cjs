'use strict';
// Offline only. Exact existing trigger definitions, not a remote migration.
// SQL is structural defense. The trusted server must verify HMAC first.
const {receiptSchemaState}=require('../../scripts/receipt-management-deployment.cjs');
const j=(a,k)=>"json_extract("+a+".result_json,'$."+k+"')";
const hex=x=>"length("+x+")=64 AND "+x+" NOT GLOB '*[^a-f0-9]*'";
const attach="a.operation='receipt.attach'";
const match="a.operation_id="+j('c','terminalId')+" AND a.target_id=c.target_id AND a.actor_member_id=c.actor_member_id AND "+j('a','claimId')+"=c.operation_id AND "+j('a','requestHash')+"="+j('c','requestHash');
const abort=["a.operation='receipt.abort'",j('c','protocol')+"=2",j('a','protocol')+"=2",j('a','status')+"='not_saved'","length("+j('c','marker')+")=68","substr("+j('c','marker')+",1,4)='RV2-'",hex("substr("+j('c','marker')+",5)"),j('c','terminalId')+"='RA-'||substr("+j('c','marker')+",5)",j('a','marker')+"="+j('c','marker'),j('a','version')+"="+j('c','version'),"json_type(c.result_json,'$.version')='integer'",j('a','oldFileId')+"="+j('c','oldFileId'),"json_type(c.result_json,'$.oldFileId')='text'",j('a','reason')+" IN ('RECEIPT_SHARING','RECEIPT_TARGET','RECEIPT_PERMISSION','RECEIPT_CHECK')",hex(j('a','proofMac')),hex(j('a','resultHash')),"a.timestamp_raw>=c.timestamp_raw"].join(' AND ');
const terminal="("+attach+" OR ("+abort+"))";
const pendingFree="NOT EXISTS(SELECT 1 FROM operation_audit c WHERE c.operation='receipt.claim' AND c.target_id=? AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE "+match+" AND "+terminal+"))";
function plan(actual){
 if(!receiptSchemaState(actual).installed)throw Error('RECEIPT_RECOVERY_SCHEMA_NOT_READY');
 const names=['tr_native_receipt_pending_update','tr_native_receipt_pending_delete'];
 const replace=actual.filter(t=>names.includes(t.name)).map(t=>{if(t.sql.split(attach).length!==2)throw Error('RECEIPT_RECOVERY_SCHEMA_MISMATCH');return {name:t.name,sql:t.sql.replace(attach,terminal)};});
 if(replace.length!==2)throw Error('RECEIPT_RECOVERY_SCHEMA_MISMATCH');
 const guard="CREATE TRIGGER tr_native_receipt_abort_insert BEFORE INSERT ON operation_audit WHEN NEW.operation='receipt.abort' BEGIN SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM operation_audit c JOIN ledger_rows l ON l.row_id=c.target_id WHERE c.operation='receipt.claim' AND l.kind IN ('practice','reimbursement') AND l.status='open' AND l.version="+j('c','version')+" AND l.receipt_file_id="+j('c','oldFileId')+" AND "+(match+" AND "+abort).replace(/\ba\./g,'NEW.')+") THEN RAISE(ABORT,'RECEIPT_ABORT_MISMATCH') END; END";
 const add=[guard,"CREATE TRIGGER tr_native_receipt_abort_update BEFORE UPDATE ON operation_audit WHEN OLD.operation='receipt.abort' OR NEW.operation='receipt.abort' BEGIN SELECT RAISE(ABORT,'RECEIPT_ABORT_IMMUTABLE'); END","CREATE TRIGGER tr_native_receipt_abort_delete BEFORE DELETE ON operation_audit WHEN OLD.operation='receipt.abort' BEGIN SELECT RAISE(ABORT,'RECEIPT_ABORT_IMMUTABLE'); END"];
 return names.map(n=>'DROP TRIGGER '+n).concat(replace.map(t=>t.sql),add);
}
module.exports={plan,pendingFree};
