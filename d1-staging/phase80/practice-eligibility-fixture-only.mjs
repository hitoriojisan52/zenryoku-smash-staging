/**
 * Phase80 OFFLINE ONLY: a pure, synthetic D1 row projection for four
 * current GAS practice read surfaces. This is NOT a Worker/BFF/API handler.
 *
 * Authorization marker in tests is FICTIONAL. Actual identity/role/fence
 * must be established server-side in a separately approved implementation.
 */
export class SyntheticReadDenied extends Error {
  constructor(){super('offline fixture scope denied');this.name='SyntheticReadDenied';}
}
const deny=(ok)=>{if(!ok)throw new SyntheticReadDenied();};
const kinds=new Set(['attendance.mine','visitor.practices','visitor.mine','participant.list']);
export function projectEligiblePracticesFixtureOnly({rows,todayISO,surface,fictionalMember}){
  deny(kinds.has(surface));
  deny(Array.isArray(rows) && typeof todayISO==='string'
       && /^\d{4}-\d{2}-\d{2}$/.test(todayISO));
  deny(fictionalMember && fictionalMember.synthetic===true
       && fictionalMember.active===true
       && typeof fictionalMember.memberId==='string' && fictionalMember.memberId
       && ['member','duty','admin'].includes(fictionalMember.role));
  const eligible=rows.map(row=>{
    deny(row && typeof row==='object');
    deny(typeof row.practice_id==='string' && row.practice_id);
    deny(typeof row.practice_date==='string' && /^\d{4}-\d{2}-\d{2}$/.test(row.practice_date));
    deny(row.enabled===0 || row.enabled===1);
    deny(typeof row.place==='string'
         && typeof row.start_time==='string' && typeof row.end_time==='string');
    deny(Number.isSafeInteger(row.hours) && typeof row.remark==='string'
         && Number.isSafeInteger(row.version));
    return {practiceId:row.practice_id,date:row.practice_date,
      place:row.place,startTime:row.start_time,endTime:row.end_time,
      hours:row.hours,enabled:row.enabled===1};
  }).filter(p=>p.enabled);
  // Do not add an implicit "future" filter to historical participant and
  // visitor.mine option lists: current GAS does not have it.
  const selected=surface==='attendance.mine'||surface==='visitor.practices'
    ?eligible.filter(p=>p.date>=todayISO)
      .sort((a,b)=>a.date.localeCompare(b.date)||a.startTime.localeCompare(b.startTime))
    :surface==='participant.list'
      ?eligible.sort((a,b)=>a.date.localeCompare(b.date))
      :eligible;
  if(surface==='visitor.mine'){
    return selected.map(p=>({practiceId:p.practiceId,date:p.date,
      place:p.place,startTime:p.startTime,endTime:p.endTime}));
  }
  return selected;
}
