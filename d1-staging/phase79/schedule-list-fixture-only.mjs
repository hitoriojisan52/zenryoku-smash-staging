/**
 * Phase79 OFFLINE ONLY: schedule.list D1-column-to-current-GAS-contract model.
 *
 * Pure fixture mapper, no D1 binding, Worker route, real LINE session,
 * real date source, migration, network, file or environment access.
 * A caller-supplied fake identity verifier cannot authorize a real request.
 */
export class ScheduleReadDenied extends Error {
  constructor() { super('offline schedule read denied'); this.name='ScheduleReadDenied'; }
}
function deny(condition) {
  if (!condition) throw new ScheduleReadDenied();
}
function iso(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date=new Date(value+'T00:00:00.000Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===value;
}
const time=value=>typeof value==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
function mapRow(row) {
  deny(row && typeof row==='object' && !Array.isArray(row));
  const {practice_id,practice_date,place,start_time,end_time,
    hours,enabled,remark,version}=row;
  deny(typeof practice_id==='string' && practice_id.length>0);
  deny(iso(practice_date) && typeof place==='string' && place.length>0);
  deny(time(start_time) && time(end_time) && start_time<end_time);
  deny(Number.isSafeInteger(hours) && [2,3,4].includes(hours));
  deny(enabled===0 || enabled===1);
  deny(typeof remark==='string');
  deny(Number.isSafeInteger(version) && version>=0);
  return {
    practiceId:practice_id,date:practice_date,place,
    startTime:start_time,endTime:end_time,hours,
    enabled:enabled===1,remark,version
  };
}
export function scheduleListFixtureOnly({rows,todayISO,requireCurrentMember}) {
  deny(typeof requireCurrentMember==='function');
  // This callback is ONLY a controlled offline fixture. Real BFF must perform
  // independent server-issued LINE identity, active-member and fence checks.
  const member=requireCurrentMember();
  deny(member && typeof member.memberId==='string' && member.memberId
    && member.active===true && member.serverVerified===true);
  deny(iso(todayISO) && Array.isArray(rows));
  const ids=new Set(),dates=new Set();
  const records=rows.map(mapRow);
  for(const record of records){
    deny(!ids.has(record.practiceId) && !dates.has(record.date));
    ids.add(record.practiceId); dates.add(record.date);
  }
  // Exact current GAS scheduleList_ contract:
  // all upcoming items (including unpublished enabled=false) for an
  // authenticated member. Do not silently change this disclosure scope.
  const schedules=records.filter(r=>r.date>=todayISO)
    .sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime));
  return {ok:true,data:{schedules}};
}
