/** Managed-card persistence. Gated by the BFF until additive schema and deployment witness are ready. */
import {appNativeHashRequest} from './schedule-add.mjs';
import {sanitizeCardJpeg,cardImageHash} from './my-smash-image.mjs';
import {assertMySmashAccess,scopedMySmashDb} from './my-smash-read.mjs';
import {developerSubjectSqlForDb,formalAdminSqlForDb} from './effective-role.mjs';
import {validSample,sampleSelectionFence} from './my-smash-samples.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const fail=(code,detail)=>{throw Object.assign(Error(code),{code,...(detail?{detail}:{})});};
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('SMASH_MANAGED_CARD_GUARD','$.ok') END AS authorized",...v);
const changed=db=>guard(db,'changes()=1');
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
const effects=new Set(['none','glow','sparkle','warm','mono','cool','vivid','soft','sepia','neon','gold','hologram']);
const exact=(b,keys)=>{if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input');};
const admin="EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1)";
const developer="EXISTS(SELECT 1 FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL)";
const config="SELECT version FROM app_smash_admin_control WHERE singleton_key='smash'";
const cardQuery="SELECT c.card_id,c.rarity,c.owner_member_id,c.enabled,f.display_name AS fixed_name,f.art_key AS fixed_art,a.display_name,a.art_key,a.effect,a.version,a.sha256 FROM app_smash_cards c LEFT JOIN app_smash_card_content f USING(card_id) LEFT JOIN app_smash_managed_card_content a USING(card_id) WHERE c.card_id=?";
const receipt=(db,op)=>q(db,'SELECT kind,actor_member_id,request_hash,response_json FROM app_smash_admin_operations WHERE operation_id=?',op);
async function rows(db,ss){const r=await db.batch(ss);if(!Array.isArray(r)||r.length!==ss.length||r.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('unavailable');return r.map(x=>x.results);}
function roleSql(mode,db){return mode==='ur'?(db.sharedAuthorityEnabled===true?"EXISTS(SELECT 1 FROM members m WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND "+formalAdminSqlForDb(db)+")":admin):developerSubjectSqlForDb(db,developer);}
const receiptKind=mode=>mode==='ur'?'managedUr':mode==='urAll'?'managedUrAll':mode==='sr'?'managedSr':'managedFixed';
async function roleContext(args,mode){
 const {db:raw,session:s,auditHmacKey}=args;
 if(!['ur','fixed','urAll','sr','all'].includes(mode)||!idOk(s?.memberBinding)||s.source!=='liff'||!/^U[0-9a-f]{32}$/i.test(s.sub||''))fail('forbidden');
 await assertMySmashAccess(raw,s);const db=scopedMySmashDb(raw,s),id=s.memberBinding,sql=roleSql(mode,db);
 const [a]=await rows(db,[q(db,'SELECT '+sql+' AS authorized',id,s.sub)]);if(a[0]?.authorized!==1)fail('forbidden');
 return {db,s,id,sql,fence:()=>guard(db,sql,id,s.sub)};
}
async function context(args,mode){if(mode==='all')fail('invalid_input');const c=await roleContext(args,mode),{id}=c;const {auditHmacKey}=args;
 let cardId=args.body.cardId;
 if(mode==='ur'){const [,existing]=await rows(c.db,[c.fence(),q(c.db,"SELECT card_id FROM app_smash_cards WHERE rarity='UR' AND owner_member_id=?",id)]);if(existing.length>1)fail('conflict');cardId=existing[0]?.card_id??'UR-'+await appNativeHashRequest(auditHmacKey,['my-smash.card.v1',id]);}
 if(!idOk(cardId))fail('invalid_input');
 return {...c,cardId};
}
function cardAllowed(c,mode,id){return mode==='ur'?(!c||c.rarity==='UR'&&c.owner_member_id===id):mode==='urAll'?!!c&&c.rarity==='UR'&&idOk(c.owner_member_id):!!c&&['N','R','LR'].includes(c.rarity)&&c.owner_member_id===null&&c.enabled===1&&typeof c.fixed_name==='string'&&typeof c.fixed_art==='string';}
// A developer SR edit changes the live member profile, not an independent
// permanent override. The member's consent and signature choice remain theirs.
export function profileMetadataSql(owner){
 const own="(SELECT o.response_json FROM app_smash_operations o WHERE o.member_id="+owner+" AND o.kind='profile' AND json_type(o.response_json,'$.version')='integer' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 ORDER BY json_extract(o.response_json,'$.version') DESC,o.rowid DESC LIMIT 1)";
 const edited="(SELECT json_extract(a.after_json,'$.detail.effect') FROM app_smash_admin_operations a WHERE a.kind='managedSr' AND COALESCE(json_extract(a.response_json,'$.cancelled'),0)=0 AND json_extract(a.after_json,'$.detail.memberId')="+owner+" AND json_extract(a.after_json,'$.detail.profileVersion')>COALESCE(json_extract("+own+",'$.version'),0) ORDER BY json_extract(a.after_json,'$.detail.profileVersion') DESC LIMIT 1)";
 return "(CASE WHEN "+edited+" IS NULL THEN "+own+" ELSE json_set(COALESCE("+own+",'{}'),'$.effect',"+edited+") END)";
}
const srFrom=" FROM app_smash_cards c JOIN members m ON m.member_id=c.owner_member_id JOIN app_smash_profiles p ON p.member_id=m.member_id LEFT JOIN app_smash_profile_images im ON im.member_id=m.member_id WHERE c.card_id=? AND c.rarity='SR' AND m.active=1 AND p.consent='accepted'";
const srQuery="SELECT c.card_id,c.owner_member_id,c.enabled,p.owner_enabled,p.developer_stopped,p.display_name,p.sample_id,p.version,im.sha256,"+profileMetadataSql("c.owner_member_id")+" AS profile_meta,m.name_kana"+srFrom;
function srProjection(x){
 let m={};try{m=JSON.parse(x.profile_meta||'null')||{};}catch{}
 return {cardId:x.card_id,rarity:'SR',version:x.version,name:x.display_name,artKey:x.sample_id,effect:effects.has(m.effect)?m.effect:'none',hasImage:!!x.sha256,enabled:x.enabled===1&&x.owner_enabled===1&&x.developer_stopped===0,creatorKana:m.creatorVisible===true?x.name_kana||'':''};
}
function projection(c,mode,defaultName){
 return {cardId:c?.card_id??null,rarity:mode==='ur'||mode==='urAll'?'UR':c.rarity,version:c?.version??0,name:c?.display_name??(mode==='ur'?defaultName:mode==='urAll'?'記念カード':c.fixed_name),artKey:c?.art_key??(mode==='ur'||mode==='urAll'?'S16':c.fixed_art),effect:c?.effect??'none',hasImage:!!c?.sha256};
}
function previous(rs,id,hash,kind){
 const r=rs[0];if(!r)return null;if(r.actor_member_id!==id)fail('forbidden');if(r.kind==='cancel'||r.kind!==kind||r.request_hash!==hash)fail('conflict');
 try{const v=JSON.parse(r.response_json);if(!v||v.cancelled===true)fail('conflict');return v;}catch(e){if(e.code)throw e;fail('unavailable');}
}
export async function readManagedCard(args){
 const b=args.body;
 if(b?.mode==='all'&&!Object.hasOwn(b,'cardId')){
  exact(b,['mode']);const c=await roleContext(args,'all');
  const [,cards]=await rows(c.db,[c.fence(),q(c.db,"SELECT c.card_id,c.rarity,CASE WHEN c.rarity='SR' THEN p.display_name ELSE COALESCE(a.display_name,f.display_name,'旧UR（未設定）') END AS name,CASE WHEN c.rarity IN ('SR','UR') AND m.active=1 THEN m.display_name ELSE NULL END AS owner_name,CASE WHEN c.rarity='SR' THEN c.enabled=1 AND p.owner_enabled=1 AND p.developer_stopped=0 ELSE c.enabled END AS enabled FROM app_smash_cards c LEFT JOIN app_smash_card_content f USING(card_id) LEFT JOIN app_smash_managed_card_content a USING(card_id) LEFT JOIN members m ON m.member_id=c.owner_member_id LEFT JOIN app_smash_profiles p ON p.member_id=c.owner_member_id WHERE (c.rarity IN ('N','R','LR') AND c.enabled=1 AND c.owner_member_id IS NULL AND f.card_id IS NOT NULL) OR c.rarity='UR' OR (c.rarity='SR' AND m.active=1 AND p.consent='accepted') ORDER BY CASE c.rarity WHEN 'N' THEN 1 WHEN 'R' THEN 2 WHEN 'SR' THEN 3 WHEN 'UR' THEN 4 ELSE 5 END,COALESCE(m.display_name,''),c.card_id LIMIT 1001")]);
  if(cards.length>1000)fail('unavailable');return {cards:cards.map(x=>({cardId:x.card_id,rarity:x.rarity,name:x.name,ownerName:x.owner_name??'',enabled:x.enabled===1}))};
 }
 if(b?.mode==='urAll'&&!Object.hasOwn(b,'cardId')){
  exact(b,['mode']);const c=await roleContext(args,'urAll');const [,cards]=await rows(c.db,[c.fence(),q(c.db,"SELECT c.card_id,c.enabled,a.display_name,a.version,CASE WHEN m.active=1 THEN m.display_name ELSE NULL END AS owner_name FROM app_smash_cards c LEFT JOIN app_smash_managed_card_content a USING(card_id) LEFT JOIN members m ON m.member_id=c.owner_member_id WHERE c.rarity='UR' ORDER BY COALESCE(m.active,0) DESC,m.display_name,c.card_id LIMIT 1001")]);
  if(cards.length>1000)fail('unavailable');return {cards:cards.map(x=>({cardId:x.card_id,rarity:'UR',name:x.display_name??'旧UR（未設定）',ownerName:x.owner_name??'',enabled:x.enabled===1,configured:x.version!=null}))};
 }
 exact(b,b?.mode==='ur'?['mode']:['mode','cardId']);
 const c=await context(args,b.mode),{db,id,cardId}=c;
 if(b.mode==='sr'){
  const [,state,found]=await rows(db,[c.fence(),q(db,config),q(db,srQuery,cardId)]);
  if(state.length!==1||found.length!==1)fail('conflict');
  return {controlVersion:state[0].version,...srProjection(found[0])};
 }
 const [,state,found,member]=await rows(db,[c.fence(),q(db,config),q(db,cardQuery,cardId),q(db,'SELECT name_kana,display_name FROM members WHERE member_id=? AND active=1',id)]);
 if(state.length!==1||member.length!==1||!cardAllowed(found[0],b.mode,id))fail('conflict');
 return {controlVersion:state[0].version,...projection(found[0],b.mode,member[0].name_kana||member[0].display_name),...(b.mode==='urAll'?{enabled:found[0].enabled===1,legacy:found[0].version==null}:{})};
}
export async function saveManagedCard(args){
 const b=args.body,mode=b?.mode,upload=b?.imageAction==='upload';
 exact(b,['mode','operationId','expectedVersion','cardVersion','name','artKey','effect','imageAction',...(mode==='ur'?[]:['cardId']),...(upload?['jpegBase64']:[])]);
 if(!uuid(b.operationId)||!Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<1||b.expectedVersion>=Number.MAX_SAFE_INTEGER||!Number.isSafeInteger(b.cardVersion)||b.cardVersion<0||b.cardVersion>=Number.MAX_SAFE_INTEGER||typeof b.name!=='string'||!b.name.trim()||b.name.trim().length>40||/[\u0000-\u001f\u007f]/.test(b.name)||!effects.has(b.effect)||!['keep','sample','upload'].includes(b.imageAction)||typeof b.artKey!=='string'||!validSample(b.artKey,args.mySmashSamplesEnabled===true)&&b.imageAction!=='keep')fail('invalid_input');
 if(upload&&args.mySmashImageEnabled!==true)fail('forbidden');
 const c=await context(args,mode),{db,id,cardId}=c,op=b.operationId.toLowerCase(),kind=receiptKind(mode),name=b.name.trim();
 const pic=upload?sanitizeCardJpeg(b.jpegBase64):null,sha=pic?await cardImageHash(pic.base64):null;
 const hash=await appNativeHashRequest(args.auditHmacKey,['my-smash-managed-card.v1',id,mode,cardId,b.expectedVersion,b.cardVersion,name,b.artKey,b.effect,b.imageAction,sha]);
 const [,prior,state,found]=await rows(db,[c.fence(),receipt(db,op),q(db,config),q(db,mode==='sr'?srQuery:cardQuery,cardId)]);
 const replay=previous(prior,id,hash,kind);if(replay)return replay;
 const old=found[0];
 if(mode==='sr'){
  if(!old)fail('conflict','SMASH_CARD_CHANGED');
  if(state[0]?.version!==b.expectedVersion||old.version!==b.cardVersion)fail('conflict','VERSION_CHANGED');
  const owner=old.owner_member_id,art=b.imageAction==='keep'?old.sample_id:b.artKey;
  if(b.imageAction==='keep'&&b.artKey!==art)fail('invalid_input');
  const at=(args.now??new Date()).toISOString(),res={operationId:op,action:kind,version:b.expectedVersion+1,cardId,cardVersion:b.cardVersion+1};
  const ss=[c.fence(),guard(db,"NOT EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id=?) AND EXISTS(SELECT 1 FROM app_smash_admin_control WHERE singleton_key='smash' AND version=?)",op,b.expectedVersion),guard(db,"EXISTS(SELECT 1 FROM app_smash_cards c JOIN members m ON m.member_id=c.owner_member_id JOIN app_smash_profiles p ON p.member_id=m.member_id WHERE c.card_id=? AND c.rarity='SR' AND c.owner_member_id=? AND c.enabled=? AND m.active=1 AND p.consent='accepted' AND p.version=? AND p.owner_enabled=? AND p.developer_stopped=?)",cardId,owner,old.enabled,b.cardVersion,old.owner_enabled,old.developer_stopped)];
  if(args.mySmashSamplesEnabled===true&&b.imageAction!=='keep')ss.push(sampleSelectionFence(db,art,old.sample_id,upload));
  ss.push(q(db,"UPDATE app_smash_profiles SET display_name=?,sample_id=?,version=version+1 WHERE member_id=? AND version=? AND consent='accepted' AND EXISTS(SELECT 1 FROM members m WHERE m.member_id=app_smash_profiles.member_id AND m.active=1)",name,art,owner,b.cardVersion),changed(db));
  if(upload)ss.push(q(db,'INSERT INTO app_smash_profile_images(member_id,jpeg_base64,width,height,bytes,sha256) VALUES(?,?,?,?,?,?) ON CONFLICT(member_id) DO UPDATE SET jpeg_base64=excluded.jpeg_base64,width=excluded.width,height=excluded.height,bytes=excluded.bytes,sha256=excluded.sha256',owner,pic.base64,pic.width,pic.height,pic.bytes,sha),changed(db));
  if(b.imageAction==='sample')ss.push(q(db,'DELETE FROM app_smash_profile_images WHERE member_id=?',owner));
  ss.push(q(db,"UPDATE app_smash_admin_control SET version=version+1 WHERE singleton_key='smash' AND version=?",b.expectedVersion),changed(db));
  const before={cardId,profileVersion:b.cardVersion,name:old.display_name,artKey:old.sample_id,effect:srProjection(old).effect,imageHash:old.sha256??null};
  const detail={cardId,memberId:owner,profileVersion:res.cardVersion,name,artKey:art,effect:b.effect,imageAction:b.imageAction,imageHash:b.imageAction==='keep'?old.sha256??null:sha};
  ss.push(q(db,'INSERT INTO app_smash_admin_operations VALUES(?,?,?,?,?,?,?,?)',op,id,hash,kind,at,JSON.stringify(before),JSON.stringify({detail}),JSON.stringify(res)),changed(db));
  try{await rows(db,ss);return res;}catch{let r;try{[,r]=await rows(db,[c.fence(),receipt(db,op)]);}catch{fail('result_unknown');}const v=previous(r,id,hash,kind);if(v)return v;fail('result_unknown');}
 }
 if(!cardAllowed(old,mode,id))fail('conflict','SMASH_CARD_CHANGED');
 if(state[0]?.version!==b.expectedVersion||(old?.version??0)!==b.cardVersion)fail('conflict','VERSION_CHANGED');
 // A legacy UR can be independently edited, but never copy personal profile data into a permanent UR implicitly.
 if(mode==='urAll'&&old?.version==null&&b.imageAction==='keep')fail('invalid_input');
 const art=b.imageAction==='keep'?(old?.art_key??(mode==='ur'||mode==='urAll'?'S16':old?.fixed_art)):b.artKey;
 if(b.imageAction==='keep'&&b.artKey!==art)fail('invalid_input');
 const at=(args.now??new Date()).toISOString(),res={operationId:op,action:kind,version:b.expectedVersion+1,cardId,cardVersion:b.cardVersion+1};
 const ss=[c.fence(),guard(db,"NOT EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id=?) AND EXISTS(SELECT 1 FROM app_smash_admin_control WHERE singleton_key='smash' AND version=?)",op,b.expectedVersion),guard(db,"COALESCE((SELECT version FROM app_smash_managed_card_content WHERE card_id=?),0)=?",cardId,b.cardVersion)];
 if(args.mySmashSamplesEnabled===true&&b.imageAction!=='keep')ss.push(sampleSelectionFence(db,b.artKey,old?.art_key??null,upload));
 if(mode==='ur'){
  ss.push(guard(db,"NOT EXISTS(SELECT 1 FROM app_smash_cards WHERE card_id=? AND (rarity<>'UR' OR owner_member_id IS NOT ?)) AND NOT EXISTS(SELECT 1 FROM app_smash_cards WHERE rarity='UR' AND owner_member_id=? AND card_id<>?)",cardId,id,id,cardId),q(db,"INSERT INTO app_smash_cards VALUES(?,'UR',?,1) ON CONFLICT(card_id) DO UPDATE SET enabled=app_smash_cards.enabled",cardId,id),changed(db));
 }else if(mode==='urAll')ss.push(guard(db,"EXISTS(SELECT 1 FROM app_smash_cards c WHERE c.card_id=? AND c.rarity='UR' AND c.owner_member_id=? AND c.enabled=?)",cardId,old.owner_member_id,old.enabled));
 else ss.push(guard(db,"EXISTS(SELECT 1 FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.card_id=? AND c.rarity=? AND c.enabled=1 AND c.owner_member_id IS NULL AND f.display_name=? AND f.art_key=?)",cardId,old.rarity,old.fixed_name,old.fixed_art));
 const vals=[cardId,name,art,b.effect,b.cardVersion+1,pic?.base64??null,pic?.width??null,pic?.height??null,pic?.bytes??null,sha];
 const set=b.imageAction==='keep'?'':' ,jpeg_base64=excluded.jpeg_base64,width=excluded.width,height=excluded.height,bytes=excluded.bytes,sha256=excluded.sha256';
 ss.push(q(db,"INSERT INTO app_smash_managed_card_content VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(card_id) DO UPDATE SET display_name=excluded.display_name,art_key=excluded.art_key,effect=excluded.effect,version=excluded.version"+set+" WHERE app_smash_managed_card_content.version=?",...vals,b.cardVersion),changed(db),q(db,"UPDATE app_smash_admin_control SET version=version+1 WHERE singleton_key='smash' AND version=?",b.expectedVersion),changed(db));
 const before={cardId,cardVersion:b.cardVersion,name:old?.display_name??null,artKey:old?.art_key??null,effect:old?.effect??null,imageHash:old?.sha256??null};
 const detail={cardId,cardVersion:res.cardVersion,name,artKey:art,effect:b.effect,imageAction:b.imageAction,imageHash:b.imageAction==='keep'?old?.sha256??null:sha,...(mode==='urAll'?{editorRole:'developer',ownerMemberId:old.owner_member_id,previousEnabled:old.enabled===1}:{})};
 ss.push(q(db,'INSERT INTO app_smash_admin_operations VALUES(?,?,?,?,?,?,?,?)',op,id,hash,kind,at,JSON.stringify(before),JSON.stringify({detail}),JSON.stringify(res)),changed(db));
 try{await rows(db,ss);return res;}catch{let r;try{[,r]=await rows(db,[c.fence(),receipt(db,op)]);}catch{fail('result_unknown');}const v=previous(r,id,hash,kind);if(v)return v;fail('result_unknown');}
}

/** Restricted image reads: a member must hold the card; an editor must retain
 * the corresponding live authority. The raw upload is never in a receipt. */
export async function readManagedCardImage(args){
 const b=args.body,mode=b?.mode;exact(b,mode==='ur'?['mode']:['mode','cardId']);
 if(args.mySmashImageEnabled!==true)fail('not_found');
 if(mode==='sr'){
  const c=await context(args,mode),{db,cardId}=c;
  const [,first]=await rows(db,[c.fence(),q(db,'SELECT im.jpeg_base64,im.width,im.height,im.bytes,im.sha256,p.version'+srFrom,cardId)]);
  const x=first[0];if(!x||!x.jpeg_base64)return {image:null};
  const pic=sanitizeCardJpeg(x.jpeg_base64);
  if(pic.base64!==x.jpeg_base64||pic.width!==x.width||pic.height!==x.height||pic.bytes!==x.bytes||await cardImageHash(pic.base64)!==x.sha256)fail('unavailable');
  const [,latest]=await rows(db,[c.fence(),q(db,'SELECT im.sha256,p.version'+srFrom,cardId)]);
  if(latest.length!==1||latest[0].sha256!==x.sha256||latest[0].version!==x.version)fail('conflict');
  return {image:pic};
 }
 let db,cardId,fence,where,values;
 if(mode==='owned'){
  const {db:raw,session:s}=args;if(!idOk(b.cardId))fail('invalid_input');await assertMySmashAccess(raw,s);db=scopedMySmashDb(raw,s);cardId=b.cardId;
  fence=()=>guard(db,"EXISTS(SELECT 1 FROM app_smash_inventory WHERE member_id=? AND card_id=? AND quantity>0)",s.memberBinding,cardId);
  where=" AND EXISTS(SELECT 1 FROM app_smash_inventory i WHERE i.member_id=? AND i.card_id=c.card_id AND i.quantity>0)";values=[s.memberBinding];
 }else{
  const c=await context(args,mode);({db,cardId,fence}=c);
  where=mode==='ur'?" AND c.rarity='UR' AND c.owner_member_id=?":mode==='urAll'?" AND c.rarity='UR' AND c.owner_member_id IS NOT NULL":" AND c.rarity IN ('N','R','LR') AND c.enabled=1 AND c.owner_member_id IS NULL";values=mode==='ur'?[c.id]:[];
 }
 const from=" FROM app_smash_managed_card_content a JOIN app_smash_cards c USING(card_id) WHERE c.card_id=?"+where;
 const [,first]=await rows(db,[fence(),q(db,'SELECT a.jpeg_base64,a.width,a.height,a.bytes,a.sha256,a.version'+from,cardId,...values)]);
 const x=first[0];if(!x||!x.jpeg_base64)return {image:null};
 const pic=sanitizeCardJpeg(x.jpeg_base64);
 if(pic.base64!==x.jpeg_base64||pic.width!==x.width||pic.height!==x.height||pic.bytes!==x.bytes||await cardImageHash(pic.base64)!==x.sha256)fail('unavailable');
 const [,latest]=await rows(db,[fence(),q(db,'SELECT a.sha256,a.version'+from,cardId,...values)]);
 if(latest.length!==1||latest[0].sha256!==x.sha256||latest[0].version!==x.version)fail('conflict');
 return {image:pic};
}
/** Recovery without retrying a result-unknown mutation. The cancellation
 * tombstone uses the existing immutable admin journal and is kind-bound. */
export async function lookupManagedCardOperation(args){
 const b=args.body,cancel=b?.cancel===true;exact(b,['mode','operationId',...(cancel?['cancel']:[])]);if(!uuid(b.operationId))fail('invalid_input');
 if(b.mode==='all')fail('invalid_input');const c=await roleContext(args,b.mode),{db,id}=c,op=b.operationId.toLowerCase(),kind=receiptKind(b.mode);
 let found;
 if(cancel){
  const hash=await appNativeHashRequest(args.auditHmacKey,['my-smash-managed-card.cancel',id,kind,op]),res={operationId:op,cancelled:true,cancelKind:kind};
  try{[,,found]=await rows(db,[c.fence(),q(db,"INSERT INTO app_smash_admin_operations VALUES(?,?,?,'cancel',?,'null','null',?) ON CONFLICT(operation_id) DO NOTHING",op,id,hash,(args.now??new Date()).toISOString(),JSON.stringify(res)),receipt(db,op)]);}catch{fail('result_unknown');}
 }else [,found]=await rows(db,[c.fence(),receipt(db,op)]);
 const r=found[0];if(!r)return {found:false};if(r.actor_member_id!==id)fail('forbidden');
 let result;try{result=JSON.parse(r.response_json);}catch{fail('unavailable');}
 if(r.kind!==kind&&!(r.kind==='cancel'&&result.cancelled===true&&result.cancelKind===kind))fail('conflict');
 return {found:true,result};
}
