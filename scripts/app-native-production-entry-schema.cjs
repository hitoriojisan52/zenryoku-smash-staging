'use strict';
// #731 GEN3: offline-only additive plan. No credentials, dispatch, CLI or
// authority to mutate a real database. Reuse the accepted receipt catalog
// and the canonical entry migration witness; never replay historical DDL.
const {DatabaseSync}=require('node:sqlite');
const {createHash}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const {productionReceiptSchemaPlan}=require('./app-native-production-receipt-schema.cjs');
const {verifyExactCatalog}=require('./app-native-production-last-access-schema.cjs');
const {schemaSql}=require('./app-native-production-schema.cjs');
const {expectedEntrySchema,migrationSql,inspectEntryDeployment}=require('./tournament-entry-deployment-witness.cjs');
const fail=c=>{throw Error('PRODUCTION_ENTRY_SCHEMA_NO_GO_'+c)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const q=(sql,...params)=>({sql,params});
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const catalog=xs=>xs.map(x=>[x.type,x.name,x.tbl_name,x.sql]);
const snapshot=db=>db.prepare(schemaSql).all().map(x=>({...x}));
const tableCount=xs=>xs.filter(x=>x.type==='table').length;
const cmp=(a,b)=>a.type<b.type?-1:a.type>b.type?1:a.name<b.name?-1:a.name>b.name?1:0;
const keep=['app_entry_friendship','app_entry_friendship_identity_change','app_entry_friendship_withdraw'].sort();
const order=['table','index','view','trigger'];
const seed="INSERT INTO app_entry_menu_sync VALUES('entry',1,0,NULL,0,0);";
const seedCheck="(SELECT COUNT(*) FROM app_entry_menu_sync)=1 AND EXISTS(SELECT 1 FROM app_entry_menu_sync WHERE singleton_key='entry' AND generation=1 AND desired=0 AND lease_id IS NULL AND lease_until_ms=0 AND blocked_until_ms=0)";
const noRewards="NOT EXISTS(SELECT 1 FROM app_smash_ticket_journal WHERE kind='tournament_entry')";
const freezeRows=xs=>Object.freeze(xs.map(x=>Object.freeze({...x,...(x.params?{params:Object.freeze([...x.params])}:{})})));
function createDefinitions(db,objects){for(const type of order)for(const o of objects.filter(x=>x.type===type))db.exec(o.sql);}
function transaction(db,fn){db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}}
let cache;
function productionEntrySchemaPlan(){
 if(cache)return cache;
 const old=productionReceiptSchemaPlan(),before=old.objects;
 if(before.length!==178||tableCount(before)!==61)fail('BASELINE');
 const expected=expectedEntrySchema('current').map(([type,name,tbl_name,sql])=>({type,name,tbl_name,sql})).sort(cmp);
 const retained=before.filter(o=>o.name.startsWith('app_entry_'));
 if(!same(retained.map(o=>o.name).sort(),keep)||retained.some(o=>!same(o,expected.find(x=>x.name===o.name))))fail('FRIENDSHIP');
 const added=expected.filter(o=>!keep.includes(o.name));
 if(added.length!==75||tableCount(added)!==26||added.filter(o=>o.type==='trigger').length!==37||added.filter(o=>o.type==='index').length!==10||added.filter(o=>o.type==='view').length!==2||added.some(o=>!/^app_entry_[a-z0-9_]+$/.test(o.name)||before.some(x=>x.name.toLowerCase()===o.name.toLowerCase())))fail('DELTA');
 const after=[...before,...added].sort(cmp);
 // Independently compile the canonical *sequence* on the exact restored
 // catalog, removing only the three already present definitions. No live
 // DROP/ALTER is needed for new, empty tables.
 const source=fs.readFileSync(path.resolve(__dirname,'../d1-staging/app-native/tournament-entry-schema-candidate.sql'),'utf8');
 let derived=source;
 for(const o of retained){const ddl=o.sql+';';if(derived.split(ddl).length!==2)fail('SOURCE_DRIFT');derived=derived.replace(ddl,'');}
 if(source.split(seed).length!==2)fail('SEED_SOURCE');
 const check=new DatabaseSync(':memory:');
 try{
  check.exec('PRAGMA foreign_keys=ON');
  createDefinitions(check,before);
  if(!same(snapshot(check),before))fail('LOCAL_BASELINE');
  transaction(check,()=>{check.exec(derived);check.exec(migrationSql())});
  if(!same(snapshot(check),after))fail('CANONICAL_SEQUENCE');
  if(inspectEntryDeployment(sql=>check.prepare(sql).all(),{expect:'fresh',version:'current'})!=='fresh')fail('CANONICAL_FRESH');
  if(check.prepare('PRAGMA foreign_key_check').all().length)fail('CANONICAL_FK');
 }finally{check.close()}
 const raw=old.query.sql;
 if(raw!=='SELECT type,name,tbl_name,sql FROM sqlite_master ORDER BY rowid LIMIT 512')fail('SCAN_SCOPE');
 const visible="SELECT type,name,tbl_name,sql FROM ("+raw+") WHERE substr(name,1,7)<>'sqlite_' AND name<>'_cf_KV' AND sql IS NOT NULL ORDER BY type,name";
 const empty=added.filter(o=>o.type==='table'&&o.name!=='app_entry_menu_sync').map(o=>'NOT EXISTS(SELECT 1 FROM '+o.name+')').join(' AND ');
 const guard=(objects,post)=>q("SELECT CASE WHEN (SELECT COUNT(*) FROM ("+raw+"))<512 AND (SELECT json_group_array(json_array(type,name,tbl_name,sql)) FROM ("+visible+"))=? AND "+noRewards+(post?' AND '+seedCheck+' AND '+empty:'')+" THEN 1 ELSE json_extract('PRODUCTION_ENTRY_SCHEMA_GUARD','$.x') END AS authorized",JSON.stringify(catalog(objects)));
 const ddl=order.flatMap(type=>added.filter(o=>o.type===type).map(o=>q(o.sql)));
 const batch=[guard(before,false),...ddl,q(seed),guard(after,true)];
 if(batch.length!==78||after.length!==253||tableCount(after)!==87||batch.some(x=>Buffer.byteLength(x.sql)>100000||x.params.length>100)||Buffer.byteLength(JSON.stringify({batch}))>500000)fail('BATCH_SCOPE');
 // Prove the additive plan yields exactly the same catalog as the reference
 // sequence and rejects replay. This is local only; D1 provider atomicity,
 // quota, recovery point and permission still need separately verified scope.
 const fresh=new DatabaseSync(':memory:');
 try{
  fresh.exec('PRAGMA foreign_keys=ON');createDefinitions(fresh,before);
  const run=()=>transaction(fresh,()=>{for(const x of batch)fresh.prepare(x.sql).all(...x.params)});
  run();
  if(!same(snapshot(fresh),after)||inspectEntryDeployment(sql=>fresh.prepare(sql).all(),{expect:'fresh',version:'current'})!=='fresh'||fresh.prepare('PRAGMA foreign_key_check').all().length||fresh.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')fail('LOCAL_FINAL');
  let refused=false;try{run()}catch{refused=true}
  if(!refused||!same(snapshot(fresh),after))fail('REPLAY');
 }finally{fresh.close()}
 cache=Object.freeze({before:freezeRows(before),objects:freezeRows(after),added:freezeRows(added),query:Object.freeze({...old.query,params:Object.freeze([])}),batch:freezeRows(batch),digest:digest(batch),beforeDigest:digest(catalog(before)),afterDigest:digest(catalog(after)),remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false});
 return cache;
}
function verifyProductionEntrySchema(body){return verifyExactCatalog(body,productionEntrySchemaPlan().objects)}
// Match the existing receipt ACK contract: same upper bounds, an explicit
// measured reserve supplied by the future authorized runner, exact result
// count/guards, no inferred zero metrics. ACK is not provider readback.
function verifyProductionEntrySchemaBatch(body,{rowsReadLimit,rowsWrittenLimit}={}){
 const budget=(n,max)=>Number.isSafeInteger(n)&&n>=0&&n<max;
 if(!budget(rowsReadLimit,50000)||!budget(rowsWrittenLimit,2000))fail('DDL_BUDGET');
 const expected=productionEntrySchemaPlan().batch,rs=body?.result;
 if(expected.length!==78||body?.success!==true||!(body.errors==null||Array.isArray(body.errors)&&body.errors.length===0)||!Array.isArray(rs)||rs.length!==expected.length)fail('DDL_RESULT');
 let rowsRead=0,rowsWritten=0;
 for(const [i,r] of rs.entries()){
  const guard=i===0||i===expected.length-1;
  if(r?.success!==true||!Array.isArray(r.results)||!Number.isSafeInteger(r.meta?.rows_read)||r.meta.rows_read<0||!Number.isSafeInteger(r.meta?.rows_written)||r.meta.rows_written<0||guard&&r.meta.rows_written!==0)fail('DDL_METRICS');
  if(guard?!same(r.results,[{authorized:1}]):r.results.length!==0)fail('DDL_ACK');
  rowsRead+=r.meta.rows_read;rowsWritten+=r.meta.rows_written;
  if(rowsRead>rowsReadLimit||rowsWritten>rowsWrittenLimit)fail('DDL_BUDGET');
 }
 return Object.freeze({rowsRead,rowsWritten,ddlAcknowledged:true,final:false,remoteAuthorized:false,deploymentAllowed:false,retryAllowed:false});
}
module.exports={productionEntrySchemaPlan,verifyProductionEntrySchema,verifyProductionEntrySchemaBatch};
