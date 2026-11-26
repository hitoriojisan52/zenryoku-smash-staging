/** Owner-only wallet/collection projection. No LINE ID, member ID, raw source
 * ID or another member's unowned card is returned. Candidate only. */
import {assertMySmashAccess,scopedMySmashDb} from './my-smash-read.mjs';
import {appNativeHashRequest} from './schedule-add.mjs';
import {mySmashEligibleCountSql} from './my-smash-rewards.mjs';
export const mySmashViewerKey=(key,id)=>appNativeHashRequest(key,['my-smash.viewer.v1',id]);
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const fail=code=>{throw Object.assign(Error(code),{code});};
const kinds=new Set(['first_card','practice','duty','shuttle','practice_bonus','visitor','tournament','manual','draw','exchange','practice_adjust','duty_adjust','shuttle_adjust','visitor_adjust','practice_bonus_adjust']);
const rarity=new Set(['N','R','SR','UR','LR']);
const num=n=>Number.isSafeInteger(n)&&n>=0;
const cardSql="SELECT c.card_id,c.rarity,COALESCE(i.quantity,0) AS quantity,CASE WHEN c.rarity IN ('SR','UR') THEN CASE WHEN m.active=1 AND p.consent='accepted' THEN p.display_name ELSE '記念カード' END ELSE f.display_name END AS name,CASE WHEN c.rarity IN ('SR','UR') THEN CASE WHEN m.active=1 AND p.consent='accepted' THEN p.sample_id ELSE NULL END ELSE f.art_key END AS art_key FROM app_smash_cards c LEFT JOIN app_smash_inventory i ON i.card_id=c.card_id AND i.member_id=? LEFT JOIN app_smash_profiles p ON p.member_id=c.owner_member_id LEFT JOIN members m ON m.member_id=c.owner_member_id LEFT JOIN app_smash_card_content f ON f.card_id=c.card_id WHERE c.rarity IN ('N','R') OR i.quantity>0 ORDER BY CASE c.rarity WHEN 'N' THEN 1 WHEN 'R' THEN 2 WHEN 'SR' THEN 3 WHEN 'UR' THEN 4 ELSE 5 END,c.card_id LIMIT 1001";
export async function readMySmashWallet({db:raw,session:s,body:b,auditHmacKey,mySmashImageEnabled=false,mySmashMarksEnabled=false}){
 if(!b||Object.keys(b).length!==1||!num(b.offset)||b.offset>10000)fail('invalid_input');
 await assertMySmashAccess(raw,s);const db=scopedMySmashDb(raw,s),id=s.memberBinding;
 const cardQuery=(mySmashImageEnabled?cardSql.replace(' AS art_key FROM',' AS art_key,CASE WHEN c.rarity IN (\'SR\',\'UR\') AND m.active=1 AND p.consent=\'accepted\' AND EXISTS(SELECT 1 FROM app_smash_profile_images im WHERE im.member_id=c.owner_member_id) THEN 1 ELSE 0 END AS has_image FROM'):cardSql);
 const marked=mySmashMarksEnabled?cardQuery.replace(' FROM app_smash_cards c',' ,COALESCE(mark.acknowledged,0) AS acknowledged,COALESCE(mark.version,0) AS mark_version FROM app_smash_cards c').replace(' LEFT JOIN app_smash_profiles p',' LEFT JOIN app_smash_card_marks mark ON mark.member_id=i.member_id AND mark.card_id=i.card_id LEFT JOIN app_smash_profiles p'):cardQuery;
 const ss=[q(db,"SELECT COALESCE(SUM(delta),0) AS balance,"+mySmashEligibleCountSql+" AS eligiblePractices FROM app_smash_ticket_journal WHERE member_id=?",id),
 q(db,"SELECT m.name_kana,p.consent,p.owner_enabled,p.developer_stopped,p.display_name,p.sample_id,p.version"+(mySmashImageEnabled?",CASE WHEN p.consent='accepted' AND EXISTS(SELECT 1 FROM app_smash_profile_images im WHERE im.member_id=m.member_id) THEN 1 ELSE 0 END AS has_image":"")+" FROM members m LEFT JOIN app_smash_profiles p ON p.member_id=m.member_id WHERE m.member_id=? AND m.active=1",id),
 q(db,"SELECT t.state AS program,c.state AS drawState,c.reason FROM app_smash_ticket_program t JOIN app_smash_draw_control c ON c.singleton_key=t.singleton_key WHERE t.singleton_key='smash'"),
 q(db,marked,id),q(db,"SELECT j.kind,j.delta,j.at_raw,CASE WHEN j.kind='manual' THEN json_extract(a.after_json,'$.detail.reason') ELSE NULL END AS reason FROM app_smash_ticket_journal j LEFT JOIN app_smash_admin_operations a ON j.kind='manual' AND a.kind='grant' AND a.operation_id=j.source_id AND j.operation_id='SMASH-ADMIN-'||a.operation_id AND COALESCE(json_extract(a.response_json,'$.cancelled'),0)=0 AND json_extract(a.after_json,'$.detail.memberId')=j.member_id AND json_extract(a.after_json,'$.detail.amount')=j.delta WHERE j.member_id=? ORDER BY j.at_raw DESC,j.rowid DESC LIMIT 51 OFFSET ?",id,b.offset)];
 let r;try{r=await db.batch(ss);}catch{fail('unavailable');}
 if(!Array.isArray(r)||r.length!==ss.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('unavailable');
 const [[balance],[p],[state],cards,history]=r.map(x=>x.results);
 if(!Number.isSafeInteger(balance?.balance)||!num(balance?.eligiblePractices)||!p||!state||cards.length>1000||history.length>51||history.some(x=>!kinds.has(x.kind)||!Number.isSafeInteger(x.delta)||!x.delta||typeof x.at_raw!=='string'||x.kind==='manual'&&(typeof x.reason!=='string'||!x.reason.trim()||x.reason.length>200))||cards.some(x=>!rarity.has(x.rarity)||!num(x.quantity)||typeof x.card_id!=='string'||typeof x.name!=='string'||!x.name||x.art_key!==null&&typeof x.art_key!=='string'))fail('unavailable');
 const profile=p.version===null?{version:0,consent:'unaccepted',ownerEnabled:false,developerStopped:false,name:p.name_kana||'',sampleId:null}:{version:p.version,consent:p.consent,ownerEnabled:p.owner_enabled===1,developerStopped:p.developer_stopped===1,name:p.display_name,sampleId:p.sample_id};
 if(mySmashImageEnabled)profile.hasImage=p.has_image===1;
 const eligible=profile.consent==='accepted'&&profile.ownerEnabled&&!profile.developerStopped;
 await assertMySmashAccess(raw,s);
 return {viewerKey:await mySmashViewerKey(auditHmacKey,id),balance:balance.balance,eligiblePractices:balance.eligiblePractices,nextBonus:5-balance.eligiblePractices%5,profile,eligible,program:state.program,drawState:state.drawState,drawReason:state.reason,catalogOwned:cards.filter(x=>['N','R'].includes(x.rarity)&&x.quantity>0).length,cards:cards.map(x=>({cardId:x.card_id,rarity:x.rarity,quantity:x.quantity,name:x.name,artKey:x.art_key,...(mySmashImageEnabled?{hasImage:x.has_image===1}:{}),...(mySmashMarksEnabled?{isNew:x.quantity>0&&x.acknowledged!==1,markVersion:x.mark_version}:{})})),history:history.slice(0,50).map(x=>({kind:x.kind,delta:x.delta,at:x.at_raw,...(x.kind==='manual'?{reason:x.reason}:{})})),nextOffset:history.length>50?b.offset+50:null};
}
