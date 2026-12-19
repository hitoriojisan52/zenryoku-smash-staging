/**
 * App-native practice creation and read-only result lookup, NOT mounted.
 * Designed for a newly provisioned isolated Worker -> new app-native D1.
 * Current 47 production/staging business routes must stay GAS_ONLY.
 *
 * Calling context MUST carry a server-verified LINE subject, never role/userId
 * from JSON. Requires phase38/39 candidate constraints, a completed initial
 * setup, active admin rights, and an internal HMAC key.
 */
export class ScheduleWriteError extends Error {
  constructor(code,detail) { super(code); this.name = 'ScheduleWriteError'; this.code = code; if(detail)this.detail=detail; }
}
const deny = (code,detail) => { throw new ScheduleWriteError(code,detail); };
const validDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10) === value;
};
const validTime = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const validSubject = value => typeof value === 'string' && /^U[a-f0-9]{32}$/i.test(value);
const validOp = value => typeof value === 'string' && /^[A-Za-z0-9_-]{12,80}$/.test(value);
const validPractice = value => typeof value === 'string' && /^PR-[A-Za-z0-9_-]{8,96}$/.test(value);
const nowJst = now => {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) deny('invalid_clock');
  const day = new Intl.DateTimeFormat('sv-SE', {
    timeZone:'Asia/Tokyo', year:'numeric',month:'2-digit',day:'2-digit'
  }).format(now);
  if (!validDate(day)) deny('invalid_clock');
  return day;
};
function normalizeAdd(body, today) {
  const fields = ['operationId','practiceId','date','place','startTime',
    'endTime','hours','remark',...(Object.hasOwn(body??{},'parkingEnabled')?['parkingEnabled']:[])];
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).length !== fields.length ||
      fields.some(key => !Object.prototype.hasOwnProperty.call(body,key)))
    deny('invalid_input');
  const {operationId,practiceId,date,startTime,endTime,hours} = body;
  const place = typeof body.place === 'string' ? body.place.trim() : '';
  const remark = typeof body.remark === 'string' ? body.remark.trim() : null;
  if(!validOp(operationId)||!validPractice(practiceId))deny('invalid_input');
  if(!validDate(date)||date<today)deny('invalid_input','SCHEDULE_DATE');
  if(!place||place.length>100||remark===null||remark.length>200)deny('invalid_input','SCHEDULE_TEXT');
  if(!validTime(startTime)||!validTime(endTime)||startTime>=endTime||!Number.isSafeInteger(hours)||![2,3,4].includes(hours))deny('invalid_input','SCHEDULE_TIME');
  if(Object.hasOwn(body,'parkingEnabled')&&typeof body.parkingEnabled!=='boolean')deny('invalid_input');
  return {operationId,practiceId,date,place,startTime,endTime,hours,remark,...(Object.hasOwn(body,'parkingEnabled')?{parkingEnabled:body.parkingEnabled}:{})};
}
async function hashRequest(key, value) {
  if (typeof key !== 'string' || key.length < 32) deny('unavailable');
  const bytes = new TextEncoder();
  const hmac = await crypto.subtle.importKey('raw',bytes.encode(key),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC',hmac,
    bytes.encode(JSON.stringify(value))));
  return Array.from(sig,x=>x.toString(16).padStart(2,'0')).join('');
}
const OP_SQL =
  'SELECT operation,actor_member_id,target_id,result_json FROM operation_audit WHERE operation_id=?';
const ADMIN_SQL =
  'SELECT member_id FROM members WHERE line_user_id=? AND active=1 AND is_admin=1';
const READY_SQL =
  "SELECT generation FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2";

export const SCHEDULE_ADD_SQL = [
  'INSERT INTO practices(practice_id,practice_date,place,start_time,end_time,hours,enabled,remark,version)',
  'SELECT ?,?,?,?,?,?,0,?,1',
  'WHERE EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1 AND is_admin=1)',
  "AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)"
].join('\n');
export const SCHEDULE_ADD_AUDIT_SQL = [
  'INSERT INTO operation_audit(operation_id,operation,actor_member_id,timestamp_raw,target_id,result_json)',
  "SELECT ?,'schedule.add',?,?,?,?",
  'WHERE EXISTS(SELECT 1 FROM practices WHERE practice_id=? AND practice_date=? AND enabled=0 AND version=1)',
  'AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND active=1 AND is_admin=1)',
  "AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2)"
].join('\n');

function parseResult(audit, memberId, practiceId) {
  if (!audit || audit.operation !== 'schedule.add' ||
      audit.actor_member_id !== memberId || audit.target_id !== practiceId)
    return null;
  let value;
  try { value = JSON.parse(audit.result_json); } catch {return null;}
  if (!value || typeof value.requestHash !== 'string' ||
      !/^[a-f0-9]{64}$/.test(value.requestHash) ||
      !value.response || value.response.action !== 'add' ||
      value.response.practiceId !== practiceId || value.response.version !== 1)
    return null;
  return value;
}
async function currentAdmin(db, sub) {
  if (!validSubject(sub) || !db || typeof db.prepare !== 'function')
    deny('forbidden');
  try {
    const member = await db.prepare(ADMIN_SQL).bind(sub).first();
    if (!member || typeof member.member_id !== 'string' || !member.member_id)
      deny('forbidden');
    return member.member_id;
  } catch(e) {
    if (e instanceof ScheduleWriteError) throw e;
    deny('unavailable');
  }
}
async function lookupOperation(db, opId) {
  try {return await db.prepare(OP_SQL).bind(opId).first();}
  catch {deny('unavailable');}
}

/** One add = practice row + operation audit in ONE native D1 batch. */
export async function addAppNativeSchedule({db,verifiedLineSubject,body,
  auditHmacKey,now=new Date()}={}) {
  const normalized = normalizeAdd(body,nowJst(now));
  const memberId = await currentAdmin(db,verifiedLineSubject);
  const reqHash = await hashRequest(auditHmacKey,[
    'schedule.add',verifiedLineSubject, normalized.practiceId, normalized.date,
    normalized.place,normalized.startTime,normalized.endTime,
    normalized.hours,normalized.remark,...(normalized.parkingEnabled===undefined?[]:[{parkingEnabled:normalized.parkingEnabled}])
  ]);
  const previous=await lookupOperation(db,normalized.operationId);
  if (previous) {
    const prior=parseResult(previous,memberId,normalized.practiceId);
    if (!prior || prior.requestHash!==reqHash) deny('conflict','OPERATION_MISMATCH');
    return {ok:true,data:prior.response,replayed:true};
  }
  try {
    const state = await db.prepare(READY_SQL).first();
    if (!state) deny('setup_incomplete');
  } catch(e) {
    if (e instanceof ScheduleWriteError) throw e;
    deny('unavailable');
  }
  try {
    const duplicate=await db.prepare('SELECT 1 AS found FROM practices WHERE practice_id=? OR practice_date=? UNION ALL SELECT 1 FROM practice_delete_archive_chunks WHERE practice_id=? LIMIT 1').bind(normalized.practiceId,normalized.date,normalized.practiceId).first();
    if(duplicate?.found===1)deny('conflict','SCHEDULE_DUPLICATE');
  }catch(e){if(e instanceof ScheduleWriteError)throw e;deny('unavailable');}
  if (typeof db.batch !== 'function') deny('unavailable');
  const response = {practiceId:normalized.practiceId,action:'add',version:1};
  const at=now.toISOString();
  let result;
  try {
    result=await db.batch([
      db.prepare(normalized.parkingEnabled===undefined?SCHEDULE_ADD_SQL:SCHEDULE_ADD_SQL.replace('remark,version)','remark,version,parking_enabled,parking_open)').replace('0,?,1','0,?,1,?,?')).bind(
        normalized.practiceId,normalized.date,normalized.place,
        normalized.startTime,normalized.endTime,normalized.hours,
        normalized.remark,...(normalized.parkingEnabled===undefined?[]:[+normalized.parkingEnabled,+normalized.parkingEnabled]),memberId,verifiedLineSubject),
      db.prepare(SCHEDULE_ADD_AUDIT_SQL).bind(
        normalized.operationId,memberId,at,normalized.practiceId,
        JSON.stringify({requestHash:reqHash,response}),
        normalized.practiceId,normalized.date,memberId)
    ]);
  } catch {
    // Could be duplicate date/opId, DB interruption or commit-with-lost-response.
    // Caller MUST perform read-only operationId lookup. Do not POST again.
    deny('result_unknown');
  }
  if (!Array.isArray(result) || result.length!==2 ||
    result.some(item=>!item?.success || item.meta?.changes!==1))
    deny('result_unknown');
  return {ok:true,data:response};
}

/** A missing audit is 'unknown', NOT proof that a write did not commit. */
export async function lookupAppNativeScheduleAdd({db,verifiedLineSubject,body}={}) {
  if (!body || Array.isArray(body) || typeof body !== 'object' ||
      Object.keys(body).length!==2 ||
      !validOp(body.operationId) || !validPractice(body.practiceId))
    deny('invalid_input');
  const memberId=await currentAdmin(db,verifiedLineSubject);
  const prior=parseResult(await lookupOperation(db,body.operationId),
    memberId,body.practiceId);
  return {ok:true,data: prior
    ? {status:'committed',result:prior.response}
    : {status:'unknown'}};
}

// Shared server-side primitives for the schedule.confirm D1 transaction.
export {normalizeAdd as appNativeNormalizeSchedule, hashRequest as appNativeHashRequest,
  currentAdmin as appNativeCurrentAdmin,
  nowJst as appNativeNowJst,
  lookupOperation as appNativeLookupOperation};
