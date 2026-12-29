/** Non-public app-native D1 schedule confirm, protected by an atomic batch.
 * Requires separate approved fresh-start D1 with the confirm guard SQL.
 * A zero-yen practice ledger row leaves previous balances unchanged only if
 * the entire existing ledger chain is already correct. Never auto-retry writes.
 */
import {ScheduleWriteError,appNativeHashRequest as hmac,
 appNativeCurrentAdmin as requireAdmin,appNativeNowJst as todayJst,
 appNativeLookupOperation as lookupAudit} from './schedule-add.mjs';
import {archivedScheduleConfirmWitness} from './schedule-delete.mjs';
import {ledgerEpoch,epochFence,beginLedgerMutation,certifyLedger,ledgerGuard} from './ledger-integrity.mjs';
const deny=(code,detail)=>{throw new ScheduleWriteError(code,detail);};
const validId=v=>typeof v==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(v);
const validOp=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(v);
function parseBody(b){
 if(!b||typeof b!=='object'||Array.isArray(b)||
    Object.keys(b).length!==3||
    !Object.hasOwn(b,'practiceId')||!Object.hasOwn(b,'operationId')||
    !Object.hasOwn(b,'expectedVersion')||
    !validId(b.practiceId)||!validOp(b.operationId)||
    !Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<1)
    deny('invalid_input');
 return b;
}
export const CONFIRM_LEDGER_SQL=`
WITH ledger_scan AS MATERIALIZED(
 SELECT kind,ledger_date,balance_yen,
 SUM(CASE kind WHEN 'opening' THEN balance_yen ELSE income_yen-expense_yen END)
 OVER(ORDER BY ledger_date,
 CASE kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1
 WHEN 'reimbursement' THEN 2 WHEN 'other' THEN 3 ELSE 5 END,
 row_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS calculated
 FROM ledger_rows
)
INSERT INTO ledger_rows(
 row_id,ledger_date,label,income_yen,expense_yen,balance_yen,kind,
 practice_id,status,version,created_by_member_id,publish_operation_id)
SELECT 'P-'||p.practice_id,p.practice_date,p.place,0,0,
 (SELECT l.balance_yen FROM ledger_rows l WHERE l.ledger_date<p.practice_date
 OR (l.ledger_date=p.practice_date AND l.kind='opening')
 ORDER BY l.ledger_date DESC,
 CASE l.kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1
 WHEN 'reimbursement' THEN 2 WHEN 'other' THEN 3 ELSE 5 END DESC,l.row_id DESC LIMIT 1),
 'practice',p.practice_id,'open',1,?,?
FROM practices p
JOIN members m ON m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1
JOIN app_setup_state s ON s.singleton_key='app' AND s.state='ready' AND s.generation>=2
WHERE p.practice_id=? AND p.enabled=0 AND p.version=?
AND p.confirm_operation_id IS NULL AND p.practice_date>=?
AND (SELECT COUNT(*) FROM ledger_rows WHERE kind='opening')=1
AND EXISTS(SELECT 1 FROM ledger_rows WHERE kind='opening' AND ledger_date<=p.practice_date)
AND NOT EXISTS(SELECT 1 FROM ledger_rows WHERE kind<>'opening' AND ledger_date<
 (SELECT ledger_date FROM ledger_rows WHERE kind='opening'))
AND (SELECT COUNT(*) FROM ledger_rows)<5000
AND NOT EXISTS(SELECT 1 FROM ledger_scan WHERE
 typeof(balance_yen)<>'integer' OR balance_yen<-9007199254740991 OR
 balance_yen>9007199254740991 OR typeof(calculated)<>'integer' OR
 calculated<-9007199254740991 OR calculated>9007199254740991 OR
 (kind<>'opening' AND balance_yen<>calculated))
AND NOT EXISTS(SELECT 1 FROM ledger_rows
 WHERE kind<>'opening' AND status='confirmed' AND ledger_date>p.practice_date)
AND NOT EXISTS(SELECT 1 FROM ledger_rows
 WHERE row_id='P-'||p.practice_id OR practice_id=p.practice_id)
AND NOT EXISTS(SELECT 1 FROM ledger_rows
 WHERE kind='practice' AND ledger_date=p.practice_date)`;
// The certified path preserves every publication guard except the full
// ledger scan/count, which is replaced by the verified transactional epoch.
export function certifiedPublicationSql(sql){
 const start=sql.indexOf('INSERT INTO ledger_rows'),from=sql.indexOf('AND (SELECT COUNT(*) FROM ledger_rows)<5000'),to=sql.indexOf("AND NOT EXISTS(SELECT 1 FROM ledger_rows\n WHERE kind<>'opening' AND status='confirmed' AND ledger_date>p.practice_date)");
 if(start<0||from<start||to<from)throw Error('LEDGER_PUBLICATION_CONTRACT');
 return sql.slice(start,from)+sql.slice(to);
}
export function publicationPostFence(db,id,opId,actor){
 return ledgerGuard(db,"EXISTS(SELECT 1 FROM ledger_rows l JOIN practices p ON p.practice_id=l.practice_id WHERE l.row_id='P-'||? AND l.practice_id=? AND p.enabled=1 AND p.confirm_operation_id=? AND l.publish_operation_id=? AND l.ledger_date=p.practice_date AND l.kind='practice' AND l.status='open' AND l.created_by_member_id IS ? AND l.version=1 AND l.income_yen=0 AND l.expense_yen=0 AND l.adjustment_yen=0 AND l.receipt_file_id='' AND l.label=p.place AND l.confirmed_by='' AND l.item='' AND l.payee='' AND l.balance_yen=(SELECT prior.balance_yen FROM ledger_rows prior WHERE prior.ledger_date<l.ledger_date OR (prior.ledger_date=l.ledger_date AND prior.kind='opening') ORDER BY prior.ledger_date DESC,CASE prior.kind WHEN 'opening' THEN 0 WHEN 'practice' THEN 1 WHEN 'reimbursement' THEN 2 WHEN 'other' THEN 3 ELSE 5 END DESC,prior.row_id DESC LIMIT 1))",id,id,opId,opId,actor);
}
export const CONFIRM_PRACTICE_SQL=`
UPDATE practices SET enabled=1,version=version+1,confirm_operation_id=?
WHERE practice_id=? AND enabled=0 AND version=? AND confirm_operation_id IS NULL
AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=?
 AND active=1 AND is_admin=1)
AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app'
 AND state='ready' AND generation>=2)
AND EXISTS(SELECT 1 FROM ledger_rows WHERE row_id='P-'||practices.practice_id
 AND practice_id=practices.practice_id AND ledger_date=practices.practice_date
 AND kind='practice' AND status='open' AND publish_operation_id=?)`;
export const CONFIRM_AUDIT_SQL=
 "INSERT INTO operation_audit(operation_id,operation,actor_member_id,"+
 "timestamp_raw,target_id,result_json) VALUES(?,'schedule.confirm',?,?,?,?)";
const PRACTICE_SQL='SELECT practice_date,enabled,version FROM practices WHERE practice_id=?';
const WITNESS_SQL=`
SELECT p.practice_date,p.enabled,p.version,p.confirm_operation_id,
 l.publish_operation_id,l.ledger_date,l.kind,l.status,l.created_by_member_id
FROM practices p JOIN ledger_rows l ON l.row_id='P-'||p.practice_id
 AND l.practice_id=p.practice_id
WHERE p.practice_id=?`;
function receipt(a,actor,b){
 if(!a||a.operation!=='schedule.confirm'||a.actor_member_id!==actor||
    a.target_id!==b.practiceId)return null;
 let data;try{data=JSON.parse(a.result_json);}catch{return null;}
 if(!data||!/^[a-f0-9]{64}$/.test(data.requestHash||'')||
    data.expectedVersion!==b.expectedVersion||
    data.response?.practiceId!==b.practiceId||
    data.response?.action!=='confirm'||
    data.response?.version!==b.expectedVersion+1||
    data.response?.ledgerCreated!==true)return null;
 return data;
}
async function witness(db,a,actor,b){
 const v=receipt(a,actor,b);if(!v)return null;
 let p;try{p=await db.prepare(WITNESS_SQL).bind(b.practiceId).first();}
 catch{deny('unavailable');}
 if(!p){try{return await archivedScheduleConfirmWitness(db,b,actor)?v:null;}catch{return null;}}
 if(p.enabled!==1||p.version!==v.response.version||
 p.confirm_operation_id!==b.operationId||
 p.publish_operation_id!==b.operationId||
 p.practice_date!==p.ledger_date||p.kind!=='practice'||
 p.status!=='open'||p.created_by_member_id!==actor)return null;
 return v;
}
export async function confirmAppNativeSchedule({db,verifiedLineSubject,body,
 auditHmacKey,now=new Date()}={}){
 const b=parseBody(body),today=todayJst(now);
 const actor=await requireAdmin(db,verifiedLineSubject);
 const hash=await hmac(auditHmacKey,['schedule.confirm',
  verifiedLineSubject,b.practiceId,b.expectedVersion]);
 const existing=await lookupAudit(db,b.operationId);
 if(existing){
  const old=await witness(db,existing,actor,b);
  if(!old||old.requestHash!==hash)deny('conflict','OPERATION_MISMATCH');
  return {ok:true,data:old.response,replayed:true};
 }
 let p;try{p=await db.prepare(PRACTICE_SQL).bind(b.practiceId).first();}
 catch{deny('unavailable');}
 if(!p)deny('not_found');
 if(p.enabled!==0)deny('conflict','SCHEDULE_ALREADY_PUBLISHED');
 if(p.version!==b.expectedVersion)deny('conflict','VERSION_CHANGED');
 if(typeof p.practice_date!=='string'||p.practice_date<today)deny('invalid_input','SCHEDULE_DATE');
 if(typeof db.batch!=='function')deny('unavailable');
 const response={practiceId:b.practiceId,action:'confirm',
  version:b.expectedVersion+1,ledgerCreated:true};
 const record=JSON.stringify({requestHash:hash,
  expectedVersion:b.expectedVersion,response});
 const epoch=await ledgerEpoch(db),before=beginLedgerMutation(db,epoch),after=epoch===null?[]:[publicationPostFence(db,b.practiceId,b.operationId,actor),...certifyLedger(db,epoch,1)];
 let res;try{
  res=await db.batch([...before,
   db.prepare(epoch===null?CONFIRM_LEDGER_SQL:certifiedPublicationSql(CONFIRM_LEDGER_SQL)).bind(actor,b.operationId,actor,
    verifiedLineSubject,b.practiceId,b.expectedVersion,today),
   db.prepare(CONFIRM_PRACTICE_SQL).bind(b.operationId,b.practiceId,
    b.expectedVersion,actor,verifiedLineSubject,b.operationId),
   db.prepare(CONFIRM_AUDIT_SQL).bind(b.operationId,actor,now.toISOString(),b.practiceId,record),...after
  ]);
 }catch{deny('result_unknown');}
 if(!Array.isArray(res)||res.length!==before.length+3+after.length||
   res.some(x=>x?.success!==true)||res.slice(before.length,before.length+3).some(x=>x.meta?.changes!==1))
   deny('result_unknown');
 return {ok:true,data:response};
}
export async function lookupAppNativeScheduleConfirm({db,verifiedLineSubject,body}={}){
 const b=parseBody(body),actor=await requireAdmin(db,verifiedLineSubject);
 const v=await witness(db,await lookupAudit(db,b.operationId),actor,b);
 return {ok:true,data:v?{status:'committed',result:v.response}:{status:'unknown'}};
}
