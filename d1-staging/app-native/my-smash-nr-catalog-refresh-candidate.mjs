// Offline-only candidate. Do not import into an HTTP route or run on a real D1
// before the deployment witness, image allowlist and management projection are integrated.
// Call only after developer authorization, verified 80-file artifact set and audit snapshot.
// D1 batch must be atomic. The existing draw control remains paused; never auto-resume.
import {NR_CATALOG, NR_COUNTS, planNrCatalogV2} from './my-smash-nr-catalog-v2.mjs';
const guard=(condition,...params)=>({sql:"SELECT CASE WHEN ("+condition+") THEN 1 ELSE json_extract('SMASH_ATOMIC_GUARD','$.ok') END AS authorized",params});
const stmt=(sql,...params)=>({sql,params});
const changed=()=>guard("changes()=1");
export function buildNrCatalogRefreshStatements({rows,verifiedAssets,adminVersion,drawVersion,operationId,actorMemberId,requestHash,at}={}){
 if(!Number.isSafeInteger(adminVersion)||adminVersion<1||!Number.isSafeInteger(drawVersion)||drawVersion<1||typeof operationId!=='string'||!operationId.trim()||typeof actorMemberId!=='string'||!actorMemberId.trim()||!/^[0-9a-f]{64}$/.test(requestHash||'')||typeof at!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(at))throw Error('invalid authorized context');
 // This manifest must come from independently checked bytes, not client input.
 if(!Array.isArray(verifiedAssets)||verifiedAssets.length!==80)throw Error('complete verified assets required');
 const art=new Map(verifiedAssets.map(x=>[x.artKey,x]));
 if(art.size!==80||!NR_CATALOG.every(x=>{const a=art.get(x.artKey);return a&&/^[0-9a-f]{64}$/.test(a.sha256||'')&&Number.isSafeInteger(a.bytes)&&a.bytes>0&&a.width===320&&a.height===320}))throw Error('invalid asset manifest');
 const plan=planNrCatalogV2(rows);
 if(plan.state!=='ready')throw Error('already applied; use audited readback instead');
 const ss=[
  guard("EXISTS(SELECT 1 FROM app_smash_draw_control WHERE singleton_key='smash' AND state='paused' AND version=?) AND EXISTS(SELECT 1 FROM app_smash_admin_control WHERE singleton_key='smash' AND version=?) AND NOT EXISTS(SELECT 1 FROM app_smash_admin_operations WHERE operation_id=?)",drawVersion,adminVersion,operationId),
  guard("(SELECT COUNT(*) FROM app_smash_cards WHERE rarity IN ('N','R'))=36 AND NOT EXISTS(SELECT 1 FROM app_smash_managed_card_content m JOIN app_smash_cards c USING(card_id) WHERE c.rarity IN ('N','R'))")
 ];
 for(const {before:b,after:a} of plan.update){
  ss.push(guard("EXISTS(SELECT 1 FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.card_id=? AND c.rarity=? AND c.owner_member_id IS NULL AND c.enabled=1 AND f.display_name=? AND f.art_key=?)",b.cardId,b.rarity,b.name,b.artKey));
  ss.push(stmt("UPDATE app_smash_card_content SET display_name=?,art_key=? WHERE card_id=? AND display_name=? AND art_key=?",a.name,a.artKey,b.cardId,b.name,b.artKey),changed());
 }
 for(const a of plan.add){
  ss.push(stmt("INSERT INTO app_smash_cards(card_id,rarity,owner_member_id,enabled) VALUES(?,?,NULL,1)",a.cardId,a.rarity),changed(),stmt("INSERT INTO app_smash_card_content(card_id,display_name,art_key) VALUES(?,?,?)",a.cardId,a.name,a.artKey),changed());
 }
 ss.push(guard("(SELECT COUNT(*) FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.rarity='N' AND c.enabled=1)=? AND (SELECT COUNT(*) FROM app_smash_cards c JOIN app_smash_card_content f USING(card_id) WHERE c.rarity='R' AND c.enabled=1)=?",NR_COUNTS.N,NR_COUNTS.R));
 ss.push(stmt("UPDATE app_smash_admin_control SET version=version+1 WHERE singleton_key='smash' AND version=?",adminVersion),changed());
 const before={version:adminVersion,drawVersion,rows:plan.update.map(x=>({cardId:x.before.cardId,rarity:x.before.rarity,name:x.before.name,artKey:x.before.artKey}))};
 const after={catalog:NR_CATALOG.map(x=>({cardId:x.cardId,rarity:x.rarity,name:x.name,artKey:x.artKey,sha256:art.get(x.artKey).sha256})),drawState:'paused'};
 const response={operationId,action:'nrCatalogRefresh',version:adminVersion+1,N:50,R:30};
 ss.push(stmt("INSERT INTO app_smash_admin_operations(operation_id,actor_member_id,request_hash,kind,at_raw,before_json,after_json,response_json) VALUES(?,?,?,'nrCatalogRefresh',?,?,?,?)",operationId,actorMemberId,requestHash,at,JSON.stringify(before),JSON.stringify(after),JSON.stringify(response)),changed());
 return {statements:ss,response};
}
