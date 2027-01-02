/** Candidate atomic gacha persistence. No public route or migration activation.
 * The caller must provide the existing session- and publication-fenced DB.
 */
import {appNativeHashRequest} from './schedule-add.mjs';
import {sanitizeCardJpeg,cardImageHash} from './my-smash-image.mjs';
import {assertMySmashAccess,scopedMySmashDb} from './my-smash-read.mjs';
import {validSample,sampleSelectionFence} from './my-smash-samples.mjs';
import {nrCatalogVersionSql,nrExpected} from './my-smash-nr-catalog-state.mjs';
import {mySmashRewardPending,mySmashRewardFence} from './my-smash-rewards.mjs';
import {ledgerReadFence} from './ledger-integrity.mjs';
import {cardEligible,firstCardReward,chooseGachaCard,duplicateExchangeReward,validateDrawPools,RARITIES} from './my-smash-gacha-policy.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('SMASH_ATOMIC_GUARD','$.ok') END AS authorized",...v);
const changed=(db,n=1)=>guard(db,'changes()=?',n);
const fail=(code,detail)=>{throw Object.assign(Error(code),{code,...(detail?{detail}:{})});};
const idOk=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(s);
const opOk=s=>typeof s==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s);
const exact=(b,keys)=>{if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input');};
const natural=n=>Number.isSafeInteger(n)&&n>=0;
const program="(SELECT state FROM app_smash_ticket_program WHERE singleton_key='smash')";
const balance="(SELECT COALESCE(SUM(delta),0) FROM app_smash_ticket_journal WHERE member_id=?)";
const epoch="EXISTS(SELECT 1 FROM app_smash_program_epoch WHERE singleton_key='smash' AND activated_at IS NOT NULL AND activated_at<=?)";
const formal="(m.is_admin=1 AND NOT EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id) OR EXISTS(SELECT 1 FROM app_smash_formal_developer_admin f JOIN app_developer_accounts d ON d.member_id=f.member_id WHERE f.member_id=m.member_id))";
const eligible="EXISTS(SELECT 1 FROM app_smash_profiles p JOIN members m ON m.member_id=p.member_id WHERE p.member_id=? AND m.active=1 AND p.consent='accepted' AND p.owner_enabled=1 AND p.developer_stopped=0)";
// Complete immutable LR weight snapshots are stored with the existing admin receipt.
export const mySmashLrSnapshot="(SELECT json_extract(o.after_json,'$.detail.weights') FROM app_smash_admin_operations o WHERE o.kind='lrConfigure' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 ORDER BY json_extract(o.response_json,'$.version') DESC LIMIT 1)";
export const mySmashLrWeight="COALESCE((SELECT json_extract(w.value,'$.weight') FROM json_each("+mySmashLrSnapshot+") w WHERE json_extract(w.value,'$.cardId')=c.card_id),CASE WHEN "+mySmashLrSnapshot+" IS NULL AND (SELECT COUNT(*) FROM app_smash_cards WHERE rarity='LR' AND enabled=1)=1 THEN 100 ELSE NULL END)";
// Successful managed-UR receipts distinguish an independent operating card
// from the old auto-created personal UR. No new table is required to read
// old deployments, and the receipt is written atomically with the new content.
export const managedUrReceipt="EXISTS(SELECT 1 FROM app_smash_admin_operations u WHERE u.kind IN ('managedUr','managedUrAuto','managedUrAll') AND COALESCE(json_extract(u.response_json,'$.cancelled'),0)=0 AND CAST(json_extract(u.response_json,'$.cardId') AS TEXT)=c.card_id)";
// #1259: only fixed and provably independent managed UR names may be
// retained in immutable draw receipts. Personal SR and legacy UR are never
// copied. Aliases c (card), f (fixed content), a (optional managed content).
export function independentAuditCardNameSql(managed){
 const fixed=managed?"COALESCE(a.display_name,f.display_name)":"f.display_name";
 return "CASE WHEN c.owner_member_id IS NULL AND c.rarity IN ('N','R','LR') THEN "+fixed+(managed?" WHEN c.rarity='UR' AND a.card_id IS NOT NULL AND "+managedUrReceipt+" THEN a.display_name":"")+" ELSE NULL END";
}
export function currentAuditCardNameSql(managed){
 return "COALESCE(("+independentAuditCardNameSql(managed)+"),CASE WHEN c.rarity IN ('SR','UR') AND c.owner_member_id IS NOT NULL AND m.active=1 AND p.consent='accepted'"+(managed?" AND a.card_id IS NULL":"")+" THEN p.display_name ELSE NULL END)";
}
export const mySmashManagedUrConfigured="EXISTS(SELECT 1 FROM app_smash_cards c WHERE c.rarity='UR' AND "+managedUrReceipt+")";
export const mySmashPoolQuery="SELECT c.card_id,c.rarity,CASE WHEN c.rarity='LR' THEN "+mySmashLrWeight+" ELSE 1 END AS weight FROM app_smash_cards c WHERE c.enabled=1 AND (c.rarity IN ('N','R','LR') AND EXISTS(SELECT 1 FROM app_smash_card_content f WHERE f.card_id=c.card_id) OR c.rarity='UR' AND "+managedUrReceipt+" AND EXISTS(SELECT 1 FROM members m WHERE m.member_id=c.owner_member_id AND m.active=1 AND (m.is_admin=1 OR EXISTS(SELECT 1 FROM app_developer_accounts d WHERE d.member_id=m.member_id))) OR EXISTS(SELECT 1 FROM app_smash_profiles p JOIN members m ON m.member_id=p.member_id WHERE p.member_id=c.owner_member_id AND m.active=1 AND p.consent='accepted' AND p.owner_enabled=1 AND p.developer_stopped=0 AND (c.rarity='SR' OR c.rarity='UR' AND NOT ("+mySmashManagedUrConfigured+") AND "+formal+"))) ORDER BY c.card_id LIMIT 1001";
const poolQuery=mySmashPoolQuery;
const poolJSON="(SELECT json_group_array(json_array(card_id,rarity,weight)) FROM ("+poolQuery+"))";
export const mySmashAdminCount="(SELECT COUNT(*) FROM members WHERE active=1 AND is_admin=1)";
export const mySmashFormalCount="(SELECT COUNT(*) FROM members m WHERE active=1 AND "+formal+")";
const adminCount=mySmashAdminCount,formalCount=mySmashFormalCount;
// Reuse the same bounded eligibility snapshot inside this statement, never across requests.
// Aggregate the bounded pool once, rather than embedding a separate scalar
// subquery for every readiness condition (D1 rejected the expanded expression).
// Aggregate-only observation of the actual draw pool; no member/card identity.
export const mySmashTitlePoolCountsSql="SELECT COUNT(*) AS total,COUNT(*) FILTER (WHERE rarity='SR') AS sr,COUNT(*) FILTER (WHERE rarity='UR') AS ur,COUNT(*) FILTER (WHERE rarity='LR') AS lr FROM ("+mySmashPoolQuery+")";
export const mySmashPoolReady="(WITH zs_ready_pool AS MATERIALIZED ("+poolQuery+"), zs_ready_counts AS MATERIALIZED (SELECT COUNT(*) AS total,COUNT(*) FILTER (WHERE rarity='N') AS n,COUNT(*) FILTER (WHERE rarity='R') AS r,COUNT(*) FILTER (WHERE rarity='SR') AS sr,COUNT(*) FILTER (WHERE rarity='UR') AS ur,COUNT(*) FILTER (WHERE rarity='LR') AS lr,COALESCE(SUM(weight) FILTER (WHERE rarity='LR'),0) AS lr_weight,COUNT(*) FILTER (WHERE rarity='LR' AND (typeof(weight)<>'integer' OR weight NOT BETWEEN 1 AND 100)) AS bad_lr,COUNT(*) FILTER (WHERE rarity='N' AND (card_id NOT GLOB 'N-[0-9][0-9]' OR card_id NOT BETWEEN 'N-01' AND 'N-50') OR rarity='R' AND (card_id NOT GLOB 'R-[0-9][0-9]' OR card_id NOT BETWEEN 'R-01' AND 'R-30')) AS bad_nr FROM zs_ready_pool), zs_ready_catalog AS MATERIALIZED (SELECT "+nrCatalogVersionSql+" AS version) SELECT CASE WHEN NOT ("+mySmashManagedUrConfigured+") AND ("+adminCount+"=0 OR "+formalCount+"=0) THEN 0 WHEN n<>(CASE version WHEN 1 THEN 24 WHEN 2 THEN 50 ELSE -1 END) THEN 0 WHEN r<>(CASE version WHEN 1 THEN 12 WHEN 2 THEN 30 ELSE -1 END) THEN 0 WHEN version=2 AND bad_nr<>0 THEN 0 WHEN sr=0 OR ur=0 THEN 0 WHEN lr NOT BETWEEN 1 AND 100 THEN 0 WHEN lr_weight<>100 OR bad_lr<>0 THEN 0 WHEN total>1000 THEN 0 ELSE 1 END FROM zs_ready_counts CROSS JOIN zs_ready_catalog)";
export function pauseMySmashIfPoolInvalid(db){return q(db,"UPDATE app_smash_draw_control SET state='paused',version=version+1,reason=CASE WHEN NOT ("+mySmashManagedUrConfigured+") AND ("+adminCount+"=0 OR "+formalCount+"=0) THEN 'no_admin' ELSE 'pool_empty' END WHERE singleton_key='smash' AND state='running' AND NOT ("+mySmashPoolReady+")");}
const profileSql="SELECT consent,owner_enabled,developer_stopped,display_name,sample_id,version FROM app_smash_profiles WHERE member_id=?";
const receipt=(db,id,op)=>q(db,'SELECT kind,request_hash,response_json FROM app_smash_operations WHERE member_id=? AND operation_id=?',id,op);
async function batch(db,ss){
 const r=await db.batch(ss);
 if(!Array.isArray(r)||r.length!==ss.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('unavailable');
 return r.map(x=>x.results);
}
// Receipt-only fields never escape through the member draw/profile result,
// replay, unknown-result lookup or cancellation surfaces.
function publicReceipt(json){
 const result=JSON.parse(json);
 if(!result||typeof result!=='object'||Array.isArray(result))fail('unavailable');
 delete result.auditCardName;delete result.auditProfileCurrent;
 return result;
}
function replay(rows,kind,hash){
 if(!rows.length)return null;
 const row=rows[0];if(row.kind!==kind)fail('conflict');
 let result;try{result=publicReceipt(row.response_json);}catch{fail('unavailable');}
 if(result?.cancelled===true||row.request_hash!==hash)fail('conflict');
 return result;
}
async function context(args,kind,canonical){
 const {db:raw,session:s,body:b,auditHmacKey,now=new Date()}=args;
 if(!opOk(b.operationId))fail('invalid_input');
 await assertMySmashAccess(raw,s);
 const db=scopedMySmashDb(raw,s),id=s.memberBinding,op=b.operationId.toLowerCase(),at=now.toISOString();
 const hash=await appNativeHashRequest(auditHmacKey,['my-smash.v1',id,kind,canonical]);
 const [rows]=await batch(db,[receipt(db,id,op)]);
 return {db,id,op,at,hash,previous:replay(rows,kind,hash),kind,managed:args.mySmashManagedEnabled===true};
}
const opFence=c=>guard(c.db,"NOT EXISTS(SELECT 1 FROM app_smash_operations WHERE member_id=? AND operation_id=?)",c.id,c.op);
const activeFence=c=>guard(c.db,program+"='active' AND "+epoch+" AND "+eligible,c.at,c.id);
function putReceipt(c,result,profileCurrent=false){
 // The chosen card's name is read by the receipt INSERT inside the same
 // transaction, after pool/ticket/inventory guards. No extra remote round
 // trip, stale pre-read, client name or second draw.
 if(c.kind==='draw'&&!result.stopped&&idOk(result.cardId)&&RARITIES.includes(result.rarity)&&result.rarity!=='SR'){
  const nameSql=independentAuditCardNameSql(c.managed);
  const select="SELECT "+nameSql+" FROM app_smash_cards c LEFT JOIN app_smash_card_content f USING(card_id)"+(c.managed?" LEFT JOIN app_smash_managed_card_content a USING(card_id)":"")+" WHERE c.card_id=? AND c.rarity=?";
  return q(c.db,"INSERT INTO app_smash_operations VALUES(?,?,?,?,?,json_patch(?,json_object('auditCardName',("+select+"))))",c.id,c.op,c.kind,c.hash,c.at,JSON.stringify(result),result.cardId,result.rarity);
 }
 return q(c.db,'INSERT INTO app_smash_operations VALUES(?,?,?,?,?,?)',c.id,c.op,c.kind,c.hash,c.at,JSON.stringify(profileCurrent?{...result,auditProfileCurrent:true}:result));
}
const journal=(c,kind,source,delta)=>q(c.db,'INSERT INTO app_smash_ticket_journal(operation_id,member_id,kind,source_id,delta,at_raw) VALUES(?,?,?,?,?,?)','SMASH-'+c.op,c.id,kind,source,delta,c.at);
async function commit(c,statements,result,profileCurrent=false){
 try{await batch(c.db,[opFence(c),...statements,putReceipt(c,result,profileCurrent),changed(c.db)]);return result;}
 catch{
  let rows;try{[rows]=await batch(c.db,[receipt(c.db,c.id,c.op)]);}catch{fail('result_unknown');}
  const found=replay(rows,c.kind,c.hash);if(found)return found;
  // No proof a delayed request cannot still commit; no automatic resubmission.
  fail('result_unknown');
 }
}
export async function lookupMySmashOperation({db:raw,session:s,body:b}){
 exact(b,['operationId']);if(!opOk(b.operationId))fail('invalid_input');
 await assertMySmashAccess(raw,s);const db=scopedMySmashDb(raw,s);
 const [rows]=await batch(db,[receipt(db,s.memberBinding,b.operationId.toLowerCase())]);
 if(!rows.length)return {found:false};
 try{return {found:true,kind:rows[0].kind,result:publicReceipt(rows[0].response_json)};}catch{fail('unavailable');}
}
export async function cancelMySmashOperation({db:raw,session:s,body:b,auditHmacKey,now=new Date()}){
 exact(b,['operationId','kind']);if(!opOk(b.operationId)||!['profile','draw','exchange'].includes(b.kind))fail('invalid_input');
 await assertMySmashAccess(raw,s);const db=scopedMySmashDb(raw,s),id=s.memberBinding,op=b.operationId.toLowerCase(),at=now.toISOString();
 const result={operationId:op,cancelled:true},hash=await appNativeHashRequest(auditHmacKey,['my-smash.cancel.v1',id,op,b.kind]);
 let rows;try{[,rows]=await batch(db,[q(db,"INSERT INTO app_smash_operations VALUES(?,?,?,?,?,?) ON CONFLICT(member_id,operation_id) DO NOTHING",id,op,b.kind,hash,at,JSON.stringify(result)),receipt(db,id,op)]);}catch{fail('result_unknown');}
 if(rows.length!==1)fail('result_unknown');if(rows[0].kind!==b.kind)fail('conflict');
 try{return {found:true,kind:b.kind,result:publicReceipt(rows[0].response_json)};}catch{fail('unavailable');}
}
export async function saveMySmashProfile(args){
 const b=args.body,fields=['operationId','expectedVersion','consent','ownerEnabled','displayName','sampleId'];
 const imageEnabled=args.mySmashImageEnabled===true,imageAction=b?.imageAction??null,custom=!!b&&Object.hasOwn(b,'effect'),unified=args.mySmashManagedEnabled===true,explicitResume=!!b&&Object.hasOwn(b,'resumeStopped');
 if(explicitResume){fields.push('resumeStopped');if(!unified||b.resumeStopped!==true||b.ownerEnabled!==true||b.consent!=='accepted')fail('invalid_input');}
 if(custom){fields.push('effect','creatorVisible');if(!['none','glow','sparkle','warm','mono','cool','vivid','soft','sepia','neon','gold','hologram'].includes(b.effect)||typeof b.creatorVisible!=='boolean'||b.creatorVisible&&b.consent!=='accepted')fail('invalid_input');}
 if(imageAction!==null){if(!imageEnabled||!['keep','sample','upload'].includes(imageAction))fail('invalid_input');fields.push('imageAction');if(imageAction==='upload')fields.push('jpegBase64');}
 exact(b,fields);if(imageAction==='upload'&&b.consent!=='accepted'||imageAction==='sample'&&b.consent!=='accepted')fail('invalid_input');
 if(!natural(b.expectedVersion)||b.expectedVersion>=Number.MAX_SAFE_INTEGER||!['accepted','withdrawn'].includes(b.consent)||typeof b.ownerEnabled!=='boolean'||b.consent==='withdrawn'&&b.ownerEnabled||typeof b.displayName!=='string'||!b.displayName.trim()||b.displayName.trim().length>40||/[\u0000-\u001f\u007f]/.test(b.displayName)||!validSample(b.sampleId,args.mySmashSamplesEnabled===true))fail('invalid_input');
 const name=b.displayName.trim();
 // Normalize before hashing. Only the resulting JPEG digest goes into the immutable receipt.
 const picture=imageAction==='upload'?sanitizeCardJpeg(b.jpegBase64):null;
 const imageHash=picture?await cardImageHash(picture.base64):null;
 const c=await context(args,'profile',[b.expectedVersion,b.consent,b.ownerEnabled,name,b.sampleId,...(imageAction!==null?[imageAction,imageHash]:[]),...(custom?[b.effect,b.creatorVisible]:[]),...(explicitResume?['resumeStopped',true]:[])]);if(c.previous)return c.previous;
 const {db,id}=c;
 const [profiles,states,history,first]=await batch(db,[q(db,profileSql,id),q(db,'SELECT '+program+' AS state,'+epoch+' AS started',c.at),q(db,'SELECT revision,at_raw,eligible FROM app_smash_eligibility_events WHERE member_id=? ORDER BY revision DESC LIMIT 1',id),q(db,"SELECT COUNT(*) AS n FROM app_smash_ticket_journal WHERE member_id=? AND kind='first_card'",id)]);
 const old=profiles[0],latest=history[0],state=states[0]?.state,stopped=old?.developer_stopped??0;
 if((old?.version??0)!==b.expectedVersion||latest&&latest.at_raw>c.at)fail('conflict','VERSION_CHANGED');
 if(!old&&args.mySmashAutoInitEnabled===true)fail('conflict','SMASH_STATE_CHANGED');
 if(!old&&b.consent!=='accepted')fail('invalid_input');
 // A legacy developer stop must not be silently reactivated by a stale form.
 if(unified&&stopped===1&&b.ownerEnabled&&!explicitResume)fail('forbidden');
 if(explicitResume&&stopped!==1)fail('conflict','SMASH_STATE_CHANGED');
 if(b.consent==='accepted'&&b.ownerEnabled&&(state!=='active'||states[0]?.started!==1))fail('forbidden');
 const ok=cardEligible({activeMember:true,consent:b.consent,ownerEnabled:b.ownerEnabled,developerStopped:!unified&&stopped===1});
 const award=firstCardReward({programState:state,eligible:ok,alreadyGranted:first[0]?.n===1});
 const stable=await appNativeHashRequest(args.auditHmacKey,['my-smash.card.v1',id]);
 const ss=[guard(db,program+'=? AND '+epoch+'=?',state,c.at,states[0]?.started),guard(db,'COALESCE((SELECT version FROM app_smash_profiles WHERE member_id=?),0)=?',id,b.expectedVersion),guard(db,"COALESCE((SELECT MAX(revision) FROM app_smash_eligibility_events WHERE member_id=?),0)=? AND NOT EXISTS(SELECT 1 FROM app_smash_eligibility_events WHERE member_id=? AND at_raw>?)",id,latest?.revision??0,id,c.at)];
 if(args.mySmashSamplesEnabled===true)ss.push(sampleSelectionFence(db,b.sampleId,old?.sample_id??null,imageAction==='upload'));
 if(old)ss.push(q(db,'UPDATE app_smash_profiles SET consent=?,owner_enabled=?,display_name=?,sample_id=?,'+(unified?'developer_stopped=0,':'')+'version=version+1 WHERE member_id=? AND version=?',b.consent,+b.ownerEnabled,name,b.sampleId,id,b.expectedVersion));
 else ss.push(q(db,'INSERT INTO app_smash_profiles VALUES(?,?,?,?,?,?,1)',id,b.consent,+b.ownerEnabled,0,name,b.sampleId));
 ss.push(changed(db),q(db,'INSERT INTO app_smash_eligibility_events VALUES(?,?,?,?)',id,(latest?.revision??0)+1,c.at,+ok),changed(db));
 // Create both stable IDs once. The UR pool still requires formal admin status.
 // Do not reactivate a disabled card on a profile edit.
 if(b.consent==='accepted')for(const rarity of args.mySmashAutoInitEnabled===true?['SR']:['SR','UR'])ss.push(q(db,"INSERT INTO app_smash_cards(card_id,rarity,owner_member_id,enabled) VALUES(?,?,?,1) ON CONFLICT(owner_member_id,rarity) WHERE owner_member_id IS NOT NULL DO NOTHING",rarity+'-'+stable,rarity,id));
 if(imageAction==='upload')ss.push(q(db,'INSERT INTO app_smash_profile_images(member_id,jpeg_base64,width,height,bytes,sha256) VALUES(?,?,?,?,?,?) ON CONFLICT(member_id) DO UPDATE SET jpeg_base64=excluded.jpeg_base64,width=excluded.width,height=excluded.height,bytes=excluded.bytes,sha256=excluded.sha256',id,picture.base64,picture.width,picture.height,picture.bytes,imageHash),changed(db));
 if(imageAction==='sample')ss.push(q(db,'DELETE FROM app_smash_profile_images WHERE member_id=?',id));
 // Withdrawing consent or turning OFF never discloses the private stored image;
 // the read path checks live consent and membership. Only explicit sample choice replaces it.
 if(award)ss.push(journal(c,'first_card',id,5),changed(db));
 ss.push(pauseMySmashIfPoolInvalid(db));
 return commit(c,ss,{operationId:c.op,version:b.expectedVersion+1,eligible:ok,awarded:award,...(custom?{effect:b.effect,creatorVisible:b.creatorVisible}:{})},b.consent==='accepted');
}
function poolsFrom(rows){const pools=Object.fromEntries(RARITIES.map(r=>[r,[]]));for(const row of rows){if(!Object.hasOwn(pools,row.rarity))fail('invalid_state');pools[row.rarity].push({cardId:row.card_id,rarity:row.rarity,...(row.rarity==='LR'?{weight:row.weight??0}:{})});}return pools;}
export async function drawMySmash(args){
 exact(args.body,['operationId']);const c=await context(args,'draw',[]);if(c.previous)return c.previous;
 const {db,id}=c,ledgerFence=await ledgerReadFence(db);
 const [states,rows,rewards]=await batch(db,[q(db,'SELECT '+program+' AS program,'+balance+' AS balance,'+eligible+' AS eligible,'+epoch+' AS started,'+adminCount+' AS admins,'+formalCount+' AS formalAdmins,'+mySmashManagedUrConfigured+' AS managedUrConfigured,'+nrCatalogVersionSql+' AS nrVersion,state,version FROM app_smash_draw_control WHERE singleton_key=\'smash\'',id,id,c.at),q(db,poolQuery),mySmashRewardPending(db,id,c.at),...ledgerFence]);
 const s=states[0];if(!s||!Number.isSafeInteger(s.balance)||rows.length>1000||!nrExpected(s.nrVersion))fail('unavailable');
 if(s.program!=='active'||s.eligible!==1||s.started!==1)fail('forbidden');
 if(s.state!=='running')fail('gacha_stopped');
 const pools=poolsFrom(rows),pool=JSON.stringify(rows.map(x=>[x.card_id,x.rarity,x.weight]));
 const fences=[...ledgerFence,activeFence(c),guard(db,"EXISTS(SELECT 1 FROM app_smash_draw_control WHERE singleton_key='smash' AND state='running' AND version=?)",s.version),guard(db,nrCatalogVersionSql+'=?',s.nrVersion),guard(db,mySmashManagedUrConfigured+'=? AND '+poolJSON+'=?'+(s.managedUrConfigured===1?'':' AND '+adminCount+'=? AND '+formalCount+'=?'),s.managedUrConfigured,pool,...(s.managedUrConfigured===1?[]:[s.admins,s.formalAdmins]))];
 let reason=s.managedUrConfigured!==1&&(s.admins===0||s.formalAdmins===0)?'no_admin':null;
 if(!reason){try{validateDrawPools(pools,s.nrVersion);}catch(e){reason=e.code==='gacha_pool_empty'?'pool_empty':'invalid_pool';}}
 if(reason){
  return commit(c,[...fences,q(db,"UPDATE app_smash_draw_control SET state='paused',version=version+1,reason=? WHERE singleton_key='smash' AND version=?",reason,s.version),changed(db)],{operationId:c.op,stopped:true,reason});
 }
 if(rewards[0]?.pending!==0)fail('conflict','SMASH_REWARDS_PENDING');
 if(s.balance<1)fail('insufficient_tickets');
 const result=chooseGachaCard({programState:s.program,eligible:true,gachaRunning:true,balance:s.balance,formalAdminCount:s.formalAdmins,managedUrConfigured:s.managedUrConfigured===1,pools,nrVersion:s.nrVersion});
 return commit(c,[...fences,mySmashRewardFence(db,id,c.at),guard(db,balance+'=? AND '+balance+'>=1',id,s.balance,id),journal(c,'draw',result.cardId,-1),changed(db),
  q(db,'INSERT INTO app_smash_inventory VALUES(?,?,1) ON CONFLICT(member_id,card_id) DO UPDATE SET quantity=quantity+1',id,result.cardId),changed(db)],{operationId:c.op,...result,balance:s.balance-1});
}
export async function exchangeMySmash(args){
 const b=args.body;exact(b,['operationId','cards']);if(!Array.isArray(b.cards)||!b.cards.length||b.cards.length>5||b.cards.some(x=>!x||Object.keys(x).length!==2||!idOk(x.cardId)||!Number.isSafeInteger(x.quantity)||x.quantity<1||x.quantity>5))fail('invalid_input');
 const cards=b.cards.map(x=>({cardId:x.cardId,quantity:x.quantity})).sort((a,b)=>a.cardId.localeCompare(b.cardId));
 const c=await context(args,'exchange',cards);if(c.previous)return c.previous;
 const {db,id}=c;
 const [s,owned]=await batch(db,[q(db,'SELECT '+program+' AS program,'+eligible+' AS eligible,'+balance+' AS balance,'+epoch+' AS started',id,id,c.at),q(db,'SELECT card_id AS cardId,quantity FROM app_smash_inventory WHERE member_id=? AND card_id IN (SELECT value FROM json_each(?))',id,JSON.stringify(cards.map(x=>x.cardId)))]);
 if(!s[0]||!Number.isSafeInteger(s[0].balance))fail('unavailable');
 if(s[0].started!==1)fail('forbidden');
 duplicateExchangeReward({programState:s[0].program,eligible:s[0].eligible===1,quantities:owned,requested:cards});
 const ss=[activeFence(c),guard(db,balance+'=?',id,s[0].balance)];
 for(const x of cards){const old=owned.find(y=>y.cardId===x.cardId);ss.push(q(db,'UPDATE app_smash_inventory SET quantity=quantity-? WHERE member_id=? AND card_id=? AND quantity=? AND quantity-?>=1',x.quantity,id,x.cardId,old.quantity,x.quantity),changed(db));}
 ss.push(journal(c,'exchange',c.op,1),changed(db));
 // Persist exact card-level exchange in the existing immutable receipt.
 // Card IDs are already visible to this owner; no personal metadata is added.
 return commit(c,ss,{operationId:c.op,balance:s[0].balance+1,exchanged:3,exchangedCards:cards});
}
