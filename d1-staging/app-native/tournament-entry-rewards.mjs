/** Candidate. Separate entry rewards; existing duty/finance reconciliation unchanged. */
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const fail=code=>{throw Object.assign(Error(code),{code});};
const checked=r=>{if(!Array.isArray(r)||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('result_unknown');return r;};
const instant=now=>{if(!(now instanceof Date)||!Number.isFinite(now.getTime()))fail('invalid_input');return now.toISOString();};
// Explicit, environment-specific activation boundary. Never default to the
// current invocation or program epoch: that would replay previously elapsed
// events or silently move the boundary after a pause/redeployment.
// Keep this module ESM-only for the existing initialization package graph.
// The stage release policy has the same strict canonical ISO validation.
export function entryRewardActivationAt(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))return null;
 const d=new Date(value);return Number.isFinite(d.getTime())&&d.toISOString()===value?value:null;
}
const end="strftime('%Y-%m-%dT%H:%M:%fZ',s.event_date||' 00:00:00','+1 day','-9 hours')";
const eligible=`EXISTS(SELECT 1 FROM app_smash_ticket_program g JOIN app_smash_program_epoch e USING(singleton_key) WHERE g.singleton_key='smash' AND g.state='active' AND e.activated_at<=${end}) AND COALESCE((SELECT h.eligible FROM app_smash_eligibility_events h WHERE h.member_id=p.member_id AND h.at_raw<=${end} ORDER BY h.at_raw DESC,h.revision DESC LIMIT 1),0)=1`;
const candidates=`SELECT t.tournament_id,p.member_id,a.application_id,a.version,${end} AS ended_at,ROW_NUMBER() OVER(PARTITION BY t.tournament_id,p.member_id ORDER BY ${end},a.application_id) AS choice FROM app_entry_players p JOIN app_entry_applications a ON a.application_id=p.application_id AND a.tournament_id=p.tournament_id JOIN app_entry_tournaments t ON t.tournament_id=a.tournament_id JOIN app_entry_application_schedule s ON s.application_id=a.application_id JOIN members m ON m.member_id=p.member_id AND m.active=1 WHERE a.status='approved' AND t.published=1 AND ${end}<=? AND ${end}>=? AND ${eligible} AND NOT EXISTS(SELECT 1 FROM app_entry_reward_receipts r WHERE r.tournament_id=t.tournament_id AND r.member_id=p.member_id) AND NOT EXISTS(SELECT 1 FROM withdrawal_history w WHERE w.member_id=p.member_id AND w.state='completed')`;
// Pick one eligible, elapsed application before the batch LIMIT. The earliest
// eligible date (then stable application ID) is the grant evidence.
const selection=`SELECT tournament_id,member_id,application_id,version,ended_at FROM (${candidates}) WHERE choice=1 ORDER BY ended_at,tournament_id,member_id LIMIT 40`;
// Every grant is a single atomic receipt+journal batch. The primary key is the
// tournament and internal member, regardless of later category or application edits.
export async function settleEntryRewards(db,now=new Date(),activationAt){
 const at=instant(now),from=entryRewardActivationAt(activationAt);
 if(!from)fail('invalid_input');
 if(at<from)return {granted:0,mayHaveMore:false};
 const run=crypto.randomUUID();
 const guard=q(db,"SELECT CASE WHEN EXISTS(SELECT 1 FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation>=2) THEN 1 ELSE json_extract('ENTRY_REWARD_SETUP','$.ok') END AS authorized");
 const add=q(db,`INSERT INTO app_entry_reward_receipts(tournament_id,member_id,application_id,application_version,ended_at,awarded_at,run_id) SELECT s.*,?,? FROM (${selection}) s`,at,run,at,from);
 const journal=q(db,"INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) SELECT 'SMASH-ENTRY:'||tournament_id,member_id,'tournament_entry',tournament_id,5,awarded_at FROM app_entry_reward_receipts WHERE run_id=?",run);
 const proof=q(db,"SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM app_entry_reward_receipts r WHERE r.run_id=? AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.operation_id='SMASH-ENTRY:'||r.tournament_id AND j.member_id=r.member_id AND j.kind='tournament_entry' AND j.source_id=r.tournament_id AND j.delta=5 AND j.at_raw=r.awarded_at)) THEN 1 ELSE json_extract('ENTRY_REWARD_PROOF','$.ok') END AS authorized",run);
 let rs;try{rs=checked(await db.batch([guard,add,journal,proof,q(db,'SELECT COUNT(*) AS n FROM app_entry_reward_receipts WHERE run_id=?',run)]));}catch{fail('result_unknown');}
 const n=rs[4]?.results?.[0]?.n;if(rs.length!==5||rs[0].results[0]?.authorized!==1||rs[3].results[0]?.authorized!==1||!Number.isInteger(n)||n<0||n>40)fail('result_unknown');return {granted:n,mayHaveMore:n===40};
}
// Titles are independent of gacha eligibility. Count canonical known disciplines,
// not free-text category names or arbitrary rank variants. External identities
// cannot be safely deduplicated. Former members are excluded from peer counts.
const discipline=`CASE WHEN c.player_count=1 THEN 'singles' WHEN c.player_count=2 AND c.gender_rule='mixed_pair' THEN 'mixed' WHEN c.player_count=2 AND (c.rank_kind='doubles' OR c.gender_rule IN ('male','female')) THEN 'doubles' WHEN c.player_count=3 AND c.gender_rule IN ('trio_2m1f','trio_1m2f') THEN 'trio' WHEN c.player_count>=4 THEN 'team' ELSE NULL END`;
// Exact rank evidence is the elapsed application's final/approved rank, never
// a personal rank assignment. Unknown gender/category remains unclassified.
const entryType=`CASE WHEN c.player_count=1 AND c.gender_rule='male' THEN 'MS' WHEN c.player_count=1 AND c.gender_rule='female' THEN 'WS' WHEN c.player_count=2 AND c.gender_rule='male' THEN 'MD' WHEN c.player_count=2 AND c.gender_rule='female' THEN 'WD' WHEN c.player_count=2 AND c.gender_rule='mixed_pair' THEN 'MIX' WHEN c.player_count=3 AND c.gender_rule IN ('trio_2m1f','trio_1m2f') THEN 'TD' WHEN c.player_count>=4 THEN 'TEAM' ELSE NULL END`;
const entryMetrics=['entryEvents','entryPartners','entryDisciplines','entryBoth','entrySingles','entryDoubles',...['D','S'].flatMap(k=>[1,2,3,4,5].map(n=>'entryRank'+n+k)),...['MS','WS','MD','WD','MIX','TD','TEAM'].map(k=>'entryType'+k)];
export const entryTitleGroups=[
 ['大会','entryEvents','回',[['大会デビュー',1],['大会の挑戦者',3],['大会チャレンジャー',5],['トーナメントプレイヤー',10],['トーナメントファイター',20],['大会マスター',30],['大会の鉄人',40],['大会の常連',50]]],
 ['大会','entryPartners','人',[['多彩なパートナー',5],['トーナメントパートナー',10]]],
 ['大会','entryDisciplines','種目',[['オールラウンダー',3]]],
 ['大会','entryBoth','種目',[['マルチプレイヤー',2]]],
 ['大会','entryDoubles','大会',[['ダブルススペシャリスト',10]]],
 ['大会','entrySingles','大会',[['シングルススペシャリスト',10]]],
 ...['D','S'].flatMap(k=>[1,2,3,4,5].map(n=>['大会','entryRank'+n+k,'回',[[n+k+'プレイヤー',1]]])),
 ...['MS','WS','MD','WD','MIX','TD','TEAM'].map(k=>['大会','entryType'+k,'回',[[k+'エントリー',1]]])
];
const rankFields=['D','S'].flatMap(k=>[1,2,3,4,5].map(n=>"COUNT(DISTINCT CASE WHEN rank_kind='"+(k==='D'?'doubles':'singles')+"' AND discipline='"+(k==='D'?'doubles':'singles')+"' AND rank='"+n+"部' THEN tournament_id END) AS entryRank"+n+k));
const typeFields=['MS','WS','MD','WD','MIX','TD','TEAM'].map(k=>"COUNT(DISTINCT CASE WHEN entry_type='"+k+"' THEN tournament_id END) AS entryType"+k);
export async function readEntryTitleSummary(db,memberId,now=new Date()){
 const at=instant(now);if(typeof memberId!=='string'||!memberId)fail('invalid_input');
 // Single grouped scan; never repeat the history query for every member/title.
 // Only the requesting member's metrics and anonymous active-member counts leave this function.
 const sql=`WITH own AS MATERIALIZED (SELECT p.member_id,a.application_id,t.tournament_id,${discipline} AS discipline,${entryType} AS entry_type,c.rank_kind,COALESCE(a.final_rank,a.approved_rank) AS rank FROM app_entry_players p JOIN app_entry_applications a ON a.application_id=p.application_id AND a.tournament_id=p.tournament_id JOIN app_entry_tournaments t ON t.tournament_id=a.tournament_id JOIN app_entry_categories c ON c.tournament_id=a.tournament_id AND c.category_id=a.category_id JOIN app_entry_application_schedule s ON s.application_id=a.application_id JOIN members m ON m.member_id=p.member_id AND m.active=1 WHERE a.status='approved' AND t.published=1 AND ${end}<=? AND NOT EXISTS(SELECT 1 FROM app_entry_tournament_operations deleted WHERE deleted.tournament_id=t.tournament_id AND json_extract(deleted.after_json,'$.deleted')=1)), stats AS (SELECT member_id,COUNT(DISTINCT tournament_id) AS entryEvents,COUNT(DISTINCT discipline) AS entryDisciplines,COUNT(DISTINCT CASE WHEN discipline IN ('singles','doubles') THEN discipline END) AS entryBoth,COUNT(DISTINCT CASE WHEN discipline='singles' THEN tournament_id END) AS entrySingles,COUNT(DISTINCT CASE WHEN discipline='doubles' THEN tournament_id END) AS entryDoubles,${[...rankFields,...typeFields].join(',')} FROM own GROUP BY member_id), partners AS (SELECT o.member_id,COUNT(DISTINCT p.member_id) AS entryPartners FROM own o JOIN app_entry_players p ON p.application_id=o.application_id AND p.tournament_id=o.tournament_id JOIN members m ON m.member_id=p.member_id AND m.active=1 WHERE p.member_id<>o.member_id GROUP BY o.member_id) SELECT m.member_id,${entryMetrics.map(k=>'COALESCE('+ (k==='entryPartners'?'p':'s')+'.'+k+',0) AS '+k).join(',')} FROM members m LEFT JOIN stats s USING(member_id) LEFT JOIN partners p USING(member_id) WHERE m.active=1 ORDER BY m.member_id LIMIT 1001`;
 const r=checked(await db.batch([q(db,sql,at)])),rows=r[0]?.results;
 if(r.length!==1||!Array.isArray(rows)||rows.length>1000||new Set(rows.map(x=>x.member_id)).size!==rows.length||rows.some(x=>typeof x.member_id!=='string'||entryMetrics.some(k=>!Number.isSafeInteger(x[k])||x[k]<0)))fail('unavailable');
 const own=rows.find(x=>x.member_id===memberId);if(!own)fail('forbidden');
 const metrics=Object.fromEntries(entryMetrics.map(k=>[k,own[k]])),earnedMembers={};
 for(const [,metric,,items] of entryTitleGroups)for(const [,threshold] of items)earnedMembers[metric+'-'+threshold]=rows.filter(x=>x[metric]>=threshold).length;
 return {metrics,earnedMembers};
}
export async function readEntryTitleMetrics(db,memberId,now=new Date()){
 return (await readEntryTitleSummary(db,memberId,now)).metrics;
}
