'use strict';
/**
 * Phase91 SYN fixture-only schedule availability projection.
 *
 * "Registration open" is committed published state, NEVER a mere local
 * date computation. Cron/admin must atomically publish + create finance row
 * before enabled becomes true. No network/Worker/GAS/LINE/D1 bindings here.
 */
function isoDate(input) {
  if(typeof input!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input))
    throw Error('INVALID_BUSINESS_DATE');
  const t=Date.parse(input+'T00:00:00Z');
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==input)
    throw Error('INVALID_BUSINESS_DATE');
  return input;
}
function tokyoDate(epochMs) {
  if(!Number.isFinite(epochMs))throw Error('INVALID_INSTANT');
  const parts=new Intl.DateTimeFormat('en-GB',{
    timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'
  }).formatToParts(new Date(epochMs));
  const d=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return isoDate(d.year+'-'+d.month+'-'+d.day);
}
function windowEnd(todayISO) {
  const d=isoDate(todayISO);
  const y=+d.slice(0,4),m=+d.slice(5,7),day=+d.slice(8);
  const endMonth=m+(day>=25?1:0);
  return new Date(Date.UTC(y,endMonth,0)).toISOString().slice(0,10);
}
function validate(rows) {
  if(!Array.isArray(rows))throw Error('FICTIONAL_ARRAY_REQUIRED');
  const ids=new Set(),dates=new Set();
  rows.forEach(r=>{
    if(!r||typeof r!=='object'||Array.isArray(r)||
      typeof r.practiceId!=='string'||!r.practiceId.startsWith('SYN-')||
      typeof r.place!=='string'||typeof r.startTime!=='string'||
      typeof r.endTime!=='string'||typeof r.enabled!=='boolean')
      throw Error('FICTIONAL_SCHEDULE_ONLY');
    isoDate(r.date);
    if(ids.has(r.practiceId)||dates.has(r.date))throw Error('DUPLICATE_PRACTICE_OR_DATE');
    ids.add(r.practiceId);dates.add(r.date);
  });
  return rows;
}
function order(rows){return rows.slice().sort((a,b)=>a.date.localeCompare(b.date)||
  a.startTime.localeCompare(b.startTime)||a.practiceId.localeCompare(b.practiceId));}
function autoCandidates(rows, todayISO) {
  const today=isoDate(todayISO),end=windowEnd(today);
  return order(validate(rows)).filter(r=>!r.enabled&&r.date>=today&&r.date<=end)
    .map(r=>r.practiceId);
}
function lineUnheld(rows,todayISO) {
  const today=isoDate(todayISO);
  return order(validate(rows)).filter(r=>r.date>=today).map(r=>({
    practiceId:r.practiceId,date:r.date,place:r.place,
    startTime:r.startTime,endTime:r.endTime,
    reception:r.enabled?'open':'before_open'
  }));
}
function menuSchedule(rows,todayISO) {
  // Mirrors current GAS authenticated schedule.list: future including pending.
  const today=isoDate(todayISO);
  return order(validate(rows)).filter(r=>r.date>=today)
    .map(r=>({...r}));
}
function selectable(rows,{domain,todayISO,includePast=false}={}) {
  if(!['attendance','participants','visitors','visitorAdmin','collection','financePractice','cash','matches'].includes(domain))
    throw Error('UNKNOWN_BUSINESS_DOMAIN');
  const today=isoDate(todayISO);
  const list=order(validate(rows)).filter(r=>r.enabled);
  // Attendance form and new visitor application are upcoming-only; old
  // participant/visitor history/finance must not erase past published dates.
  const futureOnly=['attendance','visitors'].includes(domain);
  return list.filter(r=>!futureOnly||r.date>=today).map(r=>r.practiceId);
}
function visibleLedger(ledgerRows,rows) {
  const registered=new Map(validate(rows).map(r=>[r.practiceId,r.enabled]));
  if(!Array.isArray(ledgerRows))throw Error('FICTIONAL_LEDGER_REQUIRED');
  return ledgerRows.filter(r=>{
    if(!r||typeof r!=='object'||typeof r.rowId!=='string'||!r.rowId.startsWith('SYN-'))
      throw Error('FICTIONAL_LEDGER_ONLY');
    // Preserve unrelated opening/expenses/reimbursements, never drop ledger
    // rows merely because a practice is unconfirmed. A linked provisional
    // practice row must NOT become visible until publish transaction succeeds.
    return r.kind!=='practice'||registered.get(r.practiceId)===true;
  }).map(r=>({...r}));
}
module.exports={isoDate,tokyoDate,windowEnd,autoCandidates,lineUnheld,menuSchedule,
  selectable,visibleLedger};
