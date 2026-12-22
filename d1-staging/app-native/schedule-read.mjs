/**
 * App-native D1 schedule.list read adapter. REAL D1 prepared-query interface,
 * but intentionally NOT mounted on the existing Worker or any public route.
 * Call ONLY after a server-side LINE/OIDC verifier has checked a token/session.
 * Never pass identity, today, role, or authorization flags from HTTP payload.
 *
 * The caller must provide a verified LINE subject from its own trusted BFF.
 * This adapter rechecks current active membership in D1 on each call.
 * Production integration still needs same-origin auth / revocation review.
 */
export class AppNativeScheduleReadError extends Error {
  constructor(code) {
    super(code);
    this.name = 'AppNativeScheduleReadError';
    this.code = code;
  }
}
const MEMBER_SQL = 'SELECT member_id FROM members WHERE line_user_id = ? AND active = 1';
const SCHEDULE_SQL = `SELECT practice_id, practice_date, place, start_time, end_time, hours,
       enabled, remark, version
FROM practices
WHERE practice_date >= ?
  AND EXISTS (SELECT 1 FROM members WHERE line_user_id = ? AND active = 1)
ORDER BY practice_date ASC, start_time ASC, practice_id ASC`;
const ADMIN_MEMBER_SQL = MEMBER_SQL + ' AND is_admin = 1';
const MONTHS_SQL="SELECT DISTINCT substr(practice_date,1,7) AS month FROM practices WHERE EXISTS(SELECT 1 FROM members WHERE line_user_id=? AND active=1 AND is_admin=1) ORDER BY month";
const MONTH_SQL = SCHEDULE_SQL.replace(/SELECT practice_id,[\s\S]*?FROM practices/,'SELECT practices.*\nFROM practices').replace('practice_date >= ?', 'practice_date >= ? AND practice_date < ?').replace('active = 1)', 'active = 1 AND is_admin = 1)');
const lineSub = value => typeof value === 'string' && /^U[0-9a-f]{32}$/i.test(value);
const dateOk = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(value + 'T00:00:00.000Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
};
const hhmm = value => typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const deny = code => { throw new AppNativeScheduleReadError(code); };
function mapRow(row,monthly) {
  if (!row || typeof row !== 'object' || Array.isArray(row)
      || typeof row.practice_id !== 'string' || !row.practice_id
      || !dateOk(row.practice_date)
      || typeof row.place !== 'string' || !row.place.trim()
      || !hhmm(row.start_time) || !hhmm(row.end_time)
      || row.start_time >= row.end_time
      || !Number.isSafeInteger(row.hours) || ![2, 3, 4].includes(row.hours)
      || ![0, 1].includes(row.enabled)
      || typeof row.remark !== 'string'
      || (Object.hasOwn(row,'participation_locked')&&![0,1].includes(row.participation_locked))
      || !Number.isSafeInteger(row.version) || row.version < 0)
    deny('schedule_read_data_invalid');
  return {
    practiceId: row.practice_id,
    date: row.practice_date,
    place: row.place,
    startTime: row.start_time,
    endTime: row.end_time,
    hours: row.hours,
    enabled: row.enabled === 1,
    remark: row.remark,
    version: row.version,
    ...(Object.hasOwn(row,'parking_enabled')?{parkingEnabled:row.parking_enabled===1}:{}),
    ...(monthly&&[0,1].includes(row.parking_open)?{parkingOpen:row.parking_open===1}:{}),
    ...(monthly&&[0,1].includes(row.parking_confirmed)?{parkingConfirmed:row.parking_confirmed===1}:{}),
    ...(Object.hasOwn(row,'participation_locked')?{participationLocked:row.participation_locked===1}:{})
  };
}
/**
 * @param {object} params
 * @param {object} params.db Cloudflare native D1 binding (no REST credential).
 * @param {string} params.verifiedLineSubject Trusted server-verified subject.
 * @param {Date} [params.now] SERVER clock only; injectable for deterministic tests.
 * @returns {Promise<{ok:true,data:{schedules:object[]}}>}
 */
export async function readAppNativeScheduleList({db, verifiedLineSubject, now = new Date(), body = {}} = {}) {
  if (!db || typeof db.prepare !== 'function') deny('schedule_read_unavailable');
  if (!lineSub(verifiedLineSubject)) deny('schedule_read_unauthenticated');
  if (!(now instanceof Date) || !Number.isFinite(now.getTime()))
    deny('schedule_read_clock_invalid');
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(now);
  if (!dateOk(today)) deny('schedule_read_clock_invalid');
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k=>k!=='month')) deny('invalid_input');
  const monthly=Object.hasOwn(body,'month');
  let lower=today,upper=null;
  if(monthly){
    if(typeof body.month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(body.month))deny('invalid_input');
    lower=body.month+'-01';
    if(!dateOk(lower))deny('invalid_input');
    const end=new Date(lower+'T00:00:00.000Z');end.setUTCMonth(end.getUTCMonth()+1);
    upper=end.toISOString().slice(0,10);if(!dateOk(upper))deny('invalid_input');
  }
  try {
    const member = await db.prepare(monthly?ADMIN_MEMBER_SQL:MEMBER_SQL).bind(verifiedLineSubject).first();
    if (!member || typeof member.member_id !== 'string' || !member.member_id)
      deny('schedule_read_forbidden');
    // Recheck current membership in the SELECT itself: a revocation between
    // the initial member read and schedule query must not disclose rows.
    let result,availableMonths;
    if(monthly){
      // Same D1 snapshot and authenticated BFF session fence for rows and months.
      const both=await db.batch([db.prepare(MONTH_SQL).bind(lower,upper,verifiedLineSubject),db.prepare(MONTHS_SQL).bind(verifiedLineSubject)]);
      if(!Array.isArray(both)||both.length!==2||both[1]?.success!==true||!Array.isArray(both[1].results))deny('schedule_read_unavailable');
      result=both[0];availableMonths=both[1].results.map(x=>x.month);
      if(availableMonths.some(m=>typeof m!=='string'||!dateOk(m+'-01'))||new Set(availableMonths).size!==availableMonths.length)deny('schedule_read_data_invalid');
    }else result=await db.prepare(SCHEDULE_SQL).bind(today,verifiedLineSubject).all();
    if (!result || result.success !== true || !Array.isArray(result.results))
      deny('schedule_read_unavailable');
    const ids = new Set(), dates = new Set();
    const schedules = result.results.map(row=>mapRow(row,monthly));
    for (const item of schedules) {
      if (ids.has(item.practiceId) || dates.has(item.date) || item.date < lower || (monthly && item.date>=upper))
        deny('schedule_read_data_invalid');
      ids.add(item.practiceId);
      dates.add(item.date);
    }
    schedules.sort((a, b) => a.date.localeCompare(b.date)
      || a.startTime.localeCompare(b.startTime)
      || a.practiceId.localeCompare(b.practiceId));
    // Only an admin reading an empty month needs a capability probe; ordinary
    // member calendar responses and existing rows need no additional query.
    let parkingAvailable=monthly&&schedules.some(p=>typeof p.parkingEnabled==='boolean');
    if(monthly&&!schedules.length){
      try{parkingAvailable=(await db.prepare("SELECT COUNT(*) AS n FROM pragma_table_info('practices') WHERE name IN ('parking_enabled','parking_open','parking_confirmed','parking_revision') AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='practice_parking_requests') AND EXISTS(SELECT 1 FROM members WHERE line_user_id=? AND active=1 AND is_admin=1)").bind(verifiedLineSubject).first())?.n===4;}catch{}
    }
    return {ok: true, data: {schedules,...(monthly?{availableMonths,...(parkingAvailable?{parkingAvailable:true}:{})}:{})}};
  } catch (error) {
    if (error instanceof AppNativeScheduleReadError) throw error;
    // Never propagate raw D1 errors or actor identity to a future caller.
    deny('schedule_read_unavailable');
  }
}

/** LIFF attendance calendar, read-only, current JST month and later.
 * The admin monthly-history route remains unchanged. */
export async function readAppNativeAttendanceCalendar({db,verifiedLineSubject,now=new Date(),body={},participationEnabled=false}={}){
 if(participationEnabled!==true||!db||typeof db.prepare!=='function'||typeof db.batch!=='function')deny('schedule_read_unavailable');
 if(!lineSub(verifiedLineSubject))deny('schedule_read_unauthenticated');
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length)deny('invalid_input');
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))deny('schedule_read_clock_invalid');
 const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 if(!dateOk(today))deny('schedule_read_clock_invalid');
 const currentMonth=today.slice(0,7),lower=currentMonth+'-01';
 try{
  const both=await db.batch([db.prepare(MEMBER_SQL).bind(verifiedLineSubject),db.prepare(SCHEDULE_SQL).bind(lower,verifiedLineSubject)]);
  if(!Array.isArray(both)||both.length!==2||both.some(x=>x?.success!==true||!Array.isArray(x.results)))deny('schedule_read_unavailable');
  if(both[0].results.length!==1||typeof both[0].results[0].member_id!=='string'||!both[0].results[0].member_id)deny('schedule_read_forbidden');
  const seen=new Set(),schedules=both[1].results.map(row=>{
   const p=mapRow(row);if(p.date<lower||seen.has(p.date))deny('schedule_read_data_invalid');seen.add(p.date);
   return {date:p.date,place:p.place,startTime:p.startTime,endTime:p.endTime,hours:p.hours,remark:p.remark};
  }).sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime));
  return {ok:true,data:{readOnly:true,currentMonth,asOf:now.toISOString(),schedules}};
 }catch(e){if(e instanceof AppNativeScheduleReadError)throw e;deny('schedule_read_unavailable');}
}
