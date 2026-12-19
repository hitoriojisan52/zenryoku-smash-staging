/** Edit an unpublished practice; no ledger, archive or other business writes.
 * The same D1 transaction fences the session (BFF), current administrator,
 * setup, expected version, related data and uniqueness before any mutation.
 */
import {ScheduleWriteError,appNativeNormalizeSchedule,appNativeHashRequest,
 appNativeCurrentAdmin,appNativeNowJst,appNativeLookupOperation} from './schedule-add.mjs';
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
const readGuard='SELECT CASE WHEN '+guard+' THEN 1 ELSE 0 END AS eligible';
const writeGuard="SELECT CASE WHEN "+guard+" THEN 1 ELSE json_extract('EDIT_GUARD_FAILED','$.ok') END AS eligible";
const update="UPDATE practices SET practice_date=?,place=?,start_time=?,end_time=?,hours=?,remark=?,version=version+1 WHERE practice_id=? AND version=? AND enabled=0";
const audit="INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,'schedule.edit',?,?,?,?)";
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
 const params=[n.practiceId,expectedVersion,today,n.date,memberId,verifiedLineSubject];
 let eligible;
 try{eligible=await db.prepare(readGuard).bind(...params).first();}catch{deny('unavailable');}
 if(eligible?.eligible!==1)deny('conflict','SCHEDULE_EDIT_CONDITIONS');
 const response={practiceId:n.practiceId,action:'edit',version:expectedVersion+1};
 let results;
 try{
  results=await db.batch([
   db.prepare(writeGuard).bind(...params),
   db.prepare(n.parkingEnabled===undefined?update:update.replace('version=version+1','version=version+1,parking_revision=parking_revision+CASE WHEN parking_enabled<>? THEN 1 ELSE 0 END,parking_open=CASE WHEN ?=0 THEN 0 WHEN parking_enabled=0 THEN 1 ELSE parking_open END,parking_confirmed=CASE WHEN parking_enabled<>? THEN 0 ELSE parking_confirmed END,parking_enabled=?')).bind(n.date,n.place,n.startTime,n.endTime,n.hours,n.remark,...(n.parkingEnabled===undefined?[]:[+n.parkingEnabled,+n.parkingEnabled,+n.parkingEnabled,+n.parkingEnabled]),n.practiceId,expectedVersion),
   db.prepare(audit).bind(n.operationId,memberId,now.toISOString(),n.practiceId,JSON.stringify({requestHash:hash,expectedVersion,response}))
  ]);
 }catch{deny('result_unknown');}
 if(!Array.isArray(results)||results.length!==3||results[0]?.success!==true||
    results[0]?.results?.[0]?.eligible!==1||results.slice(1).some(x=>!x?.success||x.meta?.changes!==1))deny('result_unknown');
 return {ok:true,data:response};
}
export async function lookupAppNativeScheduleEdit({db,verifiedLineSubject,body}={}){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==3||
    !validId(body.practiceId)||!validOp(body.operationId)||!validVersion(body.expectedVersion))deny('invalid_input');
 const memberId=await appNativeCurrentAdmin(db,verifiedLineSubject);
 const prior=parse(await appNativeLookupOperation(db,body.operationId),memberId,body);
 return {ok:true,data:prior?{status:'committed',result:prior.response}:{status:'unknown'}};
}
