'use strict';
// Pure additive catalog derivation. Callers must supply certified production
// baseline from q29-production-ledger-catalog.catalogPlan().after, never an
// untrusted current inventory, plus the reviewed stage planner statements.
const {DatabaseSync}=require('node:sqlite'),{createHash}=require('node:crypto');
const fail=s=>{throw Error('T01_PRODUCTION_CATALOG_'+s)},ser=o=>o.map(x=>[x.type,x.name,x.tbl_name,x.sql]),digest=o=>createHash('sha256').update(JSON.stringify(ser(o))).digest('hex');
const types=['table','index','view','trigger'];
const query="SELECT type,name,tbl_name,sql FROM sqlite_master WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
function plan(certified,certifiedDigest,statements){
 if(!Array.isArray(certified)||certified.length>=462||certified.some(o=>!types.includes(o.type)||typeof o.sql!=='string')||digest(certified)!==certifiedDigest||new Set(certified.map(o=>o.name)).size!==certified.length||!certified.some(o=>o.name==='app_native_ledger_integrity'))fail('BASELINE');
 if(!Array.isArray(statements)||statements.length!==50||statements.some(s=>!Array.isArray(s.params)||s.params.length!==0||!/^(?:\s|--[^\n]*(?:\n|$))*CREATE (TABLE|VIEW|INDEX|TRIGGER) app_entry_(capacity|upload)_/.test(s.sql)))fail('DDL');
 const d=new DatabaseSync(':memory:');
 try{
  for(const t of types)for(const o of certified.filter(x=>x.type===t))d.exec(o.sql);
  const before=d.prepare(query).all();
  if(JSON.stringify(ser(before))!==JSON.stringify(ser(certified)))fail('RECONSTRUCTION');
  for(const s of statements)d.exec(s.sql);
  const after=d.prepare(query).all(),names=new Set(before.map(o=>o.name)),newObjects=after.filter(o=>!names.has(o.name));
  if(newObjects.length!==50||after.length!==before.length+50||newObjects.some(o=>!/^app_entry_(capacity|upload)_/.test(o.name))||JSON.stringify(ser(after.filter(o=>names.has(o.name))))!==JSON.stringify(ser(before)))fail('DELTA');
  return Object.freeze({before,after,newObjects,beforeDigest:digest(before),afterDigest:digest(after),query});
 }finally{d.close()}
}
function verifyInventory(expected,actual){
 if(!Array.isArray(actual)||actual.length!==expected.length||JSON.stringify(ser(expected))!==JSON.stringify(ser(actual)))fail('DRIFT');
 return digest(actual);
}
function guardCatalog(expected,planGuard){
 // D1's existing per-parameter limit is 100k; the certified catalog is
 // already >113k. Bound each chunk while proving its exact offset and total.
 if(!Array.isArray(expected)||expected.length>=512||typeof planGuard!=='function')fail('GUARD');
 const q=[planGuard("(SELECT COUNT(*) FROM sqlite_master)<512 AND (SELECT COUNT(*) FROM ("+query+"))=CAST(? AS INTEGER)",expected.length)];
 const rows=ser(expected);let offset=0,part=[];
 const append=()=>{if(!part.length)return;q.push(planGuard("(SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM ("+query+" LIMIT "+part.length+" OFFSET "+offset+"))=?",JSON.stringify(part)));offset+=part.length;part=[];};
 for(const row of rows){if(Buffer.byteLength(JSON.stringify(row))>60000)fail('GUARD_ROW');if(part.length&&Buffer.byteLength(JSON.stringify([...part,row]))>60000)append();part.push(row);}
 append();return q;
}
// Retain-only observation reuses the original bounded raw catalog check;
 // no new index profile is permitted by this code-only operation.
function retainRawQuery(){return require('./app-native-production-last-access-schema.cjs').ordinarySchemaPlan().query;}
function verifyRetainCatalog(body){
 const expected=require('./q29-production-entry-capacity.cjs').planCatalog().after;
 const result=require('./app-native-production-last-access-schema.cjs').verifyExactCatalog(body,expected);
 return Object.freeze({...result,mode:'certified'});
}
// New, explicitly indexed profile only. Historical V35 retain stays exact319;
 // never infer a deployment authorization or schema profile from live rows.
 const INDEX_PROFILE='q29-a03-read-index-v1';
 function verifyIndexedRetainCatalog(body){
  const p=require('./q29-read-index-catalog.cjs'),plan=p.productionCatalogPlan(),v=p.verifyProductionCatalog(body);
  if(v.readIndexMode!=='installed'||v.mode!=='certified'||v.catalogDigest!==plan.afterDigest)fail('INDEXED_RETAIN_CATALOG');
  return v;
 }
 function projectIndexedRetainCatalog(body){
  verifyIndexedRetainCatalog(body);
  require('./q29-production-ledger-catalog.cjs').verifyCertifiedState(body.ledgerState);
  const p=require('./q29-production-entry-capacity.cjs').planCatalog();
  // Projection only after exact321 and clean certified state; ordinary
  // verifier receives its historical certified269 only, not raw partial data.
  return {...body,result:[{...body.result[0],results:p.before}]};
 }
module.exports={retainRawQuery,verifyRetainCatalog,plan,verifyInventory,guardCatalog,query,digest,INDEX_PROFILE,verifyIndexedRetainCatalog,projectIndexedRetainCatalog};
