// PHASE93_NEW_DISPOSABLE_WORKER_ONLY_20261123
// This Worker is NOT deployed, imported or bound to ANY existing service.
// Future deployment requires a separately approved NEW Worker create+DELETE
// credential and deletion verification. No OIDC, LINE, real member, live API.
const MARKER='P93_NEW_DISPOSABLE_ONLY';
function fail(code){throw Error(code);}
export function jstDay(ms){
 if(!Number.isFinite(ms))fail('P93_INSTANT_INVALID');
 const parts=new Intl.DateTimeFormat('en-GB',{
  timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit'
 }).formatToParts(new Date(ms));
 const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));
 return p.year+'-'+p.month+'-'+p.day;
}
export function monthEnd(today){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(today))fail('P93_DAY_INVALID');
 const y=Number(today.slice(0,4)),m=Number(today.slice(5,7));
 const d=Number(today.slice(8,10));
 if(new Date(Date.UTC(y,m-1,d)).toISOString().slice(0,10)!==today)
  fail('P93_DAY_INVALID');
 const endMonth=m+(d>=25?1:0);
 return new Date(Date.UTC(y,endMonth,0)).toISOString().slice(0,10);
}
function dbGuard(env){
 if(env?.P93_NEW_DISPOSABLE_ONLY!==MARKER||!env.P93_EPHEMERAL_DB||
    typeof env.P93_EPHEMERAL_DB.prepare!=='function'||
    typeof env.P93_EPHEMERAL_DB.batch!=='function')
   fail('P93_EPHEMERAL_BINDING_REQUIRED');
 return env.P93_EPHEMERAL_DB;
}
async function publish(db,row,today,cutoff){
 if(!/^SYN-P93-[A-Z0-9-]+$/.test(row.practice_id))
  fail('P93_SYNTHETIC_ONLY');
 if(!Number.isSafeInteger(row.version)||row.version<0)
  fail('P93_VERSION_INVALID');
 const id=row.practice_id;
 const operation='SYN-P93-CRON-'+id;
 // Atomically CAS date, create exactly one P-ledger and one audit; the
 // ephemeral p93_guard's check enforces 1 winner per operation.
 // A later CONFIRMED finance row blocks backdating, preserving balance.
 const statement=[
  db.prepare('UPDATE p93_practices SET enabled=1,version=version+1 WHERE practice_id=? AND enabled=0 AND version=? AND practice_date>=? AND practice_date<=?').bind(
   id,row.version,today,cutoff),
  db.prepare('INSERT INTO p93_guard(operation_id,changed) VALUES(?,changes() * (1-EXISTS(SELECT 1 FROM p93_ledger WHERE status=? AND ledger_date>(SELECT practice_date FROM p93_practices WHERE practice_id=?))))').bind(
   operation,'confirmed',id),
  db.prepare('INSERT INTO p93_ledger(row_id,practice_id,ledger_date,balance_yen,kind,status) SELECT ?,practice_id,practice_date,1000,?,? FROM p93_practices WHERE practice_id=?').bind(
   'P-'+id,'practice','open',id),
  db.prepare('INSERT INTO p93_audit(operation_id,practice_id,mode,actor) VALUES(?,?,?,?)').bind(
   operation,id,'auto','SYN-P93-SCHEDULER'),
  db.prepare('DELETE FROM p93_guard WHERE operation_id=?').bind(operation)
 ];
 await db.batch(statement);
}
export async function runTrustedScheduled(event,env){
 const db=dbGuard(env);
 // Cloudflare's scheduled() handler supplies the event. Never accept an
 // HTTP request field as the actual time or as an internal scheduler actor.
 if(typeof event?.scheduledTime!=='number'||!Number.isFinite(event.scheduledTime))
  fail('P93_TRUSTED_CRON_TIME_REQUIRED');
 const ms=event.scheduledTime;
 const today=jstDay(ms),cutoff=monthEnd(today);
 // A persistent heartbeat allows verifying an *actual Cloudflare Cron*
 // occurred, as distinct from a synthetic HTTP or local simulation.
 const heartbeat='SYN-P93-CRON-HEARTBEAT-'+String(Math.floor(ms/60000));
 await db.prepare('INSERT OR IGNORE INTO p93_audit(operation_id,practice_id,mode,actor) VALUES(?,?,?,?)')
  .bind(heartbeat,'SYN-P93-SCHEDULED-EVENT','auto','SYN-P93-SCHEDULER').run();
 const {results}=await db.prepare(
  'SELECT practice_id,version FROM p93_practices WHERE enabled=0 AND practice_date>=? AND practice_date<=? ORDER BY practice_date,practice_id LIMIT 30'
 ).bind(today,cutoff).all();
 let succeeded=0,blocked=0;
 for(const row of results){
  try{await publish(db,row,today,cutoff);succeeded++}
  catch{blocked++} // per-date failure is fail-closed and leaves date unpublished
 }
 return {syntheticOnly:true,considered:results.length,succeeded,blocked};
}
export default {
 async scheduled(event,env,ctx){
  ctx.waitUntil(runTrustedScheduled(event,env));
 },
 async fetch(){
  // No public HTTP control route or backdoor, not even with fake admin flags.
  // The only allowed entry for the future native proof is Cloudflare Cron.
  return new Response('fixture_disabled',{status:503,
   headers:{'cache-control':'no-store','x-p93-disposable':MARKER}});
 }
};
