'use strict';
// Q29 A03 read-only optimization candidate. Pure offline planner and exact
// catalog verifier. No credentials, dispatch, remote connector or mutation
// executor. The existing environment, owner permit and budget controls remain.
const {DatabaseSync}=require('node:sqlite');
const crypto=require('node:crypto');
const catalog=require('./production-t01-catalog.cjs');
const {q,guard,checkBatch}=require('./q29-stage-entry-capacity.cjs');
const fail=code=>{throw Error('Q29_READ_INDEX_'+code);};
const definitions=Object.freeze([
 Object.freeze({type:'index',name:'app_liff_sessions_live_browser',tbl_name:'app_liff_sessions',
  sql:'CREATE INDEX app_liff_sessions_live_browser ON app_liff_sessions(browser_hash) WHERE revoked_at IS NULL'}),
 Object.freeze({type:'index',name:'app_smash_admin_live_managed_ur',tbl_name:'app_smash_admin_operations',
  sql:"CREATE INDEX app_smash_admin_live_managed_ur ON app_smash_admin_operations(CAST(json_extract(response_json,'$.cardId') AS TEXT)) WHERE kind IN ('managedUr','managedUrAuto','managedUrAll') AND COALESCE(json_extract(response_json,'$.cancelled'),0)=0"})
]);
const inventorySql="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name IN ('app_liff_sessions_live_browser','app_smash_admin_live_managed_ur') ORDER BY name";
function inspectOverlay(rows){
 if(!Array.isArray(rows))fail('OVERLAY');
 if(rows.length===0)return 'absent';
 if(rows.length!==definitions.length||!rows.every((row,i)=>Object.keys(definitions[i]).every(k=>row[k]===definitions[i][k])))fail('OVERLAY');
 return 'installed';
}
let memo;
function productionCatalogPlan(){
 if(memo)return memo;
 const baseline=require('./q29-production-entry-capacity.cjs').planCatalog(),before=baseline.after;
 if(before.length!==319||catalog.digest(before)!==baseline.afterDigest||before.some(r=>definitions.some(d=>r.name===d.name)))fail('BASELINE');
 const db=new DatabaseSync(':memory:');
 try{
  for(const type of ['table','index','view','trigger'])for(const row of before.filter(x=>x.type===type))db.exec(row.sql);
  catalog.verifyInventory(before,db.prepare(catalog.query).all());
  for(const def of definitions)db.exec(def.sql);
  const after=db.prepare(catalog.query).all();
  if(after.length!==before.length+2||inspectOverlay(after.filter(x=>definitions.some(d=>d.name===x.name)))!=='installed')fail('DELTA');
  catalog.verifyInventory(before,after.filter(x=>!definitions.some(d=>d.name===x.name)));
  return memo=Object.freeze({before,after,beforeDigest:baseline.afterDigest,afterDigest:catalog.digest(after),query:catalog.query});
 }finally{db.close();}
}
function classifyProductionCatalog(actual){
 const p=productionCatalogPlan();
 try{catalog.verifyInventory(p.before,actual);return 'absent';}catch{}
 catalog.verifyInventory(p.after,actual);
 return 'installed';
}
function verifyProductionCatalog(body){
 const rows=body?.result?.[0]?.results;
 if(!Array.isArray(rows)||rows.length>=512)fail('RAW_CATALOG_INCOMPLETE');
 // The original raw envelope (including implicit indices) is verified
 // below. Normalizing a view for exact profile selection must not weaken
 // the raw limit, per-row shape, duplicate or metric checks.
 const visible=rows.filter(r=>r&&typeof r.name==='string'&&!r.name.startsWith('sqlite_')&&r.name!=='_cf_KV'&&r.sql!==null).sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0);
 const readIndexMode=classifyProductionCatalog(visible),p=productionCatalogPlan();
 const result=require('./app-native-production-last-access-schema.cjs').verifyExactCatalog(body,readIndexMode==='installed'?p.after:p.before);
 return Object.freeze({...result,mode:'certified',readIndexMode});
}
const productionAnchor="(SELECT COUNT(*) FROM zs_app_business_production_guard WHERE marker='ZS_APP_NATIVE_BUSINESS_PRODUCTION_V1' AND auth_only=1)=1 AND NOT EXISTS(SELECT 1 FROM sqlite_master WHERE name IN ('zs_app_native_integration_guard','zs_app_business_stage_guard')) AND (SELECT COUNT(*) FROM app_setup_state WHERE singleton_key='app' AND state='ready' AND generation=2)=1";
const cleanLedger="(SELECT COUNT(*) FROM app_native_ledger_integrity WHERE singleton=1 AND revision>=0 AND certified_revision=revision AND write_open=0)=1";
// Immutable artifact; a separately authorized executor must calculate an
// actual available free-tier budget and reject insufficient reserve or a drift
// in the same transaction. Bounded counts are not a billing estimate.
const scopeLimits=Object.freeze({liffRows:50000,adminRows:50000,liveRows:10000,managedRows:10000});
const countSql="SELECT (SELECT COUNT(*) FROM (SELECT 1 FROM app_liff_sessions LIMIT 50001)) AS liffRows,(SELECT COUNT(*) FROM (SELECT 1 FROM app_smash_admin_operations LIMIT 50001)) AS adminRows,(SELECT COUNT(*) FROM (SELECT 1 FROM app_liff_sessions WHERE revoked_at IS NULL LIMIT 10001)) AS liveRows,(SELECT COUNT(*) FROM (SELECT 1 FROM app_smash_admin_operations WHERE kind IN ('managedUr','managedUrAuto','managedUrAll') AND COALESCE(json_extract(response_json,'$.cancelled'),0)=0 LIMIT 10001)) AS managedRows";
function productionPlan(counts){
 if(!counts||Object.keys(counts).length!==4||Object.keys(scopeLimits).some(k=>!Number.isSafeInteger(counts[k])||counts[k]<0||counts[k]>scopeLimits[k])||counts.liveRows>counts.liffRows||counts.managedRows>counts.adminRows)fail('COUNT_LIMIT');
 const p=productionCatalogPlan();
 const countFence=guard("EXISTS(SELECT 1 FROM ("+countSql+") s WHERE "+Object.keys(scopeLimits).map(k=>"s."+k+"=CAST(? AS INTEGER)").join(" AND ")+")",...Object.keys(scopeLimits).map(k=>counts[k]));
 const plan=[guard(productionAnchor+' AND '+cleanLedger),...catalog.guardCatalog(p.before,guard),countFence,...definitions.map(d=>q(d.sql)),...catalog.guardCatalog(p.after,guard),guard(productionAnchor+' AND '+cleanLedger)];
 checkBatch(plan);
 return Object.freeze({plan,digest:crypto.createHash('sha256').update(JSON.stringify(plan)).digest('hex'),beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,remoteAuthorized:false,retryAllowed:false});
}
const productionRawQuery=()=>require('./app-native-production-last-access-schema.cjs').ordinarySchemaPlan().query;
// Stage has the same certified catalog identities as production except for
// its dedicated marker. Rebuild and pin the exact definitions; never learn an
// expected catalog from the live database.
let stageMemo;
function stageCatalogPlan(){
 if(stageMemo)return stageMemo;
 const before=productionCatalogPlan().before.map(x=>({...x})),marker='zs_app_business_stage_guard';
 const source=require('node:fs').readFileSync(require('node:path').join(__dirname,'../d1-staging/app-native/business-stage-marker.sql'),'utf8').match(/^CREATE TABLE .+;$/m)?.[0]?.slice(0,-1);
 if(typeof source!=='string'||source!=="CREATE TABLE zs_app_business_stage_guard (marker TEXT PRIMARY KEY CHECK(marker='ZS_APP_NATIVE_BUSINESS_STAGE_20261124'), auth_only INTEGER NOT NULL CHECK(auth_only=1))"||before.filter(x=>x.name==='zs_app_business_production_guard').length!==1||before.some(x=>x.name===marker))fail('STAGE_BASELINE');
 const old=before.find(x=>x.name==='zs_app_business_production_guard');
 Object.assign(old,{name:marker,tbl_name:marker,sql:source});
 before.sort((a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0);
 const d=new DatabaseSync(':memory:');
 try{
  for(const t of ['table','index','view','trigger'])for(const x of before.filter(x=>x.type===t))d.exec(x.sql);
  const beforeDigest=catalog.verifyInventory(before,d.prepare(catalog.query).all());
  for(const def of definitions)d.exec(def.sql);
  const after=d.prepare(catalog.query).all(),afterDigest=catalog.digest(after);
  if(before.length!==319||after.length!==321||beforeDigest!=='954ad00b47c6171a6ceb59d283f58a641696c5cb2d29d5b93d915c3053203a0c'||afterDigest!=='0fca1e43b63b98ef07df9252c10789881b5d4a41fc0151ae903e5bb0d5b09678'||inspectOverlay(after.filter(x=>definitions.some(y=>y.name===x.name)))!=='installed')fail('STAGE_CATALOG');
  catalog.verifyInventory(before,after.filter(x=>!definitions.some(y=>y.name===x.name)));
  const freeze=xs=>Object.freeze(xs.map(x=>Object.freeze({...x})));
  return stageMemo=Object.freeze({before:freeze(before),after:freeze(after),beforeDigest,afterDigest,query:catalog.query});
 }finally{d.close();}
}
function verifyStageCatalog(body,expectedMode){
 if(!['absent','installed'].includes(expectedMode))fail('STAGE_MODE');
 const p=stageCatalogPlan();
 return require('./app-native-production-last-access-schema.cjs').verifyExactCatalog(body,expectedMode==='absent'?p.before:p.after);
}
const stageIndexAnchor=require('./q29-stage-entry-capacity.cjs').anchor+' AND '+cleanLedger;
function stageCounts(counts){
 if(!counts||Object.keys(counts).length!==4||Object.keys(scopeLimits).some(k=>!Object.hasOwn(counts,k)||!Number.isSafeInteger(counts[k])||counts[k]<0||counts[k]>scopeLimits[k])||counts.liveRows>counts.liffRows||counts.managedRows>counts.adminRows)fail('COUNT_LIMIT');
 const n=counts.liffRows+counts.adminRows;
 // Conservative headroom reservation, not a measured D1 billing guarantee.
 return Object.freeze({reads:8*n+20000,writes:2*n+1024});
}
function stagePlan(counts){
 const reserve=stageCounts(counts),p=stageCatalogPlan(),countFence=guard("EXISTS(SELECT 1 FROM ("+countSql+") s WHERE "+Object.keys(scopeLimits).map(k=>"s."+k+"=CAST(? AS INTEGER)").join(" AND ")+")",...Object.keys(scopeLimits).map(k=>counts[k]));
 const plan=[guard(stageIndexAnchor),...catalog.guardCatalog(p.before,guard),countFence,...definitions.map(d=>q(d.sql)),...catalog.guardCatalog(p.after,guard),countFence,guard(stageIndexAnchor)];
 checkBatch(plan);
 return Object.freeze({plan,digest:crypto.createHash('sha256').update(JSON.stringify(plan)).digest('hex'),beforeDigest:p.beforeDigest,afterDigest:p.afterDigest,reserve,remoteAuthorized:false,retryAllowed:false});
}
module.exports={definitions,inventorySql,productionRawQuery,inspectOverlay,productionCatalogPlan,classifyProductionCatalog,verifyProductionCatalog,countSql,productionPlan,scopeLimits,stageCatalogPlan,verifyStageCatalog,stageIndexAnchor,stageCounts,stagePlan};
