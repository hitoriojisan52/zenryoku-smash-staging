/** Registration/role lifecycle hooks. Only invoked inside the existing authenticated
 * member/admin transaction. No direct route, deployment, or schema mutation. */
import {appNativeHashRequest} from './schedule-add.mjs';
import {currentSample} from './my-smash-samples.mjs';
import {formalAdminSqlForDb} from './effective-role.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('SMASH_MEMBER_INIT_GUARD','$.ok') END AS authorized",...v);
const memberName="substr(COALESCE(NULLIF(m.name_kana,''),m.display_name),1,40)";
const activeProgram="EXISTS(SELECT 1 FROM app_smash_ticket_program t JOIN app_smash_program_epoch e USING(singleton_key) WHERE t.singleton_key='smash' AND t.state='active' AND e.activated_at IS NOT NULL AND e.activated_at<=?)";
// A profile receipt is an internal lifecycle record, not a record of user consent.
// The old accepted enum is retained only as the existing eligibility state.
// Award-only receipts omit profile version so they cannot replace image metadata.
export function autoFirstCardReward(db,{memberId=null,at,requestHash}){
 const filter=memberId===null?'':' AND p.member_id=?';
 const args=memberId===null?[]:[memberId];
 const op="'auto-first-'||p.member_id";
 const condition="p.consent='accepted' AND p.owner_enabled=1 AND p.developer_stopped=0 AND m.active=1 AND "+activeProgram+" AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.member_id=p.member_id AND j.kind='first_card')"+filter;
 return [q(db,"INSERT INTO app_smash_operations SELECT p.member_id,"+op+",'profile',?,?,json_object('operationId',"+op+",'awarded',5,'automaticFirstCard',json('true')) FROM app_smash_profiles p JOIN members m USING(member_id) WHERE "+condition,requestHash,at,at,...args),
 q(db,"INSERT INTO app_smash_ticket_journal SELECT 'SMASH-'||o.operation_id,o.member_id,'first_card',o.member_id,5,o.at_raw FROM app_smash_operations o JOIN app_smash_profiles p USING(member_id) JOIN members m USING(member_id) WHERE o.operation_id="+op+" AND json_extract(o.response_json,'$.automaticFirstCard')=1 AND "+condition,at,...args)];
}
// Existing accounts are initialized only by an explicit developer action.
// The projection exposes no private member attributes.
export const autoMemberPendingSql=`WITH pending AS (
 SELECT m.member_id,m.is_admin,
 CASE WHEN p.member_id IS NULL THEN 1 ELSE 0 END AS profile,
 CASE WHEN (p.member_id IS NULL OR p.consent='accepted') AND NOT EXISTS(SELECT 1 FROM app_smash_cards c WHERE c.owner_member_id=m.member_id AND c.rarity='SR') THEN 1 ELSE 0 END AS sr,
 CASE WHEN m.is_admin=1 AND NOT EXISTS(SELECT 1 FROM app_smash_cards c JOIN app_smash_managed_card_content a USING(card_id) WHERE c.owner_member_id=m.member_id AND c.rarity='UR') THEN 1 ELSE 0 END AS ur,
 CASE WHEN (p.member_id IS NULL OR p.consent='accepted' AND p.owner_enabled=1 AND p.developer_stopped=0) AND ${activeProgram} AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal j WHERE j.member_id=m.member_id AND j.kind='first_card') THEN 1 ELSE 0 END AS reward
 FROM members m LEFT JOIN app_smash_profiles p USING(member_id) WHERE m.active=1
) SELECT * FROM pending WHERE profile=1 OR sr=1 OR ur=1 OR reward=1 ORDER BY member_id LIMIT 1001`;
export const autoMemberPendingSqlForDb=db=>db.sharedAuthorityEnabled===true?autoMemberPendingSql.replace('m.member_id,m.is_admin,','m.member_id,CASE WHEN '+formalAdminSqlForDb(db)+' THEN 1 ELSE 0 END AS is_admin,').replace('CASE WHEN m.is_admin=1 AND NOT EXISTS','CASE WHEN '+formalAdminSqlForDb(db)+' AND NOT EXISTS'):autoMemberPendingSql;
export async function autoMemberCards(db,{memberId,actor,at,auditHmacKey,admin=false,samples=false}){
 const stable=await appNativeHashRequest(auditHmacKey,['my-smash.card.v1',memberId]);
 const hash=await appNativeHashRequest(auditHmacKey,['my-smash.auto-member.v1',memberId,actor,at,admin]);
 const profileOp=crypto.randomUUID(),urOp=crypto.randomUUID();
 const sample=samples?"(SELECT a.sample_id FROM app_smash_sample_catalog a WHERE a.slot_id='S16' AND "+currentSample+")":"'S16'";
 const ss=[guard(db,"EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.active=1) AND "+sample+" IS NOT NULL",memberId),
 q(db,"INSERT INTO app_smash_operations SELECT m.member_id,?,'profile',?,?,json_object('operationId',?,'version',1,'eligible',json('true'),'awarded',0,'effect','none','creatorVisible',json('false'),'autoInitialized',json('true')) FROM members m WHERE m.member_id=? AND m.active=1 AND NOT EXISTS(SELECT 1 FROM app_smash_profiles p WHERE p.member_id=m.member_id)",profileOp,hash,at,profileOp,memberId),
 q(db,"INSERT INTO app_smash_profiles SELECT m.member_id,'accepted',1,0,"+memberName+","+sample+",1 FROM members m WHERE m.member_id=? AND EXISTS(SELECT 1 FROM app_smash_operations o WHERE o.member_id=m.member_id AND o.operation_id=?)",memberId,profileOp),
 q(db,"INSERT INTO app_smash_eligibility_events SELECT ?,1,?,1 WHERE changes()=1",memberId,at),
 q(db,"INSERT INTO app_smash_cards SELECT ?,'SR',p.member_id,1 FROM app_smash_profiles p WHERE p.member_id=? AND p.consent='accepted' ON CONFLICT(owner_member_id,rarity) WHERE owner_member_id IS NOT NULL DO NOTHING",'SR-'+stable,memberId),
 ...autoFirstCardReward(db,{memberId,at,requestHash:hash})];
 if(admin){
  ss.push(guard(db,"EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.active=1 AND "+(db.sharedAuthorityEnabled===true?formalAdminSqlForDb(db):'m.is_admin=1')+")",memberId),
   q(db,"INSERT INTO app_smash_cards VALUES(?,'UR',?,1) ON CONFLICT(owner_member_id,rarity) WHERE owner_member_id IS NOT NULL DO NOTHING",'UR-'+stable,memberId),
   q(db,"INSERT INTO app_smash_admin_operations SELECT ?,?,?,'managedUrAuto',?,json_object('source','memberLifecycle'),json_object('detail',json_object('cardId',c.card_id,'ownerMemberId',c.owner_member_id,'cardVersion',1,'name',"+memberName+",'artKey',"+sample+",'effect','none','imageHash',NULL,'source','memberLifecycle')),json_object('operationId',?,'action','managedUrAuto','version',a.version+1,'cardId',c.card_id,'cardVersion',1) FROM app_smash_cards c JOIN members m ON m.member_id=c.owner_member_id CROSS JOIN app_smash_admin_control a WHERE c.owner_member_id=? AND c.rarity='UR' AND a.singleton_key='smash' AND NOT EXISTS(SELECT 1 FROM app_smash_managed_card_content f WHERE f.card_id=c.card_id)",urOp,actor,hash,at,urOp,memberId),
   q(db,"UPDATE app_smash_admin_control SET version=version+1 WHERE singleton_key='smash' AND changes()=1"),
   q(db,"INSERT INTO app_smash_managed_card_content SELECT json_extract(response_json,'$.cardId'),json_extract(after_json,'$.detail.name'),json_extract(after_json,'$.detail.artKey'),'none',1,NULL,NULL,NULL,NULL,NULL FROM app_smash_admin_operations WHERE operation_id=? AND kind='managedUrAuto'",urOp));
 }
 return ss;
}
