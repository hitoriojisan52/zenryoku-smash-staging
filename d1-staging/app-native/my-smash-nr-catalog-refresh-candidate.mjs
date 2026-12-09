// Offline-only candidate. Do not import into an HTTP route or run on a real D1
// before the deployment witness, image allowlist and management projection are integrated.
// Call only after developer authorization, verified 80-file artifact set and audit snapshot.
// D1 batch must be atomic. The existing draw control remains paused; never auto-resume.
import {NR_CATALOG, NR_COUNTS, planNrCatalogV2} from './my-smash-nr-catalog-v2.mjs';
const guard=(condition,...params)=>({sql:"SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('SMASH_ATOMIC_GUARD','$.ok') END AS authorized",params});
const stmt=(sql,...params)=>({sql,params});
const changed=()=>guard("changes()=1");
// An empty catalog is an initial installation, never a reconstruction of a partial catalog.
export const emptyNrCatalogGuardSql="EXISTS(SELECT 1 FROM app_smash_ticket_program WHERE singleton_key='smash' AND state='inactive') AND EXISTS(SELECT 1 FROM app_smash_program_epoch WHERE singleton_key='smash' AND activated_at IS NULL) AND NOT EXISTS(SELECT 1 FROM app_smash_cards WHERE rarity IN ('N','R') OR card_id GLOB 'N-*' OR card_id GLOB 'R-*') AND NOT EXISTS(SELECT 1 FROM app_smash_card_content WHERE card_id GLOB 'N-*' OR card_id GLOB 'R-*') AND NOT EXISTS(SELECT 1 FROM app_smash_inventory WHERE card_id GLOB 'N-*' OR card_id GLOB 'R-*') AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE kind IN ('editCard','nrCatalogRefresh') AND COALESCE(json_extract(response_json,'$.cancelled'),0)=0) AND NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal WHERE kind='draw') AND NOT EXISTS(SELECT 1 FROM app_smash_operations WHERE kind='draw' AND COALESCE(json_extract(response_json,'$.cancelled'),0)=0 AND COALESCE(json_extract(response_json,'$.stopped'),0)=0)";
export function buildNrCatalogRefreshStatements({rows,verifiedAssets,adminVersion,drawVersion,operationId,actorMemberId,requestHash,at,initialization=false}={}){
 if(!Number.isSafeInteger(adminVersion)||adminVersion<1||!Number.isSafeInteger(drawVersion)||drawVersion<1||typeof operationId!=='string'||!operationId.trim()||typeof actorMemberId!=='string'||!actorMemberId.trim()||!/^[0-9a-f]{64}$/.test(requestHash||'')||typeof at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at))throw Error('invalid authorized context');
 // This manifest must come from independently checked bytes, not client input.
 if(!Array.isArray(verifiedAssets)||verifiedAssets.length!==80)throw Error('complete verified assets required');
 const art=new Map(verifiedAssets.map(x=>[x.artKey,x]));
 if(art.size!==80||new Set(verifiedAssets.map(x=>x.sha256)).size!==80||!NR_CATALOG.every(x=>{const a=art.get(x.artKey);return a&&/^[0-9a-f]{64}$/.test(a.sha256||'')&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.width===320&&a.height===320}))throw Error('invalid asset manifest');
 if(typeof initialization!=='boolean'||initialization&&(!Array.isArray(rows)||rows.length!==0))throw Error('invalid empty catalog initialization');
 const plan=initialization?{state:'ready',update:[],add:NR_CATALOG}:planNrCatalogV2(rows);
 if(plan.state!=='ready')throw Error('already applied; use audited readback instead');
 const ss=[
  guard("EXISTS(SELECT 1 FROM app_smash_draw_control WHERE singleton_key='smash' AND state='paused' AND version=?) AND EXISTS(SELECT 1 FROM app_smash_admin_control WHERE singleton_key='smash' AND version=?) AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id=?)",drawVersion,adminVersion,operationId),
  guard("EXISTS(SELECT 1 FROM members m JOIN app_developer_accounts d USING(member_id) WHERE m.member_id=? AND m.active=1 AND m.is_admin=1 AND d.elevated=1 AND d.phrase_hash IS NOT NULL)",actorMemberId),
  guard("(SELECT COUNT(*) FROM app_smash_admin_operations WHERE kind='nrCatalogRefresh' AND COALESCE(json_extract(response_json,'$.cancelled'),0)=0)=0"),
  guard("(SELECT COUNT(*) FROM app_smash_cards WHERE rarity IN ('N','R'))=? AND NOT EXISTS(SELECT 1 FROM app_smash_managed_card_content m JOIN app_smash_cards c USING(card_id) WHERE c.rarity IN ('N','R'))",initialization?0:36),
  ...(initialization?[guard(emptyNrCatalogGuardSql)]:[])
 ];
 const updates=JSON.stringify(plan.update.map(({before:b,after:a})=>({id:b.cardId,rarity:b.rarity,oldName:b.name,oldArt:b.artKey,name:a.name,artKey:a.artKey})));
 const additions=JSON.stringify(plan.add.map(a=>({id:a.cardId,rarity:a.rarity,name:a.name,artKey:a.artKey})));
 // Set-based statements avoid hundreds of individual D1 batch entries.
 if(!initialization){
 ss.push(guard("NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.card_id=json_extract(j.value,'$.id') AND c.rarity=json_extract(j.value,'$.rarity') AND c.owner_member_id IS NULL AND c.enabled=1 AND f.display_name=json_extract(j.value,'$.oldName') AND f.art_key=json_extract(j.value,'$.oldArt')))",updates));
 ss.push(stmt("WITH u AS (SELECT json_extract(value,'$.id') AS id,json_extract(value,'$.name') AS name,json_extract(value,'$.artKey') AS art FROM json_each(?)) UPDATE app_smash_card_content SET display_name=(SELECT name FROM u WHERE id=card_id),art_key=(SELECT art FROM u WHERE id=card_id) WHERE card_id IN (SELECT id FROM u)",updates),guard("changes()=36"));
 }
 ss.push(stmt("INSERT INTO app_smash_cards(card_id,rarity,owner_member_id,enabled) SELECT json_extract(value,'$.id'),json_extract(value,'$.rarity'),NULL,1 FROM json_each(?)",additions),guard("changes()=?",initialization?80:44));
 ss.push(stmt("INSERT INTO app_smash_card_content(card_id,display_name,art_key) SELECT json_extract(value,'$.id'),json_extract(value,'$.name'),json_extract(value,'$.artKey') FROM json_each(?)",additions),guard("changes()=?",initialization?80:44));
 ss.push(guard("(SELECT COUNT(*) FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.rarity='N' AND c.enabled=1)=? AND (SELECT COUNT(*) FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.rarity='R' AND c.enabled=1)=?",NR_COUNTS.N,NR_COUNTS.R));
 ss.push(stmt("UPDATE app_smash_admin_control SET version=version+1 WHERE singleton_key='smash' AND version=?",adminVersion),changed());
 const before={version:adminVersion,drawVersion,...(initialization?{initialization:true}:{}),rows:plan.update.map(x=>({cardId:x.before.cardId,rarity:x.before.rarity,name:x.before.name,artKey:x.before.artKey}))};
 const after={catalog:NR_CATALOG.map(x=>({cardId:x.cardId,rarity:x.rarity,name:x.name,artKey:x.artKey,sha256:art.get(x.artKey).sha256})),drawState:'paused'};
 const response={operationId,action:'nrCatalogRefresh',version:adminVersion+1,N:50,R:30,...(initialization?{initialization:true}:{})};
 ss.push(stmt("INSERT INTO app_smash_admin_operations(operation_id,actor_member_id,request_hash,kind,at_raw,before_json,after_json,response_json) VALUES(?,?,?,'nrCatalogRefresh',?,?,?,?)",operationId,actorMemberId,requestHash,at,JSON.stringify(before),JSON.stringify(after),JSON.stringify(response)),changed());
 return {statements:ss,response};
}
