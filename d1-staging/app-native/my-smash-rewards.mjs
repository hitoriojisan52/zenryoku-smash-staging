/** Source-based reward reconciliation, bounded and atomic. Existing journal
 * entries stay immutable. Open accounts retain prior awards; a confirmed
 * replacement or completed, audited schedule deletion is required to correct.
 * The caller supplies the session/publication-fenced D1 adapter. */
import {practiceBonusEverySql} from './my-smash-bonus-rule.mjs';
import {assertMySmashAccess,scopedMySmashDb} from './my-smash-read.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const fail=code=>{throw Object.assign(Error(code),{code});};
const end="strftime('%Y-%m-%dT%H:%M:%fZ',p.practice_date||' '||p.end_time,'-9 hours')";
const anchor="l.row_id='P-'||p.practice_id AND l.practice_id=p.practice_id AND l.kind='practice' AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id";
const active="EXISTS(SELECT 1 FROM app_smash_ticket_program t JOIN app_smash_program_epoch e USING(singleton_key) WHERE t.singleton_key='smash' AND t.state='active' AND e.activated_at IS NOT NULL)";
const at="(SELECT at_raw FROM params)",id="(SELECT member_id FROM params)";
const eligible="COALESCE((SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=h.member_id AND w.state='completed' AND (w.withdrawn_at_raw IS NULL OR w.withdrawn_at_raw BETWEEN h.at_raw AND "+end+")) THEN h.eligible ELSE 0 END FROM app_smash_eligibility_events h WHERE h.member_id="+id+" AND h.at_raw<="+end+" ORDER BY h.at_raw DESC,h.revision DESC LIMIT 1),0)=1";
const base="p.enabled=1 AND l.status='confirmed' AND a.attending=1 AND y.completed=1 AND "+end+"<="+at+" AND "+active+" AND EXISTS(SELECT 1 FROM app_smash_program_epoch e WHERE e.singleton_key='smash' AND e.activated_at<="+end+") AND "+eligible;
const kinds="'practice','duty','shuttle','visitor','practice_adjust','duty_adjust','shuttle_adjust','visitor_adjust'";
export const mySmashEligibleCountSql="COALESCE(SUM(CASE WHEN kind IN ('practice','practice_adjust') THEN delta ELSE 0 END),0)/3";
const cte="WITH params(member_id,at_raw) AS (VALUES(?,?)), "+
 "p_eligible AS (SELECT p.practice_id,a.category FROM attendances a JOIN practices p USING(practice_id) JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id JOIN ledger_rows l ON "+anchor+" WHERE a.participant_id="+id+" AND a.category IN ('member','student','duty','shuttle') AND "+base+"), "+
 "v_eligible AS (SELECT DISTINCT json_array(p.practice_id,a.participant_id) AS source_id,p.practice_id FROM visitor_requests v JOIN practices p ON p.practice_id=v.practice_id JOIN attendances a ON a.practice_id=v.practice_id AND a.participant_id=v.participant_id JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id JOIN ledger_rows l ON "+anchor+" WHERE v.requested_by_member_id="+id+" AND v.status='approved' AND a.category='visitor' AND a.registered_by_member_id=v.requested_by_member_id AND "+base+"), "+
 "desired AS (SELECT practice_id AS source_id,practice_id,'practice' AS kind,3 AS amount FROM p_eligible UNION ALL SELECT practice_id,practice_id,'duty',2 FROM p_eligible WHERE category='duty' UNION ALL SELECT practice_id,practice_id,'shuttle',2 FROM p_eligible WHERE category='shuttle' UNION ALL SELECT source_id,practice_id,'visitor',3 FROM v_eligible), "+
 "prior AS (SELECT source_id,CASE WHEN kind LIKE '%_adjust' THEN substr(kind,1,length(kind)-7) ELSE kind END AS reward_kind, SUM(delta) AS net,COUNT(*) AS entries FROM app_smash_ticket_journal WHERE member_id="+id+" AND kind IN ("+kinds+") GROUP BY source_id,reward_kind), "+
 "prior_sources AS (SELECT *,CASE WHEN reward_kind='visitor' THEN CASE WHEN json_valid(source_id) THEN json_extract(source_id,'$[0]') ELSE NULL END ELSE source_id END AS practice_id FROM prior), "+
 "sources AS (SELECT source_id,practice_id,kind FROM desired UNION SELECT source_id,practice_id,reward_kind FROM prior_sources), "+
 // A completed archive must match the immutable audit and contain all chunks.
 "states AS (SELECT s.*,CASE WHEN p.practice_id IS NOT NULL AND p.enabled=1 AND l.status='confirmed' THEN 'final' WHEN p.practice_id IS NOT NULL AND p.enabled=1 AND l.status='open' THEN 'open' WHEN p.practice_id IS NULL AND EXISTS(SELECT 1 FROM practice_delete_archive_chunks a JOIN operation_audit o ON o.operation_id=a.operation_id AND o.operation='schedule.delete' AND o.target_id=a.practice_id AND o.actor_member_id=a.archived_by_member_id AND o.timestamp_raw=a.archived_at_raw WHERE a.practice_id=s.practice_id AND a.chunk_index=1 AND a.status='completed' AND json_extract(o.result_json,'$.response.archived')=1 AND a.chunk_count=(SELECT COUNT(*) FROM practice_delete_archive_chunks x WHERE x.operation_id=a.operation_id AND x.practice_id=a.practice_id AND x.status='completed' AND x.chunk_count=a.chunk_count AND x.chunk_index BETWEEN 1 AND a.chunk_count)) THEN 'deleted' ELSE 'unknown' END AS state FROM sources s LEFT JOIN practices p ON p.practice_id=s.practice_id LEFT JOIN ledger_rows l ON "+anchor+"), "+
 "diff AS (SELECT s.source_id,s.practice_id,s.kind,COALESCE(d.amount,0)-COALESCE(j.net,0) AS delta,COALESCE(j.entries,0) AS entries FROM states s LEFT JOIN desired d ON d.source_id=s.source_id AND d.kind=s.kind LEFT JOIN prior_sources j ON j.source_id=s.source_id AND j.reward_kind=s.kind WHERE s.state IN ('final','deleted') AND "+active+" AND COALESCE(d.amount,0)<>COALESCE(j.net,0)), "+
 "selected AS (SELECT * FROM diff ORDER BY CASE WHEN delta<0 THEN 0 ELSE 1 END,practice_id,source_id,kind LIMIT 40) ";
const unknown="EXISTS(SELECT 1 FROM states WHERE state='unknown')";
const bonusNet="COALESCE(SUM(CASE WHEN kind IN ('practice_bonus','practice_bonus_adjust') THEN delta ELSE 0 END),0)";
const bonusDiff="(SELECT ("+mySmashEligibleCountSql+"/"+practiceBonusEverySql(id)+")*3-"+bonusNet+" FROM app_smash_ticket_journal WHERE member_id="+id+")";
const insertRewards=cte+"INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) SELECT ?||':'||source_id,"+id+",CASE WHEN entries=0 THEN kind ELSE kind||'_adjust' END,source_id,delta,"+at+" FROM selected WHERE NOT "+unknown;
const insertBonus="WITH params(member_id,at_raw) AS (VALUES(?,?)), difference AS (SELECT "+bonusDiff+" AS delta) INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) SELECT ?,"+id+",CASE WHEN EXISTS(SELECT 1 FROM app_smash_ticket_journal WHERE member_id="+id+" AND kind IN ('practice_bonus','practice_bonus_adjust')) THEN 'practice_bonus_adjust' ELSE 'practice_bonus' END,'SMASH-PRACTICE-BONUS',delta,"+at+" FROM difference WHERE delta<>0 AND "+active;
const unsettled=cte+"SELECT CASE WHEN "+unknown+" THEN 2 WHEN "+active+" AND (EXISTS(SELECT 1 FROM diff) OR "+bonusDiff+"<>0) THEN 1 ELSE 0 END AS pending";
export function mySmashRewardPending(db,member,at){return q(db,unsettled,member,at);}
export function mySmashRewardFence(db,member,at){return q(db,cte+"SELECT CASE WHEN NOT "+unknown+" AND NOT EXISTS(SELECT 1 FROM diff) AND "+bonusDiff+"=0 THEN 1 ELSE json_extract('SMASH_REWARD_PENDING','$.ok') END AS authorized",member,at);}
export async function settleMySmashRewards({db:raw,session:s,body,now=new Date()}){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length)fail('invalid_input');
 await assertMySmashAccess(raw,s);const db=scopedMySmashDb(raw,s),id=s.memberBinding,at=now.toISOString(),op='SMASH-RECON-'+crypto.randomUUID();
 const setup=q(db,"SELECT CASE WHEN EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) THEN 1 ELSE json_extract('SMASH_REWARD_GUARD','$.ok') END AS authorized");
 const integrity=q(db,cte+"SELECT CASE WHEN NOT "+unknown+" THEN 1 ELSE json_extract('SMASH_REWARD_SOURCE_UNKNOWN','$.ok') END AS authorized",id,at);
 let r;try{r=await db.batch([setup,integrity,q(db,insertRewards,id,at,op),q(db,'SELECT changes() AS n'),q(db,insertBonus,id,at,op),q(db,'SELECT changes() AS n'),mySmashRewardPending(db,id,at),q(db,"SELECT COALESCE(SUM(delta),0) AS balance,"+mySmashEligibleCountSql+" AS eligiblePractices FROM app_smash_ticket_journal WHERE member_id=?",id)]);}catch{fail('result_unknown');}
 if(!Array.isArray(r)||r.length!==8||r.some(x=>x?.success!==true)||r[0].results?.[0]?.authorized!==1||r[1].results?.[0]?.authorized!==1)fail('result_unknown');
 const entries=r[3].results?.[0]?.n,bonus=r[5].results?.[0]?.n,pending=r[6].results?.[0]?.pending,total=r[7].results?.[0];
 if(!Number.isSafeInteger(entries)||entries<0||!Number.isSafeInteger(bonus)||bonus<0||bonus>1||![0,1].includes(pending)||!Number.isSafeInteger(total?.balance)||!Number.isSafeInteger(total?.eligiblePractices)||total.eligiblePractices<0)fail('result_unknown');
 return {balance:total.balance,eligiblePractices:total.eligiblePractices,journalEntries:entries+bonus,mayHaveMore:pending===1};
}

// These statements are appended AFTER the business audit inside the existing
// session/actor-fenced D1 batch. No publication/LIFF restriction on the business
// actor: the affected members' qualification is computed server-side.
const eventParams="WITH params(practice_id,at_raw,op,mode) AS (VALUES(?,?,?,?)), ";
const ep="(SELECT practice_id FROM params)",eo="(SELECT op FROM params)",em="(SELECT mode FROM params)";
const eventStarted="EXISTS(SELECT 1 FROM app_smash_ticket_program t JOIN app_smash_program_epoch e USING(singleton_key) WHERE t.singleton_key='smash' AND t.state IN ('active','retired') AND e.activated_at IS NOT NULL AND e.activated_at<="+end+")";
const eventEligible=member=>eligible.replaceAll(id,member);
const eventBase="p.enabled=1 AND l.status='confirmed' AND a.attending=1 AND y.completed=1 AND "+end+"<="+at+" AND "+eventStarted;
const eventCte=eventParams+
 "p_eligible AS (SELECT a.participant_id AS member_id,p.practice_id,a.category FROM attendances a JOIN practices p USING(practice_id) JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id JOIN ledger_rows l ON "+anchor+" WHERE p.practice_id="+ep+" AND a.category IN ('member','student','duty','shuttle') AND "+eventBase+" AND "+eventEligible('a.participant_id')+"), "+
 "v_eligible AS (SELECT DISTINCT v.requested_by_member_id AS member_id,json_array(p.practice_id,a.participant_id) AS source_id FROM visitor_requests v JOIN practices p ON p.practice_id=v.practice_id JOIN attendances a ON a.practice_id=v.practice_id AND a.participant_id=v.participant_id JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id JOIN ledger_rows l ON "+anchor+" WHERE p.practice_id="+ep+" AND v.status='approved' AND a.category='visitor' AND a.registered_by_member_id=v.requested_by_member_id AND "+eventBase+" AND "+eventEligible('v.requested_by_member_id')+"), "+
 "desired AS (SELECT member_id,practice_id AS source_id,'practice' AS kind,3 AS amount FROM p_eligible UNION ALL SELECT member_id,practice_id,'duty',2 FROM p_eligible WHERE category='duty' UNION ALL SELECT member_id,practice_id,'shuttle',2 FROM p_eligible WHERE category='shuttle' UNION ALL SELECT member_id,source_id,'visitor',3 FROM v_eligible), "+
 "prior AS (SELECT member_id,source_id,CASE WHEN kind LIKE '%_adjust' THEN substr(kind,1,length(kind)-7) ELSE kind END AS reward_kind,SUM(delta) AS net,COUNT(*) AS entries FROM app_smash_ticket_journal WHERE kind IN ("+kinds+") AND (CASE WHEN kind IN ('visitor','visitor_adjust') THEN CASE WHEN json_valid(source_id) THEN json_extract(source_id,'$[0]') ELSE NULL END ELSE source_id END)="+ep+" GROUP BY member_id,source_id,reward_kind), "+
 "sources AS (SELECT member_id,source_id,kind FROM desired UNION SELECT member_id,source_id,reward_kind FROM prior), "+
 "diff AS (SELECT s.member_id,s.source_id,s.kind,COALESCE(d.amount,0)-COALESCE(j.net,0) AS delta,COALESCE(j.entries,0) AS entries FROM sources s LEFT JOIN desired d USING(member_id,source_id,kind) LEFT JOIN prior j ON j.member_id=s.member_id AND j.source_id=s.source_id AND j.reward_kind=s.kind) ";
const eventProof="(("+em+" IN ('confirm','scheduled') AND EXISTS(SELECT 1 FROM practices p JOIN ledger_rows l ON "+anchor+" JOIN operation_audit o ON o.operation_id="+eo+" AND o.operation='ledger.change' AND o.target_id=l.row_id WHERE p.practice_id="+ep+" AND p.enabled=1 AND l.status='confirmed' AND json_extract(o.result_json,'$.response.action')='confirm' AND json_extract(o.result_json,'$.response.version')=l.version)) OR ("+em+"='delete' AND NOT EXISTS(SELECT 1 FROM practices WHERE practice_id="+ep+") AND EXISTS(SELECT 1 FROM practice_delete_archive_chunks a JOIN operation_audit o ON o.operation_id=a.operation_id AND o.operation='schedule.delete' AND o.target_id=a.practice_id AND o.actor_member_id=a.archived_by_member_id AND o.timestamp_raw=a.archived_at_raw WHERE a.operation_id="+eo+" AND a.practice_id="+ep+" AND a.chunk_index=1 AND a.status='completed' AND json_extract(o.result_json,'$.response.archived')=1 AND a.chunk_count=(SELECT COUNT(*) FROM practice_delete_archive_chunks x WHERE x.operation_id=a.operation_id AND x.practice_id=a.practice_id AND x.status='completed' AND x.chunk_count=a.chunk_count AND x.chunk_index BETWEEN 1 AND a.chunk_count))))";
const eventActive="EXISTS(SELECT 1 FROM app_smash_ticket_program t JOIN app_smash_program_epoch e USING(singleton_key) WHERE t.singleton_key='smash' AND t.state IN ('active','retired') AND e.activated_at IS NOT NULL)";
const eventEnded="("+em+"='delete' OR EXISTS(SELECT 1 FROM practices p WHERE p.practice_id="+ep+" AND "+end+"<="+at+"))";
const eventOp="CASE WHEN "+em+"='scheduled' THEN 'SMASH-DEFERRED:' ELSE 'SMASH-EVENT:' END||"+eo+"||':'";
const positiveDeferred="delta>0 AND "+active+" AND EXISTS(SELECT 1 FROM members m WHERE m.member_id=diff.member_id AND m.active=1)";
const positiveDeferredBonus="delta>0 AND "+active+" AND EXISTS(SELECT 1 FROM members m WHERE m.member_id=totals.member_id AND m.active=1)";
const eventInsert=eventCte+"INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) SELECT "+eventOp+"||source_id,member_id,CASE WHEN entries=0 THEN kind ELSE kind||'_adjust' END,source_id,delta,"+at+" FROM diff WHERE "+eventActive+" AND "+eventEnded+" AND delta<>0 AND (("+em+"='scheduled' AND "+positiveDeferred+") OR ("+em+"<>'scheduled' AND (delta<0 OR ("+active+" AND EXISTS(SELECT 1 FROM members m WHERE m.member_id=diff.member_id AND m.active=1)))))";
const eventBonusCte=
 "affected AS (SELECT DISTINCT member_id FROM app_smash_ticket_journal WHERE kind IN ("+kinds+") AND (CASE WHEN kind IN ('visitor','visitor_adjust') THEN CASE WHEN json_valid(source_id) THEN json_extract(source_id,'$[0]') ELSE NULL END ELSE source_id END)="+ep+"), "+
 "totals AS (SELECT j.member_id,("+mySmashEligibleCountSql+"/"+practiceBonusEverySql("j.member_id")+")*3-"+bonusNet+" AS delta,COALESCE(SUM(kind IN ('practice_bonus','practice_bonus_adjust')),0) AS entries FROM app_smash_ticket_journal j JOIN affected a USING(member_id) GROUP BY j.member_id) ";
const eventBonus=eventParams+eventBonusCte+
 "INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) SELECT "+eventOp+"||'BONUS',member_id,CASE WHEN entries=0 THEN 'practice_bonus' ELSE 'practice_bonus_adjust' END,'SMASH-PRACTICE-BONUS',delta,"+at+" FROM totals WHERE "+eventActive+" AND "+eventEnded+" AND delta<>0 AND (("+em+"='scheduled' AND "+positiveDeferredBonus+" AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.member_id=totals.member_id AND j.operation_id="+eventOp+"||'BONUS')) OR ("+em+"<>'scheduled' AND (delta<0 OR ("+active+" AND EXISTS(SELECT 1 FROM members m WHERE m.member_id=totals.member_id AND m.active=1)))))";
export function practiceRewardEventStatements(db,{practiceId,at:instant,operationId,mode}){
 if(!['confirm','delete'].includes(mode)||typeof practiceId!=='string'||!practiceId||typeof operationId!=='string'||!operationId||typeof instant!=='string')fail('invalid_input');
 const args=[practiceId,instant,operationId,mode];
 return [q(db,eventParams+"proof AS (SELECT "+eventProof+" AS ok) SELECT CASE WHEN ok=1 THEN 1 ELSE json_extract('SMASH_EVENT_PROOF','$.ok') END AS authorized FROM proof",...args),q(db,eventInsert,...args),q(db,eventBonus,...args)];
}

// Bounded, read-before-write reconciliation for a separately approved tick.
// Authorization to call this is provided by the scheduled Worker boundary;
// it is not exposed as a member API or as an ad-hoc historical repair.
const receiptMatch="o.operation='ledger.change' AND o.target_id=l.row_id AND json_extract(o.result_json,'$.response.action')='confirm' AND json_extract(o.result_json,'$.response.version')=l.version";
const candidateLookupSql="SELECT p.practice_id,(SELECT CASE WHEN COUNT(*)=1 THEN MAX(o.operation_id) END FROM operation_audit o WHERE "+receiptMatch+") AS operation_id FROM practices p JOIN ledger_rows l ON "+anchor+" WHERE p.enabled=1 AND l.status='confirmed' AND p.practice_date BETWEEN ? AND ? AND "+end+"<=? AND (? IS NULL OR "+end+">=?) AND "+active+" ORDER BY p.practice_date,p.end_time,p.practice_id LIMIT 17";
const deferredPendingSql=eventCte+", "+eventBonusCte+"SELECT CASE WHEN EXISTS(SELECT 1 FROM diff WHERE "+positiveDeferred+") OR EXISTS(SELECT 1 FROM totals WHERE "+positiveDeferredBonus+" AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.member_id=totals.member_id AND j.operation_id="+eventOp+"||'BONUS')) THEN 1 ELSE 0 END AS pending";
// Shared JST calendar boundary for both scheduled environments and the
// deployment probe. Keep the existing five-minute Cron for other features.
// Two completed calendar days allow the next midnight to reconcile one
// missed daily run; activation and all business proof gates remain intact.
const rewardDayMs=86400000,rewardJstOffsetMs=9*3600000;
const rewardJstDate=ms=>new Date(ms+rewardJstOffsetMs).toISOString().slice(0,10);
export function dailyPracticeRewardWindow(tick){
 if(!Number.isSafeInteger(tick)||!Number.isFinite(new Date(tick).getTime())||(tick+rewardJstOffsetMs)%rewardDayMs!==0)return null;
 return {fromDate:rewardJstDate(tick-2*rewardDayMs),throughDate:rewardJstDate(tick-rewardDayMs)};
}
// Fixed read-only measurement of the exact runtime SQL, with aggregate-only
// outputs. Historical scope is diagnosis, never an authorization to award.
export function practiceRewardReadProbe(now=new Date()){
 const at=now.toISOString(),midnight=Math.floor((now.getTime()+rewardJstOffsetMs)/rewardDayMs)*rewardDayMs-rewardJstOffsetMs;
 const {fromDate,throughDate}=dailyPracticeRewardWindow(midnight),recent=rewardJstDate(midnight-14*rewardDayMs);
 const prefix='WITH candidates AS ('+candidateLookupSql+'), ';
 const sampleParams=prefix+"params(practice_id,at_raw,op,mode) AS (SELECT practice_id,?,operation_id,'scheduled' FROM candidates WHERE operation_id IS NOT NULL ORDER BY (SELECT COUNT(*) FROM attendances a WHERE a.practice_id=candidates.practice_id) DESC,practice_id LIMIT 1), ";
 const sample=deferredPendingSql.replace(eventParams,sampleParams).replace(' AS pending',' AS pending, (SELECT COUNT(*) FROM params) AS sampled');
 return Object.freeze([
  {sql:"SELECT COUNT(*) AS matched FROM zs_app_business_production_guard WHERE marker=? AND auth_only=1",params:['ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1']},
  {sql:"SELECT COUNT(*) AS matched FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2",params:[]},
  {sql:'SELECT COUNT(*) AS candidates,COUNT(operation_id) AS proved FROM ('+candidateLookupSql+')',params:[fromDate,throughDate,at,null,null]},
  {sql:sample,params:[recent,throughDate,at,null,null,at]}
 ]);
}
export async function settleDeferredPracticeRewards(db,{now=new Date(),fromDate,throughDate,notBefore=null}={}){
 const iso=n=>typeof n==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(n)&&Number.isFinite(Date.parse(n))&&new Date(n).toISOString().slice(0,10)===n;
 if(!iso(fromDate)||!iso(throughDate)||throughDate<fromDate||Date.parse(throughDate)-Date.parse(fromDate)>6*86400000)fail('invalid_input');
 const instant=now.toISOString(),jst=new Date(now.getTime()+9*3600000).toISOString().slice(0,10);
 if(throughDate>jst||notBefore!==null&&(typeof notBefore!=='string'||!Number.isFinite(Date.parse(notBefore))||new Date(notBefore).toISOString()!==notBefore||notBefore>instant))fail('invalid_input');
 const lookup=q(db,candidateLookupSql,fromDate,throughDate,instant,notBefore,notBefore);
 const found=await lookup.all();
 if(found?.success!==true||!Array.isArray(found.results)||found.results.length>16)fail('unavailable');
 let settled=0,already=0,missingProof=0;
 for(const record of found.results){
  const {practice_id:practiceId,operation_id:operationId}=record;
  if(typeof practiceId!=='string'||!practiceId)fail('unavailable');
  if(typeof operationId!=='string'||!operationId){missingProof++;continue;}
  const args=[practiceId,instant,operationId,'scheduled'];
  const pending=await q(db,deferredPendingSql,...args).first();
  if(![0,1].includes(pending?.pending))fail('unavailable');
  if(pending.pending===0){already++;continue;}
  // The mutation rechecks setup, canonical confirmation receipt, current
  // eligibility, program status and actual remaining delta in one batch.
  const proof=q(db,eventParams+"proof AS (SELECT "+eventProof+" AND (SELECT COUNT(*) FROM ledger_rows l JOIN operation_audit o ON "+receiptMatch+" WHERE l.row_id='P-'||"+ep+")=1 AND EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2) AS ok) SELECT CASE WHEN ok=1 THEN 1 ELSE json_extract('SMASH_DEFERRED_PROOF','$.ok') END AS authorized FROM proof",...args);
  // The activation boundary is also checked inside the existing atomic
  // write transaction; a schedule edit between lookup and write cannot
  // convert an old practice into an authorized catch-up.
  const onset=notBefore===null?[]:[q(db,"SELECT CASE WHEN EXISTS(SELECT 1 FROM practices p WHERE p.practice_id=? AND "+end+">=?) THEN 1 ELSE json_extract('SMASH_DEFERRED_ONSET','$.ok') END AS authorized",practiceId,notBefore)];
  let result;
  try{
   result=await db.batch([...onset,proof,q(db,eventInsert,...args),q(db,'SELECT changes() AS n'),q(db,eventBonus,...args),q(db,'SELECT changes() AS n')]);
  }catch{fail('result_unknown');}
  if(!Array.isArray(result)||result.length!==5+onset.length||result.some(x=>x?.success!==true)||result[0].results?.[0]?.authorized!==1||result[onset.length].results?.[0]?.authorized!==1)fail('result_unknown');
  const changes=result[2+onset.length].results?.[0]?.n;
  const bonusChanges=result[4+onset.length].results?.[0]?.n;
  if(!Number.isSafeInteger(changes)||changes<0||!Number.isSafeInteger(bonusChanges)||bonusChanges<0)fail('result_unknown');
  if(changes+bonusChanges===0)already++;else settled++;
 }
 return {checked:found.results.length,settled,already,missingProof};
}

