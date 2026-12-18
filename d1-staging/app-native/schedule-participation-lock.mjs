/** Admin-only schedule setting. No attendance, visitor or ledger mutations. */
import {ScheduleWriteError,appNativeCurrentAdmin,appNativeHashRequest,appNativeLookupOperation} from './schedule-add.mjs';
const action='participation-lock', operation='schedule.'+action;
const deny=(code,detail)=>{throw new ScheduleWriteError(code,detail);};
const guard='EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND version=?) AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1) AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key=\'app\' AND state=\'ready\' AND generation>=2)';
const lockedGuard="SELECT CASE WHEN "+guard+" THEN 1 ELSE json_extract('PARTICIPATION_LOCK_GUARD_FAILED','$.ok') END AS eligible";
const update='UPDATE practices SET participation_locked=?,version=version+1 WHERE practice_id=? AND version=?';
function validate(body, write){
 const keys=write?['practiceId','operationId','expectedVersion','participationLocked']:['practiceId','operationId','expectedVersion'];
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==keys.length||
   keys.some(k=>!Object.hasOwn(body,k))||typeof body.practiceId!=='string'||!/^PR-[A-Za-z0-9_-]{8,96}$/.test(body.practiceId)||
   typeof body.operationId!=='string'||!/^[A-Za-z0-9_-]{12,80}$/.test(body.operationId)||
   !Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<1||body.expectedVersion>=Number.MAX_SAFE_INTEGER||
   write&&typeof body.participationLocked!=='boolean')deny('invalid_input');
}
function receipt(row,b,memberId){
 if(row?.operation!==operation||row.actor_member_id!==memberId||row.target_id!==b.practiceId)return null;
 try{
  const v=JSON.parse(row.result_json),r=v.response;
  if(!/^[a-f0-9]{64}$/.test(v.requestHash)||v.expectedVersion!==b.expectedVersion||
    r?.practiceId!==b.practiceId||r.action!==action||r.version!==b.expectedVersion+1||typeof r.participationLocked!=='boolean')return null;
  return v;
 }catch{return null;}
}
export async function setScheduleParticipationLock({db,verifiedLineSubject:sub,body:b,auditHmacKey,now=new Date()}={}){
 validate(b,true);
 const memberId=await appNativeCurrentAdmin(db,sub);
 const hash=await appNativeHashRequest(auditHmacKey,[operation,sub,b.practiceId,b.expectedVersion,b.participationLocked]);
 const prior=await appNativeLookupOperation(db,b.operationId);
 if(prior){
  const saved=receipt(prior,b,memberId);
  if(saved?.requestHash!==hash)deny('conflict','OPERATION_MISMATCH');
  return {ok:true,data:saved.response,replayed:true};
 }
 const params=[b.practiceId,b.expectedVersion,memberId,sub];
 const check=await db.prepare('SELECT CASE WHEN '+guard+' THEN 1 ELSE 0 END AS eligible, p.* FROM practices p WHERE p.practice_id=?').bind(...params,b.practiceId).first();
 if(check?.eligible!==1)deny('conflict','VERSION_CHANGED');
 if(![0,1].includes(check.participation_locked))deny('unavailable');
 const response={practiceId:b.practiceId,action,version:b.expectedVersion+1,participationLocked:b.participationLocked};
 let result;
 try{
  result=await db.batch([
   db.prepare(lockedGuard).bind(...params),
   db.prepare(update).bind(Number(b.participationLocked),b.practiceId,b.expectedVersion),
   db.prepare("SELECT CASE WHEN changes()=1 THEN 1 ELSE json_extract('PARTICIPATION_LOCK_UPDATE_FAILED','$.ok') END AS updated").bind(),
   db.prepare('INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)')
    .bind(b.operationId,operation,memberId,now.toISOString(),b.practiceId,JSON.stringify({requestHash:hash,expectedVersion:b.expectedVersion,response}))
  ]);
 }catch{deny('result_unknown');}
 if(result?.length!==4||result.some(r=>r?.success!==true)||result[0]?.results?.[0]?.eligible!==1||
   result[1]?.meta?.changes!==1||result[2]?.results?.[0]?.updated!==1||result[3]?.meta?.changes!==1)deny('result_unknown');
 return {ok:true,data:response};
}
export async function lookupScheduleParticipationLock({db,verifiedLineSubject:sub,body:b}={}){
 validate(b,false);
 const memberId=await appNativeCurrentAdmin(db,sub);
 const saved=receipt(await appNativeLookupOperation(db,b.operationId),b,memberId);
 return {ok:true,data:saved?{status:'committed',result:saved.response}:{status:'unknown'}};
}
