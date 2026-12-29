/** Edit practices with publication, finance and original start-time fences.
 * The same D1 transaction fences the session (BFF), current administrator,
 * setup, expected version, related data and uniqueness before any mutation.
 */
import {ScheduleWriteError,appNativeNormalizeSchedule,appNativeHashRequest,
 appNativeCurrentAdmin,appNativeNowJst,appNativeLookupOperation} from './schedule-add.mjs';
import {ledgerReadFence,ledgerMetadataPlan} from './ledger-integrity.mjs';
const deny=(code,detail)=>{throw new ScheduleWriteError(code,detail);};
const validVersion=v=>Number.isSafeInteger(v)&&v>=1&&v<Number.MAX_SAFE_INTEGER;
const validId=x=>typeof x==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(x);
const validOp=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const refs=['attendances','payments','ledger_rows','match_sessions','match_revision_chunks',
 'match_operation_audit','guest_links','cash_audits','practice_delete_archive_chunks',
 'participant_action_archive','match_delete_archive_chunks','visitor_requests','visitor_decision_archive'];
const guard=`EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=? AND p.version=?
 AND p.enabled=0 AND p.confirm_operation_id IS NULL AND p.practice_date>=?
 AND NOT EXISTS(SELECT 1 FROM practices other WHERE other.practice_date=? AND other.practice_id<>p.practice_id)
 AND NOT EXISTS(SELECT 1 FROM ledger_rows l WHERE l.row_id='P-'||p.practice_id)
 ${refs.map(t=>'AND NOT EXISTS(SELECT 1 FROM '+t+' WHERE practice_id=p.practice_id)').join('\n')}
 AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1)
 AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2))`;
// SELECT p.* lets a real pre-parking table retain its existing edit path.
const draftSnapshot='SELECT p.* FROM practices p WHERE p.practice_id=? AND '+guard;
const draftGuard=withParking=>guard.replace('AND p.enabled=0','AND p.practice_date IS ? AND p.place IS ? AND p.start_time IS ? AND p.end_time IS ? AND p.hours IS ? AND p.remark IS ? '+
 (withParking?'AND p.parking_enabled IS ? ':'')+'AND p.enabled=0');
const update="UPDATE practices SET practice_date=?,place=?,start_time=?,end_time=?,hours=?,remark=?,version=version+1 WHERE practice_id=? AND version=? AND enabled=0";
const audit="INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'schedule.edit',?,?,?,?)";
const publishedSnapshot='SELECT * FROM practices WHERE practice_id=? AND version=? AND enabled=1';
const publishedGuard=`EXISTS(SELECT 1 FROM practices p JOIN ledger_rows l
 ON l.row_id='P-'||p.practice_id AND l.practice_id=p.practice_id AND l.kind='practice'
 AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id
 WHERE p.practice_id=? AND p.version=? AND p.enabled=1 AND p.confirm_operation_id=?
 AND p.practice_date=? AND (p.practice_date>? OR (p.practice_date=? AND p.start_time>?))
 AND l.label=p.place AND (p.place=? OR l.status='open')
 AND (p.hours=? OR (l.status='open' AND NOT EXISTS(
 SELECT 1 FROM payments a WHERE a.practice_id=p.practice_id AND a.completed=1)
 AND NOT EXISTS(SELECT 1 FROM cash_audits a WHERE a.practice_id=p.practice_id)))
 AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1)
 AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2))`;
const editPublished=update.replace('enabled=0','enabled=1');
const parkingColumns='version=version+1,parking_revision=parking_revision+CASE WHEN parking_enabled<>? THEN 1 ELSE 0 END,parking_open=CASE WHEN ?=0 THEN 0 WHEN parking_enabled=0 THEN 1 ELSE parking_open END,parking_confirmed=CASE WHEN parking_enabled<>? THEN 0 ELSE parking_confirmed END,parking_enabled=?';
function scheduleUpdate(db,sql,n,expectedVersion){
 const parking=n.parkingEnabled;
 return db.prepare(parking===undefined?sql:sql.replace('version=version+1',parkingColumns))
  .bind(n.date,n.place,n.startTime,n.endTime,n.hours,n.remark,...(parking===undefined?[]:[+parking,+parking,+parking,+parking]),n.practiceId,expectedVersion);
}
const checked=(db,condition)=>db.prepare("SELECT CASE WHEN "+condition+" THEN 1 ELSE json_extract('EDIT_GUARD_FAILED','$.ok') END AS eligible");
// Same bound as the draft.v1 verifier; legacy operation limits are unchanged.
const draftReceiptLimit=4608;
const witnessAttrs=x=>[x.date,x.place,x.startTime,x.endTime,x.hours,x.remark,x.parkingEnabled];
function scheduleEvidence(snapshot,n){
 if(![0,1].includes(snapshot.parking_enabled))deny('unavailable');
 const before={date:snapshot.practice_date,place:snapshot.place,startTime:snapshot.start_time,
  endTime:snapshot.end_time,hours:snapshot.hours,remark:snapshot.remark,parkingEnabled:snapshot.parking_enabled===1};
 const after={date:n.date,place:n.place,startTime:n.startTime,endTime:n.endTime,
  hours:n.hours,remark:n.remark,parkingEnabled:n.parkingEnabled??before.parkingEnabled};
 return {before,after};
}
function minuteJst(now){
 return new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tokyo',hourCycle:'h23',hour:'2-digit',minute:'2-digit'}).format(now);
}
async function confirmedEdit(db,n,expectedVersion,today,now,memberId,sub,key,hash,snapshot){
 const confirmedOperationId=snapshot.confirm_operation_id;
 const clock=minuteJst(now);
 if(!validOp(confirmedOperationId)||n.date!==snapshot.practice_date)deny('conflict','SCHEDULE_EDIT_DATE_FIXED');
 if(n.date<today||n.date===today&&(snapshot.start_time<=clock||n.startTime<=clock))
  deny('conflict','SCHEDULE_EDIT_ALREADY_STARTED');
 const {before,after}=scheduleEvidence(snapshot,n);
 const witnessHash=await appNativeHashRequest(key,['schedule.edit.confirmed.v1',sub,n.practiceId,
  expectedVersion,confirmedOperationId,...witnessAttrs(before),...witnessAttrs(after)]);
 const args=[n.practiceId,expectedVersion,confirmedOperationId,n.date,today,today,clock,n.place,n.hours,memberId,sub];
 let eligible;
 try{eligible=await db.prepare('SELECT CASE WHEN '+publishedGuard+' THEN 1 ELSE 0 END AS eligible').bind(...args).first();}catch{deny('unavailable');}
 if(eligible?.eligible!==1)deny('conflict','SCHEDULE_EDIT_ACCOUNTING_OR_VERSION');
 const response={practiceId:n.practiceId,action:'edit',version:expectedVersion+1};
 const ledgerProof=n.place!==before.place?await ledgerMetadataPlan(db,'P-'+n.practiceId,{label:n.place}):{before:await ledgerReadFence(db),after:[]};
 const statements=[checked(db,publishedGuard).bind(...args),scheduleUpdate(db,editPublished,n,expectedVersion),checked(db,'changes()=1')];
 if(n.place!==before.place){
  statements.push(db.prepare("UPDATE ledger_rows SET label=?,version=version+1 WHERE row_id='P-'||? AND practice_id=? AND publish_operation_id=? AND status='open' AND label=?")
   .bind(n.place,n.practiceId,n.practiceId,confirmedOperationId,before.place),checked(db,'changes()=1'));
 }
 statements.push(db.prepare(audit).bind(n.operationId,memberId,now.toISOString(),n.practiceId,
  JSON.stringify({requestHash:hash,expectedVersion,response,editWitness:{confirmedOperationId,before,after,hash:witnessHash}})),checked(db,'changes()=1'));
 let results;
 try{const all=await db.batch([...ledgerProof.before,...statements,...ledgerProof.after]);if(!Array.isArray(all)||all.length!==ledgerProof.before.length+statements.length+ledgerProof.after.length||all.some(r=>r?.success!==true))deny('result_unknown');results=all.slice(ledgerProof.before.length,ledgerProof.before.length+statements.length);}catch{deny('result_unknown');}
 if(!Array.isArray(results)||results.length!==statements.length||results.some((r,i)=>!r?.success||
    (i%2===0&&i<results.length-2&&r.results?.[0]?.eligible!==1))||
    results.at(-1)?.results?.[0]?.eligible!==1)deny('result_unknown');
 return {ok:true,data:response};
}
function parse(a,memberId,b){
 if(!a||a.operation!=='schedule.edit'||a.actor_member_id!==memberId||a.target_id!==b.practiceId)return null;
 try{
  const v=JSON.parse(a.result_json),res=v.response;
  if(!/^[a-f0-9]{64}$/.test(v.requestHash)||v.expectedVersion!==b.expectedVersion||
   res?.practiceId!==b.practiceId||res.action!=='edit'||res.version!==b.expectedVersion+1)return null;
  return v;
 }catch{return null;}
}
export async function editAppNativeSchedule({db,verifiedLineSubject,body,auditHmacKey,now=new Date()}={}){
 if(!body||typeof body!=='object'||Array.isArray(body)||!validVersion(body.expectedVersion))deny('invalid_input');
 const {expectedVersion,...fields}=body,today=appNativeNowJst(now);
 const n=appNativeNormalizeSchedule(fields,today),memberId=await appNativeCurrentAdmin(db,verifiedLineSubject);
 const hash=await appNativeHashRequest(auditHmacKey,['schedule.edit',verifiedLineSubject,n.practiceId,expectedVersion,n.date,n.place,n.startTime,n.endTime,n.hours,n.remark,...(n.parkingEnabled===undefined?[]:[{parkingEnabled:n.parkingEnabled}])]);
 const previous=await appNativeLookupOperation(db,n.operationId);
 if(previous){
  const prior=parse(previous,memberId,{...n,expectedVersion});
  if(!prior||prior.requestHash!==hash)deny('conflict','OPERATION_MISMATCH');
  return {ok:true,data:prior.response,replayed:true};
 }
 let snapshot;
 try{snapshot=await db.prepare(publishedSnapshot).bind(n.practiceId,expectedVersion).first();}catch{deny('unavailable');}
 if(snapshot)return confirmedEdit(db,n,expectedVersion,today,now,memberId,verifiedLineSubject,auditHmacKey,hash,snapshot);
 const params=[n.practiceId,expectedVersion,today,n.date,memberId,verifiedLineSubject];
 let draft;
 try{draft=await db.prepare(draftSnapshot).bind(n.practiceId,...params).first();}catch{deny('unavailable');}
 if(!draft)deny('conflict','SCHEDULE_EDIT_CONDITIONS');
 // An old schema has no parking column at all; a present but invalid value must not fall back.
 const withParking=Object.hasOwn(draft,'parking_enabled');
 if(!withParking&&n.parkingEnabled!==undefined)deny('unavailable');
 const {before,after}=scheduleEvidence(withParking?draft:{...draft,parking_enabled:0},n);
 const witnessHash=await appNativeHashRequest(auditHmacKey,['schedule.edit.draft.v1',verifiedLineSubject,
  n.practiceId,n.operationId,expectedVersion,...witnessAttrs(before),...witnessAttrs(after)]);
 const [practiceId,version,...existingGuards]=params;
 const exactDraftParams=[practiceId,version,...witnessAttrs(before).slice(0,-1),...(withParking?[+before.parkingEnabled]:[]),...existingGuards];
 const response={practiceId:n.practiceId,action:'edit',version:expectedVersion+1};
 const receipt=JSON.stringify({requestHash:hash,expectedVersion,response,
  editWitness:{kind:'draft.v1',before,after,hash:witnessHash}});
 if(receipt.length>draftReceiptLimit)deny('unavailable');
 const statements=[checked(db,draftGuard(withParking)).bind(...exactDraftParams),
  scheduleUpdate(db,update,n,expectedVersion),checked(db,'changes()=1'),
  db.prepare(audit).bind(n.operationId,memberId,now.toISOString(),n.practiceId,receipt),checked(db,'changes()=1')];
 let results;
 try{results=await db.batch(statements);}catch{deny('result_unknown');}
 if(!Array.isArray(results)||results.length!==statements.length||results.some((r,i)=>r?.success!==true||
   (i%2===0&&r.results?.[0]?.eligible!==1)))deny('result_unknown');
 return {ok:true,data:response};
}
export async function lookupAppNativeScheduleEdit({db,verifiedLineSubject,body}={}){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==3||
    !validId(body.practiceId)||!validOp(body.operationId)||!validVersion(body.expectedVersion))deny('invalid_input');
 const memberId=await appNativeCurrentAdmin(db,verifiedLineSubject);
 const prior=parse(await appNativeLookupOperation(db,body.operationId),memberId,body);
 return {ok:true,data:prior?{status:'committed',result:prior.response}:{status:'unknown'}};
}
