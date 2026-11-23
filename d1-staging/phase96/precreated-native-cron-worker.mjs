// PHASE96_ONLY_PRECREATED_INDIVIDUAL_ADMIN_SYN_D1_CLOUD_CRON
// Exclusively for user-approved new disposable Worker + NEW run-ID D1.
// No actual LINE, GAS, application API, admin person, balance, production.
export const P96_MARKER='ZS_PHASE96_ACTIVE_20261123';
const FIXTURE='SYN-P96-FIXTURE-ONLY';
function requireDb(env){
 if(env?.P96_DISPOSABLE_ONLY!==FIXTURE||typeof env?.P96_RUN_DB?.batch!=='function'||
    typeof env.P96_RUN_DB.prepare!=='function')throw Error('P96_NEW_RUN_ID_D1_REQUIRED');
 return env.P96_RUN_DB;
}
export function jstDay(ms){
 if(!Number.isFinite(ms))throw Error('P96_SCHEDULED_TIME_INVALID');
 const fields=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{
  timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'
 }).formatToParts(new Date(ms)).map(p=>[p.type,p.value]));
 return fields.year+'-'+fields.month+'-'+fields.day;
}
export function monthEnd(day){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error('P96_DATE');
 const y=Number(day.slice(0,4)),m=Number(day.slice(5,7)),d=Number(day.slice(8));
 if(new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10)!==day)
  throw Error('P96_DATE');
 return new Date(Date.UTC(y,m+(d>=25?1:0),0)).toISOString().slice(0,10);
}
async function publish(db,row,today,cutoff){
 if(!/^SYN-P93-P96-(?:RACE|WIN|BLOCK|FAULT|OUTSIDE)$/.test(row.practice_id))
  throw Error('P96_SYN_ONLY_ID');
 if(!Number.isSafeInteger(row.version)||row.version!==1)
  throw Error('P96_VERSION');
 const id=row.practice_id,op='SYN-P93-CRON-'+id;
 await db.batch([
  db.prepare('UPDATE p93_practices SET enabled=1,version=version+1 WHERE practice_id=? AND enabled=0 AND version=? AND practice_date>=? AND practice_date<=?')
    .bind(id,row.version,today,cutoff),
  db.prepare('INSERT INTO p93_guard(operation_id,changed) VALUES(?,changes() * (1-EXISTS(SELECT 1 FROM p93_ledger WHERE status=? AND ledger_date>(SELECT practice_date FROM p93_practices WHERE practice_id=?))))')
    .bind(op,'confirmed',id),
  db.prepare('INSERT INTO p93_ledger(row_id,practice_id,ledger_date,balance_yen,kind,status) SELECT ?,practice_id,practice_date,1000,?,? FROM p93_practices WHERE practice_id=?')
    .bind('P-'+id,'practice','open',id),
  db.prepare('INSERT INTO p93_audit(operation_id,practice_id,mode,actor) VALUES(?,?,?,?)')
    .bind(op,id,'auto','SYN-P96-SCHEDULER'),
  db.prepare('DELETE FROM p93_guard WHERE operation_id=?').bind(op)
 ]);
}
export async function runTrustedScheduled(event,env){
 const db=requireDb(env);
 if(!Number.isFinite(event?.scheduledTime)||event.cron!=='* * * * *')
  throw Error('P96_GENUINE_CLOUD_CRON_REQUIRED');
 const scheduledTime=event.scheduledTime;
 const today=jstDay(scheduledTime),cutoff=monthEnd(today);
 const heartbeat='SYN-P93-CRON-HEARTBEAT-'+String(Math.floor(scheduledTime/60000));
 await db.prepare('INSERT OR IGNORE INTO p93_audit(operation_id,practice_id,mode,actor) VALUES(?,?,?,?)')
  .bind(heartbeat,'SYN-P93-SCHEDULED-EVENT','auto','SYN-P96-SCHEDULER').run();
 const {results}=await db.prepare(
  'SELECT practice_id,version FROM p93_practices WHERE enabled=0 AND practice_date>=? AND practice_date<=? ORDER BY practice_date,practice_id LIMIT 30'
 ).bind(today,cutoff).all();
 for(const row of results){
  if(row.practice_id==='SYN-P93-P96-RACE'){
   // Real Worker D1Database.batch(), 8 independent native contenders.
   const attempts=await Promise.allSettled(Array.from({length:8},()=>publish(db,row,today,cutoff)));
   const won=attempts.filter(a=>a.status==='fulfilled').length;
   if(won===1){
    await db.prepare('INSERT OR IGNORE INTO p96_race_probe(probe_id,winners,attempts) VALUES(?,?,?)')
     .bind('SYN-P96-RACE',won,8).run();
   } else if(won!==0){
    throw Error('P96_NATIVE_CAS_WINNER_COUNT');
   }
  }else{
   try{await publish(db,row,today,cutoff);}
   catch{
    // Intentional blocked-later-confirmed and audit-trigger rollback rows
    // must remain disabled with NO partial ledger/audit. Host verifies.
   }
  }
 }
 return {syntheticOnly:true,realScheduledTime:scheduledTime};
}
export default {
 async scheduled(event,env,ctx){ctx.waitUntil(runTrustedScheduled(event,env));},
 async fetch(){
  return new Response('fixture_disabled',{status:503,headers:{
   'cache-control':'no-store',
   'x-zs-phase96-disposable':P96_MARKER
  }});
 }
};
