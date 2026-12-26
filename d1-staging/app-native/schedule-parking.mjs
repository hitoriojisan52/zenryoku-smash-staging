import {parkingConfirmWitness} from './parking-audit-witness.mjs';
import {ScheduleWriteError,appNativeNowJst,appNativeHashRequest,appNativeLookupOperation} from './schedule-add.mjs';

const fail=(code,detail)=>{throw new ScheduleWriteError(code,detail);};
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('PARKING_GUARD_FAILED','$.ok') END AS authorized",...v);
const idOk=x=>typeof x==='string'&&/^PR-[A-Za-z0-9_-]{8,96}$/.test(x);
const personOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const opOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{12,80}$/.test(x);
const done=data=>({ok:true,data});
function exact(body,keys){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==keys.length||!keys.every(k=>Object.hasOwn(body,k)))fail('invalid_input');
}
async function admin(db,sub){
 if(typeof sub!=='string'||!/^U[0-9a-f]{32}$/i.test(sub))fail('forbidden');
 const m=await q(db,'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1',sub).first();
 if(!m?.member_id)fail('forbidden');return m.member_id;
}
const fence=(db,sub,id)=>guard(db,'EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1)',id,sub);
async function batch(db,statements,write=false){
 let r;try{r=await db.batch(statements);}catch{fail(write?'result_unknown':'unavailable');}
 if(!Array.isArray(r)||r.length!==statements.length||r.some(x=>!x?.success))fail(write?'result_unknown':'unavailable');
 return r;
}
// Denied rows are available for revision of the closed decision, but after
// reopening only current requests are eligible until a member explicitly re-requests.
const currentRequest="(r.decision IN ('pending','allowed') OR (r.decision='denied' AND p.parking_open=0 AND p.parking_confirmed=1)) AND m.active=1 AND a.category<>'visitor' AND a.attending=1";
const firstReported="(SELECT MIN(o.timestamp_raw) FROM operation_audit o WHERE o.target_id=(a.practice_id||'|'||a.participant_id) AND (o.operation='attendance.proxy' OR (o.operation='attendance.submit' AND o.actor_member_id=a.participant_id)) AND length(o.timestamp_raw)=24 AND strftime('%Y-%m-%dT%H:%M:%fZ',o.timestamp_raw)=o.timestamp_raw)";
const eligibleIds=requests=>requests.map(x=>x.participantId).sort();
const snapshotToken=(key,actor,practiceId,revision,ids)=>appNativeHashRequest(key,['parking.eligible-set.v1',actor,practiceId,revision,ids]);
export async function readScheduleParking({db,verifiedLineSubject:sub,body,auditHmacKey,now=new Date()}={}){
 exact(body,['practiceId']);if(body.practiceId!==''&&!idOk(body.practiceId))fail('invalid_input');
 const id=await admin(db,sub),today=appNativeNowJst(now);
 const [_,ps,rs]=await batch(db,[fence(db,sub,id),
  q(db,'SELECT practice_id AS practiceId,practice_date AS date,start_time AS startTime,end_time AS endTime,place,parking_open AS open,parking_confirmed AS confirmed,parking_revision AS revision FROM practices WHERE enabled=1 AND parking_enabled=1 AND practice_date>=? ORDER BY practice_date,start_time,practice_id',today),
  q(db,"SELECT r.participant_id AS participantId,m.display_name AS name,a.category,r.decision,'attend' AS attendanceStatus,"+firstReported+" AS firstReportedAt FROM practice_parking_requests r JOIN practices p USING(practice_id) JOIN members m ON m.member_id=r.participant_id JOIN attendances a ON a.practice_id=r.practice_id AND a.participant_id=r.participant_id WHERE "+currentRequest+" AND r.practice_id=? AND p.parking_enabled=1 AND p.enabled=1 AND p.practice_date>=? ORDER BY firstReportedAt IS NULL,firstReportedAt,m.name_kana,m.display_name,m.member_id",body.practiceId,today)]);
 const practices=ps.results,selected=practices.find(x=>x.practiceId===body.practiceId);
 if(body.practiceId&&!selected)fail('not_found');
 const requests=selected?rs.results:[];
 const eligibleToken=selected?await snapshotToken(auditHmacKey,id,body.practiceId,selected.revision,eligibleIds(requests)):null;
 return done({practices,practiceId:body.practiceId,requests,eligibleToken});
}

export async function changeScheduleParking({db,verifiedLineSubject:sub,body:b,auditHmacKey,now=new Date()}={}){
 const action=b?.action,valueKey=action==='confirm'?'selectedIds':action==='set-open'?'open':action==='configure'?'enabled':null;
 if(!valueKey)fail('invalid_input');exact(b,['action','practiceId','operationId','expectedRevision',valueKey,...(action==='confirm'?['eligibleToken']:[])]);
 if(!idOk(b.practiceId)||!opOk(b.operationId)||!Number.isSafeInteger(b.expectedRevision)||b.expectedRevision<0)fail('invalid_input');
 if((action==='configure'||action==='set-open')&&typeof b[valueKey]!=='boolean'||action==='confirm'&&(!Array.isArray(b.selectedIds)||b.selectedIds.length>70||!b.selectedIds.every(personOk)||new Set(b.selectedIds).size!==b.selectedIds.length))fail('invalid_input');
 if(action==='confirm'&&(typeof b.eligibleToken!=='string'||!/^[a-f0-9]{64}$/.test(b.eligibleToken)))fail('invalid_input');
 const id=await admin(db,sub),today=appNativeNowJst(now),op='parking.'+action,target=b.practiceId;
 const value=action==='confirm'?[...b.selectedIds].sort():b[valueKey];
 const hash=await appNativeHashRequest(auditHmacKey,[op,id,target,b.expectedRevision,value,...(action==='confirm'?[b.eligibleToken]:[])]);
 const old=await appNativeLookupOperation(db,b.operationId);
 if(old){
  let saved;try{saved=JSON.parse(old.result_json);}catch{fail('conflict','OPERATION_MISMATCH');}
  if(old.operation!==op||old.target_id!==target||old.actor_member_id!==id||saved?.requestHash!==hash)fail('conflict','OPERATION_MISMATCH');
  return done(saved.response);
 }
 if(action==='configure'){
  const row=await q(db,'SELECT version,parking_enabled FROM practices WHERE practice_id=? AND practice_date>=?',target,today).first();
  if(!row||![0,1].includes(row.parking_enabled))fail('not_found');
  if(row.version!==b.expectedRevision)fail('conflict','VERSION_CHANGED');
  const response={operationId:b.operationId,practiceId:target,action,enabled:value};
  await batch(db,[fence(db,sub,id),guard(db,"EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",b.operationId),
   q(db,'UPDATE practices SET parking_enabled=?,parking_open=CASE WHEN parking_enabled<>? THEN ? ELSE parking_open END,parking_revision=parking_revision+CASE WHEN parking_enabled<>? THEN 1 ELSE 0 END,parking_confirmed=CASE WHEN parking_enabled<>? THEN 0 ELSE parking_confirmed END,version=version+1 WHERE practice_id=? AND practice_date>=? AND version=?',+value,+value,+value,+value,+value,target,today,b.expectedRevision),guard(db,'changes()=1'),
   q(db,'INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)',b.operationId,op,id,now.toISOString(),target,JSON.stringify({requestHash:hash,response})),guard(db,'changes()=1')],true);
  return done(response);
 }
 const snapshot=(await readScheduleParking({db,verifiedLineSubject:sub,body:{practiceId:target},auditHmacKey,now})).data;
 const p=snapshot.practices.find(x=>x.practiceId===target);
 if(p.revision!==b.expectedRevision)fail('conflict','VERSION_CHANGED');
 const eligible=eligibleIds(snapshot.requests);
 const at=now.toISOString();
 // Attendance changes can alter membership without changing parking_revision.
 // Refuse stale displayed sets before writing, then re-check this set in the batch.
 if(action==='confirm'&&(snapshot.eligibleToken!==b.eligibleToken||value.some(x=>!eligible.includes(x))))fail('conflict','VERSION_CHANGED');
 const parkingWitness=action==='confirm'?await parkingConfirmWitness(auditHmacKey,{practiceId:target,operationId:b.operationId,actor:id,at,requestHash:hash,revision:p.revision,open:p.open,confirmed:p.confirmed,requests:snapshot.requests,selected:value}):null;
 const steps=[fence(db,sub,id),guard(db,"EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) AND EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND enabled=1 AND parking_enabled=1 AND practice_date>=? AND parking_revision=?) AND NOT EXISTS(SELECT 1 FROM operation_audit WHERE operation_id=?)",target,today,b.expectedRevision,b.operationId)];
 if(action==='confirm'){
  steps.push(guard(db,"(SELECT COUNT(*) FROM practice_parking_requests r JOIN practices p USING(practice_id) JOIN members m ON m.member_id=r.participant_id JOIN attendances a ON a.practice_id=r.practice_id AND a.participant_id=r.participant_id WHERE "+currentRequest+" AND r.practice_id=?)=? AND NOT EXISTS(SELECT 1 FROM json_each(?) chosen WHERE NOT EXISTS(SELECT 1 FROM practice_parking_requests r JOIN practices p USING(practice_id) JOIN members m ON m.member_id=r.participant_id JOIN attendances a ON a.practice_id=r.practice_id AND a.participant_id=r.participant_id WHERE "+currentRequest+" AND r.practice_id=? AND r.participant_id=chosen.value))",target,eligible.length,JSON.stringify(eligible),target));
  steps.push(q(db,"UPDATE practice_parking_requests SET decision=CASE WHEN participant_id IN (SELECT value FROM json_each(?)) THEN 'allowed' ELSE 'denied' END WHERE practice_id=? AND participant_id IN (SELECT value FROM json_each(?))",JSON.stringify(value),target,JSON.stringify(eligible)));
 }
 // Closing alone preserves the decision phase, but a reopening invalidates
 // finalization without erasing stored selections. The same batch writes
 // all target decisions and closes+finalizes, including zero selections.
 steps.push(action==='confirm'?
  q(db,'UPDATE practices SET parking_open=0,parking_confirmed=1,parking_revision=parking_revision+1 WHERE practice_id=?',target):
  q(db,'UPDATE practices SET parking_open=?,parking_confirmed=CASE WHEN parking_open=0 AND ?=1 THEN 0 ELSE parking_confirmed END,parking_revision=parking_revision+1 WHERE practice_id=?',+b.open,+b.open,target),guard(db,'changes()=1'));
 // The existing revision CAS and exact eligible-set fence guard every
 // signed starting decision. Compare the trigger-computed post revision
 // in the same transaction, before inserting the proof receipt.
 if(parkingWitness)steps.push(guard(db,'EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND parking_revision=? AND parking_open=0 AND parking_confirmed=1)',target,parkingWitness.after[0]));
 const response={operationId:b.operationId,practiceId:target,action};
 steps.push(q(db,'INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json) VALUES(?,?,?,?,?,?)',b.operationId,op,id,at,target,JSON.stringify({requestHash:hash,response,...(parkingWitness?{parkingWitness}:{})})),guard(db,'changes()=1'));
 await batch(db,steps,true);return done(response);
}

export async function lookupScheduleParking({db,verifiedLineSubject:sub,body:b}={}){
 exact(b,['operationId','practiceId','action']);
 if(!opOk(b.operationId)||!idOk(b.practiceId)||!['confirm','set-open','configure'].includes(b.action))fail('invalid_input');
 const id=await admin(db,sub);
 const [_,out]=await batch(db,[fence(db,sub,id),q(db,'SELECT result_json FROM operation_audit WHERE operation_id=? AND operation=? AND actor_member_id=? AND target_id=?',b.operationId,'parking.'+b.action,id,b.practiceId)]);
 const row=out.results?.[0];if(!row)return done({status:'unknown'});
 let saved;try{saved=JSON.parse(row.result_json);}catch{fail('unavailable');}
 if(saved?.response?.operationId!==b.operationId||saved.response.practiceId!==b.practiceId||saved.response.action!==b.action)fail('unavailable');
 return done({status:'committed',result:saved.response});
}
