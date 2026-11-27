/** Candidate only: switch pool cardinality only on an immutable successful catalog refresh receipt. */
export const nrCatalogReceiptCountSql="(SELECT COUNT(*) FROM app_smash_admin_operations o WHERE o.kind='nrCatalogRefresh' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0)";
export const nrCatalogVersionSql="(CASE WHEN "+nrCatalogReceiptCountSql+"=0 THEN 1 WHEN "+nrCatalogReceiptCountSql+"=1 AND EXISTS(SELECT 1 FROM app_smash_admin_operations o WHERE o.kind='nrCatalogRefresh' AND COALESCE(json_extract(o.response_json,'$.cancelled'),0)=0 AND json_extract(o.response_json,'$.action')='nrCatalogRefresh' AND json_extract(o.response_json,'$.N')=50 AND json_extract(o.response_json,'$.R')=30 AND json_type(o.after_json,'$.catalog')='array' AND json_array_length(o.after_json,'$.catalog')=80 AND json_extract(o.after_json,'$.drawState')='paused') THEN 2 ELSE 0 END)";
export const nrExpected=(version)=>version===1?{N:24,R:12}:version===2?{N:50,R:30}:null;
export const nrCardIdOk=(id,rarity,version)=>{
 const n=nrExpected(version);if(!n||!Object.hasOwn(n,rarity)||typeof id!=='string'||!new RegExp('^'+rarity+'-[0-9]{2}$').test(id))return false;
 const i=Number(id.slice(2));return i>=1&&i<=n[rarity];
};
