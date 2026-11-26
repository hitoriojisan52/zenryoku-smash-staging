/** Bounded, source-idempotent reward settlement, separate from existing
 * financial writes. All credit originates in a confirmed live D1 snapshot.
 * This candidate is not mounted. The caller must use the existing session fence.
 */
import {assertMySmashAccess,scopedMySmashDb} from './my-smash-read.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const fail=code=>{throw Object.assign(Error(code),{code});};
const end="strftime('%Y-%m-%dT%H:%M:%fZ',p.practice_date||' '||p.end_time,'-9 hours')";
const ledger="l.row_id='P-'||p.practice_id AND l.practice_id=p.practice_id AND l.kind='practice' AND l.ledger_date=p.practice_date AND l.publish_operation_id=p.confirm_operation_id AND l.status='confirmed'";
const base="p.enabled=1 AND a.attending=1 AND y.completed=1 AND "+end+"<=? AND EXISTS(SELECT 1 FROM app_smash_ticket_program t JOIN app_smash_program_epoch e ON e.singleton_key=t.singleton_key WHERE t.singleton_key='smash' AND t.state='active' AND e.activated_at IS NOT NULL AND e.activated_at<="+end+")";
const eligible="COALESCE((SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=h.member_id AND w.state='completed' AND (w.withdrawn_at_raw IS NULL OR w.withdrawn_at_raw>=h.at_raw)) THEN h.eligible ELSE 0 END FROM app_smash_eligibility_events h WHERE h.member_id=? AND h.at_raw<="+end+" ORDER BY h.at_raw DESC,h.revision DESC LIMIT 1),0)=1";
const practiceRows="SELECT p.practice_id AS source_id,a.category,p.practice_date AS date FROM attendances a JOIN practices p ON p.practice_id=a.practice_id JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id JOIN ledger_rows l ON "+ledger+" WHERE a.participant_id=? AND a.category IN ('member','student','duty','shuttle') AND "+base+" AND "+eligible+" AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.member_id=a.participant_id AND j.kind='practice' AND j.source_id=p.practice_id) ORDER BY p.practice_date,p.practice_id LIMIT 10";
const visitorRows="SELECT DISTINCT json_array(p.practice_id,a.participant_id) AS source_id FROM visitor_requests v JOIN practices p ON p.practice_id=v.practice_id JOIN attendances a ON a.practice_id=v.practice_id AND a.participant_id=v.participant_id JOIN payments y ON y.practice_id=a.practice_id AND y.participant_id=a.participant_id JOIN ledger_rows l ON "+ledger+" WHERE v.requested_by_member_id=? AND v.status='approved' AND a.category='visitor' AND a.registered_by_member_id=v.requested_by_member_id AND "+base+" AND "+eligible+" AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.member_id=v.requested_by_member_id AND j.kind='visitor' AND j.source_id=json_array(p.practice_id,a.participant_id)) ORDER BY source_id LIMIT 20";
const insertPractice="WITH candidates AS ("+practiceRows+"), ranked AS (SELECT source_id,category,(SELECT COUNT(*) FROM app_smash_ticket_journal WHERE member_id=? AND kind='practice')+ROW_NUMBER() OVER(ORDER BY date,source_id) AS ordinal FROM candidates), grants AS (SELECT source_id,'practice' AS kind,3 AS delta FROM ranked UNION ALL SELECT source_id,'duty',2 FROM ranked WHERE category='duty' UNION ALL SELECT source_id,'shuttle',2 FROM ranked WHERE category='shuttle' UNION ALL SELECT source_id,'practice_bonus',3 FROM ranked WHERE ordinal%5=0) INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) SELECT 'SMASH-PRACTICE-'||source_id,?,kind,source_id,delta,? FROM grants";
const insertVisitor="WITH candidates AS ("+visitorRows+") INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) SELECT 'SMASH-VISITOR-'||source_id,?,'visitor',source_id,3,? FROM candidates";
export async function settleMySmashRewards({db:raw,session:s,body,now=new Date()}){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length)fail('invalid_input');
 await assertMySmashAccess(raw,s);const db=scopedMySmashDb(raw,s),id=s.memberBinding,at=now.toISOString();
 const guard=q(db,"SELECT CASE WHEN EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) THEN 1 ELSE json_extract('SMASH_REWARD_GUARD','$.ok') END AS authorized");
 let r;try{
  r=await db.batch([guard,q(db,insertPractice,id,at,id,id,id,at),q(db,'SELECT changes() AS n'),q(db,insertVisitor,id,at,id,id,at),q(db,'SELECT changes() AS n'),q(db,"SELECT COALESCE(SUM(delta),0) AS balance,COALESCE(SUM(kind='practice'),0) AS eligiblePractices FROM app_smash_ticket_journal WHERE member_id=?",id)]);
 }catch{fail('result_unknown');}
 if(!Array.isArray(r)||r.length!==6||r.some(x=>x?.success!==true)||r[0].results?.[0]?.authorized!==1)fail('result_unknown');
 const p=r[2].results?.[0]?.n,v=r[4].results?.[0]?.n,total=r[5].results?.[0];
 if(!Number.isSafeInteger(p)||p<0||!Number.isSafeInteger(v)||v<0||!Number.isSafeInteger(total?.balance)||!Number.isSafeInteger(total?.eligiblePractices))fail('result_unknown');
 return {balance:total.balance,eligiblePractices:total.eligiblePractices,practiceJournalEntries:p,visitorJournalEntries:v,mayHaveMore:p>=10||v>=20};
}
