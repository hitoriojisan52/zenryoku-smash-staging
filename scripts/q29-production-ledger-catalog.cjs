'use strict';
// Exact additive catalog: old production schema plus ONLY reviewed Q29 objects.
// Used for production migration and the already-authorized ordinary version
// update/recovery verifier. No remote access or permission in this module.
const {DatabaseSync}=require('node:sqlite');
const {parkingSchemaPlan}=require('./app-native-production-parking-schema.cjs');
const {verifyExactCatalog}=require('./app-native-production-last-access-schema.cjs');
const {ledgerIntegrityDefinitions,ledgerGuard}=require('../d1-staging/app-native/ledger-integrity.mjs');
const {schemaSql}=require('./app-native-production-schema.cjs');
const crypto=require('node:crypto');
const fail=()=>{throw Error('Q29_PRODUCTION_CATALOG');};
let memo;
const serial=o=>o.map(x=>[x.type,x.name,x.tbl_name,x.sql]);
function catalogPlan(){
 if(memo)return memo;
 const p=parkingSchemaPlan(),db=new DatabaseSync(':memory:');
 let after;
 try{
  for(const type of ['table','index','view','trigger'])for(const o of p.objects.filter(x=>x.type===type))db.exec(o.sql);
  for(const [,sql] of ledgerIntegrityDefinitions)db.exec(sql);
  after=db.prepare(schemaSql).all();
 }finally{db.close();}
 const names=new Set(ledgerIntegrityDefinitions.map(x=>x[0])),before=p.objects;
 if(after.length!==before.length+names.size||JSON.stringify(serial(after.filter(x=>!names.has(x.name))))!==JSON.stringify(serial(before)))fail();
 const digest=crypto.createHash('sha256').update(JSON.stringify(serial(after))).digest('hex');
 memo=Object.freeze({before,after,beforeDigest:p.afterDigest,afterDigest:digest,query:p.query});return memo;
}
function verifyCatalog(body){
 const p=catalogPlan();
 try{return {...verifyExactCatalog(body,p.before),mode:'legacy'};}catch{}
 return {...verifyExactCatalog(body,p.after),mode:'certified'};
}
function guardCatalog(mode){
 const p=catalogPlan(),objects=mode==='legacy'?p.before:mode==='certified'?p.after:null;
 if(!objects)fail();
 const raw=p.query.sql,visible="SELECT type,name,tbl_name,sql FROM ("+raw+") WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
 return ledgerGuard({prepare(sql){return {bind(...params){return {sql,params}}}}},"(SELECT COUNT(*) FROM ("+raw+"))<512 AND (SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM ("+visible+"))=?",JSON.stringify(serial(objects)));
}
const stateQuery={sql:'SELECT revision,certified_revision,write_open FROM app_native_ledger_integrity WHERE singleton=1',params:[]};
function verifyCertifiedState(body){
 const r=body?.result?.[0],v=r?.results?.[0];
 if(body?.success!==true||!(body.errors==null||Array.isArray(body.errors)&&!body.errors.length)||body.result.length!==1||r?.success!==true||r.results?.length!==1||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||r.meta.rows_read>64||r.meta.rows_written!==0||Object.keys(v??{}).sort().join()!=='certified_revision,revision,write_open'||!Number.isSafeInteger(v.revision)||v.revision<0||v.certified_revision!==v.revision||v.write_open!==0)fail();
 return r.meta.rows_read;
}
const bridgeMarker='Q29_PRODUCTION_LEDGER_BRIDGE_V1';
function bridgeCode(code){return (typeof code==='string'||Buffer.isBuffer(code))&&code.includes(bridgeMarker)&&code.includes('x-zs-q29-ledger-mode')&&code.includes('x-zs-q29-source-revision');}
function verifyCompatibleTransition(mode,prior,next){
 if(!['legacy','certified'].includes(mode)||mode==='certified'&&(!bridgeCode(prior)||!bridgeCode(next)))fail();
 return true;
}
module.exports={stateQuery,verifyCertifiedState,catalogPlan,verifyCatalog,guardCatalog,bridgeCode,bridgeMarker,verifyCompatibleTransition};
