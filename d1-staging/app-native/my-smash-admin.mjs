import {autoFirstCardReward,autoMemberCards,autoMemberPendingSql} from './my-smash-member-init.mjs';
/** Candidate developer-only settings, immutable receipts and manual grants.
 * No deployment/activation by import. Actual session fence is supplied by BFF.
 */
import {appNativeHashRequest} from './schedule-add.mjs';
import {sanitizeCardJpeg,cardImageHash} from './my-smash-image.mjs';
import {validSample,sampleCatalogSql,projectSamples,sampleInput,planSampleChange,sampleSelectionFence} from './my-smash-samples.mjs';
import {mySmashPoolQuery,mySmashPoolReady,mySmashAdminCount,mySmashFormalCount,mySmashLrWeight,pauseMySmashIfPoolInvalid,managedUrReceipt} from './my-smash-store.mjs';
import {nrCatalogVersionSql} from './my-smash-nr-catalog-state.mjs';
import {NR_CATALOG,planNrCatalogV2} from './my-smash-nr-catalog-v2.mjs';
import {buildNrCatalogRefreshStatements,emptyNrCatalogGuardSql} from './my-smash-nr-catalog-refresh-candidate.mjs';
const q=(db,s,...v)=>db.prepare(s).bind(...v);
const fail=(code,detail)=>{throw Object.assign(Error(code),{code,...(detail?{detail}:{})});};
const guard=(db,s,...v)=>q(db,"SELECT CASE WHEN ("+s+") THEN 1 ELSE json_extract('SMASH_ADMIN_GUARD','$.ok') END AS authorized",...v);
const changed=(db,n=1)=>guard(db,'changes()=?',n);
const idOk=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{3,100}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(x);
const exact=(b,keys)=>{if(!b||typeof b!=='object'||Array.isArray(b)||Object.keys(b).length!==keys.length||keys.some(k=>!Object.hasOwn(b,k)))fail('invalid_input');};
const authority="EXISTS(SELECT 1 FROM members m JOIN app_developer_accounts d ON d.member_id=m.member_id WHERE m.member_id=? AND m.line_user_id=? AND m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL)";
function auth(db,s,strict=false){if(s?.source!=='liff'||!idOk(s.memberBinding)||typeof s.sub!=='string'||!/^U[0-9a-f]{32}$/i.test(s.sub))fail('forbidden');return strict?guard(db,authority,s.memberBinding,s.sub):q(db,'SELECT '+authority+' AS authorized',s.memberBinding,s.sub);}
async function batch(db,ss){const rs=await db.batch(ss);if(!Array.isArray(rs)||rs.length!==ss.length||rs.some(x=>x?.success!==true||!Array.isArray(x.results)))fail('unavailable');return rs.map(x=>x.results);}
async function assertAuth(db,s){const [r]=await batch(db,[auth(db,s)]);if(r[0]?.authorized!==1)fail('forbidden');}
const config="SELECT a.version,p.scope,p.version AS publicationVersion,t.state AS program,e.activated_at,d.state AS drawState,d.version AS drawVersion,d.reason,"+mySmashAdminCount+" AS admins,"+mySmashFormalCount+" AS formalAdmins,("+mySmashPoolReady+") AS poolReady,"+nrCatalogVersionSql+" AS nrVersion FROM app_smash_admin_control a JOIN app_smash_publication p USING(singleton_key) JOIN app_smash_ticket_program t USING(singleton_key) JOIN app_smash_program_epoch e USING(singleton_key) JOIN app_smash_draw_control d USING(singleton_key) WHERE a.singleton_key='smash'";
const memberQuery="SELECT m.member_id,m.display_name,m.name_kana,m.is_admin,CASE WHEN d.member_id IS NOT NULL THEN 1 ELSE 0 END AS developer,CASE WHEN f.member_id IS NOT NULL THEN 1 ELSE 0 END AS formal,CASE WHEN a.member_id IS NOT NULL THEN 1 ELSE 0 END AS limited,p.consent,p.owner_enabled,p.developer_stopped,p.version AS profile_version,CASE WHEN p.consent='accepted' THEN p.display_name ELSE NULL END AS card_name,CASE WHEN p.consent='accepted' THEN p.sample_id ELSE NULL END AS sample_id,COALESCE((SELECT SUM(j.delta) FROM app_smash_ticket_journal j WHERE j.member_id=m.member_id),0) AS balance FROM members m LEFT JOIN app_developer_accounts d ON d.member_id=m.member_id LEFT JOIN app_smash_formal_developer_admin f ON f.member_id=m.member_id LEFT JOIN app_smash_publication_members a ON a.member_id=m.member_id LEFT JOIN app_smash_profiles p ON p.member_id=m.member_id WHERE m.active=1 ORDER BY m.name_kana,m.member_id LIMIT 1001";
const profileEligible="EXISTS(SELECT 1 FROM app_smash_profiles p JOIN members m ON m.member_id=p.member_id WHERE p.member_id=? AND m.active=1 AND p.consent='accepted' AND p.owner_enabled=1 AND p.developer_stopped=0)";
// The preview is derived from the same fenced member read, not from a client
// filtered list. Revalidate both exact set and program/version in the write batch.
const grantEligibleSql="SELECT m.member_id FROM members m JOIN app_smash_profiles p USING(member_id) WHERE m.active=1 AND p.consent='accepted' AND p.owner_enabled=1 AND p.developer_stopped=0";
const grantToken=(key,actor,version,expiry,ids)=>appNativeHashRequest(key,['my-smash.grant-all.v1',actor,version,expiry,ids]);
const receipt=(db,op)=>q(db,"SELECT * FROM app_smash_admin_operations WHERE operation_id=?",op);
function project(rows,actor,hash=null){if(!rows.length)return null;const row=rows[0];if(row.actor_member_id!==actor)fail('forbidden');if(hash!==null&&row.request_hash!==hash)fail('conflict');try{return JSON.parse(row.response_json);}catch{fail('unavailable');}}
const nrRowsSql="SELECT c.card_id,c.rarity,c.enabled,c.owner_member_id,f.display_name,f.art_key FROM app_smash_cards c LEFT JOIN app_smash_card_content f USING(card_id) WHERE c.rarity IN ('N','R') ORDER BY c.card_id";
const nrOverridesSql="SELECT COUNT(*) AS n FROM app_smash_managed_card_content a JOIN app_smash_cards c USING(card_id) WHERE c.rarity IN ('N','R')";
const nrRows=rows=>rows.map(x=>({cardId:x.card_id,rarity:x.rarity,name:x.display_name,artKey:x.art_key,enabled:x.enabled===1}));
async function verifyNrRefreshAssets(assets){
 const verifiedAssets=[];
 try{
  if(Object.keys(assets).filter(k=>k.startsWith('smash-nr-v2-')).length!==80)fail('unavailable');
  for(const c of NR_CATALOG){
   const encoded=assets['smash-nr-v2-'+c.cardId+'.webp'];
   if(typeof encoded!=='string'||encoded.length>80000)fail('unavailable');
   const bytes=Uint8Array.from(atob(encoded),x=>x.charCodeAt(0));
   if(bytes.length<26||bytes.length>60000||String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WEBP')fail('unavailable');
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
   verifiedAssets.push({artKey:c.artKey,sha256:hash,bytes:bytes.length,width:320,height:320});
  }
  if(new Set(verifiedAssets.map(x=>x.sha256)).size!==80)fail('unavailable');
 }catch{fail('unavailable');}
 return verifiedAssets;
}
async function readNrRefreshStatus(db,s,assets,current){
 if(current.nrVersion===2)return {ready:false,reason:'applied'};
 try{await verifyNrRefreshAssets(assets);}catch{return {ready:false,reason:'assets'};}
 const [,states,rows,overrides]=await batch(db,[auth(db,s,true),q(db,config),q(db,nrRowsSql),q(db,nrOverridesSql)]);
 const fresh=states[0];
 if(states.length!==1||fresh.version!==current.version||fresh.drawVersion!==current.drawVersion||fresh.nrVersion!==1||overrides.length!==1||!Number.isSafeInteger(overrides[0].n)||overrides[0].n<0)return {ready:false,reason:'conflict'};
 if(fresh.program==='retired')return {ready:false,reason:'retired'};
 if(overrides[0].n!==0)return {ready:false,reason:'overrides'};
 if(rows.length===0){
  if(fresh.drawState!=='paused'||fresh.program!=='inactive'||fresh.activated_at!==null)return {ready:false,reason:'conflict'};
  const [,eligible]=await batch(db,[auth(db,s,true),q(db,"SELECT ("+emptyNrCatalogGuardSql+") AS ready")]);
  return eligible.length===1&&eligible[0].ready===1?{ready:true,reason:'initialize',initialization:true}:{ready:false,reason:'conflict'};
 }
 try{if(rows.some(x=>x.owner_member_id!==null)||planNrCatalogV2(nrRows(rows)).state!=='ready')return {ready:false,reason:'conflict'};}catch{return {ready:false,reason:'conflict'};}
 if(fresh.drawState!=='paused')return {ready:false,reason:'pause'};
 return {ready:true,reason:'ready'};
}
// Share fixed SELECT statements with the aggregate-only stage diagnosis.
export function mySmashAdminReadStatements(db,{mySmashImageEnabled=false,mySmashManagedEnabled=false,mySmashSamplesEnabled=false,mySmashAutoInitEnabled=false,now=new Date()}={}){
 const statements=[q(db,config),q(db,mySmashImageEnabled?memberQuery.replace('p.version AS profile_version,',"p.version AS profile_version,CASE WHEN p.consent='accepted' AND EXISTS(SELECT 1 FROM app_smash_profile_images im WHERE im.member_id=m.member_id) THEN 1 ELSE 0 END AS has_image,"):memberQuery),q(db,"SELECT rarity,COUNT(*) AS n FROM ("+mySmashPoolQuery+") GROUP BY rarity"),q(db,"SELECT c.card_id,f.display_name,f.art_key,"+mySmashLrWeight+" AS weight FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.rarity='LR' AND c.enabled=1 ORDER BY c.card_id"),q(db,"SELECT c.card_id,c.rarity,f.display_name,f.art_key FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.rarity IN ('N','R','LR') AND c.enabled=1 ORDER BY c.rarity,c.card_id LIMIT 181"),...(mySmashSamplesEnabled?[q(db,sampleCatalogSql)]:[])];
 if(mySmashManagedEnabled)statements.push(q(db,"SELECT c.card_id,a.display_name,a.art_key,c.rarity,c.owner_member_id,c.enabled,CASE WHEN c.rarity='UR' AND "+managedUrReceipt+" THEN 1 ELSE 0 END AS configured FROM app_smash_managed_card_content a JOIN app_smash_cards c USING(card_id)"));
 if(mySmashAutoInitEnabled&&mySmashManagedEnabled)statements.push(q(db,autoMemberPendingSql,now.toISOString()));
 return statements;
}
export async function readMySmashAdmin({db,session:s,body:b,mySmashImageEnabled=false,mySmashManagedEnabled=false,mySmashSamplesEnabled=false,mySmashNrRefreshAssets=null,mySmashAutoInitEnabled=false,now=new Date(),auditHmacKey}){
 exact(b,[]);await assertAuth(db,s);
 // Keep all related reads in one fenced D1 transaction; no cross-request cache.
 const statements=[auth(db,s,true),...mySmashAdminReadStatements(db,{mySmashImageEnabled,mySmashManagedEnabled,mySmashSamplesEnabled,mySmashAutoInitEnabled,now})];
 const [,state,members,pools,lr,cards,...optional]=await batch(db,statements);
 const samples=mySmashSamplesEnabled?optional.shift():undefined,managed=mySmashManagedEnabled?optional.shift():undefined,todo=mySmashAutoInitEnabled&&mySmashManagedEnabled?optional.shift():undefined;
 if(state.length!==1||members.length>1000||lr.length>100||cards.length>180)fail('unavailable');await assertAuth(db,s);
 const urByOwner=new Map();
 if(mySmashManagedEnabled){const byId=new Map(managed.map(x=>[x.card_id,x]));for(const x of [...cards,...lr]){const m=byId.get(x.card_id);if(m){x.display_name=m.display_name;x.art_key=m.art_key;}}for(const x of managed)if(x.rarity==='UR'&&x.configured===1)urByOwner.set(x.owner_member_id,x.enabled===1);}
 let initialization;
 if(mySmashAutoInitEnabled&&mySmashManagedEnabled){if(todo.length>1000)fail('unavailable');initialization={remaining:todo.length,profile:todo.filter(x=>x.profile===1).length,sr:todo.filter(x=>x.sr===1).length,ur:todo.filter(x=>x.ur===1).length,reward:todo.filter(x=>x.reward===1).length,memberIds:todo.slice(0,5).map(x=>x.member_id)};}
 const nrRefresh=mySmashManagedEnabled&&mySmashNrRefreshAssets?await readNrRefreshStatus(db,s,mySmashNrRefreshAssets,state[0]):null;
 if(nrRefresh)await assertAuth(db,s);
 const eligibleIds=members.filter(m=>m.consent==='accepted'&&m.owner_enabled===1&&m.developer_stopped===0).map(m=>m.member_id).sort();
 const expiry=now.getTime()+300000;
 const grantAll={count:eligibleIds.length,excluded:members.length-eligibleIds.length,token:state[0].program==='active'&&eligibleIds.length>0&&eligibleIds.length<=100?expiry+'.'+await grantToken(auditHmacKey,s.memberBinding,state[0].version,expiry,eligibleIds):null};
 return {grantAll,state:state[0],...(initialization?{initialization}:{}),...(nrRefresh?{nrRefresh}:{}),...(mySmashSamplesEnabled?{samples:projectSamples(samples,true)}:{}),members:members.map(m=>({memberId:m.member_id,name:m.display_name,nameKana:m.name_kana||'',admin:m.is_admin===1,...(mySmashManagedEnabled?{urEnabled:urByOwner.get(m.member_id)??null}:{}),developer:m.developer===1,formal:m.formal===1,limited:m.limited===1,consent:m.consent??'unaccepted',ownerEnabled:m.owner_enabled===1&&(!mySmashManagedEnabled||m.developer_stopped!==1),developerStopped:m.developer_stopped===1,profileVersion:m.profile_version??0,cardName:m.card_name,sampleId:m.sample_id,...(mySmashImageEnabled?{hasImage:m.has_image===1}:{}),balance:m.balance})),pools:Object.fromEntries(pools.map(x=>[x.rarity,x.n])),lr:lr[0]??null,lrCards:lr.map(c=>({cardId:c.card_id,name:c.display_name,artKey:c.art_key,weight:c.weight})),cards:cards.map(c=>({cardId:c.card_id,rarity:c.rarity,name:c.display_name,artKey:c.art_key}))};
}

// Developer-only, bounded read of inventory and ticket journal. No original
// photos, LINE IDs, former member names or raw audit payloads are returned.
export async function readMySmashAdminInventory({db,session:s,body:b,mySmashManagedEnabled=false}){
 exact(b,['mode','target','offset']);
 if(!['member','card','history'].includes(b.mode)||!(b.target===''||idOk(b.target))||!Number.isSafeInteger(b.offset)||b.offset<0||b.offset>10000)fail('invalid_input');
 await assertAuth(db,s);
 const mode=b.mode,card=mode==='card',history=mode==='history';
 const memberName="CASE WHEN m.active=1 THEN m.display_name ELSE '退会・無効会員' END";
 const cardName="CASE "+(mySmashManagedEnabled?'WHEN a.card_id IS NOT NULL THEN a.display_name ':'')+"WHEN c.rarity IN ('SR','UR') THEN CASE WHEN o.active=1 AND p.consent='accepted' THEN p.display_name ELSE '記念カード' END ELSE f.display_name END";
 const content=" LEFT JOIN app_smash_profiles p ON p.member_id=c.owner_member_id LEFT JOIN members o ON o.member_id=c.owner_member_id LEFT JOIN app_smash_card_content f ON f.card_id=c.card_id"+(mySmashManagedEnabled?' LEFT JOIN app_smash_managed_card_content a ON a.card_id=c.card_id':'');
 const memberChoices="SELECT ids.member_id AS id,"+memberName+" AS name,CASE WHEN m.active=1 THEN m.name_kana ELSE '' END AS nameKana FROM (SELECT member_id FROM members WHERE active=1 UNION SELECT member_id FROM app_smash_inventory UNION SELECT member_id FROM app_smash_ticket_journal) ids LEFT JOIN members m USING(member_id) ORDER BY name,id LIMIT 1001";
 const cardChoices="SELECT c.card_id AS id,"+cardName+" AS name,c.rarity FROM app_smash_cards c"+content+" WHERE c.enabled=1 OR EXISTS(SELECT 1 FROM app_smash_inventory i WHERE i.card_id=c.card_id) ORDER BY CASE c.rarity WHEN 'N' THEN 1 WHEN 'R' THEN 2 WHEN 'SR' THEN 3 WHEN 'UR' THEN 4 ELSE 5 END,c.card_id LIMIT 1001";
 const inv="SELECT i.member_id AS memberId,"+memberName+" AS memberName,c.card_id AS cardId,"+cardName+" AS cardName,c.rarity,i.quantity FROM app_smash_inventory i JOIN app_smash_cards c USING(card_id) LEFT JOIN members m ON m.member_id=i.member_id"+content+" WHERE (?='' OR "+(card?"i.card_id":"i.member_id")+"=?) ORDER BY "+(card?"i.card_id,i.member_id":"i.member_id,i.card_id")+" LIMIT 51 OFFSET ?";
 const log="SELECT j.member_id AS memberId,"+memberName+" AS memberName,j.kind,j.delta,j.at_raw AS at,CASE WHEN j.kind='manual' THEN json_extract(a.after_json,'$.detail.reason') ELSE NULL END AS reason,CASE WHEN j.kind='manual' AND am.active=1 THEN am.display_name ELSE NULL END AS actor FROM app_smash_ticket_journal j LEFT JOIN members m ON m.member_id=j.member_id LEFT JOIN app_smash_admin_operations a ON j.kind='manual' AND a.kind='grant' AND a.operation_id=j.source_id AND j.operation_id='SMASH-ADMIN-'||a.operation_id AND COALESCE(json_extract(a.response_json,'$.cancelled'),0)=0 AND json_extract(a.after_json,'$.detail.memberId')=j.member_id AND json_extract(a.after_json,'$.detail.amount')=j.delta LEFT JOIN members am ON am.member_id=a.actor_member_id WHERE (?='' OR j.member_id=?) ORDER BY j.at_raw DESC,j.rowid DESC LIMIT 51 OFFSET ?";
 const ss=[auth(db,s,true),q(db,history?log:inv,b.target,b.target,b.offset)];
 if(b.offset===0)ss.push(q(db,card?cardChoices:memberChoices));
 const [,rows,choices]=await batch(db,ss);
 if(rows.length>51||choices&&choices.length>1000)fail('unavailable');
 if(rows.some(x=>typeof x.memberName!=='string'||(history?typeof x.kind!=='string'||!Number.isSafeInteger(x.delta)||typeof x.at!=='string'||x.kind==='manual'&&(typeof x.reason!=='string'||!x.reason.trim()||x.reason.length>200):typeof x.cardName!=='string'||!['N','R','SR','UR','LR'].includes(x.rarity)||!Number.isSafeInteger(x.quantity)||x.quantity<1)))fail('unavailable');
 if(choices?.some(x=>!idOk(x.id)||typeof x.name!=='string'||card&&!['N','R','SR','UR','LR'].includes(x.rarity)))fail('unavailable');
 await assertAuth(db,s);
 return {mode,target:b.target,offset:b.offset,choices:choices??null,rows:rows.slice(0,50),nextOffset:rows.length===51?b.offset+50:null};
}

export async function lookupMySmashAdmin({db,session:s,body:b,auditHmacKey,now=new Date()}){
 const cancel=b?.cancel===true;exact(b,cancel?['operationId','cancel']:['operationId']);if(!uuid(b.operationId))fail('invalid_input');await assertAuth(db,s);
 const op=b.operationId.toLowerCase();let rows;
 if(cancel){const hash=await appNativeHashRequest(auditHmacKey,['my-smash-admin.cancel',s.memberBinding,op]),res={operationId:op,cancelled:true};
 try{[,,rows]=await batch(db,[auth(db,s,true),q(db,"INSERT INTO app_smash_admin_operations VALUES(?,?,?,'cancel',?,'null','null',?) ON CONFLICT(operation_id) DO NOTHING",op,s.memberBinding,hash,now.toISOString(),JSON.stringify(res)),receipt(db,op)]);}catch{fail('result_unknown');}
 }else{[,rows]=await batch(db,[auth(db,s,true),receipt(db,op)]);}
 const result=project(rows,s.memberBinding);if(cancel&&!result)fail('result_unknown');return result?{found:true,result}:{found:false};
}
// One-time refresh. Only trusted, build-verified static assets supplied by the
// server are accepted; no client manifest, image data or uncontrolled route.
async function refreshNrCatalog({db,session:s,body:b,auditHmacKey,now,mySmashManagedEnabled,mySmashNrRefreshAssets}){
 const initialization=b?.initialization===true;
 exact(b,['action','operationId','expectedVersion','expectedDrawVersion',...(initialization?['initialization']:[])]);
 if(!mySmashManagedEnabled||!mySmashNrRefreshAssets)fail('forbidden');
 if(!uuid(b.operationId)||![b.expectedVersion,b.expectedDrawVersion].every(v=>Number.isSafeInteger(v)&&v>0&&v<Number.MAX_SAFE_INTEGER))fail('invalid_input');
 await assertAuth(db,s);
 const op=b.operationId.toLowerCase(),actor=s.memberBinding,at=now.toISOString(),assets=mySmashNrRefreshAssets;
 const verifiedAssets=await verifyNrRefreshAssets(assets);
 const hash=await appNativeHashRequest(auditHmacKey,['my-smash-nr-refresh.v2',actor,b.expectedVersion,b.expectedDrawVersion,verifiedAssets.map(x=>[x.artKey,x.sha256]),...(initialization?['initialize-empty-v2']:[])]);
 const [,previous,state,rows,overrides]=await batch(db,[auth(db,s,true),receipt(db,op),q(db,config),q(db,"SELECT c.card_id,c.rarity,c.enabled,c.owner_member_id,f.display_name,f.art_key FROM app_smash_cards c LEFT JOIN app_smash_card_content f USING(card_id) WHERE c.rarity IN ('N','R') ORDER BY c.card_id"),q(db,"SELECT COUNT(*) AS n FROM app_smash_managed_card_content a JOIN app_smash_cards c USING(card_id) WHERE c.rarity IN ('N','R')")]);
 const replay=project(previous,actor,hash);if(replay)return replay;
 const old=state[0];if(state.length!==1||old.version!==b.expectedVersion||old.drawVersion!==b.expectedDrawVersion||old.drawState!=='paused'||old.program==='retired'||old.nrVersion!==1||overrides.length!==1||overrides[0].n!==0||rows.length!==(initialization?0:36)||rows.some(x=>x.owner_member_id!==null)||initialization&&(old.program!=='inactive'||old.activated_at!==null))fail('conflict','SMASH_REFRESH_CONDITIONS');
 if(initialization){const [,eligible]=await batch(db,[auth(db,s,true),q(db,"SELECT ("+emptyNrCatalogGuardSql+") AS ready")]);if(eligible.length!==1||eligible[0].ready!==1)fail('conflict','SMASH_REFRESH_CONDITIONS');}
 let plan;
 try{plan=buildNrCatalogRefreshStatements({rows:rows.map(x=>({cardId:x.card_id,rarity:x.rarity,name:x.display_name,artKey:x.art_key,enabled:x.enabled===1})),verifiedAssets,adminVersion:b.expectedVersion,drawVersion:b.expectedDrawVersion,operationId:op,actorMemberId:actor,requestHash:hash,at,initialization});}catch{fail('conflict');}
 try{
  await batch(db,[auth(db,s,true),...plan.statements.map(x=>q(db,x.sql,...x.params))]);
  return plan.response;
 }catch{
  let found;try{[,found]=await batch(db,[auth(db,s,true),receipt(db,op)]);}catch{fail('result_unknown');}
  const result=project(found,actor,hash);if(result)return result;fail('result_unknown');
 }
}
export async function changeMySmashAdmin({db,session:s,body:b,auditHmacKey,now=new Date(),mySmashImageEnabled=false,mySmashValidationOnly=false,mySmashManagedEnabled=false,mySmashSamplesEnabled=false,mySmashNrRefreshAssets=null,mySmashAutoInitEnabled=false}){
 if(b?.action==='nrCatalogRefresh')return refreshNrCatalog({db,session:s,body:b,auditHmacKey,now,mySmashManagedEnabled,mySmashNrRefreshAssets});
 const managedLrAdd=b?.action==='lrConfigure'&&b?.mode==='add'&&Object.hasOwn(b,'effect');
 const extra={sampleManage:['mode','slotId','sampleVersion','name','selectable','imageAction',...(b?.imageAction==='upload'?['jpegBase64']:[])],publication:['scope','memberIds'],start:[],initializeMembers:['memberIds'],retire:['confirm'],pause:[],resume:[],grant:['memberId','amount','reason'],grantAll:['amount','reason','token'],formal:['memberId','enabled'],stop:['memberId','enabled','profileVersion'],urEnabled:['memberId','enabled'],editProfile:['memberId','profileVersion','name','sampleId','imageAction',...(b?.imageAction==='upload'?['jpegBase64']:[])],lr:['name','artKey'],lrConfigure:['mode','weights',...(b?.mode==='add'?['name','artKey',...(managedLrAdd?['effect','imageAction',...(b.imageAction==='upload'?['jpegBase64']:[])]:[])]:b?.mode==='remove'?['cardId']:[])],editCard:['cardId','name','artKey']};
 if(!b||!Object.hasOwn(extra,b.action))fail('invalid_input');
 exact(b,['operationId','expectedVersion','action',...extra[b.action]]);
 if(!uuid(b.operationId)||!Number.isSafeInteger(b.expectedVersion)||b.expectedVersion<1||b.expectedVersion>=Number.MAX_SAFE_INTEGER)fail('invalid_input');
 const action=b.action,op=b.operationId.toLowerCase(),actor=s?.memberBinding,at=now.toISOString();
 if(mySmashValidationOnly&&['publication','retire'].includes(action))fail('forbidden');
 let canonical={...b,operationId:op},picture=null,imageHash=null;
 if(action==='sampleManage'){sampleInput(b,mySmashSamplesEnabled);canonical.name=b.name.trim();}
 else if(action==='publication'){
  if(!['developer','limited','all'].includes(b.scope)||!Array.isArray(b.memberIds)||b.memberIds.length>100||b.memberIds.some(x=>!idOk(x))||new Set(b.memberIds).size!==b.memberIds.length||(b.scope==='limited')!==!!b.memberIds.length)fail('invalid_input');canonical.memberIds=[...b.memberIds].sort();
 }else if(action==='initializeMembers'){if(!mySmashAutoInitEnabled||!mySmashManagedEnabled)fail('forbidden');if(!Array.isArray(b.memberIds)||b.memberIds.length<1||b.memberIds.length>5||b.memberIds.some(x=>!idOk(x))||new Set(b.memberIds).size!==b.memberIds.length)fail('invalid_input');canonical.memberIds=[...b.memberIds].sort();}
 else if(action==='retire'){if(b.confirm!=='retire')fail('invalid_input');}
 else if(action==='grant'||action==='grantAll'){if((action==='grant'?!idOk(b.memberId):typeof b.token!=='string'||!/^\d{13}\.[a-f0-9]{64}$/.test(b.token))||!Number.isSafeInteger(b.amount)||b.amount<1||b.amount>1000||typeof b.reason!=='string'||!b.reason.trim()||b.reason.trim().length>200)fail('invalid_input');canonical.reason=b.reason.trim();}
 else if(action==='formal'||action==='stop'||action==='urEnabled'){if(!idOk(b.memberId)||typeof b.enabled!=='boolean'||action==='stop'&&(!Number.isSafeInteger(b.profileVersion)||b.profileVersion<1))fail('invalid_input');}
 else if(action==='editProfile'){if(!idOk(b.memberId)||!Number.isSafeInteger(b.profileVersion)||b.profileVersion<1||b.profileVersion>=Number.MAX_SAFE_INTEGER||typeof b.name!=='string'||!b.name.trim()||b.name.trim().length>40||/[\u0000-\u001f\u007f]/.test(b.name)||!validSample(b.sampleId,mySmashSamplesEnabled)||!['keep','sample','upload'].includes(b.imageAction)||b.imageAction!=='keep'&&!mySmashImageEnabled)fail('invalid_input');canonical.name=b.name.trim();}
 else if(action==='lr'){if(typeof b.name!=='string'||!b.name.trim()||b.name.trim().length>40||typeof b.artKey!=='string'||b.artKey!=='LR-ART-INITIAL')fail('invalid_input');canonical.name=b.name.trim();}
 else if(action==='lrConfigure'){if(!['add','remove','weights'].includes(b.mode)||!Array.isArray(b.weights)||b.weights.length<1||b.weights.length>100||b.weights.some(x=>!x||Object.keys(x).length!==2||!idOk(x.cardId)||!Number.isInteger(x.weight)||x.weight<1||x.weight>100)||new Set(b.weights.map(x=>x.cardId)).size!==b.weights.length||b.weights.reduce((n,x)=>n+x.weight,0)!==100)fail('invalid_input');if(b.mode==='add'){if(typeof b.name!=='string'||!b.name.trim()||b.name.trim().length>40||/[\u0000-\u001f\u007f]/.test(b.name)||!(b.artKey==='LR-ART-INITIAL'||validSample(b.artKey,mySmashSamplesEnabled)))fail('invalid_input');canonical.name=b.name.trim();}if(b.mode==='remove'&&!idOk(b.cardId))fail('invalid_input');canonical.weights=[...b.weights].sort((x,y)=>x.cardId.localeCompare(y.cardId));}
 else if(action==='editCard'){if(!idOk(b.cardId)||typeof b.name!=='string'||!b.name.trim()||b.name.trim().length>40||/[\u0000-\u001f\u007f]/.test(b.name)||typeof b.artKey!=='string')fail('invalid_input');canonical.name=b.name.trim();}
 if(managedLrAdd&&(!mySmashManagedEnabled||!mySmashImageEnabled||!['none','glow','sparkle','warm','mono','cool','vivid','soft','sepia','neon','gold','hologram'].includes(b.effect)||!['sample','upload'].includes(b.imageAction)))fail('invalid_input');
 await assertAuth(db,s);
 if((action==='editProfile'||managedLrAdd||action==='sampleManage')&&b.imageAction==='upload'){picture=sanitizeCardJpeg(b.jpegBase64);imageHash=await cardImageHash(picture.base64);delete canonical.jpegBase64;canonical.imageHash=imageHash;}
 const hash=await appNativeHashRequest(auditHmacKey,['my-smash-admin.v1',actor,canonical.action,canonical.expectedVersion,...extra[action].map(k=>k==='jpegBase64'?canonical.imageHash:canonical[k])]);
 const [,previous,state]=await batch(db,[auth(db,s,true),receipt(db,op),q(db,config)]);
 const replay=project(previous,actor,hash);if(replay)return replay;
 const old=state[0];if(!old||old.version!==b.expectedVersion)fail('conflict','VERSION_CHANGED');// Previously committed formal/stop receipts remain replayable above.
 if(action==='urEnabled'&&!mySmashManagedEnabled)fail('forbidden');
 if(mySmashManagedEnabled&&(action==='editCard'||action==='formal'||action==='publication'||action==='stop'&&!b.enabled&&!mySmashAutoInitEnabled))fail('forbidden');
 const ss=[auth(db,s,true),guard(db,"NOT EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id=?) AND EXISTS(SELECT 1 FROM app_smash_admin_control WHERE singleton_key='smash' AND version=?)",op,b.expectedVersion)];
 let detail=null,managedResult={},extraVersions=0;
 if(action==='sampleManage'){
  const plan=await planSampleChange(db,canonical,op,picture,imageHash,async stmt=>(await batch(db,[auth(db,s,true),stmt]))[1]);ss.push(...plan.ss);detail=plan.detail;
 }else if(action==='publication'){
  const ids=JSON.stringify(canonical.memberIds);
  ss.push(guard(db,"NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM members m WHERE m.member_id=j.value AND m.active=1))",ids),q(db,'DELETE FROM app_smash_publication_members'),q(db,'INSERT INTO app_smash_publication_members SELECT value FROM json_each(?)',ids),changed(db,b.memberIds.length),q(db,"UPDATE app_smash_publication SET scope=?,version=version+1 WHERE singleton_key='smash' AND version=?",b.scope,old.publicationVersion),changed(db));
 }else if(action==='start'){
  // Start ticket earning while the draw remains paused. N/R and LR assets must
  // already have been configured, but member pools are allowed to start empty.
  if(old.program!=='inactive'||old.activated_at!==null)fail('conflict','SMASH_PROGRAM_STATE');
  ss.push(guard(db,"(SELECT state FROM app_smash_ticket_program WHERE singleton_key='smash')='inactive' AND (SELECT COUNT(*) FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.enabled=1 AND c.rarity='N')=(CASE "+nrCatalogVersionSql+" WHEN 1 THEN 24 WHEN 2 THEN 50 ELSE -1 END) AND (SELECT COUNT(*) FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.enabled=1 AND c.rarity='R')=(CASE "+nrCatalogVersionSql+" WHEN 1 THEN 12 WHEN 2 THEN 30 ELSE -1 END) AND (SELECT COUNT(*) FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.enabled=1 AND c.rarity='LR')>=1"),q(db,"UPDATE app_smash_program_epoch SET activated_at=? WHERE singleton_key='smash' AND activated_at IS NULL",at),changed(db),q(db,"UPDATE app_smash_ticket_program SET state='active' WHERE singleton_key='smash' AND state='inactive'"),changed(db),q(db,"UPDATE app_smash_draw_control SET state='paused',reason='manual',version=version+1 WHERE singleton_key='smash' AND version=?",old.drawVersion),changed(db));
  if(mySmashAutoInitEnabled)ss.push(...autoFirstCardReward(db,{at,requestHash:hash}));
 }else if(action==='initializeMembers'){
  const [,todo]=await batch(db,[auth(db,s,true),q(db,autoMemberPendingSql,at)]);
  if(todo.length>1000)fail('unavailable');const selected=todo.filter(x=>canonical.memberIds.includes(x.member_id));
  if(selected.length!==canonical.memberIds.length)fail('conflict','SMASH_STATE_CHANGED');
  // All existing member IDs/roles are rechecked in the write batch. New UR
  // receipts increment the same control version, so account for each exactly.
  for(const x of selected){
   ss.push(guard(db,"EXISTS(SELECT 1 FROM members WHERE member_id=? AND active=1 AND is_admin=?)",x.member_id,x.is_admin));
   if(x.ur===1)extraVersions++;
   ss.push(...await autoMemberCards(db,{memberId:x.member_id,actor,at,auditHmacKey,admin:x.is_admin===1,samples:mySmashSamplesEnabled}));
  }
  ss.push(pauseMySmashIfPoolInvalid(db));detail={memberIds:canonical.memberIds,urCreated:extraVersions,source:'existingMemberInitialization'};
 }else if(action==='retire'){
  if(old.program!=='active')fail('conflict','SMASH_PROGRAM_STATE');
  ss.push(q(db,"UPDATE app_smash_ticket_program SET state='retired' WHERE singleton_key='smash' AND state='active'"),changed(db),q(db,"UPDATE app_smash_draw_control SET state='paused',reason='manual',version=version+1 WHERE singleton_key='smash'"),changed(db));
 }else if(action==='pause'||action==='resume'){
  if(old.program!=='active'||action==='resume'&&(old.drawState!=='paused'||old.poolReady!==1))fail('gacha_stopped');
  if(action==='resume')ss.push(guard(db,mySmashPoolReady));
  ss.push(q(db,"UPDATE app_smash_draw_control SET state=?,reason=?,version=version+1 WHERE singleton_key='smash' AND version=?",action==='resume'?'running':'paused',action==='resume'?'none':'manual',old.drawVersion),changed(db));
 }else if(action==='grant'){
  if(old.program!=='active'||!old.activated_at||old.activated_at>at)fail('forbidden');
  ss.push(guard(db,profileEligible+" AND EXISTS(SELECT 1 FROM app_smash_ticket_program WHERE singleton_key='smash' AND state='active')",b.memberId),q(db,"INSERT INTO app_smash_ticket_journal VALUES(?,?,'manual',?,?,?)",'SMASH-ADMIN-'+op,b.memberId,op,b.amount,at),changed(db));detail={memberId:b.memberId,amount:b.amount,reason:canonical.reason};
 }else if(action==='grantAll'){
  if(old.program!=='active'||!old.activated_at||old.activated_at>at)fail('forbidden');
  const [expiryText,digest]=b.token.split('.'),expiry=Number(expiryText);
  if(expiry<now.getTime()||expiry>now.getTime()+300000)fail('conflict','VERSION_CHANGED');
  const [,rows]=await batch(db,[auth(db,s,true),q(db,grantEligibleSql+' ORDER BY m.member_id LIMIT 101')]);
  const ids=rows.map(x=>x.member_id).sort();
  if(ids.length<1||ids.length>100||ids.some(x=>!idOk(x))||digest!==await grantToken(auditHmacKey,actor,b.expectedVersion,expiry,ids))fail('conflict','VERSION_CHANGED');
  const encoded=JSON.stringify(ids);
  // Per-recipient legacy-compatible immutable receipts allow an older wallet
  // to continue reading manual awards. The parent uniquely binds the entire set.
  ss.push(guard(db,"EXISTS(SELECT 1 FROM app_smash_ticket_program WHERE singleton_key='smash' AND state='active') AND (SELECT COUNT(*) FROM ("+grantEligibleSql+"))=? AND NOT EXISTS(SELECT member_id FROM ("+grantEligibleSql+") EXCEPT SELECT value FROM json_each(?))",ids.length,encoded),
   q(db,"INSERT INTO app_smash_admin_operations SELECT ?||':'||value,?,?,'grant',?,json_object('groupOperationId',?),json_object('detail',json_object('memberId',value,'amount',?,'reason',?,'groupOperationId',?)),json_object('operationId',?||':'||value,'action','grant','version',CAST(? AS INTEGER)+CAST(key AS INTEGER)+1) FROM json_each(?)",op,actor,hash,at,op,b.amount,canonical.reason,op,op,b.expectedVersion,encoded),changed(db,ids.length),
   q(db,"INSERT INTO app_smash_ticket_journal SELECT 'SMASH-ADMIN-'||?||':'||value,value,'manual',?||':'||value,?,? FROM json_each(?)",op,op,b.amount,at,encoded),changed(db,ids.length));
  // Each legacy receipt is counted by the existing version invariant.
  ss.push(q(db,"UPDATE app_smash_admin_control SET version=version+? WHERE singleton_key='smash' AND version=?",ids.length,b.expectedVersion),changed(db));extraVersions=ids.length;
  detail={memberIds:ids,count:ids.length,amount:b.amount,reason:canonical.reason,total:ids.length*b.amount};managedResult={count:ids.length,total:ids.length*b.amount,amount:b.amount};
 }else if(action==='formal'){
  ss.push(guard(db,"EXISTS(SELECT 1 FROM app_developer_accounts d JOIN members m USING(member_id) WHERE d.member_id=? AND m.active=1)",b.memberId),b.enabled?q(db,"INSERT INTO app_smash_formal_developer_admin VALUES(?) ON CONFLICT(member_id) DO NOTHING",b.memberId):q(db,"DELETE FROM app_smash_formal_developer_admin WHERE member_id=?",b.memberId),pauseMySmashIfPoolInvalid(db));detail={memberId:b.memberId,enabled:b.enabled};
 }else if(action==='stop'){
  const [,p,h]=await batch(db,[auth(db,s,true),q(db,"SELECT p.* FROM app_smash_profiles p JOIN members m USING(member_id) WHERE p.member_id=? AND m.active=1",b.memberId),q(db,"SELECT revision,at_raw FROM app_smash_eligibility_events WHERE member_id=? ORDER BY revision DESC LIMIT 1",b.memberId)]);
  const current=p[0],history=h[0];if(!current||current.version!==b.profileVersion||!history||history.at_raw>at)fail('conflict');
  const wasOn=current.consent==='accepted'&&current.owner_enabled===1&&current.developer_stopped===0;
  if(mySmashManagedEnabled&&(current.consent!=='accepted'||wasOn!==b.enabled))fail('conflict');
  if(mySmashManagedEnabled&&!b.enabled&&(old.program!=='active'||!old.activated_at||old.activated_at>at))fail('forbidden');
  const eligible=mySmashManagedEnabled?!b.enabled:current.consent==='accepted'&&current.owner_enabled===1&&!b.enabled;
  ss.push(guard(db,"EXISTS(SELECT 1 FROM members WHERE member_id=? AND active=1) AND (SELECT MAX(revision) FROM app_smash_eligibility_events WHERE member_id=?)=?",b.memberId,b.memberId,history.revision),mySmashManagedEnabled?q(db,"UPDATE app_smash_profiles SET owner_enabled=?,developer_stopped=0,version=version+1 WHERE member_id=? AND version=? AND consent='accepted' AND owner_enabled=? AND developer_stopped=?",+!b.enabled,b.memberId,b.profileVersion,current.owner_enabled,current.developer_stopped):q(db,"UPDATE app_smash_profiles SET developer_stopped=?,version=version+1 WHERE member_id=? AND version=?",+b.enabled,b.memberId,b.profileVersion),changed(db),q(db,"INSERT INTO app_smash_eligibility_events VALUES(?,?,?,?)",b.memberId,history.revision+1,at,+eligible),changed(db));
  if(mySmashManagedEnabled&&!b.enabled)ss.push(...autoFirstCardReward(db,{memberId:b.memberId,at,requestHash:hash}));
  ss.push(pauseMySmashIfPoolInvalid(db));detail={memberId:b.memberId,enabled:b.enabled,previous:current.developer_stopped===1,...(mySmashManagedEnabled?{ownerEnabled:!b.enabled,previousOwnerEnabled:wasOn}:{})};
 }else if(action==='urEnabled'){
  const where="c.rarity='UR' AND c.owner_member_id=? AND "+managedUrReceipt+" AND EXISTS(SELECT 1 FROM app_smash_managed_card_content a WHERE a.card_id=c.card_id) AND EXISTS(SELECT 1 FROM members m WHERE m.member_id=c.owner_member_id AND m.active=1 AND m.is_admin=1)";
  const [,rows]=await batch(db,[auth(db,s,true),q(db,'SELECT c.card_id,c.enabled FROM app_smash_cards c WHERE '+where,b.memberId)]);
  const prior=rows[0];if(rows.length!==1||prior.enabled===+b.enabled)fail('conflict');
  ss.push(q(db,'UPDATE app_smash_cards AS c SET enabled=? WHERE c.card_id=? AND c.enabled=? AND '+where,+b.enabled,prior.card_id,prior.enabled,b.memberId),changed(db),pauseMySmashIfPoolInvalid(db));
  detail={memberId:b.memberId,cardId:prior.card_id,previousEnabled:prior.enabled===1,enabled:b.enabled};
 }else if(action==='editProfile'){
  const [,rows]=await batch(db,[auth(db,s,true),q(db,"SELECT p.display_name,p.sample_id,p.version,p.consent FROM app_smash_profiles p JOIN members m USING(member_id) WHERE p.member_id=? AND m.active=1",b.memberId)]);const prior=rows[0];if(!prior||prior.consent!=='accepted')fail('forbidden');if(prior.version!==b.profileVersion)fail('conflict','VERSION_CHANGED');
  if(mySmashSamplesEnabled)ss.push(sampleSelectionFence(db,b.sampleId,prior.sample_id,b.imageAction==='upload'));
  ss.push(q(db,"UPDATE app_smash_profiles SET display_name=?,sample_id=?,version=version+1 WHERE member_id=? AND version=? AND consent='accepted' AND EXISTS(SELECT 1 FROM members m WHERE m.member_id=app_smash_profiles.member_id AND m.active=1)",canonical.name,b.sampleId,b.memberId,b.profileVersion),changed(db));
  if(b.imageAction==='upload')ss.push(q(db,'INSERT INTO app_smash_profile_images(member_id,jpeg_base64,width,height,bytes,sha256) VALUES(?,?,?,?,?,?) ON CONFLICT(member_id) DO UPDATE SET jpeg_base64=excluded.jpeg_base64,width=excluded.width,height=excluded.height,bytes=excluded.bytes,sha256=excluded.sha256',b.memberId,picture.base64,picture.width,picture.height,picture.bytes,imageHash),changed(db));
  if(b.imageAction==='sample')ss.push(q(db,'DELETE FROM app_smash_profile_images WHERE member_id=?',b.memberId));
  // Name/image only; never touch consent, owner_enabled, eligibility or tickets.
  detail={memberId:b.memberId,profileVersion:b.profileVersion+1,previousName:prior.display_name,previousSampleId:prior.sample_id,name:canonical.name,sampleId:b.sampleId,imageAction:b.imageAction,imageHash};
 }else if(action==='editCard'){
  ss.push(guard(db,nrCatalogVersionSql+'=1'));
  const [,rows]=await batch(db,[auth(db,s,true),q(db,"SELECT c.rarity,f.display_name,f.art_key FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.card_id=? AND c.enabled=1 AND c.rarity IN ('N','R','LR')",b.cardId)]);
  const prior=rows[0];if(!prior)fail('invalid_input');
  const allowed=prior.rarity==='N'?/^N-(?:0[1-9]|1[0-9]|2[0-4])$/.test(b.artKey):prior.rarity==='R'?/^R-(?:0[1-9]|1[0-2])$/.test(b.artKey):b.artKey==='LR-ART-INITIAL'||/^S(?:0[1-9]|1[0-9]|2[0-4])$/.test(b.artKey);
  if(!allowed)fail('invalid_input');if(prior.display_name===canonical.name&&prior.art_key===b.artKey)fail('invalid_input');
  ss.push(q(db,"UPDATE app_smash_card_content SET display_name=?,art_key=? WHERE card_id=? AND display_name=? AND art_key=? AND EXISTS(SELECT 1 FROM app_smash_cards c WHERE c.card_id=? AND c.enabled=1 AND c.rarity=?)",canonical.name,b.artKey,b.cardId,prior.display_name,prior.art_key,b.cardId,prior.rarity),changed(db));
  detail={cardId:b.cardId,rarity:prior.rarity,previousName:prior.display_name,previousArtKey:prior.art_key,name:canonical.name,artKey:b.artKey};
 }else if(action==='lrConfigure'){
  const [,rows]=await batch(db,[auth(db,s,true),q(db,"SELECT card_id FROM app_smash_cards WHERE rarity='LR' AND enabled=1 ORDER BY card_id")]);const current=rows.map(x=>x.card_id),newId='LR-'+op;
  if(b.mode==='remove'&&(!current.includes(b.cardId)||current.length<=1)||b.mode==='add'&&current.length>=100)fail('conflict');
  const expected=current.filter(x=>b.mode!=='remove'||x!==b.cardId);if(b.mode==='add')expected.push('NEW');
  if(JSON.stringify(expected.sort())!==JSON.stringify(canonical.weights.map(x=>x.cardId).sort()))fail('invalid_input');
  ss.push(guard(db,"(SELECT json_group_array(card_id) FROM (SELECT card_id FROM app_smash_cards WHERE rarity='LR' AND enabled=1 ORDER BY card_id))=?",JSON.stringify(current)));
  if(b.mode==='add'&&mySmashSamplesEnabled&&b.artKey!=='LR-ART-INITIAL')ss.push(sampleSelectionFence(db,b.artKey,null,b.imageAction==='upload'));
  if(b.mode==='add')ss.push(q(db,"INSERT INTO app_smash_cards VALUES(?,'LR',NULL,1)",newId),changed(db),q(db,"INSERT INTO app_smash_card_content VALUES(?,?,?)",newId,canonical.name,b.artKey),changed(db));
  if(managedLrAdd){ss.push(q(db,'INSERT INTO app_smash_managed_card_content VALUES(?,?,?,?,?,?,?,?,?,?)',newId,canonical.name,b.artKey,b.effect,1,picture?.base64??null,picture?.width??null,picture?.height??null,picture?.bytes??null,imageHash),changed(db));managedResult={cardId:newId,cardVersion:1};}
  if(b.mode==='remove')ss.push(q(db,"UPDATE app_smash_cards SET enabled=0 WHERE card_id=? AND rarity='LR' AND enabled=1 AND (SELECT COUNT(*) FROM app_smash_cards WHERE rarity='LR' AND enabled=1)>1",b.cardId),changed(db));
  detail={mode:b.mode,cardId:b.mode==='add'?newId:b.mode==='remove'?b.cardId:null,...(b.mode==='add'?{name:canonical.name,artKey:b.artKey}:{}),...(managedLrAdd?{cardVersion:1,effect:b.effect,imageAction:b.imageAction,imageHash}:{}),weights:canonical.weights.map(x=>({cardId:x.cardId==='NEW'?newId:x.cardId,weight:x.weight})).sort((x,y)=>x.cardId.localeCompare(y.cardId))};
 }else if(action==='lr'){
  const cardId='LR-'+op;
  // Legacy bootstrap only; previous committed operations remain replayable.
  ss.push(guard(db,"NOT EXISTS(SELECT 1 FROM app_smash_cards WHERE rarity='LR' AND enabled=1)"),q(db,"INSERT INTO app_smash_cards VALUES(?,'LR',NULL,1)",cardId),changed(db),q(db,"INSERT INTO app_smash_card_content VALUES(?,?,?)",cardId,canonical.name,b.artKey),changed(db));detail={cardId,name:canonical.name,artKey:b.artKey};
 }
 const result={operationId:op,version:b.expectedVersion+extraVersions+1,action,...managedResult};
 ss.push(q(db,"UPDATE app_smash_admin_control SET version=version+1 WHERE singleton_key='smash' AND version=?",b.expectedVersion+extraVersions),changed(db),q(db,"INSERT INTO app_smash_admin_operations SELECT ?,?,?,?,?,?,json_object('state',json_object('version',version,'scope',scope,'program',program,'drawState',drawState,'reason',reason),'detail',json(?)),? FROM ("+config+")",op,actor,hash,action,at,JSON.stringify({state:old,request:canonical}),JSON.stringify(detail),JSON.stringify(result)),changed(db));
 try{await batch(db,ss);return result;}catch{let rows;try{[,rows]=await batch(db,[auth(db,s,true),receipt(db,op)]);}catch{fail('result_unknown');}const found=project(rows,actor,hash);if(found)return found;fail('result_unknown');}
}
