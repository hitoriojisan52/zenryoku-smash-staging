// Bounded reconciliation of already linked registered users. No broadcast,
// bulk/default menu mutation, follower-list enumeration, or extra message use.
import {entryMenuVisible} from './tournament-entry-notice.mjs';
import {PRODUCTION_NORMAL_RUNTIME} from './runtime-identity.mjs';
const q=(db,sql,...v)=>db.prepare(sql).bind(...v);
const subject=s=>typeof s==='string'&&/^U[0-9a-f]{32}$/i.test(s);
// Exclude invalid subjects before the bounded roster selection. Keep the JS
// identity fence below; do not write progress for or auto-link invalid IDs.
const subjectSql="typeof(m.line_user_id)='text' AND length(m.line_user_id)=33 AND length(CAST(m.line_user_id AS BLOB))=33 AND substr(m.line_user_id,1,1) IN ('U','u') AND lower(substr(m.line_user_id,2)) NOT GLOB '*[^0-9a-f]*'";
export const ENTRY_MENU_CRON='*/5 * * * *';
// Private scheduled proof only. Ordinary synchronization never returns this
// identity and a probe may not authorize a later mutation.
export const ENTRY_MENU_IDLE_PROOF=Object.freeze({ok:true,processed:0,failed:0,unlinked:0,changed:0});
export const entryMenuIdleSql=`SELECT s.generation,s.desired,s.lease_until_ms,s.blocked_until_ms,EXISTS(SELECT 1 FROM members m LEFT JOIN app_entry_menu_progress p ON p.member_id=m.member_id AND p.generation=s.generation WHERE m.active=1 AND ${subjectSql} AND (p.member_id IS NULL OR p.status='unknown' AND p.attempts<2)) AS pending FROM app_entry_menu_sync s WHERE singleton_key='entry'`;
export const entryMenuSyncEnabled=env=>env?.APP_NATIVE_TOURNAMENT_ENTRY_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_ENABLED==='true'&&env.APP_NATIVE_TOURNAMENT_ENTRY_MENU_SYNC_ENABLED==='true';
const valid=(r,n)=>{if(!Array.isArray(r)||r.length!==n||r.some(x=>x?.success!==true||!Array.isArray(x.results)))throw Error('ENTRY_MENU_SYNC_DB');return r.map(x=>x.results)};
const batch=async(db,ss)=>valid(await db.batch(ss),ss.length);
const ready="EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)";
const leaseSql="SELECT generation,desired,lease_id,lease_until_ms,blocked_until_ms FROM app_entry_menu_sync WHERE singleton_key='entry'";
const limit=3;
// Share the existing provider stop record across scheduled and event-driven
// REV4 sync. Authorization refusal is not a transient retry opportunity.
export function entryMenuProviderStopUntil(response,now){
 if(!response||!Number.isSafeInteger(now)||now<0)return Number.MAX_SAFE_INTEGER;
 if(response.status===401||response.status===403)return Number.MAX_SAFE_INTEGER;
 const h=response.headers?.get('retry-after');
 if(response.status!==429&&h==null)return 0;
 const until=h&&/^\d+$/.test(h)?now+Number(h)*1000:h?Date.parse(h):NaN;
 return Number.isSafeInteger(until)&&until>now?until:Number.MAX_SAFE_INTEGER;
}
export async function entryMenuProviderAllowed(db,now){
 if(!Number.isSafeInteger(now)||now<0)return false;
 const row=await q(db,"SELECT blocked_until_ms FROM app_entry_menu_sync WHERE singleton_key='entry'").first();
 return Number.isSafeInteger(row?.blocked_until_ms)&&row.blocked_until_ms>=0&&row.blocked_until_ms<=now;
}
export async function recordEntryMenuProviderStop(db,until){
 if(!Number.isSafeInteger(until)||until<=0)throw Error('ENTRY_MENU_SYNC_TIME');
 await batch(db,[q(db,"UPDATE app_entry_menu_sync SET blocked_until_ms=MAX(blocked_until_ms,?) WHERE singleton_key='entry'",until)]);
}
// Scheduler and post-commit callback share this lease. Always read actual link
// through syncMenu before a write, including after an uncertain earlier call.
export async function reconcileEntryMenus({env,clock=()=>new Date(),fetchImpl=fetch,menuReady,issueToken,syncUser,stageCatalogEpoch=null,probeOnly=false}={}){
 if(!entryMenuSyncEnabled(env)||!menuReady?.(env))return probeOnly?null:{ok:true,skipped:true};
 const db=env.APP_NATIVE_BFF_DB,now=clock().getTime();
 if(!Number.isSafeInteger(now)||now<0)throw Error('ENTRY_MENU_SYNC_TIME');
 const mode=Number(await entryMenuVisible(db,new Date(now)));
 // The existing progress generation also names the stage-only catalog epoch.
 // A monotonic reserved range triggers one bounded pass even when tournament
 // visibility is unchanged. Production callers always use the old null path.
 const floor=1000000,reserve=1000000000000;
 // Stage A48 introduces a separate epoch family. Ordinary production keeps
 // the untouched null path, and pre-A48 stage 0/1 retain legacy parity.
 if(stageCatalogEpoch!==null&&!(PRODUCTION_NORMAL_RUNTIME?[0,1]:[0,1,2]).includes(stageCatalogEpoch))throw Error('ENTRY_MENU_SYNC_EPOCH');
 const epochChanged=g=>stageCatalogEpoch!==null&&(!Number.isSafeInteger(g)||(PRODUCTION_NORMAL_RUNTIME?Math.floor(g/floor)%2!==stageCatalogEpoch:g<0||(g>=reserve?Math.floor((g-reserve)/floor)%3!==stageCatalogEpoch:stageCatalogEpoch===2||Math.floor(g/floor)%2!==stageCatalogEpoch)));

 // Idle runs are read-only. Newly registered users are picked up on a later
 // tick even if the global recruitment mode did not change.
 const [idle]=await batch(db,[q(db,entryMenuIdleSql)]);
 const idleMatch=idle[0]?.desired===mode&&!idle[0].pending&&!epochChanged(idle[0].generation);
 if(probeOnly){
  const row=idle[0],nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
  return idleMatch&&idle.length===1&&row.pending===0&&nonnegative(row.generation)&&row.generation>=1&&nonnegative(row.lease_until_ms)&&nonnegative(row.blocked_until_ms)?ENTRY_MENU_IDLE_PROOF:null;
 }
 if(idleMatch)return {ok:true,processed:0,failed:0,unlinked:0,changed:0};
 const lease=crypto.randomUUID();
 // The lease is longer than the bounded external requests; a crashed invocation
 // cannot leave an indefinite lock. Generation changes only on desired-state transitions.
 const epoch=stageCatalogEpoch;
 const ordinary='generation+CASE WHEN desired<>? THEN 1 ELSE 0 END';
 const family=epoch===null?'':`CASE WHEN CAST((generation-${reserve})/${floor} AS INTEGER)%3<>${epoch} THEN ${reserve}+(CAST((generation-${reserve})/${floor} AS INTEGER)+(${epoch}-CAST((generation-${reserve})/${floor} AS INTEGER)%3+3)%3)*${floor} ELSE ${ordinary} END`;
 const generation=epoch===null?ordinary:PRODUCTION_NORMAL_RUNTIME?`CASE WHEN CAST(generation/${floor} AS INTEGER)%2<>? THEN (CAST(generation/${floor} AS INTEGER)+1)*${floor} ELSE ${ordinary} END`:epoch===2?`CASE WHEN generation<${reserve} THEN ${reserve+2*floor} ELSE ${family} END`:`CASE WHEN generation>=${reserve} THEN ${family} WHEN CAST(generation/${floor} AS INTEGER)%2<>${epoch} THEN (CAST(generation/${floor} AS INTEGER)+1)*${floor} ELSE ${ordinary} END`;
 const updateParams=epoch===null||epoch===2?[mode]:PRODUCTION_NORMAL_RUNTIME?[epoch,mode]:[mode,mode];
 const [,rows]=await batch(db,[q(db,`UPDATE app_entry_menu_sync SET generation=${generation},desired=?,lease_id=?,lease_until_ms=? WHERE singleton_key='entry' AND lease_until_ms<=? AND blocked_until_ms<=? AND ${ready}`,...updateParams,mode,lease,now+60000,now,now),q(db,leaseSql)]);
 const job=rows[0];if(job?.lease_id!==lease)return {ok:true,skipped:true};
 let processed=0,failed=0,unlinked=0,changed=0,blockedUntil=0,halt=false;
 const stillCurrent=async()=>{const x=await q(db,leaseSql).first();return x?.lease_id===lease&&x.generation===job.generation&&x.lease_until_ms>clock().getTime()&&Number(await entryMenuVisible(db,clock()))===mode;};
 const deadline=AbortSignal.timeout(18000);
 const bounded=async(url,options={})=>{
  if(halt||deadline.aborted)throw Error('ENTRY_MENU_SYNC_STOP');
  const r=await fetchImpl(url,{...options,signal:options.signal?AbortSignal.any([options.signal,deadline]):deadline});
  const stopUntil=entryMenuProviderStopUntil(r,clock().getTime());if(stopUntil){halt=true;blockedUntil=Math.max(blockedUntil,stopUntil);}
  return r;
 };
 try{
  const [people]=await batch(db,[q(db,`SELECT m.member_id,m.line_user_id FROM members m LEFT JOIN app_entry_menu_progress p ON p.member_id=m.member_id AND p.generation=? WHERE m.active=1 AND ${subjectSql} AND (p.member_id IS NULL OR p.status='unknown' AND p.attempts<2) ORDER BY COALESCE(p.attempts,0),m.member_id LIMIT ?`,job.generation,limit)]);
  if(!people.length)return {ok:true,processed,failed,unlinked,changed};
  if(!await stillCurrent())return {ok:true,changedDuringSync:true};
  const token=await issueToken(env.APP_NATIVE_MESSAGING_CHANNEL_ID,env.APP_NATIVE_MESSAGING_SECRET,bounded);
  for(const p of people){
   if(halt||deadline.aborted||!await stillCurrent())break;
   const sameMember=async()=>!!await q(db,'SELECT 1 AS ok FROM members WHERE member_id=? AND line_user_id=? AND active=1',p.member_id,p.line_user_id).first();
   if(!subject(p.line_user_id)||!await sameMember())continue;
   let result='unknown';
   try{const r=await syncUser(token,db,p.line_user_id,bounded,async()=>{if(!await stillCurrent()||!await sameMember())throw Error('ENTRY_MENU_SYNC_CHANGED');return !!mode});if(['linked','unchanged','unlinked','preserved_unknown'].includes(r))result=r;else if(r==='changed_during_sync')break;}catch{/* Next scheduled attempt re-reads actual link; never blindly repeats a write. */}
   if(!await stillCurrent())break;
   await batch(db,[q(db,`INSERT INTO app_entry_menu_progress(member_id,generation,attempts,status) SELECT ?,?,1,? WHERE EXISTS(SELECT 1 FROM app_entry_menu_sync WHERE singleton_key='entry' AND lease_id=? AND generation=?) AND EXISTS(SELECT 1 FROM members WHERE member_id=? AND line_user_id=? AND active=1) ON CONFLICT(member_id) DO UPDATE SET generation=excluded.generation,attempts=CASE WHEN generation=excluded.generation THEN attempts+1 ELSE 1 END,status=excluded.status`,p.member_id,job.generation,result,lease,job.generation,p.member_id,p.line_user_id)]);
   processed++;if(result==='unknown'||result==='preserved_unknown')failed++;else if(result==='unlinked')unlinked++;else if(result==='linked')changed++;
  }
  return {ok:!halt,processed,failed,unlinked,changed,rateLimited:halt};
 }finally{
  await batch(db,[q(db,"UPDATE app_entry_menu_sync SET lease_id=NULL,lease_until_ms=0,blocked_until_ms=MAX(blocked_until_ms,?) WHERE singleton_key='entry' AND lease_id=?",blockedUntil,lease)]);
 }
}
