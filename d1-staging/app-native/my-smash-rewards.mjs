/** Source-based reward reconciliation, bounded and atomic. Existing journal
 * entries stay immutable. Open accounts retain prior awards; a confirmed
 * replacement or completed, audited schedule deletion is required to correct.
 * The caller supplies the session/publication-fenced D1 adapter. */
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
const bonusDiff="(SELECT ("+mySmashEligibleCountSql+"/5)*3-"+bonusNet+" FROM app_smash_ticket_journal WHERE member_id="+id+")";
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
