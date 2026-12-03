/** System-only daily audit of effective JST midnight absence.
 * The existing native attendance representation already has attending=0 for
 * an undecided answer, and server reads project it to absent at midnight.
 * Never mutate the live attendance, its version, memo, collection or ledger.
 * The immutable source decision and subsequent pre-midnight actions determine
 * whether the conversion happened, including delayed processing/re-answer.
 */
import {appNativeHashRequest,appNativeNowJst} from './schedule-add.mjs';
const dueDate="json_extract(o.result_json,'$.response.autoAbsentOn')";
const effective="strftime('%Y-%m-%dT%H:%M:%fZ',"+dueDate+"||' 00:00:00','-9 hours')";
const duePredicate="o.operation IN ('attendance.submit','attendance.proxy','participant.change') AND o.actor_member_id IS NOT NULL"+
 " AND json_extract(o.result_json,'$.response.attendanceStatus')='undecided'"+
 " AND json_extract(o.result_json,'$.response.attending')=0"+
 " AND json_extract(o.result_json,'$.response.operationId')=o.operation_id"+
 " AND (o.operation='participant.change' AND json_extract(o.result_json,'$.response.action')='edit' OR o.operation='attendance.submit' AND json_extract(o.result_json,'$.response.participantId')=o.actor_member_id OR o.operation='attendance.proxy' AND json_extract(o.result_json,'$.response.action')='create' AND json_extract(o.result_json,'$.response.actorMemberId')=o.actor_member_id)"+
 " AND o.target_id=json_extract(o.result_json,'$.response.practiceId')||'|'||json_extract(o.result_json,'$.response.participantId')"+
 " AND json_extract(o.result_json,'$.response.reportedAt')=o.timestamp_raw"+
 " AND "+dueDate+"<=? AND o.timestamp_raw<"+effective+
 " AND NOT EXISTS(SELECT 1 FROM operation_audit newer WHERE newer.target_id=o.target_id"+
 " AND newer.operation IN ('attendance.submit','attendance.proxy','participant.change') AND newer.rowid>o.rowid"+
 " AND newer.timestamp_raw<"+effective+")"+
 " AND NOT EXISTS(SELECT 1 FROM operation_audit removed WHERE removed.operation='schedule.delete'"+
 " AND removed.target_id=json_extract(o.result_json,'$.response.practiceId') AND removed.timestamp_raw<"+effective+")"+
 " AND NOT EXISTS(SELECT 1 FROM operation_audit a WHERE a.operation='attendance.auto_absent' AND json_extract(a.result_json,'$.sourceOperationId')=o.operation_id)";
const candidates="SELECT o.operation_id,o.target_id,o.result_json,"+effective+" AS effective_at FROM operation_audit o WHERE "+duePredicate;
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)";
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
async function opId(source){return 'ABS-'+hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('attendance.auto_absent|'+source)));}
function validCandidate(c){
 try{
  const v=JSON.parse(c.result_json),s=v.response;
  const date=s.autoAbsentOn;
  if(!/^[A-Za-z0-9_-]{12,80}$/.test(c.operation_id)||!/^PR-[A-Za-z0-9_-]{8,96}$/.test(s.practiceId)||!Number.isSafeInteger(s.version)||s.version<0||
    !/^[A-Za-z0-9_-]{3,100}$/.test(s.participantId)||s.attendanceStatus!=='undecided'||s.attending!==false||
    !/^[a-f0-9]{64}$/.test(v.requestHash)||!/^\d{4}-\d\d-\d\d$/.test(date)||
    new Date(date+'T00:00:00+09:00').toISOString()!==c.effective_at||
    s.operationId!==c.operation_id||c.target_id!==s.practiceId+'|'+s.participantId)return null;
  return s;
 }catch{return null;}
}
export async function runAttendanceAutoAbsent({db,auditHmacKey,now=new Date(),limit=200}={}){
 if(!db||typeof db.prepare!=='function'||typeof db.batch!=='function'||typeof auditHmacKey!=='string'||auditHmacKey.length<32||!Number.isSafeInteger(limit)||limit<1||limit>200)throw Error('attendance_auto_unavailable');
 const today=appNativeNowJst(now),result={checked:0,committed:0,unknown:0};
 if(!(await db.prepare('SELECT CASE WHEN '+ready+' THEN 1 ELSE 0 END AS ready').first())?.ready)return result;
 const found=await db.prepare(candidates+' ORDER BY effective_at,o.rowid LIMIT ?').bind(today,limit).all();
 if(found?.success!==true||!Array.isArray(found.results)||found.results.length>limit)throw Error('attendance_auto_unavailable');
 for(const row of found.results){
  result.checked++;
  const source=validCandidate(row);
  if(!source){result.unknown++;continue;}
  const operationId=await opId(row.operation_id),requestHash=await appNativeHashRequest(auditHmacKey,['attendance.auto_absent',row.operation_id,row.target_id,row.effective_at,source.version]);
  const response={operationId,practiceId:source.practiceId,participantId:source.participantId,attendanceStatus:'absent',effectiveAt:row.effective_at,sourceVersion:source.version};
  const record=JSON.stringify({requestHash,sourceOperationId:row.operation_id,response});
  try{
   const b=await db.batch([db.prepare("INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) SELECT ?,'attendance.auto_absent',NULL,?,o.target_id,? FROM operation_audit o WHERE o.operation_id=? AND o.result_json=? AND "+ready+" AND "+duePredicate).bind(operationId,now.toISOString(),record,row.operation_id,row.result_json,today)]);
   if(b?.length===1&&b[0]?.success===true&&b[0].meta?.changes===1){result.committed++;continue;}
  }catch{}
  // A lost response or concurrent daily event is resolved solely by a
  // matching persisted receipt; never submit a second write in this tick.
  try{
   const witness=await db.prepare("SELECT operation,actor_member_id,target_id,result_json FROM operation_audit WHERE operation_id=?").bind(operationId).first();
   if(witness?.operation==='attendance.auto_absent'&&witness.actor_member_id===null&&witness.target_id===row.target_id&&witness.result_json===record){result.committed++;continue;}
  }catch{}
  result.unknown++;
 }
 return result;
}
