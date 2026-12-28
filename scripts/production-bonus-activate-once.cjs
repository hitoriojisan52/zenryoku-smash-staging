'use strict';
// #1267: fixed, positive-only 5-member migration. All writes and witnesses
// are one D1 transaction. The precondition is the prior successful correction
// aggregate, not a fresh unbounded read or caller-selected member list.
const {createHmac}=require('node:crypto');
const {previewSql}=require('./production-practice-reward-recovery-candidate.cjs');
const {EXPECTED:prior}=require('./production-practice-reward-recovery-execute-once.cjs');
const {bonusV3GlobalSql,bonusV3MemberSql,bonusV3GlobalId:OP,bonusV3MemberPrefix:PREFIX,practiceBonusEverySql}=require('../d1-staging/app-native/my-smash-bonus-rule.mjs');
const ACTOR='SYSTEM-PROD-BONUS-V3',MAX_READ=1000000,MAX_WRITE=1000;
const EXPECTED=Object.freeze({...prior,blocked:0,pending:5,zero:43,eligibleBlocked:0,tickets:15,maxDelta:3,rewardDiff:0,reasonUnion:0,normalEntries:0,correctionEntries:0,normalAdd:0});
const fail=()=>{throw Error('PROD_BONUS_ACTIVATION_RESULT_UNKNOWN_NO_RETRY')};
const eligible="m.active=1 AND sp.consent='accepted' AND sp.owner_enabled=1 AND sp.developer_stopped=0";
const net="SELECT member_id,COALESCE(SUM(CASE WHEN kind IN ('practice','practice_adjust') THEN delta ELSE 0 END),0) AS p,COALESCE(SUM(CASE WHEN kind IN ('practice_bonus','practice_bonus_adjust') THEN delta ELSE 0 END),0) AS b FROM app_smash_ticket_journal GROUP BY member_id";
const cohort="WITH n AS MATERIALIZED ("+net+"), eligible AS MATERIALIZED (SELECT m.member_id,COALESCE(n.p,0) AS p,COALESCE(n.b,0) AS b FROM members m JOIN app_smash_profiles sp USING(member_id) LEFT JOIN n USING(member_id) WHERE "+eligible+"), pending AS MATERIALIZED (SELECT *, (p/9)*3-b AS delta, ROW_NUMBER() OVER(ORDER BY member_id) AS seq FROM eligible WHERE (p/9)*3>b) ";
const versionFence="(SELECT COUNT(*) FROM app_smash_admin_control a WHERE a.singleton_key='smash' AND a.version=1+(SELECT COUNT(*) FROM app_smash_admin_operations o WHERE COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0))=1";
const actorFence="NOT EXISTS(SELECT 1 FROM members WHERE member_id='"+ACTOR+"') AND NOT EXISTS(SELECT 1 FROM withdrawal_history WHERE member_id='"+ACTOR+"')";
const noReceipt="NOT EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id='"+OP+"' OR operation_id LIKE '"+PREFIX+"%' OR kind IN ('practiceBonusV3','practiceBonusV3Member')) AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal WHERE operation_id='"+OP+"' OR operation_id LIKE '"+PREFIX+"%')";
const guard=(condition)=>"SELECT CASE WHEN "+condition+" THEN 1 ELSE json_extract('PROD_BONUS_ACTIVATION_GUARD','$.ok') END AS authorized";
const check=(n)=>guard("changes()="+n);
function executionPlan(at,seed,{permitRecord,runId}){
 if(typeof at!=='string'||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at||!/^[A-Za-z0-9_-]{43,128}$/.test(seed||'')||!Number.isSafeInteger(permitRecord)||permitRecord<1||!Number.isSafeInteger(runId)||runId<1)fail();
 const hash=createHmac('sha256',seed).update(JSON.stringify(['zs-prod-bonus-v3',52240425960,8141724117,permitRecord,runId])).digest('hex');
 const q=(sql,...params)=>{if(sql.includes(';')||Buffer.byteLength(sql)>32768)fail();return {sql,params};};
 const prefix=PREFIX, detail=JSON.stringify({detail:{permitRecord:String(permitRecord),excludedResiduals:[],authority:'github-owner-approved-production-system',recoveryRun:52240425960,activationRun:runId,eligible:48,tickets:15}});
 const receipts="actor_member_id=? AND request_hash=? AND at_raw=? AND kind='practiceBonusV3Member' AND operation_id LIKE '"+prefix+"%'";
 // Existing immutable receipt format; member identities remain only inside
 // SQL. The system actor is explicit; no impersonated LIFF identity.
 const plan=[
 q(guard(Object.entries(EXPECTED).map(([k,v])=>k+'='+v).join(' AND ')+" AND "+versionFence+" AND "+actorFence+" AND "+noReceipt)+" FROM ("+previewSql()+")",at),
 q(cohort+" INSERT INTO app_smash_admin_operations SELECT '"+prefix+"'||member_id,?,?,'practiceBonusV3Member',?,json_object('practiceNet',p,'bonusNet',b),json_object('detail',json_object('memberId',member_id,'amount',CAST(delta AS INTEGER),'permitRecord',?)),json_object('operationId','"+prefix+"'||member_id,'action','practiceBonusV3Member','version',version+seq,'bonusEvery',3,'amount',CAST(delta AS INTEGER)) FROM pending CROSS JOIN app_smash_admin_control WHERE singleton_key='smash' AND delta=3 AND typeof(delta)='integer'",ACTOR,hash,at,String(permitRecord)),
 q(check(5)),
 q("INSERT INTO app_smash_ticket_journal SELECT operation_id,json_extract(after_json,'$.detail.memberId'),'practice_bonus_adjust','SMASH-PRACTICE-BONUS',json_extract(after_json,'$.detail.amount'),at_raw FROM app_smash_admin_operations WHERE "+receipts,ACTOR,hash,at),
 q(check(5)),
 q("UPDATE app_smash_admin_control SET version=version+5 WHERE singleton_key='smash' AND (SELECT COUNT(*) FROM app_smash_admin_operations WHERE "+receipts+")=5",ACTOR,hash,at),
 q(check(1)),
 q(guard(versionFence+" AND "+actorFence+" AND (SELECT COUNT(*) FROM app_smash_admin_operations a WHERE "+receipts+" AND "+bonusV3MemberSql("json_extract(a.after_json,'$.detail.memberId')")+")=5 AND (SELECT COALESCE(SUM(delta),0) FROM app_smash_ticket_journal WHERE operation_id LIKE '"+prefix+"%')=15 AND NOT EXISTS(SELECT 1 FROM ("+net+") x WHERE p<0 OR p%3<>0 OR b<0 OR b%3<>0 OR b<>(p/9)*3)"),ACTOR,hash,at),
 q("INSERT INTO app_smash_admin_operations SELECT ?,?,?,'practiceBonusV3',?,json_object('bonusEvery',5,'eligible',48,'tickets',15),?,json_object('operationId',?,'action','practiceBonusV3','version',version+1,'bonusEvery',3) FROM app_smash_admin_control WHERE singleton_key='smash' AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id=?)",OP,ACTOR,hash,at,detail,OP,OP),
 q(check(1)),
 q("UPDATE app_smash_admin_control SET version=version+1 WHERE singleton_key='smash' AND EXISTS(SELECT 1 FROM app_smash_admin_operations a WHERE a.operation_id=? AND a.actor_member_id=? AND a.request_hash=? AND a.at_raw=? AND a.after_json=? AND json_extract(a.response_json,'$.version')=app_smash_admin_control.version+1)",OP,ACTOR,hash,at,detail),
 q(check(1)),
 q(guard(bonusV3GlobalSql+" AND "+versionFence+" AND "+actorFence+" AND (SELECT COUNT(*) FROM app_smash_admin_operations a JOIN app_smash_admin_control c ON c.singleton_key='smash' WHERE a.operation_id=? AND a.actor_member_id=? AND a.request_hash=? AND a.at_raw=? AND a.after_json=? AND json_extract(a.response_json,'$.version')=c.version)=1 AND (SELECT COUNT(*) FROM members m JOIN app_smash_profiles sp USING(member_id) WHERE "+eligible+" AND "+practiceBonusEverySql('m.member_id')+"=3)=48 AND (SELECT COUNT(*) FROM app_smash_ticket_journal WHERE operation_id LIKE '"+prefix+"%' AND delta=3 AND kind='practice_bonus_adjust' AND source_id='SMASH-PRACTICE-BONUS')=5 AND NOT EXISTS(SELECT 1 FROM ("+net+") x WHERE p<0 OR p%3<>0 OR b<0 OR b%3<>0 OR b<>(p/9)*3)"),OP,ACTOR,hash,at,detail)
 ];
 return Object.freeze(plan);
}
const writes=Object.freeze({1:5,3:5,5:1,8:1,10:1});
function resultSummary(b){
 if(b?.success!==true||!(b.errors==null||Array.isArray(b.errors)&&b.errors.length===0)||!Array.isArray(b.result)||b.result.length!==13)fail();
 for(let i=0;i<13;i++){
 const x=b.result[i];if(x?.success!==true||!Array.isArray(x.results)||!Number.isSafeInteger(x.meta?.rows_read)||x.meta.rows_read<0||!Number.isSafeInteger(x.meta?.rows_written)||x.meta.rows_written<0)fail();
 if(Object.hasOwn(writes,i)){if(x.results.length!==0||x.meta.rows_written<writes[i])fail();}
 else if(x.meta.rows_written!==0||x.results.length!==1||x.results[0]?.authorized!==1||Object.keys(x.results[0]).length!==1)fail();
 }
 const rowsRead=b.result.reduce((n,x)=>n+x.meta.rows_read,0),rowsWritten=b.result.reduce((n,x)=>n+x.meta.rows_written,0);
 if(!Number.isSafeInteger(rowsRead)||rowsRead<=0||rowsRead>MAX_READ||!Number.isSafeInteger(rowsWritten)||rowsWritten>MAX_WRITE)fail();
 return {eligible:48,creditedMembers:5,bonusAdd:15,bonusRemove:0,normalAdd:0,normalRemove:0,bonusEvery:3,memberReceipts:5,globalReceipts:1,rowsRead,rowsWritten};
}
module.exports={executionPlan,resultSummary,EXPECTED,MAX_READ,MAX_WRITE,ACTOR};
